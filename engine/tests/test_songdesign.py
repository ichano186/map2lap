"""The shipped design catalogue controls both song generation and the offline Studio kit."""
import copy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine"), str(ROOT / "tools")]
from app import songobjects, studiodesign
from track import songbarriers, songcliffs, songdesign, songground, songmars, songrunoff, songscenery, songtrack


class SongDesign(unittest.TestCase):
    def test_fresh_clone_fetches_all_daylight_ground_scans_with_normals(self):
        import get_textures
        for world in songdesign.DAYLIGHT:
            for scan, *_ in songdesign.WORLDS[world]["terrain"]["layers"].values():
                with self.subTest(world=world, scan=scan):
                    self.assertTrue(scan in get_textures.SCANS or scan in get_textures.ALPINE, scan)

    def test_selectable_worlds_and_auto_order(self):
        self.assertEqual(set(songdesign.WORLDS), set(studiodesign.SCRIPTS))
        self.assertEqual(set(songdesign.WORLDS), {"space", "city", *songmars.LANDSCAPES})
        for key in songdesign.WORLDS:
            for layout in ("route", "circuit"):
                self.assertEqual(songtrack.resolve_design(layout, "song", key), key)
        # Auto is indexed by the song hash. Alphabetizing the chooser must not move existing songs.
        self.assertEqual(songmars.PLANETS, ("lava", "alien", "desert", "jungle", "ocean", "ice"))
        self.assertEqual(tuple(songmars.LANDSCAPES)[:len(songmars.PLANETS)], songmars.PLANETS)
        self.assertEqual(songtrack.resolve_design("route", "song", "auto"), "space")
        self.assertEqual(set(songscenery.DAYLIGHT), {"alpine", "amalfi", "favelas", "grandprix", "halong", "morocco", "norway", "redwood", "touge"})
        for value in (None, {}, "__proto__", "../outside", "constructor"):
            with self.assertRaises(ValueError):
                songtrack.resolve_design("circuit", "song", value)

    def test_grassy_verges_share_the_ground_material_and_keep_the_wall_slot(self):
        from types import SimpleNamespace
        pit = SimpleNamespace(circuit=False, deck=None)
        grid = ([0., 1.], [0., 1.], None, None)
        for world in ("alpine", "halong", "amalfi", "norway", "redwood"):
            # Isolate the material table from the expensive scans and the landscape bake.
            with (self.subTest(world=world), patch.object(songmars, "terrain", return_value=grid),
                  patch.dict(songmars.LANDSCAPES, {world: lambda *a, **k: (["base"], [], [])}),
                  patch.object(songmars.MOUNTAINS[world], "finish", return_value=("grass", [])),
                  patch.object(songmars.songmasonry, "finish", return_value=("wall", [])),
                  patch.object(songmars, "_runoff", return_value=[]) as verge):
                plan = {}
                paints, _, _ = songmars.scenery(pit, None, None, 4, "verge", world, plan=plan)
                self.assertEqual(paints, ["grass", "wall"])
                self.assertEqual(plan["masonry"], 5)
                self.assertTrue(verge.call_args.kwargs["meadow"])

    def test_terrain_and_effects_are_selected_by_the_recipe(self):
        for key, world in songdesign.WORLDS.items():
            ground = world["terrain"]
            self.assertEqual(key in songground.BEDS, "bed" in ground)
            self.assertEqual(key in songcliffs.STYLES, "cliff" in ground)
            self.assertEqual(key in songmars.CLIFF_WORLDS, "cliff" in ground or "layers" in ground)
            self.assertEqual(key in songbarriers.KINDS, "barriers" in world)
            self.assertEqual(key in songscenery.VAULT_LIGHTS, bool(world["structures"].get("light")))
            self.assertEqual(studiodesign.SCRIPTS[key], tuple(world["effects"]["studio"]))
            self.assertEqual(studiodesign.SOURCES.get(key), world["effects"].get("source"))
            self.assertEqual(key, world["name"].lower().replace(" ", ""))
            for asset in world.get("library", []):
                self.assertEqual(songobjects.WORLDS[asset], world["name"])
        self.assertEqual(songbarriers.KINDS["alien"], ("growth", "crystals"))
        self.assertEqual(songground.BEDS["lava"], ("Gravel043", (67, 55, 59), (179, 46, 5)))
        self.assertEqual(songcliffs.STYLES["desert"], ("marble_cliff_04", 58., (171, 87, 52)))

    def test_all_runoff_variants_are_shared_with_the_original_kit(self):
        from track import songstructures
        names = {m["name"].removesuffix("_glow") for m in songstructures._model("runoff").materials}
        expected = set()
        for key in songground.BEDS:
            models = songdesign.runoff(key)
            self.assertEqual(sorted(models), [model for model, _ in songrunoff._props(key)])
            expected.update(models)
        self.assertIn("desert_cactus_4", expected)
        self.assertEqual(expected, names)

    def test_song_selection_and_surface_follow_the_definition(self):
        # Exercise the lookup independently of the built-in names.
        alternate = copy.deepcopy(songdesign.WORLDS["morocco"])
        alternate["name"] = "Dunes"
        with patch.dict(songdesign.WORLDS, dunes=alternate):
            self.assertEqual(songtrack.resolve_design("route", "demo", "dunes"), "dunes")
            self.assertEqual(songtrack.surfaces("dunes"), songtrack.surfaces("morocco"))
            alternate["road"]["gravel"] = "silent"
            self.assertEqual(songtrack.surfaces("dunes"), songtrack.surfaces("city"))

    def test_barrier_variants_have_no_missing_end_caps(self):
        from track import songstructures
        names = {m["name"].removesuffix("_glow") for m in songstructures._model("barriers").materials}
        expected = {f"{k}_{style}_{n}" for k, styles in songbarriers.KINDS.items()
                    for style in styles for n in (1, 2, 3, "cap")}
        self.assertEqual(expected, names)

    def test_mount_dimensions_and_tunnel_clearances_use_the_catalogue(self):
        import numpy as np
        from track import songalpinepit, songpit, songstructures
        course = songdesign.CATALOG["course"]
        self.assertEqual(songpit.BAY, course["garageBay"])
        self.assertAlmostEqual(songpit.ACCESS_END-songpit.GARAGE_END, course["pitTaper"])
        self.assertEqual(songalpinepit.START_AHEAD, course["gateLead"])
        # Changing the design clearance must affect the actual search for tunnel sites.
        stations = np.arange(0., 1801., 18.)
        side = np.broadcast_to([1., 0., 0.], (len(stations), 3))
        with patch.dict(course["tunnel"], approach=360, maxBays=8):
            start, end = songstructures.tunnel_spans(stations, side, 1800.)[0]
            self.assertEqual(stations[start], 360.)
            self.assertEqual(end-start, 8)

    def test_song_kits_pick_the_models_from_the_shared_layers(self):
        from track import songbairros, songdesert, songfrontages, songspace
        self.assertEqual(songbairros.STORES, tuple(f"loja{i}" for i in range(8)))
        self.assertEqual(songfrontages.LIBRARIES, ("shophouses", "tenements", "towers", "overhead"))
        self.assertEqual(songdesert.CROWNS, ("header", "crane", "vents"))
        self.assertEqual(songdesert.ROOFS, ("truss", "pipes", "shade"))
        self.assertEqual(set(songspace.MODELS), set(songdesign.roles("space", "orbital")))
        self.assertEqual(set(songdesign.roles("favelas", "favelas")),
                         set(songbairros.STORES + songbairros.HOMES + songbairros.TALL + songbairros.DISTANT))

    def test_song_scripts_share_weather_and_keep_their_own_animated_models(self):
        for key, names in {
            "grandprix": ("grandprix",), "ice": ("frost", "flurry"), "lava": ("magma", "embers"), "jungle": ("fireflies",),
            "alpine": ("alpine", "alpineair", "alpinesky"), "halong": ("halong",), "amalfi": ("amalfi",), "space": ("forcefield",),
            "ocean": ("drips", "swim", "ocean", "flurry"), "city": ("neoncity",),
        }.items():
            self.assertEqual(songdesign.scripts(key), tuple(f"map2lap_{n}.lua" for n in names))
        for key in songdesign.WORLDS:
            for name in songdesign.scripts(key):
                self.assertTrue((ROOT / "src/track" / name).is_file(), name)

    def test_cached_texture_order_is_independent_of_menu_order(self):
        # The hash of the entire offline texture pack depends on the order of its sheets.
        expected = ["alpine", "morocco", "favelas", "ocean", "desert", "ice", "lava", "jungle", "alien", "city", "space"]
        self.assertEqual(list(songdesign.texture_order(reversed(songdesign.WORLDS)))[:len(expected)], expected)
        self.assertEqual(songdesign.SPANS, {"city", "refinery", "glacier", "lavatube", "shipyard"})
        self.assertEqual(songdesign.shells()[:3], ["glacier:bay", "glacier:portal", "glacier:sign"])

    def test_street_crossings_have_a_clear_opening_and_never_scatter(self):
        for key in ("medina:bab", "medina:pergola"):
            self.assertIn(key, songdesign.models("morocco"))
            self.assertFalse(any(key in layer.get("models", ()) for layer in songdesign.WORLDS["morocco"]["layers"]))

    def test_malformed_recipes_fail_before_export(self):
        for path, invalid in [
            (("effects", "studio"), ["../unexpected"]),
            (("effects", "song"), ["not_a_real_script"]),
            (("road", "wet"), "yes"),
            (("subjects",), {"rocks": ["wasteland:nonexistent"]}),
            (("layers", 0, "models"), ["../untrusted"]),
            (("terrain", "builder"), "bogus"),
            (("effects", "source"), "../../file.csv"),
            (("structures", "type"), "unregistered"),
            (("structures", "crossings"), [{"key": "wasteland:gate", "halfOpening": 0}]),
            (("structures", "crossings"), [{"key": "wasteland:gate", "halfOpening": 8,
                                            "repeat": {"from": 14, "every": 0, "leave": 12}}]),
            (("structures", "crossings"), [{"key": "wasteland:pump", "halfOpening": 8}]),
            (("layers", 0, "spacing"), 0),
            (("terrain", "bed", 0), "../gravel"),
        ]:
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "desert"):
                data = copy.deepcopy(songdesign.CATALOG)
                item = data["worlds"]["desert"]
                for key in path[:-1]:
                    item = item[key]
                item[path[-1]] = invalid
                songdesign.validate(data)


if __name__ == "__main__":
    unittest.main()
