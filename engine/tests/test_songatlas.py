"""Morocco's wash, carved sandstone and date groves."""
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from scenery import treefx
from track import groundmaterial, songatlas


class AtlasTest(unittest.TestCase):
    def test_dunes_give_way_to_cliff_bands(self):
        x, z = np.arange(0., 601., 10.), np.arange(0., 1001., 10.)
        distance = np.broadcast_to(x, (len(z), len(x)))
        dunes, ridge = songatlas.relief(x, z, distance, "caravan")
        self.assertGreater(np.ptp(dunes), 12.)
        self.assertFalse(ridge[distance < 50.].any())
        self.assertGreater(np.median(ridge[distance > 480.]), 100.)
        self.assertGreater(np.ptp(ridge[:, -1]), 70.)
        np.testing.assert_array_equal(songatlas.relief(x, z, distance, "caravan"), (dunes, ridge))

    def test_rock_faces_meet_the_same_warm_ground(self):
        x, z = np.arange(0., 601., 10.), np.arange(0., 341., 10.)
        distance = np.broadcast_to(x, (len(z), len(x)))
        y = sum(songatlas.relief(x, z, distance, "caravan"))
        def sea(x, z, y, d):
            y[:, -1] = -3.
        plan = {"coast": sea}
        paint, images, props = songatlas.landscape(x, z, y, distance, "caravan", 5, plan)
        xf, zf, yf, cf = plan["terrain"]
        self.assertGreater(len(xf), len(x))
        np.testing.assert_array_equal(yf[:, -1], -3.)
        self.assertEqual(yf.shape, cf.shape)
        np.testing.assert_allclose(yf[:, 0], np.interp(zf, z, y[:, 0]))
        paint[0], detail = songatlas.finish(paint[0], np.ptp(x), np.ptp(z))
        files = dict(images+detail)
        self.assertTrue(any(p.material > 5 for p in props))
        self.assertTrue(any(p.material == 5 for p in props))
        for p in props:
            self.assertTrue(p.name.startswith("nocol_morocco_"))
            self.assertLess(len(p.vertices), 65536)
            self.assertTrue(np.isfinite(p.vertices["pos"]).all())
        for material in paint:
            self.assertEqual(material.shader, groundmaterial.NM4)
            self.assertTrue(all(name in files for _, _, name in material.maps))
            self.assertTrue(all(name != groundmaterial.FLAT_NORMAL for _, _, name in material.maps))
            if material != paint[0]:
                self.assertEqual(material.maps[3:6], [(slot, k, paint[0].maps[i][2])
                                                      for (slot, k, _), i in zip(material.maps[3:6], (3, 4, 2))])

    def test_palm_groves_keep_clear_of_road_and_settlement(self):
        x, z = np.arange(-600., 601., 5.), np.arange(0., 2001., 5.)
        distance = np.broadcast_to(abs(x), (len(z), len(x)))
        y = np.zeros_like(distance)
        weights = songatlas.layers(x, z, y, distance, "oasis", y)
        np.testing.assert_allclose(weights.sum(axis=0), 1.)
        self.assertGreater(np.max(weights[3]), .9)
        self.assertGreater(np.mean(weights[0]), .5)
        grove = songatlas.trees(x, z, y, distance, weights, "oasis")
        self.assertEqual(grove, songatlas.trees(x, z, y, distance, weights, "oasis"))
        self.assertTrue({"atlas_date", "atlas_dateb", "olive", "dry_shrub"} <= {t["model"] for t in grove})
        self.assertTrue(all(abs(t["pos"][0]) > 50. for t in grove))
        px, _, pz = grove[0]["pos"]
        plan = {"trees": grove}
        songatlas.clear(plan, [(px, pz, 15.)])
        self.assertGreater(len(grove), len(plan["trees"]))
        self.assertTrue(all(np.hypot(t["pos"][0]-px, t["pos"][2]-pz) > 15. for t in plan["trees"]))

    def test_date_palm_lods_and_treefx_batch_limit(self):
        palm = songatlas.tree("palm", (2., .1, 5.), 25., 14.)
        with tempfile.TemporaryDirectory() as ext:
            songatlas.write(Path(ext), {"trees": [palm]*1001})
            trees = Path(ext, "trees")
            placements = [treefx.parse(line) for line in (trees/"trees.txt").read_text().splitlines() if line.startswith("tree:")]
            self.assertEqual(len(placements), 1001)
            self.assertGreater(len({t["model"] for t in placements}), 1)
            for name in {t["model"] for t in placements}:
                model = trees/(name+".bin")
                self.assertTrue(treefx.spotless(model))
                data = treefx.read_bin(model)
                self.assertAlmostEqual(data["height"]*palm["size"], 14., delta=.02)
                self.assertGreater(data["width"], 7.)
                self.assertGreaterEqual(len(data["lods"]), 2)
                lods = [lod["parts"][0] for lod in data["lods"]]
                self.assertGreater(len(lods[0]["indices"]), 2*len(lods[-1]["indices"]))
                # Ripe dates wear the last strip of the atlas only within fruit-viewing distance.
                self.assertTrue((lods[0]["uv"][:, 0] > .965).any())
                self.assertFalse((lods[-1]["uv"][:, 0] > .965).any())
                self.assertTrue(all(part["diffuse"] in data["textures"] for part in lods))

    def test_oases_have_closed_canopies_and_open_gaps(self):
        x, z = np.arange(-400., 401., 3.), np.arange(-2000., 2001., 3.)
        d = np.broadcast_to(abs(x), (len(z), len(x)))
        y = sum(songatlas.relief(x, z, d, "caravan"))
        weights = songatlas.layers(x, z, y, d, "caravan", 0*y)
        plants = songatlas.trees(x, z, y, d, weights, "caravan")
        # A palm crown spans nearly ten metres. Some hectares have a full canopy and others no palms at all.
        counts = Counter((int(t["pos"][0]//100), int(t["pos"][2]//100))
                         for t in plants if t["model"] in ("atlas_date", "atlas_dateb", "olive"))
        self.assertGreater(max(counts.values()), 100)
        self.assertLess(len(counts), 4*40)
