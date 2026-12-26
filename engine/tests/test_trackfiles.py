"""Track Studio reads the files of installed tracks, and nothing beside them."""
import http.client
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

ENGINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.abspath(os.path.join(ENGINE, "..", "src")))

import server  # noqa: E402
from app import settings, studioconvert, trackfiles, trackview  # noqa: E402


class TrackFilesTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.ac = folder.name
        root = Path(self.ac, "content", "tracks", "hill")
        (root / "data").mkdir(parents=True)
        (root / "hill.kn5").write_bytes(bytes(range(256)) * 8)
        (root / "data" / "map2lap.json").write_text("{}")
        (root.parent / "secret.txt").write_text("no")

    def test_lists_the_files_and_reads_a_piece(self):
        listed = trackfiles.listing(self.ac, "hill")
        files = {f["path"]: f for f in listed["files"]}
        self.assertEqual(set(files), {"hill.kn5", "data/map2lap.json"})
        self.assertEqual(files["hill.kn5"]["size"], 2048)
        # A line of the old road and the Editor's own recipe stay behind when Studio exports the track.
        root = Path(self.ac, "content", "tracks", "hill")
        for path in ("ai/fast_lane.ai", "data/map2lap_paints/a.json", "extension/ext_config.ini"):
            (root / path).parent.mkdir(parents=True, exist_ok=True)
            (root / path).write_text("x")
        self.assertEqual({f["path"] for f in trackfiles.listing(self.ac, "hill")["files"] if f["handed_on"]},
                         {"hill.kn5", "data/map2lap.json", "extension/ext_config.ini"})
        self.assertEqual(listed["objects"], {})
        file, size = trackfiles.opened(self.ac, "hill", "hill.kn5", files["hill.kn5"]["revision"])
        with file:
            self.assertEqual(size, 2048)
            self.assertEqual(b"".join(trackfiles.blocks(file, 255, 258)), bytes([255, 0, 1]))

    def test_only_links_within_the_track_can_be_handed_on(self):
        root = Path(self.ac, "content/tracks/hill")
        try:
            (root / "inside.ini").symlink_to(Path("data/map2lap.json"))
            (root / "outside.ini").symlink_to(Path("../secret.txt"))
        except OSError:
            self.skipTest("File links require permission on Windows")
        listed = {f["path"] for f in trackfiles.listing(self.ac, "hill")["files"]}
        self.assertIn("inside.ini", listed)
        self.assertNotIn("outside.ini", listed)
        _, known = studioconvert.original(self.ac, {"source": "hill"}, set())
        self.assertEqual(known, listed - {"hill.kn5"})
        copied = Path(self.ac, "copied.ini")
        studioconvert.take(root, "inside.ini", lambda: io.BytesIO(b"{}"), copied)
        self.assertEqual(copied.read_bytes(), b"{}")
        # A link can change after the list was made.
        (root / "inside.ini").unlink()
        (root / "inside.ini").symlink_to(Path("../secret.txt"))
        with self.assertRaisesRegex(ValueError, "original track"):
            studioconvert.take(root, "inside.ini", lambda: io.BytesIO(b"no"), copied)
        self.assertEqual(copied.read_bytes(), b"{}")

    def test_only_model_notices_are_listed_once_without_paths(self):
        root = Path(self.ac, "content/tracks/hill")
        for key, text in (("a"*64, "© Models\n"), ("b"*64, "© Models\n"),
                          ("c"*64, "Model two\r\n"), ("unrelated", "not a package")):
            path = root / "data/map2lap_models/assets" / key / "LICENSE.txt"
            path.parent.mkdir(parents=True)
            path.write_bytes(text.encode("utf-8"))
        (root / "LICENSE.txt").write_text("not a model")
        self.assertEqual(trackfiles.listing(self.ac, "hill")["licenses"], ["© Models\n", "Model two\r\n"])

    def test_refuses_other_folders_and_a_rebuilt_track(self):
        with self.assertRaises(FileNotFoundError):
            trackfiles.opened(self.ac, "hill", "../secret.txt", "x")
        with self.assertRaises(trackview.Unreadable):
            trackfiles.opened(self.ac, "hill", "hill.kn5", "older")
        with self.assertRaises(trackview.NotOurs):
            trackfiles.listing(self.ac, "elsewhere")

    def test_serves_pieces_to_this_computer_only(self):
        httpd = server.Server(("127.0.0.1", 0), server.Handler)
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()

        def get(path, host=None):
            link = http.client.HTTPConnection("127.0.0.1", httpd.server_port)
            link.request("GET", path, headers={"Host": host} if host else {})
            answer = link.getresponse()
            try:
                return answer.status, answer.read()
            finally:
                link.close()

        with mock.patch.object(settings, "ac_path", lambda *_: self.ac):
            status, body = get("/api/studio/track/hill")
            self.assertEqual(status, 200)
            revision = next(f["revision"] for f in json.loads(body)["files"] if f["path"] == "hill.kn5")
            url = f"/api/studio/track/hill/file?path=hill.kn5&r={revision}"
            self.assertEqual(get(url + "&from=255&to=258"), (200, bytes([255, 0, 1])))
            self.assertEqual(get(url + "&from=0&to=9999")[0], 400)
            self.assertEqual(get(url.replace(revision, "older") + "&from=0&to=1")[0], 409)
            self.assertEqual(get("/api/studio/track/hill/file?path=..%2Fsecret.txt&r=x&from=0&to=1")[0], 404)
            self.assertEqual(get("/api/studio/track/hill", "example.org")[0], 403)


if __name__ == "__main__":
    unittest.main()
