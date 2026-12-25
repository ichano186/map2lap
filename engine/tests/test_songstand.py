"""The designs' own grandstands: where they stand, their paints, their song title and their light at night."""
from pathlib import Path
import re
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_songalpine import mountain_pass  # noqa: E402
from track import songdesign, songpit, songstand, songstructures  # noqa: E402

WORLDS = ("amalfi", "halong", "morocco", "norway", "redwood", "touge")


def stand(world):
    """Alpine's fixture pass with this design's stand: (pit, sides, place). Pure."""
    pit, sides = mountain_pass(200., -.02)
    return pit, sides, songstand.place(world, pit, *sides)


class StandTest(unittest.TestCase):
    def test_each_of_these_designs_has_a_stand_of_its_own(self):
        self.assertEqual(sorted(songstand.LOOKS), sorted(WORLDS))
        assets = {songdesign.CATALOG["worlds"][w]["stand"] for w in WORLDS}
        self.assertEqual(len(assets), 6)
        self.assertNotIn("grandstand", assets)

    def test_a_stand_is_beyond_the_left_wall_with_its_rows_towards_the_road(self):
        for world in WORLDS:
            with self.subTest(world):
                pit, (left, right), place = stand(world)
                _, _, nodes = songstand.build(place, "Night Song", 3)
                points = np.concatenate([n.vertices["pos"].astype(float) for n in nodes])
                self.assertLess(points[:, 0].max(), left[0, 0]-.2)
                self.assertGreater(np.ptp(points[:, 1]), 8.)
                self.assertGreater(np.ptp(points[:, 2]), 60.)
                board = next(n for n in nodes if n.name.startswith(f"nocol_{world}_stand_title"))
                self.assertGreater(board.vertices["normal"].astype(float)[:, 0].min(), .9)
                self.assertTrue(all(n.name.startswith("nocol_") for n in nodes))

    def test_every_paint_has_its_picture_and_a_name_of_its_own(self):
        for world in WORLDS:
            with self.subTest(world):
                materials, images, nodes = songstand.build(stand(world)[2], "Night Song", 3)
                names = [m.name for m in materials]
                self.assertEqual(len(names), len(set(names)))
                pictures = {name for name, _ in images} | {"music_light.png"}
                for material in materials:
                    self.assertTrue(material.name.startswith(world+"_stand_"), material.name)
                    for _, _, picture in material.maps:
                        self.assertIn(picture, pictures)
                self.assertEqual({n.material for n in nodes}, set(range(3, 3+len(materials))))
                for node in nodes:
                    self.assertTrue(np.isfinite(node.vertices["uv"].astype(float)).all())

    def test_the_board_carries_the_songs_title(self):
        for world in WORLDS:
            with self.subTest(world):
                place = stand(world)[2]
                boards = [dict(songstand.build(place, title, 0)[1])[f"{world}_stand_title.jpg"] for title in ("One", "Another")]
                self.assertNotEqual(*boards)

    def test_by_night_lamps_light_the_rows_and_the_board_can_be_read(self):
        for world in WORLDS:
            with self.subTest(world):
                _, _, place = stand(world)
                materials, _, nodes = songstand.build(place, "Night Song", 0)
                blocks = re.split(r"\n(?=\[)", "\n"+songstand.config(place))
                night = [b for b in blocks if "CONDITION = NIGHT_SMOOTH" in b]
                light = next(b for b in night if "[LIGHT_SERIES_...]" in b)
                self.assertIn(f"MATERIALS = {world}_stand_lamp\n", light)
                self.assertTrue(any(f"{world}_stand_title" in b and "ksEmissive" in b for b in night))
                adjusted = {name for b in night for line in re.findall("MATERIALS = (.*)", b) for name in line.split(", ")}
                emitting = {m.name for m in materials if any(p[0] == "ksEmissive" for p in m.props)}
                self.assertLessEqual(adjusted, emitting)
                glass = next(k for k, m in enumerate(materials) if m.name == f"{world}_stand_lamp")
                bulbs = np.concatenate([n.vertices["pos"].astype(float) for n in nodes if n.material == glass])
                local = (bulbs-place.origin) @ place.axis.T
                # On both sides of the middle, over the length of the stand and high enough for people to walk below.
                self.assertLess(local[:, 0].min(), -18.)
                self.assertGreater(local[:, 0].max(), 18.)
                self.assertGreater(local[:, 1].min(), 3.)

    def test_no_stand_where_the_road_comes_back(self):
        pit, (left, right) = mountain_pass(200., -.02)
        deck = pit.deck
        near = np.interp(pit.station(0.), deck.distance, np.arange(len(left)))
        left = left.copy()
        left[-1] = left[int(near)]+[-6., 0., 0.]
        self.assertIsNone(songstand.place("halong", pit, left, right))
        self.assertEqual(songstand.build(None, "Song", 4), ([], [], []))
        self.assertEqual(songstand.config(None), "")

    def test_trees_make_room(self):
        _, _, place = stand("redwood")

        def tree(x, z):
            return {"pos": tuple(place.origin+np.array([x, 0., z]) @ place.axis)}
        plan = {"stand": place, "trees": [tree(0., 6.), tree(35., 2.), tree(0., 40.), tree(60., 6.)]}
        songstand.clear(plan)
        self.assertEqual(plan["trees"], [tree(0., 40.), tree(60., 6.)])
        songstand.clear(bare := {"trees": [tree(0., 6.)]})
        self.assertEqual(len(bare["trees"]), 1)

    def test_houses_and_poles_make_room(self):
        from track import songhalong, songmorocco
        pit, sides, place = stand("halong")
        flat = np.arange(-60., 700., 4.), np.arange(-2700., 60., 4.)
        ground = np.full((len(flat[1]), len(flat[0])), 5.)
        plan = {"terrain": (*flat, ground, ground), "sea": 0., "rice": np.zeros(1), "stand": place}
        plots = songmorocco.Plots(pit, sides, plan)
        middle = place.origin+np.array([0., 0., 5.]) @ place.axis
        self.assertFalse(plots.room(middle, .5))
        self.assertTrue(plots.room(place.origin+np.array([0., 0., 30.]) @ place.axis, .5))

        def poles(plan):
            """How many power poles would stand in the grandstand, and how many there are."""
            streets = songhalong.Streets(pit, sides, plan, [])
            songhalong._line(streets, pit, sides, [], plan)
            local = (np.array([row[1:4] for row in streets.rows])-place.origin) @ place.axis.T
            return ((abs(local[:, 0]) < place.high[0]) & (abs(local[:, 2]) < place.high[2])).sum(), len(local)
        self.assertGreater(poles(plan | {"stand": None})[0], 0)
        self.assertEqual(poles(plan)[0], 0)
        self.assertGreater(poles(plan)[1], 20)

    def test_a_house_front_keeps_clear_of_norways_gate_and_snow_banks(self):
        pit, (left, _), place = stand("norway")
        nodes = songstand.build(place, "Song", 0)[2]
        points = np.concatenate([n.vertices["pos"].astype(float) for n in nodes])
        behind = left[0, 0]-points[:, 0]
        # The roof of the start gate reaches 0.62 m behind the wall, 8.9 m up; the ploughed snow lies up to 2.2 m behind it.
        self.assertGreater(behind[points[:, 1]-place.origin[1] > 6.].min(), .9)
        self.assertGreater(behind.min(), .9)


class TougeSiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from track import songtouge, songtougesites
        cls.pit, cls.sides = mountain_pass(200., -.02)
        cls.place = songstand.place("touge", cls.pit, *cls.sides)
        cls.site = songtougesites.start(cls.place, cls.pit)
        x, z = np.arange(-70., 40., 2.), np.arange(-1000., -600., 2.)
        cls.x, cls.z = x, z
        cls.free = staticmethod(lambda px, pz: songtouge.free_ground(px, pz, cls.pit, *cls.sides))

    def ground(self, rise):
        """The place's surroundings after levelling a hillside of rise metres per metre away from the road."""
        from track import songtougesites
        px, _ = np.meshgrid(self.x, self.z)
        raw = self.place.origin[1]-.3+rise*np.maximum(0., -6.-px)
        return raw, songtougesites.level(self.x, self.z, raw, [self.site], self.free, .3)

    def behind(self, field):
        px, pz = np.meshgrid(self.x, self.z)
        u, v = self.site.local(px, pz)
        return field[(abs(u) < 34.) & (v > 4.) & (v < 11.)]

    def test_the_hill_is_cut_away_for_the_stand(self):
        raw, cut = self.ground(.6)
        self.assertGreater(self.behind(raw).max(), self.place.origin[1]+3.)
        self.assertLess(self.behind(cut).max(), self.place.origin[1]+.05)

    def test_a_falling_slope_stays_and_the_stand_keeps_its_stilts(self):
        raw, cut = self.ground(-.6)
        np.testing.assert_array_equal(raw, cut)

    def test_the_filling_station_moves_aside(self):
        from track import songtougesites

        def flat(px, pz):
            return np.zeros(len(px))
        sites = songtougesites.choose(self.pit, self.sides, None, flat, lambda px, pz: np.full(len(px), 50.), "seed",
                                      (self.x, self.z), self.place)
        self.assertEqual(sites[0].role, "stand")
        station = next(s for s in sites if s.role == "station")
        self.assertGreater(abs(station.station-sites[0].station), station.half+sites[0].half)
        self.assertEqual([s.role for s in songtougesites.choose(self.pit, self.sides, None, flat, lambda px, pz: np.full(len(px), 50.),
                                                                "seed", (self.x, self.z))].count("stand"), 0)

    def test_nothing_else_is_put_on_the_stands_place(self):
        from track import songtougeside
        self.assertEqual(songtougeside._site_rows(self.site, np.random.default_rng(1)), [])


if __name__ == "__main__":
    unittest.main()
