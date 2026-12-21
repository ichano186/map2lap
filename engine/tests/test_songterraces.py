"""Two legs around a hairpin share the same hillside, each with its own usable road edge."""

from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import (songalpine, songalpinefarm, songfavelas, songmorocco, songorbit, songpit, songroute,
                   songscenery, songtijuca)


def switchback(fall=1., offset=0.):
    """Two lanes, 24 m between centre lines. Near the apex the legs are level, 155 m out the step reaches 16 m.
    The pitch and offset put the seam on a different part of a terrain triangle. Pure."""
    d = np.arange(0., 1801., 2.)
    t = np.linspace(0., np.pi, 22)[1:-1]
    x = np.r_[0*d, 12*(1.-np.cos(t)), 0*d+24]
    z = np.r_[-d, -d[-1]-12*np.sin(t), -d[::-1]]
    heading = np.r_[0*d, t, 0*d+np.pi]
    y = (np.arange(len(x))-len(x)//2)*.094*fall
    right = 4.*np.column_stack((np.cos(heading), .015*np.sin(z/31.), np.sin(heading)))
    c = np.stack((x, y, z), axis=1)
    pit = songpit.PitLane(np.stack((c-right, c, c+right), axis=1), False)
    field = songroute.fields(c, right)
    axes = np.arange(-86., 118., 5.)+offset, np.arange(-1900., 105., 5.)
    base = -.047*abs(axes[1][:, None]+1820.)-1.+0.*axes[0]
    return pit, field, (axes[0], axes[1], base)


def edges(pit, field):
    """Footprints without changing the race deck. Pure."""
    deck = pit.deck
    return songscenery.field_edges(deck.centre, deck.width[:, None]*deck.right, pit.width(deck.distance), field)


class TerracesTest(unittest.TestCase):
    def test_lower_row_and_pavement_stay_clear_both_uphill_and_downhill(self):
        for fall in (-1., 1.):
            for offset in (0., 2., 4.):
                pit, field, grid = switchback(fall, offset)
                d = pit.deck.distance
                zones = [(1120., 2380.)]
                for world in ("alpine", "morocco", "favelas"):
                    with self.subTest(fall=fall, offset=offset, world=world):
                        if world == "alpine":
                            width = field
                        else:
                            kit = songmorocco if world == "morocco" else songfavelas
                            width = kit.runoff(pit, field, zones if world == "morocco" else [])
                        walks = field - width
                        left, right = edges(pit, width)
                        y = songalpine.raised_verge(*grid, pit, left, right, walks)
                        # Along the entire lower strait the mesh has to pass *below* the gutter, stalls and curb.
                        low = (d > 1240.) & (d < 1750.) if fall > 0 else (d > 1900.) & (d < 2400.)
                        outer = right + walks[:, 1, None]*pit.deck.right
                        for line in (pit.deck.centre, right, outer):
                            ground = songtijuca.height((*grid[:2], y), line[low, 0], line[low, 2])
                            self.assertLess(float((ground-line[low, 1]).max()), 0.)

    def test_fence_is_fixed_to_the_driveable_meadow_not_the_return_below(self):
        pit, field, grid = switchback()
        sides = edges(pit, field)
        fences = songalpinefarm.fences(pit, *sides, grid)
        high = sides[1]
        between = []
        for role, *data in fences:
            foot, side, _ = np.reshape(data, (3, 3))
            if 12 < foot[0] < 21 and -1700. < foot[2] < -1400.:
                j = np.linalg.norm(high[:, ::2]-foot[::2], axis=1).argmin()
                between.append(abs(high[j, 1]-foot[1]))
                self.assertLess(abs(side[1]), .10)
        self.assertGreater(len(between), 25)
        self.assertLess(max(between), .18)

    def test_medina_pavement_and_market_respect_the_neighbouring_terrace(self):
        pit, field, grid = switchback()
        zone = (1130., 2510.)
        width = songmorocco.runoff(pit, field, [zone])
        sides = edges(pit, width)
        plan = {"terrain": grid, "room": field-width}
        plots = songmorocco.Plots(pit, sides, plan)
        rng = songorbit._random("terraces", "market")
        for sign, rim in zip((-1, 1), sides):
            songmorocco._market(plots, pit, rim, sign, zone, True, rng, [], [])
        stalls = [x for role, x, _, z, *_ in plots.rows if role in songmorocco.STALLS and -1700 < z < -1250]
        self.assertTrue(any(x < 0. for x in stalls))
        self.assertFalse(any(0 < x < 24 for x in stalls))
        walls = songmorocco._walk(pit, sides[1], 1, [zone], 7, plan)
        paving = [n for n in walls if n.name.startswith("nocol_morocco_paving")]
        self.assertTrue(paving)
        for node in paving:
            x, _, z = node.vertices["pos"].T
            clear = abs(x[(z < -1250.) & (z > -1700.)]-12.)
            self.assertGreater(clear.min(), 1.)
            a, b, c = node.vertices["pos"][node.indices.reshape(-1, 3)].transpose(1, 0, 2)
            self.assertTrue(np.all(np.linalg.norm(np.cross(b-a, c-a), axis=1) > 0.))

    def test_alley_furniture_cannot_stand_beyond_the_shorter_pavement(self):
        from track import songbairros, songstructures

        pit, field, grid = switchback()
        width = songfavelas.runoff(pit, field, [])
        sides = edges(pit, width)
        room = songfavelas.pavement(pit.deck.distance, [], field-width)
        floor = songalpine.raised_verge(*grid, pit, *sides, room)
        plan = {"terrain": (*grid[:2], floor), "room": room}
        streets = songbairros.streets(pit, sides, [], plan, "rio")
        props = songstructures._parts("beco")
        measured = []
        for role, x, y, z, *matrix in streets.rows:
            if role not in props or not (0 < x < 24 and -1700 < z < -1200):
                continue
            foot = props[role][0]["pos"]
            foot = foot[foot[:, 1] < .05] @ np.reshape(matrix, (3, 3)) + [x, y, z]
            i = np.linalg.norm(sides[1]-[x, y, z], axis=1).argmin()
            measured.append(role)
            self.assertLessEqual(np.max(abs(foot[:, 0]-sides[1][i, 0])), room[i, 1]+.01, role)
        self.assertIn("pole", measured)
        self.assertGreater(len(set(measured)), 3)

    def test_wall_extends_below_every_crossed_cell_and_keeps_stones_square(self):
        from track import songretaining

        # The lowest triangle is between samples and on the far side of the coarse cell.
        x, z = np.arange(-10., 12., 2.), np.arange(-10., 12., 2.)
        y = np.zeros((len(z), len(x)))
        y[4, 5] = -9.
        for sign in (-1, 1):
            top = np.array([[0., 15., 4.], [0., 16., 1.], [0., 17., -4.], [0., 18., -6.]])
            nodes = songretaining.wall("nocol_test_retaining", top, sign, (x, z, y), 14, 6.)
            main = nodes[0]
            self.assertEqual(main.material, 14)
            p = main.vertices["pos"].reshape(-1, 2, 3)
            uv = main.vertices["uv"].reshape(-1, 2, 2)
            np.testing.assert_array_equal(p[:, 0], top)
            self.assertLess(p[1:3, 1, 1].max(), -9.)
            np.testing.assert_allclose(abs(np.diff(uv[:, 0, 0]))*6., [3., 5., 2.], atol=1e-5)
            np.testing.assert_allclose(abs(uv[:, 0, 1]-uv[:, 1, 1])*6., top[:, 1]-p[:, 1, 1], atol=1e-5)
            self.assertTrue((sign*main.vertices["normal"][:, 0] > .99).all())
            self.assertTrue(all(n.name.startswith("nocol_") and len(n.vertices) <= 65535 for n in nodes))
