"""Install a newer release from GitHub (Settings → Version, "Install update").

Map2Lap can't replace its own files while it runs (Windows locks python.exe, python3x.dll and the .pyd modules), so
the work is split: download() fetches the assets that the new version adds or changes (assetsync: into assets-new/) and
this system's release archive (Windows' zip, Linux' tar.gz: code and Python), checks it against the size and SHA-256
GitHub states for it and unpacks it into update/Map2Lap; the server then ends with RESTART, and "Start Map2Lap.bat"
(start.sh) moves the new files in before it starts Python again, which puts the assets into place (startpage). Linux
would allow replacing them in place, but the same steps on both systems keep one way to test. settings.json, cache/ and
out/ aren't in the archive and stay. User-imported library/ is never part of a release, and assets/ isn't either: the
start scripts would replace those folders. An archive containing one of them is refused.
"""
import hashlib
import os
from pathlib import PurePosixPath
import shutil
import tarfile
import urllib.request
import zipfile

from app import assetsync, version
from app.paths import ROOT

DIR = os.path.join(ROOT, "update")
NEW = os.path.join(DIR, "Map2Lap")     # (unpacked where it is, not via a folder of its own: paths stay short of 260)
READY = os.path.join(DIR, "ready")     # (written last: the start script installs NEW only when it's there)
RESTART = 75                           # (exit code: the start script installs NEW and starts the server again)
# the bundled Python of a release (tools/make_release.py): python.org's embeddable package, python-build-standalone
PYTHON = "python/python.exe" if os.name == "nt" else "python/bin/python3"
LIST = "Map2Lap/" + assetsync.LIST     # (the list of assets in an archive)
OLD_FOLDERS = (("vendor", "engine"),)     # (an older release's folder, the one that replaced it: drop_old)
# idle downloading restarting error; done/total: bytes of the assets and the archive together
state = {"state": "idle", "done": 0, "total": 0, "error": None}


def _check_folders(names):
    """Refuse an update that would make either start script mirror over the user's own library or the assets. Pure."""
    for name in names:
        parts = PurePosixPath(name.replace("\\", "/").strip("/")).parts
        if len(parts) >= 2 and parts[0].casefold() == "map2lap" and parts[1].casefold() in ("library", "assets"):
            raise ValueError(f"The update contains a folder that it must not replace ({parts[1].casefold()}); it cannot be installed")


def possible(root=ROOT):
    """Whether this folder updates itself: a release, with its bundled Python and no git checkout (a developer's
    folder gets new code through git)."""
    return os.path.isfile(os.path.join(root, PYTHON)) and not os.path.isdir(os.path.join(root, ".git"))


def drop_old(root=ROOT):
    """On server start, in a release folder: remove the folders an older release had that this one replaced (the
    install step replaces only the folders the new release has, so they stayed). Each goes only when its successor is
    there: vendor/ (0.5.5 and before) is engine/ now. The names of the folders removed."""
    if not possible(root):
        return []
    gone = []
    for old, new in OLD_FOLDERS:
        if os.path.isdir(os.path.join(root, old)) and os.path.isdir(os.path.join(root, new)):
            shutil.rmtree(os.path.join(root, old), ignore_errors=True)
            gone.append(old)
    return gone


def _list(rel):
    """The bytes of the list of assets that belongs to rel (version.latest()), checked; None when the release has none."""
    if not (a := rel.get("assets")):
        return None
    req = urllib.request.Request(a["url"], headers={"User-Agent": version.USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read()
    if len(raw) != a["size"] or a.get("digest") not in (None, "sha256:" + hashlib.sha256(raw).hexdigest()):
        raise ValueError("The download is damaged (try again)")
    return raw


def size(rel):
    """{"program", "assets"}: the bytes that installing rel loads, None for what is not known (no release, no connection). It
    compares the two lists, not the files: the page asks before the user decides."""
    out = {"program": rel["archive"]["size"] if rel and rel.get("archive") else None, "assets": None}
    try:
        wanted = rel and _list(rel)
        if wanted:
            wanted = assetsync.read_list(wanted)
            out["assets"] = sum(e["bytes"] for _, e in assetsync.pieces(wanted, assetsync.changed(wanted, ROOT), ROOT).values())
    except (OSError, ValueError):
        pass
    return out


def download(rel):
    """Fetch the assets that rel (version.latest()) adds, then rel["archive"] (name, url, size, digest "sha256:..."), check it
    and unpack it into NEW. Raises with a message for the page when the download or the check fails; the finished assets
    stay in assets-new/ then, and the next try loads the rest."""
    try:
        _download(rel)
    except BaseException:
        # No partial archive or extracted files should survive a failed download/check.
        shutil.rmtree(DIR, ignore_errors=True)
        raise


def _fetch_assets(rel, archive_size):
    """The assets of rel into assets-new/: (its list's bytes or None, the bytes loaded)."""
    raw = _list(rel)
    if raw is None:
        return None, 0
    wanted, loaded = assetsync.read_list(raw), [0]
    names = assetsync.missing(wanted, ROOT)

    def progress(done, total):
        loaded[0] = total
        state.update(done=done, total=total+archive_size)
    assetsync.fetch(wanted, names, ROOT, progress)
    return raw, loaded[0]


def _check_list(inside, listed):
    """The archive's list has to be the one whose assets were loaded. A release published without assets.json still installs: the new
    version loads its assets itself as it starts (startpage), as after the update from 0.8.2."""
    if inside is None and os.path.isfile(os.path.join(ROOT, assetsync.LIST)) or listed is not None and inside != listed:
        raise ValueError("The update and its list of assets don't belong together; it cannot be installed")
    if inside is not None:
        assetsync.read_list(inside)


def _download(rel):
    """Download and stage rel's assets and archive, writing READY only after all checks and extraction succeed."""
    a = rel["archive"]
    shutil.rmtree(DIR, ignore_errors=True)
    state.update(done=0, total=a["size"])
    listed, loaded = _fetch_assets(rel, a["size"])      # (first: a lost connection then costs at most the archive)
    os.makedirs(DIR)
    path, sha, got = os.path.join(DIR, a["name"]), hashlib.sha256(), 0
    state.update(done=loaded, total=loaded+a["size"])
    req = urllib.request.Request(a["url"], headers={"User-Agent": version.USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r, open(path, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
            sha.update(chunk)
            got += len(chunk)
            state["done"] = loaded+got
    if got != a["size"] or a.get("digest") not in (None, "sha256:" + sha.hexdigest()):
        raise ValueError("The download is damaged (try again)")
    # server.py imports these handlers at startup; an incomplete archive must not replace a working installation.
    need = {"Map2Lap/src/" + name for name in
            ("server.py", "server_editor.py", "server_library.py", "server_roadtools.py")}
    need.add("Map2Lap/" + PYTHON)
    if path.endswith(".zip"):
        with zipfile.ZipFile(path) as zf:
            names = set(zf.namelist())
            _check_folders(names)
            if not need <= names:
                raise ValueError("The release archive has no Map2Lap folder")
            _check_list(zf.read(LIST) if LIST in names else None, listed)
            zf.extractall(DIR)
    else:
        with tarfile.open(path) as tf:
            names = set(tf.getnames())
            _check_folders(names)
            if not need <= names:
                raise ValueError("The release archive has no Map2Lap folder")
            _check_list(tf.extractfile(LIST).read() if LIST in names else None, listed)
            tf.extractall(DIR, filter="data")       # (keeps the execute bits; nothing outside DIR)
    os.remove(path)
    open(READY, "w").close()
