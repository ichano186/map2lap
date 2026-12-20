"""The souk modules fit their Moroccan street pitches, with one texture for the whole market."""
import io
import sys
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songstructures


class SoukTest(unittest.TestCase):
    def test_curves_keep_smooth_shading(self):
        for role, (vertices, faces) in songstructures._parts("souk").items():
            with self.subTest(role=role):
                normals = vertices["normal"][faces]
                # The sides of pottery, cloth and leaves shade continuously within triangles.
                self.assertTrue(np.any(np.ptp(normals, axis=1) > .01))

    def test_pitches_and_footing(self):
        parts = songstructures._parts("souk")
        stalls = {"rugs", "ceramics", "produce", "spices"}
        self.assertEqual(parts.keys(), stalls | {"flowers", "agave", "fountain", "broom", "oleander"})
        for name, (vertices, faces) in parts.items():
            with self.subTest(role=name):
                pos = vertices["pos"]
                self.assertAlmostEqual(pos[:, 1].min(), 0., places=4)
                self.assertTrue(np.all((vertices["uv"] > 0) & (vertices["uv"] < 1)))
                self.assertLess(len(vertices), 65536)
                self.assertGreater(len(faces), 0)
                reach = np.abs(pos).max(axis=0)
                if name in stalls:
                    self.assertTrue((reach <= [2.4, 3.4, 1.7]).all(), reach)
                    # Canopy above the counters, goods facing the road (negative local Z).
                    self.assertGreater(reach[1], 2.7)
                    goods = pos[(pos[:, 1] > .4) & (pos[:, 1] < 1.5)]
                    self.assertGreater(np.sum(goods[:, 2] < -.6), np.sum(goods[:, 2] > .6))
                elif name == "fountain":
                    self.assertTrue((reach <= [3., 2.6, 3.]).all(), reach)
                elif name in ("broom", "oleander"):
                    self.assertTrue(1.25 < reach[1] < 2.4, reach)
                    self.assertGreater(len(faces), 5000)
                    self.assertLess(np.linalg.norm(pos[:, (0, 2)], axis=1).max(), 1.55)
                else:
                    self.assertTrue((reach <= [1.2, 2., .8]).all(), reach)

    def test_one_embedded_atlas_for_all_roles(self):
        model = songstructures._model("souk")
        self.assertEqual(len(model.images), 1)
        for material in model.materials:
            _, texture = songstructures.diffuse_texture("souk", material["name"], "souk.png")
            self.assertEqual(texture, model.images[0])
        with Image.open(io.BytesIO(texture)) as image:
            self.assertEqual(image.format, "PNG")
