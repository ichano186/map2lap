"""tools/test_update.py: its copies of a release differ from the published ones in addresses alone, and its next release is one."""
import io
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "src")]
import test_update  # noqa: E402
from app import assetsync, version  # noqa: E402

FILES = {"Map2Lap/src/server.py": b"import os\r\nPORT = 8800\r\n", "Map2Lap/src/app/version.py": f'x\nLATEST_URL = "{version.LATEST_URL}"\n'.encode(),
         "Map2Lap/src/assets.json": b'{"url":"https://github.com/zabooz/map2lap/releases/download/v0.8.3/assets-2.pack"}', "Map2Lap/start.sh": b"PORT = 8800"}


class TrialArchiveTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def check(self, read):
        self.assertEqual(b"import os\r\nPORT = 8899\r\n", read["Map2Lap/src/server.py"])
        self.assertEqual(b'x\nLATEST_URL = "http://127.0.0.1:7000/latest"\n', read["Map2Lap/src/app/version.py"])
        self.assertEqual(b'{"url":"http://127.0.0.1:7000/v0.8.3/assets-2.pack"}', read["Map2Lap/src/assets.json"])
        self.assertEqual(b"PORT = 8800", read["Map2Lap/start.sh"])

    def test_a_zip_keeps_everything_but_the_addresses(self):
        with zipfile.ZipFile(self.tmp / "a.zip", "w") as z:
            for name, raw in FILES.items():
                z.writestr(name, raw)
        test_update.redirect(self.tmp / "a.zip", self.tmp / "b.zip", 8899, "http://127.0.0.1:7000")
        with zipfile.ZipFile(self.tmp / "b.zip") as z:
            self.check({n: z.read(n) for n in z.namelist()})

    def test_a_tar_keeps_modes_and_links(self):
        with tarfile.open(self.tmp / "a.tar.gz", "w:gz") as tar:
            for name, raw in FILES.items():
                info = tarfile.TarInfo(name)
                info.size, info.mode = len(raw), 0o755 if name.endswith(".sh") else 0o644
                tar.addfile(info, io.BytesIO(raw))
            link = tarfile.TarInfo("Map2Lap/python/bin/python3")
            link.type, link.linkname = tarfile.SYMTYPE, "python3.14"
            tar.addfile(link)
        test_update.redirect(self.tmp / "a.tar.gz", self.tmp / "b.tar.gz", 8899, "http://127.0.0.1:7000")
        with tarfile.open(self.tmp / "b.tar.gz") as tar:
            self.check({m.name: tar.extractfile(m).read() for m in tar if m.isfile()})
            self.assertEqual(0o755, tar.getmember("Map2Lap/start.sh").mode)
            self.assertEqual("python3.14", tar.getmember("Map2Lap/python/bin/python3").linkname)

    def test_an_archive_without_the_address_to_change_stops(self):
        with self.assertRaisesRegex(ValueError, "server.py"):
            test_update.addressed("Map2Lap/src/server.py", b"PORT = 1", 8899, "http://x")

    def test_the_next_release_changes_adds_and_drops_an_asset_in_a_pack_of_its_own(self):
        old = {"format": 1, "packs": {"1": {"url": "http://x/v0.8.3/assets-1.pack", "size": 9}}, "later": list(assetsync.GROUPS), "removed": [], "files": {
            p: {"sha256": c*64, "size": 3, "pack": 1, "at": 3*i, "bytes": 3} for i, (p, c) in enumerate(
                [("assets/a.json", "a"), ("assets/b.json", "b"), ("assets/c.json", "c")])}}
        pack = io.BytesIO()
        wanted = test_update.next_list(old, "0.8.4", "http://x", pack, changed={"assets/a.json": b"other"}, gone="assets/b.json")
        self.assertEqual(["assets/b.json"], wanted["removed"])
        self.assertEqual({"assets/a.json": 2, "assets/c.json": 1, test_update.NEW_ASSET: 2}, {p: e["pack"] for p, e in wanted["files"].items()})
        self.assertEqual(("http://x/v0.8.4/assets-2.pack", len(pack.getvalue())), tuple(wanted["packs"]["2"].values()))
        self.assertEqual(1, old["files"]["assets/a.json"]["pack"])
        assetsync.read_list(test_update.make_assets.text(wanted).encode())


if __name__ == "__main__":
    unittest.main()
