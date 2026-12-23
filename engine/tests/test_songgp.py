"""Grand Prix: run-off that opens outside the corners, gravel that slows a car, and barriers near and far."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from zipfile import ZipFile

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine")]
from track import kn5, make_track_folder, songgprunoff as runoff, songmars, songpit, songroute, songscenery, songtrack  # noqa: E402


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
        # A ribbon of gravel stops nobody.
        self.assertTrue((plan.trap[..., 0] == plan.trap[..., 1]).all())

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

    def test_a_leg_far_below_leaves_room_for_a_bank_in_between(self):
        def hairpin(grade):
            pit = road([(900, 0), (55*np.pi, np.pi), (900, 0)], False)
            rows = np.stack((pit.deck.centre-pit.deck.width[:, None]*pit.deck.right, pit.deck.centre,
                             pit.deck.centre+pit.deck.width[:, None]*pit.deck.right), axis=1)
            rows[..., 1] += grade*pit.deck.distance[:, None]
            return songpit.PitLane(rows, False)
        level, steep = hairpin(0.), hairpin(.1)
        d = level.deck.distance
        # 270 m before the hairpin's middle the other leg runs 110 m away and 72 m higher.
        row = np.searchsorted(d, 900+27.5*np.pi-360)
        self.assertAlmostEqual(runoff.beside(level.deck)[row, 1], 55.-9.3-.5, delta=.6)
        self.assertAlmostEqual(runoff.beside(steep.deck)[row, 1], .5*(110.-72.)-9.3-.5, delta=.6)
        self.assertEqual(runoff.beside(steep.deck)[row, 0], runoff.WIDEST)
        self.assertGreaterEqual(runoff.beside(steep.deck).min(), runoff.STRAIGHT[0])
        free = np.full((len(d), 2), 200.)
        # The apron keeps its own strip.
        away = abs(steep.offset(d)) > songpit.ACCESS_END
        self.assertTrue((runoff.plan(steep, free, "song").width <= runoff.beside(steep.deck)+1e-6)[away].all())

    def test_a_road_without_corners_has_grass_only(self):
        line = road([(2400, 0)], False)
        plan = runoff.plan(line, np.full((len(line.deck.distance), 2), 200.), "song")
        self.assertEqual(plan.corners, [])
        self.assertTrue((plan.trap[..., 0] == plan.trap[..., 1]).all())


class WideFieldTest(unittest.TestCase):
    """The shared road edges with a bank that fades out, and unchanged without it."""

    def setUp(self):
        self.pit = road([(600, 0), (60*np.pi, np.pi), (600, 0)], True, bank=.05)
        deck = self.pit.deck
        self.road = deck.centre, deck.width[:, None]*deck.right, self.pit.width(deck.distance)

    def test_a_banked_road_does_not_lift_a_far_barrier(self):
        sides = songscenery.field_edges(*self.road, 60., ease=6.)
        flat = songscenery.field_edges(*self.road, 60.)
        for sign, line, plain in zip((-1, 1), sides, flat):
            shoulder = songscenery.runoff_edge(self.pit, sign)
            self.assertLess(abs(line[:, 1]-shoulder[:, 1]).max(), .05*6.+.01)
            np.testing.assert_allclose(line[:, ::2], plain[:, ::2], atol=1e-9)
        self.assertGreater(abs(flat[0][:, 1]).max(), 3.)

    def test_designs_that_do_not_ask_get_the_same_edges(self):
        a = songscenery.field_edges(*self.road, 12.)
        b = songscenery.field_edges(*self.road, 12., None)
        length = np.linalg.norm(self.road[1], axis=1)[:, None]
        np.testing.assert_array_equal(a, b)
        np.testing.assert_allclose(a[0], self.road[0]-self.road[1]*(1+13.8/length))

    def test_a_circuit_finds_room_for_wide_run_off_across_its_seam(self):
        lap = oval().deck
        edge = lap.width[:, None]*lap.right
        room = songroute.fields(lap.centre, edge, 60., .85, circuit=True)
        self.assertEqual(room.max(), 60.)
        np.testing.assert_allclose(room[0], room[-1], atol=1e-6)
        # Inside the half circle of 60 m the strips from both sides must not cross.
        self.assertLess(room[np.searchsorted(lap.distance, 450+30*np.pi), 1], 60.-lap.rim[0])
        self.assertLessEqual(songroute.fields(lap.centre, edge).max(), songscenery.FIELD+1e-9)


def _triangles(node):
    """World corners of a mesh's triangles: (n, 3, 3)."""
    return node.vertices["pos"].astype(float)[node.indices.reshape(-1, 3)]


class LandscapeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from track import songgp
        cls.gp = songgp
        cls.pit = road([(500, 0), (60*np.pi, np.pi), (1000, 0), (60*np.pi, np.pi), (500, 0)], True, bank=.06)
        deck = cls.pit.deck
        edge = deck.width[:, None]*deck.right
        cls.runoff = runoff.plan(cls.pit, songroute.fields(deck.centre, edge, 60., .85, circuit=True), "gp")
        cls.sides = songscenery.field_edges(deck.centre, edge, cls.pit.width(deck.distance), cls.runoff.width, songgp.EASE)
        cls.plan = {"runoff": cls.runoff}
        cls.materials, _, cls.nodes = songmars.scenery(cls.pit, *cls.sides, 0, "gp", "grandprix", plan=cls.plan)

    def test_it_is_chosen_and_never_drawn_by_a_song(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "grandprix"), "grandprix")
        self.assertNotIn("grandprix", songmars.PLANETS)

    def test_its_gravel_drags_and_other_designs_keep_theirs(self):
        def values(world):
            return dict(line.split("=", 1) for line in songtrack.surfaces(world).partition("KEY=GRAVEL\n")[2]
                        .split("\n\n")[0].splitlines() if "=" in line)
        self.assertEqual((values("grandprix")["FRICTION"], values("grandprix")["DAMPING"]), ("0.8", "0.1"))
        self.assertEqual(songtrack.surfaces("alpine"), make_track_folder.SURFACES)
        self.assertEqual((values("alpine")["FRICTION"], values("alpine")["DAMPING"]), ("0.75", "0.02"))

    def test_grass_blades_grow_on_the_meadow_and_never_through_the_gravel(self):
        rows = dict(line.split(" = ", 1) for line in self.gp.CONFIG.splitlines() if " = " in line)
        gravel = next(self.materials[n.material].name for n in self.nodes if n.name.startswith("1GRAVEL_gp_"))
        self.assertIn(gravel, rows["OCCLUDING_MATERIALS"].split(", "))
        from track import songgproad
        paved = {songgproad.material(k, 3)[0].name for k in range(len(songgproad.NAMES))}
        paved |= {songgproad.shoulder_material()[0].name, songgproad.paint_material()[0].name}
        self.assertLessEqual(paved, set(rows["OCCLUDING_MATERIALS"].split(", ")))
        self.assertNotIn(gravel, rows["GRASS_MATERIALS"].split(", "))

    def test_the_bands_face_up_and_reach_from_the_shoulder_to_the_barrier(self):
        ground = [n for n in self.nodes if n.name.startswith(("1GRASS_gp_", "1GRAVEL_gp_"))]
        self.assertTrue(any(n.name.startswith("1GRAVEL_gp_trap_left") for n in ground))
        for node in ground:
            a, b, c = _triangles(node).transpose(1, 0, 2)
            up = np.cross(b-a, c-a)
            self.assertGreater((up[:, 1]/np.linalg.norm(up, axis=1)).min(), .9, node.name)
        for sign, rim in zip((-1, 1), self.sides):
            bands = self.gp.bands(self.pit, self.sides, self.runoff, sign)
            np.testing.assert_allclose(bands[0][1], songscenery.runoff_edge(self.pit, sign), atol=1e-9)
            np.testing.assert_array_equal(bands[-1][2], rim)
            for (_, _, outer), (_, inner, _) in zip(bands, bands[1:]):
                np.testing.assert_allclose(outer, inner, atol=1e-9)

    def test_no_ground_comes_through_the_gravel_or_the_grass(self):
        from track import songalpinefarm
        x, z, y = self.plan["ground"][:3]
        for sign in (-1, 1):
            for _, a, b in self.gp.bands(self.pit, self.sides, self.runoff, sign):
                p = .5*(a+b)
                gap = p[:, 1]-songalpinefarm.height(x, z, y, p[:, 0], p[:, 2])
                self.assertGreater(gap.min(), .02)

    def test_trees_stay_behind_the_barrier(self):
        feet = np.array([t["pos"] for t in self.plan["trees"]])
        self.assertGreater(len(feet), 500)
        self.assertGreater(self.gp.behind(feet[:, 0], feet[:, 2], self.pit, *self.sides).min(), 8.)


class HairpinTest(unittest.TestCase):
    """A Route up a mountain: its upper leg stands on a wall, never on air."""

    def test_a_wall_carries_the_barrier_down_to_the_ground(self):
        from test_songalpine import mountain_pass
        from track import songalpinefarm, songgp
        pit, _ = mountain_pass(22., -.08)
        deck = pit.deck
        edge = deck.width[:, None]*deck.right
        run = runoff.plan(pit, songroute.fields(deck.centre, edge, runoff.WIDEST, runoff.SHARE), "gp")
        sides = songscenery.field_edges(deck.centre, edge, pit.width(deck.distance), run.width, songgp.EASE)
        plan = {"runoff": run}
        _, _, nodes = songmars.scenery(pit, *sides, 0, "gp", "grandprix", plan=plan)
        carried = 0
        for label, rim in zip(("left", "right"), sides):
            faces = np.concatenate([n.vertices["pos"] for n in nodes
                                    if n.name.startswith("nocol_gp_retaining_"+label) and "buttress" not in n.name])
            ground = songalpinefarm.height(*plan["ground"][:3], rim[:, 0], rim[:, 2])
            for row in np.flatnonzero(rim[:, 1]-ground > 1.):
                near = faces[np.hypot(*(faces-rim[row])[:, ::2].T) < 1.]
                self.assertLess(near[:, 1].min(), ground[row]+.05)
                self.assertGreater(near[:, 1].max(), rim[row, 1]-.05)
                carried += 1
        self.assertGreater(carried, 50)


class BuildTest(unittest.TestCase):
    def test_a_circuit_carries_gravel_grass_and_trees_and_no_paint_before_corners(self):
        song = dict(duration=60., window_dt=1., energy=[.2+.7*(i//7 % 2) for i in range(60)], bpm=128.)
        said = []
        with tempfile.TemporaryDirectory() as temp:
            path = songtrack.build_song(song, "Lap", temp, kind="circuit", design="grandprix", say=said.append)
            with ZipFile(path) as archive:
                archive.extractall(temp)
            folder = Path(temp, "content/tracks", path.stem)
            names = [n.name for n in kn5.read(folder/(path.stem+".kn5"))["root"].children]
            for start in ("1GRAVEL_gp_trap_", "1GRASS_gp_verge_", "1WALL_music_boundary_", "nocol_grandprix_pit_", "nocol_grandprix_gate_",
                          "nocol_grandprix_rubber", "KS_START_LIGHT_"):
                self.assertTrue(any(n.startswith(start) for n in names), start)
            self.assertIn("SCRIPT=map2lap_grandprix.lua", (folder/"extension/ext_config.ini").read_text())
            self.assertTrue((folder/"extension/map2lap_grandprix.lua").is_file())
            placed = {row[0] for row in json.loads((folder/"extension/map2lap_grandprix.json").read_text())}
            self.assertLessEqual({"raillong", "walllong", "grandstand"}, placed)
            self.assertIn("DAMPING=0.1", (folder/"data/surfaces.ini").read_text().partition("KEY=GRAVEL")[2][:80])
            self.assertTrue(list((folder/"extension/trees").glob("*.bin")))
            self.assertEqual(json.loads((folder/"ui/ui_track.json").read_text())["map2lap_music_world"], "grandprix")
        self.assertTrue(any(line.startswith("Run-off: ") for line in said))
        self.assertTrue(any(line.endswith(" 0 words") for line in said), said)


if __name__ == "__main__":
    unittest.main()
