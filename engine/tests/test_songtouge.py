"""Touge: a Japanese mountain pass at night with a gutter, guardrails and cedar forest."""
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
from track import kn5, songlive, songmars, songpit, songscenery, songstructures, songtrack  # noqa: E402


class TougeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from track import songtouge
        cls.pit, _ = mountain_pass(60., -.08)
        deck = cls.pit.deck
        cls.field = songtouge.runoff(cls.pit, 12.)
        cls.sides = songscenery.field_edges(deck.centre, deck.width[:, None]*deck.right,
                                            cls.pit.width(deck.distance), cls.field)
        cls.plan = {"room": songtouge.shelf(12.-cls.field)}
        cls.materials, _, cls.nodes = songmars.scenery(cls.pit, *cls.sides, 0, "touge", "touge", plan=cls.plan)

    def test_touge_is_chosen_and_never_drawn_by_a_song(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "touge"), "touge")
        self.assertNotIn("touge", songmars.PLANETS)
        self.assertEqual(songlive.options({"kind": "route", "design": "touge"})["design"], "space")

    def test_a_wheel_drops_into_the_gutter_and_climbs_out_again(self):
        from track import songtouge
        gutters = [n for n in self.nodes if n.name.startswith("1ROAD_touge_gutter_")]
        self.assertEqual({n.name.split("_")[3] for n in gutters}, {"left", "right"})
        deck = self.pit.deck
        # Far from the pit: the channel's rows between the shoulder's edge and the guardrail.
        k = len(deck.centre)//2
        for sign, rim in zip((-1, 1), self.sides):
            inner = songscenery.runoff_edge(self.pit, sign)
            section = songtouge.channel(inner, rim, deck.up)[k]
            np.testing.assert_allclose(section[0], inner[k], atol=1e-6)
            np.testing.assert_allclose(section[-1], rim[k], atol=1e-6)
            depth = (section-inner[k]) @ deck.up[k]
            self.assertLess(depth.min(), -.07)
            self.assertGreater(depth.min(), -.13)
            # No wall for a tyre to catch on: the flanks stay below 50 degrees.
            across = np.linalg.norm(np.diff(section, axis=0)-np.diff(depth)[:, None]*deck.up[k], axis=1)
            self.assertLess((abs(np.diff(depth))/across).max(), 1.2)

    def test_the_ground_stays_below_the_road_and_the_gutter(self):
        from track import songalpinefarm
        x, z, y = self.plan["ground"][:3]
        deck = self.pit.deck
        for sign, rim in zip((-1, 1), self.sides):
            inner = songscenery.runoff_edge(self.pit, sign)
            for t in (0., .5, 1.):
                p = inner+t*(rim-inner)
                self.assertGreater((p[:, 1]-songalpinefarm.height(x, z, y, p[:, 0], p[:, 2])).min(), .1)
        self.assertGreater((deck.centre[:, 1]
                            - songalpinefarm.height(x, z, y, deck.centre[:, 0], deck.centre[:, 2])).min(), .1)

    def test_cedars_stand_close_to_the_road_but_never_on_it_or_in_the_pit(self):
        feet = np.array([[t["pos"][0], t["pos"][2]] for t in self.plan["trees"]])
        self.assertGreater(len(feet), 3000)
        deck = self.pit.deck
        centre, rim = deck.centre[:, ::2], deck.width+songscenery.SHOULDER_WIDTH
        near = np.full(len(feet), np.inf)
        for k in range(len(centre)):
            near = np.minimum(near, np.hypot(*(feet-centre[k]).T)-rim[k])
        self.assertGreater(near.min(), 1.5)
        self.assertLess(np.percentile(near, 2), 9.)
        k = np.flatnonzero(self.pit.width(deck.distance) > 20.)
        back = centre[k]+(rim[k]+12.)[:, None]*deck.right[k][:, ::2]
        self.assertGreater(min(np.hypot(*(feet-p).T).min() for p in back[::8]), 8.)

    def test_the_forest_keeps_half_its_trees_from_60_metres_on(self):
        from track import songtouge
        # A level strip of 6 km with the road along x = 0, so that nothing but the distance thins the forest.
        x, z = np.arange(-500., 501., 10.), np.arange(0., 6001., 10.)
        level = np.zeros((len(z), len(x)))
        away = np.abs(np.broadcast_to(x, level.shape))
        feet = np.array([abs(t["pos"][0]) for t in songtouge.trees(x, z, level, away, [level]*4, 7)])

        def density(near, far):
            return np.count_nonzero((feet >= near) & (feet < far))/(far-near)
        # Bands of 24 m hold four of the rows, which stand 6 m apart.
        self.assertAlmostEqual(density(36., 60.)/density(12., 36.), 1., delta=.05)
        self.assertAlmostEqual(density(80., 128.)/density(12., 60.), .5, delta=.05)
        self.assertLess(density(200., 430.)/density(12., 60.), .4)

    def test_every_open_stretch_has_a_rail_or_a_wall_on_the_collision_line(self):
        from track import songtougeside
        rows = songtougeside.edges(self.pit, *self.sides, self.plan)
        roles = {"rail", "raillong", "wall", "walllong"}
        self.assertLessEqual(roles, {r[0] for r in rows})
        self.assertLessEqual({r[0] for r in rows}, roles | {"frame", "framelong"})
        for row in rows[::7]:
            foot = np.array(row[1:4])
            gap = min(np.linalg.norm(line-foot, axis=1).min() for line in self.sides)
            self.assertLess(gap, 1.6)
        length = {"rail": 4., "raillong": 8., "wall": 4., "walllong": 8., "frame": 4., "framelong": 8.}
        covered = sum(length[r[0]] for r in rows)
        self.assertGreater(covered, 1.7*(self.pit.deck.distance[-1]-2*songpit.ACCESS_END))
        # A wall holds back a slope. A rail stands wherever the ground does not climb.
        self.assertGreater(sum(r[0].startswith("rail") for r in rows), 40)
        self.assertGreater(sum(r[0].startswith("wall") for r in rows), 20)

    def test_the_library_holds_every_placed_model(self):
        from track import songtougeside
        with tempfile.TemporaryDirectory() as folder:
            ext = Path(folder)
            songtougeside.build(ext, self.pit, *self.sides, self.plan, "touge", 0)
            rows = json.loads((ext/"map2lap_touge.json").read_bytes())
            names = [n.name for n in kn5.read(ext/"map2lap_touge.kn5")["root"].children]
            self.assertTrue((ext/"map2lap_places.lua").is_file())
        for model in {r[0] for r in rows}:
            self.assertTrue(any(n.startswith(f"nocol_touge_{model}_") for n in names), model)
        for row in rows:
            # A model with a simple copy names the metres to which its full one shows.
            self.assertEqual(len(row), 13+any(n.startswith(f"nocol_touge_{row[0]}lod_") for n in names), row[0])

    def test_no_two_places_overlap_and_all_lie_on_this_leg_of_the_road(self):
        sites = self.plan["sites"]
        self.assertTrue({"station", "tofu", "lookout", "shrine"} <= {s.role for s in sites})
        for k, a in enumerate(sites):
            for b in sites[:k]:
                if a.sign == b.sign:
                    self.assertGreaterEqual(abs(a.station-b.station), a.half+b.half)

    @unittest.skipUnless(shutil.which("luajit"), "LuaJIT optional")
    def test_scripts_compile(self):
        for name in ("map2lap_touge.lua", "map2lap_places.lua", "map2lap_tougesky.lua"):
            subprocess.run(["luajit", "-bl", str(ROOT/"src/track"/name)], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    unittest.main()
