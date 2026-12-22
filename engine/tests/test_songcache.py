"""A song build takes the textures it made before from disk, and only those that are still right."""
import os
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
from track import kn5, songcache  # noqa: E402
from track.codedeps import Code  # noqa: E402


class SongCacheTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.made = []
        self.needs = mock.patch.object(songcache, "depends", return_value=(b"these tests", {"track.paint", "textures"}))
        self.needs.start()
        self.addCleanup(self.needs.stop)
        self.paint = songcache.stored(self._paint)

    def _paint(self, *args, **options):
        self.made.append((args, options))
        return kn5.Material("paint", "ksPerPixel", 0, 0, 0, [], []), [("paint.dds", bytes(1000))], np.arange(3)

    def entries(self):
        return sorted(p for p in self.root.glob("??/*") if p.is_file())

    def test_a_texture_is_made_once_and_read_after(self):
        with songcache.keeping(self.root):
            first = self.paint("rock", 2.)
            second = self.paint("rock", 2.)
        self.assertEqual(len(self.made), 1)
        self.assertEqual((first[0], first[1], first[2].tolist()), (second[0], second[1], second[2].tolist()))
        self.assertIsNot(first[0], second[0])

    def test_outside_a_build_nothing_is_kept(self):
        # Tests replace constants the key does not hold.
        self.paint("rock"), self.paint("rock")
        with songcache.keeping(self.root):
            pass
        self.paint("rock")
        self.assertEqual((len(self.made), self.entries()), (3, []))

    def test_every_argument_and_its_type_counts(self):
        calls = [(1,), (1.,), (True,), ("1",), (b"1",), (None,), ((1, 2),), ((1,), 2), ("a", "b"), ("ab",)]
        with songcache.keeping(self.root):
            for args in calls:
                self.paint(*args)
            self.paint(1, strength=.5), self.paint(1, strength=.6)
        self.assertEqual((len(self.made), len(self.entries())), (len(calls)+2, len(calls)+2))

    def test_an_argument_without_a_key_is_simply_made(self):
        with songcache.keeping(self.root):
            self.paint(object()), self.paint(object())
        self.assertEqual((len(self.made), self.entries()), (2, []))

    def test_a_damaged_file_is_made_again(self):
        with songcache.keeping(self.root):
            self.paint("rock")
            for damage in (lambda raw: raw[:len(raw)//2], lambda raw: raw[:-9]+b"x"+raw[-8:], lambda raw: b""):
                file, = self.entries()
                file.write_bytes(damage(file.read_bytes()))
                self.assertEqual(self.paint("rock")[1], [("paint.dds", bytes(1000))])
            self.paint("rock")
        self.assertEqual(len(self.made), 4)

    def test_a_full_disk_does_not_stop_the_build(self):
        with songcache.keeping(self.root), mock.patch.object(Path, "write_bytes", side_effect=OSError("full")):
            self.assertEqual(self.paint("rock")[1][0][0], "paint.dds")
        self.assertEqual(self.entries(), [])

    def test_an_error_is_not_kept(self):
        def broken():
            self.made.append(1)
            raise ValueError("no photo")
        with songcache.keeping(self.root):
            for _ in range(2):
                self.assertRaises(ValueError, songcache.stored(broken))
        self.assertEqual((len(self.made), self.entries()), (2, []))

    def test_the_parts_of_a_kept_texture_take_no_space_of_their_own(self):
        whole = songcache.stored(lambda: self.paint("part"))
        with songcache.keeping(self.root):
            whole()
            self.assertEqual(len(self.entries()), 1)
            self.paint("part")
            self.assertEqual(len(self.entries()), 2)

    def test_a_server_older_than_the_code_or_photos_on_disk_keeps_nothing_made_with_them(self):
        # It still runs the old code, whose textures must not pass for the new one's.
        for edited in ({"track.paint"}, {"textures"}, {"track.other"}):
            with mock.patch.object(songcache, "edited", return_value=edited), mock.patch.object(songcache, "_edited", frozenset()), \
                    songcache.keeping(self.root):
                self.paint("rock"), self.paint("rock")
        self.assertEqual((len(self.made), len(self.entries())), (5, 1))

    def test_two_that_want_the_same_picture_paint_it_once(self):
        started, going = threading.Event(), threading.Event()

        def slow(name):
            self.made.append(name)
            started.set()
            going.wait(10.)
            return name+"!"
        paint = songcache.stored(slow)
        with songcache.keeping(self.root), ThreadPoolExecutor(2) as pool:
            first = pool.submit(paint, "rock")
            started.wait(10.)
            second = pool.submit(paint, "rock")
            going.set()
            self.assertEqual((first.result(10.), second.result(10.)), ("rock!", "rock!"))
        self.assertEqual(self.made, ["rock"])

    def test_a_prepared_function_keeps_each_part_for_itself(self):
        both = songcache.prepared(lambda: (self.paint("one"), self.paint("two")))
        self.assertFalse(both.missing())        # (outside a build nothing is kept)
        with songcache.keeping(self.root):
            self.assertTrue(both.missing() and self.paint.missing("one"))
            both(), both()
            self.assertFalse(both.missing() or self.paint.missing("one") or self.paint.missing("two"))
            self.paint("two")
        self.assertEqual(len(self.made), 2)

    def test_the_longest_unused_go(self):
        with songcache.keeping(self.root):
            for name in ("one", "two", "three"):
                self.paint(name)
                newest = max(self.entries(), key=lambda p: p.stat().st_mtime_ns)
                os.utime(newest, (len(self.made), len(self.made)))
            self.paint("one")
        size = self.entries()[0].stat().st_size
        with songcache.keeping(self.root, limit=2.5*size):
            pass
        with songcache.keeping(self.root):
            self.paint("one"), self.paint("three")
            self.assertEqual(len(self.made), 3)
            self.paint("two")
        self.assertEqual(len(self.made), 4)

    def test_only_what_a_texture_reads_changes_its_key(self):
        self.needs.stop()
        code = """GREY = 1
FILE = "assets/music/designs.json"
def asphalt(): return GREY, "assets/textures"
def pit(): return FILE
def house(): return "a house"
def odd(kind): return "assets", kind
"""
        seen = {"textures/a.jpg": (1, 1), "music/designs.json": (1, 1), "music/halong.glb": (1, 1)}

        def keys(code=code, **files):
            (self.root/"track").mkdir(exist_ok=True)
            (self.root/"track/paint.py").write_text(code)
            now = Code(self.root, ("track",))
            state = seen | {k.replace("__", "/").replace("_", "."): v for k, v in files.items()}
            return {name: songcache.depends("track.paint", name, now, state)[0] for name in ("asphalt", "pit", "house", "odd")}
        first = keys()

        def moved(**change):
            return {name for name, key in keys(**change).items() if key != first[name]}
        self.assertEqual(moved(), set())
        self.assertEqual(moved(code="# new\n"+code.replace("a house", "a moved house")), {"house"})
        self.assertEqual(moved(code=code.replace("GREY = 1", "GREY = 2")), {"asphalt"})
        self.assertEqual(moved(textures__a_jpg=(2, 1)), {"asphalt", "odd"})
        self.assertEqual(moved(music__halong_glb=(1, 2)), {"odd"})
        self.assertEqual(moved(music__designs_json=(1, 2)), {"pit", "odd"})
        self.needs.start()

    def test_a_village_does_not_touch_the_road(self):
        self.needs.stop()
        needs = songcache.depends("track.songhalongroad", "material")[1]
        self.assertFalse(needs & {"track.songhalong", "track.songhalongbay", "track.songamalfi", "track.songtrack", "music"})
        self.assertLessEqual({"track.songhalongroad", "track.songasfalto", "track.songalpine", "track.textures", "textures"}, needs)
        self.assertIn("music", songcache.depends("track.songhalongkit", "_skin")[1])
        self.needs.start()

    def test_the_heavy_textures_of_every_design_are_kept(self):
        from scenery import treefx
        from track import (songalpine, songalpinepaving, songamalfiroad, songasfalto, songcliffs, songground, songhalongkit, songhalongroad,
                           songmasonry, songnorwayroad, songredwoodroad)
        for part in (treefx.bin_bytes, treefx.without_spots, songalpine.mipped, songalpine._graded, songalpine.road, songalpine.road_material, songalpine._tinted,
                     songalpinepaving.material, songhalongroad.material, songamalfiroad.material, songasfalto.material, songasfalto.shoulder,
                     songcliffs._maps, songground._tiles, songhalongkit._skin, songmasonry.finish, songnorwayroad.material,
                     songnorwayroad.pit_material, songredwoodroad.material, songredwoodroad.pit_material):
            while part is not None and not getattr(part, "kept", False):
                part = getattr(part, "__wrapped__", None)
            self.assertIsNotNone(part)


if __name__ == "__main__":
    unittest.main()
