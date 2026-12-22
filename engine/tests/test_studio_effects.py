"""Studio embeds only trusted, world-specific effects. The route supplies numeric positions."""
from base64 import b64decode
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine"), str(ROOT / "tools")]
from app import studiodesign


class StudioEffects(unittest.TestCase):
    def test_world_files_share_the_original_scripts_and_only_select_matching_effects(self):
        pack = studiodesign.bundle()
        self.assertEqual(len(pack["worlds"]), 13)
        scripts = {"alpine": ["alpinesky"], "space": ["moon", "forcefield"], "ice": ["moon", "flurry", "frost"],
                   "ocean": ["ocean", "drips", "flurry"], "jungle": ["moon", "fireflies"],
                   "lava": ["moon", "embers", "magma"], "desert": ["moon", "desert"],
                   "city": ["moon"], "alien": ["moon"]}
        for world, recipe in pack["worlds"].items():
            fixed = studiodesign.files(world)
            files = {path: b64decode(pack["assets"][key]) for path, key in recipe["assets"].items()}
            self.assertEqual(fixed, files)
            config = recipe["config"]
            for name in scripts.get(world, []):
                path = "map2lap_"+name+".lua"
                self.assertIn("SCRIPT="+path+"\n", config)
                self.assertEqual(files[path], (ROOT / "src/track" / path).read_bytes())
            self.assertNotIn("map2lap_soundtrack", config)
            if world in ("alpine", "amalfi", "favelas", "halong", "morocco", "ocean"):
                self.assertNotIn("map2lap_planets.kn5", files)
            else:
                self.assertEqual(files["map2lap_planets.kn5"][:6], b"sc6969")
                for planet in json.loads(files["map2lap_planets.json"])["planets"]:
                    self.assertIn("map2lap_planet_"+planet["kind"]+".png", files)
        self.assertIn("GRASS_FX", pack["worlds"]["alpine"]["config"])
        self.assertIn("map2lap_alpine_range.png", studiodesign.files("alpine"))
        self.assertNotIn("map2lap_alpine_range.png", studiodesign.files("morocco"))

    def test_only_bounded_numeric_sources_are_accepted(self):
        for name, valid, bad in [
            ("map2lap_drips.json", "[[1,2,3,7,5,0,0,0]]", "[[1,2,3,7,0,0,0,0]]"),
            ("map2lap_fireflies.csv", "1.5,2,-3\n", "1,2,x\n"),
            ("map2lap_desert.csv", "flare,0,1.5,2,3\n", "pump,0,1,2,3\n"),
            ("map2lap_boundary.csv", "0,0,0\n1,0,2\n\n3,3,3\n4,3,4\n", "1,2,NaN"),
        ]:
            with self.subTest(name=name):
                studiodesign.validate(name, valid)
                with self.assertRaises(ValueError):
                    studiodesign.validate(name, bad)
        with self.assertRaises(ValueError):
            studiodesign.validate("map2lap_custom.lua", "1,2,3")
        with self.assertRaises(ValueError):
            studiodesign.files("../outside")


if __name__ == "__main__":
    unittest.main()
