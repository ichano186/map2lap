"""Escarpments in installed planetary landscapes, using the Alpine rock carver."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image

from track import songalpine, songalpinecliffs, songbuild, songorbit, songscenery

# Tiling scan, width in metres, rock colour, night light. The magma and frost passes
# find these walls by their mesh prefix and read the same diffuse map.
STYLES = {
    "desert": ("marble_cliff_04", 58., (171, 87, 52), (.39, .32, .34)),
    "lava": ("marble_cliff_06", 44., (62, 52, 69), (.8, .75, .82)),
    "ice": ("marble_cliff_05", 64., (103, 175, 216), (.42, .54, .69)),
    "alien": ("marble_cliff_02", 49., (91, 44, 131), (.58, .54, .71)),
}


def _margin(x, z):
    """Clear the wide garage apron by at least one full grid diagonal on coarse routes. Pure."""
    return max(75., 45.+np.hypot(x[1]-x[0], z[1]-z[0]))


def relief(x, z, clearance, seed, world):
    """Additional height in metres on the planetary grid, outside all road approaches. Pure."""
    rng = songorbit._random(seed, "escarpments/"+world)
    smooth = songalpine._smooth
    # Open valleys between formations. The field crosses the road at varying angles;
    # distance to the nearest branch only limits how close an outcrop can stand.
    mass = songalpine._noise(x, z, 330., rng)
    split = songalpine._noise(x, z, 82., rng)
    ribs = songalpine._ridged(x, z, 155., rng, octaves=3)
    toe = _margin(x, z)+25.+78.*split
    rise = smooth((clearance-toe)/42.)
    belt = smooth((mass-.19)/.39)
    if world == "desert":
        # Two sandstone benches under a wind-eroded cap.
        shelf = 62.+47.*smooth((mass+.19*split-.68)/.12)+18.*ribs
    elif world == "lava":
        # Jointed basalt breaks into towers on each side of the fissures.
        shelf = 54.+68.*smooth((split+.37*ribs-.59)/.28)+34.*ribs
    elif world == "ice":
        # Sheared glacier front with narrow icefalls between level shelves.
        shelf = 88.+38.*smooth((mass-.56)/.15)-48.*smooth((ribs-.35)/.31)
    else:
        # Rounded spires grow from the same branching ridges as the foot hills.
        shelf = 42.+122.*ribs**.75+22.*split
    return rise*belt*shelf


@lru_cache(maxsize=len(STYLES))
def _maps(world):
    """The upright cliff scan and matching normals with mip levels for the skyline."""
    source, _, colour, _ = STYLES[world]
    (name, raw), (nm, normal) = songalpine.photo(source, "music_"+world+"_cliff")
    image = Image.open(io.BytesIO(raw)).resize((1024, 1024)).convert("L")
    grey = np.asarray(image, "f")
    grain = grey/grey.mean()-1.
    pixels = (1.+1.4*grain[..., None])*np.array(colour, "f")
    # Fold the beds along the scan's own joints. All frequencies wrap over one tile.
    u = np.arange(len(grey), dtype="f")*(2.*np.pi/len(grey))
    v = u[:, None]
    if world == "desert":
        beds = 9.*v+.63*np.sin(u)+.28*np.cos(3.*u)+grain
        pixels *= (1.+.14*np.sin(beds)+.07*np.cos(3.*beds))[..., None]
    elif world == "ice":
        streak = np.sin(12.*u+np.sin(2.*v)+grain)
        pixels += np.maximum(streak, 0.)[..., None]**5*np.array([59., 37., 20.], "f")
    else:
        # Deep cracks expose hot lava or luminous veins of mycelium.
        fissure = np.clip((-grain-.27)*4., 0., 1.)
        tint = (250., 71., 1.) if world == "lava" else (14., 155., 144.)
        pixels += fissure[..., None]**2*np.array(tint, "f")
    stream = io.BytesIO()
    Image.fromarray(np.clip(pixels, 0., 255.).astype("uint8")).save(stream, "PNG", compress_level=1)
    return (name, songalpine.mipped(stream.getvalue())), (nm, songalpine.mipped(normal))


def finish(world):
    """The planet's own illuminated cliff material and textures."""
    maps = _maps(world)
    material = songscenery._light_material("music_"+world+"_cliff", STYLES[world][3], maps[0][0], lit=True)
    material.shader = "ksPerPixelNM"
    material.maps.append(("txNormal", 1, maps[1][0]))
    return material, maps


def meshes(x, z, y, clearance, seed, world, name, ground, cliff):
    """Replace steep triangles in the finished basin with carved rock. Return nodes and whether any rock was used."""
    t, face, steep, cell = songalpine.steep_faces(x, z, y)
    steep &= clearance.ravel()[t].min(axis=1) > _margin(x, z)
    gz, gx = np.gradient(y, z, x)
    normal = np.stack((-gx, np.ones_like(y), -gz), axis=-1).reshape(-1, 3)
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    xx, zz = np.meshgrid(x, z)
    points = np.stack((xx, y, zz), axis=-1).reshape(-1, 3)
    uv = np.column_stack(((points[:, 0]-x[0])/np.ptp(x), -(points[:, 2]-z[0])/np.ptp(z)))
    # Match the Alpine tile footprint on a grid about twice as coarse.
    size = songalpine.TILE//2
    row, col = np.divmod(cell, len(x)-1)
    tile = row//size*(len(x)//size+1)+col//size
    nodes = songalpine.tiled(name, ground, tile[~steep], points, uv, normal, t[~steep])
    if not steep.any():
        return nodes, False

    # Limit refinement on long songs. A split face typically costs about four
    # triangles per squared edge length of surface, on top of the original grid.
    area = np.linalg.norm(face[steep], axis=1).sum()*.5
    edge = max(songalpinecliffs.NEAR, np.sqrt(area/110000.))
    depth = songalpine.inside(y.shape, t, steep).ravel()
    carved = songalpinecliffs.carve(points, t[steep], normal, depth, clearance.ravel(), seed, min_edge=edge)
    songbuild.checkpoint()
    parent = carved["parent"]
    # Project up each wall, never down from the sky. All children of a triangle
    # inherit its orientation so a carved ledge cannot break up a stratum.
    along_z = abs(face[steep, 0]) > abs(face[steep, 2])
    prefix = "mars" if world == "desert" else world
    for axis, across in ((0, ~along_z), (2, along_z)):
        use = across[parent]
        if use.any():
            uv = carved["flat"][:, (axis, 1)]/STYLES[world][1]
            nodes += songalpine.tiled(f"nocol_{prefix}_cliff", cliff, tile[steep][parent[use]], carved["points"],
                                      uv, carved["normal"], carved["triangles"][use])
    return nodes, True
