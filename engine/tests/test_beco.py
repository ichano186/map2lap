"""Street and pit clearances of the Brazilian Blender kit in the generator's AC frame."""

import io
import sys
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songpit, songstructures


class BecoTest(unittest.TestCase):
    def test_distance_models_share_pivots_and_silhouettes(self):
        parts = songstructures._parts("beco")
        for role in ("moto", "scooter", "fruit", "kiosk", "pole", "cafe", "pots", "crates", "laundry"):
            with self.subTest(role=role):
                near, faces = parts[role]
                far, sparse = parts[role + "lod"]
                # The silhouette may move by about one pixel at the 130 m switch.
                for extreme in (np.min, np.max):
                    np.testing.assert_allclose(
                        extreme(near["pos"], axis=0), extreme(far["pos"], axis=0), atol=0.10
                    )
                self.assertLess(len(sparse), len(faces) // 3)

    def test_smooth_surfaces_face_outward(self):
        for role, (v, triangles) in songstructures._parts("beco").items():
            with self.subTest(role=role):
                a, b, c = v["pos"][triangles].transpose(1, 0, 2)
                normals = v["normal"][triangles].mean(axis=1)
                self.assertTrue((np.sum(normals * np.cross(b - a, c - a), axis=1) > 0.0).all())

    def test_pavement_pitches(self):
        parts = songstructures._parts("beco")
        pitches = {
            "moto": (2.3, 1.1),
            "scooter": (2.3, 1.1),
            "kiosk": (3.4, 2.4),
            "fruit": (3.4, 2.4),
            "cafe": (2.8, 2.8),
            "crates": (1.6, 1.1),
            "bin": (1.6, 1.1),
            "board": (0.9, 0.9),
            "pots": (2.0, 1.4),
            "steps": (4.5, 1.9),
            "shutter": (3.4, 0.65),
            "hydrant": (0.6, 0.6),
            "bollard": (0.35, 0.35),
            "mural": (5.0, 0.4),
            "laundry": (5.0, 1.0),
        }
        self.assertEqual(
            {name for name in parts if not name.endswith("lod")},
            pitches.keys() | {"garage", "gantry", "pole", "pier"},
        )
        for name, (v, triangles) in parts.items():
            with self.subTest(role=name):
                self.assertLess(len(v), 65536)
                self.assertTrue(np.all((v["uv"] > 0) & (v["uv"] < 1)))
                if not name.endswith("lod"):
                    self.assertTrue(np.any(np.ptp(v["normal"][triangles], axis=1) > 0.01))
                p = v["pos"]
                if name != "gantry":
                    self.assertAlmostEqual(p[:, 1].min(), 0.0, places=4)
                if name in pitches:
                    self.assertTrue(
                        (np.abs(p[:, (0, 2)]).max(axis=0) * 2 <= np.array(pitches[name]) + 0.001).all()
                    )

    def test_wire_and_lamp_sockets(self):
        p = songstructures._parts("beco")["pole"][0]["pos"]
        for y, z in (
            (9.56, -0.88),
            (9.56, -0.35),
            (9.56, 0.86),
            (7.0, 0.22),
            (6.72, 0.22),
            (6.44, 0.22),
            (5.97, -0.23),
            (5.74, -0.23),
            (5.55, -0.23),
        ):
            self.assertLess(np.linalg.norm(p - [0.0, y, z], axis=1).min(), 0.07)
        self.assertLess(np.linalg.norm(p - [0.0, 7.36, -2.62], axis=1).min(), 0.18)

    def test_box_and_gantry_clearance(self):
        parts = songstructures._parts("beco")
        g = parts["garage"][0]["pos"]
        self.assertAlmostEqual(np.ptp(g[:, 0]), songpit.BAY, places=4)
        self.assertLessEqual(g[:, 2].max(), 3.58)
        # Keep the workshop centre clear for a car.
        self.assertFalse(((abs(g[:, 0]) < 3.0) & (g[:, 1] < 2.7) & (g[:, 2] < 1.8)).any())
        pier = parts["pier"][0]["pos"]
        self.assertLess(np.abs(pier[:, 0]).max(), 0.3)  # pit divider width 60 cm
        bridge = parts["gantry"][0]["pos"]
        self.assertAlmostEqual(bridge[:, 1].min(), pier[:, 1].max(), places=4)
        self.assertGreaterEqual(bridge[:, 1].min(), 5.5)
        self.assertAlmostEqual(np.ptp(bridge[:, 0]), 20.0, places=4)
        label = (abs(bridge[:, 0]) < 5.15) & (bridge[:, 1] > 6.6) & (bridge[:, 1] < 8.3)
        self.assertFalse((bridge[label, 2] <= -1.08).any())
        lights = (abs(bridge[:, 0]) < 2.25) & (abs(bridge[:, 1] - 6.12) < 0.28)
        self.assertFalse((bridge[lights, 2] <= -0.75).any())

    def test_one_shared_street_atlas(self):
        model = songstructures._model("beco")
        self.assertEqual(len(model.images), 1)
        for material in model.materials:
            _, texture = songstructures.diffuse_texture("beco", material["name"], "beco.jpg")
            self.assertEqual(texture, model.images[0])
        with Image.open(io.BytesIO(model.images[0])) as image:
            self.assertEqual(image.format, "JPEG")
            # An atlas packing error would blacken a whole material at driving distance.
            self.assertGreater(
                np.asarray(image.convert("RGB").resize((16, 16), Image.Resampling.BOX)).max(axis=2).min(), 0
            )
