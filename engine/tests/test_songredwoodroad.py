"""Redwood: its own old park road and pit floor, apart from the Alpine ones."""
from pathlib import Path
import re
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]/"src"))
from track import songalpinepaving, songdeck, songredwood, songredwoodroad as road  # noqa: E402

LANES = 4


def deck(length=1600., pace=2.):
    """A straight four-lane deck with rows pace metres apart, its texture 16 m long. Pure."""
    d = np.arange(-160., length, pace)
    rows = np.stack([np.column_stack((np.full(len(d), x), np.zeros(len(d)), d)) for x in (-8., 0., 8.)], axis=1)
    uv = np.column_stack((np.tile([0., .5, 1.], len(d)), np.repeat(d/road.LENGTH, 3)))
    return songdeck.Deck(rows.reshape(-1, 3), uv)


class RoadTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pictures = [road.surface(kind, LANES) for kind in range(len(road.NAMES))]
        cls.scale = cls.pictures[0][0].shape[1]/(4.*LANES)

    def test_a_worn_double_yellow_line_runs_between_white_dashes(self):
        for colour, _ in self.pictures:
            warm = colour[..., 0].astype(float)-colour[..., 2] > 45.
            column = warm.mean(axis=0)
            for side in (-1, 1):
                self.assertGreater(column[int((8.+side*road.PAIR)*self.scale)], .75)
            self.assertLess(column[int(8.*self.scale)], .2)
            dash = colour[:, int(4.*self.scale)].mean(axis=1)
            rows = (np.arange(len(dash))+.5)*road.LENGTH/len(dash) % 8.
            self.assertGreater(dash[(rows > .3) & (rows < 2.7)].mean(), dash[(rows > 3.3) & (rows < 7.7)].mean()+35.)

    def test_every_surface_ends_like_the_others(self):
        """The deck changes surface at a row of its own, up to half a row from the picture's end."""
        rows = int(road.QUIET/road.LENGTH*len(self.pictures[0][0]))
        for part in (0, 1):
            plain = self.pictures[0][part].astype(int)
            for other in self.pictures[1:]:
                difference = abs(other[part].astype(int)-plain)
                self.assertLess(difference[:rows//2].max(), 3)
                self.assertLess(difference[-rows//2:].max(), 3)
        for colour, _ in self.pictures[1:]:
            self.assertGreater(abs(colour.astype(int)-self.pictures[0][0]).mean(), .3)

    def test_distant_lines_are_not_drawn_from_a_scar(self):
        """map2lap_markings.hlsl colours the far lines within a metre of a seam from these metres alone."""
        size = self.pictures[0][0].shape[0]
        x = np.arange(self.pictures[0][0].shape[1])/self.scale
        beside = abs((x+2.) % 4.-2.) < .9
        for metre in (1.5, 5.5, .17*16., .39*16., .79*16.):
            band = slice(int((metre-.3)/16.*size), int((metre+.3)/16.*size))
            plain = self.pictures[0][0][band][:, beside].mean()
            for colour, _ in self.pictures[1:3]:
                self.assertLess(abs(colour[band][:, beside].mean()-plain), 4.)

    def test_scars_come_one_at_a_time_between_plain_road(self):
        surface = deck()
        kinds = road.courses(surface, "song")
        middle = .5*(surface.rows[1:, 1, 2]+surface.rows[:-1, 1, 2])
        tiles = np.floor(middle/road.LENGTH)
        order = [int(kinds[tiles == t][0]) for t in np.unique(tiles)]
        for t in np.unique(tiles):
            self.assertEqual(len(set(kinds[tiles == t])), 1)
        self.assertEqual(set(order), set(range(len(road.NAMES))))
        scars = [k for k in order if k]
        self.assertFalse([1 for a, b in zip(order, order[1:]) if a and b])
        self.assertFalse([1 for a, b in zip(scars, scars[1:]) if a == b])
        # Each change of surface is another mesh to draw.
        self.assertLess(np.count_nonzero(np.diff(order)), .75*len(order))
        np.testing.assert_array_equal(kinds, road.courses(surface, "song"))

    def test_no_grass_grows_through_any_of_its_materials(self):
        """CSP's grass covers whatever this list leaves out."""
        listed = re.search(r"OCCLUDING_MATERIALS = (.*)", songredwood.CONFIG)[1].split(", ")
        materials = [road.material(kind, 2)[0] for kind in range(len(road.NAMES))]
        materials += [road.shoulder_material()[0], road.paint_material()[0], road.pit_material("music_pit_asphalt")[0]]
        for paint in materials:
            self.assertIn(paint.name, listed)

    def test_nothing_of_it_is_the_alpine_picture(self):
        images = [name for kind in range(len(road.NAMES)) for name, _ in road.material(kind, 2)[1]]
        images += [road.shoulder_material()[1][0], road.paint_material()[1][0]]
        images += [name for name, _ in road.pit_material("music_pit_asphalt")[1]]
        self.assertEqual(len(images), len(set(images)))
        self.assertFalse([name for name in images if not name.startswith("redwood_")])

    def test_the_pit_floor_wraps_and_its_boxes_stand_on_concrete(self):
        colour, normal = road.pit_floor()
        per_metre = colour.shape[1]/songalpinepaving.WIDTH
        lane, box = (colour[:, int(a*per_metre):int(b*per_metre)].astype(float) for a, b in ((2.5, 9.), (15.5, 22.)))
        self.assertGreater(box.mean(), lane.mean()+10.)
        # The slabs' joints lie on the picture's end, where their two flanks face each other.
        for image in (colour.astype(float), normal[:, int(2.5*per_metre):int(9.*per_metre)].astype(float)):
            self.assertLess(abs(image[0]-image[-1]).mean(), 1.6*abs(np.diff(image[:40], axis=0)).mean()+1.)


if __name__ == "__main__":
    unittest.main()
