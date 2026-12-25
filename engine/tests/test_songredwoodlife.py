"""Redwood's places: bridges over gorges, clearings and rest stops along the road."""
from pathlib import Path
import sys
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_songalpine import mountain_pass  # noqa: E402
from track import songalpinefarm, songmars, songpit, songscenery  # noqa: E402


def winding_road(length=16000., seed=4, bends=0.):
    """A long two-lane road that swings gently and never comes back beside itself. Pure.

    bends: how far, in radians, it turns to both sides within 400 m once every 2 km."""
    rng, d = np.random.default_rng(seed), np.arange(0., length, 2.)
    swing = sum(rng.uniform(.10, .28)*np.sin(2.*np.pi*d/w+rng.uniform(0., 6.28)) for w in (900., 1500., 2600.))
    swing = swing+bends*np.sin(2.*np.pi*d/400.)*(d % 2000. < 400.)
    centre = np.column_stack((np.cumsum(2.*np.sin(swing)), 40.*np.sin(d/1900.), -np.cumsum(2.*np.cos(swing))))
    edge = 6.*np.column_stack((np.cos(swing), 0.*d, np.sin(swing)))
    return songpit.PitLane(np.stack((centre-edge, centre, centre+edge), axis=1), False)


def sides(pit):
    from track import songredwood
    deck = pit.deck
    field = songredwood.runoff(pit, 12.)
    return songscenery.field_edges(deck.centre, deck.width[:, None]*deck.right, pit.width(deck.distance), field)


class PlacesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from track import songredwoodlife
        cls.pit = winding_road()
        cls.left, cls.right = sides(cls.pit)

        def flat(px, pz):
            line = cls.pit.deck.centre
            return np.array([line[np.hypot(line[:, 0]-a, line[:, 2]-b).argmin(), 1] for a, b in zip(px, pz)])
        cls.flat = staticmethod(flat)
        cls.items = songredwoodlife.places(cls.pit, cls.left, cls.right, flat, "one")

    def test_a_long_road_meets_every_kind_and_no_role_twice_in_a_row(self):
        self.assertGreaterEqual(len(self.items), 9)
        self.assertEqual({p.kind for p in self.items}, {"bridge", "meadow", "stop"})
        for kind in ("bridge", "meadow", "stop"):
            roles = [p.role for p in self.items if p.kind == kind]
            self.assertGreaterEqual(len(roles), 2, kind)
            self.assertFalse([a for a, b in zip(roles, roles[1:]) if a == b], roles)

    def test_every_variant_comes_before_one_returns(self):
        from track import songredwoodlife
        for seed in ("one", "two", "three", "four"):
            items = songredwoodlife.places(self.pit, self.left, self.right, self.flat, seed)
            for kind, every in songredwoodlife.ROLES.items():
                roles = [p.role for p in items if p.kind == kind]
                first = roles[:len(every)]
                self.assertEqual(len(set(first)), len(first), (seed, roles))

    def test_places_keep_their_distance_and_leave_the_pit_and_the_finish_alone(self):
        for a, b in zip(self.items, self.items[1:]):
            self.assertGreater(b.station-a.station, a.half+b.half+100.)
        self.assertGreater(self.items[0].station-self.items[0].half, self.pit.origin+self.pit.access_end+200.)
        self.assertLess(self.items[-1].station+self.items[-1].half, self.pit.deck.distance[-1]-songpit.RUNOUT-100.)

    def test_other_songs_get_other_places(self):
        from track import songredwoodlife
        other = songredwoodlife.places(self.pit, self.left, self.right, self.flat, "two")
        self.assertNotEqual([(p.role, round(p.station)) for p in self.items], [(p.role, round(p.station)) for p in other])

    def test_a_bridge_moves_to_the_loud_passage(self):
        from track import songredwoodlife
        def loud(station):
            return float(station % 600. > 400.)
        items = songredwoodlife.places(self.pit, self.left, self.right, self.flat, "one", loud)
        hits = [loud(p.station) for p in items if p.kind == "bridge"]
        self.assertGreater(np.mean(hits), .6)

    def test_the_buildings_have_walls_below_their_floor(self):
        # Track Studio sets them into a slope, where the low side would hang in the air or need a slab.
        from track import songredwoodside
        kit = songredwoodside.parts()
        for name in ("diner", "shop", "station"):
            low = {key: part[0][:, 1].min() for key, part in kit[name].items()}
            self.assertLess(low["stone"], -1.5, name)
            self.assertGreater(min(v for key, v in low.items() if key != "stone"), -.3, name)

    def test_every_model_exists_and_stands_off_the_road(self):
        from track import songredwoodlife, songredwoodside
        kit, deck = songredwoodside.parts(), self.pit.deck
        rows = []
        for seed in ("one", "two", "three"):
            items = songredwoodlife.places(self.pit, self.left, self.right, self.flat, seed)
            rows += songredwoodlife.models(items, self.pit, self.left, self.right, self.flat, seed)
        self.assertEqual(set(r[0] for r in rows)-set(kit), set())
        self.assertGreater(len({r[0] for r in rows}), 30)
        rim = deck.width+songscenery.SHOULDER_WIDTH
        for row in {(r[0], *r[1:]) for r in rows}:
            points = np.concatenate([p[0] for p in kit[row[0]].values()])[::5]
            world = np.array(row[1:4])+points @ np.reshape(row[4:], (3, 3))
            near = np.abs(deck.centre[:, ::2]-np.array(row[1:4:2])).sum(axis=1) < 400.
            line, half, height = deck.centre[near][:, ::2], rim[near], deck.centre[near][:, 1]
            gap = np.hypot(*(world[:, None, ::2]-line[None]).transpose(2, 0, 1))
            k = gap.argmin(axis=1)
            over = world[:, 1]-height[k]
            # Nothing reaches into the space above the shoulders lower than five and a half metres.
            self.assertFalse(((gap.min(axis=1) < half[k]-.05) & (over > .12) & (over < 5.5)).any(), row[0])


class FenceTest(unittest.TestCase):
    """The timber rail stands where a road needs one, so that the forest is open everywhere else."""

    @classmethod
    def setUpClass(cls):
        from track import songredwoodlife, songredwoodside, songwear
        cls.pit = winding_road(bends=.6)
        cls.left, cls.right = sides(cls.pit)
        deck = cls.pit.deck
        cls.level = staticmethod(lambda px, pz: np.array(
            [deck.centre[np.hypot(deck.centre[:, 0]-a, deck.centre[:, 2]-b).argmin(), 1] for a, b in zip(px, pz)]))
        cls.items = songredwoodlife.places(cls.pit, cls.left, cls.right, cls.level, "one")
        cls.bend = songwear.curvature(deck.distance, deck.centre, deck.right)
        cls.fenced = songredwoodside.fenced(cls.pit, cls.left, cls.right, cls.items, cls.level)

    def test_straights_are_open_and_bends_have_a_rail_outside(self):
        away = ~np.any([abs(self.pit.deck.distance-p.station) < p.half+60. for p in self.items if p.kind == "bridge"], axis=0)
        calm = np.array([abs(self.bend[max(0, i-30):i+31]).max() < 1/600. for i in range(len(self.bend))])
        self.assertTrue((calm & away).any())
        self.assertFalse(self.fenced[calm & away].any())
        sharp = abs(self.bend) > 1/200.
        self.assertTrue(sharp.any())
        # Positive curvature bends towards the right, so the left side is outside.
        outside = np.where(self.bend > 0, self.fenced[:, 0], self.fenced[:, 1])
        self.assertTrue(outside[sharp].all())
        self.assertLess(self.fenced.mean(), .6)

    def test_every_bridge_has_both_rails(self):
        for p in (p for p in self.items if p.kind == "bridge"):
            on = abs(self.pit.deck.distance-p.station) < p.half+8.
            self.assertTrue(self.fenced[on].all(), p.role)

    def test_a_drop_beside_a_straight_has_a_rail(self):
        from track import songredwoodside
        line, d = self.right, self.pit.deck.distance
        middle = int(np.flatnonzero(abs(self.bend) < 1/2000.)[len(self.bend)//40])

        def ground(px, pz):
            fall = np.hypot(px-line[middle, 0], pz-line[middle, 2]) < 40.
            return self.level(px, pz)-6.*fall
        fenced = songredwoodside.fenced(self.pit, self.left, self.right, [], ground)
        self.assertTrue(fenced[abs(d-d[middle]) < 10., 1].all())


class GroundTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pit, _ = mountain_pass(60., -.04)
        cls.left, cls.right = sides(cls.pit)
        cls.plan = {}
        cls.paint, cls.images, cls.nodes = songmars.scenery(cls.pit, cls.left, cls.right, 0, "life", "redwood", plan=cls.plan)

    def ground(self, points):
        return songalpinefarm.height(*self.plan["ground"][:3], points[:, 0], points[:, -1])

    def test_a_bridge_crosses_open_air_above_its_creek(self):
        from track import songredwoodlife
        deck, bridges = self.pit.deck, [p for p in self.plan["places"] if p.kind == "bridge"]
        self.assertGreaterEqual(len(bridges), 1)
        for p in bridges:
            rows = abs(deck.distance-p.station) < 4.
            for line in (self.left[rows], deck.centre[rows], self.right[rows]):
                self.assertGreater((line[:, 1]-self.ground(line)).min(), .75*p.depth)
            self.assertTrue(self.plan["open"][rows].all())
            water = next(n for n in self.nodes if n.name.startswith(f"nocol_redwood_water_{p.station:.0f}"))
            level = water.vertices["pos"].reshape(-1, 2, 3).mean(axis=1)
            # Where the gorge closes the creek comes out of the hillside.
            middle = np.linalg.norm(level[:, ::2]-p.centre[::2], axis=1) < .6*min(p.reach)
            self.assertGreater((level[middle, 1]-self.ground(level[middle])).min(), .02)
            self.assertAlmostEqual(songredwoodlife.bed(p, 0.), p.centre[1]-p.depth, places=5)

    def test_the_ground_never_rises_through_the_road(self):
        deck = self.pit.deck
        for share in (-1., -.5, 0., .5, 1.):
            points = deck.centre+share*(deck.width+songscenery.SHOULDER_WIDTH)[:, None]*deck.right
            self.assertLess((self.ground(points)-points[:, 1]).max(), 0.)

    def test_places_are_free_of_trees(self):
        from track import songredwoodlife
        trees = self.plan["trees"]
        feet = np.array([[t["pos"][0], t["pos"][2]] for t in trees])
        self.assertFalse(songredwoodlife.blocked(self.plan["places"], *feet.T).any())

    def test_a_rest_stop_stands_on_level_ground(self):
        stops = [p for p in self.plan["places"] if p.kind == "stop"]
        self.assertGreaterEqual(len(stops), 1)
        for p in stops:
            points = np.array([p.centre+a*p.frame[0]+b*p.frame[2] for a in (-20., 0., 20.) for b in (12., 20., 27.)])
            self.assertLess(np.ptp(self.ground(points)), 1.2)
            self.assertLess(abs(self.ground(points).mean()-p.centre[1]), 1.2)


if __name__ == "__main__":
    unittest.main()
