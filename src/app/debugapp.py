"""The CSP app "Track Debug" (src/acapp/TrackDebug): in AC's apps/lua while Settings → "Track Debug app" is on, the default.

It shows the metre along the route (data/map2lap_route.txt, written by every route build) and the build's versions
(data/map2lap.json), marks a spot (with the drive around it and a screenshot) and records a drive, into a folder
per session in Documents/Assetto Corsa/map2lap_debug. It also has the controls of the script that puts the car back on
the road (backtoroad). Switched on: copied into AC (at the start and on every build, so it stays the release's version);
switched off: our copy removed again. An app of the same name by someone else is left as it is.
"""
import os
import shutil

from app import settings
from app.paths import SRC

APP = os.path.join(SRC, "acapp", "TrackDebug")


def folder(ac):
    return os.path.join(ac, "apps", "lua", "TrackDebug")


def ours(path):
    """Our app: its manifest says AUTHOR = Map2Lap."""
    try:
        with open(os.path.join(path, "manifest.ini"), encoding="utf-8") as f:
            return any(line.replace(" ", "").strip() == "AUTHOR=Map2Lap" for line in f)
    except (OSError, UnicodeError):
        return False


def _half_copied(path):
    """A copy of ours that broke off: only files of the app in it, each cut short at most; or an empty folder."""
    try:
        for entry in os.scandir(path):
            with open(entry.path, "rb") as left, open(os.path.join(APP, entry.name), "rb") as whole:
                if not whole.read().startswith(left.read()):
                    return False
        return True
    except OSError:                     # (a folder, or a file the app doesn't have)
        return False


def sync(ac, on):
    """Install (on) or remove (off) the app in the AC folder ac; OSError if AC's folder can't be written.

    Without an AC installation, ac is Steam's default path (settings.ac_path): nothing is made there."""
    dst = folder(ac)
    # An existing folder without a readable manifest might hold someone else's app, unless all in it is ours.
    if not settings.is_ac(ac) or (os.path.lexists(dst) and not ours(dst) and not _half_copied(dst)):
        return
    if on:
        shutil.copytree(APP, dst, dirs_exist_ok=True)
    elif os.path.isdir(dst):
        shutil.rmtree(dst)
