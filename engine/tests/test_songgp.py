"""Grand Prix: run-off that opens outside the corners, gravel that slows a car, and barriers near and far."""
from pathlib import Path
import sys
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine")]
from track import songgprunoff as runoff, songpit, songscenery  # noqa: E402


def road(pieces, circuit, bank=0.):
    """A flat 15 m road of (metres, heading change) pieces in two-metre steps as a PitLane."""
    turn = np.concatenate([np.full(round(metres/2), angle/round(metres/2)) for metres, angle in pieces])
    heading = np.r_[0., np.cumsum(turn)]
    middle = (heading[:-1]+heading[1:])/2
    centre = np.zeros((len(heading), 3))
    centre[1:, 0], centre[1:, 2] = np.cumsum(2*np.sin(middle)), np.cumsum(-2*np.cos(middle))
    if circuit:
        centre[-1] = centre[0]
    right = np.column_stack((np.cos(heading), np.full(len(heading), -bank), np.sin(heading)))
    edge = 7.5*right/np.linalg.norm(right, axis=1)[:, None]
    return songpit.PitLane(np.stack((centre-edge, centre, centre+edge), axis=1), circuit)


def oval():
    """Right-hand lap with the pit in the middle of a 900 m straight."""
    half = 60*np.pi
    return road([(450, 0), (half, np.pi), (900, 0), (half, np.pi), (450, 0)], True)


class RunoffTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lap = oval()
        cls.d = cls.lap.deck.distance
        cls.free = np.full((len(cls.d), 2), 200.)
        cls.plan = runoff.plan(cls.lap, cls.free, "song")
        cls.apex = np.searchsorted(cls.d, 450+30*np.pi)
        cls.straight = np.searchsorted(cls.d, 1100)

    def test_a_hard_stop_gets_a_wide_bed_outside_and_grass_inside(self):
        self.assertEqual([c.inside for c in self.plan.corners], [1, 1])
        self.assertTrue(all((c.approach-c.slowest)*3.6 > 80 for c in self.plan.corners))
        width, trap = self.plan.width[self.apex], self.plan.trap[self.apex]
        self.assertGreater(width[0], 50.)
        self.assertLessEqual(width[0], runoff.WIDEST)
        self.assertTrue(8. <= width[1] <= 30., width)
        self.assertGreater(trap[0, 1]-trap[0, 0], 40.)
        self.assertTrue(1.5 <= trap[0, 0] <= 3.)
        self.assertEqual(trap[1, 0], trap[1, 1])

    def test_straights_have_a_near_barrier_and_no_gravel(self):
        rows = (self.d > 900) & (self.d < 1200)
        self.assertTrue(((self.plan.width[rows] >= 4.) & (self.plan.width[rows] <= 12.)).all())
        self.assertTrue((self.plan.trap[rows][..., 0] == self.plan.trap[rows][..., 1]).all())

    def test_the_barrier_has_no_kink_and_meets_itself_at_the_seam(self):
        self.assertLess((abs(np.diff(self.plan.width, axis=0))/np.diff(self.d)[:, None]).max(), .55)
        np.testing.assert_allclose(self.plan.width[0], self.plan.width[-1], atol=1e-6)
        np.testing.assert_allclose(self.plan.trap[0], self.plan.trap[-1], atol=1e-6)

    def test_a_corner_across_the_seam_is_as_wide_as_anywhere_else(self):
        half = 60*np.pi
        lap = road([(half/2, np.pi/2), (900, 0), (half, np.pi), (900, 0), (half/2, np.pi/2)], True)
        # The outside is on the left, away from the pit that this lap could not have there.
        plan = runoff.plan(lap, np.full((len(lap.deck.distance), 2), 200.), "song")
        self.assertGreater(plan.width[0, 0], 50.)
        np.testing.assert_allclose(plan.width[0], plan.width[-1], atol=1e-6)

    def test_too_little_room_narrows_the_run_off(self):
        plan = runoff.plan(self.lap, np.full((len(self.d), 2), 5.), "song")
        self.assertLessEqual(plan.width[:, 0].max(), 5.+1e-9)
        self.assertTrue((plan.trap[..., 1] <= plan.width+1e-9).all())

    def test_the_pit_keeps_its_own_strip(self):
        garages = abs(self.lap.offset(self.d)) < songpit.GARAGE_END
        np.testing.assert_allclose(self.plan.width[garages, 1], songscenery.FIELD)
        access = abs(self.lap.offset(self.d)) < songpit.ACCESS_END
        self.assertTrue((self.plan.trap[access, 1, 0] == self.plan.trap[access, 1, 1]).all())

    def test_an_s_changes_the_side_of_the_gravel(self):
        quarter = 25*np.pi
        s = road([(1400, 0), (quarter, np.pi/2), (40, 0), (quarter, -np.pi/2), (900, 0)], False)
        plan = runoff.plan(s, np.full((len(s.deck.distance), 2), 200.), "song")
        self.assertEqual([c.inside for c in plan.corners], [1, -1])
        depth = plan.trap[..., 1]-plan.trap[..., 0]
        first, second = (np.searchsorted(s.deck.distance, at) for at in (1400+quarter/2, 1440+1.5*quarter))
        self.assertGreater(depth[first, 0], 15.)
        self.assertGreater(depth[second, 1], 15.)
        self.assertLess((abs(np.diff(plan.width, axis=0))/np.diff(s.deck.distance)[:, None]).max(), .55)

    def test_a_road_without_corners_has_grass_only(self):
        line = road([(2400, 0)], False)
        plan = runoff.plan(line, np.full((len(line.deck.distance), 2), 200.), "song")
        self.assertEqual(plan.corners, [])
        self.assertTrue((plan.trap[..., 0] == plan.trap[..., 1]).all())


if __name__ == "__main__":
    unittest.main()
