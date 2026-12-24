"""The road of Ha Long: sun-bleached coast asphalt, stretches patched after every rainy season, and the cast concrete
slabs that carry traffic through the villages and the rock tunnels. All dimensions in metres.

Vietnam paints the line between the two directions yellow and the lane lines white."""

from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from track import kn5, songalpine, songasfalto, songbuild, songcache, songdeck, songkarst, songorbit, songpit

ASPHALT, PATCHED, CONCRETE = range(3)
NAMES = ("song_road", "halong_patched", "halong_slabs")
# Metres of road per repeat, as songalpine.road, and the length of one concrete slab. Slabs are cast one lane wide.
TILE, SLAB = 16., 4.
LINE = .12
YELLOW, WHITE = (222., 168., 44.), (226., 224., 212.)
# Paint and period of the dashes: the direction line, then the lanes. Both periods divide TILE.
CENTRE_DASH, LANE_DASH = (4.5, 8.), (2., 8.)


def courses(d, zones, bores, circuit, seed):
    """One of the three surfaces per interval between the deck rows at d metres. The pit and the start keep the smooth one. Pure."""
    rng = songorbit._random(seed, "halong/road")
    mid = .5*(d[1:]+d[:-1])
    low = (0. if circuit else songpit.APPROACH)+songpit.ACCESS_END+12.
    high = d[-1]-(songpit.ACCESS_END if circuit else songpit.RUNOUT)-25.
    edges = np.cumsum(rng.uniform(45., 170., int(d[-1]/45.)+1))
    result = np.where((np.searchsorted(edges, mid) % 3 == 1) & (mid > low) & (mid < high), PATCHED, ASPHALT)
    for a, b in [*zones, *((a-9., b+9.) for a, b in bores)]:
        result[(mid > max(a, low)) & (mid < min(b, high))] = CONCRETE
    return result


def deck(surface, pit, zones, seed):
    """The race deck's nodes, each stretch with its surface as material number."""
    bores = [(s-songkarst.TUNNEL, s+songkarst.TUNNEL) for s in songkarst.tunnels(pit, zones, seed)]
    d = np.r_[0., np.linalg.norm(np.diff(surface.rows[:, 1], axis=0), axis=1).cumsum()]
    return songdeck.mesh_nodes(surface, courses(d, zones, bores, pit.circuit, seed))


def _grid(panels, pitch):
    """(rows, columns) of the atlas as powers of two and its pixels per metre along and across. Pure."""
    width = panels*pitch
    scale = min(128, 4096//int(width))
    shape = tuple(1 << (int(metres*scale)-1).bit_length() for metres in (TILE, width))
    return shape, (shape[0]/TILE, shape[1]/width)


def _mask(image, blur):
    """A drawn mask as 0..1 floats with softened edges. Pure."""
    return np.asarray(image.filter(ImageFilter.GaussianBlur(blur)), "f")/255.


def _cracks(shape, scale, count, longest, rng):
    """Branching cracks as 0..1, clear of the seam between two repeats. Pure given rng."""
    image = Image.new("L", shape[::-1])
    pen = ImageDraw.Draw(image)
    for _ in range(count):
        a = np.array([rng.uniform(0., shape[1]), rng.uniform(.04, .96)*shape[0]])
        angle = rng.normal(0., .5) if rng.random() < .65 else rng.normal(np.pi/2., .3)
        b = a+rng.uniform(.3, 1.)*longest*np.array([np.sin(angle)*scale[1], np.cos(angle)*scale[0]])
        b[1] = np.clip(b[1], .03*shape[0], .97*shape[0])
        songasfalto._fracture(pen, a, b, int(rng.integers(1, 4)), rng)
    return _mask(image, .6)


def _patches(shape, scale, count, rng):
    """Rectangles cut out and filled again: (0..1 filled, 0..1 tar bead round the cut). Pure given rng."""
    fill, bead = Image.new("L", shape[::-1]), Image.new("L", shape[::-1])
    taken = []
    for _ in range(4*count):
        half = np.array([rng.uniform(.35, 1.5)*scale[1], rng.uniform(.5, 2.6)*scale[0]])
        middle = np.array([rng.uniform(0., shape[1]), rng.uniform(half[1]+.03*shape[0], .97*shape[0]-half[1])])
        if len(taken) == count or any(np.all(abs(middle-m) < 1.12*(half+h)) for m, h in taken):
            continue
        taken.append((middle, half))
        corners = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])*half*rng.uniform(.93, 1.05, (4, 2))+middle
        outline = [tuple(p) for p in corners]
        ImageDraw.Draw(fill).polygon(outline, fill=int(rng.integers(130, 255)))
        ImageDraw.Draw(bead).line([*outline, outline[0]], fill=255, width=max(2, int(.045*scale[0])))
    return _mask(fill, 1.), _mask(bead, 1.1)


def _paint(shape, scale, panels, pitch):
    """Lane lines: (0..1 yellow, 0..1 white) before wear. Pure."""
    across = (np.arange(shape[1])+.5)/scale[1]
    lines = [np.zeros(shape, "f"), np.zeros(shape, "f")]
    for seam in range(1, panels):
        middle = seam == panels//2
        dash = songalpine._dashes(shape[0], scale[0], CENTRE_DASH if middle else LANE_DASH)
        stripe = np.clip((LINE/2.-abs(across-seam*pitch))*scale[1]+.5, 0., 1.)
        k = 0 if middle else 1
        lines[k] = np.maximum(lines[k], stripe[None, :]*dash[:, None])
    return lines


def _concrete(shape, scale, panels, pitch, rng):
    """Cast slabs: (colour, relief in metres). Pure given rng."""
    noise = songasfalto._noise
    photo = songalpine._photo_tile("Concrete034", "Color", (int(4.*scale[0]), int(4.*scale[1]))).astype("f")
    photo = np.tile(photo, (shape[0]//photo.shape[0]+1, shape[1]//photo.shape[1]+1, 1))[:shape[0], :shape[1]]
    along, across = ((np.arange(n, dtype="f")+.5)/s for n, s in zip(shape, scale))
    slab = rng.normal(size=(int(TILE/SLAB), panels))[(along//SLAB).astype(int)][:, np.minimum(across//pitch, panels-1).astype(int)]
    seam = np.minimum(abs((along+SLAB/2.) % SLAB-SLAB/2.)[:, None], abs((across+pitch/2.) % pitch-pitch/2.)[None, :])
    seam = seam+.012*noise(shape, 9., rng)
    joint = np.clip((.022-seam)*90., 0., 1.)
    chipped = np.clip((.075-seam)*14., 0., 1.)*np.clip(noise(shape, 14., rng)-.4, 0., 1.)
    cracks = _cracks(shape, scale, 5+2*panels, 2.6, rng)
    stain = np.clip(noise(shape, .8*scale[0], rng)-.35, 0., 1.5)
    colour = 1.35*(photo-photo.mean(axis=(0, 1)))+np.array([124., 119., 108.])
    colour *= (1.+.055*slab+.035*noise(shape, 1.7*scale[0], rng)-.11*stain)[..., None]
    colour *= (1.-.58*joint-.26*chipped-.48*cracks)[..., None]
    return colour, -.006*joint-.005*chipped-.004*cracks+.0012*slab


def _bitumen(shape, scale, kind, rng):
    """Bleached asphalt, with many repairs where kind is PATCHED: (colour, relief in metres, normal of the grain). Pure
    given rng."""
    noise = songasfalto._noise
    colour, normal = songalpine._asphalt(shape, scale)
    worn = noise(shape, 2.3*scale[0], rng)
    dust = noise(shape, .5*scale[0], rng)
    colour = colour*(np.array([1.20, 1.15, 1.06])*(1.+.05*worn+.03*dust)[..., None])
    # Laterite from the verges lies in the pores: a breath of red wherever the surface is rough.
    red = np.clip(.55*worn+.35*dust-.55, 0., 1.)[..., None]
    colour += .20*red*(np.array([146., 112., 86.])-colour)
    many = kind == PATCHED
    cracks = _cracks(shape, scale, int(shape[1]/scale[1]*(2.2 if many else .7)), 3.4, rng)
    fill, bead = _patches(shape, scale, int(shape[1]/scale[1]*(.75 if many else .1)), rng)
    colour *= (1.-.36*fill)[..., None]
    # Cracks here are poured out with hot tar, which shines black and lies a little proud.
    tar = np.clip(np.maximum(bead, 1.2*cracks), 0., 1.)[..., None]
    colour += .74*tar*(np.array([38., 37., 38.])-colour)
    return colour, .0022*tar[..., 0]-.004*fill+.0008*dust, normal


def surface(kind, panels, pitch, lines=True):
    """One TILE of road across all lanes of the atlas: colour and DirectX normal arrays. lines: with its paint. Pure."""
    rng = np.random.default_rng(2212+kind)
    shape, scale = _grid(panels, pitch)
    if kind == CONCRETE:
        colour, relief = _concrete(shape, scale, panels, pitch, rng)
        normal = np.broadcast_to(np.array([128., 128., 255.], "f"), (*shape, 3))
    else:
        colour, relief, normal = _bitumen(shape, scale, kind, rng)
    songbuild.checkpoint()
    across = (np.arange(shape[1])+.5)/scale[1] % pitch-pitch/2.
    tyres = sum(np.exp(-.5*((across-side*.8)/.28)**2) for side in (-1, 1))
    oil = np.exp(-.5*(across/.35)**2)
    colour = colour*(1.-.075*tyres-.045*oil)[None, :, None]
    flakes = np.clip(.80+.30*songasfalto._noise(shape, 5., rng)+.22*songasfalto._noise(shape, 26., rng)-.18*tyres[None, :], 0., .96)
    for mask, pigment in zip(_paint(shape, scale, panels, pitch) if lines else (), (YELLOW, WHITE)):
        colour += (mask*flakes)[..., None]*(np.array(pigment, "f")-colour)
    v, u = np.gradient(relief, 1./scale[0], 1./scale[1])
    normal = normal-127.5*np.stack((u, v, 0.*u), axis=-1)
    return np.clip(colour, 0., 255.).astype("uint8"), np.clip(normal, 0., 255.).astype("uint8")


def _dds(values, calm=songalpine.CALM):
    """An RGB array as BC7 DDS with calm distant levels. Pure."""
    stream = io.BytesIO()
    Image.fromarray(values).save(stream, "PNG", compress_level=1)
    return songalpine.mipped(stream.getvalue(), bc7=True, calm=calm)


def finished(name, colour, normal, specular):
    """A road surface as KN5 material and images: (material, [(name, bytes), ...]). Pure."""
    gloss = {"ksSpecular": specular, "ksSpecularEXP": 16.}
    props = [(key, gloss.get(key, value), (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for key, value in songalpine.ASPHALT.items()]
    return (kn5.Material(name, "ksPerPixelNM", 0, 0, 0, props, [("txDiffuse", 0, name+".dds"), ("txNormal", 1, name+"_nm.dds")]),
            [(name+".dds", _dds(colour)), (name+"_nm.dds", _dds(normal, songalpine.ROAD_CALM))])


@lru_cache(maxsize=6)
@songcache.stored
def material(kind, panels, pitch):
    """KN5 material and images of one surface. Pure."""
    return finished(NAMES[kind], *surface(kind, panels, pitch), .05 if kind == CONCRETE else .06)


def edge(name, tint, dust, seed):
    """The strip outside the edge line, 1.8 m across and 3.6 m long: old asphalt, tinted, under earth and grit of colour
    dust that the rain washes from the verge. (material, (name, bytes)). Pure."""
    rng = np.random.default_rng(seed)
    shape = 512, 256
    colour, _ = songalpine._asphalt(shape, (shape[0]/3.6, shape[1]/1.8))
    noise = songasfalto._noise
    colour = colour*np.array(tint)
    # u runs from the road outwards on both sides (songscenery._shoulders).
    out = np.linspace(0., 1., shape[1])[None, :]
    earth = np.clip(1.5*out-.62+.42*noise(shape, 40., rng)+.22*noise(shape, 7., rng), 0., .88)[..., None]
    grit = 13.*noise(shape, 1.6, rng)[..., None]
    colour += earth*(np.array(dust)+grit-colour)
    props = [(key, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for key, value in songalpine.ASPHALT.items()]
    return kn5.Material(name, "ksPerPixel", 0, 0, 0, props, [("txDiffuse", 0, name+".dds")]), \
        (name+".dds", _dds(np.clip(colour, 0., 255.).astype("uint8")))


@lru_cache(maxsize=1)
@songcache.stored
def shoulder():
    """The strip outside the edge line, under red earth. See edge. Pure."""
    return edge("halong_shoulder", (1.18, 1.13, 1.04), (118., 101., 82.), 2215)
