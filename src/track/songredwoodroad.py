"""Redwood's paving: an old two-way park road, its shoulder and the ranger station's pit floor. Dimensions in metres.

The deck's picture repeats every LENGTH metres, so a scar in it would return like fence posts. Most of the road wears the
plain picture, and now and then one of the others for a single repeat: cracks sealed with tar, a square repair, or a
stretch where needles gather (courses). All of them end alike, whatever the next one is."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw

from track import kn5, songalpine, songalpinepaving, songbuild, songcache, songdeck, songorbit, songpaving, songpit

NAMES = ("redwood_road", "redwood_road_sealed", "redwood_road_patched", "redwood_road_needles")
PLAIN, SEALED, PATCHED, NEEDLES = range(4)
LANE, LENGTH = 4., 16.
# The deck changes its surface at the row nearest to a repeat's end: nothing but plain road lies this close to it.
QUIET = 1.2
# Sun-bleached and coarse: the binder has worn off the top of the stones.
GREY = (97., 95., 89.)
TRACK, POLISH = .8, .07      # Tyres darken two tracks this far either side of a lane's middle.
# Traffic yellow and white as on every two-way road in the United States, bleached by the sun.
YELLOW, WHITE = (198, 150, 52), (204, 201, 190)
LINE, PAIR = .11, .125       # A line's width; from the middle of the road to each line of the double one.
DASH = (3., 8.)              # Paint and period of the white lane lines, the period map2lap_markings.hlsl draws afar.
TAR, REPAIR = (42., 41., 39.), .78
# Within a metre of a seam map2lap_markings.hlsl draws the distant lines from the metres 1.5, 2.7, 5.5, 6.2 and 12.6
# of the picture. Tar crosses the road between them; what runs along it, and every repair, stays in a lane's middle.
CROSSINGS = (4.1, 10.2)
LITTER = ("forest_ground_04", 3.6, (.80, .64, .50))     # Photo, its metres and tint, as beside the road.
# Redwood sheds whole sprigs: brown, tan and a few still green, 2 to 6 cm long. At most NEEDLE of them lie on a square metre.
SPRIGS, NEEDLE = ((92, 62, 40), (118, 84, 54), (74, 52, 38), (134, 104, 70), (84, 80, 46)), 420
LIGHT = {"ksAmbient": .41, "ksDiffuse": .27, "ksSpecular": .035, "ksSpecularEXP": 10.}

PIT_SIZE = songpaving.PIT_SIZE
PIT_NAMES = ("redwood_pit_floor", "redwood_pit_floor_nm")
# A poured concrete gutter just inside the painted working lines, and the kerb before the boxes.
GUTTER = (songpit.WORKING_LINES[0]+songpit.LINE_WIDTH/2, songpit.WORKING_LINES[1]-songpit.LINE_WIDTH/2)
KERB = (14.15, 14.4)


# ------------------------------------------------------------- drawing
def _fallen(colour, density, share, rng):
    """Draw loose needles onto colour, share (0 to 1, rows by columns) of NEEDLE to the square metre, over the fine dust
    they rot to. Pure given rng."""
    rows, columns = share.shape
    count = int(NEEDLE*rows*columns/density[0]/density[1])
    at = rng.uniform(0., 1., (count, 2))*[columns, rows]
    lie = rng.random(count) < share[at[:, 1].astype(int), at[:, 0].astype(int)]
    at, turn, long = at[lie], rng.uniform(0., np.pi, lie.sum()), rng.uniform(.01, .03, lie.sum())
    reach = np.column_stack((np.cos(turn)*density[1], np.sin(turn)*density[0]))*long[:, None]
    dust = np.array(SPRIGS[0], "f")
    image = Image.fromarray(songpaving.colours(colour+(dust-colour)*(.30*share)[..., None]))
    pen, tint = ImageDraw.Draw(image), rng.integers(0, len(SPRIGS), len(at))
    for a, b, k in zip((at-reach).tolist(), (at+reach).tolist(), tint.tolist()):
        pen.line((*a, *b), fill=SPRIGS[k], width=1)
    return np.asarray(image, "f")


def _needles(shape, density):
    """The forest floor's photo over shape. Pure."""
    source, metres, tint = LITTER
    # A whole number of repeats down the picture, so that it wraps.
    rows = shape[0]//max(1, round(shape[0]/density[0]/metres))
    tile = songalpine._photo_tile(source, "Color", (rows, int(metres*density[1])))*np.array(tint, "f")
    return tile[np.arange(shape[0]) % rows][:, np.arange(shape[1]) % tile.shape[1]]


# ---------------------------------------------------------------- deck
def _scars(kind, panels, rng):
    """What a surface has suffered: (hairline cracks, tar paths, repairs), all QUIET metres off its ends. Pure given rng."""
    low, high = QUIET+.5, LENGTH-QUIET-.5
    hair, tar, repairs = [], [], []
    for lane in range(panels):
        middle = (lane+.5)*LANE
        if kind == SEALED:
            # Cracks open where the wheels run. Most lanes have one, with a side branch.
            if rng.random() < .8:
                long = rng.uniform(4., 9.)
                path = songpaving.wander((middle+rng.choice((-1, 1))*rng.uniform(.3, .75), rng.uniform(low, high-long)), (0., long), rng, .022)
                tar.append(path)
                tar.append(songpaving.wander(path[len(path)//2], (rng.uniform(-.5, .5), rng.uniform(.5, 1.1)), rng))
        elif kind == PATCHED:
            if rng.random() < .7:
                long, wide = rng.uniform(2., 5.5), rng.uniform(1.2, 1.9)
                start = rng.uniform(low, high-long)
                repairs.append((middle-wide/2, middle+wide/2, start, start+long))
        for _ in range(2 if kind in (SEALED, PATCHED) else 0):
            hair.append(songpaving.wander((middle+rng.uniform(-.8, .8), rng.uniform(low, high-2.)), (rng.uniform(-.3, .3), rng.uniform(.6, 1.9)), rng))
    if kind == SEALED:
        # Frost and roots split the road from side to side.
        for z in CROSSINGS:
            slant = rng.uniform(-.5, .5)
            tar.append(songpaving.wander((0., z-slant/2), (panels*LANE, slant), rng, .04))
    return hair, tar, repairs


def _paint(across, along, panels, chips):
    """The worn lines of the deck: [(coverage, colour), ...]. chips: noise that eats holes into them. Pure."""
    def line(distance):
        return np.clip((LINE/2-abs(distance))/.01+.5, 0., 1.)
    middle = panels//2*LANE
    worn = np.clip(.66+.24*chips, .12, .88)
    white = sum(line(across-seam) for seam in np.arange(1, panels)*LANE if seam != middle)*(along % DASH[1] < DASH[0])
    return [(white*worn, WHITE), (line(abs(across-middle)-PAIR)*worn, YELLOW)]


@lru_cache(maxsize=8)
def surface(kind, panels, lines=True):
    """One repeat of the deck, panels lanes wide: colour and DirectX normal map as bytes arrays. lines: with its paint. Pure.

    kind: of NAMES. The direction seam (panels // 2) carries the solid double yellow line, the others white dashes. The
    edge lines are strips of their own (songscenery), since a lane seam becomes the edge where the road narrows."""
    scale = min(128, 4096//int(panels*LANE))
    # Sides of powers of two for the mip chain, painted at that size: stretching them afterwards blurs the grain. The
    # nearest one, not the next: a five-lane picture 4096 wide would double all eight images for no visible detail.
    shape = tuple(1 << round(np.log2(metres*scale)) for metres in (LENGTH, panels*LANE))
    density = shape[0]/LENGTH, shape[1]/(panels*LANE)
    along = ((np.arange(shape[0], dtype="f")+.5)/density[0])[:, None]
    across = ((np.arange(shape[1], dtype="f")+.5)/density[1])[None]
    same, own = np.random.default_rng(1928), np.random.default_rng(1940+kind)
    ends = np.clip((np.minimum(along, LENGTH-along)-QUIET)/1.5, 0., 1.)
    grain = songpaving.grain(shape, density)
    large, small = songpaving.clouds(shape, density, .9, same), songpaving.clouds(shape, density, .16, same)
    songbuild.checkpoint()
    hair, tar, repairs = _scars(kind, panels, own)
    tone, height = 1.+.022*large+.025*small, np.zeros(shape, "f")
    patch = np.zeros(shape, "f")
    # Cut by hand: the edges stray a few centimetres.
    ragged = across+.022*large, along+.03*small
    for box in repairs:
        patch = np.maximum(patch, songpaving.box(*ragged, box))
    # A repair is young: dark, even, its stones still covered.
    tone = tone*(1.-patch)+REPAIR*(1.+.02*small)*patch
    tracks = sum(np.exp(-.5*((across % LANE-LANE/2-side*TRACK)/.3)**2) for side in (-1, 1))
    tone = tone*(1.-POLISH*tracks)
    crack = songpaving.strokes(shape, density, hair, .012, own)*(1.-patch)
    tone, height = tone*(1.-.5*crack), height-.003*crack
    colour = (tone*(1.+(.62-.25*patch)*grain[..., 0]))[..., None]*np.array(GREY, "f")
    slopes = grain[..., 1:]*(.60-.25*patch)[..., None]
    for cover, tint in _paint(across, along, panels, small+2.5*grain[..., 0]) if lines else ():
        colour += (np.array(tint, "f")-colour)*cover[..., None]
        slopes = slopes*(1.-.7*cover[..., None])
    # Tar comes last: the crew pours it over the lines too. It stands a little proud and is smooth.
    seams = np.max([songpaving.box(*ragged, box, .05) for box in repairs], axis=0) if repairs else 0.
    poured = np.maximum(songpaving.strokes(shape, density, tar, .055, own), seams)
    colour += (np.array(TAR, "f")-colour)*(.88*poured)[..., None]
    slopes, height = slopes*(1.-.8*poured)[..., None], height+.003*poured
    songbuild.checkpoint()
    # Tyres sweep the needles off their tracks onto the seams and the middle of the lanes.
    shelter = np.exp(-.5*((across+LANE/2) % LANE-LANE/2)**2/.35**2)+.7*np.exp(-.5*(across % LANE-LANE/2)**2/.22**2)
    share = np.clip(.05+.10*shelter+.05*large, 0., 1.)
    colour = _fallen(colour, density, share, same)
    if kind == NEEDLES:
        clumps = np.clip(.55*songpaving.clouds(shape, density, .5, own)+.35*large+.9*shelter-.35, 0., 1.)
        colour = _fallen(colour, density, clumps*ends, own)
    return songpaving.colours(colour), songpaving.normal(slopes, height, density)


@songcache.stored
def material(kind, panels):
    """The deck's KN5 material of a surface: (material, [(image name, bytes), ...]). Pure."""
    return songpaving.material(NAMES[kind], surface(kind, panels), LIGHT)


def courses(surface, seed):
    """The surface (of NAMES) of each guide interval of the deck: whole repeats of the picture, plain ones in between. Pure.

    Two to four plain repeats follow every scar, so each stretch is one more mesh and not one per repeat."""
    v = surface.atlas[:, 1, 1]
    tile = np.floor(.5*(v[1:]+v[:-1])).astype(int)
    tile -= tile.min()
    rng = songorbit._random(seed, "redwood/pavement")
    order, last = [], PLAIN
    while len(order) <= tile.max():
        order += [PLAIN]*int(rng.integers(2, 5))
        last = int(rng.choice([k for k in (SEALED, PATCHED, NEEDLES) if k != last]))
        order.append(last)
    return np.array(order)[tile]


def deck(surface, seed):
    """The race deck's meshes, each in the surface its stretch of road wears."""
    return songdeck.mesh_nodes(surface, courses(surface, seed))


# ------------------------------------------------------------- roadside
def paint_material():
    """The edge lines' worn white: (material, (name, bytes)). Pure."""
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), WHITE).save(stream, "PNG")
    light = {"ksAmbient": .43, "ksDiffuse": .29, "ksSpecular": .05, "ksSpecularEXP": 20.}
    return kn5.Material("redwood_line", "ksPerPixel", 0, 0, 0, songpaving.props(light), [("txDiffuse", 0, "redwood_line.png")]), \
        ("redwood_line.png", stream.getvalue())


@songcache.stored
def shoulder_material():
    """The paved shoulder, needles drifting over its outer half: (material, (name, bytes)). Pure.

    Its picture is 1.8 m across and 3.6 m long, like the shoulder's UVs (songscenery._shoulders)."""
    shape, density = (512, 256), (512/3.6, 256/1.8)
    rng, v = np.random.default_rng(77), np.arange(shape[0])/shape[0]
    out = (np.arange(shape[1])+.5)/shape[1]
    tone = (1.+.62*songpaving.grain(shape, density)[..., 0])*(1.+.03*songpaving.clouds(shape, density, .16, rng))
    colour, litter = tone[..., None]*np.array(GREY, "f"), _needles(shape, density)
    # The drift's edge wanders and joins itself every 3.6 metres.
    edge = .62+sum(rng.uniform(.02, .06)*np.sin(2*np.pi*k*v+rng.uniform(0., 6.3)) for k in range(1, 9))
    cover = np.clip((out[None]-edge[:, None])/.34+.45*(litter.mean(axis=2)/litter.mean()-1.), 0., .92)[..., None]
    image = songpaving.packed("redwood_shoulder", songpaving.colours(colour*(1.-cover)+litter*cover))
    return kn5.Material("redwood_shoulder", "ksPerPixel", 0, 0, 0, songpaving.props(LIGHT), [("txDiffuse", 0, image[0])]), image


# ------------------------------------------------------------ pit floor
@lru_cache(maxsize=1)
def pit_floor():
    """The ranger station's paving from the pit wall to the boxes' back walls: colour and normal map as bytes arrays. Pure.

    songalpinepaving.lay puts it on the pit lane's mesh, so it covers the same WIDTH and LENGTH. Outwards: the road's own
    asphalt with the lane's tyre marks, a poured concrete gutter, the apron, a kerb and the boxes' concrete slabs."""
    width, length = songalpinepaving.WIDTH, songalpinepaving.LENGTH
    density = PIT_SIZE[0]/length, PIT_SIZE[1]/width
    along = (length*(1.-(np.arange(PIT_SIZE[0], dtype="f")+.5)/PIT_SIZE[0]))[:, None]
    across = ((np.arange(PIT_SIZE[1], dtype="f")+.5)/density[1])[None]
    rng, grain = np.random.default_rng(1935), songpaving.grain(PIT_SIZE, density)
    large, small = songpaving.clouds(PIT_SIZE, density, 1.2, rng), songpaving.clouds(PIT_SIZE, density, .2, rng)
    tracks = sum(np.exp(-.5*((across-songpaving.DRIVEN-side)/.24)**2) for side in (-TRACK, TRACK))
    tone = (.90+.04*large+.03*small)*(1.-.12*tracks)*(1.+.62*grain[..., 0])
    colour, slopes, height = tone[..., None]*np.array(GREY, "f"), .6*grain[..., 1:], np.zeros(PIT_SIZE, "f")
    cracks = [songpaving.wander((side, start), (0., long), rng, .022) for side, start, long in ((3.4, 2., 9.), (7.6, 15., 7.), (12.6, 26., 6.))]
    tar = songpaving.strokes(PIT_SIZE, density, cracks, .055, rng)
    colour += (np.array(TAR, "f")-colour)*(.85*tar)[..., None]
    slab = songpaving.concrete(PIT_SIZE, density)*(1.+.05*large+.03*small)[..., None]
    songbuild.checkpoint()
    for (a, b), pitch, dish in ((GUTTER, 3.2, .03), (KERB, 3.2, 0.), ((KERB[1], width), songpit.BAY/2, 0.)):
        inside = (across >= a) & (across <= b)
        joint = np.clip((.007-abs((along+pitch/2) % pitch-pitch/2))/.004+.5, 0., 1.)
        joint = np.maximum(joint, np.clip((.007-np.minimum(across-a, b-across))/.004+.5, 0., 1.))
        colour = np.where(inside[..., None], slab*(1.-.55*joint)[..., None], colour)
        slopes = np.where(inside[..., None], .2*slopes, slopes)
        height -= inside*(.004*joint+dish*(1.-(2*(across-a)/(b-a)-1.)**2))
    colour *= (1.-songpaving.turns(across, along, length))[..., None]
    for box in range(round(length/songpit.BAY)):
        songbuild.checkpoint()
        middle = (box+.5)*songpit.BAY
        # Oil under the engine where the car stops, and older spots in the box.
        for _ in range(9):
            s, o = middle+rng.uniform(-3., 3.), rng.choice((songpaving.STALL, 16., 19.))+rng.normal(0., .8)
            reach = np.hypot((along-s+length/2) % length-length/2, across-o)/rng.uniform(.06, .4)+.25*small
            colour *= (1.-rng.uniform(.12, .42)*np.clip(1.5-reach, 0., 1.))[..., None]
    # The wind leaves needles along the pit wall, in the gutter and against the kerb and the back walls.
    lee = sum(k*np.exp(-((across-x)/reach)**2) for x, reach, k in
              ((1.9, .7, 1.), (sum(GUTTER)/2, .16, .9), (KERB[0], .4, .8), (width-.9, .5, .8)))
    for _ in range(2):
        colour = _fallen(colour, density, np.clip(lee*(.75+.3*large+.2*small)+.03, 0., 1.), rng)
    return songpaving.colours(colour), songpaving.normal(slopes, height, density)


@songcache.stored
def pit_material(name):
    """The pit floor's KN5 material under name: (material, [(image name, bytes), ...]). Pure."""
    images = [songpaving.packed(label, values) for label, values in zip(PIT_NAMES, pit_floor())]
    return kn5.Material(name, "ksPerPixelNM", 0, 0, 0, songpaving.props({**LIGHT, "ksSpecular": .05}),
                        [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])]), images
