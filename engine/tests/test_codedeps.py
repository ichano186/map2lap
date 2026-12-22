"""Which code a texture depends on: everything its function can reach, and nothing else."""
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/"src"))
from track import codedeps  # noqa: E402

PAINT = '''"""Paints."""
from functools import lru_cache
import numpy as np
from . import tools
from .tools import blur as soft
from track import houses
GREY = 3
TINTS = {}
TINTS["red"] = GREY
LIGHT = 1
DARK = 2
SIZE: int = 5
if LIGHT:
    def chosen(): return SIZE


def asphalt(size):
    """The road."""
    return soft(np.ones(size)*GREY)+tools.grain(TINTS)


@lru_cache
def pick():
    return chosen


def village():
    from track import kit
    return getattr(kit, "door"), houses.PLACES


class Sheet:
    def draw(self):
        return DARK


def sheet():
    return Sheet()
'''
FILES = {"track/__init__.py": "", "track/paint.py": PAINT, "track/houses.py": "PLACES = 1\nOTHER = 2\n",
         "track/tools.py": "WIDE = 2\n\n\ndef blur(a):\n    return a*WIDE\n\n\ndef grain(t):\n    return t\n\n\ndef unused():\n    pass\n",
         "track/kit.py": "door = 1\nroof = 2\n"}


class CodeDepsTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for name, text in FILES.items():
            (self.root/name).parent.mkdir(exist_ok=True)
            (self.root/name).write_text(text)
        self.code = codedeps.Code(self.root, ("track",))

    def reach(self, name):
        return {f"{module[6:]}.{inner}" for module, inner in self.code.reach("track.paint", name)}

    def test_functions_and_constants_are_followed_into_other_modules(self):
        # The line that fills TINTS counts for it, and so does what that line mentions.
        self.assertEqual(self.reach("asphalt"), {"paint.asphalt", "paint.GREY", "paint.TINTS", "tools.blur", "tools.WIDE", "tools.grain"})

    def test_a_class_counts_with_its_methods(self):
        self.assertEqual(self.reach("sheet"), {"paint.sheet", "paint.Sheet", "paint.DARK"})

    def test_a_module_handed_on_counts_whole(self):
        self.assertEqual(self.reach("village"), {"paint.village", "houses.PLACES", "kit.door", "kit.roof"})

    def test_a_function_made_under_a_condition_is_found(self):
        self.assertEqual(self.reach("pick"), {"paint.pick", "paint.chosen", "paint.LIGHT", "paint.SIZE"})

    def test_comments_do_not_change_the_source_and_code_does(self):
        def source(text):
            (self.root/"track/tools.py").write_text(text)
            return codedeps.Code(self.root, ("track",)).source("track.tools", "blur")
        first = source(FILES["track/tools.py"])
        self.assertEqual(source("# moved\n\n"+FILES["track/tools.py"].replace("a*WIDE", "a * WIDE  # wide")), first)
        self.assertNotEqual(source(FILES["track/tools.py"].replace("a*WIDE", "a+WIDE")), first)

    def test_a_file_edited_later_is_noticed(self):
        self.assertEqual(self.code.changed(), set())
        (self.root/"track/tools.py").write_text("WIDE = 333")
        (self.root/"track/kit.py").unlink()
        self.assertEqual(self.code.changed(), {"track.tools", "track.kit"})


if __name__ == "__main__":
    unittest.main()
