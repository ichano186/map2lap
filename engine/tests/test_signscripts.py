"""Signs in Cyrillic, Greek, Japanese, Korean and Chinese: the font of a name, and the track's own small letter sheet."""
import io
from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "engine"), str(ROOT / "src")]
import buildings as bld
import signscripts as ss
import townsigns
from buildings import mesh
from track import make_obj, obj_to_kn5

NAMES = {"湯河原パークウェイ": ("JP", "jp"), "서울톨게이트": ("KR", "kr"), "北京收费站": ("CN", "sc"), "臺北收費站": ("TW", "tc"),
         "Продукты": ("RU", "noto"), "Διόδια Αθηνών": ("GR", "noto")}


def lettered(text, country, dark=0):
    """A building mesh with only text on it."""
    out = mesh.Mesh()
    mesh._lettering(out, text, np.array([0., 0.]), np.array([1., 0.]), np.array([0., -1.]), 2., 1., 30.,
                    bld._Looks(.5)[f"letters|{dark}"], country)
    P, UV, T, M, C = out.arrays()
    return P, UV, T, M, list(bld.MATERIALS), C


class ScriptTest(unittest.TestCase):
    def test_every_script_is_written_in_its_own_font(self):
        for text, (country, script) in NAMES.items():
            with self.subTest(text=text):
                self.assertEqual(bld.sign_text(text, country), text)
                self.assertEqual(ss.script_of(text, country), script)

    def test_latin_names_keep_the_guide_signs_letters(self):
        for text in ("Yugawara Parkway", "Hôtel Untere Hütte"):
            self.assertIsNone(ss.script_of(text, "JP"))
        self.assertEqual(bld.sign_text("Café Šoštanj", "SI"), "Café Sostanj")

    def test_han_characters_take_the_countrys_forms(self):
        self.assertEqual([ss.script_of("中山", c) for c in ("JP", "CN", "TW", "HK", None)], ["jp", "sc", "tc", "tc", "jp"])
        self.assertEqual(ss.script_of("龙华", "JP"), "sc", "simplified characters the Japanese font hasn't got")

    def test_mixed_and_half_width_names(self):
        self.assertEqual(bld.sign_text("ENEOS 湯河原", "JP"), "ENEOS 湯河原")
        self.assertEqual(bld.sign_text("ﾛｰｿﾝ", "JP"), "ローソン")

    def test_a_name_no_font_has_gets_no_sign(self):
        for text in ("ด่านเก็บเงิน", "محطة"):
            self.assertIsNone(bld.sign_text(text, "TH"))

    def test_town_sign_names(self):
        self.assertEqual(townsigns.sign_lines("長和町", "JP"), ("長和町",))
        m = townsigns._Mesh((0., 0., 0.))
        import exitsigns
        townsigns.sign_mesh(m, exitsigns.lettering(), 0., 0., 10., 1., 0., ("長和町",), country="JP")
        P, T, UV, mats, M = m.arrays()
        mine = M == mats.index(ss.LETTERS[1])
        self.assertEqual(int(mine.sum()), 2 * 2 * 3, "three characters on both faces")
        self.assertEqual(ss.used(UV, T, M, mats), sorted(ss.code("jp", c) for c in "長和町"))


class SheetTest(unittest.TestCase):
    def test_the_sheet_holds_only_the_tracks_characters_and_is_small(self):
        codes = sorted({ss.code("jp", c) for c in "湯河原パークウェイ"})
        image, places = ss.sheet(codes)
        self.assertEqual(sorted(places), codes)
        self.assertLessEqual(max(image.size), 256)
        many = [ss.code("jp", c) for c in ss.chars("jp")[500:850]]
        self.assertLessEqual(ss.sheet(many)[0].size, (1024, 1024))

    def test_every_character_of_every_font_fits_the_largest_sheet(self):
        codes = [ss.code("tc", c) for c in ss.chars("tc")]
        image, places = ss.sheet(codes)
        self.assertLessEqual(max(image.size), 4096)
        self.assertEqual(len(places), len(codes))

    def test_the_letters_in_the_kn5_show_their_own_glyph(self):
        """The whole way of a letter: mesh, shape file, OBJ UVs, kn5 UVs, compressed sheet."""
        for text, (country, script) in NAMES.items():
            with self.subTest(text=text), tempfile.TemporaryDirectory() as folder:
                P, UV, T, M, mats, C = lettered(text, country)
                codes = ss.used(UV, T, M, mats)
                self.assertEqual(codes, sorted({ss.code(script, c) for c in text if c != " "}))
                shape = str(Path(folder, "bld.cdae"))
                bld.write(shape, (P, UV, T, M, mats, C))
                make_obj.write_letters(folder, str(Path(folder, "track.mtl")), codes)
                mtl = obj_to_kn5.read_mtl(str(Path(folder, "track.mtl")))
                self.assertEqual(set(mtl), set(ss.LETTERS))
                self.assertEqual(len(set(mtl.values())), 1, "light and dark letters share one sheet")
                alpha = np.asarray(Image.open(mtl[ss.LETTERS[0]]).convert("RGBA"))[:, :, 3]
                places = make_obj.read_letters(folder)
                name, p, uv, t, _ = next(x for x in make_obj.shape_parts(shape, (0, 0, 0)) if x[0] == ss.LETTERS[0])
                uv = ss.placed(uv, t, places)
                v = obj_to_kn5.mesh_nodes("nocol_sign", 0, False, p, uv, t)[0].vertices
                first = next(c for c in text)
                left = v["pos"][:, 0].min()
                quad = v[np.abs(v["pos"][:, 0] - left) < 1e-4]["uv"][:, 0].min()
                u0, v0, u1, v1 = places[ss.code(script, first)]
                self.assertAlmostEqual(float(quad), u0, 3)
                w, h = alpha.shape[1], alpha.shape[0]
                got = alpha[round((1 - v1) * h):round((1 - v0) * h), round(u0 * w):round(u1 * w)]
                self.assertGreater((got > 128).mean(), .15)
                self.assertTrue((got[0] > 60).any() and (got[-1] > 60).any(), "the glyph fills its place")
                lo, hi = v["uv"].min(0) % 1, v["uv"].max(0) % 1
                self.assertGreater(hi[1], lo[1])

    def test_a_track_without_them_gets_no_sheet(self):
        with tempfile.TemporaryDirectory() as folder:
            mtl = Path(folder, "track.mtl")
            mtl.write_text("")
            make_obj.write_letters(folder, str(mtl), [])
            self.assertEqual(mtl.read_text(), "")
            self.assertEqual(make_obj.read_letters(folder), {})

    def test_dark_letters_are_dark_by_their_light_values(self):
        light, dark = (obj_to_kn5.light_values(m) for m in ss.LETTERS)
        self.assertLess(dark["ksAmbient"] + dark["ksDiffuse"], .2 * (light["ksAmbient"] + light["ksDiffuse"]))
        for m in ss.LETTERS:
            self.assertEqual(obj_to_kn5.SHADERS[m], ("ksPerPixelAT", 1))
            self.assertEqual(obj_to_kn5.ALPHA_REF[m], .5)


if __name__ == "__main__":
    unittest.main()
