"""Compact previews are derived from the song assets at UI build time."""
from base64 import b64decode
from pathlib import Path
import sys
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
import studio_scenery


class StudioScenery(unittest.TestCase):
    def test_keep_the_real_farm_foundation_and_colours_in_a_small_mesh(self):
        model = studio_scenery.preview("alpine_farmhouse")
        self.assertAlmostEqual(model["bottom"], -2)
        self.assertAlmostEqual(model["size"][0], 15.5, delta=.2)
        triangles = np.frombuffer(b64decode(model["data"]), np.uint8).reshape(-1, 12)
        self.assertGreater(len(triangles), 40)
        self.assertLessEqual(len(triangles), 1100)
        self.assertGreater(len(np.unique(triangles[:, 9:], axis=0)), 4)
        self.assertGreater(triangles[:, :9].max(), 240)

    def test_one_city_block_and_one_house_with_the_kit_level_of_detail(self):
        self.assertAlmostEqual(studio_scenery.preview("towers#0")["size"][1], 51.2, delta=.1)
        self.assertEqual(studio_scenery.preview("favelas:casa1lod")["bottom"], -4)
        self.assertGreater(studio_scenery.preview("tree/spruce")["size"][1], 12)

    def test_unknown_roles_and_paths_fail_the_build(self):
        for key in ("medina:missing", "../outside", "towers#2222"):
            with self.assertRaises(ValueError):
                studio_scenery.preview(key)

    def test_trees_keep_the_leaf_cutouts_and_share_sheets_between_roles(self):
        previews = studio_scenery.pack(["tree/fir", "rainforest:treefern", "rainforest:palm"])
        self.assertEqual(len(previews["sheets"]), 2)
        for key, model in previews["models"].items():
            faces = len(b64decode(model["data"]))//12
            self.assertLessEqual(faces, 500 if key == "tree/fir" else 900)
            self.assertEqual(len(b64decode(model["uv"])), faces*6)
            self.assertIn(model["sheet"], previews["sheets"])
        a, b = previews["models"]["rainforest:treefern"], previews["models"]["rainforest:palm"]
        self.assertEqual(a["sheet"], b["sheet"])


if __name__ == "__main__":
    unittest.main()
