"""Retaining wall finishes for the daylight designs. U runs along the wall, V down its face."""

import io
from functools import lru_cache

import numpy as np
from PIL import Image

from track import songalpine, songcache

# A square six metres across fits the large blocks of an Alpine retaining wall
# and four 1.5 m lifts of concrete without cutting a joint at the repeat.
REPEAT = 6.0
SIZE = 1024
# Existing pit-village ashlar, rough rubble masonry and cast concrete. The last two scans are twice as wide as high.
SCANS = {"alpine": ("Bricks113A", 1), "morocco": ("Bricks096", 2), "favelas": ("Concrete034", 2),
         "halong": ("Bricks113A", 1), "amalfi": ("Bricks096", 2), "norway": ("Bricks113A", 1), "redwood": ("Bricks096", 2),
         "touge": ("Concrete034", 2), "grandprix": ("Concrete034", 2)}


def _concrete(photo, normal, rng):
    """Add formwork seams, tie holes and runoff to the Rio scan. Adjust its DirectX normals in place."""
    metres = (np.arange(SIZE, dtype="f") + 0.5) * REPEAT / SIZE
    # Panels are two metres wide. The paired tie cones stay 25 cm inside each corner.
    u = (metres + 0.48) % 2.0
    v = (metres[:, None] + 0.37) % 1.5
    x, y = np.minimum(u, 2.0 - u), np.minimum(v, 1.5 - v)
    edge = np.exp(-((np.minimum(x, y) / 0.01) ** 2))
    tie = np.clip((0.036 - np.hypot(x - 0.25, y - 0.25)) / 0.014, 0.0, 1.0)
    # Periodic noise avoids a clean stripe where adjacent spans meet.
    drip = songalpine._field((SIZE, SIZE), (142.0, 5.0), rng)
    damp = songalpine._field((SIZE, SIZE), (90.0, 39.0), rng)
    grain = photo.mean(axis=2) - photo.mean()
    seep = np.exp(-v / 0.43) * np.clip(0.6 + 0.25 * damp + 0.25 * drip, 0.0, 1.0)
    moss = np.clip(0.4 * damp + 0.18 * drip + 0.7 * seep - 0.38 - 0.018 * grain, 0.0, 1.0)
    grey = 1.0 + 0.013 * grain - 0.26 * edge - 0.53 * tie - 0.23 * seep - 0.05 * drip
    colour = grey[..., None] * np.array([142.0, 138.0, 127.0], "f")
    colour += moss[..., None] * (np.array([67.0, 76.0, 43.0], "f") - colour)
    height = -0.004 * edge - 0.013 * tie
    for channel, axis in enumerate((1, 0)):
        normal[..., channel] -= (np.roll(height, -1, axis) - np.roll(height, 1, axis)) * SIZE / (2 * REPEAT)
    return colour


def _stone(photo, occlusion, world):
    """Cool dressed stone, warm limestone or sun-baked ochre rubble, keeping the scan's colour variation at the joints. Pure."""
    grey = photo.mean(axis=2)
    relief = grey - grey.mean()
    # Broad patches repeat conspicuously across a whole hairpin. Keep contrast primarily on individual stones.
    relief -= 0.68 * songalpine._wrapped_blur(relief, 64.0)
    shade = 0.8 * (occlusion - occlusion.mean())
    if world == "alpine":
        base, hue = (132.0, 134.0, 135.0), 0.37
    elif world == "amalfi":
        base, hue = (164.0, 150.0, 126.0), 0.40
    elif world == "norway":
        # Split gabbro blocks, dark and wet from the spray.
        base, hue = (84.0, 88.0, 94.0), 0.25
    else:
        base, hue = (178.0, 111.0, 76.0), 0.58
    chroma = photo - grey[..., None]
    return np.array(base, "f") + (relief + shade)[..., None] + hue * (chroma - chroma.mean(axis=(0, 1)))


def _dds(pixels, calm):
    """BC7 DDS with the same contrast falloff as the Alpine maps. Pure."""
    image = Image.fromarray(pixels.clip(0, 255).astype("uint8"))
    stream = io.BytesIO()
    image.save(stream, "PNG", compress_level=0)
    return songalpine.mipped(stream.getvalue(), bc7=True, calm=calm)


@lru_cache(maxsize=len(SCANS))
def _maps(world):
    """Build the selected pair of maps only for a world with visible retaining walls."""
    source, rows = SCANS[world]

    def scan(suffix):
        tile = songalpine._photo_tile(source, suffix, (SIZE // rows, SIZE))
        return np.tile(tile, (rows, 1, 1)) if rows > 1 else tile

    photo, normal = scan("Color"), scan("NormalDX") / 127.5 - 1.0
    if world in ("favelas", "touge", "grandprix"):
        colour = _concrete(photo, normal, np.random.default_rng(413))
    else:
        colour = _stone(photo, scan("AmbientOcclusion")[..., 0], world)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return _dds(colour, songalpine.CALM), _dds((normal + 1.0) * 127.5, 0.75)


@songcache.stored
def finish(world):
    """Return one daylight masonry material and its two named DDS maps for world."""
    name = world + "_masonry"
    colour, normal = _maps(world)
    paint = songalpine._material(name, name + ".dds")
    paint.shader = "ksPerPixelNM"
    paint.maps.append(("txNormal", 1, name + "_nm.dds"))
    return paint, [(name + ".dds", colour), (name + "_nm.dds", normal)]
