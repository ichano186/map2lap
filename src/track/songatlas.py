"""The Moroccan song landscape. Wind cuts dunes in the valley, water cuts the High Atlas beyond it."""
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.paths import ROOT
from scenery import treefx
from track import songalpine as mountain
from track import songorbit

# Sand, sandstone, broken stone and irrigated ground in the same channels as the Alpine pass. The cliff baker
# carries G, B and R onto the faces, so palms and the darker oasis layer must stay in the flat valley.
LAYERS = {"R": ("Gravel040", "atlas_sand", 3.), "G": ("marble_cliff_05", "atlas_stone", 36.),
          "B": ("Ground112", "atlas_scree", 6.), "A": ("Ground048", "atlas_grove", 4.)}
# Mean sRGB and the retained hue, grain and broad contrast of the detail scans. Keep the rock's rust colour across
# every join between the ground and the carved, vertically mapped cliff mesh.
STONE = (183, 109, 77)
GRADE = {"R": ((226, 178, 124), .25, .48, .16), "G": (STONE, .22, 1.1, .32),
         "B": ((189, 133, 95), .3, .81, .21), "A": ((122, 114, 68), .55, .8, .25)}
CLIFFS = {source: (metres, (STONE, .22, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
STEEPEST = mountain.STEEPEST
CONFIG = """
[SHADER_REPLACEMENT_...]
MATERIALS = morocco_terrain, morocco_cliff_?
CAST_SHADOWS = TERRAIN

[TREES]
LIST_0 = trees/trees.txt
"""
PALMS = {"palm": "atlas_date", "palm_b": "atlas_dateb"}


def relief(x, z, clearance, seed):
    """Metres of wind-blown sand and folded rock above the route's basin, on the songmars grid. Pure."""
    rng = songorbit._random(seed, "morocco/relief")
    wind = rng.uniform(0., 2.*np.pi)
    along = x*np.cos(wind)+z[:, None]*np.sin(wind)
    across = z[:, None]*np.cos(wind)-x*np.sin(wind)
    # Sand waves about 130 m apart, one long windward face followed by a much shorter slip face.
    phase = along/21.+1.9*mountain._noise(x, z, 220., rng)+.47*np.sin(across/35.)
    dunes = 8.*np.sin(phase+.46*np.sin(phase-1.6))+3.*(mountain._noise(x, z, 65., rng)-.5)
    # The road leaves its 50 m clear apron, then runs below red scarps interspersed with open views of the Atlas.
    # Let the first shelf fall away where the valley widens. Behind it a continuous high ridge hides the grid edge.
    shelf = mountain._smooth((mountain._noise(x, z, 510., rng)-.32)/.43)
    rise = mountain._smooth((clearance-65.)/155.)
    ridge = mountain._ridged(x, z, 740., rng)
    far = mountain._smooth((clearance-140.)/440.)
    return dunes, rise*shelf*(60.+75.*ridge)+far*(108.+270.*ridge)


def layers(x, z, y, clearance, seed, crest):
    """Sand, rock, scree and groves at the feet of the hills. Each vertex's four weights sum to one. Pure."""
    rng = songorbit._random(seed, "morocco/wash")
    slope = np.hypot(*np.gradient(y, z, x))
    rock = mountain._smooth((slope-.52)/.40)
    # Loose talus in the gullies and winding channels of bleached gravel on the valley floor.
    channel = mountain._noise(x, z, 245., rng)+.24*mountain._noise(x, z, 66., rng)-.62
    wash = mountain._smooth((.092-abs(channel))/.065)
    scree = (1.-rock)*np.maximum(wash, mountain._smooth((slope-.24-.13*crest)/.34))
    # Water still reaches some margins of the dry river bed. Beyond the floodplain the dunes stay bare.
    fertile = mountain._smooth((mountain._noise(x, z, 205., rng)-.44)/.28)
    bank = mountain._smooth((.25-abs(channel))/.15)*mountain._smooth((250.-clearance)/90.)
    # Dense palm gardens occupy broad patches beyond the channel. The oldest stands close their canopy.
    garden = mountain._smooth((mountain._noise(x, z, 330., rng)-.62)/.20)
    water = np.maximum(bank*fertile, garden*mountain._smooth((235.-clearance)/100.))
    grove = (1.-rock-scree)*water*mountain._smooth((.37-slope)/.19)
    return np.stack((1.-rock-scree-grove, rock, scree, grove)).clip(0., 1.)


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Sculpt songmars' grid, return materials, images and meshes, and keep the final grid and groves for the medina."""
    trace = {}
    xf, zf, yf, cf = mountain.refine(x, z, y, clearance, seed, trace)
    if verge is not None:
        yf = mountain.raised_verge(xf, zf, yf, *verge)
    if plan is not None and "coast" in plan:
        plan["coast"](xf, zf, yf, cf)
    weights = layers(xf, zf, yf, cf, seed, trace["crest"])
    if plan is not None:
        plan["terrain"] = xf, zf, yf, cf
        plan["trees"] = trees(xf, zf, yf, cf, weights, seed)
    if plan and "step" in plan:
        plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "morocco/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    # The folded beds are richest in iron oxide on the darker ledges. Strengthen their red against the pale sand.
    level = yf+tones["fold"]
    bands = np.interp(level, tones["steps"], tones["beds"])
    warm = (.085*weights[1]+.045*weights[2])*np.clip(.6-bands, 0., 1.)
    tones["colour"][1] *= 1.-warm
    tones["colour"][2] *= 1.-1.4*warm
    macro = mountain._macro(xf, zf, tones["colour"], weights)
    mask = mountain._mask(weights, rng)
    return mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mask, rng,
                         world="morocco", layers=LAYERS, cliffs=CLIFFS)


def runoff():
    """Daylight gravel at the track shares both maps of the valley sand. Pure."""
    base = mountain._material("morocco_runoff", "atlas_sand.dds")
    base.shader = "ksPerPixelNM"
    base.maps.append(("txNormal", 1, "atlas_sand_nm.dds"))
    return base


def finish(base, dx, dz):
    """The terrain's daylight material and its four colour and normal pairs at the grid's real-world scale."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


@lru_cache(maxsize=2)
def _height(name):
    """The date palm's authored height, including its upright young leaves."""
    return treefx.read_bin(Path(ROOT, "assets/music", name+".bin"))["height"]


def tree(name, pos, angle, height):
    """Place a TreeFX specimen at pos (AC metres) with angle in degrees and height in metres."""
    if name in PALMS:
        return {"model": PALMS[name], "pos": [round(float(v), 2) for v in pos], "angle": float(round(angle) % 360),
                "size": round(float(height)/_height(PALMS[name]), 3), "width": 1.}
    h, w = treefx.size(name)
    return treefx.placement(name, pos, angle, height, w/h)


def trees(x, z, y, clearance, weights, seed):
    """TreeFX groves, thorn trees on the banks and open scrub. The medina owns the first 50 m including the pit."""
    rng = songorbit._random(seed, "morocco/palms")
    sand, rock, scree, grove = weights
    # A mature palm needs about 5 m of trunk spacing. Use one irregular candidate per such square on the floodplain,
    # thinning the empty ground much more aggressively than the river banks. No trees on unstable talus.
    pitch = max(x[1]-x[0], z[1]-z[0])
    margin = 50.+pitch
    viable = (clearance > margin) & (clearance < 270.) & (rock < .01) & (np.hypot(*np.gradient(y, z, x)) < .32)
    viable[-1, :] = viable[:, -1] = False
    j, i = np.nonzero(viable)
    chance = np.minimum(1., (pitch/5.)**2)*(.007*sand+grove+.022*scree)
    taken = rng.random(len(j)) < chance[j, i]
    j, i = j[taken], i[taken]
    a, b = rng.random((2, len(j)))
    px, pz = x[i]+a*(x[i+1]-x[i]), z[j]+b*(z[j+1]-z[j])
    # Interpolate on the same triangles that are drawn, then sink the roots slightly into the slope.
    lt, rt, lb, rb = y[j, i], y[j, i+1], y[j+1, i], y[j+1, i+1]
    foot = np.where(a+b <= 1., lt+a*(rt-lt)+b*(lb-lt), rb+(1.-a)*(lb-rb)+(1.-b)*(rt-rb))
    result = []
    for k, angle in enumerate(rng.uniform(0., 360., len(px))):
        wet = grove[j[k], i[k]]
        roll = rng.random()
        if roll < .65*wet:
            kind, low, high = ("palm", 11., 18.) if rng.random() < .55 else ("palm_b", 8., 13.)
        elif roll < wet:
            kind, low, high = "olive", 3.5, 6.
        elif roll < .16:
            kind, low, high = "acacia", 4., 8.
        else:
            kind, low, high = "dry_shrub", .65, 1.5
        result.append(tree(kind, (px[k], foot[k]-.12, pz[k]), angle, rng.uniform(low, high)))
    return result


def clear(plan, plots):
    """Keep crowns out of building plots, each given as (x, z, radius) in metres."""
    plants = plan["trees"]
    if not plants:
        return
    x, _, z = np.asarray([t["pos"] for t in plants]).T
    # Use a sorted axis so each house checks only trees close enough to touch its plot.
    order = np.argsort(x)
    sorted_x = x[order]
    keep = np.ones(len(x), bool)
    for cx, cz, radius in plots:
        reach = radius+5.  # half the span of a mature date palm
        start, stop = np.searchsorted(sorted_x, (cx-reach, cx+reach))
        idx = order[start:stop]
        keep[idx] &= np.hypot(x[idx]-cx, z[idx]-cz) > reach
    plan["trees"] = [t for t, ok in zip(plants, keep) if ok]


def _model(name):
    """The date palm's packed TreeFX model, or a tree from the shared library."""
    return Path(ROOT, "assets/music", name+".bin").read_bytes() if name in PALMS.values() else treefx.bin_bytes(name)


def write(ext, plan):
    """Write all palms, shrubs and trees of the landscape and medina into the track's TreeFX directory."""
    return "Morocco: "+mountain.write_trees(ext, plan["trees"], _model)
