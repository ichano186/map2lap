"""Redwood: a road among coast redwoods. Its hills, forest floor, giants, ferns and what lies between them.

The giants are TreeFX trees. Beside the road each wears a detailed sleeve around its lower trunk (songredwoodside).
Everything solid stands behind the collision line, so nothing here needs a collision of its own. Dimensions in metres."""
from dataclasses import dataclass, replace
import io
from pathlib import Path

import numpy as np
from PIL import Image

from app.paths import ROOT
from scenery import treefx
from track import songalpine as mountain
from track import songalpinefarm, songbuild, songdesign, songorbit, songredwoodlife, songredwoodroad, songstructures, songwear

STEEPEST = .85          # Forested coast hills: about 40 degrees.
LAYERS, GRADE = songdesign.mountain("redwood")
STONE = GRADE["G"][0]
CLIFFS = {source: (metres, (STONE, .25, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
CONFIG = (mountain.CONFIG.replace("alpine_terrain", "redwood_terrain").replace("alpine_cliff_?", "redwood_cliff_?")
          .replace("song_road, alpine_shoulder, alpine_line", ", ".join((*songredwoodroad.NAMES, "redwood_shoulder", "redwood_line")))
          .replace("SHAPE_SIZE = 1.5", "SHAPE_SIZE = .8")) + """
[INCLUDE: common/materials_track.ini]

[Material_Water]
Materials = redwood_water
Type = SEA
UseRecommendedTextures = 1
"""

# A strip of moss and needles between the shoulder and the guardrail.
VERGE = .6
# The model tree is 80 m high (tools/data/music/redwood_shape.py). REACH: its roots' largest radius on the sleeve.
HEIGHT, REACH = 80., 3.75
LOW, HIGH = 58., 92.
# Giants stand GROVE metres apart on average, thinned out behind DENSE and gone at FAR, where the hills carry young forest.
GROVE, DENSE, FAR = 14., 120., 430.
# From THIN[0] metres beside the road the whole forest, young and old, loses the share THIN[2] of its trees within THIN[1] metres.
THIN = 100., 20., .4
SLEEVES = 62.           # A trunk this close to the collision line is drawn in full detail.
ROW = 19.               # Along both sides of the road a giant stands right behind the rail about this often.
YOUNG = (("alpine_firb", 12., 26., .5), ("alpine_spruce", 5., 14., .35), ("alpine_maple", 8., 15., .15))
YOUNG_LOD_M = (60, 240)
SPACING = 9.            # Metres between the places where a young tree can stand.
# The tall fir's trunk is a smear of its atlas up close. Within this many metres of the road a spruce takes its place.
WHOLE_TRUNK = 75.
NEAR_FIR = ("alpine_spruceb", 9., 17.)
FERN = "redwood_fern"
# The road through the tree: half the opening and the metres of height the test car needs (build_redwood.HALF).
OPENING, FREE = 7.4, .90
ARCH_TREE, ARCH_GIRTH = 95., 1.34
WATER = (38, 62, 52)     # Forest creeks are clear over dark gravel.
GIANTS = {"redwood_a": .30, "redwood_b": .28, "redwood_c": .27, "redwood_d": .15}
ARCHES = ("arch", "archb")
# Metres that a lying trunk reaches from its foot (build_redwood.py).
LENGTH = {"sawna": 17., "sawnb": 12., "fallen": 30., "fallenb": 21., "fallenc": 26.}
GLADE = 430.            # Groves and glades follow each other about this far apart.


@dataclass
class Feature:
    """One model beside or over the road. frame: rows along the road, up and away from it, times its scale."""
    role: str
    station: float
    sign: int
    foot: np.ndarray
    frame: np.ndarray


def runoff(pit, field):
    """Width of the verge per row and side. It opens to the full field behind the garages. Pure."""
    field = np.broadcast_to(field, (len(pit.deck.distance), 2))
    width = np.minimum(field, VERGE)
    t = pit.width(pit.deck.distance)/23.5
    width[:, 1] += t*(field[:, 1]-width[:, 1])
    return width


def relief(x, z, clearance, seed):
    """Metres above the hillside that joins the legs of the road: (near ground, far hills). Pure."""
    rng = songorbit._random(seed, "redwood/relief")
    smooth, noise = mountain._smooth, mountain._noise
    near = smooth((clearance-40.)/150.)*(34.*(noise(x, z, 260., rng)-.42)+7.*(noise(x, z, 70., rng)-.5))
    hills = 60.+120.*noise(x, z, 800., rng)+70.*noise(x, z, 330., rng)
    return near, smooth((clearance-150.)/420.)*hills


def glades(x, z, seed):
    """How open the forest is on the grid: 0 among the giants, 1 in a glade of ferns and young trees. Pure."""
    return mountain._smooth((mountain._noise(x, z, GLADE, songorbit._random(seed, "redwood/glades"))-.52)/.10)


def layers(x, z, y, clearance, seed):
    """Weights of moss, rock, dark duff and needle litter, summing to 1. Pure."""
    rng = songorbit._random(seed, "redwood/soil")
    noise, smooth = mountain._noise, mountain._smooth
    steep = np.hypot(*np.gradient(y, z, x))
    rock = smooth((steep-1.1)/.35)
    moss = (1.-rock)*smooth((noise(x, z, 34., rng)+.35*noise(x, z, 11., rng)+.30*glades(x, z, seed)-.80)/.22)
    duff = (1.-rock-moss)*smooth((noise(x, z, 52., rng)-.45)/.3)
    return np.stack((moss, rock, duff, 1.-rock-moss-duff)).clip(0., 1.)


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Bake the forest floor. Keep its finished surface, the features and the trees in plan."""
    trace = {}
    xf, zf, yf, cf = mountain.refine(x, z, y, clearance, seed, trace)
    # Forest soil rounds off what the Alpine carver cuts.
    original = mountain._linear(x, z, y, xf, zf)
    yf = original+.12*(yf-original)
    if verge is not None:
        yf = mountain.raised_verge(xf, zf, yf, *verge)
    spots = []
    if verge is not None:
        pit, left, right = verge[:3]
        spots = songredwoodlife.places(pit, left, right, lambda px, pz: songalpinefarm.height(xf, zf, yf, px, pz), seed,
                                       (plan or {}).get("loud"))
        yf = songredwoodlife.shape(spots, xf, zf, yf, cf, seed)
    weights = songredwoodlife.soil(spots, xf, zf, layers(xf, zf, yf, cf, seed))
    if plan is not None:
        plan["places"] = spots
        if spots:
            plan["open"] = songredwoodlife.spans(spots, pit.deck.distance)
        plan["ground"] = xf, zf, yf, cf
        plan["features"] = features(xf, zf, yf, verge, seed, spots) if verge else []
        plan["trees"] = trees(xf, zf, yf, cf, weights, seed, verge, plan["features"], spots)
        if "step" in plan:
            plan["step"]("song_cliffs")
    rng = songorbit._random(seed, "redwood/bake")
    tones = mountain._tones(xf, zf, yf, weights, rng, trace["crest"])
    macro, mask = mountain._macro(xf, zf, tones["colour"], weights), mountain._mask(weights, rng)
    paint, images, nodes = mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mask, rng, world="redwood",
                                         layers=LAYERS, cliffs=CLIFFS)
    if pools := songredwoodlife.water(spots, material+len(paint)):
        stream = io.BytesIO()
        Image.new("RGB", (4, 4), WATER).save(stream, "PNG")
        paint.append(mountain._material("redwood_water", "redwood_water.png"))
        images.append(("redwood_water.png", stream.getvalue()))
        nodes += pools
    return paint, images, nodes


def finish(base, dx, dz):
    """The ground material with this design's photo layers and its images."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


# ---------------------------------------------------------------- features

def _level(right):
    """Rows along the road, up and to the right of it for a model that stands upright. Pure."""
    look = songstructures._unit(right*[1., 0., 1.])
    return np.stack((np.cross([0., 1., 0.], look), [0., 1., 0.], look))


def _spots(pit, first, low_gap, high_gap, rng):
    """Stations on the driven stretch, clear of the pit and both ends, low_gap to high_gap metres apart. Pure given rng."""
    deck = pit.deck
    low = (pit.access_end if pit.circuit else pit.origin+pit.access_end)+first
    high = deck.distance[-1]-(pit.access_end if pit.circuit else 0.)-160.
    steps = rng.uniform(low_gap, high_gap, int(max(0., high-low)/low_gap)+1)
    return [s for s in low+np.r_[0., steps.cumsum()] if s < high]


def _other(roles, placed, rng):
    """One of the roles at random, but never the one of them placed last. Pure given rng."""
    last = next((f.role for f in reversed(placed) if f.role in roles), None)
    return str(rng.choice([r for r in roles if r != last]))


def features(x, z, y, verge, seed, spots=()):
    """The trees that the road runs through, trunks sawn through for it, fallen giants and stumps. They leave room for the
    places in spots. Pure."""
    pit, left, right = verge[:3]
    deck, rng = pit.deck, songorbit._random(seed, "redwood/features")
    curve = abs(songwear.curvature(deck.distance, deck.centre, deck.right))
    result = []

    def ground(p):
        return songalpinefarm.height(x, z, y, p[..., 0], p[..., 2])

    def search(station, width, test):
        """The spot next to station within width metres that passes test."""
        for step in sorted(np.arange(-width, width+1., 6.), key=abs):
            at = station+step
            # The search radius can exceed half a short lap. Beyond the deck
            # there are no rows for the arch clearance and no valid foot for a log.
            if not 0. <= at <= deck.distance[-1]:
                continue
            if any(abs(at-f.station) < (75. if f.role.startswith("arch") else 34.) for f in result) or \
                    any(abs(at-p.station) < p.half+38. for p in spots):
                continue
            k = int(np.clip(np.searchsorted(deck.distance, at), 8, len(deck.distance)-9))
            if (found := test(at, k)) is not None:
                return found
        return None

    def over(role, at, k):
        rows = abs(deck.distance-at) < 12.
        if curve[rows].max() > 1/260. or (pit.width(deck.distance[rows]) > 0.).any():
            return None
        centre, across, _ = deck.frame(np.asarray(float(at)))
        frame = _level(across)
        feet = centre+np.linspace(-13., 13., 9)[:, None]*frame[2]
        # On a cross slope one leg would hang in the air. Beside another leg of the road there is no room for one.
        if abs(ground(feet)-centre[1]).max() > 2.6 or free_ground(feet[[0, -1], 0], feet[[0, -1], 2], *verge[:3]).min() < 4.:
            return None
        lines = np.concatenate([line[rows] for line in (left, right)])
        reach = abs((lines-centre) @ frame[2]).max()+.45
        frame[2] *= max(1., reach/(OPENING*FREE))
        return Feature(role, float(at), 0, centre, frame)

    def beside(role, offset, length, sign):
        def test(at, k):
            if sign > 0 and pit.width(deck.distance[k-6:k+7]).max() > 0.:
                return None
            line = (left, right)[int(sign > 0)]
            foot = np.array([np.interp(at, deck.distance, c) for c in line.T])
            _, across, _ = deck.frame(np.asarray(float(at)))
            frame = _level(sign*across)
            foot = foot+offset*frame[2]
            tail = foot+length*frame[2]
            if free_ground(np.r_[foot[0], tail[0]], np.r_[foot[2], tail[2]], *verge[:3]).min() < min(offset, 5.)-.35:
                return None
            foot[1], fall = ground(foot), (ground(tail)-ground(foot))/length
            middle = ground(foot+.5*length*frame[2])-(foot[1]+.5*length*fall)
            if abs(fall) > .38 or middle < -1.1:
                return None
            look = songstructures._unit(frame[2]+[0., fall, 0.])
            frame = np.stack((frame[0], np.cross(look, frame[0]), look))
            return Feature(role, float(at), sign, foot, frame)
        return test
    # Rare enough to stay an event: one tree over the road in about two minutes of driving.
    for station in _spots(pit, 260., 2900., 5200., rng):
        role = _other(ARCHES, result, rng)
        if found := search(station, 700., lambda at, k: over(role, at, k)):
            result.append(found)
    for station in _spots(pit, 620., 1300., 3400., rng):
        # Both halves of the same trunk face each other across the road, the longer one now left, now right.
        one = _other(("sawna", "sawnb"), [f for f in result if f.sign < 0], rng)
        other = "sawnb" if one == "sawna" else "sawna"
        pair = search(station, 160., lambda at, k: [f for f in (beside(one, .75, LENGTH[one], -1)(at, k),
                                                               beside(other, .75, LENGTH[other], 1)(at, k)) if f] or None)
        result += pair or []
    for station in _spots(pit, 90., 90., 480., rng):
        sign, lies = 1 if rng.random() < .5 else -1, rng.random() < .55
        role = _other(("fallen", "fallenb", "fallenc") if lies else ("stump", "stumpb", "stumpc"), result, rng)
        offset = rng.uniform(7., 15.) if lies else rng.uniform(5.4, 12.)
        found = search(station, 60., beside(role, offset, 3., sign))
        if found and lies:
            found = _lay(found, ground, rng, verge)
        elif found:
            angle = rng.uniform(0., 2*np.pi)
            c, s = np.cos(angle), np.sin(angle)
            found.frame = np.array([[c, 0., -s], [0., 1., 0.], [s, 0., c]])*rng.uniform(.75, 1.1)
        if found:
            result.append(found)
    return result


def _lay(feature, ground, rng, verge):
    """A fallen trunk turned a little and tilted to the slope under it, or None where it would reach the road. Pure given
    rng."""
    turn = rng.uniform(-.35, .35)+(np.pi if rng.random() < .5 else 0.)
    side, look, length = feature.frame[0]*[1., 0., 1.], feature.frame[2]*[1., 0., 1.], LENGTH[feature.role]
    side, look = songstructures._unit(side), songstructures._unit(look)
    along = np.cos(turn)*side+np.sin(turn)*look
    ends = feature.foot+np.array([[-2.], [length]])*along
    # The whole trunk, not only its ends: a bend can come closer to its middle.
    span = np.linspace(ends[0], ends[1], 9)
    if free_ground(span[:, 0], span[:, 2], *verge[:3]).min() < 4.5:
        return None
    grade = (ground(ends[1])-ground(ends[0]))/(length+2.)
    if abs(grade) > .35:
        return None
    along = songstructures._unit(along+[0., grade, 0.])
    out = songstructures._unit(np.cross(along, [0., 1., 0.]))
    return Feature(feature.role, feature.station, feature.sign, feature.foot, np.stack((along, np.cross(out, along), out)))


def _footprints(items):
    """Circles (x, z, radius) that the features cover. Pure."""
    circles = []
    for f in items:
        if f.role in ARCHES:
            low, high, axis, radius = -13., 13., 2, 7.5
        elif f.role in LENGTH:
            low, high, axis, radius = -2., LENGTH[f.role], 2*f.role.startswith("sawn"), 3.4
        else:
            low, high, axis, radius = 0., 0., 0, 4.2
        for t in np.arange(low, high+.1, 4.):
            p = f.foot+t*f.frame[axis]
            circles.append((p[0], p[2], radius))
    return np.array(circles).reshape(-1, 3)


# ---------------------------------------------------------------- the forest

def free_ground(px, pz, pit, left, right):
    """Metres from each point to the nearest collision line or pit apron, 0 on them, up to 20. Pure."""
    # Discs along the road centre reach both lines. The apron on the right is wide enough for the garages.
    middle = .5*(left+right)[:, ::2]
    half = .5*np.linalg.norm((right-left)[:, ::2], axis=1)
    cells = {}
    for k, (cx, cz) in enumerate(middle):
        cells.setdefault((int(cx//40), int(cz//40)), []).append(k)
    result, where = np.full(len(px), 20.), {}
    for k, key in enumerate(zip((px//40).astype(int), (pz//40).astype(int))):
        where.setdefault(key, []).append(k)
    for (i, j), points in where.items():
        near = [k for di in (-1, 0, 1) for dj in (-1, 0, 1) for k in cells.get((i+di, j+dj), ())]
        if near:
            points, near = np.array(points), np.array(near)
            gap = np.hypot(px[points, None]-middle[near, 0], pz[points, None]-middle[near, 1])-half[near]
            result[points] = np.minimum(result[points], gap.min(axis=1))
    return np.maximum(0., result)


def reach(tree):
    """Radius of a placed giant's roots. Pure."""
    return REACH*tree["size"]*tree["width"]


def _giant(name, pos, rng, height, width):
    """A TreeFX placement of one of the redwoods, height metres tall and width times its usual girth."""
    return {"model": name, "pos": [round(float(v), 2) for v in pos], "angle": float(rng.integers(360)),
            "size": round(height/HEIGHT, 3), "width": round(width, 3)}


def _apart(px, pz, room, taken=()):
    """Whether each point in turn keeps room metres from all points kept before it. taken: circles kept clear. Pure."""
    cells, keep = {}, np.zeros(len(px), bool)
    pitch = 10.
    for cx, cz, radius in taken:
        r = int(np.ceil((radius+room)/pitch))
        for i in range(int(cx//pitch)-r, int(cx//pitch)+r+1):
            for j in range(int(cz//pitch)-r, int(cz//pitch)+r+1):
                cells.setdefault((i, j), []).append((cx, cz, radius))
    for k, (x, z) in enumerate(zip(px, pz)):
        i, j = int(x//pitch), int(z//pitch)
        if any((x-a)**2+(z-b)**2 < (room if r is None else r+.4*room)**2 for di in (-1, 0, 1) for dj in (-1, 0, 1)
               for a, b, r in cells.get((i+di, j+dj), ())):
            continue
        keep[k] = True
        cells.setdefault((i, j), []).append((x, z, None))
    return keep


def _beside(pit, left, right, rng):
    """Candidates right behind both collision lines: arrays x, z, height and girth. Pure given rng."""
    deck, rows = pit.deck, []
    for sign, line in ((-1, left), (1, right)):
        for station in np.arange(12., deck.distance[-1]-12., ROW):
            at = station+rng.uniform(-6., 6.)
            height, width = rng.uniform(66., HIGH), rng.uniform(.85, 1.3)
            foot = np.array([np.interp(at, deck.distance, c) for c in line.T])
            _, across, _ = deck.frame(np.asarray(float(at)))
            foot = foot+(REACH*height/HEIGHT*width+.35+rng.exponential(1.4))*sign*songstructures._unit(across*[1., 0., 1.])
            if rng.random() < .82:
                rows.append((foot[0], foot[2], height, width))
    return np.array(rows).T


def _kept(at):
    """The share of the forest that is left at metres beside the road. Pure."""
    start, over, lost = THIN
    return 1.-lost*mountain._smooth((at-start)/over)


def giants_share(at):
    """The share of the squares of GROVE metres with a giant at metres beside the road. Pure."""
    return _kept(at)*(.80-.55*mountain._smooth((at-DENSE)/160.))


def young_share(at):
    """The share of the squares of SPACING metres with a young tree. They take the place of the giants that are missing on the hills. Pure."""
    return _kept(at)*(.16+.13*mountain._smooth((at-DENSE)/160.))


def _scatter(x, z, pitch, rng):
    """One irregular candidate per square of pitch metres over the terrain. Pure given rng."""
    u, v = np.arange(x[0]+8., x[-1]-12., pitch), np.arange(z[0]+8., z[-1]-12., pitch)
    return ((u[None]+rng.uniform(0., .9*pitch, (len(v), len(u)))).ravel(),
            (v[:, None]+rng.uniform(0., .9*pitch, (len(v), len(u)))).ravel())


def trees(x, z, y, clearance, weights, seed, verge=None, items=(), spots=()):
    """TreeFX placements of the giants, the young trees between them and the ferns at their feet. Pure.

    A giant's entry "near" is the free ground in metres in front of it. spots: places that stay clear of trees."""
    rng = songorbit._random(seed, "redwood/forest")
    circles, open_ = _footprints(items), glades(x, z, seed)

    def sample(field, px, pz):
        return songalpinefarm.height(x, z, field, px, pz)

    def free(px, pz):
        return free_ground(px, pz, *verge[:3]) if verge is not None else np.full(len(px), 20.)
    px, pz = _scatter(x, z, GROVE, rng)
    at = sample(clearance, px, pz)
    keep = (at < FAR) & (at > 7.) & (rng.random(len(px)) < giants_share(at))
    px, pz = px[keep], pz[keep]
    height, width = rng.uniform(LOW, HIGH, len(px)), rng.uniform(.75, 1.2, len(px))
    if verge is not None:
        a, b, h, w = _beside(*verge[:3], rng)
        px, pz, height, width = np.r_[a, px], np.r_[b, pz], np.r_[h, height], np.r_[w, width]
    # A few veterans remain in the glades.
    keep = rng.random(len(px)) > .94*sample(open_, px, pz)
    keep &= ~songredwoodlife.blocked(spots, px, pz, REACH)
    px, pz, height, width = px[keep], pz[keep], height[keep], width[keep]
    near = free(px, pz)
    keep = near > REACH*height/HEIGHT*width+.2
    keep[keep] &= _apart(px[keep], pz[keep], 7.6, circles)
    px, pz, height, width, near = (v[keep] for v in (px, pz, height, width, near))
    # free_ground looks no further than 20 metres. Beyond them the terrain's own clearance is exact enough.
    near = np.where(near < 20., near, np.maximum(20., sample(clearance, px, pz)))
    songbuild.checkpoint()
    foot = sample(y, px, pz)-.5
    kinds = rng.choice(list(GIANTS), len(px), p=list(GIANTS.values())).tolist()
    result = []
    for k in range(len(px)):
        tree = _giant(kinds[k], (px[k], foot[k], pz[k]), rng, height[k], width[k])
        result.append(dict(tree, near=float(near[k])))
    for f in items:
        if f.role in ARCHES:
            # The crown's own trunk starts inside the arch model's top.
            result.append(_giant("redwood_crown", f.foot-[0., .3, 0.], rng, ARCH_TREE, ARCH_GIRTH))
    giants = np.column_stack((px, pz, REACH*height/HEIGHT*width))
    return result+_young(sample, x, z, y, clearance, open_, free, rng, np.concatenate((giants, circles)), spots)+(
        _ferns(sample, x, z, y, free, weights, rng, circles, giants, spots) if verge is not None else [])


def _young(sample, x, z, y, clearance, open_, free, rng, circles, spots):
    """Firs and maples that wait for light between the giants."""
    px, pz = _scatter(x, z, SPACING, rng)
    at = sample(clearance, px, pz)
    keep = (at < FAR+60.) & (at > 9.) & (rng.random(len(px)) < young_share(at)+.22*_kept(at)*sample(open_, px, pz))
    px, pz = px[keep], pz[keep]
    keep = (free(px, pz) > 4.5) & ~songredwoodlife.blocked(spots, px, pz, 2.)
    keep[keep] &= _apart(px[keep], pz[keep], 3., circles)
    px, pz = px[keep], pz[keep]
    foot, near, share = sample(y, px, pz)-.25, sample(clearance, px, pz), np.array([s[3] for s in YOUNG])
    result = []
    for k, kind in enumerate(rng.choice(len(YOUNG), len(px), p=share/share.sum())):
        if k % 2048 == 0:
            songbuild.checkpoint()
        name, low, high, _ = YOUNG[kind]
        if name == "alpine_firb" and near[k] < WHOLE_TRUNK:
            name, low, high = NEAR_FIR
        own = np.divide(*treefx.size(name)[::-1])
        result.append(treefx.placement(name, (px[k], foot[k], pz[k]), rng.uniform(0., 360.), rng.uniform(low, high),
                                       own*rng.uniform(.9, 1.25)))
    return result


def _ferns(sample, x, z, y, free, weights, rng, circles, giants, spots):
    """Clumps of sword fern in drifts along the road, thickest around the trunks."""
    px, pz = _scatter(x, z, 3.1, rng)
    gap = free(px, pz)
    drift = mountain._noise_at(px, pz, 27., rng)
    keep = (gap > .9) & (gap < 19.9) & (rng.random(len(px)) < .95*mountain._smooth((drift-.30)/.3)*(1.-gap/34.))
    keep &= ~songredwoodlife.blocked(spots, px, pz)
    px, pz = px[keep], pz[keep]
    trunks = giants*[1., 1., .72]
    keep = _apart(px, pz, 1.2, np.concatenate((trunks, circles*[1., 1., .55])))
    keep[keep] &= sample(weights[1], px[keep], pz[keep]) < .3
    px, pz = px[keep], pz[keep]
    foot = sample(y, px, pz)-.04
    return [{"model": FERN, "pos": [round(float(v), 2) for v in p], "angle": float(rng.integers(360)),
             "size": round(float(rng.uniform(.75, 1.45)), 3), "width": 1.} for p in zip(px, foot, pz)]


def _model(name):
    """This design's own plants come from the packed files. The young trees give up their full crowns early."""
    if name.startswith("redwood_"):
        return Path(ROOT, "assets/music", name+".bin").read_bytes()
    return treefx.bin_bytes(name, lod_distances=YOUNG_LOD_M)


def write(ext, plan):
    """Write the forest as TreeFX batches. Return a line for the build log."""
    return "Redwood: "+mountain.write_trees(ext, plan["trees"], _model)
