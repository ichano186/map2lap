"""Layouts that Save in Track Studio keeps, and the installed Studio tracks that Open lists beside them."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from app import layoutlibrary, objectlibrary
import server

ID, OTHER = "a" * 32, "b" * 32
CARD = {"name": "Goldcrest", "closed": True, "length_m": 1234.5, "outline": [[0, 0], [10.5, -3], [4, 8]]}
PLAN = {"version": 1, "name": "Goldcrest", "nodes": [{"id": 1, "x": 0, "y": 0}]}


def upload(card=CARD, plan=PLAN):
    """What the page sends: the card in the first line, then the layout file. Pure."""
    return json.dumps(card).encode() + b"\n" + json.dumps(plan).encode()


class LayoutsTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        root = mock.patch.object(objectlibrary, "ROOT", temp.name)
        root.start()
        self.addCleanup(root.stop)

    def test_save_open_replace_and_delete(self):
        card = layoutlibrary.save(ID, upload())
        self.assertEqual({**CARD, "track": None, "id": ID, "saved": card["saved"]}, card)
        self.assertEqual([card], layoutlibrary.listing())
        self.assertEqual(PLAN, json.loads(layoutlibrary.project(ID)))
        layoutlibrary.save(ID, upload({**CARD, "name": "Firecrest"}, {**PLAN, "name": "Firecrest"}))
        self.assertEqual(["Firecrest"], [c["name"] for c in layoutlibrary.listing()], "a second Save replaces the first")
        self.assertTrue(layoutlibrary.remove(ID))
        self.assertFalse(layoutlibrary.remove(ID))
        self.assertEqual([], layoutlibrary.listing())
        with self.assertRaises(ValueError):
            layoutlibrary.project(ID)

    def test_the_file_on_disk_is_the_layout_file_that_open_reads(self):
        layoutlibrary.save(ID, upload())
        self.assertEqual(PLAN, json.loads((self.root / "library/layouts" / (ID + ".m2l.json")).read_bytes()))

    def test_the_latest_save_comes_first_and_a_damaged_card_hides_no_other(self):
        with patch.object(layoutlibrary.time, "time", side_effect=[100, 200]):
            layoutlibrary.save(ID, upload())
            layoutlibrary.save(OTHER, upload())
        (self.root / "library/layouts" / ("c" * 32 + ".json")).write_text("{")
        self.assertEqual([OTHER, ID], [c["id"] for c in layoutlibrary.listing()])
        (self.root / "library/layouts" / (OTHER + ".m2l.json")).unlink()
        self.assertEqual([ID], [c["id"] for c in layoutlibrary.listing()], "a card without its layout cannot be opened")

    def test_a_refused_layout_leaves_the_saved_one_as_it_was(self):
        layoutlibrary.save(ID, upload())
        for raw in (b"", b"{}", upload(plan={"version": 2, "nodes": []}), upload(plan=[]), upload({**CARD, "name": " "}),
                    upload({**CARD, "length_m": -1}), upload({**CARD, "outline": [[0]]}), upload({**CARD, "outline": [[0, 0]] * 1000}),
                    upload()[:-4]):
            with self.subTest(raw[:80]), self.assertRaises(ValueError):
                layoutlibrary.save(ID, raw)
        for id in ("../outside", "a" * 31, "A" * 32):
            with self.subTest(id), self.assertRaises(ValueError):
                layoutlibrary.save(id, upload())
        self.assertEqual(PLAN, json.loads(layoutlibrary.project(ID)))
        self.assertEqual(2, len(list((self.root / "library/layouts").iterdir())), "no temporary files stay behind")

    def test_a_layout_remembers_the_track_that_was_installed_from_it(self):
        layoutlibrary.save(ID, upload({**CARD, "track": "m2l_studio_hill"}))
        self.assertEqual(["m2l_studio_hill"], [c["track"] for c in layoutlibrary.listing()])
        for track in ("../hill", 5, ""):
            with self.subTest(track), self.assertRaises(ValueError):
                layoutlibrary.save(ID, upload({**CARD, "track": track}))

    def test_installed_lists_the_tracks_by_where_they_come_from_with_their_outline(self):
        tracks = self.root / "ac/content/tracks"
        for name, info in (("m2l_studio_hill", {"studio": True, "title": "Hill", "kind": "circuit", "length_m": 900, "built": 5}),
                           ("built_road", {"title": "Road", "points": [[1, 2], [3, 4]], "length_m": 50, "built": 9}),
                           ("m2l_official_pass", {"title": "Pass", "points": [[1, 2], [3, 4]], "length_m": 60, "built": 4, "official": {"id": "pass", "version": 1}}),
                           ("m2l_ballad", {"title": "Ballad", "points": [], "song": True, "kind": "circuit", "length_m": 70, "built": 3}),
                           ("m2l_hit", {"title": "Hit", "points": [], "song": True, "length_m": 80, "built": 2, "official": {"id": "hit", "version": 1}}),
                           ("kunos_copy", {"title": "Old circuit", "kunos": "ks_old", "length_m": 90, "built": 8}),
                           ("built_town", {"title": "Town", "points": [], "area": [1, 2, 3, 4], "length_m": 0, "built": 7})):
            (tracks / name / "data").mkdir(parents=True)
            (tracks / name / (name + ".kn5")).write_bytes(b"kn5")
            (tracks / name / "data/map2lap.json").write_text(json.dumps({"version": "0.8.3", "track_version": "0.8.3", **info}))
            rows = "\n".join(f"{i}.000 {-i}.000" for i in range(1000))
            (tracks / name / "data/map2lap_route.txt").write_text("anchor 0 0\n" + rows + "\n")
        self.assertEqual([False]*5, [t["replaceable"] for t in layoutlibrary.installed(str(self.root / "ac"))], "a damaged KN5 is only listed")
        with patch("app.trackedits.changes", return_value=0):
            tracks = layoutlibrary.installed(str(self.root / "ac"))
        self.assertEqual([("Road", "map2lap"), ("Hill", "studio"), ("Pass", "map2lap"), ("Ballad", "songs"), ("Hit", "songs")],
                         [(t["name"], t["group"]) for t in tracks], "without areas and Kunos tracks, which Studio cannot open")
        road, track = tracks[:2]
        outline = track.pop("outline")
        self.assertEqual({"track": "m2l_studio_hill", "name": "Hill", "closed": True, "length_m": 900, "saved": 5, "group": "studio", "replaceable": True}, track)
        self.assertEqual(("built_road", False), (road["track"], road["replaceable"]), "no export takes the place of a build")
        self.assertLessEqual(len(outline), layoutlibrary.OUTLINE)
        self.assertEqual([[0, 0], [999, -999]], [outline[0], outline[-1]])
        self.assertEqual([], layoutlibrary.installed(""), "without an AC folder there is nothing to list")


class SongsTest(unittest.TestCase):
    def test_songs_of_the_user_are_listed_from_their_own_record(self):
        """They have no map settings, so My tracks' list of builds does not know them."""
        with tempfile.TemporaryDirectory() as ac:
            root = Path(ac, "content/tracks/map2lap_music_ballad")
            (root / "data").mkdir(parents=True)
            (root / "data/map2lap_route.txt").write_text("\n0 0\n50 0\n50 80\n")
            rows = [dict(name=root.name, title="Ballad", kind="circuit", built=5., length_m=900., kn5_bytes=3),
                    dict(name=root.name, title="Old ride", kind="highway", built=4., kn5_bytes=3)]
            with patch.object(layoutlibrary.musictrack, "listing", return_value=rows):
                ballad, ride = layoutlibrary.installed(ac)
        self.assertEqual({"track": root.name, "name": "Ballad", "closed": True, "length_m": 900., "saved": 5., "group": "songs",
                          "outline": [[0, 0], [50, 0], [50, 80]], "replaceable": False}, ballad)
        self.assertEqual((True, 0), (ride["closed"], ride["length_m"]), "an old Highway is a loop too")


class LayoutRoutesTest(unittest.TestCase):
    def request(self, method, path, body=b"", own=True):
        handler = object.__new__(server.Handler)
        handler.command, handler.path = method, path
        handler.headers = {"Content-Length": str(len(body))}
        handler._send = lambda *args, **_: args
        handler._own_page = lambda *_: own
        handler.rfile = Mock(read=lambda n: body[:n])
        return handler.do_GET() if method == "GET" else handler.do_POST()

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for change in (patch.object(objectlibrary, "ROOT", temp.name), patch.object(server.settings, "ac_path", return_value="")):
            change.start()
            self.addCleanup(change.stop)

    def test_the_page_saves_lists_opens_and_deletes(self):
        path = "/api/studio/layouts/" + ID
        status, card = self.request("POST", path, upload())
        self.assertEqual((200, "Goldcrest"), (status, card["name"]))
        self.assertEqual((200, {"saved": [card], "installed": []}), self.request("GET", "/api/studio/layouts"))
        status, project = self.request("GET", path)[:2]
        self.assertEqual((200, PLAN), (status, json.loads(project)))
        self.assertEqual((200, {"deleted": True}), self.request("POST", path + "/delete", b"{}"))
        status, missing = self.request("GET", path)
        self.assertEqual(404, status)
        self.assertIn("blueprint", missing["error"])

    def test_other_pages_and_bad_uploads_are_refused(self):
        path = "/api/studio/layouts/" + ID
        self.assertEqual(403, self.request("POST", path, upload(), own=False)[0])
        self.assertEqual(403, self.request("POST", path + "/delete", b"{}", own=False)[0])
        status, refused = self.request("POST", path)
        self.assertEqual(413, status)
        self.assertIn("blueprint", refused["error"])
        self.assertEqual(400, self.request("POST", path, b"{}\n{}")[0])
        with patch.object(layoutlibrary, "save", side_effect=OSError):
            status, body = self.request("POST", path, upload())
        self.assertEqual(500, status)
        self.assertIn("space", body["error"])


if __name__ == "__main__":
    unittest.main()
