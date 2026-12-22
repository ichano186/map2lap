"""Planet colours, rocks and ridgelines for the shared Alpine terrain and cliff baker."""
import io
from dataclasses import replace
from functools import lru_cache, partial

import numpy as np
from PIL import Image

from track import groundmaterial, songalpine, songbuild, songground, songorbit

# A squared target edge on a split slope costs about five triangles. Leave room
# for the moving foreground and sky on the planets, even on a long mountain pass.
CARVE_BUDGET = 145000

# Tiling scan, width in metres, rock colour. The magma and frost passes
# find these walls by their mesh prefix and read the same diffuse map.
STYLES = {
    "desert": ("marble_cliff_04", 58., (171, 87, 52)),
    "lava": ("marble_cliff_06", 44., (62, 52, 69)),
    "ice": ("marble_cliff_05", 64., (103, 175, 216)),
    "alien": ("marble_cliff_02", 49., (91, 44, 131)),
    "jungle": ("marble_cliff_05", 38., (73, 94, 70)),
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
    elif world == "jungle":
        # A few steep, mossy breaks above the rainforest's own rounded terraces.
        shelf = 32.+79.*smooth((mass+.3*split-.51)/.49)+22.*ribs
    else:
        shelf = 42.+122.*ribs**.75+22.*split
    # A spire only one grid vertex wide becomes a sawtooth after erosion. Round the
    # coarse crest over one cell before cutting the finer gullies and ledges.
    return rise*songalpine._blur(belt*shelf, 1)


def cut_colour(world, raw):
    """Colour the cliff scan for a planet's road cuts and Studio walls. Return a tiling PNG. Pure."""
    colour = STYLES[world][2]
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
    elif world == "jungle":
        moss = np.maximum(0., np.sin(6.*u+2.*np.sin(3.*v))+grain)
        pixels += moss[..., None]*np.array([-18., 31., -13.], "f")
    elif world == "lava":
        # Deep cracks expose hot lava.
        fissure = np.clip((-grain-.27)*4., 0., 1.)
        pixels += fissure[..., None]**2*np.array([250., 71., 1.], "f")
    else:
        # Thicker mycelium grows in the joints. Branches must survive a few levels
        # of texture filtering from the opposite leg of a hairpin.
        rng = songorbit._random("alien", "veins")
        warp, hairs, patch = (songground._field(rng, n)[::2, ::2] for n in (6, 27, 4))
        line = abs(warp+.12*hairs+.11*grain)
        fibres = .9*np.exp(-25.*line)+.39*np.exp(-6.*line)+.22*np.exp(-28.*abs(hairs+.4*warp))
        cool = np.array([4., 215., 163.], "f")
        warm = np.array([210., 103., -49.], "f")
        pixels += fibres[..., None]*(cool+(warm-cool)*np.clip(.46+patch, 0., 1.)[..., None])
    stream = io.BytesIO()
    Image.fromarray(np.clip(pixels, 0., 255.).astype("uint8")).save(stream, "PNG", compress_level=1)
    return stream.getvalue()


@lru_cache(maxsize=len(STYLES))
def _maps(world):
    """The cliff detail and its normal map plus a matching illuminated rock for the road cut."""
    source = STYLES[world][0]
    (name, raw), (nm, normal) = songalpine.photo(source, "music_"+world+"_cliff")
    detail = songalpine._graded(raw, (219, 219, 219), .14, 1.15, .55)
    return (name, songalpine.mipped(detail)), (nm, songalpine.mipped(normal, .55)), (
        "music_"+world+"_cut.dds", songalpine.mipped(cut_colour(world, raw)))


def _colour(world, cliff, soil):
    """Planetary rock over the basin colour, both RGB in [0, 1]. Pure."""
    rock = cliff*(np.asarray(STYLES[world][2])/200.)
    # Keep local variations from the ground. Molten channels drive the glow pass even
    # on the upright chart, so give their hottest cores the full ground colour.
    weight = .78
    if world == "lava":
        heat = soil[:, 0]-1.15*soil[:, 2]
        weight *= 1.-songalpine._smooth((heat[:, None]-.05)/.57)
    return soil+weight*(rock-soil)


def _layers(x, z, y, clearance):
    """Smooth weights of soil and stone for both the horizontal and upright maps. Pure."""
    gz, gx = np.gradient(songalpine._blur(y, 1), z, x)
    # Around the angle of repose the loose bed gives way to exposed rock.
    rock = songalpine._smooth((np.hypot(gx, gz)-.43)/.74)
    rock *= songalpine._smooth((clearance-35.)/40.)
    empty = np.zeros_like(rock)
    return 1.-rock, rock, empty, empty


def bake(grid, seed, world, ground, paint, images, crest):
    """Add the planet's terrain, upright charts and cut material to paint and images.
    Return terrain meshes, the runoff material and the index of the rock beneath the road.
    """
    x, z, y, clearance = grid
    source, metres, _ = STYLES[world]
    prefix = "mars" if world == "desert" else world
    basin = "nocol_mars_dunes" if world == "desert" else None
    maps = songbuild.background(_maps, world)
    rng = songorbit._random(seed, "geology/"+world)
    weights = _layers(x, z, y, clearance)
    tones = songalpine._tones(x, z, y, weights, rng, crest)
    # The cliff shader multiplies its neutral scan by the basin colour at the border.
    mask = songalpine._mask(weights, rng)
    base = paint[0]
    macro = np.asarray(Image.open(io.BytesIO(dict(images)[base.maps[0][2]])))
    nodes, charts, scale = songalpine.bake_faces(*grid, seed, ground, {source: ground+len(paint)}, tones,
                                                 macro, mask, rng, world=prefix, basin=basin, budget=CARVE_BUDGET,
                                                 rock_colour=partial(_colour, world))
    stream = io.BytesIO()
    Image.fromarray(mask).save(stream, "PNG", compress_level=1)
    images.append((songalpine.MASK, stream.getvalue()))
    (detail, data), (normal, bumps), (cut, stone) = maps()
    images.extend(((detail, data), (normal, bumps), (cut, stone)))
    rock = (detail, normal, (np.ptp(x)/metres, np.ptp(z)/metres), True)
    paint[0], runoff, extra = songground.finish(world, base, np.ptp(x), np.ptp(z), mask=songalpine.MASK, rock=rock)
    images.extend(extra)
    if charts:
        # _faces transfers the soil's R to A and leaves G for rock at the border.
        extent = songalpine.FACE_SIZE/scale
        upright = (detail, normal, (extent/metres,)*2, True)
        name = next(name for slot, _, name in paint[0].maps if slot == "txDetailR")
        soil = (name, None, (extent/songground.BANK_TILE,)*2, True)
        cliff = replace(base, name="music_"+world+"_cliff")
        paint.append(groundmaterial.classic(cliff, songalpine.FACE_MACRO, songalpine.FACE_MASK,
                                             {"R": upright, "G": upright, "A": soil}))
        images.extend(charts)
    bank = ground+len(paint)
    paint.append(replace(base, name="music_"+world+"_cut", shader="ksPerPixelNM",
                         maps=[("txDiffuse", 0, cut), ("txNormal", 1, normal)]))
    return nodes, runoff, bank
