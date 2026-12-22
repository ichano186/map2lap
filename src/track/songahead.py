"""The textures and trees of a design, painted into songcache by processes of their own while the build shapes the land.

Only one thread of a process runs Python at a time, so painting beside the terrain in threads held both back. The
helpers hand nothing over: they fill the cache, and the build reads from there or waits for the one it needs. A build
that finds everything in the cache starts no helper. What is missing from the lists below only comes out later.
"""

from contextlib import contextmanager
from contextvars import ContextVar
import importlib

from track import parallel, songbuild, songcache

_pools = ContextVar("song_build_helpers", default=None)

# The kits whose photos and rocks take seconds, and each forest's trees with a mesh of their own to pack.
KITS = {"halong": "songhalongkit", "amalfi": "songamalfi"}
TREES = {"alpine": ("alpine_ash", "alpine_maple", "alpenrose_shrub", "alpine_fir", "alpine_firb"), "favelas": ("alpine_ash", "alpine_maple"),
         "halong": ("alpine_ash", "alpine_maple"), "morocco": ("acacia", "alpine_ash", "alpine_maple"),
         "redwood": ("alpine_firb", "alpine_maple", "alpine_spruce"), "touge": ("alpine_ash", "alpine_maple", "alpine_fir", "alpine_firb")}


@contextmanager
def helpers():
    """Let begin start processes for the build inside. An error or Stop ends them at once."""
    pools = []
    token = _pools.set(pools)
    try:
        yield
    except BaseException:
        for pool in pools:
            pool.terminate_workers()
        raise
    finally:
        _pools.reset(token)
        for pool in pools:      # (what still runs is kept for the next build)
            pool.shutdown(wait=False, cancel_futures=True)


def begin(scene, painted):
    """Start helpers for the marked functions painted, [(function, arguments)], and the rest of the design scene. Returns
    whether they paint, so that the build only asks for each result when it needs it."""
    pools, folder = _pools.get(), songcache.folder()
    if pools is None or folder is None:
        return False
    # The longest first, then in the order in which the build asks for them.
    jobs = [(make, args) for make, args in (*painted, *jobs_of(scene)) if make.missing(*args)]
    count = min(len(jobs), songbuild.limit()-1)
    if count < 2:
        return False
    pool = parallel.pool(count, songcache.join, (folder,))
    pools.append(pool)
    for make, args in jobs:
        pool.submit(_run, make.__module__, make.__name__, args)
    return True


def _run(module, name, args):
    """In a helper: call the marked function, whose result stays in the cache."""
    getattr(importlib.import_module(module), name)(*args)


def jobs_of(scene):
    """[(marked function, arguments)] for what the design scene wears whatever the song. Pure."""
    from track import songalpine, songmars
    if scene not in songmars.MOUNTAINS:
        return []
    sources = list(dict.fromkeys(songalpine.STYLES.values()))
    jobs = [(songalpine._relief, (source,)) for source in dict.fromkeys(("Ground112", *sources))]
    jobs += [(cliff, (scene, source)) for source in sources]
    jobs += [(ground, (scene, channel)) for channel in songmars.MOUNTAINS[scene].LAYERS]
    jobs += [(tree, (scene, name)) for name in TREES.get(scene, ())]
    if scene in KITS:
        from track import songhalongkit
        kit = _kit(scene)
        jobs += [(rock, (scene, role)) for role in songhalongkit.ROCK]
        keys = sorted(kit.surfaces)
        jobs += [(paints, (scene, tuple(keys[k:k+5]))) for k in range(0, len(keys), 5)]
    return jobs


def _kit(scene):
    return importlib.import_module("track."+KITS[scene]).KIT


@songcache.prepared
def cliff(scene, source):
    """The colour and relief of a cliff scan in the design's rock colour."""
    from track import songalpine, songmars
    land = songmars.MOUNTAINS[scene]
    songalpine.cliff_material(source, 1., world=scene, layers=land.LAYERS, cliffs=land.CLIFFS)


@songcache.prepared
def ground(scene, channel):
    """One layer of the ground as songalpine.finish paints it."""
    from track import songalpine, songmars
    land = songmars.MOUNTAINS[scene]
    source, name, _ = land.LAYERS[channel]
    (_, colour), (_, normal) = songalpine.photo(source, name)
    songalpine.mipped(songalpine._graded(colour, *land.GRADE[channel]) if channel in land.GRADE else colour)
    songalpine.mipped(normal)


@songcache.prepared
def tree(scene, name):
    """A tree and its tints as songalpine.write_trees asks for them."""
    from scenery import treefx
    from track import songalpine, songmars
    model = getattr(songmars.MOUNTAINS[scene], "_model", treefx.bin_bytes)
    raw = treefx.without_spots(model(name))
    for k in range(1, len(songalpine.TINTS)) if name in treefx.ALPINE_TREES else ():
        songalpine._tinted(raw, name, k)


@songcache.prepared
def rock(scene, role):
    """A limestone model's maps at its three levels of detail."""
    from track import songhalongkit
    for level in ("", "lod", "far"):
        songhalongkit.rock_material(scene, role, _kit(scene).tint, level)


@songcache.prepared
def paints(scene, keys):
    """The photos of some of the kit's paints."""
    from track import songkit
    kit = _kit(scene)
    for key in keys:
        kit.colour(key)
        songkit.normal(kit.surfaces[key][0])
