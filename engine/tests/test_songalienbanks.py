"""Visible faces beside stacked Alien roads and colonies on low ground outside the race corridor."""

import io
import sys
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from test_songterraces import edges, switchback

from track import songmars


def points(nodes, prefix):
    """All the vertices of a role, across KN5 mesh splits. Pure."""
    return np.concatenate([n.vertices for n in nodes if n.name.startswith(prefix)])


class BanksTest(unittest.TestCase):
    def test_cut_has_a_single_closed_profile_across_the_lap_seam(self):
        from track import songretaining
        x = z = np.arange(-50., 51., 2.)
        grid = x, z, .1*z[:, None]+.2*x
        angles = np.linspace(0., 2.*np.pi, 111)
        out = np.column_stack((np.cos(angles), angles*0., np.sin(angles)))
        out[-1] = out[0]
        top = 31.*out+[0., 15., 0.]
        nodes, section = songretaining.rock("bank", top, out, np.full(len(out), 5.), 1,
                                            grid, 0, np.random.default_rng(42))
        np.testing.assert_array_equal(section[0], section[-1])
        v = points(nodes, "bank")
        laps = np.ptp(v["uv"][:, 0])
        self.assertAlmostEqual(laps, round(laps))

    def test_cut_has_no_free_edges_between_tall_flutes_and_low_spans(self):
        from track import songretaining
        x = z = np.arange(-10., 11.)
        top = np.column_stack((x, np.maximum(0., 8.-abs(x)), x*0.))
        grid = x, z, np.zeros((len(z), len(x)))
        nodes, _ = songretaining.rock("bank", top, np.tile([0., 0., 1.], (len(top), 1)),
                                       np.full(len(top), 2.), 1, grid, 0, np.random.default_rng(16))
        self.assertEqual(len(nodes), 1)
        triangles = nodes[0].indices.reshape(-1, 3)
        edges = np.stack((triangles, np.roll(triangles, 1, axis=1)), axis=-1)
        edges, counts = np.unique(np.sort(edges.reshape(-1, 2)), axis=0, return_counts=True)
        self.assertTrue((edges[:, 0] != edges[:, 1]).all())
        # Two long borders at the toe and the lip, and one vertical edge at each open end.
        self.assertEqual((counts == 1).sum(), 2*len(top))

    def test_strands_keep_their_colour_on_the_cut_at_driving_distance(self):
        from track import songcliffs
        image = Image.open(io.BytesIO(songcliffs._maps("alien")[-1][1])).resize((256, 256))
        red, green, blue = np.asarray(image.convert("RGB"), dtype=float).T
        self.assertGreater((green-red > 42.).mean(), .002)
        self.assertGreater((red-blue > 24.).mean(), .002)
        self.assertGreater((blue > red).mean(), .78)

    def test_return_has_a_continuous_upright_rock_face_without_relief_on_the_racing_line(self):
        for fall in (-1., 1.):
            with self.subTest(fall=fall):
                pit, field, grid = switchback(fall, 1.9)
                sides = edges(pit, field)
                old = songmars._runoff(pit, *sides, *grid, 0, 3)
                new = songmars._runoff(pit, *sides, *grid, 0, 3, cut=("alien", "hairpin", 1, 2))
                self.assertFalse(any(n.name.startswith("nocol_mars_bank") for n in new))
                self.assertTrue(all(n.name.startswith(("nocol_alien_", "1GRAVEL_")) for n in new))
                for label in ("left", "right"):
                    prefix = "1GRAVEL_music_sand_"+label
                    gravel = points(new, prefix)
                    np.testing.assert_array_equal(gravel, points(old, prefix))
                    lip = points(new, "nocol_alien_lip_"+label)["pos"]
                    np.testing.assert_array_equal(lip[::2], gravel["pos"][1::2])
                    rock = points(new, "nocol_alien_bank_"+label)
                    seam = lip[1::2].copy().view("V12")
                    self.assertTrue(np.isin(seam, rock["pos"].copy().view("V12")).all())
                    self.assertTrue(np.isfinite(rock["normal"]).all())
                    # The second texture axis must advance with elevation, even on a vertical span.
                    self.assertGreater(abs(np.corrcoef(rock["pos"][:, 1], rock["uv"][:, 1])[0, 1]), .99)
                rock = points(new, "nocol_alien_bank_right")
                x, y, z = rock["pos"].T
                tall = (z < -1400.) & (z > -1600.) & ((x-12.)*fall > 0)
                self.assertLess(y[tall].min(), -19.)
                self.assertGreater(np.ptp(x[tall]), .35)
                self.assertGreater(np.ptp(rock["uv"][tall, 1]), 1.)
                # Glowing brackets can grow towards the return but must stay on the upper road's side.
                shelf = points(new, "nocol_alien_shelf_right")
                x, y, z = shelf["pos"].T
                view = (z < -1400.) & (z > -1600.)
                self.assertTrue(view.any())
                self.assertGreater(((x[view]-12.)*fall).min(), 0.)
                vines = points(new, "nocol_alien_veil_right")
                x, y, z = vines["pos"].T
                view = (z < -1400.) & (z > -1600.)
                self.assertTrue(view.any())
                self.assertGreater(((x[view]-12.)*fall).min(), 0.)
                self.assertGreater((y[view]+.047*abs(z[view]+1820.)+1.).min(), 0.)
                self.assertTrue(all(len(n.vertices) <= 65535 for n in new))

    def test_flat_banks_do_not_get_suspended_shelves(self):
        pit, field, grid = switchback(0.)
        new = songmars._runoff(pit, *edges(pit, field), *grid[:2], np.full_like(grid[2], -.26),
                               0, 3, cut=("alien", "valley", 1, 2))
        self.assertFalse(any(n.name.startswith(("nocol_alien_shelf", "nocol_alien_veil")) for n in new))

    def test_only_open_banks_have_understory_close_to_the_track(self):
        pit, field, grid = switchback()
        sides = edges(pit, field)
        flat = np.full_like(grid[2], -.26)
        nodes = songmars._runoff(pit, *sides, *grid[:2], flat, 0, 3, cut=("alien", "grove", 1, 2))
        verge = points(nodes, "nocol_alien_verge")
        x, y, z = verge["pos"].T
        # Two legs at 0 and 24 m. There is only space on the outside of either one.
        between = (z < -500.) & (z > -1700.)
        self.assertTrue(between.any())
        self.assertTrue(((x[between] < -17.) | (x[between] > 41.)).all())
        self.assertTrue(((x[between] > -40.) & (x[between] < 0.) & (y[between] > 2.)).any())


if __name__ == "__main__":
    unittest.main()
