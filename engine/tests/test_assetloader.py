"""The groups that follow while Map2Lap is in use: song designs, library, Track Studio."""
import os
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest import mock

sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src"), os.path.dirname(os.path.abspath(__file__))]
from app import assetloader, assetsync, updater  # noqa: E402
from pack_server import serving  # noqa: E402
from test_assetsync import Folder, packed  # noqa: E402


class LoaderTest(Folder):
    FILES = {**Folder.FILES, "assets/library/objects/a/asset.json": b"{}"*40}
    LATER = {**Folder.LATER, "assets/library/objects/a/asset.json": "library"}

    def setUp(self):
        super().setUp()
        for obj, name, value in ((updater, "possible", lambda root=None: True), (assetsync, "_ready", set()), (assetsync, "TRIES", 1),
                                 (assetsync, "hurry", []), (assetloader, "RETRY_S", .2),
                                 (assetsync, "state", {"group": None, "done": 0, "total": 0, "error": None})):
            patch = mock.patch.object(obj, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        context = serving({})
        self.server = context.__enter__()
        self.addCleanup(context.__exit__, None, None, None)
        self.wanted, self.server.files["assets-1.pack"] = packed(self.FILES, self.LATER, self.server.url("assets-{}.pack"))
        self.install(self.wanted)
        self.write({p: raw for p, raw in self.FILES.items() if p not in self.LATER})
        assetsync.mark(self.root, ())
        self.addCleanup(assetloader.pause)

    def wait(self, seconds=5):
        end = time.monotonic()+seconds
        while assetloader.busy() and time.monotonic() < end:
            time.sleep(.02)
        self.assertFalse(assetloader.busy())

    def test_all_groups_arrive_one_after_the_other(self):
        assetloader.start(self.root)
        self.wait()
        self.assertFiles(self.FILES)
        self.assertEqual({"songs", "library", "studio"}, assetsync.installed(self.root))
        view = assetloader.view(self.root)
        self.assertTrue(all(g["ready"] for g in view["groups"].values()))
        self.assertFalse((self.root / assetsync.STAGED).exists())

    def test_a_changed_file_of_an_older_version_is_replaced_before_its_group_counts(self):
        self.write({"assets/music/one.glb": b"old song"})
        assetloader.start(self.root)
        self.wait()
        self.assertFiles(self.FILES)

    def test_a_complete_folder_asks_for_nothing(self):
        self.write(self.FILES)
        assetsync.mark(self.root, {"songs", "library", "studio"})
        hashed, real = [], assetsync._hash
        with mock.patch.object(assetsync, "_hash", lambda path: (hashed.append(Path(path).name), real(path))[1]):
            assetloader.start(self.root)
            self.wait()
        self.assertEqual({"assets.json"}, set(hashed))
        self.assertEqual([], self.server.seen)

    def test_a_deleted_file_of_a_finished_group_comes_back(self):
        self.write(self.FILES)
        assetsync.mark(self.root, {"songs", "library", "studio"})
        (self.root / "assets/music/two.glb").unlink()
        assetloader.start(self.root)
        self.wait()
        self.assertFiles(self.FILES)
        self.assertEqual({"songs", "library", "studio"}, assetsync.installed(self.root))

    def test_the_group_that_somebody_waits_for_comes_first(self):
        with self.assertRaises(assetsync.NotReady):
            assetsync.need("studio", self.root)
        order = []
        real = assetsync.mark
        with mock.patch.object(assetsync, "mark", lambda root, groups: (order.append(set(groups)), real(root, groups))):
            assetloader.start(self.root)
            self.wait()
        self.assertEqual({"studio"}, order[0])

    def test_a_lost_connection_is_shown_and_tried_again(self):
        pack = self.server.files.pop("assets-1.pack")
        assetloader.start(self.root)
        end = time.monotonic()+5
        while not assetloader.view(self.root)["error"] and time.monotonic() < end:
            time.sleep(.02)
        self.assertTrue(assetloader.view(self.root)["error"])
        self.server.files["assets-1.pack"] = pack
        self.wait()
        self.assertFiles(self.FILES)
        self.assertIsNone(assetloader.view(self.root)["error"])

    def test_pause_waits_for_the_piece_in_work_and_a_new_start_goes_on(self):
        self.server.pause = .05
        assetloader.start(self.root)
        while not self.server.seen:
            time.sleep(.01)
        assetloader.pause()
        self.assertFalse(assetloader.busy())
        self.assertNotEqual({"songs", "library", "studio"}, assetsync.installed(self.root))
        self.server.pause = 0
        assetloader.start(self.root)
        self.wait()
        self.assertFiles(self.FILES)


del Folder      # (its tests run in test_assetsync)

if __name__ == "__main__":
    unittest.main()
