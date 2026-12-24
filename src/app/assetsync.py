"""The assets apart from the code. A release's archive holds the code and a list of every asset (src/assets.json: hash, size and
place in a pack); the packs hang on GitHub releases and are never changed. This compares the folder with the list, fetches what is
missing into assets-new/ and moves it into assets/ (tools/make_assets.py writes packs and list; docs/release.md).

It runs before NumPy and the engine are loaded (startpage) and in the running server (assetloader, updater), so it uses the standard
library only. Files that no list names, library/ and everything outside assets/ are never touched.

Map2Lap starts as soon as the files for tracks from the map are there. The others belong to a group, which follows while it is in
use: songs, library, studio. Until a group is complete, whatever needs it says so (need).
"""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import threading
import time
import urllib.error
import urllib.request
import zlib

from app.paths import ROOT
from app.version import USER_AGENT

LIST = "src/assets.json"
DONE = "src/assets.installed"       # (in src/: an update replaces that folder, so each update compares everything again)
STAGED = "assets-new"               # (outside update/, which the start scripts delete)
GROUPS = {"songs": "Song designs", "library": "The object library", "studio": "Track Studio"}
GAP = 256*1024                      # bytes between two pieces that cost less than another request
SPARE = 64 << 20                    # bytes of free space that a download leaves
TRIES = 4                           # connections in a row that bring no new piece before a download gives up
LOCKED_S = 10.                      # s a file may be held by another program (a virus scanner) while it is replaced
NETWORK = (urllib.error.URLError, http.client.HTTPException, ConnectionError, TimeoutError)
SHA = re.compile(r"[0-9a-f]{64}")


class Damaged(ValueError):
    """A piece that arrived with other bytes than the list says."""


class NotReady(ValueError):
    """What the user asked for needs a group of assets that is still loading. A ValueError: the routes show its message."""


# ---- the list

def _path_ok(path):
    """Whether path is a plain file path below assets/. Pure."""
    parts = path.split("/")
    return (len(parts) > 1 and parts[0] == "assets" and all(p and p not in (".", "..") and not p.endswith((".", " ")) for p in parts)
            and not any(c in path for c in '\\:*?"<>|') and path.isprintable())


def read_list(raw):
    """The list from its bytes; ValueError when its format is unknown, or a path or a place in a pack does not fit. Pure."""
    wanted = json.loads(raw)
    try:
        if wanted["format"] != 1:
            raise ValueError("This Map2Lap can't read the list of its assets: unknown format")
        sizes = {int(number): pack["size"] for number, pack in wanted["packs"].items() if isinstance(pack["url"], str)}
        for path, e in wanted["files"].items():
            if not _path_ok(path):
                raise ValueError(f"The list of assets names a path outside assets: {path!r}")
            if not (SHA.fullmatch(e["sha256"]) and e["size"] >= 0 and 0 <= e["at"] <= e["at"]+e["bytes"] <= sizes[e["pack"]]):
                raise ValueError(f"The list of assets has a wrong place for {path}")
            if "later" in e and (e["later"] not in GROUPS or e["later"] not in wanted["later"]):
                raise ValueError(f"The list of assets has an unknown group for {path}")
        for path in wanted["removed"]:
            if not _path_ok(path) or path in wanted["files"]:
                raise ValueError(f"The list of assets removes a wrong path: {path!r}")
    except (KeyError, TypeError, AttributeError) as error:
        raise ValueError(f"The list of assets is damaged ({error})") from error
    return wanted


def load(root=ROOT):
    """The list of this Map2Lap."""
    return read_list(Path(root, LIST).read_bytes())


def paths(wanted, group=None):
    """The paths of a group; without one those that Map2Lap needs to start. Pure."""
    return [p for p, e in wanted["files"].items() if e.get("later") == group]


# ---- what is there

def _hash(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def missing(wanted, root, only=None, quick=False):
    """The paths (of only, else of the whole list) whose file is not there or has other content; quick: only not there."""
    root = Path(root)

    def differs(path):
        entry, file = wanted["files"][path], root / path
        try:
            return not (file.is_file() and (quick or file.stat().st_size == entry["size"] and _hash(file) == entry["sha256"]))
        except OSError:                 # (gone or locked meanwhile: fetched like a missing one)
            return True
    names = sorted(wanted["files"] if only is None else only)
    if quick:
        return [p for p in names if differs(p)]
    with ThreadPoolExecutor(4) as pool:         # (hashlib lets the other threads run)
        return [p for p, bad in zip(names, pool.map(differs, names)) if bad]


def changed(wanted, root=ROOT):
    """The paths of another version's list that this folder does not have, told by the installed list and its mark, not by the files."""
    done = installed(root)
    try:
        here = load(root)["files"] if done is not None else {}
    except (OSError, ValueError):
        here = {}
    return [p for p, e in wanted["files"].items() if p not in here or here[p]["sha256"] != e["sha256"]
            or here[p].get("later") not in (None, *done)]


def installed(root=ROOT):
    """The groups that are complete, or None when the files for the start are not known to be there for this list."""
    try:
        done = json.loads(Path(root, DONE).read_bytes())
        return set(done["groups"]) if done["list"] == _hash(Path(root, LIST)) else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def mark(root, groups):
    """Note that the files for the start and those of groups are there; written whole, never half."""
    target = Path(root, DONE)
    part = target.with_name(target.name+".part")
    part.write_text(json.dumps({"list": _hash(Path(root, LIST)), "groups": sorted(groups)}), encoding="utf-8")
    _replace(part, target)


_ready = set()      # (root, group) once complete: a group never becomes incomplete while the program runs


def ready(group, root=ROOT):
    """Whether the assets of a group are complete. A Git checkout has no packs and is always ready."""
    from app import updater
    if (str(root), group) in _ready:
        return True
    if not updater.possible(root) or not Path(root, LIST).is_file() or group in (installed(root) or ()):
        _ready.add((str(root), group))
        return True
    return False


state = {"group": None, "done": 0, "total": 0, "error": None}      # the download beside the running Map2Lap (assetloader)
hurry = []                                                         # the group that somebody waits for: loaded next


def percent():
    """How much of the group in work is there, 0 to 100. Pure but for reading state."""
    return min(99, 100*state["done"]//state["total"]) if state["total"] else 0


def need(group, root=ROOT):
    """Return when the group is complete, else raise NotReady with a message for the page, and load that group next."""
    if ready(group, root):
        return
    hurry[:] = [group]
    how = f" ({percent()} %)" if state["group"] == group and state["total"] else ""
    raise NotReady(f"{GROUPS[group]} {'are' if group == 'songs' else 'is'} still loading{how}. Try again in a moment.")


# ---- fetching

@dataclass
class Range:
    """Neighbouring pieces of one pack, sorted by their place."""
    pack: int
    pieces: list = field(default_factory=list)      # (path of one file with this content, its entry)

    @property
    def start(self):
        return self.pieces[0][1]["at"]

    @property
    def end(self):
        return self.pieces[-1][1]["at"]+self.pieces[-1][1]["bytes"]


def pieces(wanted, names, root):
    """{sha256: (path, entry)} of the content of names that is not in assets-new/ yet, each once."""
    staged = Path(root, STAGED)
    out = {}
    for path in names:
        entry = wanted["files"][path]
        if entry["sha256"] not in out and not (staged / entry["sha256"]).is_file():
            out[entry["sha256"]] = path, entry
    return out


def ranges(found):
    """One range per run of neighbours among found (pieces), across gaps of up to GAP: GitHub answers one range per request. Pure."""
    out = []
    for path, entry in sorted(found.values(), key=lambda f: (f[1]["pack"], f[1]["at"])):
        if not out or out[-1].pack != entry["pack"] or entry["at"]-out[-1].end > GAP:
            out.append(Range(entry["pack"]))
        out[-1].pieces.append((path, entry))
    return out


def space(wanted, names, root):
    """(bytes that fetching and placing names needs, bytes that are free)."""
    fresh = sum(entry["size"] for _, entry in pieces(wanted, names, root).values())
    seen, copies = set(), 0
    for path in names:
        entry = wanted["files"][path]
        copies += entry["size"] if entry["sha256"] in seen else 0
        seen.add(entry["sha256"])
    return fresh+copies, shutil.disk_usage(root).free


def _keep(stream, path, entry, staged, tell):
    """Read one piece from stream, unpack it, check it and give it its final name in staged. tell(n): n more bytes arrived."""
    digest, size, left = hashlib.sha256(), 0, entry["bytes"]
    unpack = zlib.decompressobj() if entry.get("zip") else None
    # (a name per process and thread: the parts of a download that ended are never taken for this one's)
    part = staged / f"{entry['sha256']}.{os.getpid()}.{threading.get_ident()}.part"
    bad = False
    try:
        with open(part, "wb") as f:
            while left:
                chunk = stream.read(min(left, 1 << 18))
                if not chunk:
                    raise ConnectionError("The connection ended early")
                left -= len(chunk)
                tell(len(chunk))
                if bad:
                    continue            # (read to its end: the next piece follows in the same stream)
                try:
                    data = unpack.decompress(chunk) if unpack else chunk
                except zlib.error:
                    bad = True
                    continue
                f.write(data)
                digest.update(data)
                size += len(data)
                bad = size > entry["size"]
        if bad or size != entry["size"] or digest.hexdigest() != entry["sha256"]:
            raise Damaged(f"The download of {path} is damaged (try again)")
        _replace(part, staged / entry["sha256"])
    finally:
        part.unlink(missing_ok=True)


def _skip(stream, count):
    while count > 0:
        chunk = stream.read(min(count, 1 << 18))
        if not chunk:
            raise ConnectionError("The connection ended early")
        count -= len(chunk)


def _open(url, start, end):
    """The bytes from start of url as a stream; a server that answers without the range sends all, which is skipped up to start."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Range": f"bytes={start}-{end-1}"})
    stream = urllib.request.urlopen(request, timeout=60)
    try:
        if stream.status != 206:
            _skip(stream, start)
        elif not (stream.headers.get("Content-Range") or "").startswith(f"bytes {start}-"):
            raise ConnectionError("The server sent another part of the file than the one asked for")
    except BaseException:
        stream.close()
        raise
    return stream


def _read(stream, part, staged, tell, stop):
    """Keep the pieces of a range from its stream; the damaged ones, and whether stop ended it."""
    damaged, at = [], part.start
    for path, entry in part.pieces:
        if stop is not None and stop.is_set():
            return damaged, True
        _skip(stream, entry["at"]-at)
        try:
            _keep(stream, path, entry, staged, tell)
        except Damaged:
            damaged.append(path)
        at = entry["at"]+entry["bytes"]
    return damaged, False


def _from_folder(wanted, names, root, staged, tell, stop):
    """Take what a pack beside Map2Lap holds (for users without a steady connection). A piece that is damaged there stays missing."""
    for part in ranges(pieces(wanted, names, root)):
        local = Path(root, f"assets-{part.pack}.pack")
        if not local.is_file():
            continue
        with open(local, "rb") as stream:
            for path, entry in part.pieces:
                if stop is not None and stop.is_set():
                    return
                stream.seek(entry["at"])
                told = []
                try:
                    _keep(stream, path, entry, staged, lambda n: (told.append(n), tell(n)))      # noqa: B023
                except (Damaged, ConnectionError):
                    tell(-sum(told))


def fetch(wanted, names, root, progress=None, stop=None):
    """Fetch the content of names into assets-new/<sha256>. Complete pieces stay there and are not fetched again, so an interrupted
    download goes on. progress(done, total): bytes of the packs. stop: an Event that ends it after the current piece.
    Raises OSError without a connection or space, Damaged when a piece is wrong twice."""
    staged = Path(root, STAGED)
    todo = pieces(wanted, names, root)
    if not todo:
        return
    needed, free = space(wanted, names, root)
    if needed+SPARE > free:
        raise OSError(f"Not enough space on the disk: {(needed+SPARE)/1e6:,.0f} MB needed, {free/1e6:,.0f} MB free")
    staged.mkdir(exist_ok=True)
    total, count = sum(e["bytes"] for _, e in todo.values()), [0]

    def tell(n):
        count[0] += n
        if progress:
            progress(max(0, min(count[0], total)), total)
    tell(0)
    _from_folder(wanted, names, root, staged, tell, stop)
    again, tries = set(), 0
    while (left := pieces(wanted, names, root)) and not (stop is not None and stop.is_set()):
        try:
            for part in ranges(left):
                with _open(wanted["packs"][str(part.pack)]["url"], part.start, part.end) as stream:
                    damaged, stopped = _read(stream, part, staged, tell, stop)
                if twice := next((p for p in damaged if p in again), None):
                    raise Damaged(f"The download of {twice} is damaged (try again)")
                again.update(damaged)
                if stopped:
                    return
        except NETWORK as error:        # (a full disk or a locked file is not among them)
            if isinstance(error, urllib.error.HTTPError):
                error.close()
            tries = 1 if len(pieces(wanted, names, root)) < len(left) else tries+1
            if tries >= TRIES:
                raise ConnectionError(f"The files could not be loaded from GitHub. Check the internet connection. ({error})") from error
            time.sleep(tries)
        count[0] = total-sum(e["bytes"] for _, e in pieces(wanted, names, root).values())


# ---- into place

def _patiently(action, what):
    """action(), tried again while another program holds the file; then an error that names it."""
    end = time.monotonic()+LOCKED_S
    while True:
        try:
            return action()
        except PermissionError as error:
            if time.monotonic() > end:
                raise OSError(f"{what} is held by another program or can't be written. Close it, then start Map2Lap again.") from error
            time.sleep(.2)


def _replace(src, dst):
    _patiently(lambda: os.replace(src, dst), dst)


def place(wanted, root, names):
    """Move the content of names from assets-new/ to its paths; the paths whose piece is not there. Several paths can share one
    content: all but the last get a copy. An interruption leaves whole files only, and the rest for the next call with missing()."""
    root, staged = Path(root), Path(root, STAGED)
    by_content, left = {}, []
    for path in names:
        by_content.setdefault(wanted["files"][path]["sha256"], []).append(path)
    for sha, targets in by_content.items():
        source = staged / sha
        if not source.is_file():
            left += targets
            continue
        for i, path in enumerate(targets):
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            if i+1 < len(targets):
                copy = staged / (sha+".copy")       # (beside the pieces, on the same disk: never a stray file in assets/)
                shutil.copyfile(source, copy)
                _replace(copy, target)
            else:
                _replace(source, target)
    return sorted(left)


def drop_removed(wanted, root):
    """Delete the files that an earlier release shipped and this one does not, and the folders that are empty then: a library package
    without its files would still be listed."""
    top = Path(root, "assets")
    for path in wanted["removed"]:
        file = Path(root, path)
        if file.is_file():
            _patiently(file.unlink, file)
        for folder in file.parents:
            if folder == top or top not in folder.parents:
                break
            try:
                folder.rmdir()
            except OSError:             # (not empty, or not there)
                break


def tidy(wanted, root):
    """Delete the pieces in assets-new/ that this list does not name: the first part of a version that was never installed."""
    staged = Path(root, STAGED)
    known = {entry["sha256"] for entry in wanted["files"].values()}
    for file in staged.iterdir() if staged.is_dir() else ():
        if file.name not in known:
            file.unlink(missing_ok=True)
    try:
        staged.rmdir()
    except OSError:
        pass
