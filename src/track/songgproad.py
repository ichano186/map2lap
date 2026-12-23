"""Grand Prix's paving: dark racing asphalt laid in lanes, the rubber on the racing line, a paved shoulder and the pit floor.

A race track has no lane markings: only the white lines at its edges tell where it ends. Dimensions in metres."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image

from track import kn5, obj_to_kn5, songalpinepaving, songbuild, songcache, songdeck, songorbit, songpit, songredwoodroad as paving, textures

NAMES = ("grandprix_road", "grandprix_road_joint")
PLAIN, JOINT = range(2)
LANE, LENGTH = 4., 16.
# Polymer bitumen with fine stones, washed by a few seasons: darker and more even than any public road.
GREY = (70., 70., 71.)
# A paver lays strips this wide. Its seams are tight, dark and straight.
STRIP, SEAM = 4., .02
WHITE = (222, 221, 214)
LIGHT = {"ksAmbient": .41, "ksDiffuse": .27, "ksSpecular": .05, "ksSpecularEXP": 14.}
# The racing line: metres it keeps from the road's edge, metres of rubber across, how dark, and its height over the deck.
MARGIN, RUBBER, DARK, LIFT = 1.3, 4.2, .46, .012
SAMPLE = 6.                 # Metres between the points the line is worked out at.
PIT_NAMES = ("grandprix_pit_floor", "grandprix_pit_floor_nm")
DRIVEN, STALL, FRONT = 5.8, 12., 14.4
CONCRETE = (128., 126., 121.)


@lru_cache(maxsize=8)
def surface(kind, panels):
    """One repeat of the deck, panels lanes wide: colour and DirectX normal map as bytes arrays. Pure.

    kind: of NAMES. JOINT carries the seam across the road where one day's paving ended."""
    scale = min(128, 4096//int(panels*LANE))
    shape = tuple(1 << round(np.log2(metres*scale)) for metres in (LENGTH, panels*LANE))
    density = shape[0]/LENGTH, shape[1]/(panels*LANE)
    along = ((np.arange(shape[0], dtype="f")+.5)/density[0])[:, None]
    across = ((np.arange(shape[1], dtype="f")+.5)/density[1])[None]
    rng = np.random.default_rng(1950)
    grain = paving._grain(shape, density)
    large, small = paving._clouds(shape, density, 1.1, rng), paving._clouds(shape, density, .14, rng)
    songbuild.checkpoint()
    # Each strip was a truckload of its own: a shade lighter or darker than its neighbour.
    strip = np.random.default_rng(1951).uniform(-.025, .025, panels)[(across/STRIP).astype(int).clip(0, panels-1)]
    tone = 1.+.018*large+.022*small+strip
    seam = np.clip((SEAM/2-abs((across+STRIP/2+.004*large) % STRIP-STRIP/2))/.008+.5, 0., 1.)
    seam = seam*((across > .5) & (across < panels*LANE-.5))
    if kind == JOINT:
        seam = np.maximum(seam, np.clip((SEAM-abs(along-LENGTH/2-.01*large))/.008+.5, 0., 1.))
        # The new day's asphalt is a little darker right behind the seam, where the roller waited.
        tone = tone*(1.-.05*np.exp(-((along-LENGTH/2-.5)/.5)**2))
    tone = tone*(1.-.28*seam)
    colour = (tone*(1.+.50*grain[..., 0]))[..., None]*np.array(GREY, "f")
    slopes = .55*grain[..., 1:]*(1.-.5*seam)[..., None]
    return paving._bytes(colour), paving._normal(slopes, -.002*seam, density)


@songcache.stored
def material(kind, panels):
    """The deck's KN5 material of a surface: (material, [(image name, bytes), ...]). Pure."""
    name = NAMES[kind]
    colour, normal = surface(kind, panels)
    images = [paving._packed(name, colour), paving._packed(name+"_nm", normal, paving.CALM)]
    return kn5.Material(name, "ksPerPixelNM", 0, 0, 0, paving._props(LIGHT),
                        [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])]), images


def courses(surface, seed):
    """The surface (of NAMES) of each guide interval of the deck: a joint every 100 to 250 metres. Pure."""
    v = surface.atlas[:, 1, 1]
    tile = np.floor(.5*(v[1:]+v[:-1])).astype(int)
    tile -= tile.min()
    rng, order = songorbit._random(seed, "grandprix/pavement"), []
    while len(order) <= tile.max():
        order += [PLAIN]*int(rng.integers(6, 15))+[JOINT]
    return np.array(order)[tile]


def deck(surface, seed):
    """The race deck's meshes, each in the surface its stretch of road wears."""
    return songdeck.mesh_nodes(surface, courses(surface, seed))


# --------------------------------------------------------- racing line
def _shortest_bends(centre, right, room, closed, rounds=900):
    """Metres right of the middle for each point, so that the line through them bends as little as room allows. Pure.

    Each round moves every point towards the place where its five-point curve has least bending, on ever finer steps."""
    offset = np.zeros(len(centre))
    count = len(centre)
    for step in (16, 8, 4, 2, 1):
        if count < 6*step:
            continue
        index = np.arange(0, count, step)
        c, r, limit = centre[index], right[index], room[index]
        value = offset[index].copy()
        for _ in range(rounds//5):
            for start in range(3):                  # Points three apart do not see each other's move.
                p = c+value[:, None]*r
                if closed:
                    a, b, d, e = (np.roll(p, k, axis=0) for k in (2, 1, -1, -2))
                else:
                    q = np.pad(p, ((2, 2), (0, 0)), mode="reflect", reflect_type="odd")
                    a, b, d, e = q[:-4], q[1:-3], q[3:-1], q[4:]
                target = (4*(b+d)-(a+e))/6.
                move = ((target-p)*r).sum(axis=1)
                mask = np.arange(len(p)) % 3 == start
                value = np.where(mask, np.clip(value+move, -limit, limit), value)
        at = np.r_[index, count] if closed else index
        offset = np.interp(np.arange(count), at, np.r_[value, value[:1]] if closed else value)
        offset = np.clip(offset, -room, room)
    return offset


def racing_line(pit):
    """Metres right of the road's middle where cars drive, per deck row: outside, apex, outside. Pure."""
    d = pit.deck.distance
    count = max(8, int(round(d[-1]/SAMPLE)))
    at = np.linspace(0., d[-1], count, endpoint=not pit.circuit)
    centre = np.column_stack([np.interp(at, d, c) for c in pit.deck.centre[:, ::2].T])
    right = np.column_stack([np.interp(at, d, c) for c in pit.deck.right[:, ::2].T])
    right /= np.linalg.norm(right, axis=1)[:, None]
    room = np.maximum(0., np.interp(at, d, pit.deck.width)-MARGIN)
    offset = _shortest_bends(centre, right, room, pit.circuit)
    if pit.circuit:
        at, offset = np.r_[at, d[-1]], np.r_[offset, offset[0]]
    return np.clip(np.interp(d, at, offset), -(pit.deck.width-MARGIN), pit.deck.width-MARGIN)


@songcache.stored
def rubber_material():
    """Rubber that tyres leave: dark, streaky along the road and gone at both sides: (material, [(image name, bytes)]). Pure."""
    shape = (512, 256)
    rng = np.random.default_rng(1952)
    density = shape[0]/24., shape[1]/RUBBER
    x = (np.arange(shape[1])+.5)/shape[1]*2.-1.
    # Two wheel tracks in a broad darker band.
    band = np.clip((1.-abs(x))/.45, 0., 1.)
    profile = band*band*(3.-2.*band)*(.62+.38*(np.exp(-((x-.38)/.16)**2)+np.exp(-((x+.38)/.16)**2)))
    streaks = paving._soft(rng.standard_normal(shape, dtype="f"), (2.2*density[0], .035*density[1]))
    alpha = np.clip(profile[None]*(1.+.16*streaks/streaks.std()), 0., 1.)*DARK*255.
    picture = np.dstack([np.full(shape, 20.)]*3+[alpha]).clip(0, 255).astype("uint8")
    image = "grandprix_rubber.dds", textures.dds_mipmaps(Image.fromarray(picture), alpha=True, smallest=1)
    values = {**LIGHT, "ksSpecular": .10, "ksSpecularEXP": 20.}
    # Drawn over the deck without writing depth, as a decal.
    return kn5.Material("grandprix_rubber", "ksPerPixel", 1, 0, 1, paving._props(values), [("txDiffuse", 0, image[0])]), [image]


def rubber(pit, rows, slot):
    """The racing line's rubber as a thin strip on the deck rows (left, middle, right): KN5 meshes."""
    d, half = pit.deck.distance, pit.deck.width
    line = racing_line(pit)
    share = np.linspace(-.5, .5, 5)
    offset = np.clip(line[:, None]+share*RUBBER, -half[:, None], half[:, None])
    t = offset/half[:, None]
    left, middle, right = rows.transpose(1, 0, 2)
    points = np.where(t[..., None] < 0., middle[:, None]-t[..., None]*(left-middle)[:, None], middle[:, None]+t[..., None]*(right-middle)[:, None])
    points = points+LIFT*pit.deck.up[:, None]
    uv = np.stack(np.broadcast_arrays(share+.5, d[:, None]/24.), axis=2)
    cells = np.arange(len(d)-1)[:, None]*5+np.arange(4)
    faces = np.stack((cells, cells+5, cells+1, cells+1, cells+5, cells+6), axis=2).reshape(-1, 3)
    corner = points.reshape(-1, 3)[faces[:1]][0]
    if np.cross(corner[1]-corner[0], corner[2]-corner[0])[1] < 0.:
        faces = faces[:, ::-1]
    nodes = obj_to_kn5.mesh_nodes("nocol_grandprix_rubber", slot, True, points.reshape(-1, 3), uv.reshape(-1, 2), faces)
    for node in nodes:
        node.transparent, node.cast_shadows = 1, 0
    return nodes


# ------------------------------------------------------------ roadside
def paint_material():
    """The edge lines' white: (material, (name, bytes)). Pure."""
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), WHITE).save(stream, "PNG")
    light = {"ksAmbient": .43, "ksDiffuse": .30, "ksSpecular": .08, "ksSpecularEXP": 24.}
    return kn5.Material("grandprix_line", "ksPerPixel", 0, 0, 0, paving._props(light), [("txDiffuse", 0, "grandprix_line.png")]), \
        ("grandprix_line.png", stream.getvalue())


@songcache.stored
def shoulder_material():
    """The paved strip beyond the white line, older and paler than the track, its outer edge dusty: (material, (name, bytes)).

    Its picture is 1.8 m across and 3.6 m long, like the shoulder's UVs (songscenery._shoulders). Pure."""
    shape, density = (512, 256), (512/3.6, 256/1.8)
    rng, out = np.random.default_rng(78), (np.arange(shape[1])+.5)/shape[1]
    tone = (1.+.55*paving._grain(shape, density)[..., 0])*(1.+.03*paving._clouds(shape, density, .16, rng))
    colour = tone[..., None]*np.array(GREY, "f")*1.18
    dust = np.clip((out[None]-.70)/.30+.22*paving._clouds(shape, density, .10, rng), 0., 1.)*(out[None] > .5)
    colour += (np.array([128., 118., 96.], "f")-colour)*(.55*dust)[..., None]
    image = paving._packed("grandprix_shoulder", paving._bytes(colour))
    return kn5.Material("grandprix_shoulder", "ksPerPixel", 0, 0, 0, paving._props(LIGHT), [("txDiffuse", 0, image[0])]), image


# ------------------------------------------------------------ pit floor
@lru_cache(maxsize=1)
def pit_floor():
    """The paving from the pit wall to the garages' back walls: colour and normal map as bytes arrays. Pure.

    songalpinepaving.lay puts it on the pit lane's mesh. Outwards: asphalt with the fast lane's tyre marks, a concrete pad
    with a painted box before every garage, and the garages' polished grey floor."""
    size, width, length = paving.PIT_SIZE, songalpinepaving.WIDTH, songalpinepaving.LENGTH
    density = size[0]/length, size[1]/width
    along = (length*(1.-(np.arange(size[0], dtype="f")+.5)/size[0]))[:, None]
    across = ((np.arange(size[1], dtype="f")+.5)/density[1])[None]
    rng, grain = np.random.default_rng(1953), paving._grain(size, density)
    large, small = paving._clouds(size, density, 1.3, rng), paving._clouds(size, density, .2, rng)
    tracks = sum(np.exp(-.5*((across-DRIVEN-side)/.26)**2) for side in (-.8, .8))
    tone = (1.02+.035*large+.025*small)*(1.-.16*tracks)*(1.+.5*grain[..., 0])
    colour, slopes, height = tone[..., None]*np.array(GREY, "f"), .5*grain[..., 1:], np.zeros(size, "f")
    songbuild.checkpoint()
    inner = songpit.WORKING_LINES[1]+.12
    bay = (along % songpit.BAY)-songpit.BAY/2
    pad = (across > inner) & (across < FRONT)
    slab = paving._concrete(size, density)
    slab = slab/slab.mean()*np.array(CONCRETE, "f")*(1.+.05*large+.03*small)[..., None]
    joint = np.clip((.006-np.minimum(abs(abs(bay)-songpit.BAY/2), np.minimum(abs(across-inner), abs(across-FRONT))))/.004+.5, 0., 1.)
    colour = np.where(pad[..., None], slab*(1.-.5*joint)[..., None], colour)
    slopes = np.where(pad[..., None], .15*slopes, slopes)
    height -= pad*.004*joint
    # Sealed floor under the garage lamps: even, light and without any grain.
    inside = across >= FRONT
    colour = np.where(inside[..., None], np.array([132., 135., 138.], "f")*(1.+.012*large+.008*small)[..., None], colour)
    slopes = np.where(inside[..., None], 0.*slopes, slopes)

    def paint(cover, tint, wear=.9):
        nonlocal colour
        colour += (np.array(tint, "f")-colour)*(np.clip(cover, 0., 1.)*np.clip(wear+.10*small, 0., 1.))[..., None]
    # The box: a white frame, yellow stop marks for the front wheels, the crew's crosses for the four wheels.
    edge = np.maximum(abs(bay)-3.6, abs(across-STALL-.2)-1.75)
    paint(np.clip((.05-abs(edge))/.01+.5, 0., 1.), WHITE)
    for a, b in ((1.35, -.8), (1.35, .8), (-1.35, -.8), (-1.35, .8)):
        u, v = abs(bay-a), abs(across-STALL-b)
        paint(np.clip((.03-np.minimum(u, v))/.01+.5, 0., 1.)*(np.maximum(u, v) < .28), (226, 176, 30), .8)
    stop = np.clip((.06-abs(bay-2.45))/.01+.5, 0., 1.)*(abs(across-STALL) < 1.15)
    paint(stop, (226, 176, 30))
    songbuild.checkpoint()
    colour *= (1.-paving._turns(across, along, length))[..., None]
    return paving._bytes(colour), paving._normal(slopes, height, density)


@songcache.stored
def pit_material(name):
    """The pit floor's KN5 material under name: (material, [(image name, bytes), ...]). Pure."""
    images = [paving._packed(label, values) for label, values in zip(PIT_NAMES, pit_floor())]
    return kn5.Material(name, "ksPerPixelNM", 0, 0, 0, paving._props({**LIGHT, "ksSpecular": .08}),
                        [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])]), images
