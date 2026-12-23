"""The Moroccan song road, its inhabited stretches and the Blender kit."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songpit, songscenery, songstructures, songtrack


def boulevard(length=5500):
    """A two-lane route including its straight pit approach. Pure."""
    d = np.arange(0.0, length + 1.0, 2.0)
    c = np.stack((0 * d, 0.04 * d, -d), axis=1)
    edge = np.broadcast_to([4.0, 0.0, 0.0], c.shape)
    return songpit.PitLane(np.stack((c - edge, c, c + edge), axis=1), False)


class MoroccoTest(unittest.TestCase):
    def test_selectable_installed_design(self):
        from track import songlive

        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "morocco"), "morocco")
        self.assertEqual(songlive.options({"kind": "route", "design": "morocco"})["design"], "space")
        self.assertFalse(songscenery.tunnel_lighting("morocco"))

    def test_long_quarters_grow_from_portals_with_open_country_between(self):
        from track import songmorocco

        pit = boulevard()
        layout = songstructures.tunnel_layout(pit.deck, False, pit)
        zones = songmorocco.quarters(pit, layout)
        self.assertGreaterEqual(len(zones), 2)
        stations, spans = layout
        for start, end in zones:
            self.assertGreater(end - start, 360.0)
            self.assertGreater(start, pit.origin + pit.access_end)
            self.assertTrue(any(start <= stations[a] <= stations[b] <= end for a, b in spans))
        self.assertGreater(zones[-1][0] - zones[0][1], 500.0)
        field = songmorocco.runoff(pit, 12.0, zones)
        for start, end in zones:
            self.assertLess(field[np.searchsorted(pit.deck.distance, (start + end) / 2)].max(), 3.0)
        self.assertEqual(field[np.searchsorted(pit.deck.distance, pit.origin), 1], 12.0)
        tight = songmorocco.runoff(pit, 0.8, zones)
        self.assertLessEqual(tight.max(), 0.8)
        self.assertTrue(songmorocco.quarters(boulevard(2100), (stations, [])))

    def test_kit_has_an_open_arch_and_textured_variants(self):
        parts = songstructures._parts("medina")
        for role in (
            "bab",
            "kasbah",
            "mosque",
            "riad",
            "indigo",
            "rose",
            "ochre",
            "pergola",
            "garage",
            "adobe0",
            "adobe1",
            "adobe2",
            "adobe3",
        ):
            vertices, faces = parts[role]
            self.assertTrue(np.isfinite(vertices["pos"]).all())
            self.assertGreater(len(faces), 50)
            self.assertLess(len(vertices), 65536)
            self.assertGreater(np.ptp(vertices["uv"], axis=0).min(), 0.05)
        verts, faces = parts["bab"]
        p = verts["pos"][faces]
        self.assertTrue(
            (
                (p[:, :, 0].min(axis=1) >= 8.0)
                | (p[:, :, 0].max(axis=1) <= -8.0)
                | (p[:, :, 1].min(axis=1) >= 5.0)
            ).all()
        )
        self.assertGreater(parts["mosque"][0]["pos"][:, 1].max(), 35.0)

    def test_painted_bands_are_part_of_the_single_wall_skin(self):
        from track import songmorocco

        for role in songmorocco.HOUSES:
            vertices, faces = songstructures._parts("medina")[role]
            t = vertices["pos"][faces]
            # Probe both wings. Exclude door and window trim by looking only at
            # broad front faces. The band used to sit over a second plaster skin.
            for z in (-4., -3.3):
                front = t[(np.ptp(t[:, :, 0], axis=1) > 2.5) & (abs(t[:, :, 2]-z) < .12).all(axis=1)]
                if not len(front):
                    continue
                for level in (.55, 3.21):
                    with self.subTest(role=role, z=z, level=level):
                        crosses = (front[:, :, 1].min(axis=1) < level) & (front[:, :, 1].max(axis=1) > level)
                        self.assertEqual(len(front[crosses]), 2)  # two triangles of one quad
                        self.assertTrue(np.allclose(front[crosses, :, 2], z))

    def test_sand_fx_and_sound_do_not_use_the_grass_default(self):
        from track import make_track_folder

        sand = songtrack.surfaces("morocco").split("KEY=GRAVEL")[1].split("[")[0]
        self.assertIn("WAV=sand.wav", sand)
        self.assertIn("_EXT_SURFACE_TYPE=SAND", sand)
        self.assertIn("DIRT_ADDITIVE=1", sand)
        self.assertNotIn("grass", sand.lower())
        self.assertIn(make_track_folder.SURFACES, songtrack.surfaces("alpine"))
        self.assertIn("_EXT_SURFACE_TYPE=GRAVEL", songtrack.surfaces("space"))

    def test_runoff_clusters_stay_in_outer_sand_and_waystones_stand_on_the_wall(self):
        from track import songmorocco

        pit = boulevard()
        zones = [(1550., 2300.)]
        d = pit.deck.distance
        field = songmorocco.runoff(pit, 12., zones)
        sides = songscenery.field_edges(pit.deck.centre, pit.deck.right*4., pit.width(d), field)
        rows = songmorocco.roadside(pit, sides, zones, "valley")
        self.assertEqual(rows, songmorocco.roadside(pit, sides, zones, "valley"))
        self.assertEqual({r[0] for r in rows}, {"waystone", "shingle", "aloe", "broom", "oleander"})
        parts = {**songstructures._parts("medina"), **songstructures._parts("souk")}
        for sign in (-1, 1):
            # Neighbours in small thickets, then open sand on each straight.
            gaps = np.diff(sorted(r[3] for r in rows if r[0] != "waystone" and sign*r[1] > 0))
            self.assertGreater(np.mean(gaps < 5.), .30)
            self.assertGreater(np.mean(gaps > 30.), .08)
            markers = sorted(r[3] for r in rows if r[0] == "waystone" and sign*r[1] > 0)
            self.assertGreater(len(np.unique(np.diff(markers))), 6)
        for role, x, y, z, *axes in rows:
            i = np.argmin(abs(pit.deck.centre[:, 2]-z))
            self.assertGreater(abs(pit.offset(d[i])), pit.access_end)
            self.assertFalse(1550. < d[i] < 2300.)
            rim = sides[int(x > 0)][i]
            if role == "waystone":
                self.assertAlmostEqual(abs(x)-abs(rim[0]), .17, places=3)
                self.assertAlmostEqual(y-rim[1], .64, places=3)
                continue
            edge = songscenery.runoff_edge(pit, np.sign(x))[i]
            points = parts[role][0]["pos"] @ np.reshape(axes, (3, 3)) + [x, y, z]
            self.assertGreater(abs(points[:, 0]).min(), abs((edge[0]+rim[0])/2))
            self.assertLess(abs(points[:, 0]).max(), abs(rim[0]))
            self.assertAlmostEqual(y, -.04*z, places=3)

    def test_chevrons_stand_on_outside_walls_and_point_into_the_turn(self):
        from track import songmorocco
        from test_songmars import course

        pit, sides = course()
        rows = songmorocco.roadside(pit, sides, [], "bend")
        signs = [row for row in rows if row[0] in ("turnleft", "turnright")]
        self.assertTrue(signs)
        for name in ("turnleft", "turnright"):
            vertices, faces = songstructures._parts("medina")[name]
            board = vertices["pos"][faces]
            arrows = board[(board[:, :, 2] < -.14).all(axis=1)]
            self.assertEqual(len(arrows), 4)
            normals = np.cross(arrows[:, 1]-arrows[:, 0], arrows[:, 2]-arrows[:, 0])
            self.assertTrue((normals[:, 2] < 0.).all())
        for role, x, y, z, *axes in signs:
            i = np.argmin(np.linalg.norm(pit.deck.centre-[x, y, z], axis=1))
            sign = 1 if role == "turnright" else -1
            self.assertLess(sign*((np.array([x,y,z])-pit.deck.centre[i]) @ pit.deck.right[i]), 0.)
            self.assertLess(np.dot(axes[:3], pit.deck.right[i]), -.5)
            self.assertGreater(np.dot(axes[6:], pit.deck.centre[i+1]-pit.deck.centre[i-1]), 0.)

    def test_build_places_the_souk_in_front_of_the_houses(self):
        from track import songmorocco

        pit = boulevard()
        zones = songmorocco.quarters(pit, songstructures.tunnel_layout(pit.deck, False, pit))
        d = pit.deck.distance
        field = songmorocco.runoff(pit, 12.0, zones)
        sides = songscenery.field_edges(pit.deck.centre, pit.deck.right * 4.0, pit.width(d), field)
        x, z = np.arange(-500.0, 501.0, 5.0), np.arange(-6000.0, 501.0, 5.0)
        plan = {"terrain": (x, z, -0.04 * z[:, None] + 0 * x, None), "trees": []}
        with tempfile.TemporaryDirectory() as folder:
            ext = Path(folder)
            materials, sheets, nodes = songmorocco.build(ext, pit, *sides, zones, plan, "seed", 7)
            self.assertIn(songmorocco.SHEET, dict(sheets))
            rows = json.loads((ext / "map2lap_morocco.json").read_text())
            self.assertTrue((ext / "map2lap_morocco.kn5").is_file())
            self.assertTrue((ext / "map2lap_places.lua").is_file())
            roles = {r[0] for r in rows}
            self.assertFalse({"mosque", "kasbah", "rugs", "spices", "indigo", "rose", "aloe", "shingle", "waystone"} - roles)
            for role, u, v, w, *_ in rows:
                self.assertGreater(abs(u), 4.0 + 1.8)
                if role in ("rugs", "spices"):
                    self.assertLess(abs(u), 12.0)
            self.assertTrue(any(n.name.startswith("nocol_morocco_bab") for n in nodes))
            self.assertTrue(all(7 <= n.material < 7 + len(materials) for n in nodes))
            self.assertTrue(all(len(n.vertices) <= 65535 for n in nodes))

    def test_bay_keeps_water_off_the_road_and_has_a_shore(self):
        from track import songmorocco

        pit = boulevard()
        bay = songmorocco.harbour(pit, [(1020.0, 1600.0), (3500.0, 4200.0)])
        self.assertIsNotNone(bay)
        x, z = np.arange(-600.0, 601.0, 5.0), np.arange(-6000.0, 601.0, 5.0)
        h = -0.04 * z[:, None] + 0 * x
        road = h[:, abs(x) < 32].copy()
        bay(x, z, h, np.broadcast_to(abs(x), h.shape))
        np.testing.assert_array_equal(road, h[:, abs(x) < 32])
        self.assertGreater((bay.wet(x, z[:, None]) & (h < bay.level)).sum(), 1000)
        self.assertFalse(bay.wet(*pit.deck.centre[:, [0, 2]].T).any())
        # A straight exposed coastline opens out to sea, not a closed pond under a vertical cliff.
        self.assertTrue(bay.wet(*(bay.centre + bay.out * 300.0)))
        self.assertLess(h[np.argmin(abs(z - bay.centre[1])), np.argmax(x * bay.out[0])], bay.level)

    def test_dry_gravel_uses_local_photographic_detail(self):
        from track import songatlas

        gravel = songatlas.runoff()
        self.assertEqual(gravel.shader, "ksPerPixelNM")
        self.assertEqual([m[2] for m in gravel.maps], ["atlas_sand.dds", "atlas_sand_nm.dds"])

    def test_timing_and_streaming(self):
        import shutil
        import subprocess

        from track import songmorocco

        with tempfile.TemporaryDirectory() as path:
            materials, textures = [], []
            gates = songmorocco.timing(boulevard(), "Test", Path(path), materials, textures)
            self.assertEqual(
                sorted(n.name for n in gates if n.name.startswith("KS_START_LIGHT")),
                [f"KS_START_LIGHT_{i}" for i in range(6)],
            )
            self.assertTrue((Path(path) / "startinglights.ini").exists())
            arches = [n for n in gates if n.name.startswith("nocol_morocco_racegate")]
            self.assertEqual(len(arches), 2)
            for arch in arches:
                v = arch.vertices["pos"]
                deck_height = -0.04 * v[:, 2]
                low = v[:, 1] < deck_height + 4.5
                self.assertTrue(low.any())
                self.assertTrue((abs(v[low, 0]) > 5.0).all())
            self.assertFalse(any("alpine" in n.name for n in gates))
        if shutil.which("lua"):
            subprocess.run(
                [
                    "lua",
                    Path(__file__).with_name("songmorocco.lua"),
                    Path(songmorocco.__file__).with_name("map2lap_morocco.lua"),
                    Path(songmorocco.__file__).with_name("map2lap_places.lua"),
                ],
                check=True,
            )

    def test_sea_template_is_loaded_before_the_material(self):
        from track import songmorocco

        config = songmorocco.CONFIG
        self.assertIn("[INCLUDE: common/materials_track.ini]", config.split("[Material_Water]")[0])
        self.assertIn("Materials = morocco_water", config)

    def test_timing_towers_have_real_balconies_and_a_broad_plinth(self):
        p = songstructures._parts("medina")["racegate"][0]["pos"]
        for sign in (-1, 1):
            tower = p[sign * p[:, 0] > 8.0]
            base = tower[tower[:, 1] < 2.0]
            self.assertGreater(np.ptp(base[:, 0]), 1.2)
            balcony = tower[(tower[:, 1] > 6.9) & (tower[:, 1] < 7.6)]
            self.assertGreater(np.ptp(balcony[:, 2]), 3.4)

    def test_house_shapes_and_frontage_variety(self):
        from track import songmorocco

        parts = songstructures._parts("medina")
        self.assertGreaterEqual(len(songmorocco.HOUSES), 14)
        shapes = {len(parts[role][1]) for role in songmorocco.HOUSES}
        self.assertGreaterEqual(len(shapes), 12)
        for blue in (True, False):
            rng = np.random.default_rng(42)
            styles = songmorocco.frontages(blue, rng)
            street = [next(styles) for _ in range(80)]
            for k in range(len(street) - 5):
                self.assertEqual(len(set(street[k : k + 6])), 6)
            self.assertTrue(set(street) <= set(songmorocco.HOUSES))

    def test_reuse_identical_asphalt_maps_across_songs(self):
        import io

        from PIL import Image

        from track import songalpine

        image = io.BytesIO()
        Image.new("RGB", (8, 8), (92, 83, 74)).save(image, "PNG")
        data = image.getvalue()
        compressed = songalpine.mipped(data)
        self.assertIs(songalpine.mipped(data), compressed)
        self.assertNotEqual(songalpine.mipped(data, bc7=True), compressed)

    def test_wave_coordinates_follow_the_coast_in_metres(self):
        from track import songmorocco

        for open_sea in (False, True):
            bay = songmorocco.Bay(
                np.array([600.0, 720.0]), np.array([0.0, -1.0]), np.array([1.0, 0.0]), 18.0, open_sea
            )
            (mesh,) = bay.water(0)
            self.assertEqual(mesh.name.endswith("_open"), open_sea)
            v = mesh.vertices
            np.testing.assert_allclose(
                v["uv"] * 12.0,
                (v["pos"][:, [0, 2]] - bay.centre) @ np.stack((bay.along, bay.out)).T,
                atol=0.001,
            )
            self.assertTrue(np.all(v["normal"][:, 1] > 0.99))
