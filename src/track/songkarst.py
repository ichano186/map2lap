"""The ground of Ha Long: a coast of rice terraces and jungle slopes that falls into an emerald sea.

songmars.terrain supplies the hillside that carries the road. shape lets it fall below sea level away from the road, so
the coast follows the song: a wide shelf of paddies here, open water beside the wall there. The limestone towers are
models (songhalong.towers), because a height grid cannot hold a wall that leans out over the water.
"""

from functools import lru_cache
import io
from pathlib import Path

import numpy as np
from PIL import Image

from app.paths import ROOT
from scenery import treefx
from track import songalpine as mountain
from track import songalpinefarm, songbuild, songdesign, songlandscape, songorbit, songtijuca
from track.songpit import RUNOUT

STEEPEST = 1.2  # Weathered limestone slopes that still hold jungle.
# Paddy and verge grass, tower limestone, wet red earth with shingle at the waterline, jungle floor.
LAYERS, GRADE = songdesign.mountain("halong")
STONE = GRADE["G"][0]
CLIFFS = {source: (metres, (STONE, .22, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
# The sea lies FREEBOARD metres under the lowest edge of the road: close enough for the water to fill the view beside
# the wall, far enough for a beach below the verge. The bed is BED metres deep, below any visibility in this water.
FREEBOARD, BED = 5., 12.
BLOCK = 24  # Grid points a side that _nearest compares with one stretch of road.
# Land kept around the road centre in metres where people build: a village street with its houses, or the pit with its
# garages. Elsewhere only LEDGE metres are left behind the parapet, or a driver would never see the water.
SHELF, LEDGE = 45., 3.5
# Fall of the shore bank in metres per metre: rubble and rock, about 40 degrees.
BANK = .85
# A paddy bank is about a man's chest high. Taller steps would need stone walls.
STEP = 1.25
# A family's paddy measures about PLOT metres, and FLOODED is the share just planted: a mirror with seedlings in it.
PLOT, FLOODED = (38., 23.), .3
# The bay stays on one side of the road for about COVE metres, then changes over. Fields and jungle lie on the other.
COVE = 1100.
# Half the length in metres of the mountain over a road tunnel (tools/data/music/build_halong_karst.py, TUNNEL).
TUNNEL = 95.
CONFIG = mountain.CONFIG.split("; The mountains cast")[0].replace("alpine_terrain", "halong_terrain").replace(
    "song_road, alpine_shoulder", "song_road, halong_patched, halong_slabs, halong_shoulder, halong_concrete") + """
[SHADER_REPLACEMENT_...]
MATERIALS = halong_terrain, halong_cliff_?
CAST_SHADOWS = TERRAIN

[TREES]
LIST_0 = trees/trees.txt
"""
# (model, lowest and highest height in metres). The broadleaf scans stand for banyans and lychees.
CANOPY = (("alpine_maple", 10., 17.), ("alpine_ash", 7., 12.), ("rio_embauba", 7., 12.), ("rio_jucara", 9., 15.),
          ("halong_bamboo", 8., 13.), ("rio_banana", 3., 5.2), ("halong_fan", 4., 7.5), ("halong_bush", 1.8, 3.4))
CHANCE = (.20, .15, .10, .13, .16, .08, .10, .08)
LODS = (110, 300)
# Bamboo and palms lose nine leaves in ten with their first change of detail, plain to see beside the road at 90 m.
PLANT_LODS = (200, 350, 600)
height = songtijuca.height


def sea_level(*lines):
    """Height of the water in metres for the edges and centre of the road, each (n, 3). Pure."""
    return float(min(np.asarray(line)[:, 1].min() for line in lines)-FREEBOARD)


def relief(x, z, clearance, seed):
    """Low hills on the coarse grid in metres, and no outer ridge: the horizon belongs to the sea. Pure."""
    rng = songorbit._random(seed, "karst/hills")
    hills = 24.*mountain._noise(x, z, 330., rng)+4.*mountain._noise(x, z, 130., rng)
    return mountain._smooth((clearance-55.)/90.)*hills, np.zeros_like(clearance)


def open_road(pit, zones, station, margin):
    """Whether a deck station lies clear of the villages, the pit and both ends of the road. Pure."""
    d = pit.deck.distance
    if any(a-margin < station < b+margin for a, b in zones):
        return False
    if abs(pit.offset(station)) < pit.access_end+margin+30.:
        return False
    return pit.circuit or pit.origin+margin < station < d[-1]-RUNOUT-margin


def straightness(deck, station, reach=30.):
    """Sideways bend in metres over the stretch an arch covers. Pure."""
    p, _, _ = deck.frame(np.array([station-reach, station, station+reach]))
    return float(np.linalg.norm(((p[0]+p[2])/2.-p[1])[[0, 2]]))


def headlands(pit, zones, seed):
    """Deck stations where rock spans the road, about one for every two kilometres, on its straightest open stretches.
    The land stays wide there to carry both feet. Pure."""
    rng, deck = songorbit._random(seed, "karst/headlands"), pit.deck
    stations = [s for s in np.arange(60., deck.distance[-1]-60., 14.) if open_road(pit, zones, s, 45.)]
    result = []
    for s in sorted(stations, key=lambda s: straightness(deck, s)+rng.uniform(0., 2.5)):
        if len(result) < max(1, round(deck.distance[-1]/2200.)) and all(abs(s-t) > 900. for t in result):
            result.append(float(s))
    return result


def tunnels(pit, zones, seed, every=3200.):
    """Deck stations of mountains with a road tunnel, about one for every so many metres: open, nearly straight and with
    no other leg of the road under the rock, by preference where the bay changes sides. Pure."""
    rng, deck = songorbit._random(seed, "karst/tunnels"), pit.deck
    side, plan = seaward(deck, seed), deck.centre[:, [0, 2]]
    fits = []
    for s in np.arange(TUNNEL+30., deck.distance[-1]-TUNNEL-30., 14.):
        # Bent any tighter, the inner flank of the mountain would fold over itself.
        if not open_road(pit, zones, s, TUNNEL+15.) or straightness(deck, s, TUNNEL) > 26.:
            continue
        away = np.hypot(*(plan-deck.frame(s)[0][[0, 2]]).T)
        if np.any(away[abs(deck.distance-s) > 1.6*TUNNEL] < TUNNEL+50.):
            continue
        cost = straightness(deck, s, TUNNEL)/4.+5.*abs(np.interp(s, deck.distance, side))+rng.uniform(0., 2.)
        fits.append((cost, float(s)))
    result = []
    for _, s in sorted(fits):
        if len(result) < max(1, round(deck.distance[-1]/every)) and all(abs(s-t) > 1100. for t in result):
            result.append(s)
    return result


def seaward(deck, seed):
    """Side of the bay along the road per deck row, from -1 (left) to 1 (right). Where it changes, over about 260 m, the
    road runs inland. Pure."""
    rng = songorbit._random(seed, "karst/cove")
    d, side = deck.distance, rng.choice((-1., 1.))
    knots, signs = [0.], [side]
    while knots[-1] < d[-1]:
        knots.append(knots[-1]+COVE*rng.uniform(.6, 1.3))
        signs.append(-signs[-1])
    k = np.searchsorted(knots, d, side="right")-1
    ease = mountain._smooth((d-np.array(knots)[k])/260.)
    now = np.array(signs)[k]
    return np.where(k > 0, now*(2.*ease-1.), now)


def bayside(x, z, clearance, deck, seed, reach=np.inf):
    """Share of each grid point in the bay's side of the road, 0 to 1, zero beyond reach metres. Pure."""
    j, i, row, _, _ = _nearest(x, z, clearance, deck, reach)
    offset = np.stack((x[i], z[j]), axis=1)-deck.centre[row][:, [0, 2]]
    across = np.sign((offset*deck.right[row][:, [0, 2]]).sum(axis=1))
    result = np.zeros(clearance.shape)
    result[j, i] = mountain._smooth((across*seaward(deck, seed)[row]-.05)/.8)
    return result


def coast(x, z, y, clearance, level, shelf, seed, bay=0.):
    """The hillside y falling to the sea bed outside a shelf of changing width: (height, share of land). bay: share of the
    bay's side, where only the shelf itself is left. Pure."""
    rng = songorbit._random(seed, "karst/coast")
    wide = mountain._smooth((mountain._noise(x, z, 620., rng)-.54)/.30)
    # Inland the hills carry on past anything a driver sees between the towers. A narrow strip looked like a causeway.
    width = shelf+(1.-bay)*(200.+110.*wide)+9.*mountain._noise(x, z, 70., rng)
    bed = level-BED
    rise = np.maximum(y-bed, 0.)
    # A high road needs a longer slope down to the water than one on the beach.
    fall = np.clip(1.35*rise, 42., 280.)
    land = 1.-mountain._smooth((clearance-width)/fall)
    # The ground ends about 600 m from the road, under water.
    edge = np.minimum.outer(np.minimum(z-z[0], z[-1]-z), np.minimum(x-x[0], x[-1]-x))
    land *= mountain._smooth((edge-40.)/130.)
    return bed+rise*land, land


def inland(x, z, clearance, bay, seed):
    """Metres of hills behind the road on the land's side, from 60 m away: gentle enough for terraces, high enough to hide
    the far shore. Pure."""
    rng = songorbit._random(seed, "karst/inland")
    crest = 12.+48.*mountain._noise(x, z, 210., rng)+10.*mountain._noise(x, z, 85., rng)
    return (1.-bay)*mountain._smooth((clearance-60.)/210.)*crest


def _shelf(x, z, clearance, pit, rims, zones):
    """Metres of land kept around the road at each grid point: SHELF in the villages and the pit, a ledge elsewhere. Pure."""
    d, built = pit.deck.distance, np.zeros(len(pit.deck.distance))
    for a, b in zones:
        built = np.maximum(built, mountain._smooth((np.minimum(d-a, b-d)+70.)/70.))
    built = np.maximum(built, mountain._smooth((pit.access_end+70.-abs(pit.offset(d)))/70.))
    # One cell more than the ledge: the coarse grid must carry the verge itself.
    pitch = max(x[1]-x[0], z[1]-z[0])
    keep = rims+LEDGE+pitch
    keep = keep+built*np.maximum(np.maximum(SHELF, rims+34.)-keep, 0.)
    j, i, row, _, _ = _nearest(x, z, clearance, pit.deck, 330.)
    result = np.full(clearance.shape, SHELF)
    result[j, i] = keep[row]
    return result


def shoreline(xf, zf, yf, clearance, pit, rims, zones, level, seed):
    """The ground on the bay's side falling away LEDGE metres behind the kerb, at BANK metres per metre, down to the
    bed. Villages, the pit and the ground of another leg stay. Pure.

    The slope songmars.terrain leaves beside the road starts level and hid the water from a car."""
    j, i, row, gap, other = _nearest(xf, zf, clearance, pit.deck, 230.)
    deck, d = pit.deck, pit.deck.distance[row]
    offset = np.stack((xf[i], zf[j]), axis=1)-deck.centre[row][:, [0, 2]]
    across = np.sign((offset*deck.right[row][:, [0, 2]]).sum(axis=1))
    free = mountain._smooth((across*seaward(deck, seed)[row]-.1)/.7)*mountain._smooth((other-gap-14.)/30.)
    free *= mountain._smooth((abs(pit.offset(d))-pit.access_end-20.)/50.)
    for a, b in zones:
        free *= mountain._smooth((np.maximum(a-d, d-b)-10.)/50.)
    rng = songorbit._random(seed, "karst/shore")
    ragged = 7.*mountain._noise(xf, zf, 46., rng)[j, i]+3.*mountain._noise(xf, zf, 15., rng)[j, i]
    cap = deck.centre[row, 1]-.4-BANK*np.maximum(gap-rims[row]-LEDGE-ragged*mountain._smooth((gap-rims[row])/15.), 0.)
    result = yf.copy()
    result[j, i] += free*np.minimum(np.maximum(cap, level-BED)-yf[j, i], 0.)
    return result


def _nearest(xf, zf, clearance, deck, reach):
    """Grid points within reach of the road: (rows, columns, nearest deck row, distance to it, distance to the nearest
    other leg of the road). Pure.

    The points go in blocks. No point of a block lies further than r from its middle, so the nearest road to any of them
    is at most 2 r further from the middle than the middle's own nearest: only that stretch is compared."""
    j, i = np.nonzero(clearance < reach)
    place = np.full(clearance.shape, -1)
    place[j, i] = np.arange(len(j))
    road, d = deck.centre[::2][:, [0, 2]], deck.distance[::2]
    lap = d[-1]
    best, gap, other = np.empty(len(j), int), np.empty(len(j)), np.empty(len(j))
    for top in range(0, len(zf), BLOCK):
        songbuild.checkpoint()
        for left in range(0, len(xf), BLOCK):
            s = place[top:top+BLOCK, left:left+BLOCK].ravel()
            s = s[s >= 0]
            if not len(s):
                continue
            px, pz = xf[i[s]], zf[j[s]]
            cx, cz = (px.min()+px.max())/2, (pz.min()+pz.max())/2
            reached = 2*np.hypot(px-cx, pz-cz).max()+1e-6
            middle = np.hypot(road[:, 0]-cx, road[:, 1]-cz)

            def compared(stretch):
                return np.hypot(px[:, None]-road[None, stretch, 0], pz[:, None]-road[None, stretch, 1])
            near = np.flatnonzero(middle <= middle.min()+reached)
            away = compared(near)
            k = np.argmin(away, axis=1)
            best[s], gap[s] = 2*near[k], away[np.arange(len(k)), k]
            # Each nearest row has its own other legs: more than 160 m along the road from it.
            rows, which = np.unique(near[k], return_inverse=True)
            along = abs(d[None]-d[rows][:, None])
            legs = np.minimum(along, lap-along) > 160.
            closest = np.where(legs, middle, np.inf).min(axis=1)
            closest = closest[np.isfinite(closest)]
            if not len(closest):
                other[s] = np.inf
                continue
            near = np.flatnonzero(legs.any(axis=0) & (middle <= closest.max()+reached))
            other[s] = np.where(legs[:, near][which], compared(near), np.inf).min(axis=1)
    return j, i, best, gap, other


def _under(xf, zf, clearance, deck, bores):
    """Share of each grid point under the mountains of the (from, to) bores, where nothing grows. Pure."""
    result = np.zeros(clearance.shape)
    j, i, row, _, _ = _nearest(xf, zf, clearance, deck, 66.)
    for a, b in bores:
        result[j, i] = np.maximum(result[j, i], (deck.distance[row] > a) & (deck.distance[row] < b))
    return result


def level_plots(xf, zf, yf, clearance, pit, sides, zones):
    """Level building ground beside the road through the villages and the pit, and the share of each grid point in one:
    (height, share). Pure.

    Houses stand 14 m deep behind the pavement. On the bare hillside their back rooms hung over the slope."""
    deck = pit.deck
    rims = np.maximum(*(np.linalg.norm((r-deck.centre)[:, [0, 2]], axis=1) for r in sides))
    reach = rims.max()+42.
    j, i, row, gap, other = _nearest(xf, zf, clearance, deck, reach)
    d = deck.distance[row]
    inside = mountain._smooth((pit.access_end+30.-abs(pit.offset(d)))/30.)
    for a, b in zones:
        inside = np.maximum(inside, mountain._smooth((np.minimum(d-a, b-d)+30.)/30.))
    share = inside*(1.-mountain._smooth((gap-rims[row]-22.)/16.))*mountain._smooth((other-rims[row]-24.)/14.)
    result, cover = yf.copy(), np.zeros_like(yf)
    lawn = deck.centre[row, 1]-.55
    result[j, i] += share*(lawn-yf[j, i])
    cover[j, i] = inside*(1.-mountain._smooth((gap-rims[row]-26.)/12.))
    return result, cover


def paddies(xf, zf, yf, clearance, land, town, level, verge, seed):
    """Rice on the gentle land: (stepped height, share of rice, contour of each point in steps). Pure.

    Each terrace is level, with the bank in the last quarter of its rise. verge: metres kept free beside the road."""
    rng = songorbit._random(seed, "karst/rice")
    noise = mountain._noise
    # The hillside follows the road in steps of the coarse grid. Contours on it would zigzag every 10 m.
    pitch = max(xf[1]-xf[0], zf[1]-zf[0])
    radius = max(2, int(round(26./pitch)))
    wide = mountain._blur(mountain._blur(yf, radius), radius)
    slope = np.hypot(*np.gradient(wide, zf, xf))
    field = mountain._smooth((noise(xf, zf, 310., rng)-.30)/.10)
    rice = field*(1.-mountain._smooth((slope-.15)/.10))*mountain._smooth((land-.80)/.12)
    rice *= mountain._smooth((clearance-verge)/7.)*(1.-town)*mountain._smooth((yf-level-1.2)/.8)
    # Contours wander a little, so the banks curve like hand-dug ones even on an even slope.
    drift = 1.1*noise(xf, zf, 55., rng)+.35*noise(xf, zf, 17., rng)
    t = (wide+drift-level)/STEP
    stepped = level+STEP*(np.floor(t)+mountain._smooth((t-np.floor(t)-.76)/.24))-drift.mean()
    # On the rim of a slope the smoothed ground differs from the real one: a bank stays a bank there.
    stepped = np.clip(stepped, np.maximum(yf-1.1*STEP, level+.9), yf+STEP)
    mix = mountain._smooth(rice/.5)
    return yf+mix*(stepped-yf), rice, t


def plots(px, pz, contour, seed):
    """Which paddy each point belongs to, as a random number from 0 to 1. A bank runs along every contour, and the
    terraces are divided across it. Pure.

    px, pz, contour: arrays that broadcast to one shape."""
    angle = songorbit._random(seed, "karst/plots").uniform(0., np.pi)
    c, s = np.float32(np.cos(angle)), np.float32(np.sin(angle))
    u, v = px*c+pz*s, pz*c-px*s
    terrace = np.floor(contour).astype("f")
    # Bent dividing banks, shifted from terrace to terrace.
    a = np.floor((u+5.*np.sin(v/31.))/PLOT[0]+.37*terrace)
    b = np.floor((v+4.*np.sin(u/27.))/PLOT[1])
    n = np.sin(a*12.9898+b*78.233+terrace*37.719)*43758.5453
    return (n-np.floor(n)).astype("f")


def shape(x, z, y, clearance, seed, plan, verge, trace=None):
    """The finished ground on the fine grid: (x, z, height, clearance, share of rice). Stores the sea level, the village
    ground and the paddies' contours in plan.

    verge: (pit, left, right, room) as raised_verge takes them."""
    pit, left, right = verge[:3]
    level = plan["sea"] = sea_level(left, right, pit.deck.centre)
    rims = np.maximum(*(np.linalg.norm(r-pit.deck.centre, axis=1) for r in (left, right)))
    plan["tunnels"] = tunnels(pit, plan.get("zones", []), seed)
    plan["bores"] = [(s-TUNNEL, s+TUNNEL) for s in plan["tunnels"]]
    plan["headlands"] = headlands(pit, plan.get("zones", [])+plan["bores"], seed)
    solid = plan.get("zones", [])+plan["bores"]+[(s-26., s+26.) for s in plan["headlands"]]
    # Where two legs of the road meet, one's bay ends at the other's land: ease the step over some 60 m.
    bay = mountain._blur(bayside(x, z, clearance, pit.deck, seed), max(1, int(round(30./(x[1]-x[0])))))
    y, _ = coast(x, z, y+inland(x, z, clearance, bay, seed), clearance, level, _shelf(x, z, clearance, pit, rims, solid), seed, bay)
    xf, zf, yf, cf = mountain.refine(x, z, y, clearance, seed, {} if trace is None else trace)
    # The refinement carves alpine gorges, up to 90 m deep. Behind this road they became lagoons in the middle of the land.
    inner = np.minimum(height((x, z, bay), *np.meshgrid(xf, zf)), 1.)
    floor = height((x, z, y), *np.meshgrid(xf, zf))-5.-60.*mountain._smooth((inner-.1)/.4)
    yf = np.maximum(yf, floor)
    yf = shoreline(xf, zf, yf, cf, pit, rims, solid, level, seed)
    # Carved ledges may stand in the shallows as reefs, but never on the horizon.
    land = mountain._smooth((yf-(level-BED))/BED)
    yf = np.where(yf < level-3., np.minimum(yf, level-3.), yf)
    yf, town = level_plots(xf, zf, yf, cf, pit, (left, right), plan.get("zones", []))
    town = np.maximum(town, _under(xf, zf, cf, pit.deck, plan["bores"]))
    yf, rice, plan["contours"] = paddies(xf, zf, yf, cf, land, town, level, np.median(rims)+4., seed)
    yf = np.where(cf < np.median(rims)+LEDGE, np.maximum(yf, level+.8), yf)
    yf = mountain.raised_verge(xf, zf, yf, *verge)
    plan["town"], plan["bay"] = town, bayside(xf, zf, cf, pit.deck, seed, 140.)
    return xf, zf, yf, cf, rice


def layers(x, z, y, clearance, rice, seed, level):
    """Grass, limestone, shore and jungle floor as four shares that add up to one. Pure."""
    rng = songorbit._random(seed, "karst/soil")
    noise, smooth = mountain._noise, mountain._smooth
    slope = np.hypot(*np.gradient(y, z, x))
    rock = smooth((slope-.72+.14*(noise(x, z, 42., rng)-.5))/.36)*(1.-smooth(rice/.4))
    beach = 1.-smooth((y-level-1.1-1.2*noise(x, z, 38., rng))/1.3)
    earth = (1.-rock)*np.maximum(beach, .55*smooth((noise(x, z, 60., rng)-.72)/.2)*(1.-smooth(rice/.3)))
    jungle = (1.-rock-earth)*smooth((noise(x, z, 150., rng)+.35*noise(x, z, 48., rng)-.38)/.3)*(1.-smooth(rice/.25))
    jungle *= smooth((clearance-20.)/12.)
    return np.stack((1.-rock-earth-jungle, rock, earth, jungle)).clip(0., 1.)


def _fields(macro, xf, zf, yf, rice, contour, seed):
    """Paint the paddies into the colour map, about a pixel per metre: each in its own green or gold with an earth bank
    around it. Returns (map, picture for the shader as PNG bytes, (lowest, highest ground in it)). Pure.

    The picture is red where a paddy is flooded and holds the height of the ground in green, so that the shader can tell
    the field from a tower or a hut standing in it."""
    size = macro.shape[:2]
    u, v = (np.linspace(a[0], a[-1], n, dtype="f") for a, n in ((xf, size[1]), (zf, size[0])))
    grown = songlandscape.resize(rice, size).clip(0., 1.)
    lot = plots(u[None, :], v[:, None], songlandscape.resize(contour, size), seed)
    songbuild.checkpoint()
    bank = np.zeros(size, bool)
    for axis in (0, 1):
        change = np.diff(lot, axis=axis) != 0.
        ends = [(0, 0), (0, 0)]
        for ends[axis] in ((1, 0), (0, 1)):
            bank |= np.pad(change, ends)
    ramp = np.array([[.62, .86, .52], [.86, 1.12, .60], [1.10, 1.22, .58], [1.52, 1.30, .56]])
    share = mountain._smooth(grown/.5)
    result = np.empty_like(macro)
    for k, line in enumerate(np.array([.98, .84, .66])):
        tint = np.interp(lot, (FLOODED, .55, .8, 1.), ramp[:, k]).astype("f")
        tint[lot < FLOODED] = (.66, .70, .62)[k]
        tint[bank] = line
        result[..., k] = np.clip(macro[..., k]*(1.+share*(tint-1.)), 0., 255.)
    wet = np.where((lot < FLOODED) & ~bank, 255.*mountain._smooth((grown-.35)/.3), 0.)
    ground = songlandscape.resize(yf, size)
    planted = yf[rice > .2] if (rice > .2).any() else yf
    low, high = float(planted.min()), float(planted.max())+.01
    scale = 255.*np.clip((ground-low)/(high-low), 0., 1.)
    stream = io.BytesIO()
    Image.fromarray(np.stack((wet, scale, 0.*wet), axis=2).round().astype("uint8")).save(stream, "PNG")
    return result, stream.getvalue(), (round(low, 3), round(high, 3))


def _ripeness(xf, zf, rice, seed):
    """Tint of whole valleys: some were planted weeks before others. RGB factors. Pure."""
    rng = songorbit._random(seed, "karst/harvest")
    ripe = mountain._noise(xf, zf, 135., rng)
    ramp = np.array([[.88, 1., .90], [1., 1.06, .9], [1.14, 1.08, .84]])
    tint = np.stack([np.interp(ripe, (.25, .5, .78), c) for c in ramp.T])
    return 1.+rice*(tint-1.)


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Terrain nodes with their maps and paints, as songalpine.landscape. Stores ground, rice and trees in plan."""
    trace = {}
    plan = {} if plan is None else plan
    xf, zf, yf, cf, rice = shape(x, z, y, clearance, seed, plan, verge, trace)
    level = plan["sea"]
    weights = layers(xf, zf, yf, cf, rice, seed, level)
    # Seedlings stand in wet earth, where GrassFX grows nothing.
    wet = (plots(*np.meshgrid(xf, zf), plan["contours"], seed) < FLOODED)*mountain._smooth((rice-.35)/.3)
    weights = weights*(1.-.9*wet)+np.stack((0.*wet, 0.*wet, .9*wet, 0.*wet))
    plan["terrain"], plan["rice"] = (xf, zf, yf, cf), rice
    plan["trees"] = trees(xf, zf, yf, cf, weights, plan["town"], plan["bay"], level, seed)
    if "step" in plan:
        plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "karst/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    colour = tones["colour"]*_ripeness(xf, zf, rice, seed)
    # Below the surface the bed darkens within a few metres. The edge of the ground is never seen.
    colour = tones["colour"] = colour*(1.-.55*mountain._smooth((level-yf)/4.))
    macro, plan["flooded"], plan["heights"] = _fields(mountain._macro(xf, zf, colour, weights), xf, zf, yf, rice, plan["contours"], seed)
    return mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mountain._mask(weights, rng), rng,
                         world="halong", layers=LAYERS, cliffs=CLIFFS)


def finish(base, dx, dz):
    """Ground and cliff maps in the grey of the towers."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


@lru_cache(maxsize=None)
def _height(name):
    """The Blender plant's height in metres from its packed mesh."""
    return treefx.read_bin(Path(ROOT, "assets/music", name+".bin"))["height"]


def plant(name, pos, size, rng):
    """One TreeFX placement of a plant size metres high at pos. Pure given rng."""
    angle = rng.uniform(0., 360.)
    if name.startswith(("halong_", "rio_")):
        return {"model": name, "pos": [round(float(v), 2) for v in pos], "angle": round(angle) % 360,
                "size": round(size/_height(name), 3), "width": 1.}
    h, w = treefx.size(name)
    return treefx.placement(name, pos, angle, size, w/h)


def trees(x, z, y, clearance, weights, town, bay, level, seed):
    """Jungle on the land behind the roadside, thinning out where only the skyline shows. On the bay's side (bay) of the
    road no crowns stand between a driver and the water, only bushes on the slope."""
    rng = songorbit._random(seed, "karst/jungle")
    _, rock, _, jungle = weights
    pitch = max(x[1]-x[0], z[1]-z[0])
    viable = (clearance > 24.+pitch) & (y > level+1.) & (rock < .45) & (jungle > .3) & (town < .1)
    open_view = (bay > .5) & (clearance < 130.)
    viable &= ~open_view | (rng.random(viable.shape) < .10)
    viable[-1, :] = viable[:, -1] = False
    j, i = np.nonzero(viable)
    keep = rng.random(len(i)) < min(1., (pitch/5.4)**2)*jungle[j, i]*(1.-.7*mountain._smooth((clearance[j, i]-150.)/160.))
    j, i = j[keep], i[keep]
    px, pz = x[i]+rng.random(len(i))*pitch, z[j]+rng.random(len(j))*pitch
    ground = songalpinefarm.height(x, z, y, px, pz)-.15
    species, near = rng.choice(len(CANOPY), len(i), p=CHANCE), clearance[j, i]
    low_only = open_view[j, i]
    result = []
    for k, point in enumerate(zip(px, ground, pz)):
        if k % 512 == 0:
            songbuild.checkpoint()
        name, low, high = CANOPY[species[k]]
        if low_only[k]:
            name, low, high = CANOPY[-1]
        elif name in treefx.PASTURE_TREES and near[k] < 60.:
            # Up close their leaves are plainly European.
            name, low, high = CANOPY[2+species[k]]
        result.append(plant(name, point, rng.uniform(low, high), rng))
    return result


def _model(name):
    """The TreeFX mesh of a plant, with nearer changes of detail for the heavy broadleaf scans. Pure."""
    if name.startswith(("halong_", "rio_")):
        return treefx.reaching(Path(ROOT, "assets/music", name+".bin").read_bytes(), PLANT_LODS)
    return treefx.bin_bytes(name, lod_distances=LODS) if name in treefx.PASTURE_TREES else treefx.bin_bytes(name)


def write(ext, plan):
    """Write the plants of the coast and of the towers as TreeFX batches. Returns the log line."""
    return "Ha Long: "+mountain.write_trees(ext, plan["trees"], _model)
