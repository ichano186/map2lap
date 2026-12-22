"""build_sign_fonts.py: the fonts of the signs whose names the guide signs' lettering (build_sign_glyphs.py) can't write:
Cyrillic, Greek, Japanese, Korean and Chinese, cut out of Noto Sans Bold and Noto Sans CJK Bold (SIL Open Font License).

    python3 tools/data/build_sign_fonts.py          # needs fontTools and the Noto fonts (--noto, --cjk: where they are)

Writes engine/signfonts/<script>.otf / .ttf, each with only the characters of its script (SCRIPTS), and chars.json, those
characters (engine/signscripts.py). Users need neither fontTools nor the Noto fonts.
"""
import argparse
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "engine" / "signfonts"
NOTO = "/usr/share/fonts/noto/NotoSans-Bold.ttf"
CJK = "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc"


def _codec(name):
    """The printable characters of a two-byte national character set, by Python's codec for it. Pure."""
    out = set()
    for a in range(0x81, 0xff):
        for b in range(0x40, 0xff):
            try:
                c = bytes((a, b)).decode(name)
            except UnicodeDecodeError:
                continue
            if len(c) == 1 and c.isprintable():
                out.add(c)
    return out


def _span(*ranges):
    return {chr(c) for a, b in ranges for c in range(a, b + 1) if chr(c).isprintable()}


def scripts():
    """{script: (face of the CJK collection or None for Noto Sans, its characters)}: the national sets hold the characters
    names are written with there (JIS X 0208, all Hangul syllables, GB 2312, Big5), each with the basic Latin ones beside
    them in a name ("ENEOS 湯河原")."""
    latin = _span((0x20, 0x7e))
    return {
        # Latin with every accent, Greek, Cyrillic
        "noto": (None, latin | _span((0xa1, 0x24f), (0x370, 0x3ff), (0x400, 0x52f), (0x1e00, 0x1eff), (0x2010, 0x2026),
                                     (0x2116, 0x2116))),
        "jp": (0, latin | _codec("euc_jp")),
        "kr": (1, latin | _span((0xac00, 0xd7a3))),
        "sc": (2, latin | _codec("gb2312")),
        "tc": (3, latin | _codec("big5")),
    }


def main():
    from fontTools import subset
    from fontTools.ttLib import TTFont
    ap = argparse.ArgumentParser(description="the fonts of the signs in other scripts")
    ap.add_argument("--noto", default=NOTO)
    ap.add_argument("--cjk", default=CJK)
    a = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    have = {}
    for name, (face, chars) in scripts().items():
        font = TTFont(a.noto) if face is None else TTFont(a.cjk, fontNumber=face)
        have[name] = "".join(sorted(c for c in chars if ord(c) in font.getBestCmap()))
        cut = subset.Subsetter(subset.Options(layout_features=[], hinting=False, notdef_outline=True))
        cut.populate(text=have[name])
        cut.subset(font)
        path = OUT / f"{name}.{'ttf' if face is None else 'otf'}"
        font["head"].modified = font["head"].created        # (the same input gives the same bytes)
        font.recalcTimestamp = False
        font.save(path)
        print(f"{path.name}: {len(have[name])} characters, {path.stat().st_size / 1e6:.1f} MB")
    (OUT / "chars.json").write_text(json.dumps(have, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
