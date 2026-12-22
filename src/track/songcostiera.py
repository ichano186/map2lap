"""The ground of the Amalfi coast: a road cut into a limestone cliff high above a deep blue sea.

One side of the road is land and the other water, all along. songmars.terrain supplies a hillside through every leg of
the road; shape raises it on the land's side and lets it drop to the sea on the other. Both vanish at the road itself,
so the ground stays continuous where two legs pass each other.
"""

from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from app.paths import ROOT
from scenery import treefx
from track import songalpine as mountain
from track import songalpinefarm, songamalfiroad, songbuild, songdesign, songkarst, songorbit

STEEPEST = 1.6  # Bedded limestone, held in place by macchia and old terrace walls.
# Dry grass, limestone, pebbles and bare earth, the leaf litter under the macchia.
LAYERS, GRADE = songdesign.mountain("amalfi")
STONE = GRADE["G"][0]
CLIFFS = {source: (metres, (STONE, .22, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
# The sea lies FREEBOARD metres under the lowest edge of the road: high enough to look down on boats, low enough to
# read them. The bed is BED metres deep, below any visibility in this water.
FREEBOARD, BED = 19., 14.
# Level ground beside the road in metres where people build, and behind the parapet on the open road: a street with its
# houses needs the depth of a house, a cliff road has none to give.
STREET, LEDGE = 16., 1.2
# Metres of a beach before the bottom falls away: three rows of umbrellas and the cabins behind them.
BEACH = 30.
# Half the length of the mountain over a road tunnel, as in Ha Long.
TUNNEL = songkarst.TUNNEL


def coast_config(config):
    """Use Amalfi's material names for the grass mask, including the village basalt paving. Pure."""
    return config.replace("halong_slabs", songamalfiroad.NAMES[songamalfiroad.BASALT]).replace("halong", "amalfi")


CONFIG = coast_config(songkarst.CONFIG)
# (model, lowest and highest height in metres) on the land's slopes, and their shares.
CANOPY = (("amalfi_pine", 9., 15.), ("amalfi_cypress", 7., 13.), ("amalfi_olive", 3.6, 5.8), ("amalfi_macchia", 1.3, 3.),
          ("amalfi_broom", 1., 2.), ("amalfi_oleander", 1.8, 3.2), ("amalfi_pear", 1.2, 2.4), ("amalfi_agave", .9, 1.7))
HIGH = (.13, .10, .19, .36, .11, .03, .05, .03)
# On the sea's side only what stays under a driver's view, and a rare pine as in every postcard.
LOW = (.012, 0., 0., .52, .20, .05, .118, .10)
height = songkarst.height


def relief(x, z, clearance, seed):
    """No hills and no outer ridge on the coarse grid: shape raises the mountain on one side only. Pure."""
    return np.zeros_like(clearance), np.zeros_like(clearance)


def sea_level(*lines):
    """Height of the water in metres for the edges and centre of the road, each (n, 3). Pure."""
    return float(min(np.asarray(line)[:, 1].min() for line in lines)-FREEBOARD)


def seaward(deck, circuit):
    """Which side of travel the sea is on for the whole road, -1 left or 1 right. A Circuit runs round its mountain; a
    Route has the water outside its bow, as a road round a headland does. Pure."""
    p = deck.centre[:, [0, 2]]
    if circuit:
        q = np.roll(p, -1, axis=0)
        # In AC's axes (x right, z towards the viewer) a positive area turns clockwise, with the outside on the left.
        return -1. if (p[:, 0]*q[:, 1]-q[:, 0]*p[:, 1]).sum() > 0. else 1.
    chord = p[-1]-p[0]
    offset = (p-p[0]) @ np.array([-chord[1], chord[0]])
    return 1. if offset.mean() >= 0. else -1.


def _outline(deck, circuit, side):
    """Corners of the land as (n, 2) x and z: the lap, or the Route with both ends run out and closed far behind. Pure."""
    p = deck.centre[::2][:, [0, 2]]
    if circuit:
        return p
    chord = (p[-1]-p[0])/np.linalg.norm(p[-1]-p[0])
    # Right of travel on the map is (-z, x) of the way ahead.
    inland = -side*np.array([-chord[1], chord[0]])
    far = 20000.
    return np.concatenate(([p[0]-far*chord+far*inland, p[0]-far*chord], p, [p[-1]+far*chord, p[-1]+far*chord+far*inland]))


def land(x, z, deck, circuit, side):
    """Whether each grid point lies on the land's side of the road: (len(z), len(x)) bool. Pure."""
    size = len(x), len(z)
    scale = np.array([(size[0]-1)/np.ptp(x), (size[1]-1)/np.ptp(z)])
    pixels = (_outline(deck, circuit, side)-[x[0], z[0]])*scale
    picture = Image.new("L", size)
    ImageDraw.Draw(picture).polygon([tuple(p) for p in pixels], fill=1)
    return np.asarray(picture, bool)


def _beside(x, z, clearance, deck, circuit):
    """Clearance that counts the straight run-out of a Route's ends as road, so that land and sea meet there without a
    step. Pure."""
    if circuit:
        return clearance
    p, result = deck.centre[:, [0, 2]], clearance.copy()
    chord = (p[-1]-p[0])/np.linalg.norm(p[-1]-p[0])
    for end, way in ((p[0], -chord), (p[-1], chord)):
        dx, dz = x[None, :]-end[0], z[:, None]-end[1]
        along = np.maximum(dx*way[0]+dz*way[1], 0.)
        result = np.minimum(result, np.hypot(dx-along*way[0], dz-along*way[1]))
    return result


def built(d, zones, ramp=90.):
    """Share 0 to 1 of a village at each deck station, easing over ramp metres outside. Pure."""
    share = np.zeros(len(d))
    for a, b in zones:
        share = np.maximum(share, mountain._smooth((np.minimum(d-a, b-d)+ramp)/ramp))
    return share


def shelves(pit, rims, zones, bores, side):
    """Metres of level ground per deck row from the road's centre: (on the land's side, on the sea's). Pure."""
    d = pit.deck.distance
    town, rock = built(d, zones), built(d, bores, 30.)
    # The pit's garages stand on the right of the road. Where that is the sea's side they need a wide shelf.
    apron = mountain._smooth((pit.access_end+70.-abs(pit.offset(d)))/70.)
    inner, outer = ((rims[0], rims[1]) if side > 0 else (rims[1], rims[0]))
    behind = np.maximum.reduce((inner+LEDGE+town*(STREET+5.), rock*(inner+12.), apron*(inner+34.)))
    front = np.maximum.reduce((outer+LEDGE+town*(STREET+4.), rock*(outer+34.), apron*(outer+34.)*(side > 0)))
    return behind, front


def _spread(x, z, clearance, deck, values, reach=420.):
    """Values per deck row at every grid point within reach of the road, their mean beyond. Pure."""
    j, i, row, _, _ = songkarst._nearest(x, z, clearance, deck, reach)
    result = []
    for line in values:
        grid = np.full(clearance.shape, float(np.mean(line)))
        grid[j, i] = line[row]
        result.append(grid)
    return result


def rise(x, z, gap, town, seed):
    """Metres the mountain stands above the road's level at gap metres behind its bench: a rock cut, then a slope of
    changing steepness up to a crest that hides everything behind it. town: share of a village, whose houses climb the
    bare slope. Pure."""
    rng = songorbit._random(seed, "costiera/mountain")
    noise = mountain._noise
    cut = (1.-town)*(2.+13.*mountain._smooth((noise(x, z, 95., rng)-.25)/.5))
    steep = .50+.55*noise(x, z, 230., rng)
    crest = 95.+190.*noise(x, z, 430., rng)
    g = np.maximum(gap, 0.)
    # Behind the last row of houses the wild mountain begins.
    town = town*(1.-mountain._smooth((g-85.)/80.))
    slope = (1.-town)*steep+.66*town
    up = crest*(1.-np.exp(-slope*np.maximum(g-.4*cut, 0.)/crest))
    # Weathered beds: knolls and hollows grow with the distance.
    up += mountain._smooth(g/70.)*(1.-.8*town)*(17.*noise(x, z, 62., rng)+7.*noise(x, z, 26., rng)-9.)
    return np.minimum(2.1*g, cut)+np.maximum(up, 0.)


def drop(x, z, gap, town, seed):
    """Metres the ground lies under the road's level at gap metres in front of its parapet: sheer in one place, a green
    slope in the next. In a village it falls gently enough for houses below the road. Pure."""
    rng = songorbit._random(seed, "costiera/cliff")
    noise = mountain._noise
    sheer = mountain._smooth((noise(x, z, 170., rng)-.30)/.34)
    slope = (1.-town)*(.80+1.55*sheer)+.70*town
    g = np.maximum(gap, 0.)
    ragged = 5.*(noise(x, z, 34., rng)-.5)+2.4*(noise(x, z, 13., rng)-.5)
    return slope*np.maximum(g+ragged*mountain._smooth(g/16.), 0.)


def shore(y, level, town, x, z, seed):
    """Ground y with a beach where it meets the sea: wide under the villages and in some coves, none under a cliff. Pure."""
    rng = songorbit._random(seed, "costiera/beach")
    wide = BEACH*np.maximum(town, .75*mountain._smooth((mountain._noise(x, z, 260., rng)-.62)/.14))
    top = level+1.5
    under = np.maximum(top-y, 0.)
    # The strand falls one in ten, the natural slope goes on behind it.
    strand = np.minimum(.10*under/.75, .10*wide)+np.maximum(under-.75*wide, 0.)
    return np.where(y < top, top-strand, y)


def ground(x, z, base, clearance, side_land, spread, level, seed):
    """Height of land and sea bed on any grid. base: the hillside through the road. spread: level metres from the centre on
    the land's and the sea's side, and the village share. Pure."""
    behind, front, town = spread
    up = base+rise(x, z, clearance-behind, town, seed)
    down = base-drop(x, z, clearance-front, town, seed)
    down = np.maximum(shore(down, level, town, x, z, seed), level-BED)
    # The mountain ends behind its crest, under water: 600 m from the road the grid ends.
    edge = np.minimum.outer(np.minimum(z-z[0], z[-1]-z), np.minimum(x-x[0], x[-1]-x))
    return level-BED+(np.where(side_land, up, np.minimum(down, base))-level+BED)*mountain._smooth((edge-25.)/190.)


def shape(x, z, y, clearance, seed, plan, verge, trace=None):
    """The finished ground on the fine grid: (x, z, height, clearance, village share). Stores the sea level, the sea's
    side, tunnels and the land mask in plan.

    verge: (pit, left, right, room) as raised_verge takes them."""
    pit, left, right = verge[:3]
    deck, zones = pit.deck, plan.get("zones", [])
    level = plan["sea"] = sea_level(left, right, deck.centre)
    side = plan["side"] = seaward(deck, pit.circuit)
    rims = np.stack([np.linalg.norm((r-deck.centre)[:, [0, 2]], axis=1) for r in (left, right)])
    plan["tunnels"] = tunnels(pit, zones, seed)
    plan["bores"] = [(s-TUNNEL, s+TUNNEL) for s in plan["tunnels"]]
    lines = (*shelves(pit, rims, zones, plan["bores"], side), built(deck.distance, zones))

    def form(gx, gz, base, clear):
        near = _beside(gx, gz, clear, deck, pit.circuit)
        spread = _spread(gx, gz, clear, deck, lines)
        return ground(gx, gz, base, near, land(gx, gz, deck, pit.circuit, side), spread, level, seed), spread
    coarse, _ = form(x, z, y, clearance)
    xf, zf, carved, cf = mountain.refine(x, z, coarse, clearance, seed, {} if trace is None else trace)
    base = height((x, z, y), *np.meshgrid(xf, zf))
    fine, spread = form(xf, zf, base, cf)
    town = spread[2]
    # The carver cuts gorges into the massif. Near the road, in the villages and on the shore the drawn profile stands.
    near = 1.-mountain._smooth((cf-38.)/45.)
    keep = np.maximum.reduce((near, town*mountain._smooth((240.-cf)/60.), 1.-mountain._smooth((fine-level-6.)/10.)))
    # A gully or a buttress, not a pit: the carver knows neither the road nor the sea beside it.
    yf = fine+(1.-keep)*np.clip(carved-fine, -16., 30.)
    dry = land(xf, zf, deck, pit.circuit, side)
    yf = np.where(dry & (cf < 420.), np.maximum(yf, level+3.), yf)
    yf = mountain.raised_verge(xf, zf, yf, *verge)
    plan["land"], plan["town"] = dry, town*(cf < 200.)
    plan["bared"] = songkarst._under(xf, zf, cf, deck, plan["bores"])
    return xf, zf, yf, cf, town


def tunnels(pit, zones, seed):
    """Deck stations of headlands with a road tunnel, about one for every two and a half kilometres. The rules for a fitting
    place are songkarst's; the sea never changes sides here. Pure."""
    return songkarst.tunnels(pit, zones, seed, every=2500.)


def layers(x, z, y, clearance, town, seed, level):
    """Dry grass, limestone, pebbles and earth, macchia floor as four shares that add up to one. Pure."""
    rng = songorbit._random(seed, "costiera/soil")
    noise, smooth = mountain._noise, mountain._smooth
    slope = np.hypot(*np.gradient(y, z, x))
    rock = smooth((slope-.98+.40*(noise(x, z, 38., rng)-.5)+.2*(noise(x, z, 12., rng)-.5))/.40)
    beach = 1.-smooth((y-level-1.9-.8*noise(x, z, 30., rng))/.9)
    path = .5*smooth((noise(x, z, 40., rng)-.66)/.2)
    pebbles = (1.-rock*(1.-beach))*np.maximum(beach, path)
    rock = np.minimum(rock, 1.-pebbles)
    litter = (1.-rock-pebbles)*smooth((noise(x, z, 120., rng)+.4*noise(x, z, 36., rng)-.42)/.3)*smooth((clearance-15.)/12.)
    return np.stack((1.-rock-pebbles-litter, rock, pebbles, litter)).clip(0., 1.)


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Terrain nodes with their maps and paints, as songalpine.landscape. Stores ground and trees in plan."""
    trace = {}
    plan = {} if plan is None else plan
    xf, zf, yf, cf, town = shape(x, z, y, clearance, seed, plan, verge, trace)
    level = plan["sea"]
    weights = layers(xf, zf, yf, cf, town, seed, level)
    plan["terrain"], plan["rice"] = (xf, zf, yf, cf), np.zeros_like(yf)
    plan["trees"] = trees(xf, zf, yf, cf, weights, plan, seed)
    if "step" in plan:
        plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "costiera/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    # Under water the bed darkens within a few metres. The edge of the ground is never seen.
    colour = tones["colour"] = tones["colour"]*(1.-.6*mountain._smooth((level-yf)/6.))
    macro = mountain._macro(xf, zf, colour, weights)
    return mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mountain._mask(weights, rng), rng,
                         world="amalfi", layers=LAYERS, cliffs=CLIFFS)


def finish(base, dx, dz):
    """Ground and cliff maps in the warm grey of the coast's limestone."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


@lru_cache(maxsize=None)
def plant_bounds(name):
    """TreeFX height, lowest leaf and crown radius in metres. A distant spray can be wider than the close-up leaves."""
    tree = treefx.read_bin(Path(ROOT, "assets/music", name+".bin"))
    points = np.concatenate([p["pos"] for lod in tree["lods"] for p in lod["parts"]])
    return tree["height"], float(points[:, 1].min()), float(np.hypot(points[:, 0], points[:, 2]).max())


def plant(name, pos, size, rng):
    """One TreeFX placement of a plant size metres high at pos. Pure given rng."""
    return {"model": name, "pos": [round(float(v), 2) for v in pos], "angle": int(rng.integers(360)),
            "size": round(size/plant_bounds(name)[0], 3), "width": 1.}


def trees(x, z, y, clearance, weights, plan, seed):
    """Macchia, pines, cypresses and olives, thinning out where only the skyline shows. On the sea's side of the road no
    crowns stand between a driver and the water."""
    rng = songorbit._random(seed, "costiera/macchia")
    rock, level = weights[1], plan["sea"]
    pitch = max(x[1]-x[0], z[1]-z[0])
    dry = plan["land"]
    viable = (clearance > 14.+pitch) & (clearance < 520.) & (y > level+3.) & (rock < .75) & (plan["bared"] < .1)
    viable[-1, :] = viable[:, -1] = False
    j, i = np.nonzero(viable)
    # Shrubs grow in drifts with open grass between them.
    drift = .25+.95*mountain._smooth((mountain._noise(x, z, 46., rng)-.32)/.3)
    chance = min(1., (pitch/4.6)**2)*drift[j, i]*(1.-.55*rock[j, i])*(1.-.6*plan["town"][j, i])
    chance *= 1.-.78*mountain._smooth((clearance[j, i]-120.)/200.)
    keep = rng.random(len(i)) < chance
    j, i = j[keep], i[keep]
    px, pz = x[i]+rng.random(len(i))*pitch, z[j]+rng.random(len(j))*pitch
    ground_at = songalpinefarm.height(x, z, y, px, pz)
    up, low = rng.choice(len(CANOPY), len(i), p=HIGH), rng.choice(len(CANOPY), len(i), p=np.array(LOW)/sum(LOW))
    # Right behind the rock cut a tall crown would lean over the road.
    species = np.where(dry[j, i] & (clearance[j, i] > 26.), up, low)
    result = []
    for k, point in enumerate(zip(px, ground_at-.18, pz)):
        if k % 512 == 0:
            songbuild.checkpoint()
        name, small, tall = CANOPY[species[k]]
        result.append(plant(name, point, rng.uniform(small, tall), rng))
    return result


def _model(name):
    """The TreeFX mesh of a plant. Pure."""
    return Path(ROOT, "assets/music", name+".bin").read_bytes()


def write(ext, plan):
    """Write the plants of the coast as TreeFX batches. Returns the log line."""
    return "Amalfi: "+mountain.write_trees(ext, plan["trees"], _model)
