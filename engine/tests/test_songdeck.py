"""The driving surface has its own pitch, independent of the scenery and the AI guide."""
from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]/"src"))
from track import obj_to_kn5, songdeck, songline, songtrack


def deck(distance, height, bank):
    """Three source points and their lane atlas coordinates per guide row. Pure."""
    d = np.asarray(distance, float)
    centre = np.column_stack((d*0, height, -d))
    right = np.column_stack((5+0*d, 5*bank, d*0))
    return songtrack._deck(d, centre, right, None, texture_length=16., circuit=True)[:2]


def sample(d, h, bank):
    """Real exported row layout for a ten-metre-wide straight in plan. Pure."""
    pos, uv, faces = songtrack._race_surface(*deck(d, h, bank))
    return pos.reshape(-1, 17, 3), uv.reshape(-1, 17, 2), faces


class SongDeckTest(unittest.TestCase):
    def test_curved_lane_atlas_retains_the_divider_and_pitch_between_guide_rows(self):
        d = np.arange(0., 20., 2.)
        radial = np.column_stack((np.cos(d/30.), d*0, -np.sin(d/30.)))
        points, uv, _ = songtrack._deck(d, radial*30, radial*14, None, circuit=True)
        uv[:, 0] = songtrack.panel_u(np.full(len(d), 7.), 6, 8).ravel()
        deck = songdeck.Deck(points, uv, atlas_width=32.)
        pos, atlas, _ = deck.sample()
        grid = pos.reshape(-1, 17, 3)
        u = atlas.reshape(-1, 17, 2)[:, :, 0]
        np.testing.assert_allclose(32*(u[:, -1]-u[:, 0]), np.linalg.norm(grid[:, -1]-grid[:, 0], axis=1))
        np.testing.assert_allclose(u[:, 8], uv[1, 0])

    def test_circuit_meets_itself_with_a_continuous_normal_and_a_fresh_texture_tile(self):
        d = np.linspace(0., 2*np.pi*40., 129)
        radial = np.column_stack((np.cos(d/40.), d*0, -np.sin(d/40.)))
        radial[-1] = radial[0]
        centre = radial*40
        centre[:, 1] = 4.*(1-radial[:, 0])
        points, uv, _ = songtrack._deck(d, centre, radial*5, None, circuit=True)
        nodes = songdeck.mesh_nodes(songdeck.Deck(points, uv))
        start, end = nodes[0].vertices[:17], nodes[-1].vertices[-17:]
        for key in ("pos", "normal", "tangent"):
            np.testing.assert_array_equal(start[key], end[key])
        self.assertTrue(np.all(start["uv"][:, 1] > end["uv"][:, 1]))

    def test_packed_kn5_preserves_seam_normals_uvs_and_row_order(self):
        d = np.arange(0., 1301., 2.)
        guide, uv = deck(d, np.sin(d/90)*6., .09*np.sin(d/39))
        road = songdeck.Deck(guide, uv)
        nodes = songdeck.mesh_nodes(road)
        pos, atlas, faces = road.sample()
        self.assertEqual(len(nodes), int(np.ceil((len(pos)//17-1)/(65535//32))))
        self.assertEqual(sum(len(m.indices) for m in nodes), faces.size)
        for i, node in enumerate(nodes):
            self.assertLessEqual(len(node.vertices), 65535)
            self.assertLessEqual(len(node.indices)//3, 65535)
            self.assertEqual(len(node.indices) % (32*3), 0)
            self.assertLess(int(node.indices.max()), len(node.vertices))
            self.assertEqual(len(node.vertices) % 17, 0)
            if i:
                np.testing.assert_array_equal(nodes[i-1].vertices[-17:], node.vertices[:17])
        packed = np.concatenate([m.vertices[17 if i else 0:] for i, m in enumerate(nodes)])
        np.testing.assert_array_equal(packed["pos"], pos.astype("f"))
        np.testing.assert_array_equal(packed["uv"], (atlas*[1.,-1.]).astype("f"))
        np.testing.assert_allclose(np.linalg.norm(packed["normal"], axis=1), 1., atol=1e-6)
        np.testing.assert_allclose((packed["normal"]*packed["tangent"]).sum(axis=1), 0., atol=1e-6)

    def test_constant_grade_and_long_start_use_quarter_metre_pitch(self):
        d = np.array([-800., 0., 2., 4., 5.65, 165.65])
        points, uv, faces = sample(d, .18*d, d*0)
        s = -points[:, 8, 2]
        self.assertEqual(len(s), 1+sum(np.ceil(np.hypot(np.diff(d), .18*np.diff(d))/.25)))
        self.assertLessEqual(np.linalg.norm(np.diff(points[:, 8], axis=0), axis=1).max(), .250001)
        self.assertGreater(np.diff(s).min(), .20)
        self.assertEqual(faces.shape, (32*(len(s)-1), 3))
        np.testing.assert_allclose(points[:, 8, 1], .18*s, atol=1e-10)
        np.testing.assert_allclose(points[0, :, 0], np.linspace(-5., 5., 17))
        np.testing.assert_allclose(uv[:, 8, 1], s/16.)
        np.testing.assert_allclose(uv[0, :, 0], np.linspace(0., 1., 17))
        self.assertTrue((obj_to_kn5.face_normals(points.reshape(-1, 3), faces)[:, 1] > 0).all())

    def test_crest_and_dip_follow_the_curve_between_source_rows(self):
        d = np.arange(-8., 10., 2.)
        for sign in (-1, 1):
            with self.subTest(sign=sign):
                points, _, _ = sample(d, sign*d**2/1200, d*0)
                s = -points[:, 8, 2]
                self.assertLessEqual(np.diff(s).max(), .100001)
                # Extra points on the old chords would still have a sharp kink at the summit.
                inside = abs(s) <= 6.
                np.testing.assert_allclose(points[inside, 8, 1], sign*s[inside]**2/1200, atol=1e-9)
                # The two original shoulder segments still meet the outside edge without gaps.
                for col in (0, -1):
                    np.testing.assert_allclose(points[:, col, 1], np.interp(s, d, sign*d**2/1200), atol=1e-9)

    def test_only_the_changing_cross_slope_uses_the_short_pitch(self):
        d = np.arange(0., 30., 2.)
        bank = np.clip(d-8., 0., 8.)*.002
        rows, _, faces = sample(d, 0*d, bank)
        s = -rows[:, 8, 2]
        steps = np.diff(s)
        self.assertLessEqual(steps[(s[:-1]>=8)&(s[:-1]<16)].max(), .100001)
        np.testing.assert_allclose(steps[s[:-1]<4], .25)
        np.testing.assert_allclose(steps[s[:-1]>22], .25)
        np.testing.assert_allclose(rows[:, -1, 1], np.interp(s, d, 5*bank), atol=1e-9)
        # A tyre crossing a 62.5 cm strip on the part with constant roll rate.
        xy = rows.reshape(-1, 3)[faces[::2, 1:]].mean(axis=1)
        xy = xy[(-xy[:, 2]>10)&(-xy[:, 2]<14)]
        error = xy[:, 1] - xy[:, 0]*(-xy[:, 2]-8)*.002
        self.assertLess(np.max(abs(error)), .000032)

    def test_legacy_eight_strip_kn5_split_reconstructs_the_original_deck(self):
        d = np.arange(0., 20., 2.)
        xyz, _ = deck(d, d*.035, d*0)
        guide = xyz.reshape(-1, 3, 3)
        t = np.linspace(0., 1., 9)[None, :, None]
        pos = (guide[:, :1]*(1-t)+guide[:, 2:]*t).reshape(-1, 3)
        offsets = np.arange(len(d)-1)[:,None]*9+np.arange(8)
        faces = (offsets[...,None]+[0,1,9,1,10,9]).reshape(-1,3)
        meshes = {"1ROAD_deck_music/0": (None, pos, None, faces[:13]),
                  "1ROAD_deck_music_1/1": (None, pos, None, faces[13:])}
        np.testing.assert_allclose(songline._deck(meshes), guide)
        # Two short eight-strip panels have the same triangle count as a
        # single new panel. The transverse edges tell them apart.
        meshes["1ROAD_deck_music_1/1"] = None, pos, None, faces[13:32]
        np.testing.assert_allclose(songline._deck(meshes), guide[:3])

    def test_sparse_route_guide_survives_split_meshes_and_both_extra_straights(self):
        d = np.r_[-800., np.arange(0., 40., 1.98), 200.]
        guide, uv = deck(d, np.clip(d, 1, 21)**2/1200, np.clip(d, 1, 21)*.002)
        pos, _, faces = songtrack._race_surface(guide, uv)
        meshes = {}
        for i, patch in enumerate(np.split(faces, [5, 9145, 80013])):
            used, idx = np.unique(patch.ravel(), return_inverse=True)
            name = "1ROAD_deck_music" + (f"_{i}" if i else "")
            meshes[name+"/0"] = (None, pos[used].astype("f"), None, idx.reshape(-1, 3))
        rows = songline._deck(meshes)
        np.testing.assert_array_equal(rows, pos.reshape(-1, 17, 3)[:, [0, 8, 16]].astype("f"))
        path = np.round(guide.reshape(-1,3,3)[1:-1,1][:,[0,2]], 3)
        ids = songline._guide_indices(rows, path, False)
        np.testing.assert_array_equal(rows[ids], guide.reshape(-1,3,3).astype("f"))
        self.assertIsNone(songline._guide_indices(rows, path+[.5,0.], False))

    def test_rounding_ten_centimetre_rows_cannot_shift_the_guide_over_a_long_route(self):
        # A diagonal straight far from the origin makes float32 rounding on
        # the two shoulder chords add up to more than a road panel.
        d = np.arange(-8000, 301601)*.1
        along = np.array([np.cos(.77), 0., -np.sin(.77)])
        right = np.array([-along[2], 0., along[0]])
        centre = d[:, None]*along
        rows = (centre[:, None] + np.array([-6., 0., 6.])[None, :, None]*right).astype("f")
        authored = np.arange(8000, 308001, 20)
        path = np.round(centre[authored][:, [0, 2]], 3)
        indices = songline._guide_indices(rows, path, False)
        np.testing.assert_array_equal(indices, np.r_[0, authored, len(d)-1])


if __name__ == "__main__":
    unittest.main()
