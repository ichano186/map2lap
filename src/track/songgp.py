"""Grand Prix: the hills around a race track, its grass verges and gravel traps.

songgprunoff decides how wide the run-off is and where gravel lies in it, songgpside what stands along it, songgppit the
garages and songgproad the paving. All dimensions in metres."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image

from scenery import treefx
from track import (obj_to_kn5, songalpine as mountain, songalpinefarm, songbuild, songcache, songdesign, songgpside, songmasonry,
                   songorbit, songretaining, songscenery, songstructures, songtougesites)

STEEPEST = .5           # Grass banks a mower and a spectator can still climb: about 27 degrees.
LAYERS, GRADE = songdesign.mountain("grandprix")
CLIFFS = {source: (metres, (GRADE["G"][0], .25, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
# The ground runs on below road and gravel. Without them among the occluders its grass blades would grow through.
CONFIG = (mountain.CONFIG.replace("alpine_terrain", "grandprix_terrain").replace("alpine_cliff_?", "grandprix_cliff_?")
          .replace("OCCLUDING_MATERIALS = song_road, alpine_shoulder, alpine_line",
                   "OCCLUDING_MATERIALS = grandprix_gravel, grandprix_road, grandprix_road_joint, grandprix_shoulder, grandprix_line"))

# The bank of the road fades out within a car's length behind the shoulder.
EASE = 6.
# How far the ground lies under road and run-off. Between two grid points ten metres apart a fading bank of 10 % sags
# up to ten centimetres below their chord.
LAWN = .25
# A retaining wall starts behind the posts of the guardrail on it.
POSTS = .45
# Behind the barrier a service road stays open before the first tree.
CLEAR = 9.
TREES = (("alpine_fir", 15., 25., .30), ("alpine_spruce", 13., 22., .28), ("alpine_maple", 9., 16., .24),
         ("alpine_ash", 9., 15., .18))
PITCH, FAR = 8., 520.
GRAVEL, GRAVEL_TILE = "Gravel043", 3.


def relief(x, z, clearance, seed):
    """Metres above the ground that joins the legs of the track: (gentle ground, wooded hills). Pure."""
    rng = songorbit._random(seed, "grandprix/relief")
    smooth, noise = mountain._smooth, mountain._noise
    near = smooth((clearance-80.)/160.)*(16.*(noise(x, z, 240., rng)-.4)+3.*(noise(x, z, 80., rng)-.5))
    hills = 25.+65.*noise(x, z, 700., rng)+22.*noise(x, z, 300., rng)
    return near, smooth((clearance-140.)/420.)*hills


def woods(x, z, clearance, seed):
    """Share of forest on the grid, 0 on meadows and near the track, 1 in closed woods. Pure."""
    rng = songorbit._random(seed, "grandprix/woods")
    patches = mountain._noise(x, z, 260., rng)+.25*mountain._noise(x, z, 70., rng)
    return mountain._smooth((patches-.60)/.12)*mountain._smooth((clearance-28.)/25.)


def layers(x, z, y, clearance, seed, forest):
    """Weights of mown grass, rock, bare earth and forest floor, summing to 1. Pure."""
    rng = songorbit._random(seed, "grandprix/soil")
    noise, smooth = mountain._noise, mountain._smooth
    rock = smooth((np.hypot(*np.gradient(y, z, x))-.85)/.3)
    earth = (1.-rock)*.35*smooth((noise(x, z, 45., rng)+.3*noise(x, z, 14., rng)-.98)/.2)*smooth((clearance-40.)/40.)
    floor = (1.-rock-earth)*forest
    return np.stack((1.-rock-earth-floor, rock, earth, floor)).clip(0., 1.)


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Bake the hills, keep their finished surface in plan and plant the woods."""
    trace = {}
    xf, zf, yf, cf = mountain.refine(x, z, y, clearance, seed, trace)
    # The Alpine carver cuts ledges. These hills are meadow and soil.
    original = mountain._linear(x, z, y, xf, zf)
    yf = original+.08*(yf-original)
    sites = []
    if verge is not None:
        yf = mountain.raised_verge(xf, zf, yf, *verge, lawn=LAWN, ease=EASE)
        if plan is not None and "runoff" in plan:
            sites, yf = stands(xf, zf, yf, verge[:3], plan["runoff"], seed)
    forest = woods(xf, zf, cf, seed)
    weights = layers(xf, zf, yf, cf, seed, forest)
    if plan is not None:
        plan["ground"] = xf, zf, yf, cf
        plan["sites"] = sites
        plan["trees"] = trees(xf, zf, yf, cf, forest, seed, verge, sites)
        if "step" in plan:
            plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "grandprix/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    macro, mask = mountain._macro(xf, zf, tones["colour"], weights), mountain._mask(weights, rng)
    return mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mask, rng, world="grandprix", layers=LAYERS,
                         cliffs=CLIFFS)


def stands(x, z, y, road, runoff, seed):
    """Places of the grandstands and marshals' cabins, and the ground levelled under them: (sites, heights). Pure.

    road: the PitLane and both collision lines."""
    pit, *sides = road

    def free(px, pz):
        return behind(px, pz, *road)
    sites = songgpside.choose(pit, sides, runoff, lambda px, pz: songalpinefarm.height(x, z, y, px, pz), free, seed)
    return sites, songtougesites.level(x, z, y, sites, free, LAWN)


def finish(base, dx, dz):
    """The ground material with this design's photo layers and its images."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


@lru_cache(maxsize=1)
@songcache.stored
def _pebbles():
    """The gravel photo, washed out to the pale beige of a racetrack's round pebbles, as JPEG bytes. Pure."""
    from track import songkit
    photo = songkit.photo(GRAVEL, "Color")
    grey = photo.mean(axis=2, keepdims=True)
    colour = np.array([196., 178., 146.])*(grey/grey.mean())**.8
    stream = io.BytesIO()
    Image.fromarray(colour.clip(0, 255).astype("uint8")).save(stream, "JPEG", quality=92)
    return stream.getvalue()


def gravel():
    """The gravel's material and image."""
    return mountain._material("grandprix_gravel", "grandprix_gravel.jpg"), ("grandprix_gravel.jpg", _pebbles())


def _across(pit, sign, metres):
    """Points metres (per row) beyond the shoulder on side sign, with the road's bank fading out. Pure."""
    inner, right = songscenery.runoff_edge(pit, sign), pit.deck.right
    points = inner+sign*metres[:, None]*right
    points[:, 1] = inner[:, 1]+sign*right[:, 1]*songstructures.eased(metres, EASE)
    return points


def _strip(name, material, a, b, uv, sign):
    """A band between two rows of points as meshes, without the cells where it has no width."""
    points = np.stack((a, b), axis=1).reshape(-1, 3)
    rows = 2*np.arange(len(a)-1)[:, None, None]
    faces = (rows+[[0, 1, 2], [1, 3, 2]]).reshape(-1, 3)
    corners = points[faces]
    area = np.linalg.norm(np.cross(corners[:, 1]-corners[:, 0], corners[:, 2]-corners[:, 0]), axis=1)
    faces = faces[area > 1e-4]
    if not len(faces):
        return []
    return obj_to_kn5.mesh_nodes(name, material, True, points, uv(points), faces if sign > 0 else faces[:, ::-1])


def bands(pit, sides, runoff, sign):
    """(role, inner points, outer points) from the shoulder to the barrier on side sign. Pure.

    A wide band has rows in between, or a bank that fades out would be cut straight across."""
    k = int(sign > 0)
    # Behind the garages the strip narrows with the apron (songscenery.field_edges).
    width = np.linalg.norm((sides[k]-songscenery.runoff_edge(pit, sign))[:, ::2], axis=1)
    inner, outer = np.minimum(runoff.trap[:, k], width[:, None]).T
    rim = sides[k]
    result = []
    for role, a, b, steps in (("grass", 0*width, inner, 1), ("gravel", inner, outer, 5), ("grass", outer, width, 3)):
        lines = [_across(pit, sign, a+t*(b-a)) for t in np.linspace(0., 1., steps+1)]
        if role == "grass" and steps > 1:
            lines[-1] = rim
        result += [(role, p, q) for p, q in zip(lines, lines[1:])]
    return result


def verge(pit, sides, plan, slots, extent):
    """Grass and gravel between shoulder and barrier, and the walls that carry both above lower ground: KN5 meshes.

    slots: materials of the ground, the gravel and the concrete. extent: the ground's x and z axes, for its map."""
    ground, loose, stone = slots
    x, z = extent
    nodes = []

    def lawn(p):
        return np.column_stack(((p[:, 0]-x[0])/np.ptp(x), -(p[:, 2]-z[0])/np.ptp(z)))

    for sign, label in ((-1, "left"), (1, "right")):
        for i, (role, a, b) in enumerate(bands(pit, sides, plan["runoff"], sign)):
            if role == "grass":
                nodes += _strip(f"1GRASS_gp_verge_{label}_{i}_", ground, a, b, lawn, sign)
            else:
                nodes += _strip(f"1GRAVEL_gp_trap_{label}_{i}_", loose, a, b, lambda p: p[:, ::2]/GRAVEL_TILE, sign)
        lip = sides[int(sign > 0)]+POSTS*sign*songstructures._unit(pit.deck.right*[1., 0., 1.])
        nodes += _strip(f"1GRASS_gp_lip_{label}_", ground, sides[int(sign > 0)], lip, lawn, sign)
        nodes += songretaining.wall("nocol_gp_retaining_"+label, lip, sign, plan["ground"], stone, songmasonry.REPEAT)
    return nodes


def behind(px, pz, pit, left, right):
    """Metres from each point to the barrier or pit apron nearest to it, negative on the track's side. Pure."""
    # Every second row, four metres apart. The barrier turns away from the road by at most 27 degrees.
    centre, across = pit.deck.centre[::2, ::2], pit.deck.right[::2, ::2]
    rims = np.stack([np.linalg.norm((line-pit.deck.centre)[::2, ::2], axis=1) for line in (left, right)])
    result = np.empty(len(px))
    for i in range(0, len(px), 512):
        gap = np.stack((px[i:i+512], pz[i:i+512]), axis=1)[:, None]-centre
        far = np.hypot(gap[..., 0], gap[..., 1])
        side = ((gap*across).sum(axis=2) > 0).astype(int)
        # Another leg of the track with a wide bed can be nearer than the closest centre line.
        result[i:i+512] = (far-rims[side, np.arange(len(centre))]).min(axis=1)
    return result


def trees(x, z, y, clearance, forest, seed, verge=None, sites=()):
    """TreeFX placements of the woods. Pure."""
    rng = songorbit._random(seed, "grandprix/trees")
    u, v = np.arange(x[0]+5., x[-1]-10., PITCH), np.arange(z[0]+5., z[-1]-10., PITCH)
    px = (u[None]+rng.uniform(0., .85*PITCH, (len(v), len(u)))).ravel()
    pz = (v[:, None]+rng.uniform(0., .85*PITCH, (len(v), len(u)))).ravel()
    at, dense = (songalpinefarm.height(x, z, field, px, pz) for field in (clearance, forest))
    # Beyond the first hill one tree in four carries the canopy. A few stand alone on the meadows.
    share = np.maximum(dense*(1.-.75*mountain._smooth((at-150.)/200.)), .012)
    keep = (at < FAR) & (rng.random(len(px)) < share)
    px, pz = px[keep], pz[keep]
    if verge is not None:
        free = behind(px, pz, *verge[:3]) > CLEAR
        px, pz = px[free], pz[free]
    free = songtougesites.clear(px, pz, 0., sites)
    px, pz = px[free], pz[free]
    foot = songalpinefarm.height(x, z, y, px, pz)-.25
    own = {name: np.divide(*treefx.size(name)[::-1]) for name, *_ in TREES}
    odds = np.array([t[3] for t in TREES])
    kind = rng.choice(len(TREES), len(px), p=odds/odds.sum())
    result = []
    for k in range(len(px)):
        if k % 2048 == 0:
            songbuild.checkpoint()
        name, low, high, _ = TREES[kind[k]]
        result.append(treefx.placement(name, (px[k], foot[k], pz[k]), rng.uniform(0., 360.), rng.uniform(low, high),
                                       own[name]*rng.uniform(.85, 1.1)))
    return result


def write(ext, plan):
    """Write the woods as TreeFX batches. Return a line for the build log."""
    return "Grand Prix: "+mountain.write_trees(ext, plan["trees"])
