"""Install a browser-built Studio ZIP as one new track, never over an existing directory."""
import json
import math
from pathlib import Path
import re
import shutil
import struct
import tempfile
import time
import zipfile
import zlib

import numpy as np
from PIL import Image

from app import mytracks, settings, studiodesign, version
from app.paths import SRC
from track import kn5

# The browser builds a single KN5 in a typed array. Stay within the signed 32-bit file budget.
MAX_UPLOAD = 2**31-1
ROOT = re.compile(r"content/tracks/(m2l_studio_[a-z0-9_]{1,48})/(.+)")
FILES = {"data/map2lap.json", "data/studio.m2l.json", "data/map2lap_route.txt", "data/surfaces.ini",
         "data/map.ini", "map.png", "ui/outline.png", "ui/preview.png", "ui/ui_track.json"}
SCENERY = {"extension/ext_config.ini", "extension/map2lap_studio.lua", "extension/map2lap_studio.json",
           "extension/map2lap_studio.kn5"}
REGION = re.compile(r"extension/map2lap_studio_([1-9][0-9]{0,5})\.json")
SIGNALS = {f"KS_START_LIGHT_{i}" for i in range(6)}
LIGHTS = "data/startinglights.ini"
MODEL = re.compile(r"nocol_studio_([0-9]+)_[0-9]+")


def static_files():
    """Only these bundled CSP instructions and physics settings can enter the game folder."""
    from track.make_track_folder import PIT_SURFACE, SURFACES
    from track.songjet import START_LIGHTS
    return {LIGHTS: START_LIGHTS,
            "extension/map2lap_studio.lua": Path(SRC, "track/map2lap_studio.lua").read_text(encoding="utf-8"),
            "extension/ext_config.ini": "[SCRIPT_...]\nSCRIPT=map2lap_studio.lua\n",
            "data/surfaces.ini": SURFACES + PIT_SURFACE}


def _bundle(archive):
    """Select the immutable assets from the saved world, independently of archive member order."""
    fixed = {name: data.encode("utf-8") for name, data in static_files().items()}
    visuals = {LIGHTS} if any(p.endswith("/"+LIGHTS) for p in archive.namelist()) else set()
    placed = any(p.endswith("/extension/map2lap_studio.json") for p in archive.namelist())
    for slot in archive.infolist():
        if not slot.filename.endswith("/data/studio.m2l.json"):
            continue
        if slot.file_size > 8*1024**2 or slot.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise ValueError("Invalid Studio project.")
        project = json.loads(archive.read(slot))
        design = project.get("fastDesign") if isinstance(project, dict) else None
        if design is not None:
            world = design.get("world") if isinstance(design, dict) else None
            if not isinstance(world, str) or world not in studiodesign.SCRIPTS:
                raise ValueError("Unknown Studio design.")
            config = "extension/ext_config.ini"
            base = fixed[config] if placed else b""
            fixed[config] = base+studiodesign.config(world).encode("utf-8")
            visuals.add(config)
            for name, data in studiodesign.files(world).items():
                path = "extension/"+name
                fixed[path] = data
                visuals.add(path)
            if world in studiodesign.SOURCES:
                visuals.add("extension/"+studiodesign.SOURCES[world])
        break
    return fixed, visuals


def _unpack(archive, stage):
    """Allow one exact tree and copy its validated members without interpreting archive paths."""
    name, seen, regions, size = None, set(), set(), 0
    fixed, visuals = _bundle(archive)
    for entry in archive.infolist():
        match = ROOT.fullmatch(entry.filename)
        if not match or name and name != match[1]:
            raise ValueError("Unexpected Studio archive path.")
        name, path = match.groups()
        if REGION.fullmatch(path):
            regions.add(path)
        if path in seen or path not in regions and path not in FILES | SCENERY | visuals | {name+".kn5"}:
            raise ValueError("Unexpected Studio archive file.")
        seen.add(path)
        size += entry.file_size
        if size > MAX_UPLOAD or entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise ValueError("Unsupported Studio archive size or compression.")
        dest = stage / path
        dest.parent.mkdir(exist_ok=True)
        if path in fixed:
            expected = fixed[path]
            if entry.file_size != len(expected) or archive.read(entry) != expected:
                raise ValueError("A bundled Studio file was modified. Refresh Map2Lap and export again.")
            dest.write_bytes(expected)
        elif path in visuals:
            if entry.file_size > 16*1024**2:
                raise ValueError("Studio effect list is too large.")
            data = archive.read(entry)
            studiodesign.validate(dest.name, data.decode("ascii"))
            dest.write_bytes(data)
        else:
            with archive.open(entry) as source, dest.open("xb") as target:
                shutil.copyfileobj(source, target, 1024*1024)
    required = SCENERY if regions or (seen - visuals) & SCENERY else set()
    if not name or seen - regions != FILES | {name+".kn5"} | required | visuals:
        raise ValueError("The Studio track is incomplete.")
    return name


def _check_meshes(path, scenery=False):
    """Check the static KN5 subset, each material reference and each 16-bit triangle index."""
    data = kn5.scan(path)
    names = set()
    for mesh in data["meshes"]:
        name = mesh["name"]
        allowed = name in SIGNALS or name.startswith(("1ROAD_", "1PIT_", "1GRASS_", "1WALL_", "nocol_"))
        if not (MODEL.fullmatch(name) if scenery else allowed):
            raise ValueError("Unknown Studio mesh.")
        if not (0 < mesh["vertices"] <= 65535 and mesh["indices"] > 0 and mesh["indices"] % 3 == 0
                and 0 <= mesh["material"] < len(data["materials"])):
            raise ValueError("Invalid Studio mesh.")
        if not name.startswith("nocol_") and mesh["indices"] > 3*kn5.MAX_COLLISION_FACES:
            raise ValueError("Oversized Studio collision mesh. Refresh Map2Lap and export again.")
        names.add(name)
    if not scenery and (names & SIGNALS) != (SIGNALS if (path.parent / LIGHTS).exists() else set()):
        raise ValueError("Missing or incomplete Studio starting signals.")
    if not names or not scenery and not any(n.startswith("1ROAD_") for n in names):
        raise ValueError("Missing Studio road or scenery.")
    with path.open("rb") as source:
        for mesh in data["meshes"]:
            vertices, faces = kn5.mesh_arrays(source, mesh)
            if (len(faces)*3 != mesh["indices"] or faces.max() >= len(vertices)
                    or not np.isfinite(vertices.view("<f4")).all()):
                raise ValueError("Invalid Studio triangles.")
    return data


def _json(path, maximum=8*1024**2):
    if path.stat().st_size > maximum:
        raise ValueError("Studio metadata is too large.")
    return json.loads(path.read_bytes())


def _numbers(values):
    """Only finite JSON numbers, excluding booleans. Pure."""
    return all(type(v) in (float, int) and math.isfinite(v) for v in values)


def _effect(fx):
    """Only numeric motion and light values enter the local visibility script. Pure."""
    if not isinstance(fx, dict) or not fx or set(fx) - {"light", "motion"}:
        return False
    if "motion" in fx:
        m = fx["motion"]
        if not (isinstance(m, list) and len(m) == 9 and _numbers(m) and m[0] in (0, 1, 2)
                and .1 <= m[1] <= 60 and max(map(abs, m[2:])) <= 100):
            return False
    if "light" in fx:
        light = fx["light"]
        if not (isinstance(light, list) and len(light) == 5 and _numbers(light)
                and 0 <= min(light) and 0 < light[4] <= 100 and max(light[:4]) <= 100):
            return False
    return True


def _check_cells(cells, models):
    """Each visibility cell places a known model using complete affine frames. Pure."""
    if not isinstance(cells, list) or not cells:
        raise ValueError("Missing Studio scenery.")
    for cell in cells:
        if not (isinstance(cell, list) and len(cell) in (6, 7) and type(cell[0]) is int and cell[0] in models
                and _numbers(cell[1:5]) and cell[4] > 0 and isinstance(cell[5], list) and cell[5]):
            raise ValueError("Invalid Studio scenery.")
        if len(cell) == 7 and not _effect(cell[6]):
            raise ValueError("Invalid Studio effect.")
        for row in cell[5]:
            if not (isinstance(row, list) and len(row) == 12 and _numbers(row)):
                raise ValueError("Invalid Studio instance.")


def _check_scenery(folder):
    """Validate the region index and then read only one area of the track at a time."""
    library = _check_meshes(folder / "map2lap_studio.kn5", scenery=True)
    models = {int(MODEL.fullmatch(mesh["name"])[1]) for mesh in library["meshes"]}
    regions = _json(folder / "map2lap_studio.json")
    if not (isinstance(regions, list) and regions and len(regions) == len(list(folder.glob("map2lap_studio_*.json")))):
        raise ValueError("Incomplete Studio region index.")
    for i, area in enumerate(regions, 1):
        path = folder / f"map2lap_studio_{i}.json"
        if not (isinstance(area, list) and len(area) == 3 and _numbers(area) and area[2] > 0 and path.is_file()):
            raise ValueError("Invalid Studio region.")
        _check_cells(_json(path), models)


def _check_map(stage):
    """Only numeric map parameters and an unanchored, two-column centreline belong to Studio."""
    keys = ("WIDTH", "HEIGHT", "MARGIN", "SCALE_FACTOR", "X_OFFSET", "Z_OFFSET", "DRAWING_SIZE", "MAX_SIZE")
    path = stage / "data/map.ini"
    if path.stat().st_size > 1024:
        raise ValueError("Invalid Studio map settings.")
    header, *lines = path.read_text(encoding="utf-8").splitlines()
    if header != "[PARAMETERS]" or len(lines) != len(keys):
        raise ValueError("Invalid Studio map settings.")
    for key, line in zip(keys, lines):
        name, _, raw = line.partition("=")
        if name != key or not math.isfinite(float(raw)) or key == "SCALE_FACTOR" and float(raw) <= 0:
            raise ValueError("Invalid Studio map scale.")
    with (stage / "data/map2lap_route.txt").open(encoding="utf-8") as route:
        if route.readline(32).strip():
            raise ValueError("Invalid Studio route header.")
        count = 0
        for line in route:
            x, z = line.split()
            if not (math.isfinite(float(x)) and math.isfinite(float(z))):
                raise ValueError("Invalid Studio route coordinate.")
            count += 1
        if count < 2:
            raise ValueError("Missing Studio route points.")
    for path in ("map.png", "ui/outline.png", "ui/preview.png"):
        try:
            with Image.open(stage / path, formats=("PNG",)) as image:
                image.verify()
        except (OSError, SyntaxError, Image.DecompressionBombError) as exc:
            raise ValueError("Invalid Studio map image.") from exc


def _check_grid(points, lap, slots):
    """A complete matching pair of starts and pits per slot and both ends of each timing line. Pure."""
    if not 1 <= slots <= 6:
        raise ValueError("Invalid Studio grid size.")
    gates = ("TIME_0", "TIME_1", "TIME_2") if lap else ("AB_START", "AB_FINISH")
    required = {f"AC_{key}_{i}" for i in range(slots) for key in ("START", "PIT")}
    required.update(f"AC_{gate}_{side}" for gate in gates for side in "LR")
    required.add("AC_HOTLAP_START_0")
    if not required <= points.keys() or not all(math.isfinite(x) for key in required for x in points[key]):
        raise ValueError("Invalid grid or timing markers.")


def _finish(ac, stage, source):
    """Resolve the free name after validation, including the matching KN5 filename and display title."""
    points = _check_meshes(stage / (source+".kn5"))["points"]
    if (stage / "extension/map2lap_studio.json").exists():
        _check_scenery(stage / "extension")
    layout = _json(stage / "data/studio.m2l.json")
    meta = _json(stage / "data/map2lap.json")
    ui = _json(stage / "ui/ui_track.json")
    _check_map(stage)
    length = meta["length_m"]
    if not (layout["version"] == 1 and isinstance(layout["nodes"], list) and len(layout["nodes"]) >= 2
            and isinstance(layout["name"], str) and len(layout["name"]) <= 120 and 0 < length < 1e7
            and isinstance(layout["closed"], bool) and 3 <= layout["width"] <= 40):
        raise ValueError("Invalid Studio layout.")
    lap = layout["closed"] and len(layout["nodes"]) >= 3
    slots = int(ui["pitboxes"])
    _check_grid(points, lap, slots)
    name = mytracks.free_name(ac, source)
    title = layout["name"].strip() or "Untitled track"
    if name != source:
        title += f" ({name[len(source)+1:]})"
        (stage / (source+".kn5")).rename(stage / (name+".kn5"))
    ui.update(name=title, author="Map2Lap", run="free" if lap else "point-to-point", pitboxes=str(slots))
    (stage / "ui/ui_track.json").write_text(json.dumps(ui, ensure_ascii=False), encoding="utf-8")
    mytracks.save(stage, dict(studio=True, title=title, built=time.time(), version=version.VERSION,
                              track_version=version.TRACK_VERSION, kind="circuit" if lap else "route",
                              length_m=length, width=layout["width"], points=[], line=None, area=None, area_m=None, tiles=1))
    return {"name": name, "title": title}


def install(ac, stream, length, may_install=lambda: None):
    """Read exactly one bounded ZIP from stream. The caller serialises AC launches, builds and saves."""
    if not settings.is_ac(ac):
        raise ValueError("Set the Assetto Corsa folder in Settings first.")
    if not 0 < length <= MAX_UPLOAD:
        raise ValueError("The Studio ZIP is empty or too large.")
    tracks = Path(ac, "content/tracks")
    with tempfile.TemporaryFile() as temp, tempfile.TemporaryDirectory(dir=tracks, prefix=".studio-") as work:
        stage = Path(work) / "track"
        stage.mkdir()
        while length:
            block = stream.read(min(length, 1024*1024))
            if not block:
                raise ValueError("Incomplete Studio upload.")
            temp.write(block)
            length -= len(block)
        try:
            with zipfile.ZipFile(temp) as archive:
                source = _unpack(archive, stage)
            result = _finish(ac, stage, source)
        except (zipfile.BadZipFile, zlib.error, struct.error, IndexError, KeyError, TypeError, AssertionError,
                OverflowError, RecursionError, RuntimeError) as exc:
            raise ValueError("Invalid Studio archive. Export the track again.") from exc
        may_install()
        destination = tracks / result["name"]
        if destination.exists():
            raise ValueError("Another track has taken this name. Export again.")
        stage.rename(destination)
        return result
