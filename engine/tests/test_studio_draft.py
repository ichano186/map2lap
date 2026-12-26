"""The last committed Studio blueprint, independent of browser storage and named saves."""
from io import BytesIO
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from app import layoutlibrary, objectlibrary
import server

FIRST, SECOND, THIRD = ("1"*32, "2"*32, "3"*32)
ORIGIN = {"id": None, "clean": False, "track": None}
BOUND = {"id": "a"*32, "clean": True, "track": "m2l_studio_hill"}
PLAN = {"version": 1, "name": "Hügel", "nodes": [{"x": -4}, {"x": 8}], "levels": [],
        "ground": [{"size": 20}], "heightMap": {"tiles": ["abcd", "xyz"]}, "sculpt": {"tiles": {"0,-1": "text"}}}


def changes(plan):
    """The pieces of a blueprint. Pure."""
    for name, value in plan.items():
        if name == "sculpt":
            yield name, value["tiles"]
        elif name == "heightMap":
            yield name, dict(enumerate(value["tiles"]))
        elif name == "objects":
            yield name, dict(enumerate(value["rows"]))
        elif name in ("nodes", "ground", "cleared", "strokes"):
            yield name, dict(enumerate(value))
        else:
            yield name, {0: value}


def post(plan=PLAN, base=None, revision=FIRST, origin=ORIGIN, delta=None):
    """What a browser sends. Empty data removes a sculpt tile. Pure."""
    fields = dict(changes(plan))
    head = {"base": base, "revision": revision, "origin": origin, "fields": {name: len(parts) for name, parts in fields.items()}}
    lines = [json.dumps(head)]
    for name, parts in (delta if delta is not None else fields).items():
        for key, value in parts.items():
            raw = json.dumps(value, ensure_ascii=False) if value is not None else ""
            lines.append(f"{name}\t{key}\t{raw}")
    return ("\n".join(lines)+"\n").encode()


class DraftTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        root = patch.object(objectlibrary, "ROOT", temp.name)
        root.start()
        self.addCleanup(root.stop)

    def request(self, body=None, host="localhost:8833", content="application/x-map2lap-draft", length=None):
        h = object.__new__(server.Handler)
        h.path, h.command = "/api/studio/draft", "GET" if body is None else "POST"
        h.headers = {"Content-Length": str(len(body or b"") if length is None else length), "Host": host, "Content-Type": content}
        h.rfile, h.wfile = BytesIO(body or b""), BytesIO()
        headers, code = {}, []
        h.send_response, h.send_header, h.end_headers = code.append, headers.__setitem__, lambda: None
        h.do_GET() if body is None else h.do_POST()
        data = h.wfile.getvalue()
        self.assertEqual(len(data), int(headers.get("Content-Length", 0)))
        return code[0], json.loads(data) if data else None, headers

    def assert_draft(self, plan, revision=FIRST, origin=ORIGIN):
        code, result, headers = self.request()
        self.assertEqual((200, plan), (code, result))
        self.assertEqual("no-store", headers["Cache-Control"])
        self.assertEqual({"revision": revision, "origin": origin}, json.loads(headers["X-Studio-Draft"]))

    def test_autosave_is_one_revision_beside_the_named_blueprints(self):
        self.assertEqual((204, None), self.request()[:2])
        self.assertEqual((200, {"revision": FIRST}), self.request(post())[:2])
        self.assert_draft(PLAN)
        self.assertFalse(layoutlibrary.listing())
        # Save only changed the association. The old brush marks and measured ground stay put.
        self.assertEqual(200, self.request(post(PLAN, FIRST, SECOND, BOUND, {}))[0])
        self.assert_draft(PLAN, SECOND, BOUND)

    def test_delta_trim_array_drop_field_and_change_individual_tiles_without_rewriting_survey(self):
        self.assertEqual(200, self.request(post())[0])
        path, = self.root.rglob("*.sqlite3")
        # A regular brush edit must not even touch the unmodified measurement rows.
        with sqlite3.connect(path) as db:
            for event in ("INSERT", "DELETE", "UPDATE"):
                record = "NEW" if event == "INSERT" else "OLD"
                db.execute(f"""CREATE TRIGGER forbid_{event} BEFORE {event} ON pieces WHEN {record}.field='heightMap'
                                BEGIN SELECT RAISE(ABORT,'unchanged tile'); END""")
        db.close()
        changed = dict(PLAN, nodes=[PLAN["nodes"][0]], sculpt={"tiles": {"2,4": "new"}})
        del changed["ground"]
        edits = {"sculpt": {"0,-1": None, "2,4": "new"}}
        self.assertEqual(200, self.request(post(changed, FIRST, SECOND, delta=edits))[0])
        self.assert_draft(changed, SECOND)

    def test_survey_metadata_is_kept_with_the_tiles_on_reload_and_removed_on_replacement(self):
        plan = dict(PLAN, heightMap={**PLAN["heightMap"], "labels": ["A", "B"], "bounds": [10, 20]})
        fields = dict(changes(plan))
        fields["heightMap"]["meta"] = {"labels": ["A", "B"], "bounds": [10, 20]}
        self.assertEqual(200, self.request(post(plan, delta=fields))[0])
        self.assert_draft(plan)
        self.assertEqual(200, self.request(post(PLAN, FIRST, SECOND, delta={"heightMap": {"meta": {}}}))[0])
        self.assert_draft(PLAN, SECOND)

    def test_nested_models_and_independent_rows_survive_deltas(self):
        plan = dict(PLAN, objects={"models": [{"name": "Grass"}], "rows": [[1], [2]]},
                    cleared=[[1, 2], [3, 4]], strokes=[{"kind": "free"}])
        fields = dict(changes(plan))
        fields["objects"]["meta"] = {"models": plan["objects"]["models"]}
        self.assertEqual(200, self.request(post(plan, delta=fields))[0])
        self.assert_draft(plan)
        plan["objects"]["rows"] = [[5]]
        plan["cleared"] = [[1, 2], [3, 4], [6, 7]]
        delta = {"objects": {0: [5]}, "cleared": {2: [6, 7]}}
        self.assertEqual(200, self.request(post(plan, FIRST, SECOND, delta=delta))[0])
        self.assert_draft(plan, SECOND)

    def test_limits_apply_to_the_reconstructed_blueprint_and_not_just_to_one_patch(self):
        from app import studiodraft
        self.assertEqual(200, self.request(post())[0])
        size = len(json.dumps(PLAN, ensure_ascii=False, separators=(",", ":")).encode())
        with patch.object(studiodraft, "MAX_PROJECT", size):
            self.assertEqual(400, self.request(post(PLAN, FIRST, SECOND, delta={"name": {0: "longer name"}}))[0])
        self.assert_draft(PLAN)

    def test_interrupted_or_malformed_update_leaves_the_previous_blueprint_and_binding_intact(self):
        self.assertEqual(200, self.request(post())[0])
        update = post(PLAN, FIRST, SECOND, BOUND)
        for body in (update[:-1], update[:-5], update+b"not a row\n", update.replace(b'"version": 1', b'"version": 3'),
                     update.replace(b"version\t0\t1", b"version\t0\t0"), update.replace(b'"x": 8', b'{'),
                     update.replace(b'"x": 8', b'"x": NaN'), update.replace(b'"x": 8', b'"x": Infinity'),
                     update.replace(b"nodes\t1\t", b"nodes\t9\t"), update.replace(b"sculpt\t0,-1\t", b"sculpt\t../x\t"),
                     post(PLAN, FIRST, SECOND, {**BOUND, "track": "../x"}), post(PLAN, FIRST, SECOND, {**BOUND, "id": 123})):
            with self.subTest(body=body[-100:]):
                self.assertEqual(400, self.request(body)[0])
                self.assert_draft(PLAN)
        self.assertEqual(400, self.request(update[:-8], length=len(update))[0])
        self.assert_draft(PLAN)

    def test_retried_update_is_acknowledged_and_an_older_tab_cannot_overwrite_a_newer_draft(self):
        first = post()
        self.assertEqual(200, self.request(first)[0])
        self.assertEqual(200, self.request(first)[0])
        self.assertEqual(200, self.request(post(PLAN, FIRST, SECOND, BOUND))[0])
        for old in (first, post(PLAN, FIRST, THIRD)):
            self.assertEqual(409, self.request(old)[0])
            self.assert_draft(PLAN, SECOND, BOUND)

    def test_same_page_and_size_are_checked_before_writing(self):
        for body in (None, post()):
            self.assertEqual(403, self.request(body, host="somewhere.test")[0])
            self.assertEqual(403, self.request(body, content="text/plain")[0])
        for length in (0, -1, "bad", 600 * 1024**2):
            self.assertEqual(413, self.request(post(), length=length)[0])
        self.assertFalse(list(self.root.rglob("*.sqlite3")))

    def test_rejects_a_database_symlink_without_following_it(self):
        if sys.platform == "win32":
            self.skipTest("An ordinary Windows account may not create symlinks.")
        self.assertEqual(200, self.request(post())[0])
        database, = self.root.rglob("*.sqlite3")
        extra = self.root / "other.sqlite3"
        database.rename(extra)
        database.symlink_to(extra)
        self.assertEqual(500, self.request()[0])
        self.assertEqual(500, self.request(post(PLAN, FIRST, SECOND, BOUND))[0])
        database.unlink()
        extra.rename(database)
        self.assert_draft(PLAN)


if __name__ == "__main__":
    unittest.main()
