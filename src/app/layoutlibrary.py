"""The layouts that Save in Track Studio keeps, in the user's library/layouts/, which no update touches.

<id>.m2l.json is the drawing, the same file that Export writes, so a copy of the folder is a backup. <id>.json is its card for the Open
window, which so lists large layouts without reading them: {"name", "closed", "length_m", "outline": [[x, y], ...], "track": the folder in
Assetto Corsa that was last installed from it or None, "saved": Unix time}.
The page makes the id. So a Save repeated after a lost answer replaces its own layout and adds no second one."""
import json
import math
import os
from pathlib import Path
import re
import tempfile
import threading
import time

from app import musictrack, mytracks, objectlibrary, trackview
from app.studioinstall import MAX_PROJECT, replaceable

KEY = re.compile(r"[a-f0-9]{32}\Z")
TRACK = re.compile(r"[A-Za-z0-9_-]{1,200}")
OUTLINE = 160               # points of the small drawing in the list, at most
MAX_CARD = 16384
MAX_BYTES = MAX_CARD + 1 + MAX_PROJECT
_gate = threading.RLock()


def _paths(id):
    """The files of a saved layout: (drawing, card). Pure."""
    if not isinstance(id, str) or not KEY.fullmatch(id):
        raise ValueError("No blueprint with this id")
    folder = Path(objectlibrary.ROOT, "library", "layouts")
    return folder / (id + ".m2l.json"), folder / (id + ".json")


def _number(value):
    return type(value) in (int, float) and math.isfinite(value)


def _checked(card):
    """The fields of a card that the list shows. Pure."""
    if not isinstance(card, dict) or not isinstance(card.get("name"), str) or not 1 <= len(card["name"].strip()) <= 120:
        raise ValueError("Give the blueprint a name up to 120 characters")
    outline, track = card.get("outline"), card.get("track")
    if (type(card.get("closed")) is not bool or not _number(card.get("length_m")) or card["length_m"] < 0
            or not isinstance(outline, list) or len(outline) > OUTLINE
            or not all(isinstance(p, list) and len(p) == 2 and all(map(_number, p)) for p in outline)):
        raise ValueError("Invalid blueprint")
    if track is not None and not (isinstance(track, str) and TRACK.fullmatch(track)):
        raise ValueError("Invalid blueprint")
    return {"name": card["name"].strip(), "track": track, **{key: card[key] for key in ("closed", "length_m", "outline")}}


def _write(path, data):
    """Replace a file whole, never half. The earlier one stays when writing fails."""
    temporary = None
    try:
        with tempfile.NamedTemporaryFile("wb", dir=path.parent, suffix=".tmp", delete=False) as file:
            temporary = Path(file.name)
            file.write(data)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def save(id, raw):
    """Keep a layout under its id, in place of an earlier one. raw: the card in the first line, then the layout file. Returns the card."""
    drawing, card = _paths(id)
    head, _, project = raw.partition(b"\n")
    if len(head) > MAX_CARD:
        raise ValueError("Invalid blueprint")
    record = {**_checked(json.loads(head or b"null")), "saved": time.time()}
    plan = json.loads(project or b"null")
    if not isinstance(plan, dict) or plan.get("version") != 1 or not isinstance(plan.get("nodes"), list):
        raise ValueError("Invalid blueprint")
    with _gate:
        drawing.parent.mkdir(parents=True, exist_ok=True)
        _write(drawing, project)
        _write(card, json.dumps(record, ensure_ascii=False).encode("utf-8"))
    return {**record, "id": id}


def project(id):
    """The layout file of a saved layout, as bytes."""
    try:
        return _paths(id)[0].read_bytes()
    except FileNotFoundError as error:
        raise ValueError("This blueprint is no longer in Map2Lap") from error


def listing():
    """The cards of all saved layouts, the latest Save first. A damaged one hides no other."""
    items = []
    for path in Path(objectlibrary.ROOT, "library", "layouts").glob("*.json"):
        if not KEY.fullmatch(path.stem) or not _paths(path.stem)[0].is_file():
            continue
        try:
            card = json.loads(path.read_bytes())
            items.append({**_checked(card), "saved": float(card["saved"]), "id": path.stem})
        except (ValueError, OSError, TypeError, KeyError):
            continue
    return sorted(items, key=lambda c: -c["saved"])


def installed(ac_path):
    """The routes and circuits in Assetto Corsa that Map2Lap made, as cards with their folder ("track"), the latest first. group: made in
    Track Studio ("studio"), from the map ("map2lap") or from a song ("songs"). replaceable: Studio may put a new
    version in its place (studioinstall.replaceable)."""
    items = []
    for t in mytracks.listing(ac_path):
        if t["kn5_bytes"] and t["kind"] != "area" and not t.get("kunos"):
            _anchor, route = trackview._route(os.path.join(ac_path, "content", "tracks", t["name"]))
            items.append({"track": t["name"], "name": t.get("title") or t["name"], "closed": t["kind"] == "circuit",
                          "length_m": t.get("length_m") or 0, "saved": t["saved"] or t.get("built"), "outline": mytracks.thin(route, OUTLINE - 1),
                          "group": "studio" if t.get("studio") else "songs" if t.get("song") else "map2lap",
                          "replaceable": replaceable(ac_path, t["name"])})
    # Songs that the user made have a record of their own. An old Highway is a loop too.
    for t in musictrack.listing(ac_path) if ac_path else []:
        _anchor, route = trackview._route(os.path.join(ac_path, "content", "tracks", t["name"]))
        items.append({"track": t["name"], "name": t["title"], "closed": t["kind"] != "route", "length_m": t.get("length_m") or 0, "saved": t["built"],
                      "outline": mytracks.thin(route, OUTLINE - 1), "group": "songs", "replaceable": False})
    return items


def remove(id):
    """Delete a saved layout, if it is there. Tracks made from it stay."""
    with _gate:
        drawing, card = _paths(id)
        there = drawing.is_file()
        for path in (card, drawing):
            path.unlink(missing_ok=True)
        return there
