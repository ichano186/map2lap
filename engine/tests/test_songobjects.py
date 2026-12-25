"""Song scenery is a reference in the Library and shared visuals in an editable track."""
import hashlib
from pathlib import Path
import sys
import unittest
from unittest import mock

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine")]
from test_trackcopy import Base
from app import builtinobjects, modeldata, objectlibrary, parkedmodels, songobjects, trackcopy, trackedits, trackmodels, trackview
from scenery import treefx
from track import kn5


class SongObjects(Base):
    def setUp(self):
        super().setUp()
        self.enterContext(mock.patch.object(objectlibrary, "ROOT", self.ac))
        Path(self.ac, "assets").mkdir()
        Path(self.ac, "assets/builtin-objects.json").write_text('{"version":1,"songs":true}')

    def test_browsing_a_cold_catalogue_never_assembles_song_models(self):
        songobjects._catalogue.cache_clear()
        with mock.patch.object(songobjects, "_render", side_effect=AssertionError("rendered a model while browsing")):
            result = objectlibrary.listing("Alpine fence")
        self.assertTrue(result["items"][0]["native_song"])

    def test_library_gate_ids_do_not_depend_on_the_local_font_renderer(self):
        songobjects._grandprix_sheet.cache_clear()
        for world in ("grandprix", "norway", "redwood"):
            kit = songobjects._gate_kit(world+"_gate")
            with mock.patch.object(kit, "_board", side_effect=AssertionError("Drew the sign again")):
                for role in ("start", "finish"):
                    item = next(a for a in songobjects.entries() if a["builtin"]["name"] == f"song_{world}_gate_{role}")
                    self.assertTrue(objectlibrary.original(item["id"]))

    def test_shipped_index_covers_the_current_kit_selectors(self):
        import json
        baked = json.loads(songobjects.INDEX.read_bytes())
        actual = [[asset, key, list(roles), *labels] for asset, key, roles, *labels in songobjects.selectors()]
        self.assertEqual([row[:6] for row in baked], actual, "Run tools/studio_scenery.py --catalogue")
        cards = songobjects.entries()
        self.assertEqual(len(cards), len({card["builtin"]["name"] for card in cards}))

    def test_world_search_keeps_source_kits_and_does_not_import_or_cache_glbs(self):
        for query in ("Alpine farmhouse", "Kirche", "Alpine cow", "Traktor", "Alpine fence",
                      "Favelas house", "Favelas balcony", "Favelas kiosk", "Morocco tower", "Morocco rugs",
                      "Space freighter", "Space asteroid", "Alien", "Ice", "Lava", "Jungle", "Ocean",
                      "Grandstand", "Pit lane", "Guardrail", "Lamp",
                      "Ha Long house", "Ha Long boat", "Ha Long bamboo", "Ha Long buffalo", "Ha Long lamp",
                      "Amalfi house", "Amalfi boat", "Amalfi tower", "Amalfi pine", "Amalfi lamp"):
            with self.subTest(query=query):
                hits = [a for a in objectlibrary.listing(query)["items"] if a.get("native_song")]
                self.assertTrue(hits)
                asset = hits[0]
                self.assertTrue((ROOT / asset["builtin"]["source"]).is_file())
                raw = objectlibrary.original(asset["id"])
                meta = objectlibrary.get(asset["id"])
                self.assertEqual(asset["id"], objectlibrary.identity(meta["model"]["sha256"], meta))
                model = modeldata.load(raw)
                self.assertGreater(len(model.instances), 0)
                self.assertEqual(sum(len(p.indices) for p in model.primitives), meta["geometry"]["triangles"])
                np.testing.assert_allclose(model.bounds, meta["geometry"]["bounds"], atol=1e-4)
        self.assertFalse(list(Path(self.ac, "cache").rglob("*.glb")))
        self.assertFalse(Path(self.ac, "library/objects").exists())
        self.assertTrue(objectlibrary.remove(asset["id"]))
        self.assertNotIn(asset["id"], [a["id"] for a in objectlibrary.listing(query)["items"]])
        self.assertEqual(raw, objectlibrary.original(asset["id"]))

    def test_search_world_and_german_names_with_category(self):
        for words, category in (("Alpine Traktoren", "vehicle"), ("Jungle Pflanzen", "plant"),
                                ("Space Asteroiden", "rock"), ("Morocco Marktstände", "prop"),
                                ("Favelas Häuser", "building"), ("Track tunnel fan", "structure")):
            with self.subTest(words=words):
                self.assertGreater(objectlibrary.listing(words, category)["total"], 0)

    def test_each_kind_of_object_has_its_own_category(self):
        for name, category in (("Alpine cow grazing", "animal"), ("Ocean whale", "animal"), ("Redwood elk standing", "animal"),
                               ("Amalfi vespa 1", "vehicle"), ("Ha Long boat junk 1", "vehicle"), ("Norway car A", "vehicle"),
                               ("Desert mesa", "rock"), ("Ice front", "rock"), ("Desert thorn", "plant"), ("Alien bell", "plant"),
                               ("Norway spruce", "tree"), ("Redwood giant tree A", "tree"), ("Jungle areca", "tree"),
                               ("Redwood stump A", "tree"), ("Amalfi broom", "bush"), ("Jungle grass", "grass"), ("Morocco flowers", "flower"),
                               ("Morocco adobe house 1", "building"), ("Ha Long shrine", "building"),
                               ("Grand Prix guardrail", "barrier"), ("Desert drums barrier 1", "barrier"), ("Alpine fence", "barrier"),
                               ("Grand Prix corner 1", "sign"), ("Touge left chevron", "sign"), ("Track lamp", "light"),
                               ("Alpine pit lane", "race"), ("Norway start gate", "race"), ("Track grandstand", "race"),
                               ("Track portal", "structure"), ("Redwood covered bridge", "structure"), ("Amalfi bench", "prop")):
            with self.subTest(name=name):
                self.assertEqual([a["category"] for a in objectlibrary.listing(name)["items"] if a["name"] == name], [category])

    def test_a_category_in_the_library_leaves_the_package_and_its_id_alone(self):
        """Earlier groups and layouts can hold the id, and the package's own category is part of it."""
        cow = objectlibrary.listing("Alpine cow grazing", "animal")["items"][0]
        self.assertEqual(objectlibrary.get(cow["id"])["category"], "prop")

    def test_category_table_names_only_objects_that_exist(self):
        from app import modelshelves
        assets = builtinobjects.catalogue(self.ac)
        used = {modelshelves.entry(a["builtin"]) for a in assets}
        self.assertEqual(set(modelshelves.SHELF)-used, set())
        self.assertLessEqual(set(modelshelves.SHELF.values()), set(objectlibrary.CATEGORIES))

    def test_library_has_every_model_that_the_designs_place(self):
        from track import songatlas, songdesign, songtijuca
        names = {a["builtin"]["name"] for a in builtinobjects.catalogue(self.ac)}
        keys = {key for world in songdesign.WORLDS.values() for layer in world["layers"] for key in layer.get("models", ())}
        keys |= {key for world in songdesign.WORLDS.values() for key in world["structures"].get("models", ()) if "#" in key}
        keys |= {"tree/"+role for role in songatlas.PALMS.values()}
        keys |= {"tree/"+role for role, *_ in songtijuca.CANOPY+songtijuca.UNDERSTORY}
        for key in sorted(keys):
            asset, _, role = key.replace("#", ":").partition(":")
            if "#" in key:
                model = songobjects._source(asset)[0]
                role = model.document["nodes"][model.instances[int(role)].node]["name"]
            kit = asset.removeprefix("tree/").replace("/", "_")
            choices = {f"song_{kit}"+("_"+role if role else "")}
            if asset.startswith("tree/"):
                choices |= {"song_alpine_"+kit.removeprefix("alpine_")} if "alpine_"+kit.removeprefix("alpine_") in treefx.ALPINE_TREES else {kit}
            with self.subTest(key=key):
                self.assertTrue(choices & names)

    def test_city_offers_whole_buildings_and_keeps_its_footbridges_over_the_road(self):
        for kit, house in (("shophouses", "noodles"), ("tenements", "flats08"), ("towers", "court")):
            self.check_kit(kit, "City", house)
        for name in ("song_overhead_market", "song_overhead_bundle"):
            item = next(a for a in songobjects.entries() if a["builtin"]["name"] == name)
            self.assertEqual(item["anchor"][1], 0.)
            self.assertGreater(item["geometry"]["bounds"][0][1], 5.)

    def test_alpine_trees_are_one_crown_each_and_credit_their_scan(self):
        for name in treefx.ALPINE_TREES:
            with self.subTest(name=name):
                item = next(a for a in songobjects.entries() if a["builtin"]["name"] == "song_"+name)
                self.assertEqual((item["creator"], item["license"]), ("Poly Haven", "CC0"))
                self.assertTrue(item["source_url"].startswith("https://polyhaven.com/a/"))
                self.assertTrue((ROOT / item["builtin"]["source"]).is_file())
                self.assertEqual(item["geometry"]["triangles"], len(treefx.base_model(name)[1][0].t))
        fir = next(a for a in songobjects.entries() if a["builtin"]["name"] == "song_alpine_fir")
        model = modeldata.load(objectlibrary.original(fir["id"]))
        self.assertEqual(model.materials[0]["alphaMode"], "MASK")

    def check_kit(self, name, world, house):
        """One card per full-detail assembly, with just that assembly's paint and triangles."""
        source, groups = songobjects._source(name)
        def part_name(instance):
            return source.document["nodes"][instance.node]["name"].rsplit(" ", 1)[0]
        roles = {part_name(i) for i in source.instances if not part_name(i).endswith(("lod", "far"))}
        prefix = "song_"+name+"_"
        cards = [a for a in songobjects.entries() if a["builtin"]["source"] == "assets/music/"+name+".glb"]
        self.assertEqual(len(cards), len(roles))
        self.assertEqual({a["builtin"]["name"] for a in cards}, {prefix+r for r in roles})
        item = next(a for a in cards if a["builtin"]["name"] == prefix+house)
        self.assertEqual(item["category"], "building")
        self.assertEqual(item["anchor"][1], 0.)
        self.assertIn(world, item["name"])
        expected = {key: sum(len(p.indices) for i, p in group if part_name(i) == house)
                    for key, group in groups.items()}
        placed = modeldata.load(objectlibrary.original(item["id"]))
        self.assertTrue(placed.images)
        self.assertEqual({placed.materials[p.material]["name"]: len(p.indices) for p in placed.primitives},
                         {k: v for k, v in expected.items() if v})

    def test_grand_prix_keeps_the_stands_boards_and_gantry_paints(self):
        from track import songgppit
        self.check_kit("grandprix", "Grand Prix", "grandstand")
        self.check_gates("grandprix", songgppit.NOMINAL)
        stand = next(a for a in songobjects.entries() if a["builtin"]["name"] == "song_grandprix_grandstand")
        model = modeldata.load(objectlibrary.original(stand["id"]))
        lamp = next(m for m in model.materials if m["name"] == "cold")
        self.assertLessEqual(max(lamp["emissiveFactor"]), 1.)
        self.assertIn("emissiveTexture", lamp)
        self.assertEqual(lamp["pbrMetallicRoughness"]["metallicFactor"], 0.)
        for query in ("Grand Prix braking board 150", "Grand Prix pit lane", "Grand Prix start gate"):
            self.assertGreater(objectlibrary.listing(query)["total"], 0, query)

    def test_each_design_offers_its_grandstand_as_one_building_in_its_own_paints(self):
        cards = {a["builtin"]["name"]: a for a in songobjects.entries()}
        for name, world in (("medina", "Morocco"), ("amalfi", "Amalfi"), ("halong", "Ha Long"), ("norway", "Norway"),
                            ("redwood", "Redwood"), ("touge", "Touge")):
            with self.subTest(name):
                card = cards[f"song_{name}_grandstand"]
                self.assertEqual((card["name"], card["category"]), (world+" grandstand", "building"))
                self.assertEqual(card["anchor"][1], 0.)
                model = modeldata.load(objectlibrary.original(card["id"]))
                self.assertTrue(model.images)
                paints = {m["name"]: m["pbrMetallicRoughness"] for m in model.materials}
                # The empty board has the colour of the design's gates, the lamps are of light glass.
                self.assertNotEqual(paints["banner"]["baseColorFactor"][:3], [1., 1., 1.])
                self.assertGreater(paints["lamp"]["baseColorFactor"][0], .8)

    def test_ha_long_keeps_paints_inside_their_own_buildings(self):
        self.check_kit("halong", "Ha Long", "tube1")
        self.assertGreater(objectlibrary.listing("Ha Long Häuser", "building")["total"], 0)
        bamboo = objectlibrary.listing("Ha Long bamboo", "plant")["items"]
        self.assertEqual(len(bamboo), 1)
        self.assertEqual(bamboo[0]["builtin"]["source"], "assets/music/halong_bamboo.bin")
        self.assertEqual(bamboo[0]["anchor"][1], 0.)
        leaf = modeldata.load(objectlibrary.original(bamboo[0]["id"]))
        self.assertEqual(leaf.materials[0]["alphaMode"], "MASK")

    def test_amalfi_has_whole_houses_and_one_card_for_each_plant(self):
        self.check_kit("amalfi", "Amalfi", "casa1")
        for role, category in (("pine", "tree"), ("cypress", "tree"), ("olive", "tree"), ("macchia", "bush"), ("broom", "bush"),
                               ("oleander", "bush"), ("pear", "plant"), ("agave", "plant")):
            self.assertEqual(objectlibrary.listing("Amalfi "+role, category)["total"], 1)

    def test_amalfi_reuses_the_same_boat_for_both_positions(self):
        self.check_instances("Amalfi boat")

    def test_norway_exposes_complete_houses_and_standalone_equipment(self):
        self.check_kit("norway", "Norway", "cottagea")
        for role in ("house", "boat", "lighthouse", "birch", "spruce", "pit lane", "pit wall", "gate"):
            self.assertGreater(objectlibrary.listing("Norway "+role)["total"], 0, role)

    def check_gates(self, kit, span):
        """A standalone gate carries two legs, clear of the lane even below its board."""
        for role in ("start", "finish"):
            item = next(a for a in songobjects.entries() if a["builtin"]["name"] == f"song_{kit}_gate_{role}")
            gate = modeldata.load(objectlibrary.original(item["id"]))
            p = np.concatenate([part.positions for part in gate.primitives])
            feet = p[p[:, 1] < .25, 0]
            self.assertLess(feet.min(), -span/2)
            self.assertGreater(feet.max(), span/2)
            self.assertGreater(abs(feet).min(), span/2-2.)

    def test_norway_gates_are_complete_when_placed_from_the_library(self):
        from track import songnorwaypit
        self.check_gates("norway", songnorwaypit.NOMINAL)

    def test_touge_shares_the_original_signs_houses_and_parked_cars(self):
        self.check_kit("touge", "Touge", "tofu")
        for role in ("house", "shrine", "coupe", "mirror", "lamp", "guardrail", "garage"):
            self.assertGreater(objectlibrary.listing("Touge "+role)["total"], 0, role)
        item = next(a for a in songobjects.entries() if a["builtin"]["name"] == "song_touge_tofu")
        self.assertIn((songobjects.MUSIC / "touge_signs.jpg").read_bytes(), objectlibrary.original(item["id"]))

    def test_touge_reuses_one_shop_for_two_placements(self):
        self.check_instances("Touge tofu")

    def test_redwood_uses_its_own_models_and_forest(self):
        self.check_kit("redwood_life", "Redwood", "diner")
        from track import songredwoodpit
        self.check_gates("redwood", songredwoodpit.NOMINAL)
        for role in ("elk", "tent", "fern", "pit lane", "pit wall", "giant", "guardrail", "gate"):
            self.assertGreater(objectlibrary.listing("Redwood "+role)["total"], 0, role)
        for role in ("bullstand", "elkstand"):
            item = next(a for a in songobjects.entries() if a["builtin"]["name"] == f"song_redwood_elk_{role}")
            self.assertIn((songobjects.MUSIC / f"redwood_{role}.jpg").read_bytes(), objectlibrary.original(item["id"]))

    def test_redwood_reuses_one_elk_for_two_placements(self):
        self.check_instances("Redwood elk")

    def test_norway_keeps_two_positions_of_one_cabin(self):
        self.check_instances("Norway house")

    def test_house_is_one_textured_module_and_lights_stay_with_their_body(self):
        for key, roles in (("song_favelas_casa0", {"casa0"}), ("song_orbital_carrier", {"carrier", "carrier_lit"}),
                           ("song_barriers_alien_crystals_1", {"alien_crystals_1", "alien_crystals_1_glow"})):
            asset = next(a for a in builtinobjects.catalogue(self.ac) if a["builtin"]["name"] == key)
            model = modeldata.load(objectlibrary.original(asset["id"]))
            self.assertEqual(roles, {m["name"] for m in model.materials})
            self.assertTrue(model.images)

    def test_ground_level_and_alpha_cutouts_follow_the_song_kits(self):
        for title in ("Alpine fence", "Jungle bamboo", "Jungle kapok", "Morocco city gate"):
            with self.subTest(title=title):
                asset = objectlibrary.listing(title)["items"][0]
                self.assertLess(asset["geometry"]["bounds"][0][1], 0.)
                self.assertEqual(asset["anchor"][1], 0.)
                if title.startswith("Jungle"):
                    model = modeldata.load(objectlibrary.original(asset["id"]))
                    self.assertEqual(model.materials[0]["alphaMode"], "MASK")

    def test_balcony_slab_includes_the_back_of_the_slab_and_rails(self):
        items = objectlibrary.listing("Favelas balcony")["items"]
        self.assertEqual(len(items), 3)
        for item in items:
            part = modeldata.load(objectlibrary.original(item["id"])).primitives[0]
            rear = part.positions[:, 2].max()
            self.assertTrue(np.any((part.positions[part.indices, 2] == rear).all(axis=1)))

    def test_repeated_placement_reuses_the_frozen_snapshot(self):
        item = objectlibrary.listing("Alpine fence")["items"][0]
        songobjects.original.cache_clear()
        with mock.patch.object(songobjects, "_render", wraps=songobjects._render) as render:
            first = trackmodels.snapshot(item["id"])
            self.assertEqual(first, trackmodels.snapshot(item["id"]))
            self.assertEqual(render.call_count, 1)

    def test_a_song_object_can_be_placed_on_a_computer_that_rounds_differently(self):
        """Processors differ in the last digit of a matrix product and in how they compress a PNG. The index holds the hash of one of them."""
        item, render = objectlibrary.listing("Alpine fence")["items"][0], songobjects._render
        def elsewhere(*selector):
            raw = bytearray(render(*selector))
            raw[28 + int.from_bytes(raw[12:16], "little")] ^= 1  # The last bit of the first coordinate, right behind the description.
            return bytes(raw)
        self.addCleanup(songobjects.original.cache_clear)
        songobjects.original.cache_clear()
        with mock.patch.object(songobjects, "_render", side_effect=elsewhere):
            raw = objectlibrary.original(item["id"])
            self.assertNotEqual(hashlib.sha256(raw).hexdigest(), objectlibrary.get(item["id"])["model"]["sha256"])
            asset, record = trackmodels.snapshot(item["id"])
            self.assertEqual(record["model"]["sha256"], hashlib.sha256(raw).hexdigest())
            self.assertEqual((asset, record), trackmodels.snapshot(item["id"]), "the track checks what it keeps")

    def test_a_name_that_a_saved_layout_can_hold_is_never_lost(self):
        """Studio layouts and groups know our models by name. The list has every name that was ever in the Library."""
        known = (ROOT / "engine/tests/fixtures/builtin-names.txt").read_text().split()
        current = builtinobjects.current(self.ac)
        self.assertEqual([n for n in known if n not in current], [], "enter their new names in builtinobjects.RENAMED")
        self.assertEqual(sorted(set(current)-set(known)), [], "add the new models to fixtures/builtin-names.txt")
        self.assertFalse(builtinobjects.RENAMED.keys() & {a["builtin"]["name"] for a in builtinobjects.catalogue(self.ac)})

    def test_two_placements_save_one_visual_and_two_poses_then_remove_cleanly(self):
        self.check_instances("Alpine cow")

    def test_ha_long_reuses_a_single_house_and_paints_for_both_positions(self):
        self.check_instances("Ha Long house")

    def test_many_copies_of_a_large_model_share_one_visual(self):
        with mock.patch.multiple(trackmodels, SHARED_COPY=1, SHARED_SAVING=1):
            self.check_instances("Rock 1")

    def test_only_a_large_model_in_many_copies_is_shared(self):
        """Save merges small copies into few meshes, which a shared model can't do, and one copy has nothing to share."""
        def ready(vertices, props=()):
            piece = dict(vertices=np.zeros(vertices, kn5.VERTEX), faces=np.zeros((vertices, 3), "<u2"), visible=1)
            return dict(pieces={"none": [piece]}, native_tree=None, materials=[kn5.Material("m", "ksPerPixel", 0, 0, 0, list(props), [])])
        tree, flower = ready(15_000), ready(25)
        self.assertFalse(trackmodels.worth_sharing(tree, {}, 1))
        self.assertTrue(trackmodels.worth_sharing(tree, {}, 100))
        self.assertFalse(trackmodels.worth_sharing(flower, {}, 100_000))
        # AC finds the glass of a lamp and the winter coat of a bale by their material in the track.
        lamp = ready(15_000, [("m2lLamp", 1., (0., 0.), (0., 0., 0.), (0., 0., 0., 0.))])
        self.assertFalse(trackmodels.worth_sharing(lamp, {}, 100))
        bale = {"builtin": {"name": next(iter(builtinobjects.HAY_BALES))}}
        self.assertFalse(trackmodels.worth_sharing(tree, bale, 100))

    def check_instances(self, query):
        item = objectlibrary.listing(query)["items"][0]
        now = trackedits.load(self.ac, self.name)
        models = [trackedits.model(self.ac, self.name, {"base": now["base"], "revision": now["revision"],
                  "model": item["id"], "at": [x, 0, 5]})["model"] for x in (10, 25)]
        self.assertEqual(models[0]["asset"], models[1]["asset"])
        pose = dict(id=models[1]["id"]+"#0", x=1, y=2, z=0, turn=45, scale=1.5)
        def keep(deleted):
            current = trackedits.load(self.ac, self.name)
            trackedits.save_telling(self.ac, self.name, dict(base=current["base"], revision=current["revision"],
                id="song", models=models, placed=[pose], deleted=deleted))
            trackcopy.save(self.ac, self.name)
        keep([])
        ext = Path(self.root, "extension")
        bank, loader = ext / "map2lap_scenery/models.kn5", ext / "map2lap_scenery.lua"
        self.assertEqual(len(list((Path(self.root) / trackmodels.BUNDLE).glob("assets/*/original/model.glb"))), 1)
        self.assertFalse(any("m2l_model_" in m["name"] for m in kn5.scan(self.kn5)["meshes"]))
        nodes = kn5.read(bank)["root"].children
        self.assertTrue(nodes and all(n.name.startswith("nocol_m2lscenery_0_") for n in nodes))
        rows = parkedmodels.placement_rows(loader.read_text())
        self.assertEqual([r[0] for r in rows], ["0", "0"])
        index = trackview.index(self.ac, self.name)
        for instance, row in zip(models, rows):
            matrix = index["model_matrices"][instance["id"]]
            np.testing.assert_allclose(np.reshape(matrix, (4,4))[:, :3].ravel(), np.array(row[1:], float), atol=1e-8)
        keep([{"id": m["id"]+"#0", "position": m["at"]} for m in models])
        self.assertFalse(bank.exists())
        self.assertFalse(loader.exists())
        self.assertNotIn("map2lap_scenery.lua", (ext / "ext_config.ini").read_text())


if __name__ == "__main__":
    unittest.main()
