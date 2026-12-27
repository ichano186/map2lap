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


class AmalfiDetailTest(unittest.TestCase):
    def test_all_road_surfaces_block_grass_in_the_installed_design(self):
        for config in (songcostiera.CONFIG, songamalfi.CONFIG):
            mask = next(line for line in config.splitlines() if line.startswith("OCCLUDING_MATERIALS"))
            self.assertLessEqual(set(songamalfiroad.NAMES), set(mask.split(" = ")[1].split(", ")))
            self.assertNotIn("amalfi_slabs", mask)

    def test_crowns_clear_both_kerbs_the_pit_apron_and_the_village_pavement(self):
        d = np.arange(0., 1601., 2.)
        centre = np.stack((d*0., d*0., songpit.APPROACH-d), axis=1)
        edge = np.array([6., 0., 0.])
        pit = songpit.PitLane(np.stack((centre-edge, centre, centre+edge), axis=1), False)
        sides = songscenery.field_edges(centre, np.broadcast_to(edge, centre.shape), pit.width(d), 2.)
        width = songamalfi.pavement(d, [(1190., 1210.)], 6.)
        rng = np.random.default_rng(42)
        # Roots on the road, in front of and inside a garage, on the pavement, and two crowns over the kerbs.
        bad = [(1., 0., 380.), (19., -.6, 32.), (27., -.5, -25.), (-14., 0., -400.), (11., -.1, 299.), (-11., 0., 299.)]
        # Keep the hillside opposite the pit and the trees above a tunnel and well below a bridge.
        good = [(-17., 0., 0.), (0., 12., 400.), (0., -17., 500.), (16., 0., 300.)]
        plants = [songcostiera.plant("amalfi_macchia", p, 2.8, rng) for p in bad+good]
        self.assertEqual(songamalfi._clear_road(plants, pit, sides, width), plants[len(bad):])

    def test_the_scenery_is_detailed_before_the_final_second_at_racing_speed(self):
        # Allow for the incoming 8% hysteresis and 12 m between camera checks at 250 km/h.
        for role, full, photos in (("casa1", 110, 420), ("hotel", 125, 500), ("garage2", 110, 400),
                                   ("bus", 105, 300), ("cinquecento1", 68, 190), ("stand1", 68, 190)):
            near, far = songamalfi.KIT.distances(role, 1.)
            self.assertGreaterEqual(near*.92-12., full, role)
            self.assertGreaterEqual(far*.92-12., photos, role)

    def test_bus_is_closed_at_both_ends_and_has_open_wheel_archways(self):
        for role in ("bus", "buslod"):
            p, _, _, faces = songamalfi.KIT.models()[role]["sitablue"]
            a, b, c = np.moveaxis(p[faces], 1, 0)
            centres = (a+b+c)/3.
            area = np.cross(b-a, c-a)/2.
            for sign in (-1, 1):
                ends = (centres[:, 0]*sign > 4.5) & (centres[:, 1] < 1.3)
                self.assertGreater(sign*area[ends, 0].sum(), .6, role)
                for x in (-3., 2.75):
                    # The coloured skirt must not cover the tyre at the wheel centre.
                    side = (centres[:, 2]*sign > 1.15) & (abs(area[:, 2]) > 1e-7)
                    tri = p[faces[side], :2]-[x, .55]
                    turn = tri[:, :, 0]*np.roll(tri[:, :, 1], -1, 1)-tri[:, :, 1]*np.roll(tri[:, :, 0], -1, 1)
                    self.assertFalse(np.any((turn.min(1) >= 0.) | (turn.max(1) <= 0.)), role)

    def test_bus_follows_the_pavement_grade_at_both_axles(self):
        d = np.arange(0., 201., 2.)
        centre = np.stack((d*0., .12*d, -d), axis=1)
        edge = np.array([4., 0., 0.])
        pit = songpit.PitLane(np.stack((centre-edge, centre, centre+edge), axis=1), False)
        for sign in (-1, 1):
            kerb = songamalfi.songhalong.Kerb(pit, centre+sign*edge*2., sign, [(10., 190.)], {"room": 6.})
            foot, frame = songamalfi._bus_pose(kerb, 100.)
            np.testing.assert_allclose(frame@frame.T, np.eye(3), atol=1e-6)
            for x in (-3., 2.75):
                p = foot+x*frame[0]
                self.assertAlmostEqual(p[1], .26-.12*p[2], places=3)
            self.assertIsNone(songamalfi._bus_pose(kerb, 0.))

    def test_bus_has_room_for_its_overhang_behind_the_last_parked_vehicle(self):
        pit, left, right, zones = road()
        plan = dict(room=6., sea=0., rice=None, terrain=(None,)*4)
        kerb = songamalfi.songhalong.Kerb(pit, right, 1, zones, plan)
        coast = songamalfi.Coast(pit, (left, right), plan, [])
        # A row of scooters followed by the shortest random parking gap.
        songamalfi._parked(coast, kerb, zones[0], np.random.default_rng(46))
        index, = [i for i, r in enumerate(coast.rows) if r[0] == "bus"]
        previous, bus = coast.rows[index-1:index+1]
        end = songamalfi.KIT.size("bus")[1][0]
        points = np.concatenate([part[0] for part in songamalfi.KIT.models()[previous[0]].values()])
        delta = np.subtract(previous[1:4], bus[1:4])
        span = (delta+points@np.array(previous[4:13]).reshape(3, 3))@bus[4:7]
        self.assertGreater(span.min()-end, .25)

    def test_house_windows_are_recessed_in_both_flanks_and_the_back(self):
        models = songamalfi.KIT.models()
        for role in (*songamalfi.CASE, "hotel"):
            for name in (role, role+"lod"):
                parts = models[name]
                glass = [parts[key] for key in ("glass", "window") if key in parts]
                p = np.concatenate([g[0] for g in glass])
                n = np.concatenate([g[1] for g in glass])
                walls = np.concatenate([part[0] for key, part in parts.items()
                                        if key == "bianco" or "plaster" in songamalfipaint.SURFACES.get(key, ("",))[0]])
                for axis in (np.array([1., 0., 0.]), np.array([-1., 0., 0.]), np.array([0., 0., 1.])):
                    windows = p[n@axis > .99]@axis
                    self.assertGreaterEqual(len(windows), 4, name)
                    self.assertGreater((walls@axis).max()-windows.max(), .10, name)

    def test_church_vault_meets_both_eaves_and_the_back_wall(self):
        for role in ("church", "churchlod"):
            parts = songamalfi.KIT.models()[role]
            wall, normals, _, _ = parts["crema"]
            p, _, _, faces = parts["lime"]
            tri = p[faces]
            # The long roof faces span the nave from inside the front gable to the end of the church.
            roof = tri[np.ptp(tri[:, :, 2], axis=1) > 1.].reshape(-1, 3)
            for sign in (-1, 1):
                x = sign*(wall[:, 0]*sign).max()
                side = wall[np.isclose(wall[:, 0], x) & (wall[:, 2] > 1.)]  # beyond the front gable
                eave = roof[np.isclose(roof[:, 0], x)]
                self.assertGreaterEqual(len(eave), 2, role)
                np.testing.assert_allclose(eave[:, 1], side[:, 1].max(), atol=1e-4)
                self.assertLessEqual(eave[:, 2].min(), .6, role)  # gable thickness
                self.assertAlmostEqual(eave[:, 2].max(), side[:, 2].max(), places=4, msg=role)
                end = wall[(normals[:, 0]*sign > .99) & np.isclose(wall[:, 0], x) & (wall[:, 1] > eave[:, 1].max())]
                self.assertGreaterEqual(len(end), 2, role)
                np.testing.assert_allclose([end[:, 2].min(), end[:, 2].max()], [0., .6], atol=1e-4)
            back = tri[np.all(np.isclose(tri[:, :, 2], wall[:, 2].max()), axis=1)]
            a, b, c = np.moveaxis(back, 1, 0)
            self.assertGreater(np.cross(b-a, c-a)[:, 2].sum(), 0., role)

    def test_church_has_recessed_night_windows_on_each_side_and_at_the_back(self):
        for role in ("church", "churchlod"):
            parts = songamalfi.KIT.models()[role]
            wall = parts["crema"][0]
            p, n, _, _ = parts["window"]
            for axis, sign in ((0, -1), (0, 1), (2, 1)):
                # Only the nave. The drum and the front oculus are above the eaves.
                glass = p[(n[:, axis]*sign > .99) & (p[:, 1] < 9.)]
                self.assertGreaterEqual(len(glass), 8, (role, axis, sign))
                depth = (wall[:, axis]*sign).max()-glass[:, axis]*sign
                self.assertTrue(np.all((depth > .1) & (depth < .5)), role)

    def test_church_trim_stays_inside_the_same_plot_at_both_distances(self):
        np.testing.assert_allclose(songamalfi.KIT.size("church"), songamalfi.KIT.size("churchlod"), atol=1e-4)

    def test_jambs_face_into_the_opening_and_round_railings_face_out(self):
        sys.path.insert(0, str(ROOT/"tools/data/music"))
        try:
            import halong_parts as kit
        finally:
            sys.path.pop(0)
        m = kit.Part()
        kit.wall(m, "pesca", -2., 2., 0., 3., 0., [(0., 1., 1., 1.)])
        kit.tube(m, "iron", [(0., 0., 0.), (0., 1., 0.)], .08)
        for key in ("pesca", "iron"):
            for p, _, _ in m.parts[key]:
                normal = np.cross(p[1]-p[0], p[2]-p[0])
                direction = p.mean(0)-[0., .5, 0.] if key == "iron" else [0., 1.5, -.2]-p.mean(0)
                self.assertGreater(normal@direction, 0., key)

    def test_roof_skins_face_the_sky_and_the_workshop_ceiling_faces_the_car(self):
        models = songamalfi.KIT.models()
        for suffix in ("", "lod"):
            for role, paint in (("casa2", "lime"), ("casa8", "lime"), ("casa10", "lime"), ("church", "lime"),
                                ("garage1", "lime"), ("garage2", "tiles"), ("casa7", "tiles"), ("casa12", "tiles"),
                                ("shrine", "tiles"), ("timing", "tiles"), ("lido", "whitepaint")):
                p, _, uv, faces = models[role+suffix][paint]
                tri = p[faces]
                a, b, c = np.moveaxis(tri, 1, 0)
                area = np.cross(b-a, c-a)[:, 1]
                # The eave tubes and ridge caps curve over both ways. Pick the slopes of the roof itself.
                slopes = (np.ptp(tri[:, :, 1], axis=1) > .005) & (np.ptp(tri[:, :, 2], axis=1) > .04)
                if role == "garage1":
                    ceiling = slopes & (tri[:, :, 1].max(1) < 4.5) & (np.ptp(tri[:, :, 2], axis=1) > 5.)
                    self.assertLess(area[ceiling].sum(), -100.)
                    slopes &= tri[:, :, 1].min(1) > 4.5
                self.assertGreater(area[slopes].sum(), 1., role+suffix)
                if role in ("casa7", "casa12", "garage2"):
                    skin = slopes & (np.abs(area) > 1.)
                    self.assertTrue(np.all(area[skin] > 0.), role)
                    for t, coords in zip(tri[skin], uv[faces[skin]]):
                        self.assertGreater(coords[np.argmax(t[:, 1]), 1], coords[np.argmin(t[:, 1]), 1], role)

    def test_exposed_house_foundations_have_recessed_cellars_on_all_faces(self):
        models = songamalfi.KIT.models()
        for role in (*songamalfi.CASE, "hotel"):
            for name in (role, role+"lod"):
                p, n, _, _ = models[name]["iron"]
                cellar = n[(p[:, 1] < -.5) & (p[:, 1] > -3.2)]
                for axis in (0, 2):
                    for sign in (-1, 1):
                        self.assertTrue(np.any(sign*cellar[:, axis] > .99), name)

    def test_lemon_trees_have_branched_crowns_and_rounded_fruit_in_the_pits(self):
        for garage in ("garage1", "garage2"):
            parts = songamalfi.KIT.models()[garage]
            wood = parts["wood"][0]
            crown = wood[(wood[:, 2] < 0.) & (wood[:, 1] > 1.2) & (wood[:, 0] > 0.)]
            self.assertGreater(np.ptp(crown[:, 0]), .35)
            fruit = parts["lemon"][0]
            self.assertGreater(len(np.unique(fruit[fruit[:, 1] < 2.5], axis=0)), 400)
            # Only the citrus trees use the dark green in these bays. A negative signed volume lights
            # the inside of each closed leaf, leaving its visible surface black.
            p, _, _, faces = parts["leafdark"]
            a, b, c = np.moveaxis(p[faces], 1, 0)
            self.assertGreater((np.cross(a, b)*c).sum(), 0.)

    def test_shop_returns_face_customers_and_workshop_tyres_rest_on_the_floor(self):
        models = songamalfi.KIT.models()
        for role in ("casa1", "casa1lod"):
            p, n, _, _ = models[role]["crema"]
            inside = (p[:, 1] < 3.4) & (np.abs(n[:, 0]) > .99)
            self.assertTrue(np.all(p[inside, 0]*n[inside, 0] < 0.), role)
        for role in ("garage1", "garage2"):
            tyres = models[role]["rubber"][0]
            self.assertAlmostEqual(tyres[:, 1].min(), .015, places=3)

    def test_bougainvillea_has_folded_clusters_in_the_close_view(self):
        garage = songamalfi.KIT.models()["garage1"]
        for key in ("bougain", "carmine"):
            p, _, _, faces = garage[key]
            clusters = songrooms._components(p[faces])
            self.assertTrue(any(len(points) >= 18 for points in clusters), key)

    def test_small_facade_details_do_not_cast_shimmering_shadows(self):
        from track import kn5
        with tempfile.TemporaryDirectory() as temp:
            row = ["casa1", 0., 0., 0., *np.eye(3).ravel()]
            songamalfi.KIT.library(Path(temp), [row], {})
            file = kn5.read(Path(temp)/"map2lap_amalfi.kn5")
        flags = {file["materials"][n.material].name: n.cast_shadows for n in file["root"].children
                 if n.name.startswith("nocol_amalfi_casa1_")}
        self.assertEqual(flags["amalfi_pesca"], 1)
        for key in ("glow", "greenpaint", "palette"):
            self.assertEqual(flags["amalfi_"+key], 0, key)

    def test_distant_walls_stay_behind_the_lit_panes_until_the_night_pass_fades(self):
        from track import songamalfifar
        kit = songamalfi.KIT
        for role in songamalfi.CASE:
            (walls, _, _, _), _ = songamalfifar.house(kit, role)
            glass, normals, _, _ = kit.models()[role+"lod"]["glass"]
            for axis in (0, 2):
                for sign in (-1, 1):
                    pane = glass[normals[:, axis]*sign > .99, axis]*sign
                    self.assertAlmostEqual((walls[:, axis]*sign).max(), pane.min(), places=4, msg=role)

    def test_distant_hillsides_filter_window_detail_instead_of_drawing_subpixel_bars(self):
        from track import kn5
        with tempfile.TemporaryDirectory() as temp:
            row = ["casa2", 0., 0., 0., *np.eye(3).ravel()]
            songamalfi.KIT.library(Path(temp), [row], {})
            file = kn5.read(Path(temp)/"map2lap_amalfi.kn5")
        distant = [n for n in file["root"].children if n.name.startswith("nocol_amalfi_casa2far_")]
        self.assertEqual(len(distant), 1)
        self.assertEqual(distant[0].cast_shadows, 1)
        self.assertLess(len(distant[0].indices)//3, 100)
        paint = file["materials"][distant[0].material]
        dds = next(data for name, _, data in file["textures"] if name == paint.maps[0][2])
        self.assertEqual(dds[:4], b"DDS ")
        self.assertGreater(int.from_bytes(dds[28:32], "little"), 1)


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
            result = subprocess.run(["luajit", str(ROOT/"engine/tests/songcoast.lua"), str(ROOT/"src/track/map2lap_amalfi.lua"), str(folder)],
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
