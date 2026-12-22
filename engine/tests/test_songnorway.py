"""Norway: a coast road between fjords, lakes and snow mountains, with bridges, tunnels and fishing villages."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_songalpine import mountain_pass  # noqa: E402
from test_songalpinepit import flat, photographic  # noqa: E402
from track import (kn5, songalpinefarm, songdeck, songlive, songmars, songnorway, songnorwaycoast,  # noqa: E402
                   songnorwaykit, songnorwaypit, songnorwayroad, songnorwayside, songpit, songscenery, songtrack)

ANALYSIS = {"duration": 200., "energy": [.2]*100+[.9]*100, "window_dt": 1.}


def coast_road(length, climb=60., seed=4):
    """A two-lane road that swings gently, climbs and falls by climb metres and never meets itself. Pure."""
    rng, d = np.random.default_rng(seed), np.arange(0., length, 2.)
    swing = sum(rng.uniform(.10, .28)*np.sin(2.*np.pi*d/w+rng.uniform(0., 6.28)) for w in (900., 1500., 2600.))
    centre = np.column_stack((np.cumsum(2.*np.sin(swing)), climb*np.sin(d/1300.), -np.cumsum(2.*np.cos(swing))))
    edge = 6.*np.column_stack((np.cos(swing), 0.*d, np.sin(swing)))
    return songpit.PitLane(np.stack((centre-edge, centre, centre+edge), axis=1), False)


class SurveyTest(unittest.TestCase):
    """The waters and places along long roads, before any ground is built."""

    @classmethod
    def setUpClass(cls):
        cls.pit = coast_road(16000.)
        cls.plans = [songnorwaycoast.survey(cls.pit, seed, ANALYSIS) for seed in ("one", "two", "three", "four")]

    def test_a_long_road_meets_bridges_tunnels_and_fishing_villages(self):
        for plan in self.plans:
            kinds = {p.kind for p in plan["sites"]}
            self.assertEqual(kinds, {"bridge", "tunnel", "village"})
            self.assertGreaterEqual(len(plan["sites"]), 8)

    def test_a_cable_bridge_never_follows_another(self):
        for plan in self.plans:
            roles = [p.role for p in plan["sites"] if p.kind == "bridge"]
            self.assertNotIn(("cable", "cable"), list(zip(roles, roles[1:])))

    def test_places_keep_apart_and_off_the_pit_and_the_finish(self):
        for plan in self.plans:
            sites = plan["sites"]
            for a, b in zip(sites, sites[1:]):
                self.assertGreater(b.span[0]-a.span[1], 50.)
            self.assertGreater(sites[0].span[0], self.pit.origin+self.pit.access_end)
            self.assertLess(sites[-1].span[1], self.pit.deck.distance[-1]-songpit.RUNOUT)

    def test_water_lies_under_the_road_and_changes_sides(self):
        for plan in self.plans:
            water = plan["water"]
            self.assertGreaterEqual((self.pit.deck.centre[:, 1]-water.level).min(), songnorwaycoast.FREEBOARD-.01)
            self.assertLess(water.side.min(), -.99)
            self.assertGreater(water.side.max(), .99)
            self.assertGreater(len(water.levels), 1)

    def test_other_songs_get_other_places(self):
        first, second = ([(p.role, round(p.station)) for p in plan["sites"]] for plan in self.plans[:2])
        self.assertNotEqual(first, second)


class GroundRulesTest(unittest.TestCase):
    def test_a_lake_needs_ground_that_holds_it(self):
        """On the right the hillside lies far below the lake's level, so the lake ends where the ground does."""
        y = np.full((60, 60), 100.)
        y[:, 30:] = 20.
        body = np.ones((60, 60), int)
        kept = songnorway.lakes(y, np.full(y.shape, 100.), body, 10.)
        self.assertTrue(kept[30, 5:25].all())
        self.assertFalse(kept[:, 36:].any())
        self.assertFalse(songnorway.lakes(y, np.full(y.shape, 100.), 0*body, 10.).any())

    def test_a_steep_step_in_the_snow_is_rock(self):
        """Its faces have a mesh of their own that knows no thin snow: a border inside it would show as pale triangles."""
        from track import songalpine
        x = z = np.arange(0., 480., 4.)
        y = np.broadcast_to(14.*np.clip((x-240.)/8., 0., 1.), (120, 120)).copy()
        flat = np.zeros_like(y)
        steep = np.hypot(*np.gradient(y, z, x)) > np.tan(np.radians(songalpine.CLIFF_ANGLE))
        self.assertTrue(steep.any())
        snow, rock, wet, thin = songnorway.layers(x, z, y, flat+100., flat, flat-60., "one", flat)
        self.assertGreater(rock[steep].min(), .5)
        self.assertLess(thin[steep].max(), .2)
        self.assertLess(rock[:, :50].max(), .5)

    def test_a_ridge_divides_two_waters_of_different_height(self):
        x = z = np.arange(0., 1600., 16.)
        level = np.zeros((100, 100))
        level[:, 50:] = 80.
        y = songnorway.divides(x, z, level-14., level, np.full(level.shape, 1e3), "one")
        crest = y[:, 44:56].max(axis=1)
        self.assertGreater(crest.min(), 80.)
        # Its flanks are slopes, not walls, and it leaves waters of one height alone.
        self.assertLess(abs(np.diff(y, axis=1)).max(), 16.*3.)
        same = songnorway.divides(x, z, level*0.-14., level*0., np.full(level.shape, 1e3), "one")
        np.testing.assert_array_equal(same, level*0.-14.)


class KitTest(unittest.TestCase):
    def test_a_swatch_shows_its_own_paint(self):
        """KN5 stores v negated, so a swatch in row k of the picture is read at -v."""
        import io
        from PIL import Image
        with Image.open(io.BytesIO(songnorwaykit.palette())) as image:
            for key, colour in songnorwaykit.SOLID.items():
                u, v = songnorwaykit._swatch(key)*[1., -1.]
                self.assertEqual(image.convert("RGB").getpixel((int(u*image.width), int(v*image.height))), tuple(colour), key)

    def test_every_model_stays_below_acs_vertex_limit(self):
        for role, finishes in songnorwaykit.models().items():
            for part in songnorwaykit.pieces(finishes).values():
                self.assertLess(len(part[0]), 65536, role)


class RailTest(unittest.TestCase):
    """The rails at the pit's access roads and where a lane opens."""

    def test_they_are_norways_own_and_their_beam_faces_the_road_on_both_sides(self):
        from track import songrails, songstructures
        pit, _ = mountain_pass(200., -.02)
        centre, half = pit.deck.centre, pit.deck.width[:, None]*pit.deck.right
        deck = songstructures.Deck(centre, half, songscenery.SHOULDER_WIDTH)
        for sign in (-1, 1):
            nodes = songrails._rail(deck, sign, (300., 500., True, True), "merge_rail", {"rail": 7}, world="norway")
            drawn = [n for n in nodes if n.name.startswith("nocol_norway_merge_rail")]
            self.assertTrue(drawn)
            p = np.concatenate([n.vertices["pos"].astype(float) for n in drawn])
            # The road runs along -z with its middle at x = 0: posts stand behind the beam, away from the road.
            out, high = sign*p[:, 0], p[:, 1]-np.interp(-p[:, 2], -centre[:1201, 2], centre[:1201, 1])
            self.assertLess(np.median(out[high > .5]), np.median(out[high < 0.]), sign)
            # AC culls back faces: the front of the beam has to look at the road on either side.
            for n in drawn:
                a, b, c = n.vertices["pos"].astype(float)[n.indices.reshape(-1, 3)].transpose(1, 0, 2)
                away, front = sign*np.cross(b-a, c-a)[:, 0], sign*(a+b+c)[:, 0]/3.
                self.assertLess(away[front < front.min()+.002].max(), 1e-6, sign)


class RoadTest(unittest.TestCase):
    def test_the_surface_changes_on_plain_road_and_never_repeats_at_once(self):
        vertices = np.stack([np.column_stack((np.full(4000, x), np.zeros(4000), -2.*np.arange(4000.))) for x in (-4., 0., 4.)], axis=1)
        uv = np.stack([np.column_stack((np.full(4000, u), np.arange(4000)/8.)) for u in (0., .5, 1.)], axis=1)
        surface = songdeck.Deck(vertices.reshape(-1, 3), uv.reshape(-1, 2))
        worn = songnorwayroad.courses(surface, "one")
        runs = worn[np.r_[True, np.diff(worn) != 0]]
        self.assertEqual(set(runs), {0, 1, 2, 3})
        self.assertTrue((runs[::2] == songnorwayroad.PLAIN).all())
        marked = runs[1::2]
        self.assertTrue((marked[1:] != marked[:-1]).all())

    def test_yellow_divides_the_directions(self):
        colour, normal = songnorwayroad.surface(songnorwayroad.PLAIN, 2)
        self.assertEqual(colour.shape, normal.shape)
        middle = colour[:, colour.shape[1]//2].reshape(-1, 3).astype(float).mean(axis=0)
        self.assertGreater(middle[0]-middle[2], 60.)


class NorwayTest(unittest.TestCase):
    """The whole landscape of a five kilometre road."""

    @classmethod
    def setUpClass(cls):
        cls.pit = coast_road(5200., climb=45.)
        deck = cls.pit.deck
        cls.plan = songnorwaycoast.survey(cls.pit, "norway", ANALYSIS)
        field = songnorway.runoff(cls.pit, np.full((len(deck.distance), 2), 12.), cls.plan["sites"])
        cls.sides = songscenery.field_edges(deck.centre, deck.width[:, None]*deck.right, cls.pit.width(deck.distance), field)
        _, cls.images, cls.nodes = songmars.scenery(cls.pit, *cls.sides, 0, "norway", "norway", plan=cls.plan)
        cls.temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.temp.cleanup)
        cls.ext = Path(cls.temp.name)
        cls.built = songnorwayside.build(cls.ext, cls.pit, *cls.sides, cls.plan, "norway", ANALYSIS, 9)
        cls.scene = json.loads((cls.ext/"map2lap_norway.json").read_bytes())

    def test_norway_is_chosen_and_never_drawn_by_a_song(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "norway"), "norway")
        self.assertNotIn("norway", songmars.PLANETS)
        self.assertEqual(songlive.options({"kind": "route", "design": "norway"})["design"], "space")

    def ground(self, points):
        x, z, y = self.plan["ground"][:3]
        return songalpinefarm.height(x, z, y, points[:, 0], points[:, 2])

    def test_the_ground_stays_below_the_road(self):
        d = self.pit.deck.distance
        covered = songnorwaycoast.share(self.plan["sites"], d, ("tunnel",), 30.) > 0.
        edges = [songscenery.runoff_edge(self.pit, s) for s in (-1, 1)]
        p = np.concatenate([line[~covered] for line in (self.pit.deck.centre, *edges)])
        self.assertGreater((p[:, 1]-self.ground(p)).min(), .03)

    def test_open_water_lies_beside_the_road(self):
        levels, y = self.plan["levels"], self.plan["ground"][2]
        near = self.plan["ground"][3] < 120.
        self.assertGreater((near & (levels > y+1.)).sum()/near.sum(), .15)

    def test_a_lakes_sheet_never_hangs_over_lower_land(self):
        for node in flat(self.nodes):
            if node.name.startswith("nocol_norway_water_") and not node.name.startswith("nocol_norway_water_0"):
                p = node.vertices["pos"].astype(float)
                x, z, level = self.plan["ground"][0], self.plan["ground"][1], self.plan["levels"]
                i, j = np.searchsorted(x, p[:, 0]-.01).clip(0, len(x)-1), np.searchsorted(z, p[:, 2]-.01).clip(0, len(z)-1)
                stray = (abs(level[j, i]-p[:, 1]) > .5) & (self.ground(p) < p[:, 1]-.5)
                self.assertLess(stray.mean(), .02, node.name)

    def test_the_library_holds_every_placed_model(self):
        names = {n.name for n in kn5.read(self.ext/"map2lap_norway.kn5")["root"].children}
        roles = {row[0] for row in self.scene["rows"]}
        for role in roles:
            self.assertTrue(any(n.startswith(f"nocol_norway_{role}_") for n in names), role)
            if role in self.scene["far"]:
                self.assertTrue(any(n.startswith(f"nocol_norway_{role}far_") for n in names), role)
        self.assertTrue({"rail", "bank", "stake"} <= {r.rstrip("abc") for r in roles})
        self.assertTrue({"cottagea", "cottageb", "cottagec", "cottaged"} & roles)

    def test_nothing_reaches_over_the_road(self):
        kit, deck = songnorwaykit.models(), self.pit.deck
        for row in self.scene["rows"]:
            points = np.concatenate([part[0] for part in kit[row[0]].values()])[::7]
            world = np.array(row[1:4])+points @ np.reshape(row[4:], (3, 3))
            near = np.abs(deck.centre[:, ::2]-np.array(row[1:4:2])).sum(axis=1) < 160.
            if not near.any():
                continue
            gap = np.hypot(*(world[:, None, ::2]-deck.centre[near][None, :, ::2]).transpose(2, 0, 1))
            k = gap.argmin(axis=1)
            over = world[:, 1]-deck.centre[near][k, 1]
            # A street lamp may stand out over the lane, high above every car.
            self.assertFalse(((gap.min(axis=1) < deck.width[near][k]) & (over > -.5) & (over < 5.)).any(), row[0])

    def test_trees_stand_off_the_road_and_out_of_the_water(self):
        feet = np.array([t["pos"] for t in self.plan["trees"]])
        self.assertGreater(len(feet), 200)
        line = self.pit.deck.centre[::4, ::2]
        gap = np.concatenate([np.hypot(*(part[:, None, ::2]-line[None]).transpose(2, 0, 1)).min(axis=1)
                              for part in np.array_split(feet, 20)])
        self.assertGreater(gap.min(), self.pit.deck.width.max()+2.)

    def test_the_pit_lane_and_its_access_roads_are_lit(self):
        lamps = np.array([n.vertices["pos"].astype(float).mean(axis=0) for n in flat(self.built[2]) if n.name.startswith("nocol_norway_street_lens")])
        at = np.arange(-songpit.ACCESS_END+40., songpit.ACCESS_END-40., 4.)
        lane = self.pit.points(at, 0.*at, np.minimum(5.8, .5*self.pit.width(self.pit.station(at))))
        gap = np.linalg.norm(lane[:, None]-lamps[None], axis=2).min(axis=1)
        self.assertLess(gap[abs(at) < songpit.GARAGE_END].max(), 14.)
        self.assertLess(gap.max(), 26.)
        # Posts stand on the pit wall or beyond the lane, never on the asphalt that cars use.
        edge, right, _, _ = self.pit.axes(songnorwayside.PIT_POSTS)
        for k, x in enumerate(songnorwayside.PIT_POSTS):
            foot = edge[k]+songnorwaypit.songalpinepit.PIT_WALL*right[k]
            near = min(np.hypot(row[1]-foot[0], row[3]-foot[2]) for row in self.scene["rows"] if row[0] == "lamppost")
            self.assertLess(near, .3)
            self.assertGreater(min(abs(x-s) for s in songnorwaypit.songalpinepit.STANDS), 4.)

    def test_the_sky_and_the_water_get_their_data(self):
        sky = json.loads((self.ext/"map2lap_norwaysky.json").read_bytes())
        self.assertEqual(sky["sea"], self.plan["water"].sea)
        self.assertTrue(sky["music"]["energy"])
        songnorway.write(self.ext, self.plan)
        self.assertTrue((self.ext/songnorway.CHART_FILE).is_file())

    def test_no_picture_shares_its_name_with_the_grounds(self):
        """The track's file holds them all. Of two pictures under one name AC would show one twice."""
        ground = {name for name, _ in self.images}
        _, fixtures, _ = songnorwaypit.fittings(self.pit, 5, line_material=1)
        self.assertFalse(ground & {name for name, _ in [*fixtures, *self.built[1]]})
        self.assertNotIn(songnorwaykit.RAIL, {*ground, *(name for name, _ in fixtures)})

    def test_names_follow_the_physics(self):
        """Drawn things carry nocol_, so that only walls and roads that are meant to collide do."""
        for node in flat([*self.nodes, *self.built[2]]):
            self.assertRegex(node.name, "^(nocol_|1WALL_|1GRASS_|1ROAD_)", node.name)
            self.assertLess(len(node.vertices), 65536, node.name)


class PitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pit, _ = mountain_pass(200., -.02)

    def test_the_pit_is_norways_own(self):
        materials, images, nodes = songnorwaypit.fittings(self.pit, 5, line_material=1)
        photographic(self, materials, images)
        names = " ".join(n.name for n in flat(nodes))
        for part in ("nocol_norway_pit_", "nocol_norway_pitwall_", "nocol_norway_pitstand_"):
            self.assertIn(part, names)
        self.assertNotIn("alpine", names)

    def test_both_gates_and_the_six_start_lights(self):
        with tempfile.TemporaryDirectory() as folder:
            _, images, nodes = songnorwaypit.gates(self.pit, "Night", Path(folder), 5)
            self.assertTrue((Path(folder)/"startinglights.ini").is_file())
        names = [n.name for n in flat(nodes)]
        for k in range(6):
            self.assertTrue(any(n.startswith(f"KS_START_LIGHT_{k}") for n in names), k)
        for role in ("start", "finish"):
            self.assertTrue(any(n.startswith(f"nocol_norway_gate_{role}_") for n in names), role)
        self.assertLessEqual({"norway_sign_start.jpg", "norway_sign_finish.jpg"}, {name for name, _ in images})


@unittest.skipUnless(shutil.which("luajit"), "luajit is not installed")
class ScriptTest(unittest.TestCase):
    def run_script(self, name, data):
        with tempfile.TemporaryDirectory() as folder:
            for file, content in data.items():
                (Path(folder)/file).write_text(json.dumps(content))
            result = subprocess.run(["luajit", str(ROOT/"engine/tests/songnorway.lua"), str(ROOT/"src/track"/name), folder, name],
                                    capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout+result.stderr)

    music = {"energy": [0., 0., 1., 1.], "energy_dt": 100.}

    def test_scenery_follows_distance_dusk_and_song(self):
        turn = [1, 0, 0, 0, 1, 0, 0, 0, 1]
        rows = [["cottagea", 0, 0, -60, *turn], ["cottageb", 0, 0, -400, *turn], ["sjarka", 0, 0, -80, *turn],
                ["stake", 0, 0, -3000, *turn], ["lighthouse", 0, 0, -900, *turn]]
        self.run_script("map2lap_norway.lua", {"map2lap_norway.json": {
            "rows": rows, "far": {"cottagea": 130, "cottageb": 130, "sjarka": 90, "lighthouse": 260},
            "glow": {"window": [1.7, 1.02, .42]}, "music": self.music}})

    def test_the_sky_takes_over_at_dusk_and_the_aurora_eases_with_the_song(self):
        self.run_script("map2lap_norwaysky.lua", {"map2lap_norwaysky.json": {
            "music": self.music, "sea": -5., "bounds": [-100, -100, 100, 100], "fathoms": 12.}})


if __name__ == "__main__":
    unittest.main()
