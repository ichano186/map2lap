"""An installed track that Studio opened comes back as a new Studio track, with nothing in it but moved places."""
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine")]
import numpy as np
from PIL import Image

from app import studioinstall
from track import kn5, objectlist

CARS = "local placements = [[\n3 1 0 0 0 1 0 0 0 1 {} 5.5 -7\n]]\nlocal loader = true\n"
TREES = "; list\ntree: spruce.bin; pos={}, 50.00, -6.00; angle=1; size=0.5; width=1\n"


class Converted(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.ac = Path(temp.name)
        self.tracks = self.ac / "content/tracks"
        self.origin = self.tracks / "hill"
        picture = io.BytesIO()
        Image.new("RGB", (4, 4), "white").save(picture, "PNG")
        self.png = picture.getvalue()
        matrix = tuple(np.eye(4).ravel())
        points = [f"AC_{key}_{i}" for key in ("START", "PIT") for i in range(14)]
        points += ["AC_HOTLAP_START_0", "AC_AB_START_L", "AC_AB_START_R", "AC_AB_FINISH_L", "AC_AB_FINISH_R"]
        road = kn5.Node(2, "1ROAD_ground_0_0", 1, visible=1, vertices=np.zeros(3, kn5.VERTEX), indices=np.array([0, 1, 2]),
                        bs_center=(0., 0., 0.), bs_radius=1.)
        root = kn5.Node(1, "map2lap", 1, matrix=matrix, children=[road, *(kn5.Node(1, key, 1, matrix=matrix) for key in points)])
        model = self.ac / "hill.kn5"
        kn5.write(model, [], [kn5.Material("ground", "ksPerPixel", 0, 0, 0, [], [])], root)
        self.model = model.read_bytes()
        self.objects = {"schema": objectlist.SCHEMA, "kn5": "old", "objects": {},
                        "treefx": {"next": 1, "trees": {"0": {"model": "spruce", "pos": [1, 50, -6], "angle": 1, "size": .5, "width": 1}}}}
        self.files = {"extension/ext_config.ini": "[TREES]\n", "extension/map2lap_weather.lua": "local sun = 1\n", "extension/trees/spruce.bin": b"\1\2",
                      "extension/map2lap_parked_cars.lua": CARS.format(1), "extension/trees/trees.txt": TREES.format("1.00"),
                      "data/surfaces.ini": "[SURFACE_0]\n", "data/map2lap_objects.json": json.dumps(self.objects)}
        for path, value in {**self.files, "hill.kn5": self.model, "ai/fast_lane.ai": b"old line", "data/map2lap_ai.json": "{}", "data/map2lap.json": '{"title":"Hill"}'}.items():
            target = self.origin / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(value if isinstance(value, bytes) else value.encode())

    def archive(self, drop=(), **replace):
        name = "m2l_studio_hill"
        project = {"name": "Hill", "closed": False, "width": 8, "version": 1, "nodes": [{}, {}], "source": "hill"}
        files = {name + ".kn5": self.model, "map.png": self.png, "ui/outline.png": self.png, "ui/preview.png": self.png,
                 "data/map2lap.json": '{"length_m":200}', "ui/ui_track.json": '{"pitboxes":"14","city":"Hakone"}',
                 "data/studio.m2l.json": json.dumps(project), "data/map2lap_route.txt": "anchor 46.6 14.3\n0 0\n200 0\n",
                 "data/map.ini": "[PARAMETERS]\nWIDTH=256\nHEIGHT=42\nMARGIN=2\nSCALE_FACTOR=1\nX_OFFSET=2\nZ_OFFSET=4\nDRAWING_SIZE=10\nMAX_SIZE=1000\n",
                 **self.files, **replace}
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as archive:
            for path, value in files.items():
                if path not in drop:
                    archive.writestr(f"content/tracks/{name}/{path}", value)
        length = data.tell()
        data.seek(0)
        return data, length

    def test_moved_cars_and_trees_arrive_and_the_lists_belong_to_the_new_file(self):
        moved = json.loads(json.dumps(self.objects))
        moved["treefx"]["trees"]["0"]["pos"] = [9, 51, -6]
        result = studioinstall.install(self.ac, *self.archive(**{
            "extension/map2lap_parked_cars.lua": CARS.format(9.25), "extension/trees/trees.txt": TREES.format("9.00"),
            "data/map2lap_objects.json": json.dumps(moved)}))
        root = self.tracks / result["name"]
        self.assertIn(" 9.25 5.5 -7", (root / "extension/map2lap_parked_cars.lua").read_text())
        listed = json.loads((root / "data/map2lap_objects.json").read_text())
        self.assertEqual(listed["treefx"]["trees"]["0"]["pos"], [9, 51, -6])
        self.assertEqual(listed["kn5"], objectlist.state_of(root / (root.name + ".kn5")))
        self.assertEqual(json.loads((root / "ui/ui_track.json").read_text())["city"], "Hakone")
        # The line belongs to the old road. Map2Lap makes a new one before a race.
        self.assertFalse((root / "ai/fast_lane.ai").exists() or (root / "data/map2lap_ai.json").exists())
        self.assertEqual((self.origin / "ai/fast_lane.ai").read_bytes(), b"old line")

    def test_nothing_but_places_may_change(self):
        cars, trees = "extension/map2lap_parked_cars.lua", "extension/trees/trees.txt"
        for path, value, reason in ((cars, CARS.format(9) + "os.execute('x')", "more than its places"), (cars, CARS.format("os.exit()"), "float"),
                                    (cars, CARS.format("nan"), "more than its places"),
                                    (trees, TREES.format("9.00").replace("spruce", "other"), "more than its places"),
                                    ("extension/map2lap_weather.lua", "changed", "was changed"), ("extension/ext_config.ini", "[SCRIPT_...]", "was changed"),
                                    ("extension/new.lua", "x", "Unexpected"), ("ai/fast_lane.ai", b"x", "Unexpected"), ("../../outside", "x", "Unexpected")):
            with self.subTest(path=path, value=value), self.assertRaisesRegex(ValueError, reason):
                studioinstall.install(self.ac, *self.archive(**{path: value}))
        with self.assertRaisesRegex(ValueError, "incomplete"):
            studioinstall.install(self.ac, *self.archive(drop=("extension/trees/spruce.bin",)))
        self.assertEqual([p.name for p in self.tracks.iterdir()], ["hill"])

    def test_the_original_has_to_be_there_and_cannot_be_a_path(self):
        project = {"name": "Hill", "closed": False, "width": 8, "version": 1, "nodes": [{}, {}]}
        for source in ("gone", "../hill", "", 4):
            with self.subTest(source=source), self.assertRaisesRegex(ValueError, "original"):
                studioinstall.install(self.ac, *self.archive(**{"data/studio.m2l.json": json.dumps({**project, "source": source})}))


if __name__ == "__main__":
    unittest.main()
