"""Urban frontage, gaps between districts and foundations on Rio's slopes."""

from pathlib import Path
import sys
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from track import songpit, songscenery, songstructures, songfavelas as fav


def neighbourhood():
    """A sloping, banked road surrounded by side valleys, a forest and two dense street passages. Pure."""
    d = np.arange(0., 3101., 2.)
    c = np.stack((0*d, .045*d, -d), axis=1)
    right = np.stack((0*d+4., .21*np.sin(d/50.), 0*d), axis=1)
    pit = songpit.PitLane(np.stack((c-right, c, c+right), axis=1), False)
    forest = [(1820., 2140.)]
    widths = fav.runoff(pit, 12., forest)
    sides = songscenery.field_edges(c, right, pit.width(pit.deck.distance), widths)
    x, z = np.arange(-500., 501., 5.), np.arange(-3600., 501., 5.)
    y = -.045*z[:, None] + .49*np.maximum(0., abs(x)-32.)-.5
    plan = {"terrain": (x, z, y, None), "trees": []}
    return pit, sides, forest, plan


class BairrosTest(unittest.TestCase):
    def test_return_roads_and_the_corner_of_a_shop_are_kept_clear(self):
        from track import songbairros as town

        pit, sides, _, _ = neighbourhood()
        plots = town.Plots(sides)
        position = np.array([14., 0., -1900.])
        frame = np.array([[0., 0., -1.], [0., 1., 0.], [1., 0., 0.]])
        self.assertFalse(plots.room(position, frame, 12., 15.))  # touches the forest verge
        self.assertTrue(plots.room(position, frame, 12., 8.))
        plots.reserve(position, frame, 12., 8.)
        self.assertFalse(plots.room(position+[4., 0., 5.], frame, 4., 2.))
        turn = frame.copy()
        turn[[0, 2]] = (frame[[0, 2]] + frame[[2, 0]]*np.array([[1.], [-1.]]))/np.sqrt(2.)
        self.assertFalse(plots.room(position+[6., 0., 6.], turn, 5., 5.))
        self.assertTrue(plots.room(position+[8., 0., 6.], turn, 5., 5.))
        self.assertFalse(plots.room([24., 0., -pit.origin], frame, 4., 4.))  # wide pit apron
        self.assertTrue(plots.room([-14., 0., -pit.origin], frame, 4., 4.))

    def test_street_foundations_do_not_hang_over_a_return_below(self):
        from track import songbairros as town

        pit, sides, forest, plan = neighbourhood()
        x, z, y, _ = plan["terrain"]
        # A retaining wall instead of a hillside behind the right-hand pavement.
        y[(x[None, :] >= 15.) & (z[:, None] < -1200.) & (z[:, None] > -1700.)] -= 14.
        scene = town.streets(pit, sides, forest, plan, "rio")
        homes = [x for role, x, _, z, *_ in scene.rows if role in town.dimensions() and -1660. < z < -1240.]
        self.assertGreater(len(homes), 25)
        self.assertLess(max(homes), 0.)

    def test_dense_colourful_frontages_and_street_furniture_give_way_to_forest(self):
        from track import songbairros as town

        pit, sides, forest, plan = neighbourhood()
        streets = town.streets(pit, sides, forest, plan, "rio")
        rows = streets.rows
        self.assertEqual(rows, town.streets(pit, sides, forest, plan, "rio").rows)
        parts = songstructures._parts("favelas")
        houses = [r for r in rows if r[0] in parts and not r[0].startswith("morro")]
        self.assertGreater(len(houses), 425)
        self.assertEqual(len({h[0] for h in houses}), 20)
        self.assertGreater(len(rows)-len(houses), 450)
        self.assertTrue({"cafe", "kiosk", "fruit", "pots", "scooter", "moto", "bin", "steps", "mural",
                         "laundry", "crates", "board", "shutter", "pole", "hydrant", "bollard"} <= {r[0] for r in rows})
        for row in rows:
            role, x, y, z = row[:4]
            station = -z*np.hypot(1., .045)
            edge = np.interp(station, pit.deck.distance, sides[int(x > 0)][:, 0])
            self.assertGreater(abs(x), abs(edge)+.04, role)
            self.assertFalse(1900. < station < 2060., role)
            axes = np.reshape(row[4:], (3, 3))
            self.assertGreater(np.linalg.det(axes), .52)
            if role in parts:
                self.assertGreater(np.sign(x)*axes[2, 0], .85)
                self.assertGreater(abs(x)-abs(edge), 4.)
                self.assertLess(abs(x)-abs(edge), 11.)
                self.assertLess(abs(y+.045*z), 3.)
        for side in (-1, 1):
            wall = [r for r in houses if side*r[1] > 0 and 1010 < -r[3] < 1800]
            self.assertGreater(len(wall), 60)
            self.assertGreater(np.std([abs(r[1]) for r in wall]), .55)
            self.assertFalse(any(a[0] == b[0] for a, b in zip(wall, wall[1:])))
            self.assertGreater(len(streets.poles[side]), 57)

    def test_hillside_modules_step_up_the_mountain_and_have_closed_foundations(self):
        from track import songbairros as town, songtijuca

        pit, sides, forest, plan = neighbourhood()
        streets = town.streets(pit, sides, forest, plan, "rio")
        before = len(streets.rows)
        town.hills(streets, pit, forest, plan, "rio")
        groups = town.groups()
        self.assertGreaterEqual(len(groups), 12)
        background = streets.rows[before:]
        self.assertGreater(len(background), 600)
        self.assertGreater(len([r for r in background if r[0] in groups]), 350)
        self.assertGreater(max(row[2]+.045*row[3] for row in background), 50.)
        for key, (v, f) in groups.items():
            self.assertLess(len(f), 1350)
            self.assertGreater(np.ptp(v["pos"][:, 0]), 16.)
        modules = songstructures._parts("favelas") | groups
        for role, x, y, z, *matrix in background[::7]:
            p = modules[role][0]["pos"]
            p = p[p[:, 1] < -5.] @ np.reshape(matrix, (3, 3)) + [x, y, z]
            self.assertTrue(len(p))
            ground = songtijuca.height(plan["terrain"], p[:, 0], p[:, 2])
            self.assertLess(np.max(p[:, 1]-ground), -.03)
            self.assertGreater(np.min(abs(p[:, 0])), 6.)

    def test_canopy_closes_near_the_road_and_trunks_clear_the_garages_and_buildings(self):
        from track import songbairros as town

        pit, sides, zones, plan = neighbourhood()
        streets = town.streets(pit, sides, zones, plan, "rio")
        town.hills(streets, pit, zones, plan, "rio")
        town.plant(streets, pit, sides, zones, plan, "rio")
        forest = [t for t in plan["trees"] if -2100. < t["pos"][2] < -1860.]
        self.assertGreater(len(forest), 390)
        garden = [t for t in forest if abs(t["pos"][0]) < 13.]
        self.assertGreater(len(garden), 80)
        self.assertTrue({"rio_banana", "rio_embauba", "rio_jucara"} <= {t["model"] for t in garden})
        for item in plan["trees"]:
            x, _, z = item["pos"]
            side = sides[int(x > 0)]
            outer = np.interp(-z, -side[:, 2], abs(side[:, 0]))
            self.assertGreater(abs(x), outer+.35)

    def test_wire_bundles_meet_masts_and_keep_headroom_across_the_street(self):
        from track import songbairros as town, songpostes

        pit, sides, zones, plan = neighbourhood()
        streets = town.streets(pit, sides, zones, plan, "rio")
        wires = songpostes.cables(streets, pit, "rio")
        self.assertGreater(len(wires), 1400)
        across = [(p, q, sag) for p, q, sag, radius in wires if p[0]*q[0] < 0.]
        self.assertGreater(len(across), 45)
        for p, q, sag in across:
            self.assertGreater(sag, .15)
            self.assertGreater(min(p[1]+.045*p[2], q[1]+.045*q[2])-sag, 5.3)
            self.assertGreater(min(abs(z+pit.origin) for z in [p[2], q[2]]), pit.access_end)
        poles = [site.foot for side in (-1, 1) for site in streets.poles[side]]
        for p, q, sag, radius in wires[::11]:
            self.assertLess(np.linalg.norm(p-q), 43.)
            self.assertLess(radius, .05)
            self.assertGreater(sag, 0.)
            self.assertLess(np.linalg.norm(np.array(poles)[:, ::2]-p[::2], axis=1).min(), 1.)
        nodes = songpostes.bundles(wires, 11)
        self.assertTrue(all(n.material == 11 and len(n.vertices) <= 65535 for n in nodes))
        self.assertTrue(all(np.isfinite(n.vertices["normal"]).all() for n in nodes))
        self.assertTrue(all(np.ptp(n.vertices["pos"][:, 2]) < 510. for n in nodes))

    def test_instanced_library_contains_each_street_module_once_and_emits_night_lights(self):
        import json
        import tempfile
        from track import kn5

        pit, sides, zones, plan = neighbourhood()
        with tempfile.TemporaryDirectory() as path:
            ext = Path(path)
            paint, images, nodes = fav.build(ext, pit, *sides, zones, plan, "rio", 20)
            library = kn5.read(ext / "map2lap_favelas.kn5")
            rows = json.loads((ext / "map2lap_favelas.json").read_text())
            self.assertGreater(len(rows), 1600)
            expected = {r[0] for r in rows}
            expected.update(r[0]+"lod" for r in rows if len(r) == 14)
            actual = {n.name.split("_")[2] for n in kn5.walk_meshes(library["root"])}
            self.assertEqual(expected, actual)
            self.assertTrue({"loja1lod", "motolod", "polelod", "garage"} <= actual)
            self.assertEqual(sum(r[0] == "garage" for r in rows), 20)
            self.assertEqual(len(library["textures"]), 2)
            lights = json.loads((ext / "map2lap_wet.json").read_text())
            self.assertEqual(len(lights), sum(r[0] == "pole" for r in rows))
            self.assertTrue((ext / "map2lap_glints.png").exists())
            self.assertIn("NIGHT_SMOOTH", fav.CONFIG)
            self.assertTrue(all(20 <= n.material < 20+len(paint) for n in nodes))
            for role in ("curb", "pavement", "wire", "glass", "retaining"):
                self.assertTrue(any(n.name.startswith("nocol_favelas_"+role) for n in nodes), role)
            edges = [n for n in nodes if n.name.startswith("nocol_favelas_curb")]
            for edge, rim in zip(edges, sides):
                p = edge.vertices["pos"].reshape(-1, 2, 3)
                np.testing.assert_allclose(p[:, 0, ::2], rim[:, ::2], atol=.0002)
                self.assertTrue((p[:, 0, 1] < rim[:, 1]).all())
                self.assertTrue((p[:, 1, 1] > rim[:, 1]+.12).all())
                self.assertGreater(np.ptp(p[:, 1, 1]-rim[:, 1]), .42)
