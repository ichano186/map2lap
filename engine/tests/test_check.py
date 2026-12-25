"""tools/check.py --staged: which test files a commit runs."""
import io
import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest import mock

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "tools"))
import check


class StagedTest(unittest.TestCase):
    SOURCES = {
        "test_roads": "import roads\nroads.road_specs()\n",
        "test_planner": "from grading import planner\n",
        "test_song": "import unittest\ndef late():\n    from track import songmars as mars\n",
        "test_map": "import mapfixtures as mf, rangeread\n",
        "test_crash": "TOOL = REPO / 'tools' / 'crash.py'\n",
        "test_other": "import json\n# songmars, rangeread\n",
    }

    def chosen(self, *changed):
        return check.tests_for(changed, self.SOURCES)

    def test_a_test_runs_when_it_imports_the_changed_file(self):
        self.assertEqual(self.chosen("engine/rangeread.py"), ["test_map"])
        self.assertEqual(self.chosen("src/track/songmars.py"), ["test_song"])        # (imported inside a function)
        self.assertEqual(self.chosen("engine/tests/mapfixtures.py"), ["test_map"])   # (a helper of the tests)

    def test_a_changed_test_runs_itself(self):
        self.assertEqual(self.chosen("engine/tests/test_other.py"), ["test_other"])

    def test_a_package_read_by_its_name_changes_with_its_parts(self):
        self.assertEqual(self.chosen("engine/roads/specs.py"), ["test_roads"])
        self.assertEqual(self.chosen("engine/grading/planner.py"), ["test_planner"])

    def test_a_module_read_by_its_file_name_counts_too(self):
        self.assertEqual(self.chosen("tools/crash.py"), ["test_crash"])

    def test_a_similar_name_is_not_the_changed_file(self):
        self.assertEqual(self.chosen("src/track/songmarsh.py", "src/app/roads.py", "tools/h.py"), [])

    def test_a_test_that_is_gone_is_not_run(self):
        self.assertEqual(self.chosen("engine/tests/test_deleted.py"), [])

    def test_the_real_tests_hold_the_ones_that_missed_the_map_server(self):
        """a0afd289 read a new setting in generator.py; test_aimargins failed on it, and nobody had run it."""
        found = check.tests_for(["src/generator.py", "src/app/settings.py"], check.test_sources())
        self.assertIn("test_aimargins", found)
        self.assertLess(len(found), len(check.test_files())/2)

    def test_staged_files_are_asked_of_git_with_both_names_of_a_moved_one(self):
        with mock.patch.object(check.subprocess, "run", return_value=mock.Mock(stdout="src/a.py\0ui/b.ts\0src/old.py\0")) as run:
            self.assertEqual(check.staged(), ["src/a.py", "src/old.py"])
        self.assertIn("--no-renames", run.call_args.args[0])

    def test_a_commit_names_the_slow_tests_it_leaves_out(self):
        with (mock.patch.object(check, "SLOW", ("test_song",)), mock.patch.object(check, "test_sources", return_value=self.SOURCES),
              mock.patch.object(check, "staged", return_value=["src/track/songmars.py", "engine/rangeread.py"])):
            self.assertEqual(check.staged_tests(), (["test_map"], ["test_song"]))

    def test_a_test_never_sees_the_repository_of_the_commit_hook(self):
        with mock.patch.dict(os.environ, GIT_DIR="/nowhere/.git", GIT_INDEX_FILE="/nowhere/index"):
            env = check.clean_env()
            self.assertEqual([], [k for k in env if k.startswith("GIT_")])
            self.assertIn("PATH", {k.upper() for k in env})
            with mock.patch.object(check.subprocess, "run", return_value=mock.Mock(stdout="", stderr="", returncode=1)) as run:
                check.run_file("test_none")
            self.assertEqual(env, run.call_args.kwargs["env"])

    def test_slow_files_exist(self):
        self.assertLessEqual(set(check.SLOW), set(check.test_files()))


class LimitTest(unittest.TestCase):
    def test_a_slow_computer_gives_every_file_the_time_it_asks_for(self):
        """The limit finds files that hang; a computer with 8 threads needs over 900 s for some that don't."""
        given = []

        def run(command, **options):
            given.append(options["timeout"])
            raise subprocess.TimeoutExpired(command, options["timeout"])
        with mock.patch.object(check, "FILE_TIMEOUT_S", check.FILE_TIMEOUT_S), mock.patch.object(check.subprocess, "run", run), \
                mock.patch("sys.stdout", io.StringIO()) as out:
            for args in ([], ["--limit", "5400"]):
                with mock.patch.object(sys, "argv", ["check.py", "test_check", *args]), self.assertRaises(SystemExit) as end:
                    check.main()
                self.assertEqual(1, end.exception.code)
        self.assertEqual([900, 5400], given)
        self.assertIn("timed out after 5400 s", out.getvalue())


if __name__ == "__main__":
    unittest.main()
