"""Steep fitted rock in the installed planetary landscapes."""
import io
import sys
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import groundmaterial, songalpine, songmars

WORLDS = ("desert", "lava", "ice", "alien", "jungle")


class PlanetCliffsTest(unittest.TestCase):
    def test_sun_and_shadow_leave_some_grain_on_nearly_vertical_ground(self):
        from track import songlava
        x = z = np.arange(60.)
        for slope in (8., -8.):
            y = slope*x+0.*z[:, None]
            flat = np.zeros_like(y)
            # Cold, unbroken lava and dry, salt-free sand isolate directional shading.
            field = np.full((512, 512), 2.), np.zeros((512, 512)), flat, np.random.default_rng(42)
            lava = songlava._texture(x, z, y, field, np.zeros((512, 512)))
            sand = songmars._sand_map(y, flat+slope, flat, flat, "silt")
            for name, sheet in (("lava", lava), ("sand", sand)):
                with self.subTest(slope=slope, world=name):
                    red = np.asarray(Image.open(io.BytesIO(sheet)))[:, :, 0]
                    self.assertGreater(red.std(), 3.)

    def test_magma_remains_hot_across_the_upright_chart(self):
        from track import songcliffs
        soil = np.array([[1., .31, .06], [.23, .19, .27]])
        basalt = np.full_like(soil, .75)
        red, _, blue = songcliffs._colour("lava", basalt, soil).T
        # CSP reads red minus 1.15 times blue from the base map in map2lap_magma.lua.
        heat = red-1.15*blue
        self.assertGreater(heat[0], .62)
        self.assertLess(heat[1], .05)

    def test_long_rock_wall_spends_its_subdivisions_close_to_the_road(self):
        from track import songcliffs
        x = z = np.arange(0., 201., 5.)
        y = 4.*x+0.*z[:, None]
        counts = []
        for distance in (65., 540.):
            clearance = np.full_like(y, distance)
            nodes, _ = songalpine.meshes(x, z, y, 0, {"wall": 1}, np.full_like(y, "wall", dtype="U4"),
                                        clearance, "cliffs", world="alien", budget=songcliffs.CARVE_BUDGET)
            counts.append(sum(n.indices.size//3 for n in nodes))
        original = 2*(len(x)-1)*(len(z)-1)
        self.assertGreater(counts[0], original*4)
        self.assertLess(counts[1], original*2)

    def test_ridges_leave_open_views_and_keep_both_legs_of_a_pass_clear(self):
        from track import songcliffs
        x, z = np.arange(-600., 1001., 10.), np.arange(0., 3001., 10.)
        distance = np.minimum(abs(x), abs(x-400.))+0.*z[:, None]
        fields = []
        for world in WORLDS:
            y = songcliffs.relief(x, z, distance, "pass", world)
            self.assertTrue(np.all(y[distance <= 70.] == 0))
            self.assertGreater(y.max(), 65.)
            flank = y[(distance > 120.) & (distance < 320.)]
            self.assertGreater(np.mean(flank < 5.), .12)
            self.assertGreater(np.mean(flank > 35.), .08)
            np.testing.assert_array_equal(y, songcliffs.relief(x, z, distance, "pass", world))
            self.assertFalse(any(np.array_equal(y, other) for other in fields))
            fields.append(y)

    def test_new_circuit_builds_carved_walls_in_the_planets_own_material(self):
        from test_songmars import course
        pit, sides = course()
        for world in WORLDS:
            with self.subTest(world=world):
                phases = []
                # Exercise the actual carver on a small atlas. A production lap uses the full budget.
                with mock.patch.object(songalpine, "FACE_SIZE", 1024), \
                        mock.patch.object(songalpine, "FINE_CELLS", 360000), \
                        mock.patch.object(songalpine, "refine", wraps=songalpine.refine) as refine:
                    paint, textures, nodes = songmars.scenery(pit, *sides, 12, "first", world, plan={"step": phases.append})
                refine.assert_called_once()
                self.assertEqual(phases, ["song_cliffs"])
                prefix = "nocol_"+("mars" if world == "desert" else world)+"_cliff"
                walls = [n for n in nodes if n.name.startswith(prefix)]
                self.assertTrue(walls)
                for n in walls:
                    mat = paint[n.material-12]
                    self.assertEqual(mat.name, "music_"+world+"_cliff")
                    self.assertTrue(all(name in dict(textures) for _, _, name in mat.maps))
                    self.assertLessEqual(len(n.vertices), 65535)
                    self.assertTrue(np.isfinite(n.vertices["normal"]).all())
                    self.assertTrue(np.isfinite(n.vertices["uv"]).all())
                    self.assertEqual(n.cast_shadows, 0)
                v = np.concatenate([n.vertices for n in walls])
                self.assertGreater(np.ptp(v["pos"][:, 1]), 70.)
                self.assertTrue(((v["uv"] > 0) & (v["uv"] < 1)).all())
                basin = "nocol_mars_dunes" if world == "desert" else f"nocol_{world}_terrain"
                soil = [n for n in nodes if n.name.startswith(basin)]
                self._continuous(soil, walls, paint, dict(textures))

    def _continuous(self, soil, walls, paint, images):
        # A vertical chart inherits the ground's colour, texture layers and lighting at its seam.
        base, cliff = (paint[part[0].material-12] for part in (soil, walls))
        self.assertEqual(base.shader, groundmaterial.NM4)
        self.assertEqual(cliff.shader, base.shader)
        self.assertEqual([p for p in base.props if p[0].startswith("ks")],
                         [p for p in cliff.props if p[0].startswith("ks")])
        ground, face = ({k: n for k, _, n in m.maps} for m in (base, cliff))
        self.assertEqual(ground["txDetailR"], face["txDetailA"])
        self.assertEqual(ground["txDetailG"], face["txDetailG"])
        self.assertNotEqual(ground["txNormalG"], groundmaterial.FLAT_NORMAL)
        self.assertNotEqual(ground["txDiffuse"], face["txDiffuse"])
        mask = np.array(Image.open(io.BytesIO(images[face["txMask"]])))
        self.assertGreater(np.count_nonzero((mask[:, :, 0] > 16) & (mask[:, :, 0] < 239)), 1024)
        self.assertGreater(mask[:, :, 0].max(), 200)

        def vertices(parts):
            v = np.concatenate([n.vertices for n in parts])
            return v, v["pos"].copy().view("V12").ravel()

        a, pa = vertices(soil)
        b, pb = vertices(walls)
        _, i, j = np.intersect1d(pa, pb, return_indices=True)
        self.assertGreater(len(i), 100)
        np.testing.assert_allclose(a["normal"][i], b["normal"][j], atol=1e-6)


if __name__ == "__main__":
    unittest.main()
