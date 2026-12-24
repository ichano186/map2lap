"""Asphalt grain, tar repairs and the concrete pit floors shared by the Norway, Redwood and Grand Prix designs."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from track import kn5, songalpine, songbuild, songpit

SOURCE, PHOTO = "Asphalt031", 2.4   # Scan and its width in metres.
GRAIN = .12                  # Only structure finer than this comes from the scan, whose dark spots would repeat.
BUMPS = 1.1                  # Slope for a step of the scan's mean brightness from one pixel to the next.
CALM = .5                    # The road's bumps fade faster than its colour (songalpine.mipped).
PIT_SIZE = (4096, 2048)      # Rows along the lane, columns across.
CONCRETE = ("Concrete034", 4.8, (118., 114., 104.))   # Source, metres per tile and colour before the kit's tint.
DRIVEN, STALL = 5.8, 12.     # The middle of the fast lane, and where the cars stop.


def soft(field, sigma):
    """field smoothed over sigma pixels (rows, columns), wrapping at its edges. Pure."""
    v, u = np.fft.fftfreq(field.shape[0])[:, None]*sigma[0], np.fft.rfftfreq(field.shape[1])[None]*sigma[1]
    return np.fft.irfft2(np.fft.rfft2(field)*np.exp(-2.*np.pi**2*(u*u+v*v)), field.shape).astype("f")


def clouds(shape, density, metres, rng):
    """Soft wrapping noise with spots of about metres and deviation 1. Pure given rng."""
    field = soft(rng.standard_normal(shape, dtype="f"), [metres*n for n in density])
    return field/field.std()


@lru_cache(maxsize=4)
def grain(shape, density):
    """The asphalt scan's fine structure over shape: relative brightness and the slopes across and down. Pure.

    density: pixels per metre along and across. Metre-wide pieces from random places of the scan overlap by half, so no
    repeat shows; dividing by their weights' root keeps the grain as strong between two pieces as inside one."""
    side = tuple(int(round(PHOTO*n)) for n in density)
    grey = songalpine._photo_tile(SOURCE, "Color", side).mean(axis=2)
    grey = grey/grey.mean()-soft(grey/grey.mean(), [GRAIN*n for n in density])
    # The scan has no map of its bumps. Its pale stones stand out of the dark binder, so brightness serves as height.
    high = soft(grey, (.8, .8))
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


def wander(start, reach, rng, loose=.035):
    """A crack from start (across, along) over reach: points 15 cm apart that stray from the straight line. Pure given rng."""
    count = max(3, int(np.hypot(*reach)/.15))
    t = np.linspace(0., 1., count)[:, None]
    stray = np.cumsum(rng.normal(0., loose, (count, 2)), axis=0)
    return np.array(start)+t*np.array(reach)+stray-t*stray[-1]


def strokes(shape, density, paths, width, rng):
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


def box(across, along, box, seam=0.):
    """1 inside box (left, right, from, to), or on a seam of that width around it, soft at the edge. Pure."""
    a, b, c, d = box
    edge = np.maximum(abs(across-(a+b)/2)-(b-a)/2, abs(along-(c+d)/2)-(d-c)/2)
    return np.clip(((seam/2-abs(edge)) if seam else -edge)/.012+.5, 0., 1.)


def normal(slopes, height, density):
    """A DirectX normal map from slopes (across, down) and a height in metres. Pure."""
    across = (np.roll(height, -1, 1)-np.roll(height, 1, 1))*density[1]/2.
    down = (np.roll(height, -1, 0)-np.roll(height, 1, 0))*density[0]/2.
    tilt = np.clip(slopes-np.dstack((across, down)), -.9, .9)
    up = np.sqrt(np.clip(1.-(tilt**2).sum(axis=2, keepdims=True), .05, 1.))
    return colours((np.concatenate((tilt, up), axis=2)+1.)*127.5)


def colours(values):
    """values as whole colour levels. Pure."""
    return np.clip(values+.5, 0., 255.).astype("uint8")


def packed(name, values, calm=songalpine.CALM):
    """An image as BC7 DDS: (name, bytes). calm: see songalpine.mipped. Pure."""
    stream = io.BytesIO()
    Image.fromarray(values).save(stream, "PNG", compress_level=1)
    return name+".dds", songalpine.mipped(stream.getvalue(), bc7=True, calm=calm)


def props(light):
    """KN5 scalar properties from a lighting profile. Pure."""
    return [(key, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for key, value in light.items()]


def concrete(shape, density, finish=CONCRETE):
    """The poured floor's colour over shape. Pure."""
    source, metres, tint = finish
    rows = shape[0]//max(1, round(shape[0]/density[0]/metres))
    tile = songalpine._photo_tile(source, "Color", (rows, int(metres*density[1]))).mean(axis=2)
    tile = tile[np.arange(shape[0]) % rows][:, np.arange(shape[1]) % tile.shape[1]]
    return (1.+1.5*(tile/tile.mean()-1.))[..., None]*np.array(tint, "f")


def turns(across, along, length):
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


def material(name, maps, light):
    """KN5 road material and DDS images from colour and normal maps. Pure."""
    colour, relief = maps
    images = [packed(name, colour), packed(name+"_nm", relief, CALM)]
    return kn5.Material(name, "ksPerPixelNM", 0, 0, 0, props(light),
                        [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])]), images
