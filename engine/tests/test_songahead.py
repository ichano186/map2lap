"""Helpers paint a design's textures ahead only when a build needs them, and end with it."""
import inspect
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
from track import songahead, songbuild, songcache, songdesign  # noqa: E402


class SongAheadTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.pool = mock.Mock()
        for change in (mock.patch.object(songahead.parallel, "pool", return_value=self.pool),
                       mock.patch.object(songbuild, "limit", return_value=8)):
            self.start = change.start()
            self.addCleanup(change.stop)
        self.root = Path(temp.name)

    def test_every_daylight_design_lists_marked_functions_that_take_their_arguments(self):
        for scene in songdesign.DAYLIGHT:
            jobs = songahead.jobs_of(scene)
            self.assertGreater(len(jobs), 10, scene)
            for make, args in jobs:
                self.assertTrue(make.kept)
                inspect.signature(make).bind(*args)
        self.assertEqual(songahead.jobs_of("space"), [])

    def test_only_what_is_missing_goes_to_the_helpers(self):
        with songcache.keeping(self.root), songahead.helpers():
            self.assertTrue(songahead.begin("alpine", []))
            self.assertEqual(self.pool.submit.call_count, len(songahead.jobs_of("alpine")))
            with mock.patch.object(songahead, "jobs_of", return_value=[]):
                self.assertFalse(songahead.begin("alpine", []))
        self.pool.terminate_workers.assert_not_called()
        self.pool.shutdown.assert_called_once()

    def test_without_a_cache_or_a_build_no_helper_starts(self):
        with songahead.helpers():
            self.assertFalse(songahead.begin("alpine", []))
        with songcache.keeping(self.root):
            self.assertFalse(songahead.begin("alpine", []))
        self.pool.submit.assert_not_called()

    def test_stop_ends_the_helpers(self):
        with self.assertRaises(KeyboardInterrupt), songcache.keeping(self.root), songahead.helpers():
            songahead.begin("alpine", [])
            raise KeyboardInterrupt
        self.pool.terminate_workers.assert_called_once()


if __name__ == "__main__":
    unittest.main()
