"""The Rio hillside design. Tight streets, forest gaps and the shared song deck."""

import json
import sys
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from track import songlive, songmars, songpit, songscenery, songstructures, songtrack


def avenue(length=4900, half=4.0):
    """Banked, climbing Route including its grid approach and braking area. Pure."""
    d = np.arange(0.0, length + 1.0, 2.0)
    y = 0.06 * d
    centre = np.stack((0 * d, y, -d), axis=1)
    bank = 0.075 * np.sin(d / 80.0)
    side = half * np.stack((np.cos(bank), np.sin(bank), 0 * d), axis=1)
    return songpit.PitLane(np.stack((centre - side, centre, centre + side), axis=1), False)


class FavelasTest(unittest.TestCase):
    def test_daylight_choice_for_both_layouts(self):
        for kind in ("route", "circuit"):
            self.assertEqual(songtrack.resolve_design(kind, "seed", "favelas"), "favelas")
        self.assertIn("favelas", songmars.CLIFF_WORLDS)
        self.assertNotIn("favelas", songmars.PLANETS)
        self.assertEqual(songlive.options({"kind": "route", "design": "favelas"})["design"], "space")
        self.assertFalse(songscenery.tunnel_lighting("favelas"))

    def test_play_refreshes_instance_script_without_adding_planets(self):
        from app import musictrack

        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            ext = folder / "extension"
            ext.mkdir()
            (folder / "ui").mkdir()
            (folder / "ui/ui_track.json").write_text(json.dumps({"map2lap_music_world": "favelas"}))
            for suffix in ("json", "kn5"):
                (ext / ("map2lap_favelas." + suffix)).touch()
            (ext / "map2lap_song.ogg").touch()
            musictrack.prepare_playback(folder, "stage")
            self.assertTrue((ext / "map2lap_favelas.lua").is_file())
            self.assertFalse((ext / "map2lap_moon.lua").exists())

    def test_a_short_forest_link_between_city_streets_preserves_the_portal_blocks(self):
        from track import songfavelas as fav

        pit = avenue()
        layout = songstructures.tunnel_layout(pit.deck, False, pit)
        stretches = fav.forest(pit, layout, "rio")
        self.assertEqual(stretches, fav.forest(pit, layout, "rio"))
        self.assertGreaterEqual(sum(b - a for a, b in stretches), 250)
        self.assertLess(sum(b - a for a, b in stretches), 820)
        stations, spans = layout
        for a, b in stretches:
            self.assertGreater(a, pit.origin + pit.access_end + 150)
            self.assertLess(b, pit.deck.distance[-1] - songpit.RUNOUT - 150)
            for i, j in spans:
                self.assertTrue(stations[j] < a or b < stations[i])
        self.assertTrue(fav.forest(avenue(2050), (stations, []), "short"))
        self.assertEqual(fav.forest(avenue(1130), (stations, []), "tiny"), [])

    def test_narrow_drainage_keeps_the_pit_clear_and_the_shoulder_drivable(self):
        from track import songfavelas as fav

        pit = avenue()
        d = pit.deck.distance
        source = np.full((len(d), 2), 12.)
        source[(d > 1800) & (d < 2000), 0] = 1.5
        width = fav.runoff(pit, source, [(1710., 2140.)])
        self.assertTrue(np.all((width > 0.) & (width <= source)))
        self.assertLess(np.median(width), .55)
        self.assertGreater(np.mean(width[(d > 1800) & (d < 2000)]), 1.0)
        self.assertAlmostEqual(width[np.argmin(abs(d - pit.origin)), 1], 12.)
        deck = pit.deck
        sides = songscenery.field_edges(deck.centre, deck.width[:, None] * deck.right, pit.width(d), width)
        for sign, rim in zip((-1, 1), sides):
            delta = rim - songscenery.runoff_edge(pit, sign)
            self.assertTrue(np.all(np.sum(delta * (sign * deck.right), axis=1) > 0.1))

    def test_drains_join_banked_road_without_dirt_or_neon(self):
        from track import songasfalto, songfavelas as fav

        pit = avenue(2120)
        deck = pit.deck
        edge = deck.width[:, None]*deck.right
        source = fav.runoff(pit, songscenery.FIELD, [])
        sides = songscenery.field_edges(deck.centre, edge, pit.width(deck.distance), source)
        grid = np.array([-3000., 3000.])
        runoff = songmars._runoff(pit, *sides, grid, grid, np.zeros((2, 2)), 3, 4, paved=True)
        drains = [n for n in runoff if n.name.startswith("1ROAD_favelas_drain_")]
        self.assertEqual(len(drains), 2)
        self.assertFalse(any(n.name.startswith(("1GRAVEL", "1GRASS")) for n in runoff))
        for n, rim, sign in zip(drains, sides, (-1, 1)):
            self.assertEqual(n.material, 4)
            p = n.vertices["pos"].reshape(-1, 2, 3)
            np.testing.assert_allclose(p[:, 0], songscenery.runoff_edge(pit, sign), atol=.0002)
            np.testing.assert_allclose(p[:, 1], rim, atol=.0002)
            self.assertLess(np.max(np.abs(n.vertices["uv"][:, 0])), 5.)
            self.assertGreater(np.ptp(n.vertices["uv"][:, 1]), 160.)
        road = np.stack((deck.centre-edge, deck.centre, deck.centre+edge), axis=1)
        paint, sheets, scenery = songscenery.scenery(road.reshape(-1, 3), 0, pit=pit, field=source, world="favelas")
        self.assertEqual(paint[8].name, "favelas_shoulder")
        self.assertIn(paint[8].maps[0][2], dict(sheets))
        self.assertFalse(any(n.name.startswith("nocol_music_edge") for n in scenery))
        drain, image = songasfalto.drain()
        self.assertEqual(drain.maps[0][2], image[0])
        self.assertEqual(image[1][:4], b"DDS ")

    @unittest.skipUnless(shutil.which("luajit"), "Needs LuaJIT for CSP streaming")
    def test_streaming_prioritises_the_current_block_and_retires_far_away_holders(self):
        subprocess.run(["luajit", Path(__file__).with_name("songfavelas.lua"),
                        ROOT / "src/track/map2lap_favelas.lua", ROOT / "src/track/map2lap_places.lua"], check=True)

    def test_timing_towers_follow_bank_and_clear_the_race_and_pit(self):
        from track import songfavelas as fav

        for half in (3., 12.):
            pit = avenue(2550, half)
            with tempfile.TemporaryDirectory() as path:
                paints, textures = [], []
                nodes = fav.timing(pit, "No morro", Path(path), paints, textures)
                self.assertEqual(len([n for n in nodes if n.name.startswith("KS_START_LIGHT_")]), 6)
                self.assertTrue((Path(path)/"startinglights.ini").exists())
                bridges = [n for n in nodes if n.name.startswith("nocol_favelas_gantry")]
                piers = [n for n in nodes if n.name.startswith("nocol_favelas_pier")]
                self.assertEqual(len(bridges), 2)
                self.assertEqual(len(piers), 4)
                self.assertTrue({"favelas_start.jpg", "favelas_finish.jpg"} <= dict(textures).keys())
                for i, bridge in enumerate(bridges):
                    p = bridge.vertices["pos"]
                    posts = [n.vertices["pos"] for n in piers[i*2:i*2+2]]
                    for post in posts:
                        self.assertGreater(np.min(abs(post[:, 0])), half+1.)
                        self.assertLess(abs(post[:, 1].max()-p[:, 1].min()), .03)
                    self.assertLess(abs(np.ptp(p[:, 0])-abs(posts[1][:, 0].mean()-posts[0][:, 0].mean())), .08)
                    self.assertGreater(np.min(p[:, 1]+p[:, 2]*.06), 5.3)
                for n in nodes:
                    self.assertGreaterEqual(n.material, 0)
                    self.assertLess(n.material, len(paints))

    def test_service_lane_retains_the_divider_and_twenty_usable_stalls(self):
        from track import songfavelas as fav

        pit = avenue()
        paint, sheets, nodes = fav.fittings(pit, 12, 4)
        wall = next(n for n in nodes if n.name.startswith("1WALL_music_lane_divider"))
        self.assertTrue(wall.renderable)
        self.assertGreater(np.ptp(wall.vertices["uv"][:, 0]), 5.)
        self.assertEqual(wall.material, 12)
        self.assertIn(paint[0].maps[0][2], dict(sheets))
        garages = fav.garages(pit)
        self.assertEqual(len(garages), 20)
        for row in garages:
            self.assertEqual(row[0], "garage")
            self.assertGreater(row[1], 19.)
            self.assertLess(row[1], 25.)
            self.assertGreater(row[10], .97)
            self.assertGreater(row[8], .97)

    def test_export_connects_stone_asphalt_hills_and_the_local_reflection_pass(self):
        from unittest.mock import patch
        from app import musictrack
        from track import kn5, songalpine, songalpinepaving, songalpinepit, songasfalto, songtijuca

        def terrain(pit, left, right, first, seed, world, *, plan, **kwargs):
            self.assertEqual(world, "favelas")
            x, z = np.array([-10000., 10000.]), np.array([-10000., 10000.])
            plan.update(terrain=(x, z, np.zeros((2, 2)), None), trees=[])
            return [], [], []

        def road(variant, panels, pitch):
            return songalpine._material(songasfalto.NAMES[variant], "music_light.png"), []

        # Exercise the actual exporter and model writer without rebaking several square kilometres of terrain.
        song = dict(duration=48, window_dt=1., energy=np.repeat([.4, .96, .3, .72], 12))
        with (tempfile.TemporaryDirectory() as ac,
              patch.object(songmars, "scenery", terrain),
              patch.object(songasfalto, "material", road),
              patch.object(songalpine, "road_material", lambda n: road(0, n, 4.)),
              patch.object(songalpinepaving, "material",
                           lambda key: (songalpine._material(key, "music_light.png"), {})),
              patch.object(songalpinepit, "fittings", side_effect=AssertionError("Wrong garages")),
              patch.object(songtijuca, "write", return_value="trees") as trees):
            archive = songtrack.build_song(song, "Leste", ac, kind="route", design="favelas")
            folder, _ = musictrack.unpack(archive, ac)
            ext = folder/"extension"
            config = (ext/"ext_config.ini").read_text()
            self.assertIn("map2lap_favelas.lua", config)
            self.assertNotIn("map2lap_moon", config)
            self.assertIn("favelas_glass", config)
            trees.assert_called_once()
            self.assertTrue((ext/"map2lap_favelas.kn5").is_file())
            data = json.loads((ext/"map2lap_roadwear.json").read_text())
            self.assertEqual(data["tile"], 32.)
            self.assertTrue(data["wet"])
            self.assertLess(data["dampness"], .25)
            model = kn5.read(folder/(folder.name+".kn5"))
            meshes = kn5.walk_meshes(model["root"])
            sheets = [k for k, _, _ in model["textures"]]
            self.assertEqual(len(set(sheets)), len(sheets))
            self.assertTrue(all(k in sheets for m in model["materials"] for _, _, k in m.maps))
            names = {model["materials"][n.material].name for n in meshes if n.name.startswith("1ROAD_")}
            self.assertTrue(set(songasfalto.NAMES) <= names)
            self.assertTrue(all(n.cast_shadows == 0 for n in meshes if n.name.startswith("1ROAD_")))
