"""Grand Prix's furniture: closed barriers that face the road, boards before the corners, stands clear of the track."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine"), str(ROOT / "engine/tests")]
from test_songgp import oval, road  # noqa: E402
from track import (kn5, songgp, songgpcolours, songgpkit, songgppit, songgproad, songgprunoff, songgpside, songpit,  # noqa: E402
                   songrails, songroute, songscenery)

MODELS = ("grandprix", "grandprix_pitlane", "grandprix_pitwall", "grandprix_pitstand", "grandprix_gate")


def track(pit, seed="gp"):
    """Run-off, both collision lines and stands on level ground."""
    deck = pit.deck
    edge = deck.width[:, None]*deck.right
    run = songgprunoff.plan(pit, songroute.fields(deck.centre, edge, songgprunoff.WIDEST, songgprunoff.SHARE, circuit=pit.circuit), seed)
    sides = songscenery.field_edges(deck.centre, edge, pit.width(deck.distance), run.width, songgp.EASE)
    sites = songgpside.choose(pit, sides, run, lambda px, pz: np.zeros(len(px)),
                              lambda px, pz: songgp.behind(px, pz, pit, *sides), seed)
    return run, sides, sites


class KitTest(unittest.TestCase):
    def test_every_finish_of_every_model_has_a_material(self):
        own = {"lens", "sign_start", "sign_finish"}         # songgppit paints these for each track.
        for asset in MODELS:
            for name, parts in songgpkit.pieces(asset).items():
                for key, (points, normals, uv, faces) in parts.items():
                    self.assertLess(faces.max(), len(points))
                    self.assertTrue(np.isfinite(uv).all())
                    if key not in own:
                        material, images = songgpkit.finish(key)
                        self.assertLessEqual({file for *_, file in material.maps}, set(images), (name, key))

    def test_the_palette_shows_a_colour_darker_where_blender_found_less_sky(self):
        picture = np.asarray(songgpkit.palette(), float)
        for key, colour in (("red", songgpcolours.PLAIN["red"]), ("steel", songgpcolours.PLAIN["steel"])):
            (u, dark), (_, lit) = songgpkit.swatch(key, np.array([0., 1.]))
            column = int(u*picture.shape[1])
            # V counts upwards, rows downwards.
            np.testing.assert_allclose(picture[int((1.-lit)*picture.shape[0]), column], colour, atol=2)
            self.assertLess(picture[int((1.-dark)*picture.shape[0]), column].sum(), .4*sum(colour))

    def test_plain_copies_are_cheap(self):
        kit = songgpkit.pieces("grandprix")
        for name in kit:
            if not name.endswith("far"):
                count, plain = (sum(len(p[3]) for p in kit[n].values()) for n in (name, name+"far"))
                self.assertLessEqual(plain, count, name)
                self.assertLessEqual(len(kit[name+"far"]), 4, name)


class RoadsideTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pit = oval()
        cls.run_, cls.sides, cls.sites = track(cls.pit)
        cls.rows = songgpside.edges(cls.pit, *cls.sides, cls.run_, cls.sites)

    def test_the_barrier_is_closed_and_faces_the_road(self):
        centre = self.pit.deck.centre
        for role, x, y, z, *axes in self.rows:
            side, up, look = np.reshape(axes, (3, 3))
            foot = np.array([x, y, z])
            nearest = centre[np.hypot(*(centre-foot)[:, ::2].T).argmin()]
            self.assertGreater(np.dot(look, foot-nearest), 0., role)
            np.testing.assert_allclose(np.cross(side, up), look, atol=1e-6)
        for line, sign in zip(self.sides, (-1, 1)):
            gaps = 0
            pieces = np.array([[*row[1:4], *row[4:7], songgpside.SHORT if row[0] in songgpside.KINDS else songgpside.LONG]
                               for row in self.rows])
            for point in line[::3]:
                offset = point-pieces[:, :3]
                along = np.einsum("ij,ij->i", offset, pieces[:, 3:6])
                off = np.linalg.norm(offset-along[:, None]*pieces[:, 3:6], axis=1)
                gaps += not ((abs(along) < pieces[:, 6]/2+.1) & (off < .25)).any()
            # The garages stand in for the barrier on the right.
            building = 2*songgpside.BUILDING/6. if sign > 0 else 0.
            self.assertLessEqual(gaps, building+2)

    def test_tyres_stand_behind_the_gravel_of_a_hard_corner_and_concrete_along_the_pit_straight(self):
        kinds = songgpside.kinds(self.pit, self.run_, self.sites, -1)
        d = self.pit.deck.distance
        self.assertEqual(songgpside.KINDS[kinds[np.searchsorted(d, 450+30*np.pi)]], "tyres")
        self.assertEqual(songgpside.KINDS[kinds[np.searchsorted(d, 60.)]], "wall")
        # Every change of barrier needs an end piece: no kind runs for a few metres only.
        for part in np.split(d, np.flatnonzero(np.diff(kinds))+1)[1:-1]:
            self.assertGreaterEqual(np.ptp(part), songgpside.RUN-4.)

    def test_boards_count_down_on_the_outside_of_every_hard_corner(self):
        rows = songgpside.boards(self.pit, self.sides, self.run_)
        self.assertEqual(sorted(r[0] for r in rows), sorted(["b200", "b150", "b100", "b50"]*2))
        deck = self.pit.deck
        for role, x, y, z, *axes in rows:
            row = np.hypot(deck.centre[:, 0]-x, deck.centre[:, 2]-z).argmin()
            out = np.array([x, y, z])-deck.centre[row]
            # Both corners turn right, so the board stands left of the road, off the paved shoulder and before the barrier.
            self.assertGreater(-out @ deck.right[row], deck.rim[row]+songscenery.SHOULDER_WIDTH)
            self.assertLess(-out @ deck.right[row], deck.rim[row]+songscenery.SHOULDER_WIDTH+self.run_.width[row, 0])
            forward = np.cross([0., 1., 0.], deck.right[row])
            self.assertGreater(np.dot(axes[6:9], forward), .9)
            ahead = min((c.start-deck.distance[row]) % deck.distance[-1] for c in self.run_.corners)
            self.assertAlmostEqual(ahead, int(role[1:]), delta=3.)

    def test_stands_face_the_garages_and_none_is_on_the_track(self):
        roles = [s.role for s in self.sites]
        self.assertGreaterEqual(roles.count("grandstand"), 2)
        self.assertGreaterEqual(roles.count("bleachers"), 1)
        for site in self.sites:
            u, v = (g.ravel() for g in np.meshgrid(np.linspace(-site.half, site.half, 9), np.linspace(1., site.depth, 6)))
            points = np.stack([site.at(a, b) for a, b in zip(u, v)])
            self.assertGreater(songgp.behind(points[:, 0], points[:, 2], self.pit, *self.sides).min(), .4, site.role)
            if site.role == "grandstand":
                self.assertEqual(site.sign, -1)

    def test_the_library_holds_every_placed_model_with_its_plain_copy(self):
        with tempfile.TemporaryDirectory() as temp:
            line = songgpside.build(Path(temp), self.pit, *self.sides, {"runoff": self.run_, "sites": self.sites}, "gp")
            rows = json.loads(Path(temp, "map2lap_grandprix.json").read_text())
            names = [n.name for n in kn5.read(Path(temp, "map2lap_grandprix.kn5"))["root"].children]
        self.assertIn("metre boards", line)
        for role in {r[0] for r in rows}:
            for name in (role, role+"far"):
                self.assertTrue(any(n.startswith(f"nocol_gp_{name}_") for n in names), name)
        self.assertTrue(any(r[0] == "c1" for r in rows))

    def test_a_route_without_corners_still_gets_a_closed_barrier(self):
        pit = road([(1600, 0)], False)
        run, sides, sites = track(pit)
        self.assertGreater(len(songgpside.edges(pit, *sides, run, sites)), 300)
        self.assertEqual(songgpside.boards(pit, sides, run), [])


class PitTest(unittest.TestCase):
    def test_the_garages_hide_the_divider_and_draw_their_furniture_only_nearby(self):
        materials, images, nodes = songgppit.fittings(oval(), 40, 7)
        self.assertTrue(all(not n.renderable for n in nodes if n.name.startswith("1WALL_")))
        bays = [n for n in nodes if n.name.startswith("nocol_grandprix_bay")]
        self.assertTrue(bays and all(n.lod_out == songgppit.INSIDE for n in bays))
        self.assertIn(songpit.BOX_LIGHT, [m.name for m in materials])
        names = {name for name, _ in images}
        self.assertTrue(all(file in names for m in materials for *_, file in m.maps))
        self.assertTrue(all(7 == n.material or 40 <= n.material < 40+len(materials) for n in nodes))

    def test_the_gantry_carries_the_start_lights_and_an_open_stage_has_a_finish(self):
        for pit, finish in ((oval(), False), (road([(2400, 0)], False), True)):
            with tempfile.TemporaryDirectory() as temp:
                _, _, nodes = songgppit.gates(pit, "Song", Path(temp), 0)
                self.assertTrue(Path(temp, "startinglights.ini").is_file())
            names = {n.name for n in nodes}
            self.assertGreaterEqual(sum(n.startswith("KS_START_LIGHT_") for n in names), 5)
            self.assertEqual(any("gate_finish" in n for n in names), finish)

    def test_rails_at_the_pit_mouths_turn_their_beam_to_the_lane(self):
        vertices, faces = songrails.module("grandprix")
        self.assertAlmostEqual(float(np.ptp(vertices["pos"][:, 0])), 4., delta=.05)
        self.assertLess(faces.max(), len(vertices["pos"]))


class RoadTest(unittest.TestCase):
    def test_the_racing_line_swings_out_cuts_the_apex_and_stays_on_the_road(self):
        pit = oval()
        line, d = songgproad.racing_line(pit), pit.deck.distance
        self.assertLessEqual((abs(line)-(pit.deck.width-songgproad.MARGIN)).max(), 1e-9)
        # A right-hand half circle: from the left edge to the right one.
        # Cars turn in about forty metres before the bend.
        self.assertLess(line[np.searchsorted(d, 390)], -5.)
        self.assertGreater(line[np.searchsorted(d, 450+30*np.pi)], 4.)
        self.assertAlmostEqual(line[0], line[-1], delta=.05)
        self.assertLess(abs(np.diff(line)/np.diff(d)).max(), .25)

    def test_the_rubber_lies_just_above_the_deck_and_faces_up(self):
        pit = oval()
        deck = pit.deck
        edge = deck.width[:, None]*deck.right
        nodes = songgproad.rubber(pit, np.stack((deck.centre-edge, deck.centre, deck.centre+edge), axis=1), 3)
        for node in nodes:
            points = node.vertices["pos"]
            np.testing.assert_allclose(points[:, 1], songgproad.LIFT, atol=1e-4)
            a, b, c = points[node.indices.reshape(-1, 3)].transpose(1, 0, 2)
            self.assertGreater(np.cross(b-a, c-a)[:, 1].min(), 0.)

    def test_a_race_track_has_no_lane_lines(self):
        colour, _ = songgproad.surface(songgproad.PLAIN, 4)
        self.assertLess(colour.max(axis=(0, 2)).mean(), 200)
        self.assertLess(np.asarray(colour, float).mean(axis=(0, 2)).max(), 90)


if __name__ == "__main__":
    unittest.main()
