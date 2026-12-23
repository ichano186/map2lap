"""The loader that the song designs share for their placed models."""
from pathlib import Path
import json
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
TRACK = HERE.parents[1]/"src/track"
sys.path.insert(0, str(TRACK.parent))


class Places(unittest.TestCase):
    def test_play_brings_the_loader_to_older_tracks(self):
        """It lies beside the design's script, which reads it: CSP doesn't run it as a script of its own."""
        from app import musictrack
        for world in ("redwood", "touge", "alpine"):
            with self.subTest(world), tempfile.TemporaryDirectory() as temp:
                folder = Path(temp)
                ext = folder/"extension"
                ext.mkdir()
                (folder/"ui").mkdir()
                (folder/"ui/ui_track.json").write_text(json.dumps({"map2lap_music_world": world}))
                for name in (f"map2lap_{world}.json", f"map2lap_{world}.kn5", "map2lap_song.ogg"):
                    (ext/name).touch()
                musictrack.prepare_playback(folder, "stage")
                config = (ext/"ext_config.ini").read_text()
                self.assertTrue((ext/"map2lap_places.lua").is_file())
                self.assertIn(f"SCRIPT=map2lap_{world}.lua", config)
                self.assertNotIn("map2lap_places", config)

    @unittest.skipUnless(shutil.which("luajit"), "LuaJIT optional")
    def test_models_come_and_go_with_the_camera(self):
        subprocess.run(["luajit", str(HERE/"songplaces.lua"), str(TRACK/"map2lap_places.lua")], check=True)


if __name__ == "__main__":
    unittest.main()
