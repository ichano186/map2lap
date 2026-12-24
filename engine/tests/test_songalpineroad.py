"""Alpine: the pass road's asphalt, its paint and its normal map."""
import io
from pathlib import Path
import sys
import unittest

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songscenery


class AlpineRoadTest(unittest.TestCase):
    def test_road_is_asphalt_with_white_lines_on_the_lane_seams(self):
        from track import songalpine
        colour, normal = songalpine.road(5)
        image = np.asarray(Image.open(io.BytesIO(colour)).convert("RGB"), dtype=float)
        height, width = image.shape[:2]
        self.assertEqual(Image.open(io.BytesIO(normal)).size, (width, height))
        grey = image.mean(axis=2)
        # Grey asphalt, never the dark blue neon deck.
        self.assertLess(abs(image[..., 2].mean()-image[..., 0].mean()), 12.)
        self.assertTrue(60. < np.median(grey) < 150.)
        # White paint on the direction seam, part of its length (a dashed line), and on the other inner seams.
        per_metre = width/20.
        for seam in (8., 12., 4., 16.):
            column = grey[:, int(seam*per_metre)]
            painted = (column > 200.).mean()
            self.assertTrue(.2 < painted < .8, (seam, painted))
        self.assertLess((grey[:, int(6.*per_metre)] > 200.).mean(), .01)

    def test_asphalt_shows_no_repeating_pattern(self):
        from track import songalpine
        colour, _ = songalpine.road(5)
        grey = np.asarray(Image.open(io.BytesIO(colour)).convert("L"), float)
        per_metre = grey.shape[1]//20
        # One lane between its lines, seen from the car: blurred to 12 cm, the size of a pixel some 60 m ahead.
        lane = grey[:, int(4.3*per_metre):int(7.7*per_metre)]
        k = per_metre//8
        lane = lane[:lane.shape[0]//k*k, :lane.shape[1]//k*k].reshape(lane.shape[0]//k, k, -1, k).mean(axis=(1, 3))
        self.assertLess(lane.std(axis=0).mean()/lane.mean(), .035)
        # Nothing comes back after 2 or 4 metres, the sizes of the photo.
        rest = lane-lane.mean(axis=0)
        for metres in (2, 4):
            again = np.roll(rest, metres*per_metre//k, axis=0)
            self.assertLess((rest*again).mean()/rest.var(), .35, metres)

    def test_nothing_of_the_neon_deck_glows_in_daylight(self):
        from track import songalpine
        names = ("music_pit_asphalt", "music_pit_paint", "music_rail_graphite", "music_rail_ceramic",
                 "music_grid_magenta", "music_grid_cyan")
        neon = [songscenery._light_material(name, (3., .1, 2.), name+".png", lit=True) for name in names]
        kept = songscenery._light_material("music_box_light", (1., 1., 1.))
        materials, images = songalpine.daylight([*neon, kept])
        self.assertEqual([m.name for m in materials], [*names, "music_box_light"])
        self.assertIs(materials[-1], kept)
        for material in materials[:-1]:
            glow = [c for key, _, _, c, _ in material.props if key == "ksEmissive"]
            self.assertTrue(all(max(c) == 0. for c in glow), material.name)
            texture = material.maps[0][2]
            mean = np.asarray(Image.open(io.BytesIO(images[texture])).convert("RGB"), float).mean(axis=(0, 1))
            # Asphalt, white paint, wood: nothing blue, cyan or magenta.
            self.assertLess(mean[2], mean[0]+6., material.name)
            self.assertLess(abs(mean[1]-mean[0]), 40., material.name)

    def test_the_road_atlas_carries_no_stripes_of_its_making(self):
        from track import songalpine
        # Five lanes of 2560 pixels stretched to 4096 blurred every third column, and JPEG blocks of 8 pixels showed in
        # the normal map.
        for data in songalpine.road(5):
            image = Image.open(io.BytesIO(data)).convert("RGB")
            self.assertTrue(all(side & (side-1) == 0 for side in image.size), image.size)
            grain = np.abs(np.diff(np.asarray(image, "f")[:1024].mean(axis=2), axis=1)).mean(axis=0)
            wave = np.abs(np.fft.rfft((grain/grain.mean()-1.)*np.hanning(len(grain))))/len(grain)*4
            self.assertLess(wave[len(grain)//20:].max(), .06)         # every period up to 20 pixels

    def test_the_road_does_not_shade_itself(self):
        from track import kn5, songalpine
        # Shadow maps of a flat road in daylight shade it in curved stripes, which wander along while driving.
        nodes = [kn5.Node(2, name, 1, cast_shadows=1) for name in
                 ("1ROAD_deck_music", "1ROAD_deck_music_3", "1PIT_music_lane", "nocol_alpine_gate")]
        songalpine.lay_flat(nodes)
        self.assertEqual([n.cast_shadows for n in nodes], [0, 0, 0, 1])

    def test_the_road_normal_map_shows_no_compression_blocks(self):
        from track import songalpine
        # BC1 kept four pixels square of the grain's normals at a time on one line of colours: a
        # grid that grew stronger with every smaller level.
        raw = dict(songalpine.road_material(5)[1])["song_road_nm.dds"]
        self.assertEqual(raw[84:88], b"DX10")
        (height, width), offset = np.frombuffer(raw[12:20], "<u4"), 148
        for level in range(6):
            header = bytearray(raw[:148])
            header[12:24] = b"".join(int(n).to_bytes(4, "little") for n in (height, width, width*height))
            header[28:32] = (1).to_bytes(4, "little")
            pixels = np.asarray(Image.open(io.BytesIO(bytes(header)+raw[offset:offset+width*height])).convert("RGB"), "f")
            for axis in (0, 1):
                step = np.abs(np.diff(pixels[..., :2], axis=axis)).mean(axis=(1-axis, 2))
                step = step[:len(step)//4*4].reshape(-1, 4).mean(axis=0)
                self.assertLess(np.ptp(step), 1.2, level)                    # in 8-bit steps of the normal
            if level == 3:
                self.assertLess(pixels[..., :2].std(), 2.)                   # far away the road is even
            offset, height, width = offset+width*height, height//2, width//2

    def test_the_road_edge_shows_no_lane_paint_beside_the_edge_line(self):
        from track import songalpine
        uv = np.array([[.2, 0.], [.35, 0.], [.5, 0.], [.65, 0.], [.8, 0.]]*2)
        inset = songalpine.edge_inset(uv, 5, 5)
        half = songalpine.LINE_WIDTH/2/(5*4.)
        self.assertTrue((inset[[0, 5], 0] > .2+half).all() and (inset[[4, 9], 0] < .8-half).all())
        np.testing.assert_array_equal(inset[[1, 2, 3, 6, 7, 8]], uv[[1, 2, 3, 6, 7, 8]])

    def test_road_of_every_lane_count_has_mip_levels(self):
        from track import songalpine
        for panels in (2, 3, 5, 6):
            _, images = songalpine.road_material(panels)
            for name, raw in images:
                sides = Image.open(io.BytesIO(raw)).size
                self.assertEqual([n & (n-1) for n in sides], [0, 0], (panels, name))
                self.assertEqual(int.from_bytes(raw[28:32], "little"), max(sides).bit_length(), (panels, name))


if __name__ == "__main__":
    unittest.main()
