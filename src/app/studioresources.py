"""Immutable assets of Studio blueprints. Each name is the SHA-256 of the entire byte stream."""
import hashlib
import os
from pathlib import Path
import re
import stat
import tempfile

from app import objectlibrary, studioinstall

# A project pack may hold many shared pictures. Use the same stream budget as a Studio installation.
MAX_UPLOAD = studioinstall.MAX_UPLOAD
BLOCK = 1024**2
KEY = re.compile(r"[a-f0-9]{64}")


def _folder():
    """Only the fixed library folder of this installation may hold resources."""
    library = Path(objectlibrary.ROOT).resolve() / "library"
    folder = library / "resources"
    if library.is_symlink() or folder.is_symlink() or folder.resolve() != folder:
        raise OSError("Invalid resource folder")
    return folder


def _check(info):
    """Reject links, directories and device files. Pure."""
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise OSError("Invalid resource file")


def opened(key):
    """Open one resource for streaming and report its byte count."""
    if not isinstance(key, str) or not KEY.fullmatch(key):
        raise ValueError
    path = _folder() / key
    _check(path.lstat())
    stream = path.open("rb")
    try:
        info = os.fstat(stream.fileno())
        _check(info)
        return stream, info.st_size
    except Exception:
        stream.close()
        raise


def store(source, length, expected=None):
    """Keep length bytes of source under their digest, checking the blueprint's key before publishing."""
    if not 0 < length <= MAX_UPLOAD or expected is not None and not KEY.fullmatch(expected):
        raise ValueError
    folder = _folder()
    folder.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=folder, suffix=".tmp", delete=False) as out:
            temp = Path(out.name)
            left = length
            while left:
                chunk = source.read(min(left, BLOCK))
                if not chunk:
                    raise ValueError
                digest.update(chunk)
                out.write(chunk)
                left -= len(chunk)
        key = digest.hexdigest()
        if expected is not None and key != expected:
            raise ValueError
        target = folder / key
        try:
            info = target.lstat()
        except FileNotFoundError:
            pass
        else:
            _check(info)
            if info.st_size == length:
                return key
        os.replace(temp, target)
        return key
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
