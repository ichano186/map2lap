"""The Ha Long bay design: emerald sea, limestone towers, rice terraces and villages around the song road."""

import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
from scenery import treefx  # noqa: E402
from track import songhalong, songhalongbay, songhalongkit, songhalongpaint, songhalongroad, songkarst, songmars, songpit, songrails, songrooms, songroute, songscenery, songstructures, songtrack  # noqa: E402


def coast(length=3000., grade=.03, half=4., circuit=False):
    """A banked, climbing and gently winding road with its field edges: (pit, left, right). Pure."""
    d = np.arange(0., length+1., 2.)
    centre = np.stack((90.*np.sin(d/420.), 40.+grade*d, -d), axis=1)
    forward = np.gradient(centre, axis=0)
    side = np.cross(forward, [0., 1., 0.])
    side *= half/np.linalg.norm(side, axis=1, keepdims=True)
    pit = songpit.PitLane(np.stack((centre-side, centre, centre+side), axis=1), circuit)
    layout = songstructures.tunnel_layout(pit.deck, circuit, pit, songscenery.FIELD)
    zones = songhalong.quarters(pit, layout)
    field = songhalong.runoff(pit, np.full((len(d), 2), songscenery.FIELD), zones)
    left, right = songscenery.field_edges(centre, side, pit.width(pit.deck.distance), field)
    return pit, left, right, zones


def scene(**more):
    """The finished terrain of coast(): (pit, left, right, zones, plan)."""
    pit, left, right, zones = coast(**more)
    x, z, y, clearance = songmars.terrain(pit.deck, "bay", rims=(left, right), world="halong")
    plan = {"room": songhalong.pavement(pit.deck.distance, zones, songscenery.FIELD), "zones": zones}
    grid = songkarst.shape(x, z, y, clearance, "bay", plan, (pit, left, right, plan["room"]))
    plan["terrain"], plan["rice"] = grid[:4], grid[4]
    return pit, left, right, zones, plan, grid


def open_sides(corners, rays=110):
    """Share of rays from around a model whose first surface turns its back, per side. corners: (n, 3, 3). Pure."""
    a, u, v = corners[:, 0], corners[:, 1]-corners[:, 0], corners[:, 2]-corners[:, 0]
    normal = np.cross(u, v)
    low, high = corners.min((0, 1)), corners.max((0, 1))
    low[1] = max(low[1], 0.)
    rng, result = np.random.default_rng(1), {}
    for side, axis, sign in (("front", 2, -1), ("back", 2, 1), ("left", 0, -1), ("right", 0, 1)):
        aim = rng.uniform(low, high, (rays, 3))
        eye = aim.copy()
        eye[:, axis] = (low if sign < 0 else high)[axis]+30.*sign
        eye[:, 1] = rng.uniform(1., high[1]+15., rays)
        seen = []
        for o, d in zip(eye, aim-eye):
            h = np.cross(d, v)
            det = (u*h).sum(1)
            f = np.divide(1., det, out=np.zeros_like(det), where=abs(det) > 1e-12)
            q = np.cross(o-a, u)
            s, t, away = ((o-a)*h).sum(1)*f, (q @ d)*f, (v*q).sum(1)*f
            hit = (s >= 0.) & (t >= 0.) & (s+t <= 1.) & (away > 0.)
            if hit.any():
                # Cloth has two faces 2 mm apart. The lengths are shares of some 40 m.
                near = hit & (away < away[hit].min()+1e-3)
                seen.append(not np.any(normal[near] @ d < 0.))
        result[side] = float(np.mean(seen))
    return result


class HalongTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pit, cls.left, cls.right, cls.zones, cls.plan, cls.grid = scene()

    def test_a_daylight_choice_for_both_layouts_that_no_song_draws_by_itself(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "halong"), "halong")
        self.assertIn("halong", songscenery.DAYLIGHT)
        self.assertIn("halong", songmars.CLIFF_WORLDS)
        self.assertNotIn("halong", songmars.PLANETS)
        self.assertFalse(songscenery.tunnel_lighting("halong"))

    def test_the_sea_lies_below_the_whole_road_and_reaches_the_edge_of_the_ground(self):
        x, z, y, _, _ = self.grid
        level = self.plan["sea"]
        lowest = min(line[:, 1].min() for line in (self.left, self.right, self.pit.deck.centre))
        self.assertLess(level, lowest-3.)
        self.assertGreater(level, lowest-8.)
        for border in (y[0], y[-1], y[:, 0], y[:, -1]):
            self.assertLess(border.max(), level-3.)

    def test_the_ground_beside_the_road_stays_land_and_never_covers_it(self):
        x, z, y, clearance, _ = self.grid
        level = self.plan["sea"]
        rim = np.linalg.norm(self.right-self.pit.deck.centre, axis=1).min()
        self.assertGreater(y[clearance < rim+2.].min(), level+.5)
        for line in (self.left, self.right, self.pit.deck.centre):
            ground = songkarst.height((x, z, y), line[:, 0], line[:, 2])
            self.assertLess((ground-line[:, 1]).max(), .0)

    def test_water_shows_from_long_stretches_of_the_road(self):
        x, z, y, _, _ = self.grid
        near = 0
        deck = self.pit.deck
        for sign in (-1, 1):
            hit = np.zeros(len(deck.distance), bool)
            for out in range(60, 261, 20):
                p = deck.centre+sign*out*deck.right
                hit |= songkarst.height((x, z, y), p[:, 0], p[:, 2]) < self.plan["sea"]-.5
            near = np.maximum(near, hit.astype(int))
        self.assertGreater(near.mean(), .4)

    def test_rice_terraces_are_level_steps_between_short_banks(self):
        x, z, y, clearance, rice = self.grid
        self.assertGreater((rice > .5).mean(), .02)
        slope = np.hypot(*np.gradient(y, z, x))
        # Water lies still in a paddy: more than half of the planted ground is flat even on a hillside.
        self.assertGreater((slope[rice > .8] < .12).mean(), .5)
        self.assertGreater(y[rice > .5].min(), self.plan["sea"]+.3)

    def test_paddies_differ_and_their_banks_follow_the_contours(self):
        x, z, _, _, rice = self.grid
        contour = self.plan["contours"]
        lots = songkarst.plots(*np.meshgrid(x, z), contour, "bay")
        self.assertGreater(len(np.unique(lots[rice > .6])), 40)
        flat = np.floor(contour[:, 1:]) != np.floor(contour[:, :-1])
        self.assertGreater((lots[:, 1:] != lots[:, :-1])[flat].mean(), .99)
        wet = (lots < songkarst.FLOODED)[rice > .6].mean()
        self.assertTrue(.12 < wet < .5, wet)

    def test_layer_weights_are_a_partition(self):
        x, z, y, clearance, rice = self.grid
        weights = songkarst.layers(x, z, y, clearance, rice, "bay", self.plan["sea"])
        np.testing.assert_allclose(weights.sum(axis=0), 1., atol=1e-6)
        self.assertGreaterEqual(weights.min(), 0.)

    def test_towers_and_arches_leave_the_road_free(self):
        rng_rows, _ = songhalongbay.towers(self.pit, (self.left, self.right), self.zones, self.plan, "bay")
        self.assertGreater(len(rng_rows), 60)
        centre, rims = self.pit.deck.centre, (self.left, self.right)
        wide = max(np.linalg.norm(r-centre, axis=1).max() for r in rims)
        solid = songhalongkit.solids()
        for row in (r for r in rng_rows if r[0] in solid):
            foot, frame = np.array(row[1:4]), np.array(row[4:13]).reshape(3, 3)
            p = solid[row[0]] @ frame+foot
            near = p[np.hypot(p[:, 0]-foot[0], p[:, 2]-foot[2]) < 400.]
            gap = np.hypot(centre[:, None, 0]-foot[0], centre[:, None, 2]-foot[2]).min()
            if gap > 260.:
                continue
            i = np.argmin((near[:, None, 0]-centre[None, ::2, 0])**2+(near[:, None, 2]-centre[None, ::2, 2])**2, axis=1)*2
            away = np.hypot(near[:, 0]-centre[i, 0], near[:, 2]-centre[i, 2])
            above = near[:, 1]-centre[i, 1]
            # Five metres of air above the paving, and no rock in front of the barriers below that.
            self.assertFalse(np.any((away < 7.) & (above < 5.) & (above > -1.)), row[0])
        arches = [r for r in rng_rows if r[0] == "arch"]
        self.assertGreaterEqual(len(arches), 1)
        self.assertGreater(wide, 5.)

    def test_a_mountain_tunnel_follows_the_road_and_leaves_it_free(self):
        self.assertGreaterEqual(len(self.plan["tunnels"]), 1)
        road = songhalongbay.Road(self.pit, (self.left, self.right))
        for _, meshes, _ in songhalongbay.tunnels(road, self.plan["tunnels"], self.plan):
            p = meshes["lod"][0]+meshes["foot"]
            self.assertTrue(road.free(p, .4, 6.5))
            # Rock closes over the road: some of it lies above the middle of the bore.
            gap = np.hypot(p[:, None, 0]-road.centre[None, :, 0], p[:, None, 2]-road.centre[None, :, 2]).min(axis=1)
            self.assertGreater(p[gap < 6., 1].max(), road.centre[:, 1].min()+40.)
            # Its foot reaches the ground or the water all round.
            x, z, y, _, _ = self.grid
            low = p[(p[:, 1] < p[:, 1].min()+3.)]
            ground = np.maximum(songkarst.height((x, z, y), low[:, 0], low[:, 2]), self.plan["sea"]-4.)
            self.assertLess((low[:, 1]-ground).max(), 0.)
        for a, b in self.zones:
            for s in self.plan["tunnels"]:
                self.assertFalse(a-95. < s < b+95.)

    def test_the_land_side_is_a_broad_hinterland_and_not_a_causeway(self):
        """Away from the bay the ground carries on for 200 m and rises into hills. Water on both sides is the exception."""
        x, z, y, _, _ = self.grid
        deck, level = self.pit.deck, self.plan["sea"]
        wet = []
        for sign in (-1, 1):
            p = [deck.centre+sign*out*deck.right/np.linalg.norm(deck.right, axis=1, keepdims=True) for out in (60, 110, 160, 200)]
            wet.append(np.any([songkarst.height((x, z, y), q[:, 0], q[:, 2]) < level for q in p], axis=0))
        inner = slice(100, -100)
        self.assertLess((wet[0] & wet[1])[inner].mean(), .1)
        self.assertGreater((wet[0] ^ wet[1])[inner].mean(), .4)

    def test_the_road_has_its_own_surfaces_with_concrete_through_villages_and_tunnels(self):
        deck, plan = self.pit.deck, self.plan
        course = songhalongroad.courses(deck.distance, self.zones, plan["bores"], False, "bay")
        self.assertEqual(len(course), len(deck.distance)-1)
        self.assertEqual(set(course), {songhalongroad.ASPHALT, songhalongroad.PATCHED, songhalongroad.CONCRETE})
        for s in [*plan["tunnels"], *((a+b)/2. for a, b in self.zones)]:
            self.assertEqual(course[np.searchsorted(deck.distance, s)-1], songhalongroad.CONCRETE)
        self.assertEqual(course[0], songhalongroad.ASPHALT)

    def test_no_grass_grows_through_any_paving_and_the_names_of_materials_are_unique(self):
        line = re.search(r"OCCLUDING_MATERIALS = (.*)", songhalong.CONFIG).group(1).split(", ")
        for name in (*songhalongroad.NAMES, songhalongroad.shoulder()[0].name, "halong_concrete"):
            self.assertIn(name, line)
        self.assertFalse({"halong_"+key for key in songhalongpaint.SURFACES} & set(songhalongroad.NAMES))

    def test_lamps_know_the_night_and_every_house_has_windows_to_light(self):
        self.assertIn("common/conditions.ini", songhalong.CONFIG)
        for name in set(re.findall(r"CONDITION = (\w+)", songhalong.CONFIG))-{"NIGHT_SMOOTH"}:
            self.assertRegex(songhalong.CONFIG, rf"NAME = {name}\b")
        homes = [[role] for role in (*songhalong.TUBES, *songhalong.HALLS, *songhalong.STILTS, "float1")]
        with tempfile.TemporaryDirectory() as temp:
            songrooms.write(Path(temp), [*homes, ["temple"]], "halong")
            rooms = json.loads(Path(temp, "map2lap_rooms.json").read_text())
            self.assertTrue(Path(temp, "map2lap_rooms.lua").is_file())
        for role, in homes:
            self.assertGreaterEqual(len(rooms[role]), 1, role)
            self.assertEqual(len(rooms[role]), len(rooms[role+"lod"]), role)
        # A street front looks towards local -Z.
        self.assertLess(min(room[5] for room in rooms["tube1"]), -.9)

    def test_the_workshops_get_their_lights_in_every_daylight_world(self):
        # The catalogue's lamp may come from a village kit, which has no fitting of its own for the pit's divider.
        from track import songlamps
        for world in songscenery.DAYLIGHT:
            if world != "alpine":
                self.assertTrue(songlamps.workshop(self.pit, world, 0)[1], world)

    def test_the_parapet_is_its_own_model_and_fits_the_ribs_of_the_rail(self):
        self.assertEqual(songrails.sheet("halong"), "halong_rail.jpg")
        self.assertEqual(songrails.sheet("alpine"), songrails.SHEET)
        vertices, faces = songstructures._parts("halong_rail")["halong"]
        low, high = vertices["pos"].min(axis=0), vertices["pos"].max(axis=0)
        np.testing.assert_allclose((low[0], high[0]), (-2., 2.), atol=1e-4)
        self.assertTrue(.8 < high[1] < .95 and high[2] < .3)
        x = vertices["pos"][faces][..., 0]
        # songrails bends the module at whole metres: no triangle may reach across one.
        self.assertTrue(np.all(np.floor(x.min(axis=1)+1e-4) >= np.ceil(x.max(axis=1)-1e-4)-1.))

    def test_background_towers_stand_in_the_sea_beyond_the_ground(self):
        rows, _ = songhalongbay.towers(self.pit, (self.left, self.right), self.zones, self.plan, "bay")
        x, z = self.grid[:2]
        beyond = [r for r in rows if not (x[0] < r[1] < x[-1] and z[0] < r[3] < z[-1])]
        self.assertGreater(len(beyond), 20)
        self.assertEqual({r[2] for r in beyond}, {round(self.plan["sea"], 5)})

    def test_every_placed_model_exists_and_boats_float_on_open_water(self):
        streets = songhalong.settle(self.pit, (self.left, self.right), self.zones, self.plan, "bay")
        roles = {r[0] for r in streets.rows}
        self.assertGreater(len(streets.tunnel_lamps), 10)
        self.assertLessEqual(roles, set(songhalongkit.KIT.models()).union(songhalongkit.BUFFALO))
        for wanted in ("junk1", "tube1", "merchant1", "float1", "sampan1", "stall1", "lamp", "pagoda", "temple", "garage1"):
            self.assertIn(wanted, roles)
        grid, level = self.grid[:3], self.plan["sea"]
        for row in streets.rows:
            if row[0].startswith(("junk", "trawler", "sampan", "basket", "float")):
                self.assertAlmostEqual(row[2], level, places=3)
                x, z = grid[:2]
                if x[0] < row[1] < x[-1] and z[0] < row[3] < z[-1]:
                    self.assertLess(songkarst.height(grid, row[1], row[3]), level-.8)

    def test_houses_keep_off_the_road_and_each_other(self):
        streets = songhalong.settle(self.pit, (self.left, self.right), self.zones, self.plan, "bay")
        deck = self.pit.deck
        for role, x, y, z, radius in streets.homes:
            gap = np.hypot(deck.centre[:, 0]-x, deck.centre[:, 2]-z)
            i = np.argmin(gap)
            self.assertGreater(gap[i], radius+deck.width[i]+songscenery.SHOULDER_WIDTH, role)

    def test_houses_are_closed_from_every_side(self):
        # AC draws a face only from its front. A wall wound the other way leaves a hole.
        roles = (*songhalong.TUBES, *songhalong.HALLS, *songhalong.STILTS, "float1", "float2", "float3", "float4",
                 "temple", "pagoda", "gate", "garage1", "garage2", "milestone")
        for role in roles:
            for name in (role, role+"lod"):
                parts = songhalongkit.KIT.models()[name].values()
                corners = np.concatenate([p[t] for p, _, _, t in parts]).astype(float)
                for side, share in open_sides(corners).items():
                    # Slits under an eave and the inside of a door before a wall count too. A missing wall gives .35 or more.
                    self.assertLess(share, .12, f"{name} from {side}")

    def test_houses_have_windows_on_every_side(self):
        for role in (*songhalong.TUBES, *songhalong.HALLS, *songhalong.STILTS, "float1"):
            for name in (role, role+"lod"):
                normals = songhalongkit.KIT.models()[name]["glass"][1]
                for axis in ((1., 0., 0.), (-1., 0., 0.), (0., 0., 1.), (0., 0., -1.)):
                    self.assertGreater((normals @ axis > .99).sum(), 2, f"{name} {axis}")

    def test_flag_stars_are_sewn_into_both_sides_of_the_cloth(self):
        for role in ("tube1", "merchant1", "float1", "garage1"):
            parts = songhalongkit.KIT.models()[role]
            for side in (-1, 1):
                area = 0.
                for key in ("star", "flag"):
                    p, _, _, triangles = parts[key]
                    a, b, c = p[triangles].transpose(1, 0, 2)
                    projected = side*np.cross(b-a, c-a)[:, 2]/2.
                    seen = projected[projected > 0.].sum()
                    self.assertGreater(seen, .04, (role, side, key))
                    area += seen
                # Seen face on, the star replaces red cloth. A separate flat star clips through the folds.
                self.assertAlmostEqual(area, .92*.66, places=5, msg=(role, side))

    def test_both_faces_of_folded_cloth_follow_the_same_diagonal(self):
        # A quad bent along opposite diagonals on its two faces can cut right through itself.
        for role, key in (("tube1", "flag"), ("junk1", "sail"), ("float1", "net")):
            for name in (role, role+"lod"):
                _, _, uv, triangles = songhalongkit.KIT.models()[name][key]
                faces = Counter(tuple(sorted(map(tuple, t))) for t in uv[triangles])
                self.assertEqual(set(faces.values()), {2}, name)

    def test_every_string_of_lanterns_over_a_street_hangs_from_two_masts(self):
        streets = songhalong.settle(self.pit, (self.left, self.right), self.zones, self.plan, "bay")
        tops = np.array([r[1:4] for r in streets.rows if r[0] == "mast"])
        bores = self.plan["tunnels"]
        hung = 0
        for row in streets.rows:
            if row[0] != "garland":
                continue
            foot, frame = np.array(row[1:4]), np.array(row[4:13]).reshape(3, 3)
            station = self.pit.deck.distance[np.argmin(np.linalg.norm(self.pit.deck.centre-foot, axis=1))]
            if any(abs(station-s) < songkarst.TUNNEL for s in bores):
                continue
            hung += 1
            for x in (-9., 9.):
                end = foot+np.array([x, 6.6, 0.]) @ frame
                self.assertLess(np.linalg.norm(tops-end, axis=1).min(), .5)
        self.assertGreater(hung, 3)

    def test_houses_show_their_detail_before_the_last_two_seconds(self):
        # 250 km/h is 70 m/s. Swaps come 8 % late, after up to 12 m between two looks around.
        for role in ("tube1", "merchant1", "stilt1", "garage1", "garland"):
            near, far = songhalongkit.KIT.distances(role, 1.)
            self.assertGreater(near*.92-12., 130., role)
            self.assertGreater(far*.92-12., 340., role)
        self.assertGreater(songhalongkit.KIT.distances("lamp", 1.)[0]*.92-12., 75.)

    def test_the_light_on_a_rock_stays_when_its_level_changes(self):
        model = songstructures._model("halong_karst")
        for name in ("needle", "islet"):
            surface = next(m for m in model.materials if m["name"] == name)
            image = model.images[model.document["textures"][surface["normalTexture"]["index"]]["source"]]
            picture = Image.open(io.BytesIO(image)).convert("RGB")
            for level in ("lod", "far"):
                bumps = songhalongkit.relief(name, level, picture)
                high, wide = bumps.shape[:2]
                full = np.asarray(picture.resize((wide, high), Image.Resampling.BOX))
                seen = []
                for key, texels in ((name, full), (name+level, bumps)):
                    low, side, climb = songhalongkit._frame(key, wide, high)
                    x, y, z = np.moveaxis(texels[::-1].astype(float)/127.5-1., -1, 0)[..., None]
                    n = x*side-y*climb+z*low
                    seen.append(n/np.linalg.norm(n, axis=-1, keepdims=True))
                turn = np.degrees(np.arccos(np.clip((seen[0]*seen[1]).sum(axis=-1), -1., 1.)))
                self.assertLess(np.percentile(turn, 90), 2., name+level)

    def test_the_pattern_on_a_rock_slips_less_than_half_a_pixel_when_its_level_changes(self):
        def surface(key, wide=360, high=180):
            # Where each spot of the picture lies in metres on this level's mesh.
            p, _, uv, _ = songhalongkit.karst()[key]
            columns, rows = (len(np.unique(np.round(uv[:, k], 5)))-1 for k in (0, 1))
            grid = np.zeros((rows+1, columns+1, 3))
            grid[np.round(-uv[:, 1]*rows).astype(int), np.round(uv[:, 0]*columns).astype(int)] = p
            x, y = np.arange(wide)*columns/wide, np.arange(high)*rows/high
            i, j = x.astype(int), y.astype(int)
            a, b = (x-i)[None, :, None], (y-j)[:, None, None]
            return (grid[j][:, i]*(1-a)+grid[j][:, i+1]*a)*(1-b)+(grid[j+1][:, i]*(1-a)+grid[j+1][:, i+1]*a)*b
        for name in songhalongkit.ROCK:
            levels = [surface(name+level) for level in ("", "lod", "far")]
            for a, b, reach in zip(levels, levels[1:], songhalongkit.KIT.distances(name, 1.)):
                slip = np.percentile(np.linalg.norm(a-b, axis=2), 90)
                # 935 pixels per radian: 1080 lines over 60 degrees. Coming closer, a level changes at .92 of its reach.
                self.assertLess(slip/(reach*.92)*935., .5, name)

    def test_each_level_of_a_rock_wears_its_own_relief(self):
        shop = songhalongkit.KIT.shop()
        levels = {name: parts[0][0] for name, parts in songhalongkit.KIT.meshes("islet", shop, {})}
        self.assertEqual(len(set(levels.values())), 3)
        maps = [dict((slot, name) for slot, _, name in shop.materials[i].maps) for i in levels.values()]
        self.assertEqual(len({m["txNormal"] for m in maps}), 3)
        self.assertEqual(len({m["txDiffuse"] for m in maps}), 1)

    def test_distant_copies_keep_the_paints_of_the_model(self):
        models = songhalongkit.KIT.models()
        for role, paint in (("trawler1", "redpaint"), ("junk1", "redpaint"), ("tube1", "whitepaint"), ("merchant1", "teak"), ("fence", "bamboo")):
            def area(name):
                p, _, _, t = models[name][paint]
                return np.linalg.norm(np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]]), axis=1).sum()
            self.assertGreater(area(role+"lod"), .25*area(role), role)

    def test_bamboo_and_palms_keep_every_leaf_to_two_hundred_metres(self):
        for name in ("halong_bamboo", "halong_fan", "halong_bush", "rio_banana", "rio_embauba", "rio_jucara"):
            source = treefx.read_bin(ROOT/f"assets/music/{name}.bin")
            tree = treefx.read_bin(io.BytesIO(songkarst._model(name)))
            self.assertEqual([lod["distance"] for lod in tree["lods"]], [200., 350., 600.], name)
            self.assertEqual([len(lod["parts"]) for lod in tree["lods"]], [len(lod["parts"]) for lod in source["lods"]])

    def test_the_nearest_road_is_found_as_if_every_point_were_compared(self):
        def compared(xf, zf, clearance, deck, reach):
            j, i = np.nonzero(clearance < reach)
            road, d = deck.centre[::2][:, [0, 2]], deck.distance[::2]
            away = np.hypot(xf[i, None]-road[None, :, 0], zf[j, None]-road[None, :, 1])
            k = np.argmin(away, axis=1)
            along = abs(d[None]-d[k][:, None])
            other = np.where(np.minimum(along, d[-1]-along) > 160., away, np.inf).min(axis=1)
            return j, i, 2*k, away[np.arange(len(k)), k], other
        rng = np.random.default_rng(5)
        # A stage that comes back beside itself, a lap that crosses itself, and a road too short for a second leg.
        for turns, metres in ((2.3, 5200.), (4., 2600.), (.2, 150.)):
            t = np.linspace(0., 1., int(metres/3.))
            centre = np.column_stack((420.*np.sin(turns*np.pi*t), 0.*t, 900.*np.cos(1.7*turns*np.pi*t+.4)))
            deck = SimpleNamespace(centre=centre, distance=np.r_[0., np.cumsum(np.linalg.norm(np.diff(centre, axis=0), axis=1))])
            xf, zf = np.sort(rng.uniform(-700., 700., 61)), np.linspace(-1200., 1200., 83)
            clearance = np.hypot(*np.meshgrid(xf, zf))*rng.uniform(.2, 1., (83, 61))
            for reach in (90., 480., 1e9, 0.):
                for ours, theirs in zip(songkarst._nearest(xf, zf, clearance, deck, reach), compared(xf, zf, clearance, deck, reach)):
                    np.testing.assert_array_equal(ours, theirs)

    def test_the_nearest_road_of_a_long_stage_takes_no_minute(self):
        # Every grid point against every road point: 17 km took 43 s of a build.
        deck = SimpleNamespace(centre=np.column_stack((np.arange(0., 17000., 2.), np.zeros(8500), np.zeros(8500))), distance=np.arange(0., 17000., 2.))
        xf, zf = np.linspace(0., 17000., 1700), np.linspace(-300., 300., 30)
        compared = []
        hypot = np.hypot
        with mock.patch.object(songkarst.np, "hypot", side_effect=lambda a, b: compared.append(np.broadcast(a, b).size) or hypot(a, b)):
            songkarst._nearest(xf, zf, np.zeros((30, 1700)), deck, 1.)
        self.assertLess(sum(compared), 1700*30*4250/5)

    def test_the_library_uses_only_known_paints(self):
        for role, parts in songhalongkit.KIT.models().items():
            for key in parts:
                self.assertTrue(key in songhalongpaint.SURFACES or key in songhalongpaint.SOLID, f"{role} {key}")

    def test_all_song_profiles_give_a_road_above_the_sea(self):
        analysis = {"song_id": "p", "duration": 60, "window_dt": 4, "energy": [.3, .5, .8, .6, .4]*3}
        for profile in songroute.PROFILES:
            rows = songtrack.road_frames(songroute.measured(analysis), "route", "100", 2, False, profile)
            low = np.asarray(rows)[:, 2].min()
            self.assertLess(songkarst.sea_level(np.asarray(rows)[:, 1:4]), low-3.)

    @unittest.skipUnless(shutil.which("luajit"), "luajit is not installed")
    def test_the_scenery_script_loads_nearby_models_swaps_detail_and_rocks_the_boats(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            identity = [1., 0., 0., 0., 1., 0., 0., 0., 1.]
            rows = [["junk1", 0., 2., 50., *identity, 140], ["tube1", 0., 5., 900., *identity, 140, 500],
                    ["dome", 0., 2., 1500., *identity, 260, 900], ["lamp", 0., 5., 3000., *identity, 60]]
            (folder/"map2lap_halong.json").write_text(json.dumps({"rows": rows, "music": {"energy": [0., 1.], "energy_dt": 1.},
                                                                  "sea": 2., "heights": [3., 20.], "bounds": [-600., -600., 1200., 1200.]}))
            script = ROOT/"src/track/map2lap_halong.lua"
            result = subprocess.run(["luajit", str(ROOT/"engine/tests/songhalong.lua"), str(script), str(folder)],
                                    capture_output=True, text=True, timeout=60)
            self.assertEqual(result.returncode, 0, result.stdout+result.stderr)

    def test_play_refreshes_the_scenery_script(self):
        from app import musictrack
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            ext = folder/"extension"
            ext.mkdir()
            (folder/"ui").mkdir()
            (folder/"ui/ui_track.json").write_text(json.dumps({"map2lap_music_world": "halong"}))
            for suffix in ("json", "kn5"):
                (ext/("map2lap_halong."+suffix)).touch()
            (ext/"map2lap_song.ogg").touch()
            musictrack.prepare_playback(folder, "stage")
            self.assertTrue((ext/"map2lap_halong.lua").is_file())
            self.assertFalse((ext/"map2lap_moon.lua").exists())


if __name__ == "__main__":
    unittest.main()
