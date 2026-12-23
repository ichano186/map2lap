"""Mixed pin routes use the mapped junctions and build only their pedestrian sections."""
from contextlib import closing
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
import generator
import mapcells
import mapdata
import mapgeom as mg
import overturebuild
import revisit
import roads
from app import circuitlap, trackcode


A, B, C, D, E, F = [(43.829, -88.018 + i * .001) for i in range(6)]
P = (43.829, -88.0155)
N = (43.831, -88.015)


def network(*rows):
    """Roads from (class, lat/lon points, optional tags) with a connector at each named junction. Pure."""
    ids = mg.text_column([f"id-{i}" for i in range(len(rows))])
    f = mg.build("roads", ids, [(mg.LINE, [[np.array(line)[:, ::-1]]]) for _, line, *_ in rows])
    tags = [rest[0] if rest else {} for _, _, *rest in rows]
    f.attrs = {"class": mg.text_column([row[0] for row in rows]), "subtype": mg.text_column(["road"] * len(rows))}
    for key in ("subclass", "osm_oneway", "name"):
        f.attrs[key] = mg.text_column([t.get(key, "") for t in tags])
    for key in ("width", "oneway", "flags", "level", "surface"):
        f.rules[key] = mg.rule_table([(i, t[key], None) for i, t in enumerate(tags) if key in t],
                                     "text" if key in ("flags", "surface") else "float")
    connectors = []
    for i, (kind, points, *_) in enumerate(rows):
        if kind == "raceway":
            continue
        nodes = tags[i].get("nodes", list(map(str, points)))
        for j, node in enumerate(nodes):
            if node is not None:
                connectors.append((i, node, [j / (len(points) - 1)] * 2))
    f.rules["connectors"] = mg.rule_table(connectors)
    return f


def south_lake():
    """The pedestrian street ends short of the road. Only the near part of the crossing is needed. Pure."""
    far_side = (43.829, -88.0182)
    return network(("residential", [A, B]), ("footway", [far_side, B, C], {"subclass": "crosswalk"}),
                   ("pedestrian", [C, D], {"width": 6.5, "surface": "paving_stones", "name": "Lake"}),
                   ("unclassified", [D, E, F]), ("residential", [F, N, A]), ("pedestrian", [D, N]),
                   ("footway", [A, P]), ("path", [P, F]), ("steps", [P, N]))


class MixedRoutingTest(unittest.TestCase):
    def setUp(self):
        no_osrm = mock.patch.object(generator, "_osrm_route", side_effect=AssertionError("unexpected OSRM request"))
        no_osrm.start()
        self.addCleanup(no_osrm.stop)
        self.choose = self.enterContext(mock.patch.object(overturebuild, "choose", return_value=(overturebuild.RELEASE, "local")))

    def cells(self, features):
        """Stand in for the roads layer, including complete features repeated across map cells."""
        def read(key, layer, *args, **kwargs):
            self.assertEqual(layer, "roads")
            f = features(key) if callable(features) else features
            return f.to_arrays(""), True
        patch = mock.patch.object(mapdata.MapData, "layer_arrays", side_effect=read)
        self.addCleanup(patch.stop)
        return patch.start()

    def roads(self, *routes):
        """Serve the specified ordinary road runs with intermediate geometry only OSRM knows about."""
        answers = {}
        for pins, lines in routes:
            legs, coords = [], [pins[0]]
            for line in lines:
                coords.extend(line[1:])
                distances = [generator.geodesy.haversine_m(*a, *b) for a, b in zip(line, line[1:])]
                legs.append({"distance": sum(distances), "annotation": {"nodes": list(map(hash, line)), "distance": distances}})
            answers[tuple(pins)] = {"waypoints": [{"distance": 0, "location": pt[::-1]} for pt in pins],
                                    "routes": [{"distance": sum(l["distance"] for l in legs), "legs": legs,
                                                "geometry": {"coordinates": [pt[::-1] for pt in coords]}}]}
        generator._circuit_outward.cache_clear()
        self.addCleanup(generator._circuit_outward.cache_clear)
        generator._osrm_route.side_effect = lambda pins, *_: answers[tuple(pins)]
        return answers

    def test_both_legs_at_a_custom_pin_use_the_map_and_ordinary_legs_keep_their_car_route(self):
        self.cells(south_lake())
        bend = (43.8291, -88.0175)
        after = (43.8303, -88.0135)
        self.roads(([A, B], [[A, bend, B]]), ([F, N], [[F, after, N]]), ([N, A], [[N, A]]))
        pins = [A, B, P, F, N]
        before = generator.circuit_draft(pins[:2])
        draft = generator.circuit_draft(pins, custom_pins=[3])
        self.assertEqual(draft, generator.route(pins, custom_pins=[3]))
        self.assertEqual(draft[0], [*before[0], C, P, D, E, F, after, N])
        course, lap = generator._mixed_course(pins, True, {"custom_pins": [3]})
        self.assertEqual(lap.coords, [*draft[0], A])
        self.assertEqual(lap.twice, [])
        self.assertEqual(len(lap.pins_m), len(pins))
        self.assertAlmostEqual(lap.pins_m[1], before[1])
        self.assertAlmostEqual(lap.pins_m[-1], draft[1])
        self.assertEqual([s["coords"] for s in course.streets], [[B[::-1], C[::-1]], [C[::-1], D[::-1]]])

    def test_both_sides_of_a_custom_pin_can_follow_pedestrian_streets(self):
        self.cells(south_lake())
        for selected in ([2], [2, 3]):
            self.assertEqual(generator.route([A, P, N], custom_pins=selected)[0], [A, B, C, P, D, N])
            self.assertEqual(generator.route([N, P, A], custom_pins=selected)[0], [N, D, P, C, B, A])

    def test_the_next_pin_can_be_on_the_same_pedestrian_street_before_any_exit(self):
        self.cells(network(("primary", [A, B]), ("pedestrian", [B, C, D, E])))
        start, _ = generator.route([A, C], custom_pins=[2])
        course, path = generator._mixed_course([A, C, P], False, {"custom_pins": [2]})
        self.assertEqual(course.route(path)[0], [*start, P])
        self.assertEqual([s["coords"] for s in course.streets], [[B[::-1], C[::-1], D[::-1]]])

    def test_custom_pins_ignore_both_oneway_formats_on_both_sides(self):
        self.cells(network(("residential", [B, A], {"oneway": 1}),
                           ("raceway", [B, C, D], {"osm_oneway": "-1"}),
                           ("pedestrian", [E, D], {"osm_oneway": "yes"}),
                           ("service", [E, F], {"oneway": -1})))
        for selected in ([2], [2, 3]):
            self.assertEqual(generator.route([A, C, F], custom_pins=selected)[0], [A, B, C, D, E, F])
        with self.assertRaises(circuitlap.NoLap):
            generator.route([A, C, F], pedestrian_roads=True, connect_raceways=True)

    def test_a_custom_pin_cannot_double_back_on_the_edge_it_arrived_on(self):
        self.cells(network(("raceway", [A, B, C, D], {"osm_oneway": "yes"})))
        for pins in ([A, C, B], [D, C, D]):
            with self.assertRaises(circuitlap.NoLap):
                generator.route(pins, custom_pins=[2])

    def test_two_normal_raceway_pins_resume_oneway_rules_without_reversing_the_custom_approach(self):
        self.cells(network(("raceway", [D, C, B, A], {"osm_oneway": "yes"})))
        self.assertEqual(generator.route([A, B, C], custom_pins=[2])[0], [A, B, C])
        for target in (B, D):
            with self.subTest(target=target), self.assertRaises(circuitlap.NoLap):
                generator.route([A, B, C, target], custom_pins=[2])

    def test_two_normal_pins_cannot_continue_against_a_oneway_pedestrian_street(self):
        self.cells(network(("pedestrian", [A, B, C, D], {"oneway": -1}), ("service", [D, E, F])))
        self.assertEqual(generator.route([A, B, C], custom_pins=[2])[0], [A, B, C])
        with self.assertRaises(circuitlap.NoLap):
            generator.route([A, B, C, F], custom_pins=[2])

    def test_both_neighbors_of_a_custom_pin_can_connect_to_a_raceway(self):
        self.cells(network(("service", [A, B]), ("raceway", [B, C, D], {"osm_oneway": "yes"}),
                           ("service", [D, E, F])))
        self.assertEqual(generator.route([A, C, F], custom_pins=[2])[0], [A, B, C, D, E, F])
        self.assertEqual(generator.route([F, C, A], custom_pins=[2])[0], [F, E, D, C, B, A])

    def test_normal_pins_between_separate_custom_sections_keep_the_ordinary_road_route(self):
        bend = (43.8291, -88.0155)
        self.cells(network(("residential", [A, B]), ("pedestrian", [B, C]), ("service", [C, D]),
                           ("raceway", [D, E]), ("primary", [E, F])))
        self.roads(([C, D], [[C, bend, D]]))
        self.assertEqual(generator.route([A, B, C, D, E, F], custom_pins=[2, 5])[0], [A, B, C, bend, D, E, F])
        self.assertEqual(generator.route([A, C, D, F], custom_pins=[2, 4])[0], [A, B, C, D, E, F])

    def test_a_disconnected_target_after_a_custom_pin_reports_its_pin(self):
        self.cells(network(("residential", [A, B]), ("pedestrian", [B, C, D]),
                           ("residential", [E, F])))
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 3"):
            generator.route([A, C, F], custom_pins=[2])

    def test_leaving_a_custom_pin_can_follow_a_shorter_pedestrian_branch(self):
        self.cells(network(("primary", [A, B]), ("pedestrian", [B, C, D, E], {"name": "Lake Street"}),
                           ("pedestrian", [D, N], {"name": "Market Square"}), ("service", [E, F, N])))
        course, path = generator._mixed_course([A, C, N], False, {"custom_pins": [2]})
        self.assertEqual(course.route(path)[0], [A, B, C, D, N])
        self.assertEqual([s["name"] for s in course.streets], ["Lake Street", "Market Square"])

    def test_exit_itself_can_be_a_normal_pin_without_asking_for_an_empty_car_leg(self):
        self.cells(south_lake())
        self.assertEqual(generator.route([A, P, D], custom_pins=[2])[0], [A, B, C, P, D])
        self.roads(([D, F], [[D, E, F]]), ([F, A], [[F, N, A]]))
        lap = generator.circuit_route([A, P, D, F], custom_pins=[2])
        self.assertEqual(lap.coords, [A, B, C, P, D, E, F, N, A])
        self.assertEqual(len(lap.pins_m), 4)

    def test_arrival_heading_prevents_a_return_along_the_same_road_after_a_custom_pin(self):
        self.cells(network(("service", [A, B, C, D]), ("primary", [B, N, D])))
        answers = self.roads(([C, N], [[C, B, N]]), ([C, D, N], [[C, D, N]]))
        def route(pins, query=""):
            self.assertEqual(tuple(pins), (C, N))
            return answers[C, D, N] if "&bearings=90,90;" in query else answers[C, N]
        generator._osrm_route.side_effect = route
        self.assertEqual(generator.route([A, B, C, N], custom_pins=[2])[0], [A, B, C, D, N])

    def test_an_ordinary_raceway_run_after_a_custom_pin_can_stay_on_an_isolated_course(self):
        self.cells(network(("raceway", [A, B, C, D, N, A], {"osm_oneway": "yes"})))
        self.assertEqual(generator.route([A, B, D], custom_pins=[2])[0], [A, B, C, D])
        lap = generator.circuit_route([A, B, D], custom_pins=[2])
        self.assertEqual(lap.coords, [A, B, C, D, N, A])
        self.assertEqual(len(lap.pins_m), 3)

    def test_normal_pins_still_follow_a_racing_line_with_a_service_exit_after_the_custom_pin(self):
        self.cells(network(("raceway", [A, B, C, D, N, A], {"osm_oneway": "yes"}), ("service", [C, F, N])))
        self.assertEqual(generator.route([A, B, D], custom_pins=[2])[0], [A, B, C, D])

    def test_normal_pin_just_round_the_bend_precedes_the_next_exit_even_with_a_later_road_pin(self):
        # Like T13 at the Nürburgring, the next exit can be almost a full lap away.
        self.cells(network(("service", [A, B]), ("raceway", [B, C, D, N, E, B], {"osm_oneway": "yes"}),
                           ("service", [E, F])))
        self.roads(([E, F], [[E, F]]))
        pins = [A, C, D, F]
        start, _ = generator.route(pins[:2], custom_pins=[2])
        bend, _ = generator.route(pins[:3], custom_pins=[2])
        self.assertEqual(bend, [*start, D])
        self.assertEqual(generator.route(pins, custom_pins=[2])[0], [*bend, N, E, F])
        self.assertEqual([call.args[0] for call in generator._osrm_route.call_args_list], [(E, F)])

    def test_a_pin_near_a_known_raceway_can_continue_from_a_shared_entrance_without_a_car_snap(self):
        self.cells(network(("service", [A, B]), ("raceway", [B, C, D, N, B], {"osm_oneway": "yes"})))
        near = (43.82907, P[1])
        line, _ = generator.route([A, B, near], custom_pins=[2])
        self.assertEqual(line, [A, B, C, P])

    def test_taking_the_road_after_a_raceway_does_not_skip_the_nearer_service_road(self):
        near = (43.82904, P[1])
        self.cells(network(("service", [A, B]), ("raceway", [B, C, D, N, B], {"osm_oneway": "yes"}),
                           ("service", [D, near])))
        self.roads(([D, near], [[D, near]]))
        self.assertEqual(generator.route([A, C, near], custom_pins=[2])[0], [A, B, C, D, near])

    def test_custom_pin_at_the_end_uses_the_same_two_way_search_back_to_the_start(self):
        self.cells(network(("primary", [A, B]), ("pedestrian", [B, C, D]),
                           ("raceway", [A, N, D], {"osm_oneway": "yes"})))
        self.roads(([A, B], [[A, B]]))
        draft, _ = generator.circuit_draft([A, B, P], custom_pins=[3])
        lap = generator.circuit_route([A, B, P], custom_pins=[3])
        self.assertEqual(lap.coords, [*draft, D, N, A])
        self.assertEqual(len(lap.pins_m), 3)
        self.assertEqual(lap.twice, [])

    def test_allowing_reverse_travel_does_not_allow_a_u_turn_at_the_circuit_seam(self):
        self.cells(network(("raceway", [A, B, C, D, N, B], {"osm_oneway": "yes"})))
        with self.assertRaises(circuitlap.NoLap):
            generator.circuit_route([A, C, D], custom_pins=[2, 3])

    def test_closing_preserves_exact_map_start_even_if_the_return_rounds_its_coordinates(self):
        precise = (A[0] + .0000002, A[1])
        self.cells(network(("primary", [precise, B]), ("pedestrian", [B, C, D]), ("service", [D, N, precise])))
        self.roads(([N, precise], [[N, A]]), ([N, A], [[N, A]]))
        for pins in ([A, C, N], [A, C, N, A]):
            draft, _ = generator.circuit_draft(pins, custom_pins=[2])
            lap = generator.circuit_route(pins, custom_pins=[2])
            self.assertEqual(lap.coords[:len(draft)], draft)
            self.assertEqual(lap.coords[0], precise)
            self.assertEqual(lap.coords[-1], precise)

    def test_normal_road_snap_sets_the_custom_start_and_cannot_bridge_two_separated_roads(self):
        self.cells(south_lake())
        near = (43.829010, B[1])
        answers = self.roads(([A, B], [[A, B]]))
        generator._osrm_route.side_effect = lambda *_: answers[A, B]
        self.assertEqual(generator.route([A, near, P], custom_pins=[3])[0], [A, B, C, P])
        far = (43.829200, B[1])
        self.roads(([A, far], [[A, far]]))
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
            generator.route([A, far, P], custom_pins=[3])

    def test_pedestrian_pin_connects_to_both_roads_and_closes_the_same_lap(self):
        self.cells(south_lake())
        pins = [A, P, F, N]
        line, length = generator.route(pins, pedestrian_roads=True)
        self.assertEqual(line, [A, B, C, P, D, E, F, N])
        self.assertEqual(generator.circuit_draft(pins, pedestrian_roads=True), (line, length))
        lap = generator.circuit_route(pins, pedestrian_roads=True)
        self.assertEqual(lap.coords, [*line, A])
        self.assertEqual(lap.twice, [])
        self.assertAlmostEqual(lap.pins_m[-1], length)

    def test_preview_selects_the_latest_map_once_and_the_build_uses_its_own_pinned_release(self):
        releases = []
        def read(md, key, layer):
            releases.append(md.release)
            return south_lake().to_arrays(""), True

        self.choose.return_value = ("2027-01-15.0", "online")
        with (tempfile.TemporaryDirectory() as root, mock.patch.object(generator, "ROOT", root),
              mock.patch.object(mapdata.MapData, "layer_arrays", read)):
            generator.route([A, F], pedestrian_roads=True)
            generator.circuit_draft([A, F], pedestrian_roads=True)
            with overturebuild.using("2026-10-12.0"):
                generator.route([A, F], pedestrian_roads=True)
        self.assertEqual(releases, ["2027-01-15.0", "2027-01-15.0", "2026-10-12.0"])
        self.choose.assert_called_once()

    def test_only_the_travelled_street_and_the_near_half_of_its_crossing_are_built(self):
        f = south_lake()
        self.cells(f)
        course, path = generator._mixed_course([A, P, F], False, {"pedestrian_roads": True})
        streets = course.streets
        self.assertEqual(len(streets), 2)
        self.assertEqual([street["coords"] for street in streets], [[B[::-1], C[::-1]], [C[::-1], D[::-1]]])
        self.assertEqual(generator._mixed_course([F, P, A], False, {"pedestrian_roads": True})[0].streets, streets)
        key = mapcells.cell_of(*P)
        built = generator.routedstreets.apply(f, key, streets)
        specs = roads.road_specs(built)
        self.assertIsNone(specs[5], "pedestrian side street")
        self.assertIsNone(specs[6], "sidewalk")
        self.assertEqual((specs[-1].kind, specs[-1].width), ("cobble", 6.5))
        self.assertEqual(specs[-2].width, 6.5, "continuous width to the road centre")
        self.assertIsNone(roads.road_specs(f)[2], "the original cell stays unchanged")
        self.assertIs(generator.routedstreets.apply(f, mapcells.cell_of(0, 0), streets), f)

    def test_build_cache_identity_includes_the_streets_and_the_next_build_is_clean(self):
        self.cells(south_lake())
        streets = generator._mixed_course([A, P, F], False, {"pedestrian_roads": True})[0].streets
        before = revisit.code_key()
        with tempfile.TemporaryDirectory() as work:
            with generator.routedstreets.using(work, streets):
                selected = revisit.code_key()
                self.assertNotEqual(selected, before)
                self.assertEqual(generator.routedstreets.read(), json.loads(json.dumps(streets)))
            with generator.routedstreets.using(work, streets[1:]):
                self.assertNotIn(revisit.code_key(), [before, selected])
            self.assertEqual(generator.routedstreets.read(), [])
            self.assertEqual(revisit.code_key(), before)

    def test_selecting_a_street_does_not_change_raw_or_mirrored_map_cells(self):
        f = south_lake()
        self.cells(f)
        streets = generator._mixed_course([A, P, F], False, {"pedestrian_roads": True})[0].streets
        key = mapcells.cell_of(*P)
        raw = f.to_arrays("")
        raw.update({"provenance": np.array("null"), "en.local": np.zeros_like(f.lonlat)})
        with tempfile.TemporaryDirectory() as work, mock.patch.object(mapdata.MapData, "layer_arrays",
                                                                       return_value=(raw, True)):
            for selected in (streets, []):
                with generator.routedstreets.using(work, selected), closing(mapdata.MapData(work)) as md:
                    layer = md.cell(key, ["roads"]).layers["roads"]
                    self.assertEqual(len(layer), len(f) + len(selected))
                    self.assertEqual(len(layer.en), len(layer.lonlat))
                    self.assertIs(md.cell(key, ["roads"]).layers["roads"], layer)
                    self.assertIsNone(roads.road_specs(layer)[2])
                    if selected:
                        self.assertEqual(roads.road_specs(layer)[-1].width, 6.5)
        self.assertEqual(len(raw["ids"]), len(f))
        self.assertFalse(raw["en.local"].any())

    def test_pins_may_reach_a_raceway_and_leave_it_in_either_order(self):
        self.cells(network(("residential", [A, B]), ("raceway", [B, C], {"osm_oneway": "yes"}),
                           ("service", [C, D]), ("raceway", [D, E]), ("primary", [E, F])))
        self.assertEqual(generator.route([A, P, F], connect_raceways=True)[0], [A, B, C, P, D, E, F])
        self.assertEqual(generator.route([B, P, E], connect_raceways=True)[0], [B, C, P, D, E])
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
            generator.route([F, A], connect_raceways=True)

    def test_raceway_pins_stay_on_the_course_until_a_road_is_requested(self):
        # A service road cuts off the last corner at Road America. Its shared endpoints are also raceway pins.
        south = (43.827, -88.016)
        self.cells(network(("service", [B, C, D]), ("raceway", [A, B, N, D, E, south, A], {"osm_oneway": "yes"})))
        for pins in ([A, E], [A, B, D, E]):
            with self.subTest(pins=pins):
                draft, _ = generator.circuit_draft(pins, connect_raceways=True)
                self.assertEqual(draft, [A, B, N, D, E])
                self.assertEqual(generator.circuit_route(pins, connect_raceways=True).coords, [*draft, south, A])
        self.assertEqual(generator.route([A, C, E], connect_raceways=True)[0], [A, B, C, D, E])

    def test_raceway_pins_on_separate_courses_can_use_the_only_road_between_them(self):
        self.cells(network(("raceway", [A, B]), ("residential", [B, C, D]), ("raceway", [D, E])))
        self.assertEqual(generator.route([A, E], connect_raceways=True)[0], [A, B, C, D, E])

    def test_both_options_are_independent_and_a_disconnected_pin_is_reported(self):
        self.cells(network(("residential", [A, B]), ("raceway", [B, C]),
                           ("pedestrian", [C, D]), ("primary", [D, E])))
        for options in ({"pedestrian_roads": True}, {"connect_raceways": True}):
            with self.subTest(options=options), self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
                generator.route([A, E], **options)
        self.assertEqual(generator.route([A, E], connect_raceways=True, pedestrian_roads=True)[0], [A, B, C, D, E])

    def test_crossings_without_a_pedestrian_street_and_other_paths_never_link_roads(self):
        for kind, tags in [("footway", {"subclass": "crosswalk"}), ("footway", {"subclass": "sidewalk"}),
                           ("footway", {}), ("cycleway", {}), ("steps", {}), ("path", {}),
                           ("pedestrian", {"flags": "is_under_construction"})]:
            with self.subTest(kind=kind, tags=tags):
                self.cells(network(("primary", [A, B]), (kind, [B, C], tags), ("tertiary", [C, D])))
                with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
                    generator.route([A, D], pedestrian_roads=True)

    def test_crossings_at_different_levels_are_not_junctions(self):
        for kind in ("raceway", "pedestrian"):
            self.cells(network(("primary", [A, B, C]), (kind, [N, B, F],
                               {"flags": "is_bridge", "level": 1, "nodes": ["n", "deck", "f"]})))
            with self.subTest(kind=kind), self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
                generator.route([A, N], pedestrian_roads=True, connect_raceways=True)

    def test_an_interior_road_connector_and_a_reverse_oneway(self):
        self.cells(network(("residential", [A, B, C]), ("pedestrian", [N, B], {"oneway": -1})))
        self.assertEqual(generator.route([A, N], pedestrian_roads=True)[0], [A, B, N])
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
            generator.route([N, A], pedestrian_roads=True)

    def test_an_isolated_destination_does_not_search_across_the_connected_road_network(self):
        outside = (43.829, -88.063)
        read = self.cells(network(("primary", [A, outside]), ("pedestrian", [N, F])))
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
            generator.route([A, F], pedestrian_roads=True)
        self.assertEqual(read.call_count, 1)

    def test_repeated_shape_points_do_not_disconnect_a_way(self):
        self.cells(network(("residential", [A, B]), ("pedestrian", [B, C, C, D], {"nodes": [str(B), None, None, str(D)]})))
        self.assertEqual(generator.route([A, D], pedestrian_roads=True)[0], [A, B, C, D])

    def test_connector_fractions_follow_the_wgs84_length_on_a_bending_road(self):
        # A long northbound road turns east at the second of two points 44 cm apart.
        # Spherical distances would join the side street to the first point instead.
        a, b, c, d, side = (0., 0.), (.01, 0.), (.010004, 0.), (.010004, .01), (.011, 0.)
        f = network(("residential", [a, b, c, d]), ("pedestrian", [c, side]))
        f.rules["connectors"] = mg.rule_table([(0, "a", (0., 0.)), (0, "junction", (.49842, .49842)),
                                                (0, "d", (1., 1.)), (1, "junction", (0., 0.)), (1, "side", (1., 1.))])
        self.cells(f)
        self.assertEqual(generator.route([a, side], pedestrian_roads=True)[0], [a, b, c, side])

    def test_extensions_stay_on_built_roads_in_both_directions(self):
        self.cells(network(("pedestrian", [A, B]), ("residential", [B, C]),
                           ("pedestrian", [C, D, E, F])))
        course, path = generator._mixed_course([B, C], False, {"pedestrian_roads": True})
        self.assertEqual(course.extend(path, 150), [])
        self.assertEqual(course.approach(path, 40, 100), ([], []))
        self.assertEqual(course.streets, [])
        for pins, incoming in (([B, P], False), ([P, B], True)):
            course, path = generator._mixed_course(pins, False, {"pedestrian_roads": True})
            self.assertEqual(course.extend(path, 100, incoming=incoming)[0], D)
            self.assertEqual(course.streets[0]["coords"], [C[::-1], D[::-1], E[::-1]])

    def test_crosswalk_links_streets_on_opposite_sides_of_a_cell_boundary(self):
        seam = mapcells.cell_of(*P).bounds()[2]
        a, b, c, d = [(P[0], seam + delta) for delta in (-.002, -.00005, .00005, .002)]
        crossing = ("footway", [b, c], {"subclass": "crosswalk"})
        west = network(("residential", [a, b]), crossing)
        east = network(crossing, ("pedestrian", [c, d], {"width": 4.5}))
        east.ids = mg.text_column(["id-1", "id-2"])
        self.cells(lambda key: west if key == mapcells.cell_of(*a) else east)
        for pins in ([a, d], [d, a]):
            course, path = generator._mixed_course(pins, False, {"pedestrian_roads": True})
            self.assertEqual(len(path), 4)
            self.assertEqual([s["width"] for s in course.streets], [4.5, 4.5])

    def test_crossing_between_two_pedestrian_streets_continues_each_width_to_the_centre(self):
        self.cells(network(("pedestrian", [A, B], {"width": 4}), ("residential", [C, N]),
                           ("footway", [B, C, D], {"subclass": "crosswalk"}), ("pedestrian", [D, E], {"width": 7})))
        course, path = generator._mixed_course([A, E], False, {"pedestrian_roads": True})
        self.assertEqual(course.route(path)[0], [A, B, C, D, E])
        self.assertEqual([s["width"] for s in course.streets], [4, 4, 7, 7])

    def test_a_raceway_bridge_joins_only_at_its_ends(self):
        self.cells(network(("service", [A, B]), ("raceway", [B, C, D], {"level": 1, "flags": "is_bridge"}),
                           ("raceway", [D, E]), ("primary", [C, N])))
        self.assertEqual(generator.route([A, E], connect_raceways=True)[0], [A, B, C, D, E])
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
            generator.route([A, N], connect_raceways=True)

    def test_distinct_road_connectors_are_not_joined_at_a_shape_vertex(self):
        self.cells(network(("residential", [A, B, C]), ("pedestrian", [N, B, F],
                           {"nodes": ["n", "isolated", "f"]})))
        with self.assertRaisesRegex(circuitlap.NoLap, "pin 2"):
            generator.route([A, N], pedestrian_roads=True, connect_raceways=True)

    def test_pins_on_another_world_copy_and_dateline_are_near_their_mapped_roads(self):
        a, b, c = [(0., lon) for lon in (179.998, 179.999, -179.999)]
        self.cells(network(("primary", [a, b]), ("pedestrian", [b, c])))
        line, length = generator.route([a, (0., 180.001)], pedestrian_roads=True)
        self.assertAlmostEqual(length, 334, delta=1)
        self.assertAlmostEqual(line[-1][1], c[1])
        self.assertEqual(line[0:2], [a, b])
        streets = generator._mixed_course([a, c], False, {"pedestrian_roads": True})[0].streets
        empty = mg.empty("roads")
        for key in [mapcells.cell_of(*b), mapcells.cell_of(*c)]:
            cell = generator.routedstreets.apply(empty, key, streets)
            self.assertEqual(len(cell), 1)
            self.assertAlmostEqual(abs(cell.attrs["cx"][0]), 180.)
        self.assertIs(generator.routedstreets.apply(empty, mapcells.cell_of(0, 0), streets), empty)

    def test_rounding_a_shared_pin_never_forces_a_turn_down_the_wrong_branch(self):
        junction = (43.8290004, -88.015)
        south = (43.827, -88.015)
        self.cells(network(("primary", [N, junction, south]), ("pedestrian", [junction, E]),
                           ("service", [E, N])))
        points = [N, junction, E]
        lap = generator.circuit_route(points, pedestrian_roads=True)
        code = trackcode.encode({"points": points, "kind": "circuit", "pedestrian_roads": True})
        shared = trackcode.decode(code)["points"]
        self.assertNotEqual(shared[1][0], junction[0])
        self.assertEqual(generator.circuit_route(shared, pedestrian_roads=True), lap)

    def test_an_intermediate_cell_with_no_pin_can_supply_the_missing_link(self):
        x, y, z, w = [(43.829, -88.018 + .022 * i) for i in range(4)]
        road = network(("residential", [x, y]), ("pedestrian", [y, z]), ("tertiary", [z, w]))
        west = network(("residential", [x, y]))
        east = network(("tertiary", [z, w]))
        east.ids = mg.text_column(["id-2"])
        ends = {mapcells.cell_of(*x): west, mapcells.cell_of(*w): east}
        read = self.cells(lambda key: ends.get(key, road))
        self.assertEqual(generator.route([x, w], pedestrian_roads=True)[0], [x, y, z, w])
        self.assertGreaterEqual(read.call_count, 3)

    def test_default_routing_still_uses_osrm_without_reading_the_mixed_graph(self):
        cells = self.cells(south_lake())
        answer = {"routes": [{"distance": 900, "geometry": {"coordinates": [A[::-1], N[::-1], F[::-1]]}}],
                  "waypoints": [{"distance": 0}, {"distance": 30}, {"distance": 0}]}
        with mock.patch.object(generator, "_osrm_route", return_value=answer):
            self.assertEqual(generator.route([A, P, F]), ([A, N, F], 900))
            self.assertEqual(generator.route([A, P, F], pedestrian_roads=False, connect_raceways=False),
                             ([A, N, F], 900))
        cells.assert_not_called()
