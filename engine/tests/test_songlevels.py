import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT/"src"), str(ROOT/"engine")]
from track import kn5, songalpine, songalpinepit, songplaces


def ball(radius, rings=40):
    """A finely divided sphere: (positions, normals, uv, triangles). Pure."""
    a, b = np.meshgrid(np.linspace(0., np.pi, rings+1), np.linspace(0., 2*np.pi, rings+1), indexing="ij")
    n = np.stack((np.sin(a)*np.cos(b), np.cos(a), np.sin(a)*np.sin(b)), axis=-1).reshape(-1, 3)
    i = (np.arange(rings)[:, None]*(rings+1)+np.arange(rings)).ravel()
    t = np.concatenate((np.stack((i, i+1, i+rings+1), 1), np.stack((i+1, i+rings+2, i+rings+1), 1)))
    return n*radius, n, np.stack((b.ravel(), a.ravel()), 1)/np.pi, t


class LevelsTest(unittest.TestCase):
    def build(self, ext):
        root = kn5.Node(1, "wood", 1, matrix=tuple(np.eye(4).ravel()))
        box = np.array([[0., 0., 0.], [1., 0., 0.], [0., 1., 0.]]), np.tile([0., 0., 1.], (3, 1)), np.zeros((3, 2)), np.array([[0, 1, 2]])
        for role, key, (p, n, uv, t) in (("rock", "stone", ball(5.)), ("rock", "moss", box), ("rockbig", "stone", ball(30.)), ("sign", "tin", box)):
            root.children += songalpinepit._mesh(f"nocol_wood_{role}_{key}", 0, p, uv, t, n)
        rows = [[role, 0., 0., z, 1., 0., 0., 0., 1., 0., 0., 0., 1.] for role, z in (("rock", 1.), ("rockbig", 2.), ("sign", 3.), ("rock", 4.))]
        songplaces.write(ext, "wood", [], [songalpine._material("m", "m.png")], root, rows)
        return rows

    def test_a_fine_model_gets_a_simple_copy_that_shows_from_a_distance_its_size_decides(self):
        with tempfile.TemporaryDirectory() as temp:
            ext = Path(temp)
            before = self.build(ext)
            triangles, bounds = {}, {}
            for mesh in kn5.walk_meshes(kn5.read(ext/"map2lap_wood.kn5")["root"]):
                triangles[mesh.name] = len(mesh.indices)//3
                bounds[mesh.name] = np.ptp(mesh.vertices["pos"], axis=0)
            rows = json.loads((ext/"map2lap_wood.json").read_text())
            self.assertTrue((ext/"map2lap_places.lua").is_file())
        stone, copy = (next(k for k in triangles if k.startswith(f"nocol_wood_{r}_stone")) for r in ("rock", "rocklod"))
        self.assertLess(triangles[copy], .4*triangles[stone])
        np.testing.assert_allclose(bounds[copy], bounds[stone], rtol=.06)
        # A copy wears all of the model's materials, also those that could not get simpler.
        self.assertTrue(any(k.startswith("nocol_wood_rocklod_moss") for k in triangles))
        self.assertFalse(any("signlod" in k for k in triangles), "nothing to gain from a triangle")
        small, big, sign, again = rows
        self.assertEqual([len(r) for r in rows], [14, 14, 13, 14])
        self.assertEqual(small[13], again[13])
        self.assertGreaterEqual(small[13], songplaces.NEAREST)
        self.assertGreater(big[13], small[13])
        self.assertEqual([len(r) for r in before], [13]*4, "the caller keeps its rows")


class DeviationTest(unittest.TestCase):
    def test_the_deviation_is_the_way_from_the_old_corners_to_the_new_surface(self):
        square = np.array([[0., 0., 0.], [10., 0., 0.], [10., 0., 10.], [0., 0., 10.]])
        faces = np.array([[0, 1, 2], [0, 2, 3]])
        # Above a face, beside an edge, beyond a corner, on the surface.
        for point, metres in (([5., .4, 4.], .4), ([5., 0., -.3], .3), ([10.3, .4, 10.], .5), ([2., 0., 7.], 0.)):
            self.assertAlmostEqual(songplaces.deviation(np.array([point]), square, faces), metres, places=6)

    def test_a_lost_piece_counts_with_its_own_size(self):
        corners = np.array([[0., 0., 0.], [10., 0., 0.], [0., 0., 10.], [0., 50., 0.], [.5, 50., 0.], [0., 50.2, 0.]])
        sizes = songplaces.pieces(corners, np.array([[0, 1, 2], [3, 4, 5]]))
        np.testing.assert_allclose(sizes, [10.]*3+[.5]*3)
        self.assertAlmostEqual(songplaces.deviation(corners, corners, np.array([[0, 1, 2]]), sizes), .5)


if __name__ == "__main__":
    unittest.main()
