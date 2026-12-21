"""Asphalt repairs, cobbles and moisture stay on the original song race surface."""

import io
import json
from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from track import songline, songtrack, songwear


def race():
    """A four-lane banked climb with two grades, a level grid and long approach and braking quads. Pure."""
    d = np.r_[-800., np.arange(0., 3101., 2.), 3260.]
    h = np.clip(d-350., 0., 275.)*.14 + np.clip(d-2270., 0., 400.)*.12
    c = np.stack((0*d, h, -d), axis=1)
    side = np.stack((0*d+8., .5*np.sin(d/65), 0*d), axis=1)
    return songtrack._deck(d, c, side, np.cross([0., 1., 0.], side), texture_length=32., circuit=True)


class AsfaltoTest(unittest.TestCase):
    def test_iron_cover_lies_between_dashes_and_outside_lettering(self):
        from track import songasfalto as street

        for panels, pitch in ((2, 4.), (3, 4.), (8, 5.)):
            cols = 1024 if panels < 8 else 2048
            grey = np.full((1024, cols), 100., dtype="f")
            relief = np.zeros_like(grey)
            street._hatch(grey, relief, panels, pitch)
            if panels == 2:  # Only an unbroken centre line is available.
                self.assertFalse(relief.any())
                continue
            j, i = np.nonzero(relief)
            x = (i+.5)*panels*pitch/cols
            z = (j+.5)*street.TILE/len(grey)
            self.assertAlmostEqual(np.ptp(x), np.ptp(z), delta=.04)
            self.assertTrue(.64 < np.ptp(x) < .85)
            self.assertTrue(np.all(abs(x-(panels-1)*pitch) < .12*pitch))
            self.assertTrue(np.all(z % 8. > 2.8))
            self.assertLess(float(grey[j, i].min()), 55.)
            self.assertLess(float(relief.min()), -.005)

    def test_asphalt_damage_keeps_metres_across_narrow_and_wide_atlases(self):
        from track import songasfalto as street

        # The same 32 m stretch can receive very different texel densities across and along the road.
        # Compare it at equal ground spacing, allowing a little blur on the finest cracks.
        rows = 512
        scale = rows / street.TILE
        for width, cols in ((8., rows), (40., rows * 2)):
            for kind in (0, 1):
                with self.subTest(width=width, kind=kind):
                    square = rows, round(width*scale)
                    reference = street._surface(square, width, kind, scale, np.random.default_rng(746+kind))
                    atlas = street._surface((rows, cols), width, kind, scale, np.random.default_rng(746+kind))
                    for layer, actual, tolerance in zip(reference, atlas, (2., .0015)):
                        resized = Image.fromarray(actual).resize(layer.shape[::-1], Image.Resampling.BICUBIC)
                        self.assertLess(float(np.mean(abs(layer - np.asarray(resized)))), tolerance)

    def test_patchwork_keeps_the_complete_road_in_order_for_ai(self):
        from track import songasfalto as street, songdeck

        road = songdeck.Deck(*race()[:2])
        surface = road.sample()
        forest = [(1950., 2380.)]
        nodes = street.deck(road, forest, "rio", circuit=False)
        self.assertEqual({n.material for n in nodes}, {0, 1, 2})
        meshes = {}
        for i, n in enumerate(nodes):
            self.assertRegex(n.name, r"^1ROAD_deck_music(_\d+)?$")
            self.assertLessEqual(len(n.vertices), 65535)
            p, uv, faces = n.vertices["pos"], n.vertices["uv"], n.indices.reshape(-1, 3)
            if n.material == street.STONE:
                self.assertLess(p[:, 2].max(), -170.)
                self.assertGreater(p[:, 2].min(), -3000.)
                self.assertTrue(p[:, 2].min() > -1150. or p[:, 2].max() < -1580.)
            meshes[f"{n.name}/{i}"] = (None, p, uv, faces)
        self.assertEqual(len({n.name for n in nodes}), len(nodes))
        rows = songline._deck(meshes)
        np.testing.assert_array_equal(rows, surface[0].reshape(-1, 17, 3)[:, [0, 8, 16]].astype("f"))
        guide = race()[0].reshape(-1, 3, 3)
        indices = songline._guide_indices(rows, guide[1:-1, 1][:, [0, 2]], False)
        np.testing.assert_array_equal(rows[indices], guide.astype("f"))
        recovered = np.concatenate([uv[faces] for _, _, uv, faces in meshes.values()])
        np.testing.assert_allclose(recovered, surface[1][surface[2]]*[1., -1.], atol=1e-5)
        self.assertTrue(any(n.material == street.STONE and np.ptp(n.vertices["pos"][:, 2]) >= 65. for n in nodes))

    def test_pitted_bitumen_and_stones_have_different_albedo_and_normal_relief(self):
        from track import songasfalto as street

        maps = []
        for variant in (0, 1, street.STONE):
            colour, normals = street.surface(variant, 3, 4., 1024)
            self.assertEqual(colour.shape, normals.shape)
            self.assertGreater(np.std(colour[:, :, 0]), 10.)
            self.assertGreater(np.std(normals[:, :, 1]), 6.)
            self.assertGreater(np.mean(normals[:, :, 2]), 210.)
            maps.append(colour)
        self.assertGreater(np.abs(maps[0].astype(float) - maps[1]).mean(), 9.)
        self.assertGreater(np.abs(maps[0].astype(float) - maps[2]).mean(), 16.)
        np.testing.assert_array_equal(street.surface(0, 3, 4., 1024)[0], maps[0])

    def test_pavement_material_has_mipmaps_and_softer_highlights_than_city(self):
        from track import songasfalto as street

        material, images = street.material(street.STONE, 2, 4.)
        maps = dict(images)
        self.assertEqual(material.shader, "ksPerPixelNM")
        self.assertEqual({key for key, _, _ in material.maps}, {"txDiffuse", "txNormal"})
        for _, _, key in material.maps:
            self.assertEqual(maps[key][:4], b"DDS ")
            self.assertGreater(int.from_bytes(maps[key][28:32], "little"), 5)
            self.assertGreaterEqual(Image.open(io.BytesIO(maps[key])).height, 2048)
        wet, _ = songtrack._road_material(True, 2, wet=True)
        def spec(m):
            return {p[0]: p[1] for p in m.props}["ksSpecular"]
        self.assertGreater(spec(material), .04)
        self.assertLess(spec(material), spec(wet)/2)

    def test_damp_asphalt_preserves_distances_for_wear_and_reflections(self):
        from track import songasfalto as street

        vertices, uv, _ = race()
        recording = {"duration": 120., "energy": [.4]*30, "window_dt": 4.}
        with tempfile.TemporaryDirectory() as folder:
            ext = Path(folder)
            d = uv.reshape(-1, 3, 2)[1:-1, 0, 1]*32.
            songwear.write(ext, vertices.reshape(-1, 3, 3), uv, 4, 4., d, recording, "route", "100",
                           wet=True, enamel=False, tile=street.TILE, dampness=street.DAMPNESS)
            data = json.loads((ext / "map2lap_roadwear.json").read_text())
            self.assertTrue(data["wet"])
            self.assertEqual(data["tile"], 32.)
            self.assertEqual(data["origin"], -800)
            self.assertTrue(0. < data["dampness"] < .3)
            with Image.open(ext / "map2lap_roadwear.png") as image:
                self.assertAlmostEqual((image.height-2)*data["row"], 4060., delta=data["row"])
