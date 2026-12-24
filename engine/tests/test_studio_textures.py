"""Track Studio's pictures for AC: compressed on the server, remembered, and close to what was drawn."""
import io
import os
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "src"))
import numpy as np
from PIL import Image

from app import studiotextures


def png(pixels):
    buffer = io.BytesIO()
    Image.fromarray(pixels).save(buffer, "PNG")
    return buffer.getvalue()


def request(*pictures):
    return struct.pack(f"<{len(pictures) + 1}I", len(pictures), *map(len, pictures)) + b"".join(pictures)


def answers(raw):
    count, = struct.unpack_from("<I", raw)
    sizes, at, out = struct.unpack_from(f"<{count}I", raw, 4), 4 * (count + 1), []
    for size in sizes:
        out.append(raw[at:at + size])
        at += size
    assert at == len(raw)
    return out


class StudioTextures(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        patch = mock.patch.object(studiotextures, "CACHE", self.folder)
        patch.start()
        self.addCleanup(patch.stop)

    def test_pictures_come_back_in_order_with_all_mips_and_their_four_channels(self):
        x = np.linspace(0, 255, 64).astype(np.uint8)
        # Weights: a share of zero in the fourth channel must not erase the others.
        mask = np.zeros((32, 64, 4), np.uint8)
        mask[..., 0], mask[..., 1] = x, 255 - x
        plain = np.full((4, 4, 3), (200, 40, 90), np.uint8)
        first, second = answers(studiotextures.compress(request(png(mask), png(plain))))
        self.assertEqual((b"DDS ", b"DX10", 32, 64, 7), (first[:4], first[84:88], *struct.unpack_from("<2I", first, 12), struct.unpack_from("<I", first, 28)[0]))
        for dds, pixels in ((first, mask), (second, np.dstack([plain, np.full((4, 4), 255, np.uint8)]))):
            with Image.open(io.BytesIO(dds)) as image:
                self.assertLess(np.abs(np.asarray(image.convert("RGBA")).astype(int) - pixels).max(), 12)

    def test_a_picture_is_compressed_once(self):
        body = request(png(np.full((8, 8, 3), 77, np.uint8)))
        with mock.patch.object(studiotextures, "encode", wraps=studiotextures.encode) as encode:
            self.assertEqual(studiotextures.compress(body), studiotextures.compress(body))
            self.assertEqual(1, encode.call_count)
        self.assertEqual(1, len(list(self.folder.rglob("*.dds"))))

    def test_broken_requests_are_refused(self):
        good = request(png(np.zeros((8, 8, 3), np.uint8)))
        for body in (b"", b"\1\0", good[:-1], good + b"x", request(b"no picture"), request(png(np.zeros((6, 8, 3), np.uint8))), struct.pack("<I", 2**31)):
            with self.subTest(body=body[:20]), self.assertRaises(ValueError):
                studiotextures.compress(body)
        self.assertEqual([], list(self.folder.rglob("*.dds")))


if __name__ == "__main__":
    unittest.main()
