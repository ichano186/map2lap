"""Redwood's paving: an old two-way park road, its shoulder and the ranger station's pit floor. Dimensions in metres.

The deck's picture repeats every LENGTH metres, so a scar in it would return like fence posts. Most of the road wears the
plain picture, and now and then one of the others for a single repeat: cracks sealed with tar, a square repair, or a
stretch where needles gather (courses). All of them end alike, whatever the next one is."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from track import kn5, songalpine, songalpinepaving, songbuild, songcache, songdeck, songorbit, songpit

NAMES = ("redwood_road", "redwood_road_sealed", "redwood_road_patched", "redwood_road_needles")
PLAIN, SEALED, PATCHED, NEEDLES = range(4)
LANE, LENGTH = 4., 16.
# The deck changes its surface at the row nearest to a repeat's end: nothing but plain road lies this close to it.
QUIET = 1.2
# Sun-bleached and coarse: the binder has worn off the top of the stones. PHOTO: metres its scan covers.
SOURCE, PHOTO, GREY = "Asphalt031", 2.4, (97., 95., 89.)
GRAIN = .12                  # Only structure finer than this comes from the scan, whose dark spots would repeat.
BUMPS = 1.1                  # Slope for a step of the scan's mean brightness from one pixel to the next.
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
CALM = .5                    # The road's bumps fade faster than its colour (songalpine.mipped).

PIT_SIZE = (4096, 2048)      # Rows along the lane, columns across.
PIT_NAMES = ("redwood_pit_floor", "redwood_pit_floor_nm")
# A poured concrete gutter just inside the painted working lines, and the kerb before the boxes.
GUTTER = (songpit.WORKING_LINES[0]+songpit.LINE_WIDTH/2, songpit.WORKING_LINES[1]-songpit.LINE_WIDTH/2)
KERB, CONCRETE = (14.15, 14.4), ("Concrete034", 4.8, (118., 114., 104.))
DRIVEN, STALL = 5.8, 12.     # The middle of the fast lane, and where the cars stop.


# ------------------------------------------------------------- drawing
def _soft(field, sigma):
    """field smoothed over sigma pixels (rows, columns), wrapping at its edges. Pure."""
    v, u = np.fft.fftfreq(field.shape[0])[:, None]*sigma[0], np.fft.rfftfreq(field.shape[1])[None]*sigma[1]
    return np.fft.irfft2(np.fft.rfft2(field)*np.exp(-2.*np.pi**2*(u*u+v*v)), field.shape).astype("f")


def _clouds(shape, density, metres, rng):
    """Soft wrapping noise with spots of about metres and deviation 1. Pure given rng."""
    field = _soft(rng.standard_normal(shape, dtype="f"), [metres*n for n in density])
    return field/field.std()


@lru_cache(maxsize=4)
def _grain(shape, density):
    """The asphalt scan's fine structure over shape: relative brightness and the slopes across and down. Pure.

    density: pixels per metre along and across. Metre-wide pieces from random places of the scan overlap by half, so no
    repeat shows; dividing by their weights' root keeps the grain as strong between two pieces as inside one."""
    side = tuple(int(round(PHOTO*n)) for n in density)
    grey = songalpine._photo_tile(SOURCE, "Color", side).mean(axis=2)
    grey = grey/grey.mean()-_soft(grey/grey.mean(), [GRAIN*n for n in density])
    # The scan has no map of its bumps. Its pale stones stand out of the dark binder, so brightness serves as height.
    high = _soft(grey, (.8, .8))
    scan = np.dstack((grey, *(BUMPS*(np.roll(high, 1, k)-np.roll(high, -1, k)) for k in (1, 0))))
    rng = np.random.default_rng(1931)
    cells = [max(1, round(n/per/1.6)) for n, per in zip(shape, density)]
    at = [np.arange(n)*c/n for n, c in zip(shape, cells)]
    total, power = np.zeros((*shape, 3), "f"), np.zeros(shape, "f")
    for half in ((0., 0.), (0., .5), (.5, 0.), (.5, .5)):
        songbuild.checkpoint()
        v, u = at[0]+half[0], at[1]+half[1]
        piece = np.ix_(v.astype(int) % cells[0], u.astype(int) % cells[1])
        rows, columns = (rng.integers(0, n, cells)[piece] for n in side)
        weight = np.outer(np.sin(np.pi*(v % 1.))**2, np.sin(np.pi*(u % 1.))**2).astype("f")
        total += weight[..., None]*scan[(np.arange(shape[0])[:, None]+rows) % side[0],
                                        (np.arange(shape[1])[None]+columns) % side[1]]
        power += weight*weight
    return total/np.sqrt(power)[..., None]


def _wander(start, reach, rng, loose=.035):
    """A crack from start (across, along) over reach: points 15 cm apart that stray from the straight line. Pure given rng."""
    count = max(3, int(np.hypot(*reach)/.15))
    t = np.linspace(0., 1., count)[:, None]
    stray = np.cumsum(rng.normal(0., loose, (count, 2)), axis=0)
    return np.array(start)+t*np.array(reach)+stray-t*stray[-1]


def _strokes(shape, density, paths, width, rng):
    """Coverage of paths (points across and along), each drawn about width metres wide. Pure given rng."""
    image = Image.new("L", shape[::-1])
    pen = ImageDraw.Draw(image)
    for path in paths:
        points = [tuple(p) for p in path*[density[1], density[0]]]
        for a, b in zip(points, points[1:]):
            wide = max(1, round(width*rng.uniform(.75, 1.3)*density[1]))
            pen.line((a, b), fill=255, width=wide)
            if wide > 3:
                pen.ellipse([b[0]-wide/2, b[1]-wide/2, b[0]+wide/2, b[1]+wide/2], fill=255)
    return np.asarray(image.filter(ImageFilter.GaussianBlur(.7)), "f")/255.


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
    image = Image.fromarray(_bytes(colour+(dust-colour)*(.30*share)[..., None]))
    pen, tint = ImageDraw.Draw(image), rng.integers(0, len(SPRIGS), len(at))
    for a, b, k in zip((at-reach).tolist(), (at+reach).tolist(), tint.tolist()):
        pen.line((*a, *b), fill=SPRIGS[k], width=1)
    return np.asarray(image, "f")


def _box(across, along, box, seam=0.):
    """1 inside box (left, right, from, to), or on a seam of that width around it, soft at the edge. Pure."""
    a, b, c, d = box
    edge = np.maximum(abs(across-(a+b)/2)-(b-a)/2, abs(along-(c+d)/2)-(d-c)/2)
    return np.clip(((seam/2-abs(edge)) if seam else -edge)/.012+.5, 0., 1.)


def _normal(slopes, height, density):
    """A DirectX normal map from slopes (across, down) and a height in metres. Pure."""
    across = (np.roll(height, -1, 1)-np.roll(height, 1, 1))*density[1]/2.
    down = (np.roll(height, -1, 0)-np.roll(height, 1, 0))*density[0]/2.
    tilt = np.clip(slopes-np.dstack((across, down)), -.9, .9)
    up = np.sqrt(np.clip(1.-(tilt**2).sum(axis=2, keepdims=True), .05, 1.))
    return _bytes((np.concatenate((tilt, up), axis=2)+1.)*127.5)


def _bytes(values):
    """values as whole colour levels. Pure."""
    return np.clip(values+.5, 0., 255.).astype("uint8")


def _packed(name, values, calm=songalpine.CALM):
    """An image as BC7 DDS: (name, bytes). calm: see songalpine.mipped. Pure."""
    stream = io.BytesIO()
    Image.fromarray(values).save(stream, "PNG", compress_level=1)
    return name+".dds", songalpine.mipped(stream.getvalue(), bc7=True, calm=calm)


def _props(light):
    return [(key, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for key, value in light.items()]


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
                path = _wander((middle+rng.choice((-1, 1))*rng.uniform(.3, .75), rng.uniform(low, high-long)), (0., long), rng, .022)
                tar.append(path)
                tar.append(_wander(path[len(path)//2], (rng.uniform(-.5, .5), rng.uniform(.5, 1.1)), rng))
        elif kind == PATCHED:
            if rng.random() < .7:
                long, wide = rng.uniform(2., 5.5), rng.uniform(1.2, 1.9)
                start = rng.uniform(low, high-long)
                repairs.append((middle-wide/2, middle+wide/2, start, start+long))
        for _ in range(2 if kind in (SEALED, PATCHED) else 0):
            hair.append(_wander((middle+rng.uniform(-.8, .8), rng.uniform(low, high-2.)), (rng.uniform(-.3, .3), rng.uniform(.6, 1.9)), rng))
    if kind == SEALED:
        # Frost and roots split the road from side to side.
        for z in CROSSINGS:
            slant = rng.uniform(-.5, .5)
            tar.append(_wander((0., z-slant/2), (panels*LANE, slant), rng, .04))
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
def surface(kind, panels):
    """One repeat of the deck, panels lanes wide: colour and DirectX normal map as bytes arrays. Pure.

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
    grain = _grain(shape, density)
    large, small = _clouds(shape, density, .9, same), _clouds(shape, density, .16, same)
    songbuild.checkpoint()
    hair, tar, repairs = _scars(kind, panels, own)
    tone, height = 1.+.022*large+.025*small, np.zeros(shape, "f")
    patch = np.zeros(shape, "f")
    # Cut by hand: the edges stray a few centimetres.
    ragged = across+.022*large, along+.03*small
    for box in repairs:
        patch = np.maximum(patch, _box(*ragged, box))
    # A repair is young: dark, even, its stones still covered.
    tone = tone*(1.-patch)+REPAIR*(1.+.02*small)*patch
    tracks = sum(np.exp(-.5*((across % LANE-LANE/2-side*TRACK)/.3)**2) for side in (-1, 1))
    tone = tone*(1.-POLISH*tracks)
    crack = _strokes(shape, density, hair, .012, own)*(1.-patch)
    tone, height = tone*(1.-.5*crack), height-.003*crack
    colour = (tone*(1.+(.62-.25*patch)*grain[..., 0]))[..., None]*np.array(GREY, "f")
    slopes = grain[..., 1:]*(.60-.25*patch)[..., None]
    for cover, tint in _paint(across, along, panels, small+2.5*grain[..., 0]):
        colour += (np.array(tint, "f")-colour)*cover[..., None]
        slopes = slopes*(1.-.7*cover[..., None])
    # Tar comes last: the crew pours it over the lines too. It stands a little proud and is smooth.
    seams = np.max([_box(*ragged, box, .05) for box in repairs], axis=0) if repairs else 0.
    poured = np.maximum(_strokes(shape, density, tar, .055, own), seams)
    colour += (np.array(TAR, "f")-colour)*(.88*poured)[..., None]
    slopes, height = slopes*(1.-.8*poured)[..., None], height+.003*poured
    songbuild.checkpoint()
    # Tyres sweep the needles off their tracks onto the seams and the middle of the lanes.
    shelter = np.exp(-.5*((across+LANE/2) % LANE-LANE/2)**2/.35**2)+.7*np.exp(-.5*(across % LANE-LANE/2)**2/.22**2)
    share = np.clip(.05+.10*shelter+.05*large, 0., 1.)
    colour = _fallen(colour, density, share, same)
    if kind == NEEDLES:
        clumps = np.clip(.55*_clouds(shape, density, .5, own)+.35*large+.9*shelter-.35, 0., 1.)
        colour = _fallen(colour, density, clumps*ends, own)
    return _bytes(colour), _normal(slopes, height, density)


@songcache.stored
def material(kind, panels):
    """The deck's KN5 material of a surface: (material, [(image name, bytes), ...]). Pure."""
    name = NAMES[kind]
    colour, normal = surface(kind, panels)
    images = [_packed(name, colour), _packed(name+"_nm", normal, CALM)]
    return kn5.Material(name, "ksPerPixelNM", 0, 0, 0, _props(LIGHT),
                        [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])]), images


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
    return kn5.Material("redwood_line", "ksPerPixel", 0, 0, 0, _props(light), [("txDiffuse", 0, "redwood_line.png")]), \
        ("redwood_line.png", stream.getvalue())


@songcache.stored
def shoulder_material():
    """The paved shoulder, needles drifting over its outer half: (material, (name, bytes)). Pure.

    Its picture is 1.8 m across and 3.6 m long, like the shoulder's UVs (songscenery._shoulders)."""
    shape, density = (512, 256), (512/3.6, 256/1.8)
    rng, v = np.random.default_rng(77), np.arange(shape[0])/shape[0]
    out = (np.arange(shape[1])+.5)/shape[1]
    tone = (1.+.62*_grain(shape, density)[..., 0])*(1.+.03*_clouds(shape, density, .16, rng))
    colour, litter = tone[..., None]*np.array(GREY, "f"), _needles(shape, density)
    # The drift's edge wanders and joins itself every 3.6 metres.
    edge = .62+sum(rng.uniform(.02, .06)*np.sin(2*np.pi*k*v+rng.uniform(0., 6.3)) for k in range(1, 9))
    cover = np.clip((out[None]-edge[:, None])/.34+.45*(litter.mean(axis=2)/litter.mean()-1.), 0., .92)[..., None]
    image = _packed("redwood_shoulder", _bytes(colour*(1.-cover)+litter*cover))
    return kn5.Material("redwood_shoulder", "ksPerPixel", 0, 0, 0, _props(LIGHT), [("txDiffuse", 0, image[0])]), image


# ------------------------------------------------------------ pit floor
def _concrete(shape, density):
    """The poured floor's colour over shape. Pure."""
    source, metres, tint = CONCRETE
    rows = shape[0]//max(1, round(shape[0]/density[0]/metres))
    tile = songalpine._photo_tile(source, "Color", (rows, int(metres*density[1]))).mean(axis=2)
    tile = tile[np.arange(shape[0]) % rows][:, np.arange(shape[1]) % tile.shape[1]]
    return (1.+1.5*(tile/tile.mean()-1.))[..., None]*np.array(tint, "f")


def _turns(across, along, length):
    """Tyre marks from the fast lane into every box and out again, as darkness 0 to 1. Pure."""
    rng, marks = np.random.default_rng(1953), 0.
    for box in range(round(length/songpit.BAY)):
        songbuild.checkpoint()
        for way, reach in ((-1., 11.), (1., 9.)):
            s = ((along-(box+.5)*songpit.BAY+length/2) % length-length/2)*way-.6
            t = np.clip(s/reach, 0., 1.)
            path = STALL+(DRIVEN-STALL)*t*t*(3.-2.*t)
            fade = rng.uniform(.25, .5)*np.exp(-s.clip(0.)/4.5)*(s > 0.)*np.clip((reach-s)/2., 0., 1.)
            for side in (-.78, .78):
                marks = np.maximum(marks, fade*np.clip((.12-abs(across-path-side))/.03, 0., 1.))
    return marks


@lru_cache(maxsize=1)
def pit_floor():
    """The ranger station's paving from the pit wall to the boxes' back walls: colour and normal map as bytes arrays. Pure.

    songalpinepaving.lay puts it on the pit lane's mesh, so it covers the same WIDTH and LENGTH. Outwards: the road's own
    asphalt with the lane's tyre marks, a poured concrete gutter, the apron, a kerb and the boxes' concrete slabs."""
    width, length = songalpinepaving.WIDTH, songalpinepaving.LENGTH
    density = PIT_SIZE[0]/length, PIT_SIZE[1]/width
    along = (length*(1.-(np.arange(PIT_SIZE[0], dtype="f")+.5)/PIT_SIZE[0]))[:, None]
    across = ((np.arange(PIT_SIZE[1], dtype="f")+.5)/density[1])[None]
    rng, grain = np.random.default_rng(1935), _grain(PIT_SIZE, density)
    large, small = _clouds(PIT_SIZE, density, 1.2, rng), _clouds(PIT_SIZE, density, .2, rng)
    tracks = sum(np.exp(-.5*((across-DRIVEN-side)/.24)**2) for side in (-TRACK, TRACK))
    tone = (.90+.04*large+.03*small)*(1.-.12*tracks)*(1.+.62*grain[..., 0])
    colour, slopes, height = tone[..., None]*np.array(GREY, "f"), .6*grain[..., 1:], np.zeros(PIT_SIZE, "f")
    cracks = [_wander((side, start), (0., long), rng, .022) for side, start, long in ((3.4, 2., 9.), (7.6, 15., 7.), (12.6, 26., 6.))]
    tar = _strokes(PIT_SIZE, density, cracks, .055, rng)
    colour += (np.array(TAR, "f")-colour)*(.85*tar)[..., None]
    slab = _concrete(PIT_SIZE, density)*(1.+.05*large+.03*small)[..., None]
    songbuild.checkpoint()
    for (a, b), pitch, dish in ((GUTTER, 3.2, .03), (KERB, 3.2, 0.), ((KERB[1], width), songpit.BAY/2, 0.)):
        inside = (across >= a) & (across <= b)
        joint = np.clip((.007-abs((along+pitch/2) % pitch-pitch/2))/.004+.5, 0., 1.)
        joint = np.maximum(joint, np.clip((.007-np.minimum(across-a, b-across))/.004+.5, 0., 1.))
        colour = np.where(inside[..., None], slab*(1.-.55*joint)[..., None], colour)
        slopes = np.where(inside[..., None], .2*slopes, slopes)
        height -= inside*(.004*joint+dish*(1.-(2*(across-a)/(b-a)-1.)**2))
    colour *= (1.-_turns(across, along, length))[..., None]
    for box in range(round(length/songpit.BAY)):
        songbuild.checkpoint()
        middle = (box+.5)*songpit.BAY
        # Oil under the engine where the car stops, and older spots in the box.
        for _ in range(9):
            s, o = middle+rng.uniform(-3., 3.), rng.choice((STALL, 16., 19.))+rng.normal(0., .8)
            reach = np.hypot((along-s+length/2) % length-length/2, across-o)/rng.uniform(.06, .4)+.25*small
            colour *= (1.-rng.uniform(.12, .42)*np.clip(1.5-reach, 0., 1.))[..., None]
    # The wind leaves needles along the pit wall, in the gutter and against the kerb and the back walls.
    lee = sum(k*np.exp(-((across-x)/reach)**2) for x, reach, k in
              ((1.9, .7, 1.), (sum(GUTTER)/2, .16, .9), (KERB[0], .4, .8), (width-.9, .5, .8)))
    for _ in range(2):
        colour = _fallen(colour, density, np.clip(lee*(.75+.3*large+.2*small)+.03, 0., 1.), rng)
    return _bytes(colour), _normal(slopes, height, density)


@songcache.stored
def pit_material(name):
    """The pit floor's KN5 material under name: (material, [(image name, bytes), ...]). Pure."""
    images = [_packed(label, values) for label, values in zip(PIT_NAMES, pit_floor())]
    return kn5.Material(name, "ksPerPixelNM", 0, 0, 0, _props({**LIGHT, "ksSpecular": .05}),
                        [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])]), images
