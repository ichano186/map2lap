"""The archives hold the code alone, with the committed list of assets that belongs to it."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest import mock
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "tools"), str(Path(__file__).parent)]
from app import assetsync, version
import make_assets
import make_release

PAGE = 'x={models:["world-alpine-1a.bin","shared-3c.bin","parts-4d.bin"],index:"index-5e.json",texts:"studio-texts-6f.json"}'
TEXTS = json.dumps({"version": version.VERSION, "trackVersion": version.TRACK_VERSION}).encode()
ASSETS = {"assets/builtin-objects.json": b"{}", "assets/music/world.glb": b"mesh"*50,
          **{"assets/studio/"+n: n.encode() for n in ("world-alpine-1a.bin", "shared-3c.bin", "parts-4d.bin", "picture-7g.webp")},
          "assets/studio/index-5e.json": b'{"sheets":{"wood":"picture-7g.webp"}}',
          "assets/textures/Grass005/Grass005_2K-JPG_Color.jpg": b"jpg", "assets/library/objects/a/asset.json": b"{}"}


class ArchiveTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        clean = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}     # (in a commit hook they name the real repository)
        env = mock.patch.dict(os.environ, clean, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.write({"src/server.py": b"server", "src/web/chunk-a.js": PAGE.encode(), "src/web/studio-texts-6f.json": TEXTS, "start.sh": b"#!/bin/sh\n", "Start Map2Lap.bat": b"@echo off\r\n",
                    ".gitignore": b"dist/\nassets/textures/\nassets/library/\nassets/studio/\nsrc/assets.installed\n", **ASSETS})
        files = {p: self.root / p for p in ASSETS}
        wanted, _ = make_assets.pack(None, files, 1, "https://example.invalid/assets-1.pack", io.BytesIO())
        self.write({assetsync.LIST: make_assets.text(wanted).encode()})
        self.git("init")
        self.commit()
        pbs = self.root / "dist/pbs.tar.gz"
        self.write({"dist/bin/python3": b"python"})
        with tarfile.open(pbs, "w:gz") as tar:
            tar.add(self.root / "dist/bin/python3", "python/bin/python3")
        for obj, name, value in ((make_release, "HERE", str(self.root)), (make_release, "DIST", str(self.root / "dist")),
                                 (make_release, "check_weather_worker", lambda: None), (make_release, "check_music_worker", lambda: None),
                                 (make_release, "check_acplugin", lambda: None), (make_release, "pip_install", lambda *a: None),
                                 (make_release, "fetch", lambda *a: str(pbs)), (make_release, "PBS_SHA256", {make_release.PY_VERSION: ""}),
                                 (make_release, "embedded_python", lambda dst: self.write({"dist/Map2Lap/python/python.exe": b"python"}))):
            patch = mock.patch.object(obj, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def write(self, files):
        for path, raw in files.items():
            (self.root / path).parent.mkdir(parents=True, exist_ok=True)
            (self.root / path).write_bytes(raw)

    def git(self, *args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.hooksPath=/dev/null", "-c", "core.autocrlf=false", *args],
                       cwd=self.root, check=True, capture_output=True)

    def commit(self):
        self.git("add", "-A")
        self.git("commit", "-m", "x", "--allow-empty")

    def build(self, system):
        """{name: bytes} of the finished archive, folders with None."""
        if system == "win":
            make_release.build_win()
            with zipfile.ZipFile(next((self.root / "dist").glob("*-win64.zip"))) as z:
                return {i.filename: None if i.is_dir() else z.read(i) for i in z.infolist()}
        make_release.build_linux()
        with tarfile.open(next((self.root / "dist").glob("*-linux-x64.tar.gz"))) as t:
            return {m.name: t.extractfile(m).read() if m.isfile() else None for m in t.getmembers()}

    def test_neither_archive_has_assets_and_both_have_the_list_with_an_empty_mark(self):
        for system in ("win", "linux"):
            with self.subTest(system=system):
                names = self.build(system)
                self.assertEqual([], [n for n in names if n.strip("/").casefold().startswith("map2lap/assets")])
                self.assertEqual((self.root / assetsync.LIST).read_bytes(), names["Map2Lap/"+assetsync.LIST])
                self.assertEqual(b"", names["Map2Lap/"+assetsync.DONE])
                self.assertEqual(b"server", names["Map2Lap/src/server.py"])

    def test_only_tracked_release_files_reach_users(self):
        self.write({"requirements-dev.txt": b"debug-tools", "third_party/librain/PORT.md": b"archived experiment",
                    "requirements.txt": b"runtime"})
        self.commit()
        self.write({"private.txt": b"local", "src/local-config.txt": b"local"})
        for system in ("win", "linux"):
            with self.subTest(system=system):
                names = self.build(system)
                self.assertIn("Map2Lap/requirements.txt", names)
                self.assertEqual([], [n for n in names if n.endswith(("requirements-dev.txt", "PORT.md",
                                                                       "private.txt", "local-config.txt"))])

    def test_a_machine_without_textures_library_and_studio_files_can_pack(self):
        for folder in ("textures", "library", "studio"):
            for file in sorted((self.root / "assets" / folder).rglob("*"), reverse=True):
                file.unlink() if file.is_file() else file.rmdir()
            (self.root / "assets" / folder).rmdir()
        self.assertIn("Map2Lap/src/server.py", self.build("win"))

    def assertStops(self, *words):
        for system in ("win", "linux"):
            with self.assertRaises(SystemExit) as stop:
                self.build(system)
            for word in ("make_assets.py", *words):
                self.assertIn(word, str(stop.exception))

    def test_a_changed_asset_stops(self):
        self.write({"assets/music/world.glb": b"other"})
        self.commit()
        self.assertStops("assets/music/world.glb")

    def test_an_asset_that_the_list_lacks_stops(self):
        self.write({"assets/new.glb": b"new"})
        self.commit()
        self.assertStops("assets/new.glb")

    def test_a_list_that_is_not_committed_stops(self):
        path = self.root / assetsync.LIST
        path.write_bytes(path.read_bytes()+b"\n")
        self.assertStops("commit")

    def test_a_page_of_another_build_stops(self):
        self.write({"src/web/chunk-a.js": PAGE.replace("shared-3c", "shared-9z").encode()})
        for name in ("textures", "library"):
            self.assertTrue((self.root / "assets" / name).is_dir())
        self.commit()
        self.assertStops("shared-9z.bin")

    def test_a_page_built_before_the_version_changed_stops(self):
        for texts in (TEXTS.replace(version.VERSION.encode(), b"0.0.1"), None):
            path = self.root / "src/web/studio-texts-6f.json"
            path.write_bytes(texts) if texts else path.unlink()
            self.commit()
            for system in ("win", "linux"):
                with self.assertRaisesRegex(SystemExit, "bun run build"):
                    self.build(system)

    def test_an_archive_that_grew_too_large_stops(self):
        with mock.patch.object(make_release, "LARGEST", 10):
            for system in ("win", "linux"):
                with self.assertRaisesRegex(SystemExit, "MB"):
                    self.build(system)


if __name__ == "__main__":
    unittest.main()
