"""Slide against a continuous wall at the Favelas curb, including the lap seam and pit lane."""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songfavelas, songpit, songscenery


def turns(p, closed):
    """Absolute changes of the horizontal contact normal, in degrees. Pure."""
    delta = np.diff(p[:, ::2], axis=0)
    if closed:
        delta = np.vstack((delta, delta[0]))
    return np.abs(np.rad2deg(np.diff(np.unwrap(np.arctan2(*delta.T)))))


def sides(rows, circuit, name):
    """Actual boundary meshes and corresponding visible curb positions. Pure."""
    pit = songpit.PitLane(rows, circuit)
    field = songfavelas.runoff(pit, songscenery.FIELD, [])
    edge = rows[:, 2]-rows[:, 1]
    curbs = songscenery.field_edges(rows[:, 1], edge, pit.width(pit.deck.distance), field)
    _, _, nodes = songscenery.scenery(rows.reshape(-1, 3), 0, circuit=circuit, pit=pit, field=field, world=name)
    for side, curb in zip(("left", "right"), curbs):
        yield next(n for n in nodes if n.name == "1WALL_music_boundary_"+side), curb


class WallCurveTest(unittest.TestCase):
    def assert_wall(self, mesh, curb, closed):
        self.assertFalse(mesh.renderable or mesh.cast_shadows)
        faces = mesh.indices.reshape(-1, 3)
        front, back = np.split(faces, 2)
        np.testing.assert_array_equal(front, back[:, ::-1])
        foot, top = mesh.vertices["pos"].reshape(-1, 2, 3).astype(float).transpose(1, 0, 2)
        np.testing.assert_allclose(top-foot, np.broadcast_to([0, 6.4, 0], foot.shape), atol=.0001)
        p = foot + [0., .4, 0.]
        if closed:
            np.testing.assert_array_equal(p[0], p[-1])
        else:
            np.testing.assert_allclose(p[[0, -1]], curb[[0, -1]], atol=.0002)
        self.assertLess(turns(p, closed).max(), 1.15)
        self.assertGreater(np.linalg.norm(np.diff(p, axis=0), axis=1).min(), .15)
        # Compare with actual straight curb faces, including where the grade reverses.
        start, step = curb[:-1], np.diff(curb, axis=0)
        for part in np.array_split(p, 32):
            delta = part[:, None]-start
            t = np.clip((delta*step).sum(axis=2)/(step**2).sum(axis=1), 0, 1)
            error = np.linalg.norm(delta-t[:, :, None]*step, axis=2)
            self.assertLess(error.min(axis=1).max(), .036)

    def test_rounds_pit_mouth_but_preserves_the_end_caps_and_other_designs(self):
        d = np.arange(0., 1201., 2.)
        c = np.stack((0*d, .08*d, -d), axis=1)
        edge = np.array([4., .1, 0.])
        rows = np.stack((c-edge, c, c+edge), axis=1)
        for mesh, curb in sides(rows, False, "favelas"):
            self.assert_wall(mesh, curb, False)
        for mesh, curb in sides(rows, False, "morocco"):
            np.testing.assert_allclose(mesh.vertices["pos"][::2]+[0., .4, 0.], curb, atol=.0002)

    def test_lap_seam_on_a_tight_bend_does_not_add_a_normal_jump(self):
        # A bend with a two-metre sample pitch. Exercise the wall directly to keep the separate
        # pit flare out of the bend, since the pit on a real track has a straight approach.
        t = np.linspace(0, 2*np.pi, 111)
        c = np.column_stack((35*np.cos(t), 1.4*np.sin(t), 35*np.sin(t)))
        e = np.column_stack((4*np.cos(t), .05*np.sin(t), 4*np.sin(t)))
        c[-1], e[-1] = c[0], e[0]
        rows = np.stack((c-e, c, c+e), axis=1)
        curbs = songscenery.field_edges(c, e, 0., .36)
        _, _, nodes = songscenery.scenery(rows.reshape(-1, 3), 0, circuit=True, field=.36, world="favelas")
        for side, curb in zip(("left", "right"), curbs):
            self.assert_wall(next(n for n in nodes if n.name == "1WALL_music_boundary_"+side), curb, True)


if __name__ == "__main__":
    unittest.main()
