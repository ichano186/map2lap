"""Assets apart from the code: the list, what is missing, fetching pieces out of packs and moving them into place."""
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest import mock
import zlib

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src"))
from app import assetsync, updater  # noqa: E402
from pack_server import serving  # noqa: E402

PACK = "https://example.invalid/assets-{}.pack"


def packed(files, later=None, url=PACK, number=1, gap=0):
    """(list, pack bytes) for files {path: bytes}: equal content once, every second piece packed with zlib. later: {path: group}."""
    pack, places, entries = bytearray(), {}, {}
    for i, (path, raw) in enumerate(sorted(files.items())):
        sha = hashlib.sha256(raw).hexdigest()
        if sha not in places:
            data = zlib.compress(raw) if i % 2 else raw
            places[sha] = dict(pack=number, at=len(pack), bytes=len(data), **({"zip": True} if i % 2 else {}))
            pack += data + b"\0"*gap
        entries[path] = dict(sha256=sha, size=len(raw), **places[sha], **({"later": later[path]} if path in (later or {}) else {}))
    wanted = {"format": 1, "packs": {str(number): {"url": url.format(number), "size": len(pack)}},
              "later": ["songs", "library", "studio"], "removed": [], "files": entries}
    return wanted, bytes(pack)


class Folder(unittest.TestCase):
    FILES = {"assets/a.json": b"alpha"*50, "assets/house/b.glb": b"beta"*900, "assets/house/c.glb": bytes(range(256))*40,
             "assets/music/one.glb": b"song"*700, "assets/music/two.glb": b"second"*600, "assets/studio/p.webp": b"picture"*30}
    LATER = {"assets/music/one.glb": "songs", "assets/music/two.glb": "songs", "assets/studio/p.webp": "studio"}

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "src").mkdir()

    def install(self, wanted):
        """The list as a release's archive brings it: with an empty mark."""
        (self.root / assetsync.LIST).write_text(json.dumps(wanted))
        (self.root / assetsync.DONE).write_bytes(b"")

    def write(self, files):
        for path, raw in files.items():
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(raw)

    def stage(self, files):
        (self.root / assetsync.STAGED).mkdir(exist_ok=True)
        for raw in files.values():
            (self.root / assetsync.STAGED / hashlib.sha256(raw).hexdigest()).write_bytes(raw)

    def assertFiles(self, files):
        for path, raw in files.items():
            self.assertEqual(raw, (self.root / path).read_bytes(), path)


class ListTest(Folder):
    def test_a_list_survives_the_round_trip(self):
        wanted, _ = packed(self.FILES, self.LATER)
        self.assertEqual(wanted, assetsync.read_list(json.dumps(wanted).encode()))

    def test_lists_that_do_not_fit_are_refused(self):
        def broken(change):
            wanted, _ = packed(self.FILES, self.LATER)
            change(wanted)
            return json.dumps(wanted).encode()
        entry = packed(self.FILES)[0]["files"]["assets/a.json"]
        for name in ("../x", "/x", "C:\\x", "library/x", "assets/../src/server.py", "assets//x", "assets\\x", "assets/c:x", "assets/", "Assets/x"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                assetsync.read_list(broken(lambda w: w["files"].update({name: entry})))
            with self.subTest(removed=name), self.assertRaises(ValueError):
                assetsync.read_list(broken(lambda w: w["removed"].append(name)))
        for change in (lambda w: w.update(format=2), lambda w: w["files"]["assets/a.json"].update(at=10**9),
                       lambda w: w["files"]["assets/a.json"].update(at=-1), lambda w: w["files"]["assets/a.json"].update(pack=7),
                       lambda w: w["files"]["assets/a.json"].update(sha256="../../x"), lambda w: w["files"]["assets/a.json"].update(later="other"),
                       lambda w: w["removed"].append("assets/a.json"), lambda w: w.pop("files")):
            with self.assertRaises(ValueError):
                assetsync.read_list(broken(change))
        with self.assertRaises(ValueError):
            assetsync.read_list(b"not json")


class CompareTest(Folder):
    def test_new_changed_equal_and_unknown_files(self):
        wanted, _ = packed(self.FILES)
        self.write({**self.FILES, "assets/own.txt": b"mine"})
        self.assertEqual([], assetsync.missing(wanted, self.root))
        (self.root / "assets/a.json").unlink()
        (self.root / "assets/house/b.glb").write_bytes(b"BETA"*900)         # (same length, other content)
        (self.root / "assets/house/c.glb").write_bytes(b"short")
        self.assertEqual(["assets/a.json", "assets/house/b.glb", "assets/house/c.glb"], assetsync.missing(wanted, self.root))

    def test_quick_finds_a_deleted_file_and_leaves_a_changed_one_alone(self):
        wanted, _ = packed(self.FILES)
        self.write(self.FILES)
        (self.root / "assets/a.json").unlink()
        (self.root / "assets/house/b.glb").write_bytes(b"my own")
        self.assertEqual(["assets/a.json"], assetsync.missing(wanted, self.root, quick=True))

    def test_the_files_for_the_start_and_the_groups_after_it(self):
        wanted, _ = packed(self.FILES, self.LATER)
        self.assertEqual(["assets/a.json", "assets/house/b.glb", "assets/house/c.glb"], assetsync.paths(wanted))
        self.assertEqual(["assets/music/one.glb", "assets/music/two.glb"], assetsync.paths(wanted, "songs"))
        self.assertEqual([], assetsync.paths(wanted, "library"))


class PlaceTest(Folder):
    def test_new_and_changed_files_move_in_and_unknown_ones_stay(self):
        wanted, _ = packed(self.FILES)
        self.write({"assets/a.json": b"old", "assets/own.txt": b"mine"})
        self.stage(self.FILES)
        self.assertEqual([], assetsync.place(wanted, self.root, list(self.FILES)))
        self.assertFiles({**self.FILES, "assets/own.txt": b"mine"})
        self.assertEqual([], os.listdir(self.root / assetsync.STAGED))

    def test_removed_paths_go_with_their_empty_folders_and_nothing_else(self):
        wanted, _ = packed(self.FILES)
        wanted["removed"] = ["assets/library/old/asset.json", "assets/house/old.glb", "assets/never.glb"]
        self.write({**self.FILES, "assets/library/old/asset.json": b"x", "assets/house/old.glb": b"x", "assets/house/own.glb": b"mine"})
        assetsync.drop_removed(wanted, self.root)
        self.assertFalse((self.root / "assets/library").exists())
        self.assertFalse((self.root / "assets/house/old.glb").exists())
        self.assertFiles({**self.FILES, "assets/house/own.glb": b"mine"})

    def test_equal_content_reaches_every_path_also_after_an_interruption(self):
        files = {f"assets/copy{i}/LICENSE.txt": b"the same licence" for i in range(3)}
        for stop_after in (1, 2):
            with self.subTest(stop_after=stop_after):
                wanted, _ = packed(files)
                for path in files:
                    (self.root / path).unlink(missing_ok=True)
                self.stage(files)
                self.stop_after(stop_after, lambda: assetsync.place(wanted, self.root, assetsync.missing(wanted, self.root)))
                self.assertEqual(3-stop_after, len(assetsync.missing(wanted, self.root)))
                self.assertEqual([], assetsync.place(wanted, self.root, assetsync.missing(wanted, self.root)))
                self.assertFiles(files)

    def stop_after(self, count, run):
        """Run until `count` files have reached assets/, then fail like a program that ends there."""
        real, moved = os.replace, []

        def replace(src, dst):
            if len(moved) == count:
                raise KeyboardInterrupt
            real(src, dst)
            if "assets-new" not in str(dst):
                moved.append(dst)
        with mock.patch.object(assetsync.os, "replace", replace), self.assertRaises(KeyboardInterrupt):
            run()

    def test_an_interruption_after_each_move_ends_in_the_same_state(self):
        wanted, _ = packed(self.FILES)
        for count in range(len(self.FILES)):
            with self.subTest(count=count):
                for path in self.FILES:
                    (self.root / path).unlink(missing_ok=True)
                self.stage(self.FILES)
                self.stop_after(count, lambda: assetsync.place(wanted, self.root, assetsync.missing(wanted, self.root)))
                assetsync.place(wanted, self.root, assetsync.missing(wanted, self.root))
                self.assertFiles(self.FILES)
                self.assertEqual([], [p for p in (self.root / "assets").rglob("*") if p.is_file() and str(p.relative_to(self.root)).replace(os.sep, "/") not in self.FILES])

    def test_a_piece_that_is_not_there_is_returned(self):
        wanted, _ = packed(self.FILES)
        self.stage({k: v for k, v in self.FILES.items() if k != "assets/a.json"})
        self.assertEqual(["assets/a.json"], assetsync.place(wanted, self.root, list(self.FILES)))

    def test_a_locked_file_is_retried_and_then_named(self):
        wanted, _ = packed({"assets/a.json": b"new"})
        real, tries = os.replace, []

        def busy(src, dst):
            tries.append(dst)
            if len(tries) < 3:
                raise PermissionError(13, "in use")
            real(src, dst)
        self.stage({"x": b"new"})
        with mock.patch.object(assetsync.os, "replace", busy), mock.patch.object(assetsync.time, "sleep"):
            self.assertEqual([], assetsync.place(wanted, self.root, ["assets/a.json"]))
        self.write({"assets/a.json": b"old"})
        self.stage({"x": b"new"})
        with mock.patch.object(assetsync.os, "replace", side_effect=PermissionError(13, "in use")), \
             mock.patch.object(assetsync, "LOCKED_S", 0.05):
            with self.assertRaisesRegex(OSError, "a.json"):
                assetsync.place(wanted, self.root, ["assets/a.json"])

    def test_tidy_drops_pieces_of_another_version_and_place_does_not(self):
        wanted, _ = packed(self.FILES)
        self.stage({**self.FILES, "next": b"piece of the next version"})
        (self.root / assetsync.STAGED / "half.part").write_bytes(b"half")
        assetsync.place(wanted, self.root, ["assets/a.json"])
        self.assertEqual(len(self.FILES)+1, len(os.listdir(self.root / assetsync.STAGED)))
        assetsync.tidy(wanted, self.root)
        self.assertEqual({e["sha256"] for p, e in wanted["files"].items() if p != "assets/a.json"},
                         set(os.listdir(self.root / assetsync.STAGED)))


class MarkTest(Folder):
    def test_the_mark_holds_only_for_its_own_list(self):
        wanted, _ = packed(self.FILES, self.LATER)
        self.install(wanted)
        self.assertIsNone(assetsync.installed(self.root))
        assetsync.mark(self.root, ())
        self.assertEqual(set(), assetsync.installed(self.root))
        assetsync.mark(self.root, {"songs"})
        self.assertEqual({"songs"}, assetsync.installed(self.root))
        (self.root / assetsync.LIST).write_text(json.dumps({**wanted, "removed": ["assets/x"]}))
        self.assertIsNone(assetsync.installed(self.root))
        self.install(wanted)            # (a release unpacked by hand over it brings an empty mark)
        self.assertIsNone(assetsync.installed(self.root))

    def test_ready_reads_the_mark_and_a_git_checkout_is_always_ready(self):
        self.install(packed(self.FILES, self.LATER)[0])
        self.assertTrue(assetsync.ready("songs", self.root))        # (no bundled Python: a Git checkout)
        with mock.patch.object(updater, "possible", return_value=True), mock.patch.object(assetsync, "_ready", set()), \
             mock.patch.object(assetsync, "hurry", []):
            with self.assertRaisesRegex(assetsync.NotReady, "Song designs are still loading"):
                assetsync.need("songs", self.root)
            self.assertEqual(["songs"], assetsync.hurry)
            assetsync.mark(self.root, {"songs"})
            assetsync.need("songs", self.root)
            self.assertFalse(assetsync.ready("studio", self.root))
            with mock.patch.dict(assetsync.state, group="studio", done=45, total=100):
                with self.assertRaisesRegex(assetsync.NotReady, r"Track Studio is still loading \(45 %\)"):
                    assetsync.need("studio", self.root)


class FetchTest(Folder):
    def serve(self, files=None, later=None, **kw):
        context = serving({})
        server = context.__enter__()
        self.addCleanup(context.__exit__, None, None, None)
        wanted, pack = packed(files or self.FILES, later, server.url("assets-{}.pack"), **kw)
        server.files["assets-1.pack"] = pack
        return server, wanted, pack

    def staged(self):
        folder = self.root / assetsync.STAGED
        return {name: (folder / name).read_bytes() for name in (os.listdir(folder) if folder.is_dir() else ())}

    def assertStaged(self, files):
        self.assertEqual({hashlib.sha256(raw).hexdigest(): raw for raw in files.values()}, self.staged())

    def test_neighbours_come_in_one_range_and_every_piece_is_checked(self):
        server, wanted, pack = self.serve()
        seen = []
        assetsync.fetch(wanted, list(self.FILES), self.root, lambda done, total: seen.append((done, total)))
        self.assertStaged(self.FILES)
        self.assertEqual([("assets-1.pack", 0, len(pack))], server.seen)
        self.assertEqual((len(pack), len(pack)), seen[-1])
        self.assertEqual(sorted(seen), seen)

    def test_a_large_gap_splits_the_ranges_and_a_small_one_does_not(self):
        server, wanted, _ = self.serve(gap=100)
        two = ["assets/a.json", "assets/house/c.glb"]
        assetsync.fetch(wanted, two, self.root)
        self.assertEqual(1, len(server.seen))
        server.seen.clear()
        with mock.patch.object(assetsync, "GAP", 50):
            assetsync.fetch(wanted, ["assets/house/b.glb", "assets/music/two.glb"], self.root)
        self.assertEqual(2, len(server.seen))

    def test_equal_content_is_fetched_once(self):
        files = {f"assets/copy{i}/LICENSE.txt": b"the same licence" for i in range(3)}
        server, wanted, pack = self.serve(files)
        assetsync.fetch(wanted, list(files), self.root)
        self.assertEqual(1, len(self.staged()))
        self.assertEqual([("assets-1.pack", 0, len(pack))], server.seen)

    def test_a_cut_connection_keeps_finished_pieces_and_asks_for_the_rest(self):
        server, wanted, pack = self.serve()
        places = sorted(wanted["files"].values(), key=lambda e: e["at"])
        server.cut, server.cuts = places[2]["at"]+5, 1
        with mock.patch.object(assetsync, "TRIES", 1), self.assertRaises(OSError):
            assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertEqual({p["sha256"] for p in places[:2]}, set(self.staged()))
        server.seen.clear()
        assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertEqual([("assets-1.pack", places[2]["at"], len(pack))], server.seen)
        self.assertStaged(self.FILES)

    def test_a_connection_that_breaks_while_it_makes_progress_goes_on_by_itself(self):
        server, wanted, _ = self.serve()
        server.cut, server.cuts = 6000, 3
        with mock.patch.object(assetsync.time, "sleep"):
            assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertStaged(self.FILES)

    def test_a_damaged_piece_is_fetched_once_more_then_named(self):
        server, wanted, _ = self.serve()
        at = wanted["files"]["assets/house/c.glb"]["at"]
        server.wrong["assets-1.pack"] = [at+3]
        assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertStaged(self.FILES)
        self.assertEqual(2, len(server.seen))
        for raw in self.staged():
            (self.root / assetsync.STAGED / raw).unlink()
        server.wrong["assets-1.pack"] = [at+3, at+3]
        with self.assertRaisesRegex(ValueError, "assets/house/c.glb"):
            assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertNotIn(wanted["files"]["assets/house/c.glb"]["sha256"], self.staged())

    def test_a_server_without_ranges_still_gives_the_right_bytes(self):
        server, wanted, _ = self.serve()
        server.whole = True
        assetsync.fetch(wanted, ["assets/house/c.glb", "assets/music/two.glb"], self.root)
        self.assertStaged({k: self.FILES[k] for k in ("assets/house/c.glb", "assets/music/two.glb")})

    def test_a_pack_in_the_folder_is_used_without_a_request(self):
        server, wanted, pack = self.serve()
        (self.root / "assets-1.pack").write_bytes(pack)
        assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertEqual([], server.seen)
        self.assertStaged(self.FILES)

    def test_a_damaged_or_half_pack_in_the_folder_falls_back_to_the_network(self):
        server, wanted, pack = self.serve()
        entry = wanted["files"]["assets/house/c.glb"]
        for local in (pack[:entry["at"]+4], pack[:entry["at"]]+b"\xff"*8+pack[entry["at"]+8:]):
            with self.subTest(size=len(local)):
                for name in self.staged():
                    (self.root / assetsync.STAGED / name).unlink()
                server.seen.clear()
                (self.root / "assets-1.pack").write_bytes(local)
                assetsync.fetch(wanted, list(self.FILES), self.root)
                self.assertStaged(self.FILES)
                self.assertTrue(server.seen)
                self.assertGreaterEqual(server.seen[0][1], entry["at"])

    def test_too_little_space_is_reported_before_the_first_request(self):
        server, wanted, _ = self.serve()
        with mock.patch.object(assetsync.shutil, "disk_usage", return_value=mock.Mock(free=1000)):
            with self.assertRaisesRegex(OSError, "space"):
                assetsync.fetch(wanted, list(self.FILES), self.root)
        self.assertEqual([], server.seen)

    def test_stop_ends_after_the_current_piece_and_keeps_it(self):
        server, wanted, _ = self.serve()
        stop = threading.Event()
        assetsync.fetch(wanted, list(self.FILES), self.root, lambda done, total: done and stop.set(), stop)
        self.assertTrue(0 < len(self.staged()) < len(self.FILES))
        for name, raw in self.staged().items():
            self.assertEqual(name, hashlib.sha256(raw).hexdigest())

    def test_an_unknown_pack_address_says_so(self):
        server, wanted, _ = self.serve()
        server.files.clear()
        with mock.patch.object(assetsync, "TRIES", 1), self.assertRaises(OSError):
            assetsync.fetch(wanted, ["assets/a.json"], self.root)


if __name__ == "__main__":
    unittest.main()
