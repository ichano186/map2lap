"""The green slopes above Favelas. Round rock domes, settled spurs and Atlantic forest."""

from functools import lru_cache
from pathlib import Path

import numpy as np

from app.paths import ROOT
from scenery import treefx
from track import songalpine as mountain
from track import songbuild, songorbit

STEEPEST = 1.65  # Steep, bare sides of a granite dome above the much gentler inhabited spurs.
LAYERS = {"R": ("Grass004", "tijuca_moss", 3.), "G": ("marble_cliff_05", "tijuca_rock", 34.),
          "B": ("Ground112", "tijuca_earth", 6.), "A": ("Ground048", "tijuca_forest", 4.)}
STONE = (112, 104, 99)
GRADE = {"R": ((78, 105, 46), .76, .86, .32), "G": (STONE, .22, 1.16, .43),
         "B": ((133, 86, 62), .39, .87, .27), "A": ((50, 76, 43), .42, .95, .38)}
CLIFFS = {source: (metres, (STONE, .22, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
CONFIG = """
[SHADER_REPLACEMENT_...]
MATERIALS = favelas_terrain, favelas_cliff_?
CAST_SHADOWS = TERRAIN

[TREES]
LIST_0 = trees/trees.txt
"""
# The two pasture meshes are the jacaranda and small broadleaf scans from the Alpine library.
CANOPY = (("alpine_maple", 13., 21.), ("alpine_ash", 8., 14.), ("rio_embauba", 8., 14.),
          ("rio_jucara", 10., 17.))
UNDERSTORY = (("jungle_bush", 1.2, 2.8), ("shrub_flowers", .9, 2.), ("rio_banana", 2.8, 5.2))
# The full broadleaf scans (23–42k triangles each) cover the roadside and the first rows up the hill.
# Beyond 110 m the overlapping canopy hides small branches. Beyond 300 m a 20 m crown spans under
# four degrees and CSP's baked far image carries its silhouette.
CANOPY_LOD_M = (110, 300)


def relief(x, z, clearance, seed):
    """Metres above the deck basin on the coarse terrain grid. Pure."""
    rng = songorbit._random(seed, "tijuca/domes")
    smooth, noise = mountain._smooth, mountain._noise
    # Long, buildable shoulders in front, with bare domes rising out of the tree belt behind them.
    hills = noise(x, z, 460., rng)
    shelf = smooth((clearance-48.)/174.) * (42. + 38.*hills + 8.*noise(x, z, 116., rng))
    rock = noise(x, z, 330., rng) + .22*noise(x, z, 92., rng)
    spine = 128. + 83.*noise(x, z, 840., rng)
    domes = 209.*smooth((rock-.46)/.51) + 52.*mountain._ridged(x, z, 360., rng, 3)
    return shelf, smooth((clearance-160.)/352.)*(spine+domes)


def layers(x, z, y, clearance, seed):
    """Moss, gneiss, wet earth and shaded forest floor, sharing a single mask with the rock faces. Pure."""
    rng = songorbit._random(seed, "tijuca/soil")
    noise, smooth = mountain._noise, mountain._smooth
    slope = np.hypot(*np.gradient(y, z, x))
    rock = smooth((slope-.76+.13*(noise(x, z, 45., rng)-.5))/.39)
    # Rain washes red soil onto the flanks, leaving the steep rock and the forested hollows distinct.
    open_soil = smooth((noise(x, z, 94., rng) + .24*noise(x, z, 28., rng)-.79)/.34)
    earth = (1.-rock)*np.maximum(.72*open_soil, .6*smooth((40.-clearance)/25.))
    forest = (1.-rock-earth)*smooth((noise(x, z, 186., rng)+.4*noise(x, z, 62., rng)-.24)/.42)
    return np.stack((1.-rock-earth-forest, rock, earth, forest)).clip(0., 1.)


def terraces(x, z, clearance, seed):
    """Local hill rise in metres to bring the upper streets into view above the first block. Pure."""
    rng = songorbit._random(seed, "tijuca/terraces")
    # Even six lanes plus the pit and its gutter fit within 42 m of the centre. Leave that band untouched.
    scale = mountain._smooth((clearance-42.)/52.) * mountain._smooth((285.-clearance)/112.)
    return scale*(6.+21.*mountain._noise(x, z, 265., rng))


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Carve the high faces and keep the gentler slope under the houses. Store the finished surface in plan."""
    trace = {}
    xf, zf, yf, cf = mountain.refine(x, z, y, clearance, seed, trace)
    # Keep a rolling hillside for the neighbourhoods. Erosion grows stronger above the last roofline.
    original = mountain._linear(x, z, y, xf, zf)
    yf = original + (yf-original)*(.12+.65*mountain._smooth((cf-155.)/115.))
    yf += terraces(xf, zf, cf, seed)
    if verge is not None:
        yf = mountain.raised_verge(xf, zf, yf, *verge)
    weights = layers(xf, zf, yf, cf, seed)
    if plan is not None:
        plan["terrain"] = xf, zf, yf, cf
        plan["trees"] = trees(xf, zf, yf, cf, weights, seed)
        if "step" in plan:
            plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "tijuca/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    macro = mountain._macro(xf, zf, tones["colour"], weights)
    mask = mountain._mask(weights, rng)
    return mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mask, rng,
                         world="favelas", layers=LAYERS, cliffs=CLIFFS)


def finish(base, dx, dz):
    """Ground and cliff maps with the same cool, damp weathering."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


def height(grid, px, pz):
    """Ground at (px, pz) on the actual triangle of the refined grid, before vertical face displacement. Pure."""
    x, z, y = grid[:3]
    i = np.clip(np.searchsorted(x, px)-1, 0, len(x)-2)
    j = np.clip(np.searchsorted(z, pz)-1, 0, len(z)-2)
    a, b = (px-x[i])/(x[i+1]-x[i]), (pz-z[j])/(z[j+1]-z[j])
    lt, rt, lb, rb = y[j, i], y[j, i+1], y[j+1, i], y[j+1, i+1]
    return np.where(a+b <= 1., lt+a*(rt-lt)+b*(lb-lt), rb+(1.-a)*(lb-rb)+(1.-b)*(rt-rb))


@lru_cache(maxsize=3)
def _height(name):
    """The Blender plant's height in metres from the packed TreeFX mesh."""
    return treefx.read_bin(Path(ROOT, "assets/music", name+".bin"))["height"]


def tree(species, pos, rng):
    """One of the (model, low, high) species at pos. Angle in degrees and target height in metres."""
    name, low, high = species
    size, angle = rng.uniform(low, high), rng.uniform(0., 360.)
    if name.startswith("rio_"):
        return {"model": name, "pos": [round(float(v), 2) for v in pos], "angle": round(angle) % 360,
                    "size": round(size/_height(name), 3), "width": 1.}
    h, w = treefx.size(name)
    return treefx.placement(name, pos, angle, size, w/h)


def trees(x, z, y, clearance, weights, seed):
    """Distant trees on vegetated ground. The street planner owns the first fifty metres including the pit."""
    rng = songorbit._random(seed, "tijuca/canopy")
    _, rock, _, forest = weights
    # A crown reaches its neighbours on a 7 m pitch. Thin stands behind the first two ridges.
    pitch = max(x[1]-x[0], z[1]-z[0])
    viable = (clearance > 50.+pitch) & (clearance < 470.) & (rock < .12) & (forest > .25)
    viable[-1, :] = viable[:, -1] = False
    j, i = np.nonzero(viable)
    chance = min(1., (pitch/7.)**2) * forest[j, i] * (1.-.84*mountain._smooth((clearance[j, i]-162.)/190.))
    keep = rng.random(len(i)) < chance
    j, i = j[keep], i[keep]
    px, pz = x[i]+rng.random(len(i))*(x[i+1]-x[i]), z[j]+rng.random(len(j))*(z[j+1]-z[j])
    h = height((x, z, y), px, pz)-.24
    species = rng.choice(len(CANOPY), len(i), p=(.44, .23, .22, .11))
    result = []
    for k, point in enumerate(zip(px, h, pz)):
        if k % 512 == 0:
            songbuild.checkpoint()
        result.append(tree(CANOPY[species[k]], point, rng))
    return result


def _model(name):
    """Keep the original TreeFX meshes and tune the pasture scans' viewing distances for this forest."""
    if name.startswith("rio_"):
        return Path(ROOT, "assets/music", name+".bin").read_bytes()
    if name in treefx.PASTURE_TREES:
        return treefx.bin_bytes(name, lod_distances=CANOPY_LOD_M)
    return treefx.bin_bytes(name)


def write(ext, plan):
    """Write shaded forest and roadside foliage in the shared TreeFX batches."""
    return "Favelas: "+mountain.write_trees(ext, plan["trees"], _model)
