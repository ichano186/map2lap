"""Packing the assets: only what a release ships, only what no pack holds yet, and never anything uncommitted."""
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import zlib

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "tools"), str(Path(__file__).parent)]
from app import assetsync
import make_assets
import make_release

URL = "https://example.invalid/v1/assets-{}.pack"


def unpacked(wanted, packs):
    """{path: bytes} of every file of the list from {number: pack bytes}. Pure."""
    out = {}
    for path, e in wanted["files"].items():
        raw = packs[e["pack"]][e["at"]:e["at"]+e["bytes"]]
        out[path] = zlib.decompress(raw) if e.get("zip") else raw
    return out


class PackTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def files(self, content):
        for path, raw in content.items():
            (self.root / path).parent.mkdir(parents=True, exist_ok=True)
            (self.root / path).write_bytes(raw)
        return {path: self.root / path for path in content}

    def pack(self, old, content, number=1):
        stream = io.BytesIO()
        wanted, fresh = make_assets.pack(old, self.files(content), number, URL.format(number), stream)
        assetsync.read_list(make_assets.text(wanted).encode())
        return wanted, fresh, stream.getvalue()

    ONE = {"assets/builtin-objects.json": b"{}"*500, "assets/music/world.glb": b"mesh"*900, "assets/library/objects/a/LICENSE": b"same"*20,
           "assets/library/objects/b/LICENSE": b"same"*20, "assets/house/photo.jpg": bytes(hashlib.sha256(b"noise").digest())*3}

    def test_every_piece_unpacks_to_its_file_and_equal_files_share_one(self):
        wanted, fresh, raw = self.pack(None, self.ONE)
        self.assertEqual(self.ONE, unpacked(wanted, {1: raw}))
        self.assertEqual(4, len(fresh))
        a, b = (wanted["files"][f"assets/library/objects/{n}/LICENSE"] for n in "ab")
        self.assertEqual(a["at"], b["at"])
        self.assertEqual(len(raw), wanted["packs"]["1"]["size"])
        self.assertEqual([], wanted["removed"])

    def test_the_groups_lie_one_after_the_other_so_that_each_loads_in_few_ranges(self):
        wanted, _, _ = self.pack(None, self.ONE)
        order = sorted(wanted["files"], key=lambda p: wanted["files"][p]["at"])
        groups = [wanted["files"][p].get("later") for p in order]
        self.assertEqual([None, None, "songs", "library", "library"], groups)

    def test_only_new_content_goes_into_the_next_pack(self):
        first, _, raw1 = self.pack(None, self.ONE)
        same, fresh, raw = self.pack(first, self.ONE, 2)
        self.assertEqual(([], b""), (fresh, raw))
        self.assertEqual(first, same)
        changed = {**self.ONE, "assets/music/world.glb": b"other"*900}
        second, fresh, raw2 = self.pack(first, changed, 2)
        self.assertEqual(["assets/music/world.glb"], fresh)
        self.assertEqual(changed, unpacked(second, {1: raw1, 2: raw2}))
        self.assertEqual(first["packs"]["1"], second["packs"]["1"])

    def test_a_file_that_went_is_removed_until_it_comes_back(self):
        first, _, _ = self.pack(None, self.ONE)
        less = {k: v for k, v in self.ONE.items() if k != "assets/music/world.glb"}
        second, _, _ = self.pack(first, less, 2)
        self.assertEqual(["assets/music/world.glb"], second["removed"])
        third, _, _ = self.pack(second, less, 3)
        self.assertEqual(["assets/music/world.glb"], third["removed"])
        back, fresh, _ = self.pack(third, self.ONE, 3)
        self.assertEqual([], back["removed"])
        self.assertEqual(["assets/music/world.glb"], fresh)

    def test_a_pack_that_github_refuses_stops(self):
        with mock.patch.object(make_assets, "LIMIT", 100), self.assertRaisesRegex(SystemExit, "GiB"):
            self.pack(None, self.ONE)

    def test_the_list_has_one_line_per_asset_and_reads_back(self):
        wanted, _, _ = self.pack(None, self.ONE)
        text = make_assets.text(wanted)
        self.assertEqual(wanted, json.loads(text))
        self.assertEqual(1, sum("assets/music/world.glb" in line for line in text.splitlines()))
        self.assertNotIn("\r", text)

    def test_the_folder_is_compared_with_the_list(self):
        wanted, _, _ = self.pack(None, self.ONE)
        files = self.files(self.ONE)
        self.assertEqual([], make_assets.check(wanted, files))
        (self.root / "assets/music/world.glb").write_bytes(b"changed")
        new = self.files({"assets/new.glb": b"new"})
        self.assertEqual(["assets/music/world.glb", "assets/new.glb"], [p for p, _ in make_assets.check(wanted, {**files, **new})])
        self.assertEqual([], make_assets.check(wanted, {k: v for k, v in files.items() if k.endswith("LICENSE")}))


class SourceTest(unittest.TestCase):
    def test_groups_what_map_tracks_need_comes_first_and_an_unknown_asset_too(self):
        for path, group in {"assets/music/designs.json": None, "assets/music/objects.json": None, "assets/music/amalfi.glb": "songs",
                            "assets/music/neoncity/layout.json": "songs", "assets/music/songs/Jupiter/track.json": "songs",
                            "assets/textures/Grass005/Grass005_2K-JPG_Color.jpg": None,
                            "assets/textures/Plaster001/Plaster001_2K-JPG_NormalDX.jpg": "songs",
                            "assets/textures/marble_cliff_02/marble_cliff_02_2K-JPG_Color.jpg": "songs",
                            "assets/library/objects/a/asset.json": "library", "assets/studio/shared-1a.bin": "studio",
                            "assets/alpine-trees/alpine_fir.glb": "songs", "assets/house-roofs/x.glb": None, "assets/something-new/x.glb": None}.items():
            with self.subTest(path=path):
                self.assertEqual(group, make_assets.group(path))

    def test_nothing_private_or_unfinished_goes_into_a_pack(self):
        names = ["src/server.py", "assets/a.json", "assets/garage/E30.blend", "assets/music/synth_demo.ogg", "assets/music/songs/Own/track.json",
                 "assets/music/songs/Own/playback.ogg", "assets/music/songs/Jupiter/playback.ogg", "assets/music/songs/Jupiter/track.json"]
        with tempfile.TemporaryDirectory() as tmp:
            for name in names:
                Path(tmp, name).parent.mkdir(parents=True, exist_ok=True)
                Path(tmp, name).write_bytes(b"x")
            result = mock.Mock(stdout="\0".join(names).encode()+b"\0")
            with mock.patch.object(make_release, "HERE", tmp), mock.patch.object(make_release.subprocess, "run", return_value=result), \
                 mock.patch.object(make_release, "textures", return_value=[]), mock.patch.object(make_release, "library", return_value=[]), \
                 mock.patch.object(make_release, "studio_packs", return_value=[]):
                self.assertEqual(["assets/a.json", "assets/music/songs/Jupiter/playback.ogg", "assets/music/songs/Jupiter/track.json"],
                                 sorted(make_assets.sources()))

    def test_an_uncommitted_file_stops_with_its_name(self):
        clean = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}     # (in a commit hook they name the real repository)
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, clean, clear=True):
            def git(*args):
                subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.hooksPath=/dev/null", *args],
                               cwd=tmp, check=True, capture_output=True)
            Path(tmp, "assets").mkdir()
            for name in ("a", "b"):
                Path(tmp, "assets", name+".glb").write_bytes(b"x")
            git("init")
            git("add", "-A")
            git("commit", "-m", "x")
            files = {"assets/a.glb": None, "assets/b.glb": None}
            make_assets.require_committed(files, tmp)
            Path(tmp, "assets/b.glb").write_bytes(b"changed")
            Path(tmp, "assets/new.glb").write_bytes(b"new")
            Path(tmp, "assets/other.glb").write_bytes(b"not shipped")
            with self.assertRaises(SystemExit) as stop:
                make_assets.require_committed({**files, "assets/new.glb": None}, tmp)
            self.assertIn("assets/b.glb", str(stop.exception))
            self.assertIn("assets/new.glb", str(stop.exception))
            self.assertNotIn("other", str(stop.exception))
            # A committed file that is gone here would leave the next list without a word.
            git("add", "-A")
            git("commit", "-m", "y")
            Path(tmp, "assets/a.glb").unlink()
            with self.assertRaisesRegex(SystemExit, "assets/a.glb"):
                make_assets.require_committed({"assets/b.glb": None}, tmp)


if __name__ == "__main__":
    unittest.main()
