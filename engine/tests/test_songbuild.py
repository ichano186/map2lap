"""Music jobs share the generator's resource limits without sharing their cancellation state."""

import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import parallel, songalpine, songbuild


# (a small computer that is short of memory would give a build one worker)
ENOUGH_RAM = patch.object(parallel.system, "free_ram_gb", return_value=80.)


class SongBuildTest(unittest.TestCase):
    def test_share_and_memory_are_local_to_the_build(self):
        previous = parallel.SHARE
        with patch.object(parallel.os, "cpu_count", return_value=16):
            with patch.object(parallel.system, "free_ram_gb", return_value=60):
                self.assertEqual(parallel.workers(share=0.25), 4)
                self.assertEqual(parallel.workers(share=1.0), 15)
            with patch.object(parallel.system, "free_ram_gb", return_value=3):
                self.assertEqual(parallel.workers(share=0.75), 1)
        self.assertEqual(previous, parallel.SHARE)

    def test_parallel_erosion_matches_single_worker_including_strip_boundaries(self):
        rng = np.random.default_rng(42)
        args = tuple(rng.random((531, 601)) for _ in range(4))
        reference = songalpine._waves(*args, np.random.default_rng(27))
        seen = set()
        with ENOUGH_RAM, songbuild.checking(lambda: seen.add(threading.get_ident())), songbuild.workers(4):
            actual = songalpine._waves(*args, np.random.default_rng(27))
        self.assertGreater(len(seen), 1)
        np.testing.assert_array_equal(actual, reference)

    def test_no_lost_stop_or_workers_after_failure(self):
        class Stop(Exception):
            pass

        def check():
            if threading.current_thread() is not threading.main_thread():
                raise Stop

        with self.assertRaises(Stop), songbuild.checking(check), songbuild.workers(3):
            songbuild.ordered(lambda n: songbuild.checkpoint(), range(10))
        self.assertEqual(songbuild.ordered(lambda n: n * 2, range(3)), [0, 2, 4])

    def test_cliff_noise_uses_one_lattice_across_parallel_chunks(self):
        u, v = np.random.default_rng(42).standard_normal((2, 310001)).astype("f") * 50.0

        def sample():
            rng = np.random.default_rng(13)
            field = songalpine._noise_at(u, v, 12.0, rng)
            return field, rng.random()

        expected, state = sample()
        seen = set()
        with ENOUGH_RAM, songbuild.checking(lambda: seen.add(threading.get_ident())), songbuild.workers(4):
            actual, after = sample()
        self.assertGreater(len(seen), 1)
        self.assertEqual(state, after)
        np.testing.assert_array_equal(actual, expected)

    def test_batch_uses_live_ram_and_retries_with_the_map_scheduler(self):
        calls = []
        budget = iter([80.0, 2.0, 2.0])

        def work(i):
            calls.append(i)
            if i == 0 and calls.count(i) == 1:
                raise MemoryError
            return i

        with (
            patch.object(parallel.system, "free_ram_gb", side_effect=lambda: next(budget, 3.0)) as ram,
            songbuild.workers(5),
        ):
            self.assertEqual(songbuild.ordered(work, range(16)), list(range(16)))
        self.assertGreater(ram.call_count, 2)
        self.assertEqual(calls.count(0), 2)
        self.assertEqual(len(calls), 17)
