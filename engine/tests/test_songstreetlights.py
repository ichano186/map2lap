"""Light fittings and barriers on the three terrestrial Track Songs designs."""

import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from track import (
    songrails,
    kn5,
    songalpinepit,
    songdesign,
    songfavelas,
    songmorocco,
    songpit,
    songscenery,
    songstructures,
)


def lanes(circuit=False):
    """Banked pit straight followed by a widening and a narrowing. Pure."""
    d = np.arange(0., 2402., 2.)
    c = np.column_stack((0*d, 0*d, -d))
    right = np.array([.96, .28, 0.])
    width = 6 + np.clip((d-1200.)/60., 0, 2.) - np.clip((d-1540.)/60., 0, 2.)
    side = width[:, None]*right
    rows = np.stack((c-side, c, c+side), axis=1)
    return rows, songpit.PitLane(rows, circuit)


class StreetRailsTest(unittest.TestCase):
    def test_circuit_panels_meet_at_the_seam_and_keep_the_pit_clear(self):
        from track import songnorwayside, songredwoodside, songtougeside

        angle = np.linspace(0., 2*np.pi, 521)
        radial = np.column_stack((np.cos(angle), 0*angle, np.sin(angle)))
        # The outside edge leaves almost seven metres after the last whole eight-metre snow bank.
        left = (1039./(2*np.pi))*radial
        middle, right = left-6*radial, left-12*radial
        pit = songpit.PitLane(np.stack((left, middle, right), axis=1), True)
        plan = {"ground": (None,)*4, "places": []}
        free = np.column_stack((np.ones(len(left), bool), pit.width(pit.deck.distance) == 0))
        for world, kind in (("norway", 1), ("norway", 2), ("norway", 3), ("redwood", 1), ("touge", 0), ("touge", 1)):
            with self.subTest(world=world, kind=kind):
                if world == "norway":
                    place = songnorwayside.Place(pit, left, right, plan)
                    with patch.object(songnorwayside, "edges", return_value=kind*free):
                        songnorwayside.roadside(place, 17)
                    rows = [r for r in place.rows if r[0] != "stake"]
                elif world == "redwood":
                    with patch.object(songredwoodside, "fenced", return_value=np.ones_like(free)):
                        rows = songredwoodside.rails(pit, left, right, plan)
                else:
                    with patch.object(songtougeside, "kinds", return_value=np.full(len(left), kind)):
                        rows = songtougeside.edges(pit, left, right, plan)
                ends = []
                for r in rows:
                    half = 4 if r[0].endswith("long") or r[0].startswith("bank") else 2
                    ends.extend(np.array(r[1:4])+np.array([[-half], [half]])*r[4:7])
                seam = left[0]+([.45, -.06, 0.] if world == "norway" and kind == 1 else np.zeros(3))
                self.assertEqual(sum(np.linalg.norm(ends-seam, axis=1) < .001), 2)
                self.assertGreater(min(np.linalg.norm(ends-right[0], axis=1)), 10.)

    def test_only_local_barriers_follow_the_banked_pit_and_merge_shoulders(self):
        rows, pit = lanes()
        for world in songscenery.DAYLIGHT:
            with self.subTest(world=world):
                mats, images, nodes = songscenery.scenery(rows.reshape(-1, 3), 5, pit=pit, base_lanes=3, world=world)
                self.assertFalse(any(m.name.startswith("music_rail_") for m in mats))
                self.assertFalse(any(n.name.startswith(("nocol_music_merge_rail", "nocol_music_pit_rail")) for n in nodes))
                for kind in ("pit_rail_entry", "pit_rail_exit", "merge_rail"):
                    group = [n for n in nodes if n.name.startswith("nocol_"+world+"_"+kind)]
                    self.assertTrue(group, kind)
                    for n in group:
                        self.assertFalse(n.transparent)
                        self.assertLessEqual(len(n.vertices), 65535)
                        mat = mats[n.material-5]
                        self.assertEqual(mat.name, world+"_rail")
                        self.assertIn(mat.maps[0][2], dict(images))
                        p = n.vertices["pos"]
                        right = np.array([.96, .28, 0.])
                        up = np.array([-.28, .96, 0.])
                        d = -p[:, 2]
                        offsets = abs(p@right) - np.interp(d, pit.deck.distance, pit.deck.width)
                        if kind.startswith("pit"):
                            offsets -= np.interp(d, pit.deck.distance, pit.width(pit.deck.distance))
                        self.assertGreater(offsets.min(), 1.14)
                        self.assertLess(offsets.max(), 1.8)
                        # Grand Prix's guardrail has three beams, one above the other: 1.10 m. The others have one.
                        self.assertLess((p@up).max(), 1.11 if world == "grandprix" else 1.)
                    # The 16-bit index buffer can split a run of timber beams into several batches.
                    p = np.concatenate([n.vertices["pos"] for n in group])
                    self.assertGreater((p@up).max(), .78)
                    for end in (p[:, 2].min(), p[:, 2].max()):
                        self.assertLess((p[abs(p[:, 2]-end) < .002]@up).max(), .004)

    def test_barriers_are_distinct_textured_modules_with_metre_joints(self):
        counts = set()
        # Painted steel beams have continuous four-metre faces (covered by Norway's RailTest).
        # Touge uses the same service-lane divider as Favelas. Test each real kit once.
        panels = {songdesign.WORLDS[w]["rail"]: w for w in songscenery.DAYLIGHT if w != "norway"}.values()
        for world in panels:
            v, f = songrails.module(world)
            p = v["pos"]
            np.testing.assert_allclose([p[:, 0].min(), p[:, 0].max()], [-2., 2.], atol=.001)
            self.assertLessEqual(np.ptp(p[f, 0], axis=1).max(), 1.001)
            self.assertLessEqual(abs(p[:, 2]).max(), .3)
            self.assertGreater(np.ptp(v["uv"], axis=0).min(), .15)
            # The horizontal coping is visible from the on-board camera. A collapsed
            # UV would pull one row of texels over the entire width of the wall.
            a, b, c = v["uv"][f].transpose(1, 0, 2)
            if world == "grandprix":
                # Its plain steel wears one colour field of the palette per face, never a blend of two fields.
                self.assertLess(np.ptp(v["uv"][f, 0], axis=1).max(), 1e-6)
            else:
                self.assertTrue((abs(np.linalg.det(np.stack((b-a, c-a), axis=-1))) > 0).all(), world)
            counts.add(len(f))
        self.assertEqual(len(counts), len(panels))

    def test_pit_divider_ends_are_closed_and_cast_concrete_has_no_blank_course(self):
        v, f = songstructures._parts("streets")["morocco"]
        for end in (-2., 2.):
            triangles = v["pos"][f[(v["pos"][f, 0] == end).all(axis=1)]]
            self.assertGreater(len(triangles), 3)
            self.assertGreater(np.ptp(triangles[:, :, 1]), .85)
        _, jpg = songstructures.diffuse_texture("streets", "favelas", "streets.jpg")
        # The second horizontal strip includes the mossy foot, all the way to its lower gutter.
        concrete = np.asarray(Image.open(io.BytesIO(jpg)).convert("L"))[260:508]
        self.assertGreater(concrete.mean(axis=1).min(), 25)


class NightTest(unittest.TestCase):
    def test_refresh_updates_the_shared_room_script_on_both_coasts(self):
        from track import songrooms
        from unittest.mock import patch
        for world in ("halong", "amalfi"):
            with self.subTest(world=world), tempfile.TemporaryDirectory() as folder:
                ext = Path(folder)
                (ext/f"map2lap_{world}.kn5").touch()
                rows = [["house", *range(12)]]
                (ext/f"map2lap_{world}.json").write_text(json.dumps({"rows": rows, "sea": 1}))
                module = ext/"map2lap_rooms.lua"
                module.write_bytes(b"old")
                for suffix in ("json", "kn5"):
                    (ext/f"map2lap_rooms.{suffix}").touch()
                changed = {}
                songrooms.refresh(ext, changed)
                self.assertEqual(changed, {module: (ROOT/"src/track/map2lap_rooms.lua").read_bytes()})
                (ext/"map2lap_rooms.kn5").unlink()
                with patch.object(songrooms, "_files", return_value={"map2lap_rooms.json": b"{}"}) as build:
                    songrooms.refresh(ext, {})
                    build.assert_called_once_with(rows, world)


    def night_emitter(self, scene, mats, nodes, name, first=0):
        """Verify both a night-switched CSP source and a physical diffuser."""
        for prefix in ("[LIGHT_SERIES_...]", "[MATERIAL_ADJUSTMENT_...]"):
            sections = [s.split("\n[", 1)[0] for s in scene.CONFIG.split(prefix)[1:]]
            self.assertTrue(any("MATERIALS = "+name+"\n" in s and "CONDITION = NIGHT_SMOOTH" in s
                                for s in sections), (name, prefix))
        heads = [n for n in nodes if n.material >= first and mats[n.material-first].name == name]
        self.assertTrue(heads)
        self.assertTrue(all(n.name.startswith("nocol_") for n in heads))
        return np.concatenate([n.vertices["pos"] for n in heads])

    def test_work_lights_follow_twenty_banked_bays_and_leave_the_wall_solid(self):
        _, pit = lanes()
        for scene, world in ((songfavelas, "favelas"), (songmorocco, "morocco")):
            with self.subTest(world=world):
                mats, _, nodes = scene.fittings(pit, 12, 4)
                p = self.night_emitter(scene, mats, nodes, world+"_apron_glass", 12)
                inside = self.night_emitter(scene, mats, nodes, world+"_shop_glass", 12)
                self.assertGreaterEqual(len(inside), 20*4)
                for station in songpit.BAY*(np.arange(20)-9.5):
                    edge, right, up, forward = pit.axes(station)
                    q = p-edge
                    at = q[abs(q@forward) < 4.7]
                    self.assertGreater(len(at), 0)
                    self.assertTrue(((at@up > 3.45) & (at@up < 5.)).all())
                    self.assertTrue(((at@right > 13.) & (at@right < 15.6)).all())
                    rooms = inside-edge
                    lights = rooms[abs(rooms@forward) < 4.7]
                    self.assertGreaterEqual(len(lights), 16 if scene is songfavelas else 4)
                    self.assertTrue((lights@right > 16.).all())
                    self.assertTrue(((lights@up > 3.25) & (lights@up < 4.2)).all())
                wall = next(n for n in nodes if n.name == "1WALL_music_lane_divider")
                self.assertEqual(len(wall.vertices), 388)
                self.assertFalse(any("pit" in n.name.lower() for n in nodes if n.name.startswith("1WALL")))
                if scene is songmorocco:
                    self.assertFalse(wall.renderable)
                    self.assertTrue(any(n.name.startswith("nocol_morocco_divider") for n in nodes))

    def test_amber_lanterns_on_both_faces_leave_the_countdown_independent(self):
        _, pit = lanes()
        with tempfile.TemporaryDirectory() as folder:
            mats, images = [], []
            nodes = songmorocco.timing(pit, "Rallye", Path(folder), mats, images)
            p = self.night_emitter(songmorocco, mats, nodes, "morocco_brazier")
            self.assertEqual(len([n for n in nodes if n.name.startswith("KS_START_LIGHT")]), 6)
            for s in (pit.station(songalpinepit.START_AHEAD), pit.deck.distance[-1]-songpit.RUNOUT):
                for sign in (-1, 1):
                    q = p[(abs(p[:, 2]+s) < 12.) & (sign*p[:, 0] > 4.)]
                    self.assertGreater(np.ptp(q[:, 2]), 3.)
                    self.assertGreater(q[:, 1].min(), 4.7)
            self.night_emitter(songmorocco, mats, nodes, "morocco_arch_glass")

    def test_grid_lights_cover_the_divider_and_both_pit_mouths(self):
        _, pit = lanes()
        for scene, world in ((songfavelas, "favelas"), (songmorocco, "morocco")):
            with self.subTest(world=world):
                mats, _, nodes = scene.fittings(pit, 12, 4)
                p = self.night_emitter(scene, mats, nodes, world+"_grid_glass", 12)
                x = -p[:, 2]-pit.origin
                self.assertGreater(x.max(), 120.)
                self.assertLess(x.min(), -120.)
                self.assertTrue((abs(x-songalpinepit.START_AHEAD)>6.).all())
                # Uprights inside the working straight must stay on the 60 cm wide divider.
                mast = next(n for n in nodes if n.name == "nocol_"+world+"_grid_post")
                pos = mast.vertices["pos"]
                edge, right, up, _ = pit.axes(0.)
                inside = pos[abs(-pos[:, 2]-pit.origin) < 96.]-edge
                low = inside[inside@up < 4.5]
                self.assertTrue(((low@right > 1.45) & (low@right < 2.05)).all())
                self.assertLess((low@up).min(), .94)
                self.assertGreater((low@up).min(), .8)

    def test_start_boards_have_an_independent_night_backlight(self):
        _, pit = lanes()
        with tempfile.TemporaryDirectory() as folder:
            for scene, world in ((songfavelas, "favelas"), (songmorocco, "morocco")):
                mats, images = [], []
                nodes = scene.timing(pit, "Teste", Path(folder), mats, images)
                self.night_emitter(scene, mats, nodes, world+"_arch_glass")
                section = next(s.split("\n[", 1)[0] for s in scene.CONFIG.split("[MATERIAL_ADJUSTMENT_...]")[1:]
                               if f"MATERIALS = {world}_start, {world}_finish" in s)
                self.assertIn("CONDITION = NIGHT_SMOOTH", section)
                self.assertNotIn("_lens_", section)
                for mat in mats:
                    if mat.name in (world+"_start", world+"_finish"):
                        self.assertTrue(any(prop[0]=="ksEmissive" for prop in mat.props))

    def test_front_windows_are_cut_from_real_panes_and_grouped_per_room(self):
        from track import songrooms
        with tempfile.TemporaryDirectory() as folder:
            ext = Path(folder)
            roles = (*songmorocco.HOUSES, "adobe0", "adobe1", "adobe2", "adobe3")
            songrooms.write(ext, [[role] for role in (*roles, "rugs")])
            rooms = json.loads((ext/"map2lap_rooms.json").read_text())
            self.assertEqual(set(rooms), set(roles))
            nodes = kn5.read(ext/"map2lap_rooms.kn5")["root"].children
            self.assertEqual(len(nodes), len(rooms))
            for n in nodes:
                role = n.name.removeprefix("nocol_rooms_")
                tags = n.vertices["uv"][:, 0].astype(int)
                self.assertEqual(set(tags), set(range(len(rooms[role]))))
                self.assertGreater(len(rooms[role]), 2)
                self.assertTrue((np.ptp(tags[n.indices.reshape(-1, 3)], axis=1)==0).all())
                for i, room in enumerate(rooms[role]):
                    p = n.vertices["pos"][tags == i]
                    self.assertGreater(np.ptp(p[:, 1]), .3)
                    self.assertLess(np.ptp(p[:, 1]), 3.)
                    np.testing.assert_allclose((p.min(axis=0)+p.max(axis=0))*.5, room[:3], atol=.02)
                    self.assertAlmostEqual(np.linalg.norm(room[3:]), 1., places=4)

    def test_skyline_and_detailed_favelas_homes_have_windows(self):
        from track import songrooms
        with tempfile.TemporaryDirectory() as folder:
            ext = Path(folder)
            rows = [["loja0"], ["casa2"], ["laje1"], ["bairro0"], ["morro2"], ["garage"], ["bollard"]]
            songrooms.write(ext, rows, world="favelas")
            rooms = json.loads((ext/"map2lap_rooms.json").read_text())
            for name in ("loja0", "casa2", "laje1", "bairro0", "morro2"):
                self.assertGreater(len(rooms[name]), 1)
            for name in ("loja0", "casa2", "laje1"):
                delta = np.asarray(rooms[name]) - np.asarray(rooms[name+"lod"])
                self.assertLess(abs(delta).max(), .19, name)
            self.assertNotIn("garage", rooms)
            self.assertNotIn("bollard", rooms)

    def test_play_adds_windows_once_without_registering_a_second_track_script(self):
        from app import musictrack
        from track import songtown
        with tempfile.TemporaryDirectory() as folder:
            track = Path(folder)
            ext = track/"extension"
            ext.mkdir()
            (track/"ui").mkdir()
            (track/"ui/ui_track.json").write_text(json.dumps({"map2lap_music_world": "morocco"}))
            (ext/"map2lap_song.ogg").touch()
            rows = []
            songtown.put(rows, "rose", np.ones(3), np.eye(3))
            songtown.library(ext, "morocco", rows, [("medina", songmorocco.SHEET)])
            original = (ext/"map2lap_morocco.kn5").read_bytes()
            musictrack.prepare_playback(track, "stage")
            for suffix in ("lua", "kn5", "json"):
                self.assertTrue((ext/("map2lap_rooms."+suffix)).is_file())
            self.assertNotIn("SCRIPT=map2lap_rooms", (ext/"ext_config.ini").read_text())
            self.assertEqual(original, (ext/"map2lap_morocco.kn5").read_bytes())
            changed = {}
            musictrack.street_visuals(ext, changed)
            self.assertFalse(changed)

    @unittest.skipUnless(shutil.which("luajit") or shutil.which("lua"), "requires a Lua interpreter")
    def test_streamed_windows_night_on_off_and_light_budget(self):
        for world in ("morocco", "favelas"):
            subprocess.run([shutil.which("luajit") or "lua", Path(__file__).with_name("songrooms.lua"),
                            ROOT/f"src/track/map2lap_{world}.lua"], check=True)

    @unittest.skipUnless(shutil.which("glslangValidator"), "requires glslangValidator")
    def test_room_shader_compiles_for_the_track_renderer(self):
        source = (ROOT/"src/track/map2lap_rooms.lua").read_text().split("[[", 1)[1].split("]]", 1)[0]
        header = """struct PS_IN { float2 Tex : TEXCOORD0; float3 PosC : TEXCOORD1; float Fog : TEXCOORD2; };
cbuffer State { float gSeed, gRio, gShare, gNight, gWhiteRefPoint; };
"""
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"windows.hlsl"
            path.write_text(header+source.replace("main(PS_IN pin)", "main(PS_IN pin) : SV_Target"))
            run = subprocess.run(["glslangValidator", "-D", "-V", "-S", "frag", "-e", "main",
                                  "--auto-map-bindings", path.name], cwd=folder, capture_output=True, text=True,
                                 check=False)
            self.assertEqual(run.returncode, 0, run.stderr+run.stdout)


if __name__ == "__main__":
    unittest.main()
