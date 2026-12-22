"""Finished textures and trees of the song designs on disk, so a build paints only what no build painted before.

They depend on our code and the shipped photos alone, never on the song. Without this the first build after every start
of the server spent most of its time on them. A function marked @stored must be pure: apart from its arguments it may
read constants and functions of our own (codedeps finds them) and files of PHOTOS. Results are kept only within
keeping(), as tests replace constants.
"""

from contextlib import contextmanager
import errno
import functools
import hashlib
from importlib.metadata import PackageNotFoundError, version
import os
from pathlib import Path
import pickle
import sys
import threading
import time
import zlib

try:
    import fcntl
except ImportError:             # (Windows)
    fcntl = None
    import msvcrt

from app.paths import ROOT
from track import songbuild
from track.codedeps import Code

FOLDER = Path(ROOT, "cache", "song-textures")
# One design takes 100 to 400 MB with one number of lanes. This holds all of them.
LIMIT = 3e9
FORMAT = 1                      # of the files: another number when _read expects something else
# The folders of assets a marked function reads.
PHOTOS = ("textures", "music", "alpine-trees", "bushes", "deciduous-trees", "fonts")

_folder = None                  # of the running builds; None: nothing is kept
_edited = frozenset()           # modules and photo folders that changed on disk since this process read them
_users, _guard = 0, threading.Lock()
_inside = threading.local()     # depth 1: this thread is inside a marked function


def photos(root):
    """{path below root: (size, time)} of all files in the PHOTOS of the assets folder root. Pure but for reading."""
    result = {}
    for part in PHOTOS:
        for place, _, names in os.walk(Path(root, part), followlinks=True):
            for name in names:
                state = os.stat(os.path.join(place, name))
                result[Path(place, name).relative_to(root).as_posix()] = state.st_size, state.st_mtime_ns
    return result


def _packages():
    """The versions of what paints and compresses. Pure but for reading."""
    result = [sys.version]
    for package in ("numpy", "Pillow", "etcpak"):
        try:
            result.append(f"{package} {version(package)}")
        except PackageNotFoundError:
            result.append(f"no {package}")
    return result


# Taken before any marked function runs: the code and photos this process works with, even when they change on disk.
CODE = Code(Path(ROOT, "src"), ("track", "scenery", "app"))
SEEN = photos(Path(ROOT, "assets"))


def depends(module, name, code=CODE, seen=SEEN):
    """What a marked function depends on besides its arguments: (digest, {modules and photo folders it may read}), or
    None for a function outside our code. Pure."""
    if module not in code.texts:
        return None
    key = hashlib.sha256(repr((FORMAT, _packages())).encode())
    # This module only keeps the results, whatever its own code says.
    reach = sorted(at for at in code.reach(module, name) if at[0] != __name__)
    said = set()
    for place, inner in reach:
        key.update(f"{place}.{inner}\0{code.source(place, inner)}\0".encode())
        said |= code.strings(place, inner)
    parts, files = set(), set()
    for text in said:
        if text.startswith("assets/") and text[7:] in seen:
            files.add(text[7:])         # (one file by its full name, like the catalogue of designs)
        else:
            parts |= set(text.split("/")) & set(PHOTOS)
    if not parts and not files and any("assets" in text.split("/") for text in said):
        parts = set(PHOTOS)             # (the folder's name is put together somewhere)
    files |= {file for file in seen if file.split("/")[0] in parts}
    key.update(repr([(file, seen[file]) for file in sorted(files)]).encode())
    return key.digest(), {place for place, _ in reach} | {file.split("/")[0] for file in files}


def _feed(key, value):
    """Add an argument to key with its type, so that 1, 1.0 and "1" differ. TypeError for one that has no fixed bytes."""
    key.update(type(value).__name__.encode()+b":")
    if isinstance(value, bytes):
        key.update(len(value).to_bytes(8, "little")+value)
    elif isinstance(value, (tuple, list)):
        key.update(len(value).to_bytes(8, "little"))
        for part in value:
            _feed(key, part)
    elif value is None or isinstance(value, (bool, int, float, str)):
        key.update(repr(value).encode()+b"\0")
    else:
        raise TypeError(f"no key for {type(value).__name__}")


def _read(file):
    """The result kept in file, or None when there is none or it is damaged. Reading makes it the newest one."""
    try:
        raw = file.read_bytes()
        if len(raw) < 5 or zlib.crc32(memoryview(raw)[4:]) != int.from_bytes(raw[:4], "little"):
            return None
        result = pickle.loads(memoryview(raw)[4:])
        os.utime(file)
        return result
    except Exception:           # (damaged beyond the checksum, or removed right now: it is made again)
        return None


def _write(file, result):
    """Keep result in file. A full disk or a file in use only costs the saving."""
    raw = pickle.dumps(result, protocol=5)
    part = file.with_name(f"{file.name}.{os.getpid()}.{threading.get_ident()}")
    try:
        file.parent.mkdir(parents=True, exist_ok=True)
        part.write_bytes(zlib.crc32(raw).to_bytes(4, "little")+raw)
        part.replace(file)
    except OSError:
        try:
            part.unlink(missing_ok=True)
        except OSError:
            pass


def _held(handle):
    """Take the lock on an open file if it is free: whether it is ours now. It ends with the file or the process."""
    try:
        if fcntl:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        else:
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        return True
    except OSError as error:
        # A disk without locks lets two processes paint the same picture, which is only slower.
        return error.errno not in (errno.EACCES, errno.EAGAIN, errno.EDEADLK)


@contextmanager
def _turn(folder, file):
    """Wait until no other process or thread makes file. Files share 4096 locks, so a thread may hold only one."""
    try:
        Path(folder, "locks").mkdir(parents=True, exist_ok=True)
        handle = open(Path(folder, "locks", file.name[:3]), "ab")
    except OSError:
        yield
        return
    with handle:
        while not _held(handle):
            songbuild.checkpoint()
            time.sleep(.02)
        yield


def stored(make):
    """Mark a pure function whose results a build keeps on disk. An lru_cache goes outside of it."""
    return _marked(make, False)


def prepared(make):
    """Mark a function that only calls stored ones: they are kept each for itself, and here just that it has run."""
    return _marked(make, True)


def _marked(make, parts):
    """See stored and prepared (parts)."""
    name = f"{make.__module__}.{make.__qualname__}"

    @functools.lru_cache(maxsize=1)
    def basis():
        return depends(make.__module__, make.__qualname__)

    def place(args, options):
        """The file for these arguments, or None when nothing is kept."""
        if _folder is None or (needs := basis()) is None or needs[1] & _edited:
            return None
        key = hashlib.sha256(needs[0]+name.encode()+b"\0")
        try:
            _feed(key, args)
            _feed(key, sorted(options.items()))
        except TypeError:
            return None
        return _folder/key.hexdigest()[:2]/key.hexdigest()

    @functools.wraps(make)
    def kept(*args, **options):
        file = place(args, options)
        if file is None:
            return make(*args, **options)
        result = _read(file)
        if result is not None:
            return result
        if parts:
            make(*args, **options)
            _write(file, True)
            return True
        # Inside another marked function only the outer result is read again.
        if getattr(_inside, "depth", 0):
            return make(*args, **options)
        with _turn(file.parent.parent, file):
            result = _read(file)        # (made while this one waited)
            if result is None:
                _inside.depth = 1
                try:
                    result = make(*args, **options)
                finally:
                    _inside.depth = 0
                _write(file, result)
        return result

    def missing(*args, **options):
        """Whether a build keeps this result and does not have it yet."""
        file = place(args, options)
        return file is not None and not file.is_file()
    kept.kept, kept.missing = True, missing
    return kept


def folder():
    """Where the running build keeps its results, or None."""
    return _folder


def join(place):
    """In a helper process: read and keep under place for as long as it lives."""
    global _folder, _edited
    _folder, _edited = Path(place), frozenset(edited())


def edited():
    """Modules and photo folders that are different on disk by now. A server from before the edit still runs the old
    ones, so what it paints with them must not pass for the new."""
    now = photos(Path(ROOT, "assets"))
    return CODE.changed() | {file.split("/")[0] for file, _ in set(now.items()) ^ set(SEEN.items())}


@contextmanager
def keeping(root=FOLDER, limit=LIMIT):
    """Read and keep the results of marked functions under root during a build, then trim root to limit bytes."""
    global _folder, _edited, _users
    now = frozenset(edited())
    with _guard:
        _users += 1
        _folder, _edited = Path(root), _edited | now
    try:
        yield
    finally:
        with _guard:
            _users -= 1
            if not _users:
                _folder = None
        _trim(Path(root), limit)


def _trim(root, limit):
    """Remove the longest unused results under root above limit bytes. Those of older code are never read again, so they
    go first."""
    files = []
    for file in root.glob("??/*"):
        try:
            state = file.stat()
            files.append((state.st_mtime_ns, state.st_size, file))
        except OSError:         # (removed right now)
            continue
    size = sum(bytes_ for _, bytes_, _ in files)
    for _, bytes_, file in sorted(files):
        if size <= limit:
            break
        try:
            file.unlink()
            size -= bytes_
        except OSError:         # (open right now)
            continue
