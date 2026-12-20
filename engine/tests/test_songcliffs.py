"""Steep fitted rock in the four installed planetary landscapes."""
from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songmars

WORLDS = ("desert", "lava", "ice", "alien")


class PlanetCliffsTest(unittest.TestCase):
    def test_ridges_leave_open_views_and_keep_both_legs_of_a_pass_clear(self):
        from track import songcliffs
        x, z = np.arange(-600., 1001., 10.), np.arange(0., 3001., 10.)
        distance = np.minimum(abs(x), abs(x-400.))+0.*z[:, None]
        fields = []
        for world in WORLDS:
            y = songcliffs.relief(x, z, distance, "pass", world)
            self.assertTrue(np.all(y[distance <= 70.] == 0))
            self.assertGreater(y.max(), 65.)
            flank = y[(distance > 120.) & (distance < 320.)]
            self.assertGreater(np.mean(flank < 5.), .12)
            self.assertGreater(np.mean(flank > 35.), .08)
            np.testing.assert_array_equal(y, songcliffs.relief(x, z, distance, "pass", world))
            self.assertFalse(any(np.array_equal(y, other) for other in fields))
            fields.append(y)

    def test_new_circuit_builds_carved_walls_in_the_planets_own_material(self):
        from test_songmars import course
        pit, sides = course()
        for world in WORLDS:
            with self.subTest(world=world):
                phases = []
                paint, textures, nodes = songmars.scenery(pit, *sides, 12, "first", world, plan={"step": phases.append})
                self.assertEqual(phases, ["song_cliffs"])
                prefix = "nocol_"+("mars" if world == "desert" else world)+"_cliff"
                walls = [n for n in nodes if n.name.startswith(prefix)]
                self.assertTrue(walls)
                for n in walls:
                    mat = paint[n.material-12]
                    self.assertEqual(mat.name, "music_"+world+"_cliff")
                    self.assertTrue(all(name in dict(textures) for _, _, name in mat.maps))
                    self.assertLessEqual(len(n.vertices), 65535)
                    self.assertTrue(np.isfinite(n.vertices["normal"]).all())
                    self.assertTrue(np.isfinite(n.vertices["uv"]).all())
                    self.assertEqual(n.cast_shadows, 0)
                v = np.concatenate([n.vertices for n in walls])
                self.assertGreater(np.ptp(v["pos"][:, 1]), 70.)
                self.assertGreater(np.ptp(v["uv"][:, 1]), 1.)


if __name__ == "__main__":
    unittest.main()
