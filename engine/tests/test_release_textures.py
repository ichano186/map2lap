"""A release ships the texture maps that its code reads: the developer's folder also holds those that only the Blender scripts use."""
from pathlib import Path
import sys
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine"), str(ROOT / "tools")]
import make_release  # noqa: E402
from track import songalpine, songmasonry  # noqa: E402


class ShippedTexturesTest(unittest.TestCase):
    def test_the_retaining_walls_of_every_design_find_their_maps(self):
        shipped, read = {Path(rel).name for _path, rel in make_release.textures()}, set()
        real = songalpine._photo_tile

        def note(source, suffix, size):
            read.add(f"{source}_2K-JPG_{suffix}.jpg")
            return real(source, suffix, size)
        with mock.patch.object(songalpine, "_photo_tile", note), mock.patch.object(songmasonry, "_dds", lambda *_: b""):
            for world in songmasonry.SCANS:
                songmasonry._maps.__wrapped__(world)
        self.assertEqual(set(), read-shipped)
        self.assertIn("Bricks096_2K-JPG_AmbientOcclusion.jpg", read)


if __name__ == "__main__":
    unittest.main()
