"""The script that puts a car back on the road (track/map2lap_respawn.lua), in a track's extension folder.

weather.install_track loads it from its own block of ext_config.ini. An entry of its own there would make
musictrack._same_stage take the same song built again for another version.
"""
import json
from pathlib import Path

from app.paths import SRC

SCRIPT = Path(SRC) / "track" / "map2lap_respawn.lua"
ENTRY = b"[SCRIPT_...]\nSCRIPT=map2lap_respawn.lua\n"
INCLUDE = b"[INCLUDE: map2lap_respawn.ini]\n"


def _kunos(track):
    """Whether track is an imported copy of a Kunos track. (mytracks.load would write a missing file.)"""
    try:
        info = json.loads((track / "data/map2lap.json").read_bytes())
    except (OSError, ValueError):
        return False
    return isinstance(info, dict) and bool(info.get("kunos"))


def install(track):
    """Write the script into the folder track and return the line that loads it. A Kunos copy gets neither: its
    surfaces.ini has other keys and no permission for scripts to move the car."""
    track = Path(track)
    files = {track / "extension/map2lap_respawn.lua": SCRIPT.read_bytes(), track / "extension/map2lap_respawn.ini": ENTRY}
    if _kunos(track):
        for path in files:
            path.unlink(missing_ok=True)
        return b""
    for path, raw in files.items():
        if not path.is_file() or path.read_bytes() != raw:
            path.write_bytes(raw)
    return INCLUDE
