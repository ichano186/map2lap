"""The pictures of a Track Studio export as DDS for AC.

The page draws them as PNG, which the graphics card holds with four bytes per pixel. BC7 takes one, and keeps four independent channels, so
the masks of the ground can use it as well. Finished ones stay in the cache under the content of their PNG: a design's scans are the same in
every export. The folder belongs to the build cache (mapcache), which limits its size.

A request and its answer are a count, the size of each picture and then the pictures, all numbers as little-endian uint32.
"""
import hashlib
import io
import os
from pathlib import Path
import struct
import tempfile
import threading

from PIL import Image

from app import settings
from app.paths import ROOT
from track import parallel
from track.textures import dds_mipmaps

PREPARATION = 1                 # (raise it when encode writes other bytes for the same picture)
CACHE = Path(ROOT, "cache", "studio-textures", str(PREPARATION))
MAX_BYTES = 1 << 30
MAX_SIDE = 8192
POOL_FROM = 4 << 20             # Pixels. Below them one process is done before others have started.
_making = threading.Lock()


def encode(raw):
    """One PNG as BC7 with every mip level. Each channel is averaged on its own: the alpha of a mask is a fourth weight. Pure."""
    with Image.open(io.BytesIO(raw), formats=("PNG",)) as image:
        return dds_mipmaps(image, alpha=True, smallest=1, independent=True, bc7=True, linear=True)


def _pixels(raw):
    """How many pixels a PNG has. A graphics card takes compressed pictures only in whole blocks of 4 × 4. Pure."""
    try:
        with Image.open(io.BytesIO(raw), formats=("PNG",)) as image:
            width, height = image.size
    except (OSError, Image.DecompressionBombError) as error:
        raise ValueError("Could not read a picture of this track") from error
    if width % 4 or height % 4 or max(width, height) > MAX_SIDE:
        raise ValueError("A picture of this track has a size that cannot be compressed")
    return width * height


def _pictures(body):
    """The pictures of a request. Pure."""
    count = struct.unpack_from("<I", body)[0] if len(body) >= 4 else 0
    at = 4 * (count + 1)
    if not count or at > len(body):
        raise ValueError("The pictures of this track are incomplete")
    sizes = struct.unpack_from(f"<{count}I", body, 4)
    if at + sum(sizes) != len(body):
        raise ValueError("The pictures of this track are incomplete")
    out = []
    for size in sizes:
        out.append(body[at:at + size])
        at += size
    return out


def _store(path, data):
    """Write a whole file or none."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(dir=path.parent)
    with os.fdopen(handle, "wb") as file:
        file.write(data)
    os.replace(temporary, path)


def _encoded(pictures):
    """encode for each picture, in several processes where that is faster (the encoder keeps Python's lock)."""
    pixels = [_pixels(raw) for raw in pictures]
    cores = max(1, round((os.cpu_count() or 2) * settings.load()["cores"] / 100))
    count = 1 if sum(pixels) < POOL_FROM else min(parallel.workers(len(pictures), .5), cores)
    if count == 1:
        return [encode(raw) for raw in pictures]
    # The largest first, so that none is left over at the end.
    order = sorted(range(len(pictures)), key=lambda i: -pixels[i])
    with parallel.pool(count) as pool:
        made = dict(zip(order, pool.map(encode, [pictures[i] for i in order])))
    return [made[i] for i in range(len(pictures))]


def compress(body):
    """The answer to a request of the page. ValueError for one that is broken."""
    pictures = _pictures(body)
    names = [hashlib.sha256(raw).hexdigest() + ".dds" for raw in pictures]
    with _making:
        done = {}
        for name in names:
            try:
                done[name] = (CACHE / name).read_bytes()
                os.utime(CACHE / name)        # (the cache drops the oldest files first)
            except OSError:
                pass
        missing = {name: raw for name, raw in zip(names, pictures) if name not in done}
        for name, data in zip(missing, _encoded(list(missing.values())) if missing else ()):
            done[name] = data
            _store(CACHE / name, data)
    files = [done[name] for name in names]
    return struct.pack(f"<{len(files) + 1}I", len(files), *map(len, files)) + b"".join(files)
