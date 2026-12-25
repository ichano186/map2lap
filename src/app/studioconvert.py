"""The files that an installed track hands on when Track Studio exports it as a new track.

The installed original vouches for every script and setting: the browser may only send back the same bytes. In the lists that
place things, only the places may differ, and what stood where road was built may be missing."""
import json
import math
from pathlib import Path
import re
import shutil

from app import raceview, studiotrees, trackmodels, trackview
from track import ailinestate, aihints, dnfparking, editorinfo, fastlane, objectlist, route_race

# Bound to the original's KN5 or road: remade after the install, or before the next race.
# With slashes on Windows too, as the paths of listing and export have them.
REMADE = {Path(p).as_posix() for p in (fastlane.FILE, ailinestate.FILE, aihints.FILE, "ai/pit_lane.ai", "models.ini", dnfparking.MODEL,
                                       route_race.RACE, route_race.RACE_MODEL, route_race.PRACTICE_MODEL)}
# What the author made in the Editor or recorded on the track.
EDITED = ("data/map2lap_editor/", "data/map2lap_paints/", "data/map2lap_walls/", ailinestate.RECORDINGS.as_posix() + "/")
# The Editor's own recipe of an edited track. Its result already lies in the KN5.
RECIPE = (*EDITED, route_race.LAYOUT + "/", route_race.UI.as_posix() + "/", "data/map2lap_regional_source.json")
PLACED = re.compile(r"extension/map2lap_(parked_cars|scenery|windows)\.lua")
TREES = re.compile(r"extension/trees/[a-z_]+\.txt")
OBJECTS = Path(objectlist.FILE).as_posix()
MODELS = (trackmodels.BUNDLE / "compiled.json").as_posix()
ROWS = "local placements = [[\n"
PLACE = slice(10, 13)       # Behind a number and nine turns, in every placement script.
POS = re.compile(r"pos=(-?\d+\.\d+), (-?\d+\.\d+), (-?\d+\.\d+)")


def handed_on(path):
    """Whether a file of an installed track, but for its KN5, belongs into the converted one. Pure."""
    return path not in REMADE and not path.startswith(RECIPE) and not path.endswith(".uv2")


def track_files(root):
    """Files Studio can read and hand on. A link can refer to another file inside this track only."""
    base = root.resolve()
    for path in root.rglob("*"):
        if path.is_file() and path.resolve().is_relative_to(base):
            yield path


def original(ac, project, replaced):
    """The folder of the track that a Studio project was opened from, and its files to hand on. replaced: files that Studio draws anew."""
    name = project["source"]
    if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", name):
        raise ValueError("The Studio project names no original track.")
    try:
        root = raceview.installed_path(ac, name).parent
    except (trackview.NotOurs, OSError) as error:
        raise ValueError("The original track is no longer installed. Install it again to use this export.") from error
    files = {path.relative_to(root).as_posix() for path in track_files(root)}
    return root, {path for path in files if handed_on(path) and path not in replaced and path != name + ".kn5"}


def _rows(script):
    """A placement script without what it places, that without its places, and these. Pure."""
    head, separator, loader = script.removeprefix(ROWS).partition("\n]]\n")
    if not script.startswith(ROWS) or not separator:
        return script, [], []
    rows = [line.split() for line in head.splitlines()]
    return loader, [row[:PLACE.start] + row[PLACE.stop:] for row in rows], [row[PLACE] for row in rows]


def _trees(text):
    """The same of a TreeFX list. Pure."""
    lines = text.splitlines()
    return [line for line in lines if not POS.search(line)], [POS.sub("pos", line) for line in lines if POS.search(line)], POS.findall(text)


def _taken(entries, key):
    """The place under key of each entry, taken out of it."""
    return [entry.pop(key) for entry in entries if isinstance(entry, dict) and key in entry]


def _objects(text):
    """The same of an object list. Only its trees can be missing, its objects count triangles that stay as empty ones. Pure."""
    listed = json.loads(text)
    listed.pop("kn5", None)
    tiles = listed.get("objects", {}).values()
    places = [at for tile in tiles for at in tile.pop("at")]
    # A house is drawn again from its corners, so they move with it.
    corners = _taken([detail for tile in tiles for detail in tile.get("details", [])], "footprint")
    trees = (listed.get("treefx") or {}).pop("trees", {})
    grown = _taken(trees.values(), "pos")
    return (listed, [len(p) for p in places], [len(c) for c in corners]), list(trees.items()), places + [p for c in corners for p in c] + grown


def _models(text):
    """The same of a list of placed models. Pure."""
    record = json.loads(text)
    for key in ("kn5", "digest"):
        record.pop(key, None)
    models = record.pop("models", [])
    places = _taken(models, "at")
    return record, models, places


def _reader(path):
    """How the places in a file are told from the rest of it, None for a file without any. Pure."""
    if PLACED.fullmatch(path):
        return _rows
    if TREES.fullmatch(path):
        return _trees
    return {OBJECTS: _objects, MODELS: _models}.get(path)


def _only_moved(path, before, after):
    """Whether after is before with other finite places, or without some of what it places. Pure."""
    rest, items, old = _reader(path)(before)
    kept, left, new = _reader(path)(after)
    ahead = iter(items)
    # Each one left has to be the original's, in the same order. A place has as many numbers as there.
    return (rest == kept and all(any(item == own for own in ahead) for item in left) and len(items) - len(left) == len(old) - len(new)
            and {len(p) for p in new} <= {len(p) for p in old} and all(math.isfinite(float(v)) for p in new for v in p))


def _same(first, second):
    """Whether two open files hold the same bytes, read in pieces."""
    while block := first.read(1 << 20):
        if second.read(len(block)) != block:
            return False
    return not second.read(1)


def take(root, path, entry, target):
    """Write one uploaded file that the original in root vouches for. entry: opens the upload."""
    source = (root / path).resolve()
    if not source.is_relative_to(root.resolve()) or not source.is_file():
        raise ValueError("The original track was changed since it was opened. Open it again.")
    if _reader(path):
        with entry() as upload:
            text = upload.read()
        if not _only_moved(path, source.read_text(encoding="utf-8"), text.decode("utf-8")):
            raise ValueError("A list of the original track was changed by more than its places.")
        target.write_bytes(text)
        return
    with entry() as upload, source.open("rb") as own:
        if not _same(upload, own):
            raise ValueError("The original track was changed since it was opened. Open it again.")
    shutil.copyfile(source, target)


def finish(root, model):
    """Bind the lists to the new KN5 and add what Map2Lap makes for each track. root: the original's folder."""
    listed = model.parent / OBJECTS
    if listed.is_file():
        data = json.loads(listed.read_bytes())
        if data.get("treefx"):
            before, now = ((folder / studiotrees.LIST) for folder in (root, model.parent))
            if now.is_file():
                _own, plants = studiotrees.split(now.read_text(encoding="utf-8"), before.read_text(encoding="utf-8") if before.is_file() else "")
                data["treefx"] = studiotrees.listed(data["treefx"], plants)
        objectlist.write(str(model), data["objects"], data.get("treefx"))
    compiled = model.parent / MODELS
    if compiled.is_file():
        record = json.loads(compiled.read_bytes())
        record.pop("digest", None)
        trackmodels.write_compiled(compiled.parent, {**record, "kn5": trackmodels._file_hash(model)})
    editorinfo.copy(str(root / (root.name + ".kn5")), str(model))
    dnfparking.install(model)
