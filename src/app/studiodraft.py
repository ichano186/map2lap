"""One automatic Studio draft beside the named blueprints.

The browser sends a manifest line and only the changed pieces of the drawing. A piece is
field, slot and JSON separated by tabs, one per line. Only sculpt uses named slots, an
empty value deletes one. A shorter list needs only its new count. The read side streams
the ordinary .m2l.json, with the save binding and revision in X-Studio-Draft.
"""
from contextlib import closing, contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile
import threading

from app import layoutlibrary, objectlibrary
from app.studioinstall import MAX_PROJECT

# Header and per-piece addressing are transport overhead, outside the blueprint budget.
MAX_UPLOAD = MAX_PROJECT + 8 * 1024**2
HEADER = 16384
NESTED = {"heightMap": "tiles", "objects": "rows"}
LISTS = {"nodes", "ground", "strokes", "cleared", *NESTED}
FIELD = re.compile(r"[a-zA-Z][a-zA-Z0-9_]{0,63}")
TILE = re.compile(r"-?\d{1,5},-?\d{1,5}", re.ASCII)
# A full replacement also switches the database file. Keep the revision check and
# switch together for all the server's writers, including ordinary patch uploads.
_WRITER = threading.Lock()


class Conflict(Exception):
    """Another page has already replaced this revision."""


class Unreadable(Exception):
    """A corrupt draft database. Its content identifies it when no valid revision remains."""


def _path():
    """Only the fixed database inside this Map2Lap installation may be opened."""
    library = Path(objectlibrary.ROOT).resolve() / "library"
    db = library / "studio-draft.sqlite3"
    if library.is_symlink() or db.is_symlink() or db.resolve().parent != library.absolute():
        raise OSError("Invalid draft folder")
    return db


def _id(value):
    """A browser-generated revision or library id. Pure."""
    return isinstance(value, str) and layoutlibrary.KEY.fullmatch(value)


def _reject_constant(_):
    """JSON does not permit NaN or Infinity. Pure."""
    raise ValueError


def _header(data):
    """Validate metadata and the counts of all fields after the edit. Pure."""
    if not isinstance(data, bytes):
        raise ValueError
    h = json.loads(data.decode("utf-8"), parse_constant=_reject_constant)
    if not isinstance(h, dict) or not _id(h.get("revision")) or h.get("base") is not None and not _id(h["base"]):
        raise ValueError
    if type(h.get("preserve", False)) is not bool or h.get("preserve") and not h.get("base"):
        raise ValueError
    origin, fields = h.get("origin"), h.get("fields")
    if not isinstance(origin, dict) or type(origin.get("clean")) is not bool:
        raise ValueError
    if origin.get("id") is not None and not _id(origin["id"]):
        raise ValueError
    track = origin.get("track")
    if track is not None and not (isinstance(track, str) and layoutlibrary.TRACK.fullmatch(track)):
        raise ValueError
    if not isinstance(fields, dict) or not {"nodes", "version"} <= fields.keys():
        raise ValueError
    for field, count in fields.items():
        if not FIELD.fullmatch(field) or type(count) is not int or count < 0:
            raise ValueError
        if field not in LISTS and field != "sculpt" and count != 1:
            raise ValueError
    return h


def _bounds(db, field):
    """The two sides of one blueprint field around its packed pieces."""
    key = b'"' + field.encode("ascii") + b'":'
    if field in NESTED:
        row = db.execute("SELECT value FROM pieces WHERE field=? AND slot='meta'", (field,)).fetchone()
        extra = row[0][1:-1] + b"," if row else b""
        return key + b'{' + extra + b'"' + NESTED[field].encode("ascii") + b'":[', b']}'
    if field == "sculpt":
        return key + b'{"tiles":{', b'}}'
    if field in LISTS:
        return key + b'[', b']'
    return key, b""


def _size(db, fields):
    """Check completeness and count UTF-8 bytes without loading the survey or strokes."""
    total = len(fields) + 1  # braces and commas
    for field, count in fields.items():
        prefix, suffix = _bounds(db, field)
        # SQLite can count a BLOB without reading it off disk.
        actual, size = db.execute("""SELECT count(*),sum(length(value) + CASE WHEN field='sculpt'
                  THEN length(slot)+3 ELSE 0 END) FROM pieces WHERE field=? AND slot!='meta'""", (field,)).fetchone()
        if actual != count:
            raise ValueError
        total += len(prefix) + len(suffix) + (size or 0) + max(count-1, 0)
    if total > MAX_PROJECT:
        raise ValueError
    return total


def _apply(db, row, fields):
    """Write one complete JSON value, or remove one of the brush tiles."""
    field, part, value = row.split(b"\t", 2)
    field, slot = field.decode("ascii"), part.decode("ascii")
    if field not in fields:
        raise ValueError
    if field in NESTED and slot == "meta":
        extra = json.loads(value.decode("utf-8"), parse_constant=_reject_constant)
        if not isinstance(extra, dict) or NESTED[field] in extra:
            raise ValueError
        if not extra:
            db.execute("DELETE FROM pieces WHERE field=? AND slot='meta'", (field,))
        else:
            db.execute("INSERT OR REPLACE INTO pieces VALUES(?,?,?)", (field, slot, value.strip()))
        return
    if field == "sculpt":
        if not TILE.fullmatch(slot):
            raise ValueError
        if not value:
            db.execute("DELETE FROM pieces WHERE field=? AND slot=?", (field, slot))
            return
    else:
        if not slot.isdecimal() or int(slot) >= fields[field]:
            raise ValueError
        slot = int(slot)
    obj = json.loads(value.decode("utf-8"), parse_constant=_reject_constant)
    if field == "version" and obj != 1 or field == "nodes" and not isinstance(obj, dict):
        raise ValueError
    if field in ("sculpt", "heightMap") and not isinstance(obj, str):
        raise ValueError
    db.execute("INSERT OR REPLACE INTO pieces VALUES(?,?,?)", (field, slot, value))


def write(stream, length):
    """Commit revision, binding and changed pieces of one edit atomically. A lost answer may lead to one retry."""
    first = stream.readline(min(length, HEADER))
    if not first.endswith(b"\n"):
        raise ValueError
    head = _header(first)
    path = _path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with _WRITER:
        if head.get("preserve"):
            return _replace(path, head, first, stream, length)
        _commit(path, head, first, stream, length)
        return {"revision": head["revision"]}


def _tables(db):
    """Only an empty database or both draft tables can be opened as a working draft."""
    tables = {name for name, in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if tables and not {"meta", "pieces"} <= tables:
        raise ValueError
    return bool(tables)


def _commit(path, head, first, stream, length):
    """Write all the supplied pieces into one database, checking the result before committing."""
    revision, fields = head["revision"], head["fields"]
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if not _tables(db):
            db.execute("CREATE TABLE meta (info BLOB, size INTEGER)")
            db.execute("CREATE TABLE pieces (field TEXT, slot, value BLOB, PRIMARY KEY(field,slot))")
        row = db.execute("SELECT info FROM meta").fetchone()
        current = _header(row[0]) if row else {}
        if current.get("revision") == revision:
            return
        if not head.get("preserve") and current.get("revision") != head.get("base"):
            raise Conflict
        for field, count in current.get("fields", {}).items():
            if field not in fields:
                db.execute("DELETE FROM pieces WHERE field=?", (field,))
            elif field in LISTS and fields[field] < count:
                db.execute("DELETE FROM pieces WHERE field=? AND slot!='meta' AND slot>=?", (field, fields[field]))
        left = length-len(first)
        while left:
            line = stream.readline(left)
            if not line.endswith(b"\n"):
                raise ValueError
            _apply(db, line[:-1], fields)
            left -= len(line)
        size = _size(db, fields)
        db.execute("DELETE FROM meta")
        db.execute("INSERT INTO meta VALUES (?,?)", (first, size))


def _backup(path, blocks, suffix):
    """Keep the original bytes with a unique filename, even if the user has previous backups."""
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix="studio-draft-backup-", suffix=suffix, delete=False) as out:
        for block in blocks:
            out.write(block)
        out.flush()
        os.fsync(out.fileno())
        return "library/" + Path(out.name).name


def _replace(path, head, first, stream, length):
    """Preserve exactly the draft the browser saw. Even a damaged database stays in
    place until the incoming drawing is complete and the old one is safely copied."""
    revision, base = head["revision"], head["base"]
    if not path.is_file():
        raise Conflict
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        new = Path(temp) / path.name
        _commit(new, head, first, stream, length)
        before = path.stat()
        try:
            with read() as current:
                if not current:
                    raise Conflict
                info, _, blocks = current
                old = json.loads(info)["revision"]
                if old == revision:
                    return {"revision": revision}
                if old != base:
                    raise Conflict
                backup = _backup(path, blocks, ".m2l.json")
        except Unreadable as exc:
            if exc.args[0] != base:
                raise Conflict from exc
            with path.open("rb") as source:
                backup = _backup(path, iter(lambda: source.read(1024**2), b""), ".sqlite3")
        # Refuse to detach a live journal or replace a file changed by a second app.
        after = path.stat()
        if not os.path.samestat(before, after) or before.st_mtime_ns != after.st_mtime_ns or before.st_size != after.st_size:
            raise Conflict
        if any(path.with_name(path.name + s).exists() for s in ("-wal", "-shm", "-journal")):
            raise OSError("Draft database in use")
        os.replace(new, path)
        return {"revision": revision, "backup": backup}


def _blueprint(db, fields):
    """Yield the blueprint a field or tile at a time, in the order sent by Studio."""
    yield b"{"
    for i, field in enumerate(fields):
        prefix, suffix = _bounds(db, field)
        yield (b"," if i else b"") + prefix
        rows = db.execute("SELECT slot,value FROM pieces WHERE field=? AND slot!='meta' ORDER BY slot", (field,))
        for k, (slot, value) in enumerate(rows):
            if k:
                yield b","
            if field == "sculpt":
                yield b'"' + slot.encode("ascii") + b'":'
            yield value
        yield suffix
    yield b"}"


def _metadata(db, path):
    """Only proven corruption can trigger the recovery offer. I/O errors, locks and
    read-only storage are temporary failures and must leave the database alone."""
    try:
        db.execute("BEGIN")
        if not _tables(db):
            return None
        row = db.execute("SELECT info,size FROM meta").fetchone()
        if not row:
            raise ValueError
        raw, size = row
        head = _header(raw)
        if _size(db, head["fields"]) != size:
            raise ValueError
        info = json.dumps({"revision": head["revision"], "origin": head["origin"]}, separators=(",", ":"))
        return info, size, _blueprint(db, head["fields"])
    except sqlite3.DatabaseError as exc:
        if (getattr(exc, "sqlite_errorcode", 0) & 255) not in (sqlite3.SQLITE_CORRUPT, sqlite3.SQLITE_NOTADB):
            raise
    except (ValueError, RecursionError):
        pass
    with path.open("rb") as damaged:
        raise Unreadable(hashlib.file_digest(damaged, "sha256").hexdigest()[:32])


@contextmanager
def read():
    """A consistent view across the response, or None before the first edit."""
    path = _path()
    if not path.is_file():
        yield None
        return
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        yield _metadata(db, path)
