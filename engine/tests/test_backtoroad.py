"""The return script reaches a track through the block of weather.install_track, and nothing else of the track changes."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from app import backtoroad, musictrack, weather  # noqa: E402

LINE = b"[INCLUDE: map2lap_respawn.ini]"


class BackToRoadTest(unittest.TestCase):
    def setUp(self):
        self.track = Path(self.enterContext(tempfile.TemporaryDirectory()), "lap")
        self.ext = self.track / "extension"
        self.config = self.ext / "ext_config.ini"
        (self.track / "data").mkdir(parents=True)

    def info(self, **values):
        (self.track / "data/map2lap.json").write_text(json.dumps(values))

    def test_the_block_loads_the_script_once(self):
        surfaces = self.track / "data/surfaces.ini"
        surfaces.write_bytes(b"[SURFACE_0]\r\nKEY=ROAD\r\n")
        for before in (None, b"[LIGHTING]\r\nLIT_MULT=1\r\n\r\n[SCRIPT_...]\r\nSCRIPT=map2lap_soundtrack.lua\r\n"):
            with self.subTest(before=before):
                if before:
                    self.config.write_bytes(before)
                weather.install_track(self.track)
                first = self.config.read_bytes()
                weather.install_track(self.track)
                self.assertEqual(self.config.read_bytes(), first)
                self.assertEqual(first.count(LINE), 1)
                self.assertTrue(first.index(weather.BEGIN) < first.index(LINE) < first.index(weather.END))
                self.assertEqual(musictrack._own_config(first), musictrack._own_config(before or b""))
        self.assertEqual((self.ext / "map2lap_respawn.ini").read_bytes(), b"[SCRIPT_...]\nSCRIPT=map2lap_respawn.lua\n")
        self.assertEqual(surfaces.read_bytes(), b"[SURFACE_0]\r\nKEY=ROAD\r\n")

    def test_an_older_script_is_replaced(self):
        self.ext.mkdir()
        script = self.ext / "map2lap_respawn.lua"
        script.write_text("-- an earlier release")
        weather.install_track(self.track)
        self.assertEqual(script.read_bytes(), backtoroad.SCRIPT.read_bytes())

    def test_an_imported_kunos_copy_gets_nothing(self):
        self.info(title="Import")
        weather.install_track(self.track)
        self.assertIn(LINE, self.config.read_bytes())
        self.info(kunos={"folder": "ks_barcelona", "layout": "gp"})
        weather.install_track(self.track)
        self.assertNotIn(LINE, self.config.read_bytes())
        self.assertIn(b"[INCLUDE: map2lap_weather.ini]", self.config.read_bytes())
        self.assertEqual(list(self.ext.glob("map2lap_respawn.*")), [])


if __name__ == "__main__":
    unittest.main()
