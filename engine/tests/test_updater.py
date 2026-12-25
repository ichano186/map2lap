"""Release downloads are checked completely before installation; failed staging leaves no ready update."""
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import sys
import tarfile
import tempfile
import unittest
from unittest import mock
import urllib.error
import zipfile

sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src"), os.path.dirname(os.path.abspath(__file__))]
from app import assetsync, updater, version  # noqa: E402
from pack_server import serving  # noqa: E402
from test_assetsync import packed  # noqa: E402


def folder(root, *names):
    for n in names:
        os.makedirs(os.path.dirname(os.path.join(root, n)), exist_ok=True)
        open(os.path.join(root, n), "w").close()


class Release(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for key, value in {"DIR": str(self.root / "update"), "NEW": str(self.root / "update/Map2Lap"),
                           "READY": str(self.root / "update/ready"), "ROOT": str(self.root), "state": dict(updater.state)}.items():
            patch = mock.patch.object(updater, key, value)
            patch.start()
            self.addCleanup(patch.stop)

    def package(self, kind, extra=(), missing=False, page_modules=True):
        """A small release archive for kind (ZIP or TAR.GZ), with optional extra/missing files. Pure."""
        stream = io.BytesIO()
        files = [("Map2Lap/src/server.py", b"new server"), *extra]
        if page_modules:
            files.extend(("Map2Lap/src/" + name, b"handler") for name in
                         ("server_editor.py", "server_library.py", "server_roadtools.py"))
        if not missing:
            files.append(("Map2Lap/" + updater.PYTHON, b"python"))
        if kind == "zip":
            with zipfile.ZipFile(stream, "w") as archive:
                for name, data in files:
                    archive.writestr(name, data)
        else:
            with tarfile.open(fileobj=stream, mode="w:gz") as archive:
                for name, data in files:
                    item = tarfile.TarInfo(name)
                    item.size, item.mode = len(data), 0o755
                    archive.addfile(item, io.BytesIO(data))
        return stream.getvalue()

    def fetch(self, raw, kind, **overrides):
        """Download raw as a release response with optionally incorrect metadata."""
        archive = dict(name="release." + kind, url="https://example.invalid/release", size=len(raw),
                       digest="sha256:" + hashlib.sha256(raw).hexdigest())
        archive.update(overrides)
        with mock.patch.object(updater.urllib.request, "urlopen", return_value=io.BytesIO(raw)):
            updater.download({"archive": archive})


class DownloadTest(Release):
    def test_both_formats_become_ready_only_after_complete_extraction(self):
        for kind in ("zip", "tar.gz"):
            with self.subTest(kind=kind):
                raw = self.package(kind)
                self.fetch(raw, kind)
                self.assertEqual(b"new server", Path(updater.NEW, "src/server.py").read_bytes())
                self.assertTrue(Path(updater.READY).is_file())
                self.assertFalse(Path(updater.DIR, "release." + kind).exists())
                self.assertEqual(len(raw), updater.state["done"])

    def test_bad_hash_or_size_removes_staging(self):
        for kind in ("zip", "tar.gz"):
            for metadata in ({"digest": "sha256:wrong"}, {"size": 1}):
                with self.subTest(kind=kind, metadata=metadata):
                    with self.assertRaisesRegex(ValueError, "damaged"):
                        self.fetch(self.package(kind), kind, **metadata)
                    self.assertFalse(Path(updater.DIR).exists())

    def test_missing_runtime_and_broken_archives_are_not_installable(self):
        for kind in ("zip", "tar.gz"):
            for raw in (self.package(kind, missing=True), b"broken archive"):
                with self.subTest(kind=kind, broken=raw == b"broken archive"):
                    with self.assertRaises((ValueError, zipfile.BadZipFile, tarfile.ReadError)):
                        self.fetch(raw, kind)
                    self.assertFalse(Path(updater.DIR).exists())

    def test_release_needs_the_page_handler_modules_before_restart(self):
        for kind in ("zip", "tar.gz"):
            with self.subTest(kind=kind):
                with self.assertRaisesRegex(ValueError, "Map2Lap folder"):
                    self.fetch(self.package(kind, page_modules=False), kind)
                self.assertFalse(Path(updater.READY).exists())

    def test_user_library_is_refused_in_both_formats(self):
        for kind in ("zip", "tar.gz"):
            for name in ("Map2Lap/library/own.png", "Map2Lap/Library/own.png", "Map2Lap/./library/own.png"):
                with self.subTest(kind=kind, name=name):
                    with self.assertRaisesRegex(ValueError, "library"):
                        self.fetch(self.package(kind, [(name, b"must not overwrite")]), kind)
                    self.assertFalse(Path(updater.DIR).exists())

    def test_download_interruption_removes_partial_files_and_old_ready_marker(self):
        Path(updater.NEW).mkdir(parents=True)
        Path(updater.READY).touch()
        response = mock.MagicMock()
        response.__enter__.return_value.read.side_effect = [b"partial", urllib.error.URLError("offline")]
        with mock.patch.object(updater.urllib.request, "urlopen", return_value=response):
            with self.assertRaises(urllib.error.URLError):
                updater.download({"archive": {"name": "release.zip", "url": "https://example.invalid/", "size": 100}})
        self.assertFalse(Path(updater.DIR).exists())


class AssetsTest(Release):
    """An update from 0.8.3 on: the list, the assets, the archive, and only then the mark for the start script."""
    OLD = {"assets/a.json": b"one"*40, "assets/house/b.glb": b"house"*300, "assets/music/m.glb": b"song"*500}
    NEW = {"assets/a.json": b"two"*40, "assets/house/b.glb": b"house"*300, "assets/music/m.glb": b"song"*500, "assets/music/n.glb": b"new"*900,
           "assets/studio/s.bin": b"studio"*100}
    LATER = {"assets/music/m.glb": "songs", "assets/music/n.glb": "songs", "assets/studio/s.bin": "studio"}

    def setUp(self):
        super().setUp()
        patch = mock.patch.object(assetsync, "TRIES", 1)
        patch.start()
        self.addCleanup(patch.stop)
        context = serving({})
        self.server = context.__enter__()
        self.addCleanup(context.__exit__, None, None, None)
        for path, raw in self.OLD.items():
            (self.root / path).parent.mkdir(parents=True, exist_ok=True)
            (self.root / path).write_bytes(raw)
        (self.root / "src").mkdir()
        old, _ = packed(self.OLD, self.LATER, self.server.url("assets-{}.pack"))
        (self.root / assetsync.LIST).write_text(json.dumps(old))
        assetsync.mark(self.root, {"songs", "library", "studio"})
        self.wanted, self.server.files["assets-2.pack"] = packed(self.NEW, self.LATER, self.server.url("assets-{}.pack"), number=2)
        self.list = json.dumps(self.wanted).encode()

    def release(self, kind="zip", inside=None, listed=True, extra=()):
        """The release as version.latest() gives it, on the local server. inside: the list in the archive, when it is another one."""
        raw = self.package(kind, [("Map2Lap/src/assets.json", self.list if inside is None else inside), *extra])
        self.server.files.update({"assets.json": self.list, "release."+kind: raw})
        part = lambda name, data: dict(name=name, url=self.server.url(name), size=len(data), digest="sha256:"+hashlib.sha256(data).hexdigest())
        return {"version": "9.0", "archive": part("release."+kind, raw), "assets": part("assets.json", self.list) if listed else None}

    def staged(self):
        folder = self.root / assetsync.STAGED
        return set(os.listdir(folder)) if folder.is_dir() else set()

    def names(self):
        return [path for path, *_ in self.server.seen]

    def test_the_assets_come_before_the_archive_and_the_mark_comes_last(self):
        for kind in ("zip", "tar.gz"):
            with self.subTest(kind=kind):
                self.server.seen.clear()
                shutil.rmtree(self.root / assetsync.STAGED, ignore_errors=True)
                rel = self.release(kind)
                updater.download(rel)
                self.assertTrue(Path(updater.READY).is_file())
                new = {hashlib.sha256(self.NEW[p]).hexdigest() for p in ("assets/a.json", "assets/music/n.glb", "assets/studio/s.bin")}
                self.assertEqual(new, self.staged())
                self.assertEqual(["assets.json", "release."+kind], [n for n in dict.fromkeys(self.names()) if n != "assets-2.pack"])
                self.assertEqual("release."+kind, self.names()[-1])
                self.assertEqual(b"one"*40, (self.root / "assets/a.json").read_bytes())       # (the old version still runs)
                self.assertEqual(updater.state["total"], updater.state["done"])
                self.assertGreater(updater.state["total"], rel["archive"]["size"])

    def test_no_connection_during_the_assets_keeps_the_finished_pieces(self):
        rel = self.release()
        entry = max(self.wanted["files"].values(), key=lambda e: e["at"])
        real = assetsync._open

        def cut(url, start, end):
            self.server.cut, self.server.cuts = entry["at"]-start+3, 1
            return real(url, start, end)
        with mock.patch.object(assetsync, "_open", cut), self.assertRaises(OSError):
            updater.download(rel)
        self.assertFalse(Path(updater.DIR).exists())
        kept = self.staged()
        self.assertTrue(kept)
        self.server.seen.clear()
        updater.download(rel)
        self.assertTrue(Path(updater.READY).is_file())
        self.assertLess(kept, self.staged())
        self.assertEqual([("assets-2.pack", entry["at"], entry["at"]+entry["bytes"])], [r for r in self.server.seen if r[0] == "assets-2.pack"])

    def test_no_connection_during_the_archive_keeps_the_assets(self):
        rel = self.release()
        archive = self.server.files.pop("release.zip")
        with self.assertRaises(OSError):
            updater.download(rel)
        self.assertFalse(Path(updater.DIR).exists())
        self.assertEqual(3, len(self.staged()))
        self.server.files["release.zip"] = archive
        self.server.seen.clear()
        updater.download(rel)
        self.assertNotIn("assets-2.pack", self.names())
        self.assertTrue(Path(updater.READY).is_file())

    def test_a_list_that_does_not_belong_to_the_archive_is_refused(self):
        for kind in ("zip", "tar.gz"):
            with self.subTest(kind=kind), self.assertRaisesRegex(ValueError, "assets"):
                updater.download(self.release(kind, inside=self.list+b" "))
            self.assertFalse(Path(updater.READY).exists())

    def test_an_archive_with_assets_is_refused(self):
        for kind in ("zip", "tar.gz"):
            for name in ("Map2Lap/assets/a.json", "Map2Lap/Assets/a.json"):
                with self.subTest(kind=kind, name=name), self.assertRaisesRegex(ValueError, "assets"):
                    updater.download(self.release(kind, extra=[(name, b"x")]))
                self.assertFalse(Path(updater.DIR).exists())

    def test_a_release_without_its_list_installs_and_loads_its_assets_at_the_start(self):
        for kind in ("zip", "tar.gz"):
            with self.subTest(kind=kind):
                updater.download(self.release(kind, listed=False))      # (assets.json was forgotten: nobody may be stuck because of it)
                self.assertTrue(Path(updater.READY).is_file())
                self.assertEqual(set(), self.staged())
                with self.assertRaises(ValueError):
                    updater.download(self.release(kind, listed=False, inside=b'{"format": 99}'))
                self.assertFalse(Path(updater.READY).exists())

    def test_the_size_names_what_would_be_loaded_without_reading_the_assets(self):
        rel = self.release()
        want = sum(self.wanted["files"][p]["bytes"] for p in ("assets/a.json", "assets/music/n.glb", "assets/studio/s.bin"))
        with mock.patch.object(assetsync, "missing", side_effect=AssertionError("slow")):
            self.assertEqual({"program": rel["archive"]["size"], "assets": want}, updater.size(rel))
        assetsync.mark(self.root, {"library", "studio"})        # (the song designs are not complete yet)
        self.assertEqual(want+self.wanted["files"]["assets/music/m.glb"]["bytes"], updater.size(rel)["assets"])
        self.assertEqual({"program": 7, "assets": None}, updater.size({"archive": {"size": 7}, "assets": {"url": self.server.url("gone"), "size": 1, "digest": None}}))
        self.assertEqual({"program": None, "assets": None}, updater.size(None))


class LatestTest(unittest.TestCase):
    def test_the_list_of_the_assets_is_part_of_the_newest_release(self):
        name = version.archive_name("9.1")
        files = [dict(name=n, browser_download_url="https://example.invalid/"+n, size=5, digest="sha256:aa") for n in (name, "assets.json", "assets-3.pack")]
        with mock.patch.object(version, "_latest", {}):
            with mock.patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps({"tag_name": "v9.1", "assets": files}).encode())):
                rel = version.latest()
            self.assertEqual({"url": "https://example.invalid/assets.json", "size": 5, "digest": "sha256:aa"},
                             {k: rel["assets"][k] for k in ("url", "size", "digest")})
            with mock.patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps({"tag_name": "v9.1", "assets": files[:1]}).encode())):
                self.assertIsNone(version.latest(fresh=True)["assets"])


class DropOldTest(unittest.TestCase):
    def test_a_release_drops_vendor_once_engine_is_there(self):
        with tempfile.TemporaryDirectory() as d:
            folder(d, updater.PYTHON, "engine/generator.py", "vendor/beamng_earth/server/generator.py")
            self.assertEqual(updater.drop_old(d), ["vendor"])
            self.assertFalse(os.path.exists(os.path.join(d, "vendor")))
            self.assertTrue(os.path.isfile(os.path.join(d, "engine", "generator.py")))

    def test_vendor_stays_without_engine(self):
        with tempfile.TemporaryDirectory() as d:
            folder(d, updater.PYTHON, "vendor/beamng_earth/server/generator.py")
            self.assertEqual(updater.drop_old(d), [])
            self.assertTrue(os.path.isdir(os.path.join(d, "vendor")))

    def test_a_developer_folder_keeps_everything(self):
        with tempfile.TemporaryDirectory() as d:
            folder(d, updater.PYTHON, ".git/HEAD", "engine/generator.py", "vendor/x.py")
            self.assertEqual(updater.drop_old(d), [])
            self.assertTrue(os.path.isdir(os.path.join(d, "vendor")))


if __name__ == "__main__":
    unittest.main()
