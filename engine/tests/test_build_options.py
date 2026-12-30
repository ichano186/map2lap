"""A track's terrain spacing survives sharing and each build gets its own worker environment."""
import base64
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
import server
from app import buildoptions, mytracks, trackcode


class TrackCodeGridTest(unittest.TestCase):
    def test_custom_pins_survive_sharing_a_build_and_do_not_leak_into_the_next_route(self):
        ordinary = self.info(points=[[46., 14.], [46.01, 14.01], [46.02, 14.02]], kind="circuit")
        selected = dict(ordinary, custom_pins=[3])
        code = trackcode.encode(selected)
        self.assertTrue(code.startswith("M2L8-"))
        self.assertEqual(trackcode.encode(ordinary), trackcode.encode(dict(ordinary, custom_pins=[])))
        self.assertEqual(trackcode.decode(code)["custom_pins"], [3])
        self.assertEqual(len({mytracks._same(d) for d in (ordinary, selected, dict(ordinary, custom_pins=[2]))}), 3)
        with mock.patch.dict(os.environ, buildoptions.environment(selected)):
            self.assertEqual(buildoptions.routing(buildoptions.from_environment()), {"custom_pins": [3]})
            with mock.patch.dict(os.environ, buildoptions.environment(ordinary)):
                self.assertFalse(buildoptions.routing(buildoptions.from_environment()))

    def test_custom_pins_are_unique_after_the_start_and_cannot_mix_with_whole_route_flags(self):
        for pins in ([1], [3], [-1], [0], [False], [2, 2], [2.], ["2"], "2", 2, None):
            with self.subTest(pins=pins), self.assertRaises(ValueError):
                buildoptions.routing(self.info(custom_pins=pins))
        with self.assertRaises(ValueError):
            buildoptions.routing(self.info(custom_pins=[2], pedestrian_roads=True))
        for prefix, routes in (("M2L8-", {"custom_pins": []}), ("M2L8-", {"custom_pins": [3]}),
                               ("M2L8-", {"connect_raceways": True}), ("M2L7-", {"custom_pins": [2]})):
            data = {"p": [[46, 14], [47, 15]], "w": 100, "r": routes}
            code = prefix + base64.urlsafe_b64encode(zlib.compress(json.dumps(data).encode())).decode()
            with self.subTest(routes=routes), self.assertRaises(trackcode.BadCode):
                trackcode.decode(code)

    def test_incomplete_or_unknown_routing_choices_never_silently_change_the_route(self):
        for routes in (None, {}, {"pedestrian_roads": False}, {"connect_raceways": 1}, {"walking": True}):
            data = {"p": [[46, 14], [47, 15]], "w": 100}
            if routes is not None:
                data["r"] = routes
            code = trackcode.ROUTING_PREFIX + base64.urlsafe_b64encode(zlib.compress(json.dumps(data).encode())).decode()
            with self.subTest(routes=routes), self.assertRaises(trackcode.BadCode):
                trackcode.decode(code)

    def test_routing_choices_survive_sharing_and_reach_the_build_independently(self):
        ordinary = self.info()
        self.assertEqual(trackcode.encode(ordinary),
                         trackcode.encode(self.info(connect_raceways=False, pedestrian_roads=False)))
        for race, walk in [(False, True), (True, False), (True, True)]:
            with self.subTest(race=race, walk=walk):
                settings = self.info(kind="circuit", connect_raceways=race, pedestrian_roads=walk, infer_sidewalks=False)
                code = trackcode.encode(settings)
                self.assertTrue(code.startswith("M2L7-"))
                with mock.patch.dict(os.environ, buildoptions.environment(settings)):
                    for got in [trackcode.decode(code), buildoptions.from_environment()]:
                        self.assertIs(got["connect_raceways"], race)
                        self.assertIs(got["pedestrian_roads"], walk)
                        self.assertFalse(got["infer_sidewalks"])
                self.assertNotEqual(mytracks._same(self.info(kind="circuit", infer_sidewalks=False)), mytracks._same(settings))
        area = self.info(area=[46, 14, 47, 15])
        self.assertEqual(trackcode.encode(area), trackcode.encode(dict(area, pedestrian_roads=True, connect_raceways=True)))
        for option in ("pedestrian_roads", "connect_raceways"):
            self.assertFalse(trackcode.decode(trackcode.encode(ordinary))[option])
            with self.assertRaises(ValueError):
                buildoptions.checked({option: "false"})

    def test_mapped_only_survives_sharing_and_reaches_workers(self):
        self.assertTrue(trackcode.decode(trackcode.encode(self.info()))["infer_sidewalks"])
        code = trackcode.encode(self.info(infer_sidewalks=False))
        self.assertTrue(code.startswith("M2L6-"))
        self.assertFalse(trackcode.decode(code)["infer_sidewalks"])
        with mock.patch.dict(os.environ, buildoptions.environment({"infer_sidewalks": False})):
            self.assertFalse(buildoptions.from_environment()["infer_sidewalks"])
        with self.assertRaises(ValueError):
            buildoptions.checked({"infer_sidewalks": 0})

    def test_deferred_ai_line_survives_sharing_and_reaches_the_build(self):
        normal = self.info()
        deferred = self.info(generate_ai_line=False, auto_stitch=True)
        self.assertEqual(trackcode.encode(normal), trackcode.encode(self.info(generate_ai_line=True)))
        self.assertTrue(trackcode.decode(trackcode.encode(normal))["generate_ai_line"])
        code = trackcode.encode(deferred)
        self.assertTrue(code.startswith("M2L5-"))
        self.assertFalse(trackcode.decode(code)["generate_ai_line"])
        with mock.patch.dict(os.environ, buildoptions.environment(deferred)):
            self.assertFalse(buildoptions.from_environment()["generate_ai_line"])
        with self.assertRaises(ValueError):
            buildoptions.checked({"generate_ai_line": "false"})

    def test_hd_quality_roundtrips_and_old_codes_stay_sd(self):
        hd = trackcode.encode(self.info(ground_quality='hd'))
        self.assertTrue(hd.startswith('M2L3-'), 'Old apps must refuse HD instead of silently building SD')
        self.assertEqual(trackcode.decode(hd)['ground_quality'], 'hd')
        self.assertEqual(trackcode.decode(trackcode.encode(self.info()))['ground_quality'], 'sd')
        self.assertNotEqual(mytracks._same(self.info()), mytracks._same(self.info(ground_quality='hd')))

    def test_ground_quality_validation_and_worker_environment(self):
        self.assertEqual(buildoptions.environment({'ground_quality': 'hd'})['BNE_GROUND_QUALITY'], 'hd')
        with mock.patch.dict(os.environ, BNE_GROUND_QUALITY='hd'):
            self.assertEqual(buildoptions.from_environment()['ground_quality'], 'hd')
        for value in ('HD', 'ultra', None, True, 1):
            with self.subTest(value=value), self.assertRaises(ValueError):
                buildoptions.checked({'ground_quality': value})
    def test_auto_stitch_roundtrips_and_older_apps_refuse_it(self):
        for extra in ({}, {"ground_quality": "hd"}):
            with self.subTest(extra=extra):
                code = trackcode.encode(self.info(auto_stitch=True, **extra))
                self.assertTrue(code.startswith("M2L4-"), "Old apps must refuse Auto-Stitch instead of building without it")
                self.assertTrue(trackcode.decode(code)["auto_stitch"])
        self.assertFalse(trackcode.decode(trackcode.encode(self.info()))["auto_stitch"])
        self.assertEqual(trackcode.encode(self.info()), trackcode.encode(self.info(auto_stitch=False)))
        self.assertNotEqual(mytracks._same(self.info()), mytracks._same(self.info(auto_stitch=True)))

    def test_auto_stitch_validation_and_worker_environment(self):
        self.assertFalse(buildoptions.checked({})["auto_stitch"])
        self.assertEqual(buildoptions.environment({"auto_stitch": True})["BNE_AUTO_STITCH"], "1")
        with mock.patch.dict(os.environ, BNE_AUTO_STITCH="1"):
            self.assertTrue(buildoptions.from_environment()["auto_stitch"])
        for value in (1, "on", None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                buildoptions.checked({"auto_stitch": value})

    def info(self, **extra):
        return {"title": "Grid", "track_version": "0.6.0", "points": [[46., 14.], [46.01, 14.01]],
                "width": 100, **extra}

    def test_road_smoothing_survives_sharing_and_reaches_the_workers(self):
        """The build option for smoother roads: a track built with it is another track than without, a code holds it
        (an app that does not know it must refuse the code, not build the bumpier road), the grading reads it."""
        self.assertEqual(buildoptions.checked({})["road_smoothing"], "standard")
        self.assertEqual(buildoptions.environment({})["BNE_ROAD_SMOOTH"], "1")
        self.assertEqual(trackcode.encode(self.info()), trackcode.encode(self.info(road_smoothing="standard")))
        for choice, factor in (("smooth", "2"),):
            with self.subTest(choice=choice):
                settings = self.info(road_smoothing=choice, ground_quality="hd")
                code = trackcode.encode(settings)
                self.assertTrue(code.startswith("M2L9-"))
                self.assertEqual(trackcode.decode(code)["road_smoothing"], choice)
                self.assertEqual(trackcode.decode(code)["ground_quality"], "hd")
                self.assertEqual(buildoptions.environment(settings)["BNE_ROAD_SMOOTH"], factor)
                with mock.patch.dict(os.environ, buildoptions.environment(settings)):
                    self.assertEqual(buildoptions.from_environment()["road_smoothing"], choice)
                self.assertNotEqual(mytracks._same(self.info()), mytracks._same(self.info(road_smoothing=choice)))
        self.assertEqual(trackcode.decode(trackcode.encode(self.info()))["road_smoothing"], "standard")
        for value in ("Smooth", "extra", 2, True, None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                buildoptions.checked({"road_smoothing": value})
        with mock.patch.dict(os.environ, BNE_ROAD_SMOOTH="5"), self.assertRaises(ValueError):
            buildoptions.from_environment()
        body = base64.urlsafe_b64encode(zlib.compress(json.dumps(
            {"p": [[46, 14], [47, 15]], "w": 100, "m": "smooth"}).encode())).decode()
        with self.assertRaises(trackcode.BadCode):
            trackcode.decode("M2L2-" + body)            # (the option only under its own prefix)
        with self.assertRaises(trackcode.BadCode):
            trackcode.decode("M2L9-" + base64.urlsafe_b64encode(zlib.compress(json.dumps(
                {"p": [[46, 14], [47, 15]], "w": 100}).encode())).decode())

    def test_one_metre_route_and_area_codes_retain_their_spacing(self):
        for info in (self.info(terrain_cell_m=1), self.info(terrain_cell_m=1, area=[46, 14, 47, 15])):
            code = trackcode.encode(info)
            self.assertTrue(code.startswith("M2L2-"), "Older apps must refuse a grid they cannot reproduce")
            self.assertEqual(trackcode.decode(code)["terrain_cell_m"], 1)

    def test_old_codes_default_to_two_metres_and_their_encoding_stays_compatible(self):
        old = trackcode.encode(self.info())
        self.assertEqual(trackcode.decode(old)["terrain_cell_m"], 2)
        self.assertEqual(old, trackcode.encode(self.info(terrain_cell_m=2)))

    def test_codes_refuse_unsupported_grids_instead_of_building_a_different_track(self):
        for value in (0.5, True, "1", None):
            data = {"v": "0.6.0", "t": "Grid", "p": [[46, 14], [47, 15]], "w": 100, "g": value}
            code = trackcode.PREFIX + base64.urlsafe_b64encode(zlib.compress(json.dumps(data).encode())).decode().rstrip("=")
            with self.subTest(value=value), self.assertRaises(trackcode.BadCode):
                trackcode.decode(code)


class BuildGridTest(unittest.TestCase):
    def test_custom_pin_numbers_reach_only_the_requesting_worker(self):
        points = [(46, 14), (47, 15)]
        with mock.patch.object(server.threading, "Thread") as thread:
            self.assertEqual(server.start_build("lake", "Lake", points, 100, None, custom_pins=[3])[0], 400)
            self.assertEqual(server.start_build("lake", "Lake", points, 100, None, custom_pins=[2])[0], 200)
        with mock.patch.object(server, "_run_build") as run:
            server.run_build(*thread.call_args.kwargs["args"], **thread.call_args.kwargs["kwargs"])
        self.assertEqual(buildoptions.routing(run.call_args.args[-1]), {"custom_pins": [2]})

    def test_existing_positional_build_options_still_reach_the_worker(self):
        with mock.patch.object(server, "_run_build") as run:
            server.run_build([], "race", False, 0., 1, False, 1., "hd", True, False, False)
        options = buildoptions.checked(run.call_args.args[-1])
        self.assertTrue(options["auto_stitch"])
        self.assertFalse(options["generate_ai_line"])
        self.assertFalse(options["infer_sidewalks"])
        self.assertFalse(buildoptions.routing(options))

    def test_mixed_routing_reaches_the_child_process(self):
        with mock.patch.object(server.threading, "Thread") as thread:
            status, _ = server.start_build("lake", "Lake", [(46, 14), (47, 15)], 100, None, pedestrian_roads=True)
        self.assertEqual(status, 200)
        process = mock.Mock(stdout=['RESULT {"name":"lake"}\n'], pid=123, wait=mock.Mock(return_value=0))
        with (mock.patch.object(server, "MARK", str(Path(self.root) / "running.json")),
              mock.patch.object(server, "build_log", return_value=None),
              mock.patch.object(server.subprocess, "Popen", return_value=process) as popen):
            server.run_build(*thread.call_args.kwargs["args"], **thread.call_args.kwargs["kwargs"])
            with mock.patch.dict(os.environ, popen.call_args.kwargs["env"]):
                self.assertTrue(buildoptions.from_environment()["pedestrian_roads"])
                self.assertFalse(buildoptions.from_environment()["connect_raceways"])

    def test_ground_quality_is_captured_and_sent_to_only_the_child(self):
        with mock.patch.object(server.threading, 'Thread') as thread:
            status, _ = server.start_build('quality', 'Quality', [(46, 14), (47, 15)], 100, None, ground_quality='hd')
        self.assertEqual(status, 200)
        self.assertEqual(thread.call_args.kwargs['args'][-1], 'hd')
        process = mock.Mock(stdout=['RESULT {"name":"quality"}\n'], pid=123, wait=mock.Mock(return_value=0))
        with (mock.patch.dict(os.environ, BNE_GROUND_QUALITY='hd'),
              mock.patch.object(server, 'MARK', str(Path(self.root) / 'running.json')),
              mock.patch.object(server, 'build_log', return_value=None),
              mock.patch.object(server.subprocess, 'Popen', return_value=process) as popen):
            server.run_build([], 'quality', False, 0., ground_quality='sd')
            self.assertEqual(popen.call_args.kwargs['env']['BNE_GROUND_QUALITY'], 'sd')
            self.assertEqual(os.environ['BNE_GROUND_QUALITY'], 'hd')
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = tmp.name
        for patch in (mock.patch.object(server.settings, "is_ac", return_value=True),
                      mock.patch.object(server.named, "exe", return_value=sys.executable),
                      mock.patch.object(server, "saved_in_editor", return_value=None),
                      mock.patch.object(server.csp, "busy", return_value=False),
                      mock.patch.object(server.trackcopy, "busy", return_value=False),
                      mock.patch.dict(server.job, state="idle", log=[]),
                      mock.patch.dict(server.running, clearing=False),
                      mock.patch.dict(server.updater.state, state="idle")):
            patch.start()
            self.addCleanup(patch.stop)

    def test_auto_stitch_is_captured_and_sent_to_only_the_child(self):
        with mock.patch.object(server.threading, "Thread") as thread:
            status, _ = server.start_build("stitch", "Stitch", [(46, 14), (47, 15)], 100, None, auto_stitch=True)
        self.assertEqual(status, 200)
        self.assertEqual(thread.call_args.kwargs["kwargs"], {"auto_stitch": True, "generate_ai_line": True, "infer_sidewalks": True,
                                                            "road_smoothing": "standard"})
        with mock.patch.object(server.threading, "Thread") as thread:
            self.assertEqual(server.start_build("stitch", "Stitch", [(46, 14), (47, 15)], 100, None, auto_stitch=1)[0], 400)
            thread.assert_not_called()
        process = mock.Mock(stdout=['RESULT {"name":"stitch"}\n'], pid=123, wait=mock.Mock(return_value=0))
        with (mock.patch.dict(os.environ, BNE_AUTO_STITCH="1"),
              mock.patch.object(server, "MARK", str(Path(self.root) / "running.json")),
              mock.patch.object(server, "build_log", return_value=None),
              mock.patch.object(server.subprocess, "Popen", return_value=process) as popen):
            server.run_build([], "stitch", False, 0.)
            self.assertEqual(popen.call_args.kwargs["env"]["BNE_AUTO_STITCH"], "0")
            self.assertEqual(os.environ["BNE_AUTO_STITCH"], "1")

    def test_each_build_captures_its_selected_grid(self):
        with mock.patch.object(server.threading, "Thread") as thread:
            status, _ = server.start_build("grid", "Grid", [(46, 14), (47, 15)], 100, None, terrain_cell_m=1)
        self.assertEqual(status, 200)
        self.assertEqual(thread.call_args.kwargs["args"][4], 1)

    def test_build_status_has_the_area_plan_before_the_first_progress_event(self):
        with mock.patch.object(server.threading, "Thread"):
            status, _ = server.start_build("grid", "Grid", [], None, [46, 14, 46.01, 14.01],
                                           terrain_cell_m=1, ground_quality="hd")
        self.assertEqual(status, 200)
        self.assertIsNone(server.job["progress"])
        self.assertEqual(server.job["plan"], {"title": "Grid", "phases": server.generator.AREA_PHASES,
                         "options": {"terrain_cell_m": 1, "ground_quality": "hd", "tree_spacing_m": 0,
                                     "auto_stitch": False, "parked_cars": True, "generate_ai_line": True, "infer_sidewalks": True,
                                     "road_smoothing": "standard", "pedestrian_roads": False, "connect_raceways": False}})

    def test_road_smoothing_is_captured_per_build(self):
        with mock.patch.object(server.threading, "Thread") as thread:
            status, _ = server.start_build("grid", "Grid", [(46, 14), (47, 15)], 100, None, road_smoothing="smooth")
        self.assertEqual(status, 200)
        self.assertEqual(thread.call_args.kwargs["kwargs"]["road_smoothing"], "smooth")
        self.assertEqual(server.job["plan"]["options"]["road_smoothing"], "smooth")
        with mock.patch.object(server.threading, "Thread") as thread:
            status, answer = server.start_build("grid", "Grid", [(46, 14), (47, 15)], 100, None, road_smoothing="max")
        self.assertEqual((status, thread.called), (400, False), answer)

    def test_car_and_tree_options_are_captured_per_build_and_shared_in_codes(self):
        with mock.patch.object(server.threading, "Thread") as thread:
            status, _ = server.start_build("grid", "Grid", [(46, 14), (47, 15)], 100, None,
                                           parked_cars=False, tree_spacing_m=5.5)
        self.assertEqual(status, 200)
        self.assertEqual(thread.call_args.kwargs["args"][5:], (False, 5.5, "sd"))
        info = {"title": "Sparse", "points": [[46, 14], [47, 15]], "width": 100,
                "parked_cars": False, "tree_spacing_m": 5.5}
        code = trackcode.encode(info)
        self.assertTrue(code.startswith("M2L2-"))
        decoded = trackcode.decode(code)
        self.assertFalse(decoded["parked_cars"])
        self.assertEqual(decoded["tree_spacing_m"], 5.5)

    def test_bad_scenery_options_are_refused_before_starting(self):
        for values in ({"parked_cars": 0}, {"tree_spacing_m": True}, {"tree_spacing_m": -1},
                       {"tree_spacing_m": 101}, {"tree_spacing_m": float("nan")}):
            with self.subTest(values=values), mock.patch.object(server.threading, "Thread") as thread:
                self.assertEqual(server.start_build("grid", "Grid", [(46, 14), (47, 15)], 100, None, **values)[0], 400)
                thread.assert_not_called()

    def test_bad_grid_is_refused_before_starting_a_worker(self):
        for value in (0.5, True, "1", None):
            with self.subTest(value=value), mock.patch.object(server.threading, "Thread") as thread:
                status, _ = server.start_build("grid", "Grid", [(46, 14), (47, 15)], 100, None, terrain_cell_m=value)
                self.assertEqual(status, 400)
                thread.assert_not_called()

    def test_build_worker_overrides_an_inherited_grid_without_changing_the_server_environment(self):
        process = mock.Mock(stdout=['RESULT {"name":"grid"}\n'], pid=123, wait=mock.Mock(return_value=0))
        with (mock.patch.dict(os.environ, BNE_AC_GRID_M="1"),
              mock.patch.object(server, "MARK", str(Path(self.root) / "running.json")),
              mock.patch.object(server, "build_log", return_value=None),
              mock.patch.object(server.subprocess, "Popen", return_value=process) as popen):
            server.run_build([], "grid", False, 0.0, terrain_cell_m=2)
            self.assertEqual(popen.call_args.kwargs["env"]["BNE_AC_GRID_M"], "2")
            self.assertEqual(os.environ["BNE_AC_GRID_M"], "1")


class GeneratorAutoStitchTest(unittest.TestCase):
    def test_auto_stitch_bakes_the_finished_kn5_and_a_failure_keeps_the_converted_track(self):
        import generator
        from app import autostitch
        lines = []
        with mock.patch.object(autostitch, "bake") as bake:
            generator._auto_stitch("track.kn5", "tiles", ["t_0_0.obj"], lines.append)
        bake.assert_called_once_with("track.kn5", Path("tiles"), ["t_0_0.obj"], lines.append)
        with mock.patch.object(autostitch, "bake", side_effect=RuntimeError("broken")):
            generator._auto_stitch("track.kn5", "tiles", ["t_0_0.obj"], lines.append)
        self.assertTrue(any("Auto-Stitch failed" in line and "broken" in line for line in lines))


class TrackIdentityGridTest(unittest.TestCase):
    def test_listing_repairs_an_experiment_track_code_that_predates_grid_support(self):
        with tempfile.TemporaryDirectory() as ac:
            folder = Path(ac) / "content/tracks/fine"
            (folder / "data").mkdir(parents=True)
            info = {"title": "Fine", "points": [[46, 14], [47, 15]], "width": 100,
                    "track_version": server.version.TRACK_VERSION}
            old_code = trackcode.encode(info)
            mytracks.save(str(folder), {**info, "terrain_cell_m": 1, "code": old_code})
            (folder / "fine.kn5").write_bytes(b"x")
            self.assertEqual(trackcode.decode(mytracks.listing(ac)[0]["code"])["terrain_cell_m"], 1)

    def test_a_different_grid_is_not_a_current_copy_of_an_old_track(self):
        two = {"points": [[46, 14], [47, 15]], "width": 100}
        one = {**two, "terrain_cell_m": 1}
        for extra in ({}, {"area": [46, 14, 47, 15]}):
            with self.subTest(extra=extra):
                self.assertNotEqual(mytracks._same({**two, **extra}), mytracks._same({**one, **extra}))


if __name__ == "__main__":
    unittest.main()
