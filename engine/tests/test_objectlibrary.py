"""Original GLB model packages remain portable and immutable independently of prepared data and scene instances."""
import json
from pathlib import Path
import shutil
import tempfile
import unittest
import threading
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

from test_modeldata import encode, fixture
from app import builtinobjects, objectlibrary


class LibraryTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        patch = mock.patch.object(objectlibrary, "ROOT", self.temporary.name)
        patch.start()
        self.addCleanup(patch.stop)

    def prepare(self):
        raw = encode(*fixture())
        return raw, objectlibrary.prepare("tree.glb", raw)

    def test_blueprint_restores_an_import_once_without_processing_its_glb_again(self):
        _, prepared = self.prepare()
        options = dict(filename="cabin.glb", name="Cabin", category="building", anchor=[-4, 2, 1],
                       metres_per_unit=0.25, collision="mesh", material_colours="srgb", material_lighting="matte",
                       tags=["night"], creator="Artist", license="CC0", source="https://example.org/cabin")
        original = objectlibrary.add(dict(options, token=prepared["token"]))["model"]
        key = original["id"]
        raw = objectlibrary.original(key)
        self.assertTrue(objectlibrary.remove(key))
        token = objectlibrary.prepare("cabin.glb", raw)["token"]
        settings = dict(options, token=token, restore_id=key)
        restored = objectlibrary.add(settings)
        self.assertFalse(restored["duplicate"])
        self.assertEqual(restored["model"], original)
        self.assertEqual(objectlibrary.original(key), raw)
        retry = objectlibrary.add(dict(settings, name="New label"))
        self.assertTrue(retry["duplicate"])
        self.assertEqual(retry["model"], original)

    def test_only_complete_shipped_models_can_be_left_out_of_a_blueprint(self):
        _, prepared = self.prepare()
        card = objectlibrary.add(dict(filename="tree.glb", name="My tree", token=prepared["token"]))["model"]
        key = card["id"]
        self.assertEqual(objectlibrary.shipped(), [])
        shipped = Path(self.temporary.name, "assets/library/objects", key)
        shipped.parent.mkdir(parents=True)
        shutil.copytree(Path(self.temporary.name, "library/objects", key), shipped)
        objectlibrary.libraryfolders.hide(self.temporary.name, "objects", key)
        self.assertEqual(objectlibrary.shipped(), [key])
        (shipped / "original/model.glb").unlink()
        self.assertEqual(objectlibrary.shipped(), [])

    def test_blueprint_rejects_mismatched_imports_and_protects_local_files(self):
        raw, prepared = self.prepare()
        settings = dict(filename="tree.glb", name="My tree", token=prepared["token"])
        card = objectlibrary.add(settings)["model"]
        key = card["id"]
        folder = Path(self.temporary.name, "library/objects", key)
        for change in ({"collision": "mesh"}, {"anchor": [2, 2, 2]}, {"category": "rock"}, {"metres_per_unit": 8},
                       {"restore_id": "../tree"}, {"restore_id": "f" * 64}, {"material_lighting": "night"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                objectlibrary.add({**settings, "restore_id": key, **change})
        self.assertEqual([folder.name], [p.name for p in folder.parent.iterdir()])
        (folder / "original/model.glb").write_bytes(b"keep this")
        with self.assertRaises(ValueError):
            objectlibrary.add(dict(settings, restore_id=key))
        self.assertEqual((folder / "original/model.glb").read_bytes(), b"keep this")
        (folder / "original/model.glb").write_bytes(raw)
        (folder / "asset.json").write_text(json.dumps({**card, "category": "rock"}))
        with self.assertRaises(ValueError):
            objectlibrary.add(dict(settings, restore_id=key))
        self.assertEqual(objectlibrary.get(key)["category"], "rock")

    def test_named_paints_keep_an_ordinary_library_id_without_the_source_track(self):
        manifest = Path(self.temporary.name, "assets/builtin-objects.json")
        manifest.parent.mkdir()
        manifest.write_text('{"version":1,"songs":false}')
        for paint in ("White", "Blue", None):
            with self.subTest(paint=paint):
                key = "p1_land_rover_a"
                ref = key + ("." + paint if paint else "")
                metadata, glb = builtinobjects.vehicle(key, paint)
                vehicle = objectlibrary.lookup("map2lap/" + ref)
                self.assertEqual(vehicle["builtin"]["name"], ref)
                self.assertEqual(vehicle["id"], metadata["id"])
                self.assertEqual(objectlibrary.lookup("map2lap/" + ref, raw=True), glb)
        for ref in ("p1_land_rover_a.Orange", "p1_land_rover_a../White", "p1_land_rover_a."):
            with self.assertRaises(ValueError):
                objectlibrary.lookup("map2lap/" + ref)
        manifest.unlink()
        with self.assertRaises(ValueError):
            objectlibrary.lookup("map2lap/p1_land_rover_a.White")

    def test_prepared_preview_does_not_wait_for_the_first_catalogue(self):
        raw, prepared = self.prepare()
        loading, release = threading.Event(), threading.Event()

        def catalogue(root):
            loading.set()
            if not release.wait(10):
                raise TimeoutError("catalogue was not released")
            return []

        with mock.patch.object(builtinobjects, "catalogue", catalogue), ThreadPoolExecutor(2) as pool:
            listing = pool.submit(objectlibrary.listing)
            try:
                self.assertTrue(loading.wait(5))
                preview = pool.submit(objectlibrary.prepared_model, prepared["token"])
                self.assertEqual(preview.result(timeout=3), raw)
            finally:
                release.set()
            self.assertEqual(listing.result()["total"], 0)

    def test_concurrent_original_preview_and_geometry_info_share_one_sized_file(self):
        raw, prepared = self.prepare()
        first_sizing, second_sizing, release = threading.Event(), threading.Event(), threading.Event()
        started = threading.Event()
        size = objectlibrary.modelimport.texture_size
        replace = objectlibrary.os.replace
        calls = []

        def sizing(data, side):
            calls.append(side)
            (first_sizing if len(calls) == 1 else second_sizing).set()
            if not release.wait(5):
                raise TimeoutError("sizing was not released")
            return size(data, side)

        def publish(source, target):
            # Windows refuses overwriting the cache file while the other request is reading it.
            if Path(target).exists():
                raise PermissionError("the other preview is reading this file")
            return replace(source, target)

        def info():
            started.set()
            return objectlibrary.prepared_info(prepared["token"], simplify_level=50)

        with mock.patch.object(objectlibrary.modelimport, "texture_size", side_effect=sizing), \
             mock.patch.object(objectlibrary.os, "replace", side_effect=publish), ThreadPoolExecutor(2) as pool:
            preview = pool.submit(objectlibrary.prepared_model, prepared["token"])
            try:
                self.assertTrue(first_sizing.wait(5))
                geometry = pool.submit(info)
                self.assertTrue(started.wait(5))
                second_sizing.wait(.2)
            finally:
                release.set()
            self.assertEqual(raw, preview.result(timeout=5))
            self.assertEqual(prepared["geometry"], geometry.result(timeout=5)["geometry"])
        self.assertEqual([1024], calls)

    def test_prepare_then_import_retains_the_original_and_explicit_model_properties(self):
        raw, prepared = self.prepare()
        self.assertEqual([], objectlibrary.listing()["items"])
        self.assertEqual([10, 4, -4], prepared["geometry"]["anchor"])
        settings = {"token": prepared["token"], "filename": "tree.glb", "name": "My tree", "category": "tree", "tags": ["own"]}
        result = objectlibrary.add(settings)
        asset = result["model"]
        self.assertFalse(result["duplicate"])
        self.assertEqual(1, asset["schema"])
        self.assertEqual("none", asset["collision"])
        self.assertEqual(1, asset["metres_per_unit"])
        self.assertEqual([10, 4, -4], asset["anchor"])
        folder = Path(self.temporary.name, "library/objects", asset["id"])
        self.assertEqual(raw, (folder / "original/model.glb").read_bytes())
        self.assertNotIn(self.temporary.name, json.dumps(asset))
        again = objectlibrary.add({**settings, "name": "A different display name"})
        self.assertTrue(again["duplicate"])
        self.assertEqual(asset["id"], again["model"]["id"])
        changed = objectlibrary.add({**settings, "metres_per_unit": .01, "anchor": [0, 0, 0], "collision": "mesh"})["model"]
        self.assertNotEqual(asset["id"], changed["id"])
        shutil.rmtree(Path(self.temporary.name, "cache"))
        self.assertEqual(raw, objectlibrary.original(asset["id"]))
        self.assertEqual("My tree", objectlibrary.listing(query="my", category="tree")["items"][0]["name"])

    def test_remove_deletes_only_the_selected_package_and_is_idempotent(self):
        _raw, prepared = self.prepare()
        settings = {"token": prepared["token"], "filename": "tree.glb", "name": "Tree", "category": "tree"}
        tree, mesh = objectlibrary.add(settings)["model"], objectlibrary.add({**settings, "collision": "mesh"})["model"]
        self.assertTrue(objectlibrary.remove(tree["id"]))
        self.assertFalse(objectlibrary.remove(tree["id"]))
        self.assertEqual([mesh["id"]], [item["id"] for item in objectlibrary.listing()["items"]])
        with self.assertRaises(ValueError):
            objectlibrary.remove("../objects")

    def test_invalid_or_missing_imports_cannot_publish_a_model(self):
        _raw, prepared = self.prepare()
        settings = {"token": prepared["token"], "filename": "tree.glb", "name": "Tree", "category": "tree"}
        for extra in ({"collision": "automatic"}, {"metres_per_unit": 0}, {"metres_per_unit": float("nan")},
                      {"anchor": [0, float("inf"), 0]}, {"filename": "../tree.glb"}):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                objectlibrary.add({**settings, **extra})
        shutil.rmtree(Path(self.temporary.name, "cache"))
        with self.assertRaisesRegex(ValueError, "again"):
            objectlibrary.add(settings)
        self.assertEqual([], objectlibrary.listing()["items"])

    def test_changed_originals_are_refused_even_after_a_valid_import(self):
        _raw, prepared = self.prepare()
        asset = objectlibrary.add({"token": prepared["token"], "filename": "tree.glb", "name": "Tree", "category": "tree"})["model"]
        path = Path(self.temporary.name, "library/objects", asset["id"], "original/model.glb")
        path.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "changed"):
            objectlibrary.original(asset["id"])

    def test_catalogue_categorizes_old_curated_packages_and_returns_actual_credits_without_rewriting_them(self):
        raw, prepared = self.prepare()
        settings = {'token': prepared['token'], 'filename': 'kenney-flower_purpleB.glb', 'name': 'Kenney - Flower Purple B',
                    'category': 'tree', 'source': 'https://kenney.nl/assets/nature-kit', 'license': 'CC0 1.0 Universal - Kenney',
                    'tags': ['CC0', 'Kenney', 'vegetation']}
        asset = objectlibrary.add(settings)['model']
        path = objectlibrary._folder(asset['id']) / 'asset.json'
        before = path.read_bytes()
        result = objectlibrary.listing(category='flower')
        self.assertEqual(1, result['total'])
        item = result['items'][0]
        self.assertEqual('Kenney', item['creator'])
        self.assertEqual(settings['source'], item['source_url'])
        self.assertEqual(settings['license'], item['license'])
        self.assertEqual('flower', item['category'])
        self.assertIn('bush', result['categories'])
        self.assertIn('grass', result['categories'])
        self.assertIn('rock', result['categories'])
        self.assertEqual(before, path.read_bytes())
        self.assertEqual(raw, objectlibrary.original(asset['id']))
        self.assertEqual('tree', objectlibrary.get(asset['id'])['category'])
        self.assertEqual(1, objectlibrary.listing(query='Kenney')['total'])

    def test_curated_taxonomy_and_explicit_categories_cover_the_existing_collection(self):
        families = {'kenney-plant_bushDetailed.glb': 'bush', 'kenney-grass_leafsLarge.glb': 'grass',
                    'kenney-flower_purpleB.glb': 'flower', 'kenney-cactus_tall.glb': 'plant',
                    'quaternius-Rock_Medium_1.glb': 'rock', 'quaternius-CommonTree_1.glb': 'tree',
                    'quaternius-Pine_4.glb': 'tree', 'quaternius-Bush_Common_Flowers.glb': 'bush',
                    'fern_02.glb': 'plant', 'picnic_table_1k.glb': 'prop',
                    'quaternius-Clover_1.glb': 'plant', 'quaternius-Mushroom_Common.glb': 'plant',
                    'shrub_sorrel_01_1k.glb': 'plant', 'concrete_road_barrier_1k.glb': 'barrier'}
        for filename, expected in families.items():
            with self.subTest(filename=filename):
                source = 'https://quaternius.com/packs/stylizednaturemegakit.html' if filename.startswith('quaternius') else \
                    'https://kenney.nl/assets/nature-kit' if filename.startswith('kenney') else 'https://polyhaven.com/a/fern_02'
                asset = {'model': {'filename': filename}, 'category': 'tree', 'tags': ['CC0'], 'source_url': source}
                self.assertEqual(expected, objectlibrary.catalogue_category(asset))
                self.assertEqual('other', objectlibrary.catalogue_category({**asset, 'source_url': 'https://example.org', 'category': 'other'}))
        _raw, prepared = self.prepare()
        for category in ('bush', 'grass', 'flower', 'plant', 'rock', 'prop'):
            with self.subTest(category=category):
                asset = objectlibrary.add({'token': prepared['token'], 'filename': 'own.glb', 'name': 'Own', 'category': category})['model']
                self.assertEqual(category, asset['category'])

    def test_the_page_has_a_title_for_every_category(self):
        import re
        page = (Path(__file__).resolve().parents[2] / 'ui/src/editor/library/library.ts').read_text(encoding='utf-8')
        titles = re.search(r'MODEL_CATEGORIES = (.+?) as const', page, re.S)[1]
        self.assertEqual(sorted(objectlibrary.CATEGORIES), sorted(re.findall(r'\["(\w+)", "', titles)))


if __name__ == "__main__":
    unittest.main()
