"""Humid rock, red soil and the forest on the slopes above the Rio streets."""

import io
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from scenery import treefx


class TijucaTest(unittest.TestCase):
    def test_the_forest_can_choose_viewing_distances_without_repacking_the_tree(self):
        name = "alpine_maple"
        data = treefx.bin_bytes(name, lod_distances=(110, 300))
        with zipfile.ZipFile(io.BytesIO(data)) as forest:
            self.assertIn(b"DISTANCE=110\n", forest.read("tree.ini"))
            self.assertIn(b"DISTANCE=300\n", forest.read("tree.ini"))
        with zipfile.ZipFile(io.BytesIO(treefx.bin_bytes(name))) as pasture:
            self.assertNotIn(b"DISTANCE=110\n", pasture.read("tree.ini"))

    def test_scanned_crowns_keep_their_meshes_but_use_the_far_image_sooner_in_rio(self):
        from track import songtijuca as t

        rng = np.random.default_rng(42)
        planted = [t.tree(spec, (0., 0., 0.), rng) for spec in t.CANOPY]
        with tempfile.TemporaryDirectory() as folder:
            t.write(Path(folder), {"trees": planted})
            for name in ("alpine_maple", "alpine_ash"):
                with self.subTest(model=name):
                    path = Path(folder, "trees", name+".bin")
                    source = treefx.bin_bytes(name)
                    original = treefx.read_bin(io.BytesIO(source))
                    tree = treefx.read_bin(path)
                    self.assertTrue(treefx.spotless(path))
                    self.assertEqual(tree["seasonal"], original["seasonal"])
                    with zipfile.ZipFile(io.BytesIO(source)) as alpine, zipfile.ZipFile(path) as rio:
                        self.assertEqual(rio.namelist(), alpine.namelist())
                        for item in rio.namelist():
                            if item != "tree.ini":
                                self.assertEqual(rio.read(item), alpine.read(item))
                    # Near the road both versions use the full crown. On the next ridge use
                    # the lighter mesh, then CSP's distant image well before the Alpine limit.
                    levels = [lod["distance"] for lod in tree["lods"]]
                    self.assertEqual(list(np.searchsorted(levels, [100., 150., 350.])), [0, 1, 2])
                    self.assertEqual(tuple(lod["distance"] for lod in original["lods"]), treefx.PASTURE_LOD_M)

    def test_embauba_forks_meet_the_parent_branch(self):
        sys.path.insert(0, str(ROOT / "tools/data/music"))
        self.addCleanup(sys.path.pop, 0)
        import build_tijuca as author

        with patch.object(author, "cane") as draw:
            author.embauba(0, None, author.Part(), None)
        stems = [np.asarray(c.args[1]) for c in draw.call_args_list if c.args[-1] == 2]
        for i, branch in enumerate(stems[1:], 1):
            parent = stems[0] if len(branch) == 3 else stems[1+3*((i-1)//3)]
            a, ab = parent[:-1], np.diff(parent, axis=0)
            t = ((branch[0]-a)*ab).sum(axis=1)/(ab*ab).sum(axis=1)
            near = a + t.clip(0, 1)[:, None]*ab
            self.assertLess(np.linalg.norm(branch[0]-near, axis=1).min(), .02)

    def test_outcrops_above_settled_slopes_and_continuous_green_ground(self):
        from track import songtijuca as t

        x, z = np.arange(0., 610., 10.), np.arange(0., 2410., 10.)
        distance = np.broadcast_to(x, (len(z), len(x)))
        y = sum(t.relief(x, z, distance, "rio"))
        self.assertFalse(y[distance < 45].any())
        self.assertGreater(np.median(y[distance > 495]), 140.)
        self.assertGreater(np.ptp(y[:, -4]), 95.)
        weights = t.layers(x, z, y, distance, "rio")
        np.testing.assert_allclose(weights.sum(axis=0), 1.)
        self.assertGreater(weights[1].max(), .9)
        self.assertGreater(weights[3].mean(), .25)
        self.assertGreater(weights[3].max(), .9)
        self.assertGreater(t.GRADE["A"][0][1], t.GRADE["A"][0][0])

    def test_forest_does_not_obscure_the_pit_or_grow_on_bare_cliffs(self):
        from track import songtijuca as t

        x, z = np.arange(-500., 501., 5.), np.arange(0., 1001., 5.)
        distance = np.broadcast_to(abs(x), (len(z), len(x)))
        y = np.zeros_like(distance)
        weights = np.zeros((4, *y.shape))
        weights[3] = 1.
        weights[1, :, x < -220] = 1.
        weights[3, :, x < -220] = 0.
        forest = t.trees(x, z, y, distance, weights, "rio")
        self.assertEqual(forest, t.trees(x, z, y, distance, weights, "rio"))
        self.assertTrue(all(-225. < tree["pos"][0] and abs(tree["pos"][0]) > 50. for tree in forest))
        self.assertTrue(all(-.6 < tree["pos"][1] <= 0. for tree in forest))
        self.assertGreater(len(forest), 3000)
        self.assertGreaterEqual(len({tree["model"] for tree in forest}), 4)

    def test_local_treefx_models_have_simpler_crowns_in_the_distance(self):
        for name in ("rio_jucara", "rio_banana", "rio_embauba"):
            with self.subTest(model=name):
                data = treefx.read_bin(ROOT / "assets/music" / (name + ".bin"))
                self.assertGreater(data["height"], 2.6)
                lods = [lod["parts"][0] for lod in data["lods"]]
                self.assertEqual(len(lods), 3)
                self.assertGreater(len(lods[0]["indices"]), 3 * len(lods[-1]["indices"]))
                self.assertTrue(all(part["diffuse"] in data["textures"] for part in lods))

    def test_inhabited_slope_steps_up_behind_the_last_garage(self):
        from track import songtijuca as t

        x, z = np.arange(0., 404., 4.), np.arange(0., 1604., 4.)
        clearance = np.broadcast_to(x, (len(z), len(x)))
        lift = t.terraces(x, z, clearance, "rio")
        self.assertFalse(lift[clearance <= 42.].any())
        self.assertGreater(np.median(lift[:, 22]), 8.)
        self.assertLess(np.max(abs(np.gradient(lift, x, axis=1))), 1.)
        self.assertLess(lift[:, -1].max(), .01)
