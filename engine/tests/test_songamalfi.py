"""The Amalfi coast design: a cliff road with the sea always on one side, villages stacked on the slope and warm stone."""

import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT/"src"), str(ROOT/"engine/tests")]
from track import songamalfi, songamalfipaint, songamalfiroad, songcostiera, songhalongbay, songmars, songpit, songrails, songrooms, songscenery, songstructures, songtrack  # noqa: E402
from track.songkarst import height  # noqa: E402


def road(circuit=False, half=4.):
    """A winding cliff road, or a closed lap, with its field edges and villages: (pit, left, right, zones). Pure."""
    if circuit:
        a = np.linspace(0., 2.*np.pi, 1501)[:-1]
        r = 480.+60.*np.sin(3.*a)
        centre = np.stack((r*np.cos(a), 40.+12.*np.sin(a), r*np.sin(a)), axis=1)
        forward = np.roll(centre, -1, axis=0)-np.roll(centre, 1, axis=0)
    else:
        d = np.arange(0., 3001., 2.)
        centre = np.stack((260.*np.sin(d/3000.*np.pi)+60.*np.sin(d/260.), 40.+.02*d, -d), axis=1)
        forward = np.gradient(centre, axis=0)
    side = np.cross(forward, [0., 1., 0.])
    side *= half/np.linalg.norm(side, axis=1, keepdims=True)
    pit = songpit.PitLane(np.stack((centre-side, centre, centre+side), axis=1), circuit)
    zones = songamalfi.quarters(pit, songstructures.tunnel_layout(pit.deck, circuit, pit, songscenery.FIELD))
    field = songamalfi.runoff(pit, np.full((len(centre), 2), songscenery.FIELD), zones)
    left, right = songscenery.field_edges(centre, side, pit.width(pit.deck.distance), field)
    return pit, left, right, zones


def scene(**more):
    """The finished ground of road(): (pit, left, right, zones, plan)."""
    pit, left, right, zones = road(**more)
    x, z, y, clearance = songmars.terrain(pit.deck, "gulf", rims=(left, right), world="amalfi")
    plan = {"room": songamalfi.pavement(pit.deck.distance, zones, songscenery.FIELD), "zones": zones}
    grid = songcostiera.shape(x, z, y, clearance, "gulf", plan, (pit, left, right, plan["room"]))
    plan["terrain"], plan["rice"] = grid[:4], np.zeros_like(grid[2])
    return pit, left, right, zones, plan


class AmalfiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pit, cls.left, cls.right, cls.zones, cls.plan = scene()
        cls.coast, _, cls.discs = songamalfi.settle(cls.pit, (cls.left, cls.right), cls.zones, cls.plan, "gulf")

    def beside(self, pit, plan, out, sign):
        """Ground height out metres beside every fifth deck row away from the ends."""
        rows = np.arange(100, len(pit.deck.distance)-100, 5)
        _, right, _ = pit.deck.frame(pit.deck.distance[rows])
        p = pit.deck.centre[rows]+sign*out*right
        return height(plan["terrain"], p[:, 0], p[:, 2]), pit.deck.centre[rows, 1]

    def test_a_daylight_choice_for_both_layouts_that_no_song_draws_by_itself(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "amalfi"), "amalfi")
        self.assertIn("amalfi", songscenery.DAYLIGHT)
        self.assertNotIn("amalfi", songmars.PLANETS)

    def test_the_sea_keeps_to_one_side_and_the_mountain_to_the_other(self):
        for circuit in (False, True):
            pit, _, _, _, plan = scene(circuit=True) if circuit else (self.pit, None, None, None, self.plan)
            side = plan["side"]
            land, deck = self.beside(pit, plan, 90., -side)
            # Two legs of a winding road may face each other across a cove, so not every single row is high.
            self.assertGreater(np.mean(land > deck+8.), .85, circuit)
            water, deck = self.beside(pit, plan, 130., side)
            self.assertGreater(np.mean(water < plan["sea"]), .7, circuit)

    def test_a_lap_has_the_mountain_inside(self):
        pit, *_, plan = scene(circuit=True)
        _, right, _ = pit.deck.frame(0.)
        outside = pit.deck.centre[0]+plan["side"]*30.*right
        self.assertGreater(np.hypot(outside[0], outside[2]), np.hypot(pit.deck.centre[0, 0], pit.deck.centre[0, 2]))

    def test_the_sea_lies_far_below_and_reaches_the_edge_on_its_side(self):
        x, z, y, _ = self.plan["terrain"]
        level = self.plan["sea"]
        lowest = min(line[:, 1].min() for line in (self.left, self.right, self.pit.deck.centre))
        self.assertAlmostEqual(lowest-level, songcostiera.FREEBOARD)
        self.assertLess(max(y[0].max(), y[-1].max(), y[:, 0].max(), y[:, -1].max()), level)

    def test_the_ground_never_stands_over_the_road(self):
        x, z, y, _ = self.plan["terrain"]
        for t in np.linspace(0., 1., 9):
            p = self.left+t*(self.right-self.left)
            self.assertLess((height((x, z, y), p[:, 0], p[:, 2])-p[:, 1]).max(), .05)

    def test_every_placed_model_exists_and_the_coast_has_its_things(self):
        roles = {r[0] for r in self.coast.rows+self.coast.rocks}
        known = set(songamalfi.KIT.models()) | set(songamalfi.songhalongkit.TOWERS)
        self.assertLessEqual({r for r in roles if not r.startswith("tunnel") or r == "tunnellamp"}, known)
        for wanted in ("casa1", "casa4", "hotel", "church", "terrazza", "stairs", "vespa1", "cinquecento1", "macera1", "stand1", "shrine",
                       "lamp", "garland", "luminaria", "gozzo1", "yacht2", "ferry", "garage1", "tower1"):
            self.assertIn(wanted, roles)

    def test_villages_climb_the_slope(self):
        # Rows above one another are the picture of this coast: many floors well above the road and some below it.
        deck = self.pit.deck.centre
        lift = np.array([y-deck[np.argmin(np.hypot(deck[:, 0]-x, deck[:, 2]-z)), 1] for role, x, y, z, _ in self.coast.homes
                         if role.startswith("casa")])
        self.assertGreater(len(lift), 60)
        self.assertGreater(np.sum(lift > 8.), 25)
        self.assertGreater(np.sum(lift < -4.), 6)

    def test_houses_keep_off_the_road(self):
        deck = self.pit.deck
        for role, x, y, z, radius in self.coast.homes:
            gap = np.hypot(deck.centre[:, 0]-x, deck.centre[:, 2]-z)
            i = np.argmin(gap)
            self.assertGreater(gap[i], radius+deck.width[i]+songscenery.SHOULDER_WIDTH-.3, role)

    def test_boats_float_on_open_water(self):
        x, z, y, _ = self.plan["terrain"]
        level = self.plan["sea"]
        for row in self.coast.rows:
            if row[0].startswith(("yacht", "ferry", "runabout", "buoys")) and x[0] < row[1] < x[-1] and z[0] < row[3] < z[-1]:
                self.assertAlmostEqual(row[2], level, places=3)
                self.assertLess(height((x, z, y), row[1], row[3]), level-.4, row[0])

    def test_the_library_uses_only_known_paints(self):
        for role, parts in songamalfi.KIT.models().items():
            for key in parts:
                self.assertTrue(key in songamalfipaint.SURFACES or key in songamalfipaint.SOLID, f"{role} {key}")

    def test_every_house_has_rooms_to_light_and_the_same_ones_far_away(self):
        homes = [[r] for r in songamalfi.KIT.models() if r.startswith(songamalfi.HOMES) and not r.endswith("lod")]
        rooms = json.loads(songrooms._files(homes, "amalfi")["map2lap_rooms.json"])
        for role, in homes:
            self.assertGreaterEqual(len(rooms[role]), 4, role)
            self.assertEqual(len(rooms[role]), len(rooms[role+"lod"]), role)

    def test_the_parapet_is_its_own_model_and_fits_the_ribs_of_the_rail(self):
        self.assertEqual(songrails.sheet("amalfi"), "amalfi_rail.jpg")
        vertices, faces = songstructures._parts("amalfi_rail")["amalfi"]
        low, high = vertices["pos"].min(axis=0), vertices["pos"].max(axis=0)
        np.testing.assert_allclose((low[0], high[0]), (-2., 2.), atol=1e-4)
        # Low enough that a driver looks over it at the sea.
        self.assertTrue(.65 < high[1] < .85)

    def test_all_road_paint_is_white(self):
        for kind in range(len(songamalfiroad.NAMES)):
            colour, normal = songamalfiroad.surface(kind, 2, 4.)
            self.assertEqual(colour.shape, normal.shape)
            middle = colour[:, colour.shape[1]//2-2:colour.shape[1]//2+2].reshape(-1, 3).astype(float)
            bright = middle[middle.sum(axis=1) > np.percentile(middle.sum(axis=1), 80)].mean(axis=0)
            self.assertLess(np.ptp(bright), 30., songamalfiroad.NAMES[kind])

    @unittest.skipUnless(shutil.which("luajit"), "luajit is not installed")
    def test_the_scenery_script_loads_models_and_runs_with_the_song(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            identity = [1., 0., 0., 0., 1., 0., 0., 0., 1.]
            rows = [["yacht1", 0., 2., 50., *identity, 110, 480], ["casa1", 0., 5., 900., *identity, 75, 330],
                    ["stack", 0., 2., 1500., *identity, 260, 900], ["vespa1", 0., 5., 3000., *identity, 45, 180]]
            (folder/"map2lap_amalfi.json").write_text(json.dumps({"rows": rows, "music": {"energy": [0., 1.], "energy_dt": 1.},
                                                                  "sea": 2., "bounds": [-600., -600., 1200., 1200.]}))
            result = subprocess.run(["luajit", str(ROOT/"engine/tests/songamalfi.lua"), str(ROOT/"src/track/map2lap_amalfi.lua"), str(folder)],
                                    capture_output=True, text=True, timeout=60)
            self.assertEqual(result.returncode, 0, result.stdout+result.stderr)

    def test_every_kind_of_model_has_a_range_in_the_script(self):
        source = (ROOT/"src/track/map2lap_amalfi.lua").read_text()
        named = set(re.findall(r"(\w+)=(?:true|\d+|\{\.)", source))
        kinds = {re.match("[a-z]+", role)[0].removesuffix("lod") for role in songamalfi.KIT.models()}
        self.assertLessEqual(kinds, named)

    def test_play_refreshes_the_scenery_scripts(self):
        from app import musictrack
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            ext = folder/"extension"
            ext.mkdir()
            (folder/"ui").mkdir()
            (folder/"ui/ui_track.json").write_text(json.dumps({"map2lap_music_world": "amalfi"}))
            for name in ("map2lap_amalfi.json", "map2lap_amalfi.kn5", "map2lap_song.ogg"):
                (ext/name).touch()
            musictrack.prepare_playback(folder, "stage")
            self.assertTrue((ext/"map2lap_amalfi.lua").is_file() and (ext/"map2lap_coast.lua").is_file())


if __name__ == "__main__":
    unittest.main()
