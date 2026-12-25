"""Choosing AC in Settings, including errors from the game and Map2Lap folders, and the Track Debug app that goes into it."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
import server
from app import debugapp, settings, system


class AcFolderTest(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.file = root / "settings.json"
        self.enterContext(mock.patch.object(settings, "FILE", str(self.file)))
        self.enterContext(mock.patch.object(system, "steam_libraries", return_value=[]))
        self.previous = root / "old"
        self.ac = root / "Spiele mit Umlauten ä" / "assettocorsa"
        for folder in (self.previous, self.ac):
            self.game(folder)
        settings.save({"ac_path": str(self.previous), "cores": 40})

    @staticmethod
    def game(folder):
        """An AC installation as far as Map2Lap checks it."""
        (folder / "content/tracks").mkdir(parents=True)
        (folder / "acs.exe").write_bytes(b"")

    def leftover(self, folder):
        """What Steam leaves where AC was uninstalled or moved away from: the mods, without the game."""
        (folder / "content/tracks/mod").mkdir(parents=True)
        return folder

    def choose(self, path):
        handler = object.__new__(server.Handler)
        handler.command, handler.path = "POST", "/api/settings"
        handler.headers = {"Host": "localhost", "Content-Type": "application/json"}
        handler._body = lambda: {"ac_path": path}
        handler._send = mock.Mock()
        handler.do_POST()
        return handler._send.call_args.args

    def test_paste_from_explorer_and_reload(self):
        status, reply = self.choose(f'  "{self.ac}{os.sep}"  ')
        self.assertEqual(status, 200, reply)
        self.assertTrue(reply["ac_ok"])
        self.assertEqual(reply["ac_path"], str(self.ac))
        self.assertEqual(settings.ac_path(), str(self.ac))
        self.assertEqual(settings.load()["cores"], 40)

    def test_missing_and_unreadable_tracks_leave_previous_path_in_use(self):
        status, reply = self.choose(str(self.ac.parent))
        self.assertEqual(status, 400)
        self.assertIn("content/tracks", reply["error"])
        with mock.patch.object(os, "scandir", side_effect=PermissionError()):
            status, reply = self.choose(str(self.ac))
        self.assertEqual(status, 400)
        self.assertIn("permission", reply["error"].lower())
        self.assertIn("content/tracks", reply["error"])
        self.assertEqual(settings.ac_path(), str(self.previous))

    def test_a_leftover_folder_without_the_game_is_refused(self):
        status, reply = self.choose(str(self.leftover(self.file.parent / "leftover")))
        self.assertEqual(status, 400, reply)
        self.assertIn("acs.exe", reply["error"])
        self.assertEqual(settings.ac_path(), str(self.previous))

    def test_steam_detection_passes_a_leftover_folder_for_the_library_with_the_game(self):
        old, new = self.file.parent / "C/Steam", self.file.parent / "D/SteamLibrary"
        self.leftover(old / "steamapps/common/assettocorsa")
        self.game(new / "steamapps/common/assettocorsa")
        settings.save({"ac_path": None})
        with mock.patch.object(system, "steam_libraries", return_value=[str(old), str(new)]):
            self.assertEqual(Path(settings.ac_path()), new / "steamapps/common/assettocorsa")

    def test_a_saved_folder_that_lost_the_game_is_not_reported_as_found(self):
        self.assertTrue(server.settings_view()["ac_ok"])
        (self.previous / "acs.exe").unlink()
        self.assertFalse(server.settings_view()["ac_ok"])

    def test_unwritable_settings_file_explains_which_folder_to_fix_then_allows_retry(self):
        with mock.patch.object(os, "replace", side_effect=PermissionError("Access denied")):
            status, reply = self.choose(str(self.ac))
        self.assertEqual(status, 500)
        self.assertIn("settings.json", reply["error"])
        self.assertIn("Map2Lap", reply["error"])
        self.assertEqual(settings.ac_path(), str(self.previous))
        self.assertEqual(self.choose(str(self.ac))[0], 200)
        self.assertEqual(settings.ac_path(), str(self.ac))

    def test_transient_windows_file_lock_keeps_the_other_settings(self):
        locked = PermissionError("Sharing violation")
        locked.winerror = 32
        replace = os.replace
        with mock.patch.object(os, "replace", side_effect=[locked, mock.DEFAULT], wraps=replace) as commit:
            status, reply = self.choose(str(self.ac))
        self.assertEqual(status, 200, reply)
        self.assertEqual(commit.call_count, 2)
        self.assertEqual(settings.ac_path(), str(self.ac))
        self.assertEqual(settings.load()["cores"], 40)

    def test_an_unreadable_settings_file_is_not_overwritten_with_defaults(self):
        self.file.write_bytes(b'{"cores": 40,')
        status, reply = self.choose(str(self.ac))
        self.assertEqual(status, 500)
        self.assertIn("settings.json", reply["error"])
        self.assertEqual(self.file.read_bytes(), b'{"cores": 40,')

    def test_empty_field_still_uses_steam_detection(self):
        with mock.patch.object(settings, "find_ac", return_value=str(self.ac)):
            status, reply = self.choose("  ")
        self.assertEqual(status, 200)
        self.assertEqual(reply["ac_path"], str(self.ac))
        self.assertIsNone(settings.load()["ac_path"])

    def test_windows_picker_failure_is_distinct_from_cancel(self):
        with (mock.patch.object(system, "WIN", True),
              mock.patch.object(system.subprocess, "CREATE_NO_WINDOW", 0, create=True),
              mock.patch.object(system.subprocess, "run") as run):
            run.return_value = mock.Mock(returncode=0, stdout="")
            self.assertIsNone(system.browse_folder(""))
            run.return_value = mock.Mock(returncode=1, stdout="")
            with self.assertRaisesRegex(system.NoPicker, "type"):
                system.browse_folder("")

    def test_an_optional_debug_app_error_cannot_undo_a_saved_path(self):
        with mock.patch.object(server.debugapp, "sync", side_effect=PermissionError()):
            status, reply = self.choose(str(self.ac))
        self.assertEqual(status, 200)
        self.assertIn("Track Debug", reply["warning"])
        self.assertEqual(reply["ac_path"], settings.ac_path())
        self.assertEqual(settings.ac_path(), str(self.ac))

    def test_track_debug_is_on_until_switched_off(self):
        self.file.unlink()
        self.assertTrue(settings.load()["track_debug"])
        self.file.write_text('{"debug_app": false, "cores": 40}')      # (the old name, written with any other setting)
        self.assertTrue(settings.load()["track_debug"])
        settings.save({"track_debug": False})
        settings.save({"cores": 50})
        self.assertFalse(settings.load()["track_debug"])
        self.assertFalse(server.settings_view()["track_debug"])

    def test_track_debug_goes_only_into_an_ac_folder(self):
        nowhere = self.file.parent / "Steam/assettocorsa"
        debugapp.sync(str(nowhere), True)
        self.assertFalse(nowhere.exists())
        debugapp.sync(str(self.ac), True)
        app = Path(debugapp.folder(str(self.ac)))
        (app / "manifest.ini").write_text("[ABOUT]\nAUTHOR = Map2Lap\nVERSION = 1.4\n")
        debugapp.sync(str(self.ac), True)
        self.assertEqual((app / "manifest.ini").read_bytes(), Path(debugapp.APP, "manifest.ini").read_bytes())
        debugapp.sync(str(self.ac), False)
        self.assertFalse(app.exists())

    def test_another_authors_track_debug_stays(self):
        for manifest in (b"[ABOUT]\nAUTHOR = Someone\n", None, b"[ABOUT]\nAUTHOR = Andr\xe9\n"):
            with self.subTest(manifest=manifest):
                ac = Path(self.enterContext(tempfile.TemporaryDirectory()))
                self.game(ac)
                app = Path(debugapp.folder(ac))
                app.mkdir(parents=True)
                files = {"TrackDebug.lua": b"-- another app"}
                if manifest is not None:
                    files["manifest.ini"] = manifest
                for name, data in files.items():
                    (app / name).write_bytes(data)
                for on in (True, False):
                    debugapp.sync(ac, on)
                    self.assertEqual({p.name: p.read_bytes() for p in app.iterdir()}, files)

    def test_our_half_copied_track_debug_is_repaired_or_removed(self):
        """A copy that broke off (disk full, Map2Lap closed) has no manifest yet, or files cut short."""
        ours = {p.name: p.read_bytes() for p in Path(debugapp.APP).iterdir()}
        lua = ours["TrackDebug.lua"]
        for left in ({}, {"TrackDebug.lua": lua}, {"TrackDebug.lua": lua[:5000]}, {"TrackDebug.lua": lua, "manifest.ini": b""}):
            for on in (True, False):
                with self.subTest(left={n: len(b) for n, b in left.items()}, on=on):
                    ac = Path(self.enterContext(tempfile.TemporaryDirectory()))
                    self.game(ac)
                    app = Path(debugapp.folder(ac))
                    app.mkdir(parents=True)
                    for name, data in left.items():
                        (app / name).write_bytes(data)
                    debugapp.sync(ac, on)
                    self.assertEqual({p.name: p.read_bytes() for p in app.iterdir()} if app.exists() else None,
                                     ours if on else None)


if __name__ == "__main__":
    unittest.main()
