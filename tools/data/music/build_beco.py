"""Rebuild the packed Rio street kit with project Python [--preview DIR] from the repository root.

The gallery is in Blender metres. X runs along the pavement, Y points out to the road
and Z up. Export strips gallery translations, retaining each module's own pavement origin.
"""

import subprocess
import sys
import tempfile
from math import cos, pi, sin, tau
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / "assets"
CELL = 256
COLOURS = {
    "tyre": "23232a",
    "metal": "86898a",
    "silver": "dadfda",
    "rubber": "313339",
    "ink": "131621",
    "amber": "ff912c",
    "lens": "fdf3c4",
    "tail": "dc2530",
    "concrete": "9e978a",
    "stain": "746c60",
    "teal": "167577",
    "cream": "e6deb9",
    "wood": "a86a38",
    "rust": "8e4835",
    "sand": "dfba86",
    "zinc": "73818a",
    "red": "d03137",
    "green": "1a9f66",
    "blue": "15599c",
    "gold": "ffb722",
    "white": "f4f3e8",
    "navy": "223552",
    "black": "20202a",
    "lime": "88ae40",
    "orange": "ee7826",
    "bottle": "1f5436",
    "pink": "df3c77",
    "banana": "ffdf47",
    "glass": "83a2a3",
    "emerald": "177456",
}
# All words and brands are original. A second row is a separate, smaller line of lettering.
SIGNS = {
    "oficina": ("OFICINA", "DO MORRO", "#243c67", "#fff3c1"),
    "service": ("PNEUS", "E FREIOS", "#f7c14d", "#a42322"),
    "tool": ("TROCA", "DE ÓLEO", "#b43127", "#fff6e3"),
    "shop": ("LANCHES", "DA VILA", "#e95725", "#fffabe"),
    "coco": ("ÁGUA", "DE COCO", "#13743e", "#ffed82"),
    "fruits": ("FRUTAS", "DA FEIRA", "#348445", "#fff5c3"),
    "ice": ("GELO", "", "#e7f2eb", "#034085"),
    "cafe": ("BOTECO", "DO ZÉ", "#c83124", "#f7d335"),
    "today": ("HOJE", "PF 16,90", "#242c25", "#eeeacb"),
    "menu": ("AÇAÍ", "GELADO", "#722454", "#ffdf74"),
    "prices": ("MANGA", "4,99 kg", "#fccf37", "#db2728"),
    "danger": ("PERIGO", "ALTA TENSÃO", "#ffd246", "#191a20"),
    "bar": ("BEBIDAS", "", "#f2c835", "#992625"),
}
ART = (
    "hazard",
    "check",
    "graph",
    "graffiti",
    "palm",
    "rib",
    "brick",
    "tools",
    "carrel",
    "can",
    "leaf",
    "croton",
)
TILES = list(COLOURS) + list(SIGNS) + list(ART) + ["fuel"]


def slot(tile):
    """Reserve the bottom-right 4×2 cells for the mural. Pure."""
    i = TILES.index(tile)
    return i if i < 52 else i + 4


def sign(image, words, rng):
    """Two painted lines with a drop shadow and the small tilt of a signwriter's brush."""
    from PIL import Image, ImageDraw, ImageFont

    first, second, base, face = words
    pen = ImageDraw.Draw(image)
    pen.rectangle((0, 0, CELL, CELL), base)
    pen.rounded_rectangle((12, 12, 243, 243), 12, outline=face, width=3)
    font = ImageFont.truetype(
        str(
            ASSETS
            / "fonts"
            / (
                "LiberationSans-Bold.ttf"
                if first in ("HOJE", "ÁGUA", "MANGA")
                else "ArchivoBlack-Regular.ttf"
            )
        ),
        87,
    )
    for i, line in enumerate((first, second)):
        if not line:
            continue
        shape = Image.new("L", (1000, 150))
        draw = ImageDraw.Draw(shape)
        draw.text((10, 4), line, font=font, fill=255, anchor="lt")
        h = (98, 79)[i] if second else 168
        shape = shape.crop(shape.getbbox()).resize((203, h))
        y = (32, 148)[i] if second else 44
        shape = shape.rotate(rng.uniform(-2, 2), resample=Image.Resampling.BICUBIC)
        image.paste("#332227", (31, y + 5, 234, y + 5 + h), shape)
        image.paste(face, (26, y, 229, y + h), shape)


def paint(image, key, rng):
    """Local signwork, mural and tricolour ribbons on the metal and concrete panels."""
    from PIL import ImageDraw, ImageFont

    p = ImageDraw.Draw(image)
    if key in SIGNS:
        sign(image, SIGNS[key], rng)
    elif key == "hazard":
        p.rectangle((0, 0, 256, 256), "#d8a726")
        for i in range(-256, 257, 64):
            p.polygon([(i, 0), (i + 32, 0), (i + 288, 256), (i + 256, 256)], "#252b36")
    elif key == "check":
        for i in range(8):
            for j in range(8):
                p.rectangle((32 * i, 32 * j, 32 * i + 31, 32 * j + 31), ["#222535", "#f2edd3"][(i + j) % 2])
    elif key in ("graffiti", "graph"):
        colours = ["#12314d", "#f54253", "#eabc34", "#35aaa1", "#f5d274"]
        p.rectangle((0, 0, 256, 256), "#145192" if key == "graph" else "#cc764e")
        for i in range(48):
            x, y = rng.integers(0, 256, 2)
            r = rng.integers(6, 66)
            p.ellipse((x - r, y - r, x + r, y + r), rng.choice(colours))
            p.line((x, y, x, 256), rng.choice(colours), width=2)
        font = ImageFont.truetype(str(ASSETS / "fonts/ArchivoBlack-Regular.ttf"), 89)
        for t, colour in enumerate(("#191133", "#0c2731", "#ffcc28", "#071726")):
            p.text(
                (124 + 3 * t, 134 - 6 * t),
                "PAZ" if key == "graph" else "RIO",
                font=font,
                anchor="mm",
                fill="#f3f1cd",
                stroke_width=13 - 3 * t,
                stroke_fill=colour,
            )
    elif key == "palm":
        p.rectangle((0, 0, 256, 256), "#16855a")
        for i in range(28):
            a = tau * i / 28
            p.polygon(
                [
                    (128, 164),
                    (128 + 300 * cos(a), 164 + 300 * sin(a)),
                    (128 + 300 * cos(a + 0.106), 164 + 300 * sin(a + 0.106)),
                ],
                "#2dae83",
            )
        p.ellipse((59, 76, 197, 208), "#ffcf27")
        for j in range(4):
            points = [(i, 160 + 10 * sin(i * 0.055) + j * 18) for i in range(257)]
            p.polygon(points + [(256, 256), (0, 256)], ["#f2e7cb", "#129aab", "#183f7f", "#092b57"][j])
        for i in (-1, 1):
            x = 132 + 68 * i
            p.line([(x, 198), (x + i * 11, 137), (x, 75)], "#09253c", width=9)
            for j in range(13):
                a = tau * j / 13
                p.polygon(
                    [
                        (x, 75),
                        (x + 31 * cos(a), 64 + 38 * sin(a)),
                        (x + 64 * cos(a), 88 + 52 * sin(a)),
                        (x + 26 * cos(a), 78 + 33 * sin(a)),
                    ],
                    "#09253c",
                )
    elif key == "rib":
        for j in range(256):
            c = round(122 + 26 * sin(tau * j / 16) + 14 * cos(tau * j / 8))
            p.line((0, j, 256, j), (c - 10, c, c + 9))
    elif key == "brick":
        p.rectangle((0, 0, 256, 256), "#998472")
        for j in range(8):
            for i in range(-1, 4):
                x = 64 * i + 32 * (j % 2)
                p.rectangle((x, 32 * j, x + 60, 32 * j + 28), rng.choice(["#bc6541", "#ad5635", "#c47956"]))
    elif key == "tools":
        p.rectangle((0, 0, 256, 256), "#2b3741")
        for j in range(14):
            for i in range(14):
                p.ellipse((9 + i * 18, 9 + j * 18, 12 + i * 18, 12 + j * 18), "#0d1421")
        for i in range(6):
            x = 31 + i * 38
            p.line((x, 44, x, 114 + i * 16), "#b9bdbe", 9)
            p.arc((x - 13, 26, x + 13, 52), -30, 210, "#dedcd0", 6)
            p.ellipse((x - 10, 110 + i * 16, x + 10, 132 + i * 16), outline="#d7dddb", width=5)
    elif key == "carrel":
        for j in range(8):
            for i in range(8):
                p.rectangle(
                    (32 * i, 32 * j, 32 * i + 29, 32 * j + 29), rng.choice(["#2a5979", "#3a668a", "#225176"])
                )
    elif key == "can":
        p.rectangle((0, 0, 256, 256), "#f3bf31")
        for i in range(-1, 2):
            x = 128 * i
            p.ellipse((x + 15, 12, x + 113, 244), "#c22e26")
            p.polygon(
                [(x + 73, 38), (x + 36, 144), (x + 61, 144), (x + 56, 198), (x + 96, 104), (x + 65, 104)],
                "#ffdb43",
            )
    elif key == "fuel":
        p.rectangle((0, 0, 256, 256), "#10417a")
        for i, col in enumerate(("#e2402e", "#dbba64", "#e0e0cb")):
            p.polygon([(0, 62 + i * 24), (115, 113 + i * 24), (256, 106 + i * 12), (130, 145 + i * 21)], col)
    else:
        p.rectangle((0, 0, 256, 256), "#246b45" if key == "leaf" else "#6c7729")
        for i in range(0, 256, 11):
            for j in (-1, 1):
                p.line((i, 128, i + 52, 128 + j * 128), "#6f9942" if key == "leaf" else "#ecab35", width=3)
        p.line((0, 128, 256, 128), "#bfc96a", width=6)


def mural_art(rng):
    """Paint a toucan against Guanabara Bay and the Sugarloaf cableway."""
    from PIL import Image, ImageDraw

    image = Image.new("RGB", (4 * CELL, 2 * CELL), "#048b95")
    brush = ImageDraw.Draw(image)

    def shape(colour, start, *curves):
        """Fill a series of cubic strokes."""
        points = [start]
        for x1, y1, x2, y2, x3, y3 in curves:
            x, y = points[-1]
            for i in range(1, 33):
                t = i / 32
                u = 1.0 - t
                points.append(
                    (
                        x * u**3 + 3 * x1 * t * u * u + 3 * x2 * t * t * u + x3 * t**3,
                        y * u**3 + 3 * y1 * t * u * u + 3 * y2 * t * t * u + y3 * t**3,
                    )
                )
        brush.polygon(points, colour)

    for i in range(42):
        a = i * tau / 42
        brush.polygon(
            [
                (327, 245),
                (327 + 900 * cos(a), 245 + 900 * sin(a)),
                (327 + 900 * cos(a + 0.069), 245 + 900 * sin(a + 0.069)),
            ],
            "#14a3a1",
        )
    for r, key in ((199, "#fff4d2"), (184, "#ffbe39"), (142, "#ff9829"), (103, "#fd793d")):
        brush.ellipse((327 - r, 245 - r, 327 + r, 245 + r), key)
    for i in range(158):
        x, y = rng.integers([0, 5], [635, 243])
        r = rng.integers(1, 6)
        brush.ellipse((x, y, x + r, y + r), "#fbdd8d")
    brush.rectangle((0, 311, 1024, 512), "#45d6ba")
    for i in range(48):
        x, y = rng.integers([0, 314], [750, 462])
        brush.line(
            (x, y, x + rng.integers(18, 122), y), rng.choice(["#107598", "#fff1a8"]), rng.integers(2, 7)
        )
    shape(
        "#0e5269",
        (0, 332),
        (56, 275, 116, 317, 195, 267),
        (243, 219, 234, 116, 304, 129),
        (361, 144, 357, 279, 434, 261),
        (499, 223, 555, 308, 663, 309),
        (665, 341, 317, 322, 0, 332),
    )
    shape(
        "#163654",
        (145, 316),
        (259, 269, 243, 125, 304, 129),
        (340, 187, 309, 247, 419, 299),
        (471, 315, 605, 286, 651, 309),
    )
    shape("#208c85", (225, 232), (261, 206, 248, 112, 296, 141), (265, 170, 267, 230, 204, 290))
    brush.line((-10, 93, 299, 129), "#14283d", 4)
    brush.line((-10, 88, 299, 129), "#14283d", 2)
    brush.line((161, 111, 161, 136), "#14283d", 5)
    brush.rounded_rectangle((128, 134, 193, 166), 9, fill="#f14c2e", outline="#14283d", width=4)
    for x in range(136, 185, 13):
        brush.rectangle((x, 141, x + 9, 151), "#f9d880")
    shape(
        "#12223d",
        (439, 156),
        (536, 37, 684, 40, 764, 24),
        (921, 3, 945, 129, 942, 280),
        (1008, 324, 1033, 457, 1056, 521),
        (806, 557, 745, 475, 683, 358),
        (617, 269, 629, 212, 607, 161),
    )
    shape(
        "#fcf1d8",
        (609, 136),
        (698, 76, 798, 38, 860, 105),
        (913, 194, 762, 187, 784, 275),
        (806, 328, 731, 401, 688, 320),
        (634, 248, 661, 174, 609, 136),
    )
    shape("#f5b740", (639, 167), (668, 214, 726, 238, 742, 297), (745, 370, 700, 342, 675, 282))
    shape("#f84534", (677, 312), (711, 362, 765, 327, 779, 306), (747, 390, 724, 399, 677, 312))
    shape("#147f92", (857, 217), (976, 205, 1001, 412, 1018, 505), (929, 400, 874, 332, 857, 217))
    shape("#12223d", (910, 264), (965, 290, 991, 385, 1013, 476), (956, 393, 942, 352, 910, 264))
    shape("#071d37", (734, 64), (531, 9, 370, 88, 415, 230), (450, 143, 615, 218, 715, 176))
    shape("#ffbe19", (699, 69), (540, 39, 396, 80, 418, 217), (464, 148, 622, 205, 685, 158))
    shape("#ff8116", (680, 131), (566, 109, 490, 124, 445, 173), (524, 140, 624, 190, 685, 156))
    shape("#f13d35", (672, 142), (602, 130, 471, 144, 441, 168), (504, 149, 574, 166, 674, 155))
    shape("#08213a", (483, 75), (447, 89, 398, 127, 418, 220), (494, 174, 500, 118, 483, 75))
    shape("#fff49d", (521, 80), (560, 56, 645, 66, 672, 79), (565, 73, 589, 93, 521, 80))
    for r, key in ((54, "#f8a721"), (45, "#006f9e"), (35, "#38c8c0"), (27, "#142031")):
        brush.ellipse((771 - r, 123 - r, 771 + r, 123 + r), key)
    brush.ellipse((773, 100, 786, 113), "#ffffff")
    for i in range(17):
        x = i * 74 - 94
        y = 379 + 79 * sin(i * 1.27)
        leaf = ("#005463", "#12734c", "#2f9e67", "#004b55")[i % 4]
        shape(
            leaf,
            (x - 113, 530),
            (x - 120, 457, x - 88, y + 39, x, y),
            (x - 12, y + 54, x - 5, 470, x - 68, 523),
        )
        brush.line((x - 99, 517, x - 13, y + 20), "#86c443", 5)
    for i in range(44):
        x, y = rng.integers([0, 20], [1023, 500])
        key = image.getpixel((int(x), int(y)))
        brush.line((x, y, x, y + rng.integers(22, 99)), key, width=int(rng.integers(1, 4)))
    return image


def atlas(target):
    """Add grain, grime and rain streaks from the shipped materials to the hand-painted cells."""
    from PIL import Image

    rng = np.random.default_rng(4031)
    out = Image.new("RGB", (8 * CELL, 8 * CELL))
    for key in TILES:
        k = slot(key)
        tile = Image.new("RGB", (CELL, CELL), "#" + COLOURS.get(key, "8a9b97"))
        if key not in COLOURS:
            paint(tile, key, rng)
        source = (
            "Planks023A"
            if key == "wood"
            else "Concrete034"
            if key in ("concrete", "stain", "brick", "graffiti", "graph", "rust")
            else "PaintedPlaster017"
        )
        path = ASSETS / "textures" / source / (source + "_2K-JPG_Color.jpg")
        x, y = rng.integers(0, 1280, 2)
        grain = Image.open(path).crop((x, y, x + 768, y + 768)).convert("L").resize(tile.size)
        grit = np.asarray(grain, float)
        grit = (grit - grit.mean()) / max(grit.std(), 1.0)
        drip = Image.fromarray(rng.normal(size=(6, 73)).astype("f")).resize(tile.size)
        scale = 0.124 if source != "PaintedPlaster017" else 0.074
        noise = grit * scale + np.asarray(drip) * scale * 0.63
        speckle = rng.normal(0, 0.044, (CELL, CELL))
        rgb = np.asarray(tile, float) * (1.0 + (noise + speckle)[..., None])
        if (
            key in ("rust", "concrete", "stain", "teal", "zinc", "rib", "graph", "graffiti", "navy")
            or key in SIGNS
        ):
            chips = noise / scale + speckle * 9
            rgb[chips < -2.3] = (138, 109, 74)
            rgb[chips < -2.54] = (96, 57, 38)
            rgb *= 1.0 - 0.25 * (np.arange(CELL)[:, None, None] / CELL) ** 5
        # The gutters keep adjacent cells out of the first three mip levels.
        padded = np.pad(rgb[7:-7, 7:-7].clip(0, 255).astype("uint8"), ((7, 7), (7, 7), (0, 0)), mode="edge")
        out.paste(Image.fromarray(padded), (k % 8 * CELL, k // 8 * CELL))
    mural = mural_art(rng)
    source = "Concrete034"
    grain = Image.open(ASSETS / "textures" / source / (source + "_2K-JPG_Color.jpg")).convert("L")
    wall = np.asarray(grain.resize(mural.size), float)
    g = (wall - wall.mean()) / wall.std()
    rgb = np.asarray(mural, float) * (1.0 + 0.118 * g[..., None])
    rgb[g < -1.96] = (85, 75, 68)
    out.paste(Image.fromarray(rgb.clip(0, 255).astype("uint8")), (4 * CELL, 6 * CELL))
    out.save(target, quality=96, subsampling=0, optimize=True)


class Sheet:
    def __init__(self, path):
        self.image = bpy.data.images.load(str(path))
        self.image.pack()
        self.image.filepath = "//beco.jpg"
        self.image.packed_files[0].filepath = self.image.filepath

    def uv(self, tile, u, v):
        """Map one material to the padded sheet. Pure."""
        if tile == "tucano":
            return (0.51 + 0.48 * u, 0.01 + 0.23 * v)
        n = slot(tile)
        return (n % 8 + 0.033 + 0.934 * u) / 8, 1.0 - (n // 8 + 0.967 - 0.934 * v) / 8


class Kit:
    """A module split into functional groups for the Blender gallery."""

    def __init__(self, name, location):
        self.name = name
        self.location = location
        self.objects = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.objects)
        bk.use(SHEET, self.objects, None)
        self.m = bk.Module()

    def commit(self, label):
        """Save the geometry since the last named group."""
        obj = self.m.save(self.name, self.location)
        obj.name = self.name + " • " + label
        obj.data.materials[0] = bpy.data.materials[self.name]
        self.m = bk.Module()

    def box(self, key, x, y, z, w, d, h, r=0.0):
        """A board with optional eased corners."""
        if r:
            corners = []
            for j, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for i in range(4):
                    a = 0.5 * pi * (j + i / 3)
                    corners.append((sx * (w / 2 - r) + r * cos(a), sy * (d / 2 - r) + r * sin(a)))
        else:
            corners = [(sx * w / 2, sy * d / 2) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        first = len(self.m.uv)
        self.m.grid([[(x + i, y + j, z + k * h / 2) for i, j in corners] for k in (-1, 1)], key)
        if not r:
            # Each broad side needs its own tile. A strip around a long fascia would
            # drag the rust sideways on the two narrow ends.
            side = [SHEET.uv(key, u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))]
            self.m.uv[first : first + 16] = side * 4

    def label(self, key, x, y, z, w, h, *, tilt=0.0, rear=False):
        """A vertical sign centred at (x,y,z), front readable from +Y."""
        k = 1 if rear else -1
        verts = [
            (x + k * i * w / 2, y - j * h / 2 * sin(tilt), z + j * h / 2 * cos(tilt))
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        n = len(self.m.vertices)
        self.m.vertices.extend(verts)
        self.m.faces.append((n, n + 1, n + 2, n + 3))
        self.m.uv.extend(SHEET.uv(key, u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)))

    def rod(self, key, a, b, r, n=10):
        bk.sweep(self.m, [(*a, r), (*b, r)], key, n)

    def pipe(self, key, points, r, n=8):
        bk.sweep(self.m, [(*p, r) for p in points], key, n)

    def vase(self, key, x, y, z, profile, n=16):
        bk.lathe(self.m, (x, y, z), profile, key, sides=n)

    def round(self, key, centre, radii, *, power=0.68, n=None, rot=None):
        if n is None:
            # A mirror is only about a palm wide. Reserve the finer contours for
            # large pieces such as the bodywork and seat.
            n = 10 if max(radii) < 0.083 else 16
        bk.bud(self.m, centre, radii, key, rotation=rot, sides=n, rows=max(5, n // 2), power=power)

    def ring(self, key, centre, radius, thick, axis="y", a=0.0, end=tau, n=32):
        # A tyre closes back on itself. Match the first and last sections exactly
        # so the seam has neither flat end caps nor cracks in the sidewall.
        n = min(n, 20) if thick < 0.016 else n
        sides = 6 if thick < 0.016 else 10 if thick < 0.049 else 14
        band = []
        for t in np.linspace(a, end, n + 1):
            path = []
            for f in np.arange(sides) * tau / sides:
                r = radius + thick * cos(f)
                u, v, h = r * cos(t), r * sin(t), thick * sin(f)
                p = (u, h, v) if axis == "y" else (h, u, v) if axis == "x" else (u, v, h)
                path.append(np.asarray(centre) + p)
            band.append(path)
        self.m.grid(band, key, caps=end - a < tau)

    def move(self, start, point, yaw):
        self.m.vertices[start:] = np.asarray(self.m.vertices[start:]) @ bk.turn(yaw).T + point


def pole(b):
    """RioLuz 11 m tapered concrete shaft, 9.30 m exposed. Cable sockets match the road span planner."""
    b.vase("concrete", 0, 0, 0, [(0.201, 0), (0.185, 0.22), (0.109, 9.3)], 20)
    b.vase("stain", 0, 0, 0, [(0.225, 0), (0.203, 0.37)], 20)
    for i in range(22):
        b.rod("ink", (0, -0.179 + i * 0.003, 1.12 + 0.32 * i), (0, 0.179 - i * 0.003, 1.12 + 0.32 * i), 0.018)
    b.box("wood", 0, 0, 9.213, 0.154, 2.14, 0.176)
    for y in (0.88, 0.35, -0.86):
        b.rod("metal", (0, y, 9.04), (0, y, 9.55), 0.024)
        b.vase(
            "glass",
            0,
            y,
            9.32,
            [
                (0.069, 0),
                (0.097, 0.05),
                (0.058, 0.062),
                (0.081, 0.128),
                (0.05, 0.138),
                (0.062, 0.181),
                (0.045, 0.222),
                (0.049, 0.249),
            ],
            14,
        )
    for sign in (-1, 1):
        b.rod("metal", (0, 0, 8.48), (0, 0.86 * sign, 9.15), 0.036)
    for height in (0.74, 2.72, 4.35, 5.64, 6.61, 7.23, 7.83, 8.63):
        r = 0.203 - height * 0.009
        b.vase("rust", 0, 0, height, [(r, 0), (r, 0.044)])
    for i, (y, z) in enumerate(
        ((-0.22, 7.0), (-0.22, 6.72), (-0.22, 6.44), (0.23, 5.97), (0.23, 5.74), (0.23, 5.55))
    ):
        b.rod("metal", (0, 0, z), (0, y, z), 0.023)
        b.vase("black", 0, y, z - 0.063, [(0.061, 0), (0.047, 0.052), (0.047, 0.071), (0.064, 0.12)], 10)
    b.box("rust", 0, 0.155, 1.98, 0.25, 0.096, 0.32)
    b.label("danger", 0, 0.205, 1.98, 0.224, 0.28)
    b.commit("Concrete and porcelain")

    b.vase(
        "zinc",
        0,
        -0.57,
        7.32,
        [(0.294, 0), (0.327, 0.046), (0.321, 0.93), (0.365, 0.981), (0.36, 1.045), (0.33, 1.074)],
        24,
    )
    for z in (7.4, 8.24, 8.312):
        b.ring("silver", (0, -0.57, z), 0.331, 0.018, "z")
    for t in np.linspace(0.92 * pi, 2.08 * pi, 19):
        b.rod(
            "metal",
            (0.358 * cos(t), -0.57 + 0.358 * sin(t), 7.51),
            (0.358 * cos(t), -0.57 + 0.358 * sin(t), 8.09),
            0.031,
        )
    for z in (7.42, 8.16):
        b.box("rust", 0, -0.25, z, 0.53, 0.42, 0.074)
        b.box("metal", 0, -0.158, z, 0.62, 0.089, 0.092)
    for i in (-1, 0, 1):
        x = i * 0.199
        b.vase(
            "glass",
            x,
            -0.57,
            8.376,
            [(0.066, 0), (0.054, 0.082), (0.069, 0.103), (0.041, 0.114), (0.029, 0.196)],
        )
        b.pipe("ink", [(x, -0.57, 8.57), (x, -0.53, 8.81), (0.27, 0.036, 8.95), (0.1, 0.18, 8.36)], 0.013, 5)
    b.box("zinc", 0.22, 0.04, 5.08, 0.219, 0.381, 0.472, 0.034)
    for i in range(4):
        b.box("ink", 0.22, 0.237, 4.96 + 0.037 * i, 0.165, 0.018, 0.012)
    for i in range(4):
        b.ring("tyre", (0.408, 0.142 + i * 0.045, 5.39), 0.304, 0.024, n=24)
    b.ring("black", (-0.41, 0.03, 5.88), 0.288, 0.035, n=24)
    for i in range(7):
        x = -0.45 + i * 0.138
        b.pipe(
            "black",
            [
                (0, 0.22, 5.56 + i * 0.083),
                (x, 0.323, 5.36),
                (x + 0.028, 0.27, 5.023),
                (x * 0.47, 0.147, 4.811),
                (0.21, -0.032, 4.843),
            ],
            0.011,
            5,
        )
    b.pipe("tyre", [(0.24, 0, 4.86), (0.149, 0.135, 4.32), (0.161, 0.123, 0.08)], 0.019)
    b.commit("Transformer, brackets and coiled service drops")

    b.pipe(
        "silver",
        [(0, 0, 6.41), (0, 0.72, 7.055), (0, 1.18, 7.309), (0, 1.54, 7.394), (0, 2.42, 7.425)],
        0.047,
    )
    b.rod("metal", (0, 0.071, 7.23), (0, 1.252, 7.32), 0.018)
    b.round("zinc", (0, 2.62, 7.47), (0.201, 0.421, 0.096), power=0.57)
    b.box("silver", 0, 2.62, 7.393, 0.326, 0.682, 0.074, 0.071)
    b.commit("Luminaire and outreach arm")


def pier(b):
    """Slim bolted steel post, including the 60 cm pit lane divider variant."""
    b.box("concrete", 0, 0, 0.33, 0.56, 1.51, 0.66, 0.054)
    b.box("navy", 0, 0, 0.709, 0.55, 1.49, 0.103)
    for s in (-1, 1):
        y = s * 0.534
        b.box("gold", 0, y, 3.126, 0.285, 0.211, 4.748, 0.02)
        b.box("navy", 0, y, 1.12, 0.323, 0.275, 0.826, 0.027)
        for k in (-1, 1):
            b.vase("silver", k * 0.212, y, 0.76, [(0.041, 0), (0.041, 0.063)], 6)
        b.label("hazard", 0, s * 0.762, 0.34, 0.437, 0.498, rear=s < 0)
        b.label("check", 0, s * 0.642, 3.26, 0.267, 2.42, rear=s < 0)
        for i in range(5):
            for x in (-0.088, 0.088):
                b.rod("teal", (x, s * 0.49, 0.88 + 0.89 * i), (x, -s * 0.49, 1.77 + 0.89 * i), 0.032)
    b.box("navy", 0, 0, 5.44, 0.58, 1.58, 0.12)
    b.commit("Anchor and braced stanchion")


def gantry(b):
    """Twenty metre suspension truss. The message and six separate lenses are filled by the track."""
    for side in (-1, 1):
        y = side * 0.553
        for z in (5.607, 6.446, 8.374):
            b.rod("navy", (-10, y, z), (10, y, z), 0.091, 12)
        for i in range(20):
            x = (i - 10) * 0.991
            b.rod("silver", (x, y, 5.604), (x + 0.99, y, 6.446), 0.035)
            b.rod("zinc", (x, y, 6.446), (x + 1, y, 8.373), 0.055)
            b.rod("zinc", (x, y, 8.373), (x + 1, y, 6.446), 0.055)
    for i in range(11):
        x = -9.93 + i * 1.986
        b.rod("metal", (x, -0.62, 5.57), (x, 0.62, 5.57), 0.048)
        b.rod("metal", (x, -0.62, 8.36), (x, 0.62, 8.36), 0.049)
    for side in (-1, 1):
        x = side * 7.58
        b.box("gold", x, 0, 5.592, 4.84, 1.453, 0.184)
        for y in (-0.667, 0.667):
            b.box("teal", x, y, 7.375, 4.776, 0.124, 1.94)
            b.label("palm", x, 1.101 * y, 7.395, 4.706, 1.774, rear=y < 0)
        for i in range(3):
            b.box(("blue", "gold", "green")[i], x, 0, 8.43 + i * 0.09, 4.74, 1.486, 0.091)
    b.commit("Steel truss, sunburst mural and ribbons")
    b.box("navy", 0, 0.792, 7.45, 10.589, 0.496, 1.976, 0.049)
    b.box("black", 0, 0.642, 6.109, 5.07, 0.16, 0.753, 0.016)
    for z in (6.51, 8.381):
        b.box("gold", 0, 1.023, z, 10.52, 0.191, 0.129, 0.03)
    for side in (-1, 1):
        b.box("silver", side * 5.243, 1.022, 7.442, 0.123, 0.192, 1.908)
        b.box("teal", side * 3.47, 0.678, 6.065, 1.694, 0.154, 0.515)
        b.label("check", side * 3.47, 0.763, 6.065, 1.657, 0.482)
    b.commit("Timing board and light enclosure")


def garage(b):
    """Open workshop, shared masonry at the division, tyre stacks and a bench along the rear."""
    b.box("stain", 0, -3.385, 2.339, 9.6, 0.33, 4.678)
    b.box("concrete", -4.637, 0, 2.127, 0.326, 7.0, 4.254)
    b.box("teal", 0, -3.194, 0.8, 9.29, 0.108, 1.6)
    b.box("cream", 0, -3.208, 2.73, 9.28, 0.071, 2.26)
    b.box("zinc", 0, 0, 4.116, 9.6, 6.91, 0.192)
    b.box("navy", 0, 3.427, 4.386, 9.6, 0.317, 1.14)
    b.box("gold", 0, 3.516, 3.747, 9.6, 0.252, 0.129)
    b.box("teal", 0, 3.463, 5.003, 9.6, 0.348, 0.137)
    for i in range(43):
        b.box("metal", (i - 21) * 0.221, 0, 4.23, 0.083, 6.87, 0.068)
    for i in (-1, 1):
        x = i * 4.388
        b.box("navy", x, 3.322, 1.891, 0.313, 0.356, 3.782, 0.046)
        b.label("hazard", x, 3.509, 0.796, 0.292, 1.541)
        b.rod("metal", (x, 3.35, 3.736), (x, 3.35, 4.492), 0.104)
        b.label("check", i * 4.081, 3.598, 4.39, 1.238, 0.966)
        b.label("service" if i < 0 else "tool", i * 2.589, 3.598, 4.39, 1.548, 0.91)
        b.box("zinc", i * 2.808, 0, 3.912, 0.154, 6.932, 0.293)
        for y in (-1.84, 1.61):
            b.box("lens", i * 2.353, y, 3.956, 1.971, 0.275, 0.096, 0.037)
    b.label("oficina", 0, 3.6, 4.399, 3.345, 1.036)
    b.label("rib", 0, 3.197, 3.542, 8.52, 0.352)
    b.commit("Roll-up door and service signage")
    for x in (-1.441, 1.441):
        b.box("blue", x, -2.841, 0.471, 2.752, 0.598, 0.942, 0.036)
        b.box("metal", x, -2.842, 0.963, 2.835, 0.718, 0.099)
        for i in range(4):
            b.box("red", x, -2.537, 0.18 + i * 0.195, 2.56, 0.061, 0.161, 0.019)
            b.box("silver", x, -2.493, 0.221 + i * 0.195, 1.47, 0.049, 0.036)
        b.label("tools", x, -3.125, 1.892, 2.664, 1.453)
        for j in range(7):
            xx = x + (j - 3) * 0.255
            b.box(("gold", "red", "ink")[j % 3], xx, -2.859, 1.183, 0.168, 0.192, 0.343, 0.035)
            b.vase("metal", xx, -2.859, 1.352, [(0.039, 0), (0.039, 0.038)], 8)
    for s in (-1, 1):
        for i in range(4):
            b.ring("tyre", (s * 3.61, -2.5, 0.146 + 0.281 * i), 0.382, 0.145, "z", n=24)
        b.rod("red", (s * 4.091, 2.97, 0.001), (s * 4.091, 2.97, 0.589), 0.135, 16)
        b.box("ink", s * 4.091, 2.97, 0.637, 0.243, 0.071, 0.116)
    b.commit("Tool cabinets, tyres, extinguishers")


def wheels(b, scooter, colour, size):
    """Spoked wheels with valve stems, drilled front discs and a chain behind the rear hub."""
    for side in (-1, 1):
        x = 0.664 * side
        centre = (x, 0, size)
        radius = size - 0.061
        b.ring("tyre", centre, radius, 0.061, n=40)
        b.ring("silver", centre, radius - 0.061, 0.022, n=36)
        b.ring("rubber", (x, 0.052, size), radius - 0.019, 0.005, n=32)
        b.rod("zinc", (x, -0.096, size), (x, 0.096, size), 0.077, 16)
        b.rod("metal", (x, 0.052, size), (x, 0.065, size), 0.121, 24)
        b.rod("ink", (x - 0.07, 0, size + radius - 0.094), (x - 0.081, 0, size + radius - 0.077), 0.009)
        b.rod("metal", (x, 0.066, size), (x, 0.084, size), 0.048, 16)
        b.ring("silver", (x, 0.065, size), 0.111, 0.004, n=24)
        for t in np.arange(7 if scooter else 13) * tau / (7 if scooter else 13):
            r = radius - 0.06
            b.rod(
                "zinc" if scooter else "silver",
                (x, 0, size),
                (x + r * cos(t), 0, size + r * sin(t)),
                0.019 if scooter else 0.009,
                5,
            )
            b.rod(
                "ink",
                (x + 0.092 * cos(t), 0.063, size + 0.092 * sin(t)),
                (x + 0.092 * cos(t), 0.069, size + 0.092 * sin(t)),
                0.011,
                6,
            )
        for y in (-0.091, 0.091):
            b.rod("metal", (x, y, size), (x, 1.35 * y, size), 0.026)
            b.rod("silver", (x, y * 1.35, size), (x, y * 1.43, size), 0.021, 6)
            if side > 0:
                b.rod("silver", (x, y, size), (0.486, y, 0.87), 0.024)
                b.rod("zinc", (x, y, size), (0.576, y, 0.594), 0.037)
            else:
                b.rod("navy", (x, y, size), (-0.116, y, 0.358), 0.035)
                b.rod("silver", (x, y, size), (-0.508, y, 0.731), 0.021)
                for i in range(6):
                    a = 0.16 + i * 0.106
                    b.rod(
                        "red",
                        (x + a * 0.156, y, size + a * (0.731 - size)),
                        (x + (a + 0.052) * 0.156, y, size + (a + 0.052) * (0.731 - size)),
                        0.036,
                    )
        # A bent sheet over each tyre, curved in both axes.
        rows = []
        for angle in np.linspace(
            0.304 * pi if side > 0 else 0.531 * pi, 0.886 * pi if side > 0 else 0.976 * pi, 22
        ):
            profile = [(y, size + 0.058 - 0.028 * (y / 0.074) ** 4) for y in np.linspace(-0.074, 0.074, 7)]
            band = profile + [(y, r - 0.012) for y, r in profile[::-1]]
            rows.append([(x + r * cos(angle), y, size + r * sin(angle)) for y, r in band])
        b.m.grid(rows, colour if side > 0 else "rubber")
        if side > 0:
            b.box("gold", x - 0.094, 0.082, size + 0.044, 0.071, 0.053, 0.111, 0.022)
            b.pipe(
                "ink",
                [
                    (x - 0.093, 0.088, size + 0.056),
                    (0.55, 0.14, 0.583),
                    (0.493, 0.108, 0.83),
                    (0.39, 0.09, 0.925),
                    (0.334, 0.328, 1.064),
                ],
                0.009,
                6,
            )
        else:
            b.rod("zinc", (x, -0.10, size), (x, -0.123, size), 0.129, 18)
            b.rod("rubber", (x, -0.12, size + 0.127), (-0.113, -0.12, 0.428), 0.014, 6)
            b.rod("rubber", (x, -0.12, size - 0.127), (-0.109, -0.12, 0.316), 0.014, 6)
            b.rod("zinc", (-0.109, -0.115, 0.376), (-0.109, -0.131, 0.376), 0.062, 14)
            b.ring("metal", (x, -0.12, size), 0.125, 0.012, a=pi * 0.5, end=pi * 1.5, n=14)
    b.commit("Wheels, mudguards, suspension and disc brakes")


def commuter_engine(b):
    """Finned cylinder, crankcase cover, tank and foot controls."""
    b.round("fuel", (0.206, 0, 0.8), (0.292, 0.196, 0.181), power=0.84, n=24, rot=bk.turn(pitch=-0.188))
    b.vase("silver", 0.184, 0, 0.962, [(0.06, 0), (0.059, 0.021)], 18)
    b.vase("rubber", 0.184, 0, 0.978, [(0.045, 0), (0.041, 0.011)], 14)
    b.box("rubber", 0.072, 0, 0.478, 0.314, 0.28, 0.348, 0.062)
    for j in range(6):
        b.box("zinc", 0.072, 0, 0.467 + j * 0.034, 0.334, 0.306, 0.02, 0.062)
    b.rod("metal", (-0.017, -0.186, 0.398), (-0.017, 0.19, 0.398), 0.129, 24)
    for s in (-1, 1):
        b.rod("rubber", (-0.017, s * 0.191, 0.398), (-0.017, s * 0.196, 0.398), 0.098, 24)
        b.rod("metal", (-0.017, s * 0.194, 0.398), (-0.017, s * 0.205, 0.398), 0.084, 24)
        for t in np.arange(6) * tau / 6:
            x, z = -0.017 + 0.111 * cos(t), 0.398 + 0.111 * sin(t)
            b.rod("silver", (x, s * 0.184, z), (x, s * 0.201, z), 0.012, 6)
        b.rod("metal", (-0.133, s * 0.101, 0.264), (-0.133, s * 0.301, 0.264), 0.019)
        b.rod("rubber", (-0.133, s * 0.233, 0.264), (-0.133, s * 0.302, 0.264), 0.028, 10)
        b.rod("silver", (-0.133, s * 0.212, 0.276), (0.052, s * 0.209, 0.284), 0.012)
        b.rod("ink", (0.052, s * 0.196, 0.284), (0.052, s * 0.253, 0.284), 0.018)
        b.rod("black", (0.17, s * 0.164, 0.461), (0.171, s * 0.164, 0.679), 0.011)
    b.pipe(
        "silver",
        [
            (0.184, 0, 0.603),
            (0.274, 0, 0.44),
            (0.203, 0.089, 0.242),
            (-0.151, 0.197, 0.25),
            (-0.443, 0.197, 0.33),
        ],
        0.026,
    )


def delivery_box(b):
    """Stepped leg shield, ribbed footwell, luggage carrier and insulated box."""
    b.round("red", (0.382, 0, 0.638), (0.135, 0.215, 0.423), power=0.6, n=20, rot=bk.turn(pitch=0.166))
    b.round("black", (0.314, 0, 0.69), (0.103, 0.204, 0.31), power=0.56, n=20, rot=bk.turn(pitch=0.166))
    b.round("rubber", (0.036, 0, 0.292), (0.342, 0.202, 0.043), power=0.34, n=20)
    for i in range(-3, 4):
        b.rod("ink", (-0.138, 0.046 * i, 0.333), (0.215, 0.046 * i, 0.333), 0.005, 5)
        b.rod("rubber", (-0.173 + i * 0.022, 0.188, 0.344), (-0.193 + i * 0.022, 0.193, 0.419), 0.006, 5)
    b.round("metal", (-0.393, 0.129, 0.333), (0.338, 0.07, 0.117))
    b.box("ink", -0.675, 0, 0.871, 0.416, 0.401, 0.091, 0.069)
    b.box("gold", -0.681, 0, 1.077, 0.452, 0.48, 0.384, 0.063)
    b.box("black", -0.681, 0, 1.278, 0.477, 0.499, 0.069, 0.061)
    b.label("shop", -0.681, 0.244, 1.083, 0.372, 0.23)
    b.label("shop", -0.681, -0.244, 1.083, 0.372, 0.23, rear=True)
    for side in (-1, 1):
        b.box("silver", -0.908, 0.119 * side, 1.228, 0.021, 0.063, 0.128, 0.009)
        b.box("tail", -0.911, 0.086 * side, 0.967, 0.015, 0.157, 0.052)
        b.pipe(
            "metal",
            [
                (-0.848, 0.102 * side, 0.638),
                (-0.834, 0.184 * side, 0.829),
                (-0.527, 0.184 * side, 0.829),
                (-0.512, 0.106 * side, 0.605),
            ],
            0.018,
        )


def motorcycle(b, scooter=False):
    """Two parked commuter bikes with independent fork, transmission, body and cockpit."""
    colour = "red" if scooter else "blue"
    size = 0.263 if scooter else 0.332
    wheels(b, scooter, colour, size)
    b.pipe(
        "ink",
        [(-0.833, 0, 0.69), (-0.213, 0, 0.545), (0.196, 0, 0.292), (0.411, 0, 0.641), (0.485, 0, 0.877)],
        0.059,
    )
    b.round("tyre", (-0.396, 0, 0.738), (0.424, 0.163, 0.089), power=0.52, n=22)
    b.round(colour, (-0.503, 0, 0.607), (0.384, 0.166, 0.106), power=0.54)
    b.round("tail", (-0.858, 0, 0.677), (0.064, 0.123, 0.039))
    b.box("black", -0.918, 0, 0.565, 0.043, 0.202, 0.169)
    b.box("cream", -0.941, 0, 0.56, 0.012, 0.169, 0.107)
    if scooter:
        delivery_box(b)
    else:
        commuter_engine(b)
    b.rod("metal", (-0.341, 0.208, 0.31), (-0.818, 0.21, 0.418), 0.069, 16)
    for x, z in ((-0.396, 0.323), (-0.76, 0.405)):
        b.rod("rubber", (x, 0.208, z), (x - 0.021, 0.208, z + 0.005), 0.073, 16)
    b.rod("silver", (-0.412, 0.249, 0.333), (-0.743, 0.249, 0.407), 0.04, 10)
    b.rod("ink", (-0.816, 0.209, 0.418), (-0.858, 0.209, 0.429), 0.038)
    b.rod("metal", (-0.109, 0.12, 0.366), (-0.197, 0.319, 0.023), 0.018)
    b.box("rubber", -0.197, 0.319, 0.019, 0.082, 0.061, 0.038)
    b.commit("Body, seat and drive")
    for s in (-1, 1):
        b.pipe("silver", [(0.421, 0, 0.99), (0.427, 0.162 * s, 1.088), (0.322, 0.342 * s, 1.089)], 0.019)
        b.rod("tyre", (0.36, 0.272 * s, 1.09), (0.315, 0.387 * s, 1.092), 0.027)
        b.rod("black", (0.421, 0.241 * s, 1.089), (0.404, 0.347 * s, 1.276), 0.012)
        b.round("ink", (0.404, 0.347 * s, 1.277), (0.028, 0.074, 0.053))
        b.round("glass", (0.383, 0.347 * s, 1.277), (0.013, 0.065, 0.044))
        b.round("amber", (0.563, 0.153 * s, 0.874), (0.044, 0.045, 0.032))
        b.pipe(
            "silver",
            [(0.398, 0.214 * s, 1.09), (0.435, 0.258 * s, 1.096), (0.382, 0.394 * s, 1.089)],
            0.009,
            6,
        )
        b.vase("ink", 0.39, 0.068 * s, 1.007, [(0.051, 0), (0.062, 0.079)], 12)
        b.vase("glass", 0.39, 0.068 * s, 1.081, [(0.057, 0), (0.057, 0.009)], 12)
        b.rod("silver", (-0.826, s * 0.08, 0.67), (-0.826, s * 0.209, 0.675), 0.011)
        b.round("amber", (-0.826, 0.207 * s, 0.675), (0.043, 0.029, 0.03), n=10)
    b.round(colour if scooter else "rubber", (0.501, 0, 0.956), (0.132, 0.169, 0.146))
    b.round("lens", (0.606, 0, 0.962), (0.046, 0.115, 0.101))
    b.commit("Mirrors, indicators and headlamp")


def bottle(b, x, y, z):
    b.vase("bottle", x, y, z, [(0.039, 0), (0.043, 0.136), (0.019, 0.181), (0.017, 0.244)], 9)
    b.vase("gold", x, y, z + 0.237, [(0.021, 0), (0.021, 0.017)], 8)
    b.vase("red", x, y, z + 0.035, [(0.044, 0), (0.044, 0.079)], 9)


def crate(b, x, y, z, key, full=False):
    """Returnable beverage crate with rim, corner strips and moulded grip."""
    b.box(key, x, y, z + 0.123, 0.521, 0.391, 0.242, 0.026)
    for h in (0.014, 0.227):
        b.box(key, x, y, z + h, 0.541, 0.415, 0.029, 0.023)
    for i in (-1, 1):
        for j in range(4):
            b.box(key, x + i * (0.129 + j * 0.037), y + 0.201, z + 0.121, 0.018, 0.02, 0.189)
    b.box("ink", x, y + 0.201, z + 0.194, 0.126, 0.012, 0.033)
    b.label("bar", x, y + 0.204, z + 0.093, 0.215, 0.092)
    if full:
        for i in range(4):
            for j in range(3):
                bottle(b, x + (i - 1.5) * 0.117, y + (j - 1) * 0.113, z + 0.092)


def crates(b):
    for i, h in enumerate((2, 3, 1)):
        for j in range(h):
            crate(b, (i - 1) * 0.528, -0.219, j * 0.245, ("red", "green", "gold")[(i + j) % 3])
    crate(b, -0.248, 0.218, 0, "red", True)
    crate(b, 0.325, 0.247, 0, "gold")
    b.commit("Engradados")


def parasol(b):
    """Sagging canvas edged in binding and stiffened with ten steel ribs."""
    b.rod("silver", (0, 0, 0), (0, 0, 2.533), 0.026)
    b.vase("ink", 0, 0, 0, [(0.239, 0), (0.23, 0.048), (0.098, 0.104)])
    n = 10
    for i in range(n):
        t = i * tau / n
        b.rod("zinc", (0, 0, 2.495), (1.268 * cos(t), 1.268 * sin(t), 2.019), 0.016)
        b.rod("zinc", (0, 0, 1.773), (0.693 * cos(t), 0.693 * sin(t), 2.242), 0.014)
        rows = []
        trim = []
        for j in range(9):
            a = (i + j / 8) * tau / n
            d = 0.047 * sin(pi * j / 8)
            trim.append((1.288 * cos(a), 1.288 * sin(a), 1.90 - d * 1.83))
            rows.append(
                [
                    (r * cos(a), r * sin(a), h - f * d)
                    for r, h, f in (
                        (0.038, 2.542, 0),
                        (0.341, 2.452, 0.46),
                        (0.697, 2.318, 0.75),
                        (0.981, 2.216, 0.94),
                        (1.288, 2.046, 1),
                        (1.288, 1.90, 1.83),
                        (1.266, 1.90, 1.83),
                        (1.266, 2.023, 1),
                        (0.981, 2.194, 0.94),
                        (0.697, 2.3, 0.75),
                        (0.341, 2.432, 0.46),
                        (0.038, 2.52, 0),
                    )
                ]
            )
        b.m.grid(rows, "red" if i % 2 else "gold")
        b.pipe("cream", trim, 0.009, 5)
        if i % 2:
            start = len(b.m.vertices)
            b.label("cafe", 0, 1.292, 1.914, 0.361, 0.159)
            b.move(start, (0, 0, 0), t + pi / n - pi / 2)
    b.vase("red", 0, 0, 2.489, [(0.061, 0), (0.059, 0.069)])
    b.commit("Guarda-sol")


def cafe(b):
    """An outdoor table, four moulded chairs, half-finished drink and a plate of pão de queijo."""
    parasol(b)
    b.box("red", 0, 0, 0.765, 0.753, 0.753, 0.07, 0.061)
    for i in (-1, 1):
        for j in (-1, 1):
            bk.sweep(
                b.m, [(0.295 * i, 0.295 * j, 0.739, 0.054), (0.34 * i, 0.34 * j, 0.005, 0.028)], "red", 10
            )
    b.vase("amber", 0.166, 0.218, 0.8, [(0.034, 0), (0.046, 0.113)], 14)
    b.vase("cream", 0.166, 0.218, 0.908, [(0.046, 0), (0.046, 0.012)])
    bottle(b, 0.224, -0.15, 0.8)
    b.vase("white", -0.18, 0.143, 0.8, [(0.096, 0), (0.141, 0.032), (0.139, 0.041), (0.101, 0.028)], 20)
    for angle in (0.0, 2.1, 4.2):
        b.round(
            "sand",
            (-0.18 + 0.061 * cos(angle), 0.143 + 0.061 * sin(angle), 0.867),
            (0.05, 0.049, 0.043),
            power=0.83,
            n=10,
        )
    b.box("white", -0.19, -0.18, 0.867, 0.123, 0.064, 0.134, 0.017)
    b.box("silver", -0.19, -0.18, 0.833, 0.133, 0.071, 0.061, 0.022)
    b.label("cafe", 0, 0.381, 0.762, 0.312, 0.056)
    b.commit("Drinks table")
    for i in range(4):
        start = len(b.m.vertices)
        key = "white" if i == 2 else "gold"
        b.box(key, 0, 0, 0.437, 0.47, 0.461, 0.052, 0.059)
        for s in (-1, 1):
            for j in (-1, 1):
                bk.sweep(
                    b.m, [(s * 0.183, j * 0.183, 0.441, 0.047), (s * 0.232, j * 0.24, 0.009, 0.023)], key, 10
                )
            b.pipe(
                key,
                [
                    (0.218 * s, -0.204, 0.442),
                    (0.218 * s, -0.181, 0.571),
                    (0.218 * s, -0.163, 0.594),
                    (0.218 * s, -0.11, 0.61),
                    (0.216 * s, 0.194, 0.61),
                ],
                0.023,
                10,
            )
        for j in range(-3, 4):
            y = 0.173 + 0.048 * cos(j * 0.45)
            b.pipe(
                key,
                [(0.066 * j, 0.186, 0.43), (0.069 * j, y, 0.639), (0.07 * j, 0.084 + y, 0.839)],
                0.024,
                10,
            )
        b.box(key, 0, 0.287, 0.832, 0.464, 0.078, 0.099, 0.034)
        b.label("bar", 0, 0.329, 0.831, 0.302, 0.073)
        a = i * tau / 4 + 0.192
        b.move(start, (-0.799 * sin(a), 0.799 * cos(a), 0), a + 0.141 * sin(i * 3.47))
    b.commit("Stacking chairs")


def stall(b, fruit):
    """A slatted counter and hand-painted sign under a striped folding awning."""
    colour = "green" if fruit else "red"
    b.box("wood", 0, -0.839, 1.159, 3.124, 0.068, 2.318)
    b.label("brick" if fruit else "carrel", 0, -0.793, 1.352, 3.054, 1.851)
    for x in (-1.463, 1.463):
        b.box("zinc", x, -0.827, 1.28, 0.09, 0.147, 2.56)
        b.box("wood", x, 0.817, 1.077, 0.087, 0.089, 2.154)
        b.rod("metal", (x, -0.83, 2.523), (x, 1.034, 2.08), 0.037)
        b.rod("silver", (x, 0.81, 1.684), (x, 0.37, 2.222), 0.027)
        for z in (0.1, 0.808, 1.712, 2.083):
            b.box("metal", x, 0.817, z, 0.106, 0.107, 0.079, 0.014)
            b.rod("ink", (x, 0.87, z), (x, 0.884, z), 0.012, 6)
    b.box(colour, 0, 0.409, 0.439, 2.831, 0.838, 0.878, 0.042)
    b.box("wood" if fruit else "silver", 0, 0.409, 0.918, 2.904, 0.94, 0.081, 0.035)
    b.box("wood", 0, -0.56, 1.145, 2.982, 0.406, 0.077)
    for i in range(-10, 11):
        x = i * 0.131
        b.box("teal" if fruit else "rust", x, 0.83, 0.44, 0.012, 0.013, 0.87)
    b.box("wood", 0, 0.846, 0.078, 2.819, 0.026, 0.067)
    b.box("wood", 0, 0.846, 0.812, 2.819, 0.026, 0.048)
    b.box("sand", 0, 0.841, 0.466, 1.72, 0.026, 0.638, 0.012)
    b.label("palm" if fruit else "bar", 0, 0.859, 0.466, 1.698, 0.606)
    for i in range(14):
        x = (i - 6.5) * 0.234
        key = colour if i % 2 else "cream"
        rows = []
        for u in np.linspace(-1, 1, 7):
            d = 0.027 * (1 - u * u)
            rows.append(
                [
                    (x + 0.1174 * u, y, z - factor * d)
                    for y, z, factor in (
                        (-1.02, 2.729, 0),
                        (-0.52, 2.573, 1.2),
                        (0, 2.427, 1.4),
                        (0.53, 2.299, 1.2),
                        (1.073, 2.245, 1),
                        (1.073, 2.037, 3.8),
                        (1.046, 2.037, 3.8),
                        (1.046, 2.207, 1),
                        (0.53, 2.272, 1.2),
                        (0, 2.4, 1.4),
                        (-0.52, 2.546, 1.2),
                        (-1.02, 2.694, 0),
                    )
                ]
            )
        b.m.grid(rows, key)
    b.box("wood", 0, 1.067, 2.168, 1.892, 0.056, 0.456, 0.023)
    b.label("fruits" if fruit else "shop", 0, 1.098, 2.168, 1.865, 0.442)
    for side in (-1, 1):
        for z in (1.982, 2.347):
            b.rod("metal", (side * 0.874, 1.091, z), (side * 0.874, 1.111, z), 0.014, 6)
        b.box("rubber", side * 1.272, 0.75, 2.183, 0.267, 0.119, 0.078, 0.024)
        b.box("lens", side * 1.272, 0.75, 2.135, 0.216, 0.104, 0.047, 0.021)
    b.commit("Hinged canopy, signage and counter")


def feira(b):
    """Crates of citrus, mangoes and curved bananas with bunches hanging from the roof."""
    stall(b, True)
    rng = np.random.default_rng(515)
    for k in range(4):
        x = (k - 1.5) * 0.683
        b.box("wood", x, 0.394, 1.032, 0.658, 0.79, 0.146)
        for side in (-1, 1):
            b.box("sand", x + 0.289 * side, 0.802, 1.069, 0.055, 0.048, 0.218)
        for z in (1.0, 1.092):
            b.box("sand", x, 0.823, z, 0.643, 0.029, 0.064)
        for i in range(4):
            for j in range(4):
                z = 1.334 - 0.037 * ((i - 1.5) ** 2 + (j - 1.5) ** 2)
                c = np.array((x + 0.148 * (i - 1.5), 0.423 + 0.18 * (j - 1.5), z)) + rng.uniform(
                    -0.021, 0.021, 3
                )
                b.round(
                    ("lime", "orange", "gold", "red")[k],
                    c,
                    (0.09, 0.104, 0.101),
                    power=1,
                    n=10,
                    rot=bk.turn(rng.uniform(-1, 1), rng.uniform(-0.6, 0.6)),
                )
                if (i + j + k) % 3 == 0:
                    b.round(
                        "emerald",
                        c + [0.025, 0, 0.097],
                        (0.052, 0.031, 0.009),
                        n=6,
                        rot=bk.turn(i + j, -0.24),
                    )
    b.label("prices", -1.136, 0.871, 0.539, 0.464, 0.406)
    for i in range(6):
        b.round("emerald", ((i - 2.5) * 0.39, -0.56, 1.359), (0.189, 0.174, 0.198), power=1)
    for x in (-1.162, 0.778):
        b.rod("wood", (x, -0.047, 2.422), (x, -0.047, 2.028), 0.02)
        for i in range(13):
            t = i * 2.4
            z = 2.184 - i * 0.013
            path = [
                (x + r * cos(t), -0.047 + r * sin(t), z - h, d)
                for r, h, d in (
                    (0.028, 0, 0.011),
                    (0.097, 0.058, 0.032),
                    (0.15, 0.128, 0.037),
                    (0.18, 0.214, 0.028),
                    (0.167, 0.248, 0.01),
                )
            ]
            bk.sweep(b.m, path, "banana", 7)
    b.commit("Produce and bananas")


def kiosk(b):
    """Tiled snack counter, ice chest, coconut drinks, blender and paper cups."""
    stall(b, False)
    b.box("white", -0.956, -0.466, 1.526, 0.721, 0.572, 1.606, 0.053)
    b.label("ice", -0.956, -0.169, 1.813, 0.604, 0.438)
    b.box("ink", -0.692, -0.142, 1.462, 0.046, 0.048, 0.327)
    for i in range(6):
        b.box("zinc", -0.946, -0.17, 1.088 + 0.036 * i, 0.482, 0.031, 0.013)
    b.box("gold", 0.948, 0.392, 1.116, 0.453, 0.464, 0.313, 0.031)
    b.vase("glass", 0.948, 0.392, 1.272, [(0.151, 0), (0.18, 0.348), (0.172, 0.417)])
    b.vase("silver", 0.948, 0.392, 1.684, [(0.198, 0), (0.198, 0.046)])
    b.vase("rubber", 0.948, 0.392, 1.73, [(0.057, 0), (0.057, 0.043)])
    b.pipe(
        "ink", [(1.09, 0.392, 1.635), (1.23, 0.392, 1.635), (1.23, 0.392, 1.387), (1.09, 0.392, 1.387)], 0.022
    )
    for i in range(3):
        x = 0.846 + i * 0.096
        b.rod("rubber" if i else "red", (x, 0.62, 1.14), (x, 0.644, 1.14), 0.029, 12)
    b.label("coco", 1.131, 0.865, 0.479, 0.464, 0.514)
    b.label("menu", -1.131, 0.865, 0.479, 0.464, 0.514)
    for i in range(11):
        x = i * 0.143 - 0.395
        b.vase("silver", x, -0.58, 1.185, [(0.056, 0), (0.056, 0.196)], 12)
        b.vase("can", x, -0.58, 1.197, [(0.057, 0), (0.057, 0.17)], 12)
    for i in range(5):
        bottle(b, -0.887 + i * 0.125, 0.323, 0.958)
    for x in (0.279, 0.415):
        b.vase("cream", x, 0.392, 0.958, [(0.041, 0), (0.059, 0.157)])
        for i in range(6):
            b.vase("white", x, 0.392, 1.109 + i * 0.012, [(0.06, 0), (0.064, 0.011)])
    for x, y in ((-0.747, 0.63), (-0.386, 0.52), (-0.117, 0.604)):
        b.round("lime", (x, y, 1.092), (0.149, 0.132, 0.138), power=0.83, n=12)
        b.vase("cream", x, y, 1.208, [(0.084, 0), (0.076, 0.03)])
        b.rod("red", (x, y, 1.223), (x + 0.037, y, 1.361), 0.007, 6)
    b.commit("Coconut drinks and blender")


def bin_group(b):
    b.box("orange", -0.357, -0.046, 0.547, 0.556, 0.611, 0.923, 0.052)
    b.box("ink", -0.357, -0.046, 1.019, 0.592, 0.673, 0.058, 0.024)
    b.box("orange", -0.357, -0.046, 1.059, 0.619, 0.674, 0.083, 0.045)
    b.box("rubber", -0.357, 0.298, 1.078, 0.22, 0.036, 0.044)
    for x in (-0.579, -0.126):
        b.rod("tyre", (x - 0.057, -0.289, 0.111), (x + 0.057, -0.289, 0.111), 0.108, 16)
        b.box("rust", x, 0.263, 0.543, 0.018, 0.024, 0.794)
    b.commit("Wheeled bin")
    for x, y, r in ((0.203, -0.138, 0.237), (0.479, 0.199, 0.287), (0.057, 0.285, 0.178)):
        b.round("rubber", (x, y, r), (r, r, r), n=14)
        b.vase("tyre", x, y, r * 1.67, [(r * 0.58, 0), (r * 0.11, 0.101), (r * 0.35, 0.159)], 12)
    b.commit("Tied bags")


def board(b):
    for s in (-1, 1):
        a = 0.229 * s
        for x in (-0.369, 0.369):
            b.rod("wood", (x, 0.303 * s, 0.006), (x, 0.028 * s, 1.219), 0.039)
        b.label("menu" if s < 0 else "today", 0, 0.164 * s, 0.609, 0.695, 1.126, tilt=a, rear=s < 0)
        for z, y in ((0.065, 0.282), (1.173, 0.04)):
            b.box("sand", 0, y * s, z, 0.778, 0.078, 0.079)
    b.commit("Sandwich board")


def pots(b):
    for x, y, r, key in (
        (-0.525, 0.152, 0.236, "rust"),
        (0, -0.071, 0.248, "teal"),
        (0.572, 0.064, 0.194, "cream"),
    ):
        b.vase(
            key, x, y, 0, [(0.62 * r, 0), (0.93 * r, 0.33), (r, 0.343), (r, 0.392), (0.856 * r, 0.393)], 20
        )
        b.vase("stain", x, y, 0.387, [(0.89 * r, 0), (0.89 * r, 0.011)])
        for i in range(18):
            a = i * 2.4
            reach = r * (0.405 + i * 0.067)
            rise = r * (1.281 + 3.156 * (1 - i / 18))
            if key == "teal":
                rise *= 1.65
            rows = []
            for t in np.linspace(0, 1, 10):
                h = 0.387 + rise * (t + 0.247 * sin(pi * t))
                w = r * (0.019 + 0.378 * sin(pi * t**1.5))
                rows.append(
                    [
                        (
                            x + reach * t * cos(a) + f * w * sin(a),
                            y + reach * t * sin(a) - f * w * cos(a),
                            h + g * w,
                        )
                        for f, g in ((1, 0), (0, -0.28), (-1, 0), (0, -0.215))
                    ]
                )
            b.m.grid(rows, "leaf" if i % 4 or key == "teal" else "croton")
    b.commit("Potted foliage")


def steps(b):
    b.box("stain", 0, -0.712, 1.579, 4.417, 0.329, 3.158)
    b.box("concrete", 0, -0.74, 3.199, 4.465, 0.381, 0.097)
    b.label("graph", -0.767, -0.54, 1.817, 2.77, 2.361)
    b.label("brick", 1.366, -0.54, 2.213, 1.439, 1.574)
    for i in range(13):
        b.box("concrete", 0.3 * i - 1.812, 0.142, (i + 1) * 0.083, 0.302, 1.369, (i + 1) * 0.166)
        b.box("stain", 0.3 * i - 1.826, 0.142, (i + 1) * 0.166 - 0.016, 0.341, 1.38, 0.032)
        if i % 3 == 0:
            b.rod(
                "teal",
                (0.3 * i - 1.812, 0.739, 0.166 * (1 + i)),
                (0.3 * i - 1.812, 0.739, 1.096 + 0.166 * i),
                0.029,
            )
    b.rod("teal", (-2.024, 0.739, 0.979), (2.082, 0.739, 3.256), 0.038)
    b.commit("Mural and stair railing")


def shutter(b):
    b.box("brick", 0, -0.137, 1.521, 3.358, 0.273, 3.042)
    for i in (-1, 1):
        b.box("rust", i * 1.532, 0.142, 1.426, 0.176, 0.19, 2.852)
        b.box("zinc", i * 1.409, 0.141, 1.399, 0.062, 0.083, 2.798)
    b.box("zinc", 0, 0.115, 2.887, 3.28, 0.374, 0.314, 0.043)
    b.label("service", 0, 0.308, 2.887, 1.454, 0.302)
    b.label("rib", 0, 0.103, 1.379, 2.799, 2.709)
    b.label("graffiti", 0, 0.112, 1.266, 2.745, 1.658)
    for i in range(26):
        b.box("zinc", 0, 0.115, 0.119 + 0.102 * i, 2.817, 0.032, 0.009)
    b.box("metal", 0, 0.127, 0.053, 2.803, 0.097, 0.106)
    b.commit("Painted steel shutter")


def hydrant(b):
    b.vase(
        "red",
        0,
        0,
        0,
        [
            (0.161, 0),
            (0.171, 0.056),
            (0.109, 0.064),
            (0.109, 0.618),
            (0.147, 0.65),
            (0.147, 0.717),
            (0.129, 0.727),
            (0.102, 0.797),
            (0.046, 0.836),
        ],
        24,
    )
    b.vase("silver", 0, 0, 0.833, [(0.042, 0), (0.04, 0.053)], 6)
    for s in (-1, 1):
        b.rod("red", (0, 0, 0.468), (s * 0.232, 0, 0.468), 0.097, 16)
        b.rod("rust", (s * 0.216, 0, 0.468), (s * 0.259, 0, 0.468), 0.111, 16)
        b.rod("silver", (s * 0.245, 0, 0.468), (s * 0.29, 0, 0.468), 0.038, 6)
    for a in np.arange(10) * tau / 10:
        b.vase("silver", 0.132 * cos(a), 0.132 * sin(a), 0.716, [(0.011, 0), (0.011, 0.024)], 6)
    b.commit("Cast iron hydrant")


def bollard(b):
    b.vase("stain", 0, 0, 0, [(0.155, 0), (0.155, 0.038), (0.132, 0.076)])
    b.vase("gold", 0, 0, 0.07, [(0.084, 0), (0.084, 0.71), (0.067, 0.746), (0.023, 0.772)])
    for h in (0.18, 0.42, 0.66):
        b.vase("black", 0, 0, h, [(0.086, 0), (0.086, 0.098)])
    b.commit("Painted bollard")


def mural(b):
    """Painted retaining wall with a chipped coping and a patched drain."""
    b.box("concrete", 0, -0.045, 1.176, 4.96, 0.204, 2.352)
    b.box("stain", 0, 0.023, 0.091, 4.971, 0.136, 0.182)
    for i in range(10):
        b.box("sand" if i % 7 == 0 else "stain", (i - 4.5) * 0.497, -0.043, 2.363, 0.493, 0.287, 0.074, 0.013)
    b.label("tucano", 0, 0.062, 1.236, 4.94, 2.141)
    b.label("brick", 0, -0.153, 1.206, 4.892, 2.215, rear=True)
    b.pipe(
        "zinc",
        [(2.281, -0.017, 2.342), (2.281, 0.123, 2.254), (2.281, 0.125, 0.253), (2.149, 0.128, 0.09)],
        0.051,
        12,
    )
    for height in (0.32, 1.34, 2.15):
        b.vase("rust", 2.281, 0.125, height, [(0.06, 0), (0.06, 0.046)])
    b.commit("Tucano sobre a Guanabara")


def laundry(b):
    """Pegged shirts and towels on two wash lines. The feet sit on the roof slab."""
    for side in (-1, 1):
        x = 2.364 * side
        b.box("concrete", x, 0, 0.088, 0.24, 0.687, 0.176, 0.038)
        b.rod("zinc", (x, 0, 0.122), (x, 0, 2.569), 0.044)
        b.rod("zinc", (x, -0.384, 2.54), (x, 0.384, 2.54), 0.038)
        for t in (-1, 1):
            b.rod("metal", (x, 0, 2.213), (x, 0.329 * t, 2.548), 0.021)
            b.ring("rust", (x, 0.28 * t, 2.524), 0.051, 0.012, "x", n=12)
    b.commit("Laundry rack")
    for row, y in enumerate((-0.28, 0.28)):

        def level(x, row=row):
            return 2.551 - (0.182 + row * 0.079) * (1.0 - (x / 2.364) ** 2)

        b.pipe("white", [(x, y, level(x)) for x in np.linspace(-2.362, 2.362, 29)], 0.008, 5)
        for i, col in enumerate(
            (
                ("cream", "green", "gold", "red", "white", "pink"),
                ("blue", "white", "gold", "emerald", "red", "cream"),
            )[row]
        ):
            centre = (i - 2.5) * 0.739
            width = (0.327, 0.308, 0.304, 0.298)[(row + i) % 4]
            shirt = (i + row) % 3 != 0
            length = (0.713, 0.785, 0.698, 0.76)[(i + row) % 4] if shirt else 0.921
            grid = []
            for t in (0.0, 0.16, 0.33, 0.41, 0.62, 0.86, 1.0):
                points = []
                for j in range(17):
                    u = j / 8.0 - 1.0
                    edge = abs(u)
                    size = 0.718 if shirt and t > 0.33 else 1.0
                    x = centre + u * width * size + 0.032 * t * t * sin(i)
                    z = level(x) - 0.006 - t * length
                    if shirt:
                        z -= 0.052 * max(0.0, 1.0 - 4 * t) * max(0.0, 1.0 - edge * 2.9)
                    z += 0.023 * t * cos(7 * u + i)
                    depth = (
                        y
                        + 0.036 * sin(8 * u + i + 1.6 * t)
                        + 0.101 * t * t * cos(i + row)
                        + 0.019 * sin(5 * t + i)
                    )
                    points.append((x, depth, z))
                grid.append(points + [(x, dy - 0.012, z) for x, dy, z in points[::-1]])
            b.m.grid(grid, col)
            for s in (-1, 1):
                x = centre + s * width * 0.524
                b.box("wood", x, y, level(x), 0.031, 0.109, 0.115, 0.008)
    b.commit("Cotton and terry")


class Distant(Kit):
    """Preserve outlines and signs beyond 130 m. Small bolts and thin rolled edges disappear there."""

    def box(self, key, x, y, z, w, d, h, r=0.0):
        super().box(key, x, y, z, w, d, h)

    def rod(self, key, a, b, r, n=5):
        super().rod(key, a, b, r, min(n, 5))

    def round(self, key, centre, radii, *, power=0.68, n=8, rot=None):
        bk.bud(self.m, centre, radii, key, rotation=rot, sides=8, rows=4, power=power)


def far_bike(b, scooter=False):
    """Keep wheel openings, rims and the delivery box. Spokes become the hub's colour."""
    col = "red" if scooter else "blue"
    size = 0.263 if scooter else 0.332
    for side in (-1, 1):
        x = 0.664 * side
        centre = (x, 0, size)
        for key, r in (("tyre", size), ("metal", size - 0.104)):
            d = 0.045 if key == "tyre" else 0.049
            b.m.grid(
                [[(x + r * cos(t), y, size + r * sin(t)) for t in np.arange(12) * tau / 12] for y in (-d, d)],
                key,
            )
        b.rod(
            "metal" if side == 1 else "ink", centre, (side * 0.403, 0, 0.866 if side == 1 else 0.635), 0.049
        )
        b.rod("black", (0.422, 0, 1.08), (0.377, side * 0.408, 1.16), 0.026)
        b.box("black", 0.391, side * 0.369, 1.226, 0.06, 0.098, 0.127)
    b.rod("black", (0.413, 0, 0.834), (0.422, 0, 1.08), 0.042)
    b.box(col if scooter else "rubber", 0.493, 0, 0.941, 0.167, 0.234, 0.192)
    b.rod("metal", (-0.111, 0.12, 0.366), (-0.197, 0.319, 0.023), 0.025)
    b.box("tyre", -0.396, 0, 0.738, 0.848, 0.316, 0.171)
    b.round(col, (-0.503, 0, 0.607), (0.384, 0.166, 0.106))
    b.box("black", -0.918, 0, 0.594, 0.043, 0.202, 0.187)
    b.round("lens", (0.574, 0, 0.952), (0.071, 0.125, 0.116))
    b.rod("metal", (-0.33, 0.18, 0.313), (-0.815, 0.19, 0.427), 0.071)
    if scooter:
        b.box("black", -0.675, 0, 0.871, 0.416, 0.401, 0.091)
        b.box("gold", -0.681, 0, 1.077, 0.452, 0.48, 0.384)
        b.box("black", -0.681, 0, 1.288, 0.477, 0.499, 0.075)
        b.label("shop", -0.681, 0.244, 1.083, 0.372, 0.23)
        b.round(col, (0.382, 0, 0.638), (0.12, 0.215, 0.423), rot=bk.turn(pitch=0.166))
        b.box("black", 0.035, 0, 0.314, 0.68, 0.397, 0.088)
        b.rod("black", (-0.67, 0, size), (-0.057, 0, 0.354), 0.093)
    else:
        b.round("fuel", (0.206, 0, 0.8), (0.292, 0.196, 0.181), rot=bk.turn(pitch=-0.188))
        b.box("zinc", 0.072, 0, 0.478, 0.314, 0.28, 0.348)
        b.rod("navy", (-0.68, 0, size), (-0.091, 0, 0.342), 0.047)
    b.commit("Commuter silhouette")


def far_pole(b):
    """The cable sockets and lamp position stay fixed through a distance change."""
    b.vase("concrete", 0, 0, 0, [(0.202, 0), (0.108, 9.3)], 8)
    b.box("wood", 0, 0, 9.213, 0.154, 2.14, 0.176)
    for y in (0.88, 0.35, -0.86):
        b.rod("glass", (0, y, 9.175), (0, y, 9.569), 0.064)
    for s in (-1, 1):
        b.rod("metal", (0, 0, 8.48), (0, 0.86 * s, 9.15), 0.036)
    for y, z in ((-0.22, 7.0), (-0.22, 6.72), (-0.22, 6.44), (0.23, 5.97), (0.23, 5.74), (0.23, 5.55)):
        b.rod("black", (0, 0, z), (0, y, z), 0.059)
    b.vase("zinc", 0, -0.57, 7.32, [(0.345, 0), (0.363, 1.045)], 10)
    b.box("rust", 0, -0.25, 8.16, 0.53, 0.42, 0.074)
    b.box("zinc", 0.22, 0.04, 5.08, 0.219, 0.381, 0.472)
    for x, z in ((0.408, 5.39), (-0.41, 5.88)):
        b.ring("black", (x, 0.141, z), 0.299, 0.044, n=12)
    b.pipe("silver", [(0, 0, 6.41), (0, 1.16, 7.32), (0, 2.42, 7.425)], 0.047, 5)
    b.rod("metal", (0, 0.071, 7.23), (0, 1.252, 7.32), 0.018)
    b.round("zinc", (0, 2.62, 7.47), (0.201, 0.421, 0.096))
    b.box("silver", 0, 2.62, 7.393, 0.326, 0.682, 0.074)
    b.commit("Streetlight silhouette")


def far_stall(b, fruit=False):
    colour = "green" if fruit else "red"
    b.box("wood", 0, -0.839, 1.159, 3.124, 0.068, 2.318)
    b.label("brick" if fruit else "carrel", 0, -0.793, 1.352, 3.054, 1.851)
    for x in (-1.463, 1.463):
        b.box("wood", x, 0.817, 1.077, 0.087, 0.089, 2.154)
    b.box(colour, 0, 0.409, 0.439, 2.831, 0.838, 0.878)
    b.box("wood" if fruit else "silver", 0, 0.409, 0.918, 2.904, 0.94, 0.081)
    b.label("palm" if fruit else "bar", 0, 0.859, 0.466, 1.698, 0.606)
    for i in range(14):
        x = (i - 6.5) * 0.234
        key = colour if i % 2 else "cream"
        b.m.grid(
            [
                [
                    (x + dx, y, z)
                    for y, z in (
                        (-1.02, 2.729),
                        (1.073, 2.245),
                        (1.073, 2.037),
                        (1.046, 2.037),
                        (1.046, 2.207),
                        (-1.02, 2.694),
                    )
                ]
                for dx in (-0.117, 0.117)
            ],
            key,
        )
    b.label("fruits" if fruit else "shop", 0, 1.098, 2.168, 1.865, 0.442)
    if fruit:
        for i, col in enumerate(("lime", "orange", "gold", "red")):
            x = (i - 1.5) * 0.683
            b.box("sand", x, 0.394, 1.032, 0.658, 0.79, 0.146)
            b.round(col, (x, 0.39, 1.17), (0.324, 0.38, 0.225))
        b.label("prices", -1.136, 0.871, 0.539, 0.464, 0.406)
        for x in (-1.162, 0.778):
            b.round("banana", (x, -0.047, 2.072), (0.179, 0.179, 0.231))
    else:
        b.box("white", -0.956, -0.466, 1.526, 0.721, 0.572, 1.606)
        b.label("ice", -0.956, -0.169, 1.813, 0.604, 0.438)
        b.box("gold", 0.948, 0.392, 1.116, 0.453, 0.464, 0.313)
        b.vase("glass", 0.948, 0.392, 1.272, [(0.151, 0), (0.18, 0.444)], 8)
        b.label("coco", 1.131, 0.865, 0.479, 0.464, 0.514)
        b.label("menu", -1.131, 0.865, 0.479, 0.464, 0.514)
        for x in (-0.747, -0.386, -0.117):
            b.round("lime", (x, 0.53, 1.092), (0.149, 0.132, 0.138))
    b.commit("Street stall silhouette")


def far_cafe(b):
    b.rod("silver", (0, 0, 0), (0, 0, 2.558), 0.026)
    b.box("red", 0, 0, 0.765, 0.753, 0.753, 0.07)
    for i in (-1, 1):
        for j in (-1, 1):
            b.rod("red", (0.295 * i, 0.295 * j, 0.739), (0.34 * i, 0.34 * j, 0.01), 0.038)
    for i in range(10):
        b.m.grid(
            [
                [
                    (r * cos(a), r * sin(a), h)
                    for r, h in (
                        (0.036, 2.537),
                        (1.288, 2.02),
                        (1.288, 1.865),
                        (1.258, 1.865),
                        (1.258, 1.997),
                        (0.036, 2.494),
                    )
                ]
                for a in np.linspace(i * tau / 10, (i + 1) * tau / 10, 3)
            ],
            "red" if i % 2 else "gold",
        )
    for i in range(4):
        start = len(b.m.vertices)
        key = "white" if i == 2 else "gold"
        b.box(key, 0, 0, 0.437, 0.47, 0.461, 0.061)
        b.box(key, 0, 0.243, 0.64, 0.423, 0.064, 0.441)
        for s in (-1, 1):
            b.box(key, 0, s * 0.188, 0.235, 0.367, 0.046, 0.446)
        a = i * tau / 4 + 0.192
        b.move(start, (-0.799 * sin(a), 0.799 * cos(a), 0), a + 0.141 * sin(i * 3.47))
    b.commit("Table and parasol silhouette")


def far_laundry(b):
    for side in (-1, 1):
        x = 2.364 * side
        b.box("concrete", x, 0, 0.088, 0.24, 0.687, 0.176)
        b.rod("zinc", (x, 0, 0.122), (x, 0, 2.569), 0.044)
        b.rod("zinc", (x, -0.384, 2.54), (x, 0.384, 2.54), 0.038)
    for row, y in enumerate((-0.28, 0.28)):
        b.pipe(
            "white",
            [
                (x, y, 2.551 - (0.182 + row * 0.079) * (1.0 - (x / 2.364) ** 2))
                for x in np.linspace(-2.364, 2.364, 9)
            ],
            0.014,
            4,
        )
        for i, col in enumerate(
            (
                ("cream", "green", "gold", "red", "white", "pink"),
                ("blue", "white", "gold", "emerald", "red", "cream"),
            )[row]
        ):
            centre = (i - 2.5) * 0.739
            z = 2.551 - (0.182 + row * 0.079) * (1.0 - (centre / 2.364) ** 2)
            if (i + row) % 3:
                b.box(col, centre, y, z - 0.371, 0.459, 0.063, 0.742)
                b.box(col, centre, y, z - 0.132, 0.612, 0.055, 0.248)
            else:
                b.box(col, centre, y, z - 0.456, 0.605, 0.063, 0.912)
    b.commit("Laundry silhouette")


def far_pots(b):
    for x, y, r, key in (
        (-0.525, 0.152, 0.236, "rust"),
        (0, -0.071, 0.248, "teal"),
        (0.572, 0.064, 0.194, "cream"),
    ):
        b.vase(key, x, y, 0, [(0.62 * r, 0), (r, 0.392)], 8)
        for i in range(8):
            a = i * 2.4
            lift = r * (4.44 - 0.419 * i) * (1.65 if key == "teal" else 1.0)
            p = (x + cos(a) * r * (0.5 + 0.179 * i), y + sin(a) * r * (0.5 + 0.179 * i), 0.38 + lift)
            bk.sweep(
                b.m,
                [
                    (x, y, 0.377, 0.06),
                    ((x + p[0]) / 2, (y + p[1]) / 2, 0.38 + lift * 0.61, 0.084),
                    (*p, 0.004),
                ],
                "leaf" if i % 4 or key == "teal" else "croton",
                4,
            )
    b.commit("Foliage silhouette")


def far_crates(b):
    for i, h in enumerate((2, 3, 1)):
        for j in range(h):
            x = (i - 1) * 0.528
            b.box(("red", "green", "gold")[(i + j) % 3], x, -0.219, j * 0.245 + 0.12, 0.532, 0.402, 0.24)
    for x in (-0.248, 0.325):
        b.box("red" if x < 0 else "gold", x, 0.235, 0.123, 0.541, 0.415, 0.246)
        b.label("bar", x, 0.445, 0.113, 0.215, 0.092)
    b.commit("Crate silhouette")


def distant():
    """Add the simplified variants at their original pavement pivots for the track export."""
    for name, make in (
        ("moto", far_bike),
        ("scooter", lambda b: far_bike(b, True)),
        ("pole", far_pole),
        ("kiosk", far_stall),
        ("fruit", lambda b: far_stall(b, True)),
        ("cafe", far_cafe),
        ("pots", far_pots),
        ("laundry", far_laundry),
        ("crates", far_crates),
    ):
        make(Distant(name + "lod", (0, 0, 0)))


def gallery():
    """Lay out the modules in two lines and a garage forecourt."""
    for name, make, x, y in (
        ("moto", motorcycle, 1.0, 2.8),
        ("scooter", lambda b: motorcycle(b, True), -2.34, 2.417),
        ("cafe", cafe, 5.0, 0.924),
        ("kiosk", kiosk, 0.556, 0),
        ("fruit", feira, -4.418, 0),
        ("board", board, 2.896, 1.492),
        ("hydrant", hydrant, -0.911, 2.386),
        ("crates", crates, -2, 0.47),
        ("bollard", bollard, 3.22, 2.533),
        ("steps", steps, 5.367, -2.681),
        ("shutter", shutter, 1.489, -2.832),
        ("bin", bin_group, -6.633, 1.621),
        ("pots", pots, -4.903, 2.314),
        ("pole", pole, 7.121, 2.673),
        ("mural", mural, -9.6, 0.271),
        ("laundry", laundry, 10.0, 0.115),
        ("garage", garage, -5.263, -7.737),
        ("pier", pier, 10.0, -14.0),
        ("gantry", gantry, 0.0, -14.0),
    ):
        b = Kit(name, (x, y, 0))
        make(b)
        if name != "gantry":
            bottom = min(v.co.z for obj in b.objects.objects for v in obj.data.vertices)
            for obj in b.objects.objects:
                for v in obj.data.vertices:
                    v.co.z -= bottom
    scene = bpy.context.scene
    bk.use(SHEET, None, scene.collection)
    for part in bpy.data.collections["pier"].objects:
        bk.instance(part, (-10.0, -14.0, 0))
    bk.ground("Rua", -45, 45, 46, (0.2, 0.192, 0.17), z=-0.006, x0=-46)
    target = Vector((0, -3.1, 3.54))
    camera = Vector((-3.5, 24, 11.4))
    bk.lighting(
        scene.collection,
        camera,
        (target - camera).to_track_quat("-Z", "Y").to_euler(),
        target,
        target - camera,
        34.0,
    )
    scene.camera.data.lens = 31
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 5
    scene.render.resolution_x = 1728
    scene.render.resolution_y = 838
    scene.render.resolution_percentage = 100


def export():
    """The editable file retains all objects. Export merges each module at its anchor."""
    bpy.ops.object.select_all(action="DESELECT")
    modules = []
    for group in bpy.context.scene.collection.children:
        items = [obj for obj in group.objects if obj.get("module")]
        if not items:
            continue
        for obj in items:
            obj.select_set(True)
        active = bpy.context.view_layer.objects.active = items[0]
        if len(items) > 1:
            bpy.ops.object.join()
        active.name = active.data.name = group.name
        active.location = (0, 0, 0)
        active.select_set(False)
        modules.append(active)
    for obj in modules:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(ASSETS / "music/beco.glb"),
        use_selection=True,
        export_animations=False,
        export_format="GLB",
    )


def render(folder):
    """Review from the road and pit apron, keeping the gallery's camera in the saved file."""
    scene = bpy.context.scene
    scene.render.filepath = str(folder / "gallery.png")
    bpy.ops.render.render(write_still=True)
    for name, eye, target, lens, roles in (
        ("clothes", (10, 6.8, 1.49), (10, 0, 1.32), 38, ("laundry",)),
        ("wall", (-9.6, 6.27, 1.31), (-9.6, 0.27, 1.31), 36, ("mural",)),
        (
            "shops",
            (-3, 12, 2.7),
            (0, 0, 1.4),
            29,
            (
                "cafe",
                "board",
                "kiosk",
                "crates",
                "steps",
                "moto",
                "scooter",
                "fruit",
                "pots",
                "shutter",
                "bin",
                "bollard",
                "hydrant",
            ),
        ),
        ("wheels", (-1, 8.35, 1.83), (-0.726, 2.4, 0.69), 33, ("moto", "scooter")),
        ("workshop", (-4.2, 6, 2.0), (-5.3, -4, 2.51), 30, ("garage",)),
        ("bridge", (5.1, 14, 4.76), (0, -14, 4.0), 42, ("pier", "gantry")),
        ("backs", (8, -10, 2.3), (2, 0, 1.6), 28, ("steps", "cafe", "kiosk", "fruit", "pole")),
        (
            "alley",
            (7.3, 7.65, 1.33),
            (3.04, -1.7, 1.38),
            35,
            ("steps", "shutter", "cafe", "board", "kiosk", "pole"),
        ),
    ):
        for group in scene.collection.children:
            group.hide_render = group.name not in roles
        for obj in scene.collection.objects:
            if obj.name.startswith("pier"):
                obj.hide_render = "pier" not in roles
        scene.camera.location = eye
        scene.camera.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        scene.camera.data.lens = lens
        scene.render.filepath = str(folder / (name + ".png"))
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    if "--" in sys.argv:
        import bpy
        from mathutils import Vector

        sys.path.insert(0, str(HERE))
        import blendkit as bk

        bpy.ops.wm.read_factory_settings(use_empty=True)
        args = sys.argv[sys.argv.index("--") + 1 :]
        SHEET = Sheet(args[0])
        gallery()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "song-beco.blend"), compress=True)
        if "--preview" in args:
            render(Path(args[args.index("--preview") + 1]).resolve())
        distant()
        export()
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "beco.jpg"
            atlas(path)
            subprocess.run(
                [
                    "blender",
                    "-b",
                    "-t",
                    "8",
                    "--python-exit-code",
                    "1",
                    "-P",
                    __file__,
                    "--",
                    str(path),
                    *sys.argv[1:],
                ],
                check=True,
            )
