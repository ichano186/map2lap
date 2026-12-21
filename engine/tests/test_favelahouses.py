"""Street and hillside building modules for the Rio song world."""

import io
import sys
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songstructures

PLOTS = {
    "loja": [(7, 8), (6, 7), (9, 9), (8, 7), (6, 8), (8, 9), (7, 7), (9, 8)],
    "casa": [(6, 8), (8, 9), (5, 7), (7, 8), (9, 8), (6, 7), (8, 7), (7, 9)],
    "morro": [(6, 7), (7, 7), (8, 8), (6, 9), (8, 7), (7, 9), (6, 8), (9, 8)],
    "laje": [(9, 9), (8, 8), (6, 8), (7, 9)],
}


class FavelaHousesTest(unittest.TestCase):
    def test_downhill_steps_and_stair_supports_meet_the_sloping_pavement(self):
        # The frontage stays upright across the grade. A thin floating doorstep shows daylight
        # under its outer edge on the downhill side of a nine metre plot.
        parts = songstructures._parts("favelas")
        for group in ("loja", "casa", "laje"):
            for k, (_, depth) in enumerate(PLOTS[group]):
                for suffix in ("", "lod"):
                    role = f"{group}{k}{suffix}"
                    with self.subTest(role=role):
                        x, y, z = parts[role][0]["pos"].T
                        skirt = (y <= -.65) & (z < -depth/2 - .3)
                        self.assertTrue(skirt.any())
                        if role.startswith("laje0"):
                            self.assertTrue((skirt & (x > 3.8) & (z < -depth/2 - 1.)).any())
                            if not suffix:
                                self.assertTrue((skirt & (x < -3.8) & (z < -depth/2 - 1.)).any())

    def test_buildings_fit_their_plots_and_leave_the_street_clear(self):
        parts = songstructures._parts("favelas")
        roles = {f"{group}{k}" for group in PLOTS for k in range(len(PLOTS[group]))}
        self.assertEqual(set(parts), roles | {role + "lod" for role in roles if not role.startswith("morro")})
        for group, plots in PLOTS.items():
            heights = []
            for k, (width, depth) in enumerate(plots):
                with self.subTest(group=group, index=k):
                    v, f = parts[f"{group}{k}"]
                    p = v["pos"]
                    footing = -8.0 if group == "morro" else -4.0
                    base = p[p[:, 1] == footing]
                    np.testing.assert_allclose(base.min(axis=0), [-width / 2, footing, -depth / 2])
                    np.testing.assert_allclose(base.max(axis=0), [width / 2, footing, depth / 2])
                    self.assertLessEqual(abs(p[:, 0]).max(), width / 2 + 0.1)
                    self.assertLessEqual(p[:, 2].max(), depth / 2 + 0.1)
                    self.assertGreaterEqual(p[:, 2].min(), -depth / 2 - 1.5)
                    self.assertGreaterEqual(p[:, 1].min(), footing)
                    heights.append(p[:, 1].max())
                    self.assertTrue(np.all((v["uv"] > 0) & (v["uv"] < 1)))
                    self.assertLess(len(v), 65536)
                    self.assertLess(f.max(), len(v))
                    a, b, c = p[f].transpose(1, 0, 2)
                    self.assertTrue(np.all(np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-8))
                    if group == "morro":
                        self.assertLess(len(f), 550)
            if group != "morro":
                self.assertGreater(max(heights), 14.0)
                self.assertGreater(np.ptp(heights), 5.0)
            if group == "laje":
                self.assertGreater(heights[0], 19.0)

    def test_one_packed_sheet_and_readable_storefronts(self):
        model = songstructures._model("favelas")
        self.assertEqual(len(model.images), 1)
        with Image.open(io.BytesIO(model.images[0])) as sheet:
            self.assertEqual(sheet.size, (4096, 4096))
            self.assertEqual(sheet.format, "JPEG")
        for material in model.materials:
            self.assertEqual(
                songstructures.diffuse_texture("favelas", material["name"], "rio.jpg")[1], model.images[0]
            )
        parts = songstructures._parts("favelas")
        signs = []
        for i in range(8):
            verts, _ = parts[f"loja{i}"]
            xyz, uv = verts["pos"], verts["uv"]
            # Signs in the sixth row of the sheet. From the front (-Z), lettering runs towards local -X.
            sign = (uv[:, 1] > 5 / 8) & (uv[:, 1] < 6 / 8)
            self.assertEqual(sign.sum(), 4)
            self.assertTrue((verts["normal"][sign, 2] < -0.99).all())
            self.assertLess(np.corrcoef(uv[sign, 0], xyz[sign, 0])[0, 1], -0.99)
            self.assertLess(np.corrcoef(uv[sign, 1], xyz[sign, 1])[0, 1], -0.99)
            signs.append(tuple(uv[sign].mean(axis=0)))
        self.assertEqual(len(set(signs)), 8)

    def test_all_four_murals_can_be_seen_from_the_street(self):
        panels = set()
        for role, (v, _) in songstructures._parts("favelas").items():
            if role.startswith("casa"):
                u, t = v["uv"].T * 4096
                mural = (u < 3072) & (t > 3072) & (t < 3840) & (v["normal"][:, 2] < -0.99)
                panels.update((u[mural] // 768).astype(int))
        self.assertEqual(panels, {0, 1, 2, 3})

    def test_selective_laundry_and_damp_wall_edges(self):
        lines = []
        for role, (v, _) in songstructures._parts("favelas").items():
            # The bamboo swatch in the cloth row is used for clothespins only.
            u, t = v["uv"].T * 4096
            pegs = (u > 2048) & (u < 2176) & (t > 3840) & (t < 3968)
            if pegs.any():
                lines.append(role)
                self.assertLess(np.ptp(v["pos"][pegs, 1]), 0.8)
        self.assertGreaterEqual(len(lines), 3)
        self.assertLessEqual(len(lines), 9)
        self.assertTrue(any(role.startswith("laje") for role in lines))
        with Image.open(io.BytesIO(songstructures._model("favelas").images[0])) as sheet:
            # Sample below the concrete slab, in the middle and just above the wall's foot.
            rows = np.asarray(sheet.convert("L"))[:2048].reshape(4, 512, 4096).mean(axis=(0, 2))
            for damp in (rows[32:76], rows[458:499]):
                self.assertLess(damp.mean(), 0.81 * rows[190:338].mean())

    def test_downhill_elevations_extend_below_the_entrance(self):
        for role, (v, _) in songstructures._parts("favelas").items():
            if role.startswith("morro"):
                # The downhill side may expose an entire lower storey across a hairpin.
                u, t = v["uv"].T * 4096
                window = (u > 3072) & (t > 3072) & (t < 3328)
                self.assertTrue(np.any(window & (v["pos"][:, 1] < -1)))

    def test_flag_hangs_over_the_railing_with_distinct_front_and_back(self):
        v, _ = songstructures._parts("favelas")["casa1"]
        u, t = v["uv"].T * 4096
        flag = (u > 3072) & (u < 3328) & (t > 3840)
        p = v["pos"][flag]
        self.assertGreater(np.ptp(p[:, 2]), 0.04)
        side = v["normal"][flag, 2]
        self.assertLess(p[side < 0, 2].mean(), p[side > 0, 2].mean())

    def test_distance_variants_keep_their_roofs_windows_and_street_art(self):
        parts = songstructures._parts("favelas")
        for role, (near, _) in parts.items():
            if role.startswith("morro") or role.endswith("lod"):
                continue
            with self.subTest(role=role):
                far, faces = parts[role + "lod"]
                self.assertLess(len(faces), 1100)
                self.assertLess(len(faces) * 3, len(parts[role][1]))
                self.assertTrue(np.all((far["uv"] > 0) & (far["uv"] < 1)))
                p = far["pos"]
                a, b, c = p[faces].transpose(1, 0, 2)
                self.assertTrue(np.all(np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1.0e-8))
                for extent in (np.min, np.max):
                    delta = abs(extent(near["pos"], axis=0) - extent(p, axis=0))
                    self.assertTrue(np.all(delta < [0.09, 0.11, 0.14]), delta)
                for v in (near, far):
                    u, t = v["uv"].T * 4096
                    # Preserve the projection and crop of panes, murals, shop signs and shutter art.
                    key = (
                        ((u < 3072) & (t > 3072) & (t < 3840))
                        | ((u > 3072) & (t > 3072) & (t < 3328))
                        | ((t > 2048) & (t < 3072))
                    )
                    landmarks = {(*uv, *xy) for uv, xy in zip(v["uv"][key], v["pos"][key, :2])}
                    if v is near:
                        expected = landmarks
                    else:
                        self.assertEqual(landmarks, expected)

    def test_distant_exterior_stair_riser_faces_the_street_without_overlapping_backfaces(self):
        v, faces = songstructures._parts("favelas")["laje0lod"]
        # The long ramp replaces individual steps on the far view. The cheek faces -Z.
        p = v["pos"][faces]
        step = (np.ptp(p[:, :, 0], axis=1) > 5) & (np.ptp(p[:, :, 1], axis=1) > 2.0)
        riser = step & (p[:, :, 2].max(axis=1) < -5.6)
        self.assertTrue(riser.any())
        self.assertTrue((v["normal"][faces[riser], 2] < -0.99).all())
