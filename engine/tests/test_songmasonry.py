"""Tiles for the sheer faces that retain the song roads."""

import io
import struct
import sys
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songmasonry


class MasonryTest(unittest.TestCase):
    def test_daylight_colours_normals_and_repeat(self):
        names = set()
        self.assertIsInstance(songmasonry.REPEAT, float)
        for world in ("alpine", "morocco", "favelas"):
            with self.subTest(world=world):
                paint, images = songmasonry.finish(world)
                self.assertEqual(paint.shader, "ksPerPixelNM")
                self.assertEqual(paint.maps, [("txDiffuse", 0, images[0][0]), ("txNormal", 1, images[1][0])])
                self.assertEqual((paint.blend, paint.alpha_tested, paint.depth_mode), (0, 0, 0))
                decoded = []
                for name, data in images:
                    self.assertNotIn(name, names)
                    names.add(name)
                    self.assertEqual(data[:4], b"DDS ")
                    self.assertEqual(struct.unpack_from("<I", data, 28)[0], 11)
                    self.assertEqual(data[84:88], b"DX10")
                    with Image.open(io.BytesIO(data)) as image:
                        self.assertEqual(image.size, (1024, 1024))
                        tile = np.asarray(image.convert("RGB"), "f")
                    # Across either join the change should look like a step inside the same scan.
                    for axis in (0, 1):
                        change = abs(tile - np.roll(tile, 1, axis=axis))
                        self.assertLess(change.take(0, axis=axis).mean(), 2 * change.mean())
                    decoded.append(tile)
                stone, normal = decoded
                self.assertGreater(stone.mean(axis=-1).std(), 10.0)
                r, g, b = stone.mean(axis=(0, 1))
                if world == "alpine":
                    self.assertLess(max(r, g, b) - min(r, g, b), 10.0)
                elif world == "morocco":
                    self.assertGreater(r - g, 30.0)
                    self.assertGreater(g - b, 12.0)
                else:
                    # Runoff down cast concrete leaves vertical stains beyond the scale of its grain.
                    self.assertGreater(stone.mean(axis=(0, 2)).std(), 3.0)
                np.testing.assert_allclose(normal.mean(axis=(0, 1))[:2], 127.5, atol=3.0)
                self.assertGreater(normal[:, :, 2].mean(), 225.0)
                self.assertGreater(normal[:, :, :2].std(), 6.0)
