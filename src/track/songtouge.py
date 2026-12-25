"""Touge: a Japanese mountain pass at night. Its slopes, cedar forest, asphalt and roadside gutter.

The road runs along a hillside: a signed field lifts the ground on one side and lets it fall on the other, so walls,
guardrails and views follow from the terrain (songtougeside). All dimensions in metres."""
from functools import lru_cache

import numpy as np

from scenery import treefx
from track import (obj_to_kn5, songalpine as mountain, songalpinefarm, songasfalto, songbuild, songcache, songdesign, songmasonry, songorbit,
                   songretaining, songscenery, songstructures, songtougesites)

STEEPEST = 1.15  # Volcanic slopes under forest: about 49 degrees before the soil slides.
LAYERS, GRADE = songdesign.mountain("touge")
STONE = GRADE["G"][0]
CLIFFS = {source: (metres, (STONE, .25, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
CONFIG = (mountain.CONFIG.replace("alpine_terrain", "touge_terrain").replace("alpine_cliff_?", "touge_cliff_?")
          .replace("SHAPE_SIZE = 1.5", "SHAPE_SIZE = 1.1"))

# A concrete channel half a metre wide between the paved shoulder and the rail. A tyre 20 cm wide fits its floor,
# and flanks at 42 degrees let it climb out again. A real one is up to 30 cm deep and would break the suspension.
GUTTER = .5
CHANNEL = np.array([[0., 0.], [.11, -.10], [.37, -.10], [.48, 0.]])
# The ground passes this far below the road, under the channel's floor.
LAWN = .17
# Level ground behind the rail for its posts, mirrors and signs.
SHELF = 1.2

# Rows of planted cedar about six metres apart up to the road, with maples where light reaches the ground.
PITCH, DENSE, FAR = 6., 130., 430.
# From THIN[0] metres beside the road, behind its first rows, the forest loses the share THIN[2] of its trees within THIN[1] metres.
THIN = 100., 20., .5
# Behind DENSE it thins out further over FADE metres. There a crown spans a few pixels, and this share of the trees carries the canopy.
FADE, FEW = 170., .2
TRUNK = 3.6             # From the rail to the nearest trunk: the crown closes over the road, the stem stays off it.
CEDARS = (("alpine_fir", 21., 31., .36), ("alpine_firb", 17., 25., .34), ("alpine_spruce", 9., 15., .16),
          ("alpine_maple", 9., 15., .09), ("alpine_ash", 7., 12., .05))
CEDAR_LOD_M = (70, 260)

# Fresh dark asphalt under a solid yellow centre line: no overtaking on the whole pass.
YELLOW = (222, 160, 38)
SHADE = .66


def runoff(pit, field):
    """Width of the channel strip per row and side. It opens to the full field behind the garages. Pure."""
    field = np.broadcast_to(field, (len(pit.deck.distance), 2))
    width = np.minimum(field, GUTTER)
    # songscenery.field_edges takes 11 m of the field for the full pit apron.
    t = pit.width(pit.deck.distance)/23.5
    width[:, 1] += t*(field[:, 1]-width[:, 1])
    return width


def shelf(room):
    """Level ground behind the collision line within the free room. Pure."""
    return np.clip(room, 0., SHELF)


def channel(inner, rim, up):
    """Cross sections of the gutter from the shoulder's edge to the collision line: rows of five points. Pure."""
    across = rim-inner
    width = np.linalg.norm(across, axis=1)
    out = across/np.maximum(width, 1e-9)[:, None]
    fit = np.minimum(1., width/GUTTER)[:, None]
    points = inner[:, None]+(fit*CHANNEL[:, 0])[..., None]*out[:, None]+(fit*CHANNEL[:, 1])[..., None]*up[:, None]
    return np.concatenate((points, rim[:, None]), axis=1)


def verge(pit, sides, plan, slots, extent):
    """Gutter, kerb and level shelf on both sides, held up by a wall where the ground falls away: KN5 meshes.

    slots: materials of the ground, the channel and the masonry. extent: the ground's x and z axes, for its map."""
    ground, loose, stone = slots
    x, z = extent
    nodes = gutter(pit, *sides, loose)
    room = np.broadcast_to(plan.get("room", SHELF), (len(pit.deck.distance), 2))
    for sign, label, rim in ((-1, "left", sides[0]), (1, "right", sides[1])):
        out = sign*songstructures._unit(pit.deck.right*[1., 0., 1.])
        # The shelf never shrinks to nothing: its edge carries the retaining wall.
        width = np.maximum(.3, room[:, int(sign > 0)])[:, None]
        kerb, edge = rim+.25*out, rim+width*out
        rows = 2*np.arange(len(rim)-1)[:, None, None]
        faces = (rows+[[0, 1, 2], [1, 3, 2]]).reshape(-1, 3)
        for name, a, b, slot in (("kerb", rim, kerb, stone), ("shelf", kerb, edge, ground)):
            points = np.stack((a, b), axis=1).reshape(-1, 3)
            if slot == ground:
                uv = np.column_stack(((points[:, 0]-x[0])/np.ptp(x), -(points[:, 2]-z[0])/np.ptp(z)))
            else:
                uv = np.column_stack((pit.deck.distance.repeat(2), np.tile([0., .25], len(rim))))/songmasonry.REPEAT
            nodes += obj_to_kn5.mesh_nodes(f"nocol_touge_{name}_{label}", slot, True, points, uv,
                                           faces if sign > 0 else faces[:, ::-1])
        nodes += songretaining.wall("nocol_touge_retaining_"+label, edge, sign, plan["ground"], stone, songmasonry.REPEAT)
    return nodes


def gutter(pit, left, right, material):
    """The driveable channel on both sides as AC road surface. One iron grate per nine metres."""
    deck, nodes = pit.deck, []
    # The concrete's texture spans the channel once. Whatever lies beyond it, behind the pit, repeats every half metre.
    for sign, side, rim in ((-1, "left", left), (1, "right", right)):
        section = channel(songscenery.runoff_edge(pit, sign), rim, deck.up)
        rows, columns = section.shape[:2]
        reach = np.linalg.norm(section-section[:, :1], axis=2)/GUTTER
        uv = np.stack((reach, np.broadcast_to(deck.distance[:, None]/songasfalto.DRAIN_LENGTH, reach.shape)), axis=2)
        base = np.arange(rows*columns).reshape(rows, columns)[:-1, :-1]
        faces = (base[..., None, None]+np.array([[0, 1, columns], [1, columns+1, columns]])).reshape(-1, 3)
        nodes += obj_to_kn5.mesh_nodes("1ROAD_touge_gutter_"+side, material, True, section.reshape(-1, 3),
                                       uv.reshape(-1, 2), faces if sign > 0 else faces[:, ::-1])
    return nodes


def drain():
    """Mossy concrete with iron grates: (material, image)."""
    paint, image = songasfalto.drain()
    return mountain.replace(paint, name="touge_drain"), image


@lru_cache(maxsize=8)
def _road(panels, lines=True):
    return mountain.road(panels, centre=(YELLOW, (16., 16.)), shade=SHADE, lines=lines)


@songcache.stored
def road_material(panels):
    """The deck's material "song_road" with dark asphalt and the yellow centre line. Pure."""
    return mountain.road_material(panels, _road(panels))


def slope(x, z, seed):
    """Which way the hillside leans, from -1 (falls away) to 1 (climbs), in stretches of about 300 m. Pure."""
    rng = songorbit._random(seed, "touge/slope")
    field = mountain._noise(x, z, 310., rng)+.3*mountain._noise(x, z, 120., rng)
    return np.clip((field-.65)*4.2, -1., 1.)


def relief(x, z, clearance, seed):
    """Metres above the hillside that joins the legs of the road: (near slope, far ridges). Pure."""
    rng = songorbit._random(seed, "touge/relief")
    smooth, noise = mountain._smooth, mountain._noise
    lean = slope(x, z, seed)
    near = smooth((clearance-45.)/170.)*(62.*lean+14.*(noise(x, z, 130., rng)-.5))
    # Open sectors fall towards the plain with its towns. Everywhere else ridges close the horizon.
    closed = smooth((noise(x, z, 1500., rng)-.50)/.16)
    ridges = 70.+90.*noise(x, z, 780., rng)+170.*mountain._ridged(x, z, 1000., rng, 3)
    return near, smooth((clearance-150.)/390.)*(closed*ridges-(1.-closed)*95.)


def benches(x, z, clearance, seed):
    """Metres added right behind the rail: the cut bank on the uphill side, the drop on the valley side. Pure."""
    smooth = mountain._smooth
    lean = slope(x, z, seed)
    # Steepest about 15 m from the centre line at 45 degrees, then back to the hillside.
    return smooth((clearance-6.5)/21.)*smooth((190.-clearance)/110.)*np.where(lean > 0., 14.5, 16.)*lean


def layers(x, z, y, clearance, seed, trodden=0.):
    """Weights of verge grass, rock, bare earth and forest floor, summing to 1. trodden: 0 to 1, bare ground. Pure."""
    rng = songorbit._random(seed, "touge/soil")
    noise, smooth = mountain._noise, mountain._smooth
    steep = np.hypot(*np.gradient(y, z, x))
    rock = smooth((steep-1.05+.2*(noise(x, z, 40., rng)-.5))/.4)
    rock = rock*(1.-trodden)
    earth = (1.-rock)*np.maximum(trodden, .7*smooth((noise(x, z, 60., rng)+.3*noise(x, z, 19., rng)-.93)/.2))
    grass = (1.-rock-earth)*np.maximum(smooth((15.-clearance)/6.), smooth((noise(x, z, 240., rng)-.74)/.1))
    return np.stack((grass, rock, earth, 1.-rock-earth-grass)).clip(0., 1.)


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Bake the hillside, keep its finished surface in plan and plant the forest on it."""
    trace = {}
    xf, zf, yf, cf = mountain.refine(x, z, y, clearance, seed, trace)
    # Forest soil rounds off what the Alpine carver cuts. Only the high ridges keep some of its edges.
    original = mountain._linear(x, z, y, xf, zf)
    yf = original+(yf-original)*(.12+.45*mountain._smooth((cf-170.)/140.))
    yf += benches(xf, zf, cf, seed)
    sites = []
    if verge is not None:
        pit, left, right, room = verge

        def sample(field):
            return lambda px, pz: songalpinefarm.height(xf, zf, field, px, pz)
        sites = songtougesites.choose(pit, (left, right), room, sample(yf), sample(cf), seed, (xf, zf),
                                      (plan or {}).get("stand"))
        yf = songtougesites.level(xf, zf, yf, sites, lambda px, pz: free_ground(px, pz, pit, left, right), LAWN)
        yf = mountain.raised_verge(xf, zf, yf, *verge, lawn=LAWN)
    weights = layers(xf, zf, yf, cf, seed, songtougesites.paved(xf, zf, sites))
    if plan is not None:
        plan["ground"] = xf, zf, yf, cf
        plan["sites"] = sites
        plan["trees"] = trees(xf, zf, yf, cf, weights, seed, verge, sites)
        if "step" in plan:
            plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "touge/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    macro, mask = mountain._macro(xf, zf, tones["colour"], weights), mountain._mask(weights, rng)
    return mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mask, rng, world="touge", layers=LAYERS,
                         cliffs=CLIFFS)


def finish(base, dx, dz):
    """The ground material with this design's photo layers and its images."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


def free_ground(px, pz, pit, left, right):
    """Metres from each point to the nearest collision line or pit apron, 0 on them, up to 20. Pure."""
    # Discs along the road centre reach both lines. The apron on the right gets its own, wide enough for the garages.
    deck = pit.deck
    middle = .5*(left+right)[:, ::2]
    half = .5*np.linalg.norm((right-left)[:, ::2], axis=1)
    cells = {}
    for k, (cx, cz) in enumerate(middle):
        cells.setdefault((int(cx//40), int(cz//40)), []).append(k)
    result = np.full(len(px), 20.)
    where = {}
    for k, key in enumerate(zip((px//40).astype(int), (pz//40).astype(int))):
        where.setdefault(key, []).append(k)
    for (i, j), points in where.items():
        near = [k for di in (-1, 0, 1) for dj in (-1, 0, 1) for k in cells.get((i+di, j+dj), ())]
        if near:
            points, near = np.array(points), np.array(near)
            gap = np.hypot(px[points, None]-middle[near, 0], pz[points, None]-middle[near, 1])-half[near]
            result[points] = np.minimum(result[points], gap.min(axis=1))
    return np.maximum(0., result)


def cover(at):
    """The share of the planted rows that grows at metres beside the road. Pure."""
    start, over, lost = THIN
    kept = 1.-lost*mountain._smooth((at-start)/over)
    return kept-(kept-FEW)*mountain._smooth((at-DENSE)/FADE)


def trees(x, z, y, clearance, weights, seed, verge=None, sites=()):
    """TreeFX placements of the cedar forest, dense beside the road and thinner across the valley. Pure."""
    rng = songorbit._random(seed, "touge/cedars")
    u, v = np.arange(x[0]+5., x[-1]-10., PITCH), np.arange(z[0]+5., z[-1]-10., PITCH)
    px = (u[None]+rng.uniform(0., .85*PITCH, (len(v), len(u)))).ravel()
    pz = (v[:, None]+rng.uniform(0., .85*PITCH, (len(v), len(u)))).ravel()
    at = songalpinefarm.height(x, z, clearance, px, pz)
    roll = rng.random(len(px))
    keep = (at < FAR) & (at > 8.) & (roll < cover(at))
    px, pz, at = px[keep], pz[keep], at[keep]
    rock, earth = (songalpinefarm.height(x, z, w, px, pz) for w in weights[1:3])
    keep = (rock < .45) & (rng.random(len(px)) > .55*earth)
    if verge is not None:
        keep &= free_ground(px, pz, *verge[:3]) > TRUNK
    px, pz, at = px[keep], pz[keep], at[keep]
    foot = songalpinefarm.height(x, z, y, px, pz)-.25
    own = {name: np.divide(*treefx.size(name)[::-1]) for name, *_ in CEDARS}
    share = np.array([c[3] for c in CEDARS])
    kind = rng.choice(len(CEDARS), len(px), p=share/share.sum())
    keep = songtougesites.clear(px, pz, foot+np.array([c[2] for c in CEDARS])[kind], sites)
    px, pz, foot, kind = px[keep], pz[keep], foot[keep], kind[keep]
    result = []
    for k in range(len(px)):
        if k % 2048 == 0:
            songbuild.checkpoint()
        name, low, high, _ = CEDARS[kind[k]]
        result.append(treefx.placement(name, (px[k], foot[k], pz[k]), rng.uniform(0., 360.), rng.uniform(low, high),
                                       own[name]*rng.uniform(.85, 1.05)))
    return result


def _model(name):
    """The forest is denser than an Alpine meadow's edge, so its full crowns give way earlier."""
    return treefx.bin_bytes(name, lod_distances=CEDAR_LOD_M)


def write(ext, plan):
    """Write the forest as TreeFX batches. Return a line for the build log."""
    return "Touge: "+mountain.write_trees(ext, plan["trees"], _model)
