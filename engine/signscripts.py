"""Sign names in other scripts than the guide signs' Latin lettering (exitsigns.lettering): Cyrillic, Greek, Japanese,
Korean and Chinese, in Noto Sans Bold cut to each script's characters (signfonts/, tools/data/build_sign_fonts.py).

These scripts have thousands of characters and a track's signs a few hundred of them, so there is no ready sheet of
letters: a mesh carries each character's number (code) in its UVs, the tile's JSON the numbers it uses (used), and the
export draws one small sheet with the whole track's characters (sheet) and moves the UVs onto it (placed). A track
without such names gets no sheet.
"""
from functools import lru_cache
import json
from pathlib import Path
import unicodedata

import numpy as np

FONTS = Path(__file__).with_name("signfonts")
SCRIPTS = ("noto", "jp", "kr", "sc", "tc")      # a code's number of the script: append only
# The same Han character is drawn differently in these countries: their own font first, then the others in SCRIPTS' order
COUNTRY = {"JP": "jp", "KR": "kr", "CN": "sc", "SG": "sc", "MY": "sc", "TW": "tc", "HK": "tc", "MO": "tc"}
LETTERS = ("bne_script_letters", "bne_script_letters_black")    # light, dark (as buildings.LETTERS)
# px of the font's em on the sheet: a 0.45 m capital on a toll station's sign is 1.3 cm a pixel, and 1024 x 1024 px hold
# about 400 Han characters
PX = 48
PAD = 4                     # px between the characters (mip levels down to 1/4 keep them apart)
SIZES = ((256, 256), (512, 256), (512, 512), (1024, 512), (1024, 1024), (2048, 1024), (2048, 2048), (4096, 2048),
         (4096, 4096))
# The UV grid of the codes: 65,536 (all of Unicode's basic plane) a script. A character takes the middle half of its cell,
# so a corner is never on the border of two cells after the shape file's 32-bit floats.
COLS, ROWS = 1024, 512


@lru_cache(maxsize=1)
def _chars():
    with open(FONTS / "chars.json", encoding="utf-8") as f:
        return {script: frozenset(text) for script, text in json.load(f).items()}


def chars(script):
    """The characters script's font has, sorted. Pure."""
    return sorted(_chars()[script])


@lru_cache(maxsize=16)
def _font(script, px=PX):
    from PIL import ImageFont
    path = FONTS / (script + (".ttf" if script == "noto" else ".otf"))
    return ImageFont.truetype(str(path), px, layout_engine=ImageFont.Layout.BASIC)


def code(script, ch):
    """The number of character ch in script's font. Pure."""
    return SCRIPTS.index(script) * 65536 + ord(ch)


def _uv(number):
    """[u0, v0, u1, v1] of a code in the grid, v up as the meshes have it. Pure."""
    col, row = number % COLS, number // COLS
    return [(col + .25) / COLS, (row + .25) / ROWS, (col + .75) / COLS, (row + .75) / ROWS]


class _Glyphs(dict):
    """character -> {"advance", "bbox", "uv"} as in sign_glyphs.json, measured when first asked for."""

    def __init__(self, script):
        super().__init__()
        self.script = script

    def __missing__(self, ch):
        font = _font(self.script)
        box = font.getbbox(ch, anchor="ls")
        got = self[ch] = {"advance": font.getlength(ch), "bbox": list(box), "uv": _uv(code(self.script, ch))}
        return got


@lru_cache(maxsize=len(SCRIPTS))
def lettering(script):
    """script's font as exitsigns.lettering gives the guide signs': {"capHeight", "glyphs"}."""
    return {"capHeight": -_font(script).getbbox("H", anchor="ls")[1], "glyphs": _Glyphs(script)}


def plain(text):
    """text with half-width kana, full-width Latin and separate accents as the usual single characters. Pure."""
    return unicodedata.normalize("NFKC", text)


def script_of(text, country=None):
    """The script whose font writes all of text (plain) in country (ISO code or None); None: the guide signs' lettering
    does, or no font has all of it. Pure."""
    import exitsigns
    latin = exitsigns.lettering()["glyphs"]
    if all(c in latin for c in text):
        return None
    own = COUNTRY.get(str(country or "").upper())
    order = ("noto",) + ((own,) if own else ()) + SCRIPTS[1:]
    return next((s for s in order if _chars()[s].issuperset(text)), None)


def used(UV, T, M, mats):
    """The sorted codes on a mesh's triangles T (material M of each, by number in mats). Pure."""
    mine = [k for k, name in enumerate(mats) if name in LETTERS]
    t = np.asarray(T)[np.isin(M, mine)] if mine and len(T) else ()
    if not len(t):
        return []
    return np.unique(_codes(np.asarray(UV, np.float64)[np.unique(t)])[0]).tolist()


def _codes(uv):
    """(code, place in the character's box 0..1 (n, 2)) of UVs in the grid. Pure."""
    at = uv * (COLS, ROWS)
    cell = np.floor(at)
    return (cell[:, 1] * COLS + cell[:, 0]).astype(np.int64), (at - cell - .25) * 2


def _packed(boxes, size):
    """{code: (x, y)} of glyph boxes {code: (w, h)} px on rows, the tall ones first, or None if size is too small. Pure."""
    x, y, row, out = PAD, PAD, 0, {}
    for number, (w, h) in sorted(boxes.items(), key=lambda b: (-b[1][1], b[0])):
        if x + w + PAD > size[0]:
            x, y, row = PAD, y + row + PAD, 0
        row = max(row, h)
        if y + row + PAD > size[1]:
            return None
        out[number] = (x, y)
        x += w + PAD
    return out


def sheet(codes):
    """(opacity image, {code: [u0, v0, u1, v1]}, v up) of the characters codes: the smallest of SIZES they fit, drawn smaller
    only where the largest is full (more than about 6,000 characters)."""
    from PIL import Image, ImageDraw
    for px in (PX, 40, 32, 24, 16):
        fonts = {k: _font(SCRIPTS[k], px) for k in {c // 65536 for c in codes}}
        box = {c: fonts[c // 65536].getbbox(chr(c % 65536), anchor="ls") for c in codes}
        boxes = {c: (r - l, b - t) for c, (l, t, r, b) in box.items()}
        found = next(((size, at) for size in SIZES if (at := _packed(boxes, size)) is not None), None)
        if found:
            break
    else:
        raise ValueError(f"{len(codes)} sign characters don't fit a sheet")
    (w, h), at = found
    image = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(image)
    places = {}
    for c, (x, y) in at.items():
        l, t, _, _ = box[c]
        draw.text((x - l, y - t), chr(c % 65536), font=fonts[c // 65536], fill=255, anchor="ls")
        places[c] = [x / w, 1 - (y + boxes[c][1]) / h, (x + boxes[c][0]) / w, 1 - y / h]
    return image, places


def placed(UV, T, places):
    """UV with the vertices of triangles T, characters in the grid, moved to their places on the sheet. Pure."""
    out = np.array(UV, np.float64)
    k = np.unique(T)
    numbers, inside = _codes(out[k])
    known, back = np.unique(numbers, return_inverse=True)
    boxes = np.array([places[n] for n in known.tolist()])[back]
    out[k] = boxes[:, :2] + inside * (boxes[:, 2:] - boxes[:, :2])
    return out
