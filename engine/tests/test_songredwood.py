"""Redwood: a road between giant trees, one of which it runs through."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_songalpine import mountain_pass  # noqa: E402
from track import kn5, songlive, songmars, songscenery, songtrack  # noqa: E402


def drawn(name):
    """Vertex positions and atlas columns of a shipped tree's finest level in model metres."""
    from scenery import treefx
    part = treefx.read_bin(ROOT/"assets/music"/(name+".bin"))["lods"][0]["parts"][0]
    return part["pos"], part["uv"][:, 0]


def trunk(name):
    """The corners of a shipped redwood's trunk: its rows run the bark from the atlas's column .53 to .97."""
    pos, u = drawn(name)
    return pos[(u >= .529) & (u <= .971) & ~((u > .59) & (u < .66))]


def limbs(name):
    """The height above which a shipped redwood is dense with needles, whose sprays lie left of the bark in the atlas."""
    pos, u = drawn(name)
    return np.percentile(pos[u < .5][:, 1], 3)


class GiantsTest(unittest.TestCase):
    def test_a_short_round_circuit_can_have_no_straight_for_a_drive_through_tree(self):
        from track import songpit, songredwood
        # A bend tighter than the arch allows, with the pit either side of the lap seam.
        angle = np.linspace(0., 2*np.pi, 601)
        radial = np.column_stack((np.sin(angle), 0.*angle, np.cos(angle)))
        mid, edge = 190.*radial, 6.*radial
        pit = songpit.PitLane(np.stack((mid-edge, mid, mid+edge), axis=1), True)
        deck = pit.deck
        field = songredwood.runoff(pit, 12.)
        sides = songscenery.field_edges(deck.centre, deck.width[:, None]*deck.right, pit.width(deck.distance), field)
        grid = np.linspace(-300., 300., 61)
        trees = songredwood.features(grid, grid, np.zeros((len(grid), len(grid))), (pit, *sides), "round")
        self.assertTrue(trees)
        self.assertFalse(any(f.role in songredwood.ARCHES for f in trees))
        self.assertTrue(all(0 <= f.station <= deck.distance[-1] for f in trees))

    def test_the_wind_leaves_a_giants_trunk_standing(self):
        """CSP moves a trunk by up to .5 h^3 of its frame's height, h being the point's share of that height."""
        from scenery import treefx
        for name in ("redwood_a", "redwood_b", "redwood_c", "redwood_d", "redwood_crown"):
            tree = treefx.read_bin(ROOT/"assets/music"/(name+".bin"))
            top = max(np.asarray(part["pos"])[:, 1].max() for lod in tree["lods"] for part in lod["parts"])
            with zipfile.ZipFile(ROOT/"assets/music"/(name+".bin")) as archive:
                frame = float(re.search(rb"HEIGHT=([\d.]+)", archive.read("tree.ini"))[1])
            self.assertLess(.5*frame*(top/frame)**3, .05*top, name)
            # The Editor shows the tree's own size.
            self.assertAlmostEqual(tree["height"], top, delta=.01)


class RedwoodTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from track import songredwood
        cls.pit, _ = mountain_pass(60., -.04)
        deck = cls.pit.deck
        field = songredwood.runoff(cls.pit, 12.)
        cls.sides = songscenery.field_edges(deck.centre, deck.width[:, None]*deck.right, cls.pit.width(deck.distance), field)
        cls.plan = {}
        songmars.scenery(cls.pit, *cls.sides, 0, "redwood", "redwood", plan=cls.plan)

    def off_road(self, points):
        """Metres from each point (x, z) to the nearest shoulder's outer edge."""
        deck = self.pit.deck
        rim = deck.width+songscenery.SHOULDER_WIDTH
        near = np.full(len(points), np.inf)
        for k in range(len(rim)):
            near = np.minimum(near, np.hypot(*(points-deck.centre[k, ::2]).T)-rim[k])
        return near

    def test_redwood_is_chosen_and_never_drawn_by_a_song(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "redwood"), "redwood")
        self.assertNotIn("redwood", songmars.PLANETS)
        self.assertEqual(songlive.options({"kind": "route", "design": "redwood"})["design"], "space")

    def test_giants_crowd_the_road_without_touching_it(self):
        from track import songredwood
        giants = [t for t in self.plan["trees"] if t["model"] in songredwood.GIANTS]
        self.assertGreater(len(giants), 1500)
        feet = np.array([[t["pos"][0], t["pos"][2]] for t in giants])
        reach = np.array([songredwood.reach(t) for t in giants])
        gap = self.off_road(feet)-reach
        self.assertGreater(gap.min(), 0.)
        # Along 4.8 km of road and both of its sides a trunk stands within three metres every fifty metres or less.
        self.assertGreater((gap < 3.).sum(), 190)

    def test_the_forest_keeps_six_trees_in_ten_from_a_hundred_metres_on(self):
        from track import songredwood
        # A level strip of 6 km with the road along x = 0, so that nothing but the distance thins the forest.
        x, z = np.arange(-500., 501., 10.), np.arange(0., 6001., 10.)
        level = np.zeros((len(z), len(x)))
        away = np.abs(np.broadcast_to(x, level.shape))
        feet = np.array([abs(t["pos"][0]) for t in songredwood.trees(x, z, level, away, [level]*4, 7)])

        def density(near, far):
            return np.count_nonzero((feet >= near) & (feet < far))/(far-near)
        # Young trees take the place of the giants on the hills, so the whole forest stays at that density.
        for near, far in ((120., 200.), (200., 300.), (300., 420.)):
            self.assertAlmostEqual(density(near, far)/density(20., 100.), .6, delta=.07, msg=(near, far))

    def test_every_giant_beside_the_road_wears_a_sleeve(self):
        from track import songredwood, songredwoodside
        rows = songredwoodside.sleeves(self.plan)
        feet = {(round(r[1], 1), round(r[3], 1)) for r in rows}
        for tree in self.plan["trees"]:
            if tree["model"] in songredwood.GIANTS and tree["near"] < songredwood.SLEEVES-1.:
                self.assertIn((round(tree["pos"][0], 1), round(tree["pos"][2], 1)), feet)

    def test_giants_far_from_the_road_wear_no_sleeve(self):
        from track import songredwood, songredwoodside
        rows = songredwoodside.sleeves(self.plan)
        gap = self.off_road(np.array([[r[1], r[3]] for r in rows]))
        self.assertLess(gap.max(), songredwood.SLEEVES+25.)
        self.assertLess(len(rows), .5*sum(t["model"] in songredwood.GIANTS for t in self.plan["trees"]))

    def test_only_trees_with_a_whole_trunk_stand_within_sight_of_the_road(self):
        firs = np.array([[t["pos"][0], t["pos"][2]] for t in self.plan["trees"] if t["model"] == "alpine_firb"])
        self.assertGreater(len(firs), 100)
        self.assertGreater(self.off_road(firs).min(), 50.)
        self.assertIn("alpine_spruceb", {t["model"] for t in self.plan["trees"]})

    def test_the_road_runs_through_a_tree_clear_of_both_collision_lines(self):
        from track import songredwoodside
        arches = [f for f in self.plan["features"] if f.role.startswith("arch")]
        self.assertGreaterEqual(len(arches), 1)
        for f in arches:
            points = np.concatenate([p[0] for p in songredwoodside.parts()[f.role].values()])
            world = f.foot+points @ f.frame
            for line in self.sides:
                near = line[np.linalg.norm((line-f.foot)[:, ::2], axis=1) < 9.]
                self.assertGreaterEqual(len(near), 3)
                for p in near:
                    height = world[:, 1]-p[1]
                    wood = world[(height > .1) & (height < 4.)]
                    # No wood between the line and the middle of the road: the opening is wider than the drive.
                    across = (wood-f.foot) @ f.frame[2]/np.linalg.norm(f.frame[2])
                    self.assertGreater(abs(across).min(), abs((p-f.foot) @ f.frame[2]/np.linalg.norm(f.frame[2])))

    def test_the_tree_over_the_road_stays_thick_and_its_crown_continues_it(self):
        from track import songredwood, songredwoodside
        scale = songredwood.ARCH_TREE/songredwood.HEIGHT
        crown = trunk("redwood_crown")*[scale*songredwood.ARCH_GIRTH, scale, scale*songredwood.ARCH_GIRTH]
        for role in songredwood.ARCHES:
            wood = songredwoodside.parts()[role]["bark"][0]

            def width(low, high):
                ring = wood[(wood[:, 1] > low) & (wood[:, 1] < high)]
                return np.ptp(ring[:, 2])
            # Right above the opening it once shrank to a third, like a vase.
            self.assertGreater(width(33., 35.), .7*width(8., 12.))
            top = wood[wood[:, 1] > wood[:, 1].max()-.1]
            around = crown[abs(crown[:, 1]-top[0, 1]) < 4.]
            self.assertGreater(len(around), 8)
            self.assertAlmostEqual(np.hypot(*around[:, ::2].T).mean()/np.hypot(*top[:, ::2].T).max(), 1., delta=.06)
            self.assertLess(crown[:, 1].min(), top[0, 1]-1.)

    def test_needles_hide_where_the_detailed_bark_ends(self):
        from track import songredwoodside
        for role in set(songredwoodside.TRUNKS):
            end = songredwoodside.parts()[role]["bark"][0][:, 1].max()
            for name in ("redwood_a", "redwood_b", "redwood_c", "redwood_d"):
                self.assertGreater(end, limbs(name)+8., name)

    def test_what_lies_beside_the_road_changes(self):
        for kind in ("arch", "sawn", "fallen", "stump"):
            row = sorted((f for f in self.plan["features"] if f.role.startswith(kind)), key=lambda f: f.station)
            row = [f for f in row if f.sign < 1] if kind == "sawn" else row
            for a, b in zip(row, row[1:]):
                self.assertNotEqual(a.role, b.role, kind)
        small = sorted(f.station for f in self.plan["features"] if f.role.startswith(("fallen", "stump")))
        gaps = np.diff(small)
        self.assertGreater(gaps.std()/gaps.mean(), .3)

    def test_dense_groves_alternate_with_glades(self):
        from track import songredwood
        feet = np.array([[t["pos"][0], t["pos"][2]] for t in self.plan["trees"] if t["model"] in songredwood.GIANTS])
        deck = self.pit.deck
        count = np.array([(np.hypot(*(feet-deck.frame(np.asarray(float(s)))[0][::2]).T) < 60.).sum()
                          for s in np.arange(300., deck.distance[-1]-300., 40.)])
        self.assertLess(np.percentile(count, 8), .35*np.percentile(count, 75))

    def test_nothing_solid_stands_on_the_road(self):
        from track import songredwoodside
        kit = songredwoodside.parts()
        for f in self.plan["features"]:
            if f.role.startswith("arch"):
                continue
            points = f.foot+np.concatenate([p[0] for p in kit[f.role].values()]) @ f.frame
            self.assertGreater(self.off_road(points[::9, ::2]).min(), 0., f.role)

    def test_the_ground_stays_below_the_road(self):
        from track import songalpinefarm
        x, z, y = self.plan["ground"][:3]
        p = np.concatenate((self.pit.deck.centre, *(songscenery.runoff_edge(self.pit, s) for s in (-1, 1))))
        self.assertGreater((p[:, 1]-songalpinefarm.height(x, z, y, p[:, 0], p[:, 2])).min(), .03)

    def test_the_library_holds_every_placed_model(self):
        from track import songredwoodside
        with tempfile.TemporaryDirectory() as folder:
            ext = Path(folder)
            songredwoodside.build(ext, self.pit, *self.sides, self.plan, "redwood")
            rows = json.loads((ext/"map2lap_redwood.json").read_bytes())
            names = [n.name for n in kn5.read(ext/"map2lap_redwood.kn5")["root"].children]
            self.assertTrue((ext/"map2lap_places.lua").is_file())
        roles = {r[0] for r in rows}
        self.assertLessEqual({"trunka", "trunkb", "trunkc", "trunkd"}, roles)
        for role in roles:
            self.assertTrue(any(n.startswith(f"nocol_redwood_{role}_") for n in names), role)

    def test_pit_gates_and_rails_are_its_own(self):
        from track import songredwoodpit, songrails, songstructures
        materials, images, nodes = songredwoodpit.fittings(self.pit, 40, 3)
        with tempfile.TemporaryDirectory() as folder:
            more, signs, gates = songredwoodpit.gates(self.pit, "Test", Path(folder), 40+len(materials))
            self.assertTrue((Path(folder)/"startinglights.ini").is_file())
        names = {n.name for n in nodes+gates}
        self.assertFalse([n for n in names if "alpine" in n])
        self.assertEqual({f"KS_START_LIGHT_{k}" for k in range(6)}, {n for n in names if n.startswith("KS_START")})
        for part in ("pit_", "pitwall_", "pitstand_", "gate_start_leg", "gate_start_beam", "gate_finish_beam"):
            self.assertTrue(any(n.startswith("nocol_redwood_"+part) for n in names), part)
        pictures = {name for name, _ in images+signs}
        for paint in materials+more:
            self.assertLessEqual({m[2] for m in paint.maps}, pictures)
        for node in nodes+gates:
            self.assertLessEqual(len(node.vertices), 65535)
        rail, street = songrails.module("redwood")[0]["pos"], songstructures._parts("streets")["alpine"][0]["pos"]
        self.assertNotEqual(rail.shape, street.shape)
        self.assertAlmostEqual(np.ptp(rail[:, 0]), 4., places=3)

    def test_the_gates_leave_the_road_free(self):
        from track import songredwoodpit
        with tempfile.TemporaryDirectory() as folder:
            _, _, nodes = songredwoodpit.gates(self.pit, "Test", Path(folder), 0)
        p = np.concatenate([n.vertices["pos"] for n in nodes]).astype(float)
        deck = self.pit.deck
        k = np.array([np.hypot(*(deck.centre[:, ::2]-q[::2]).T).argmin() for q in p[::7]])
        low = p[::7, 1]-deck.centre[k, 1] < 3.3
        self.assertGreater(self.off_road(p[::7][low][:, ::2]).min()+songscenery.SHOULDER_WIDTH, .3)

    @unittest.skipUnless(shutil.which("luajit"), "LuaJIT optional")
    def test_scripts_compile(self):
        for name in ("map2lap_redwood.lua", "map2lap_places.lua", "map2lap_redwoodair.lua"):
            subprocess.run(["luajit", "-bl", str(ROOT/"src/track"/name)], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    unittest.main()
