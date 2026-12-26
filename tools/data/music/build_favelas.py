"""Rebuild Rio's street houses and hillside skyline with the project Python, Blender and favela_murals.jpg.

The houses stand at the local origin facing -Z in the export. In Blender each collection has its own display
position. Small street fittings share the facade's material so a house is a single draw in the CSP library.
Run with an optional output directory for the close and distant gallery renders.
"""

import subprocess
import sys
import tempfile
from functools import lru_cache
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ASSETS = ROOT / "assets"
EDGE = 4096
# Each 1024 x 512 wall tile covers a storey. Trim, cloth and lettering share the same atlas.
WALLS = {
    "tijolo": "b96746",
    "olaria": "d0774c",
    "cal": "d7cdb8",
    "cinza": "9b9686",
    "coral": "f57e68",
    "ouro": "ffbc28",
    "hortela": "6ecfac",
    "ceu": "68b2dc",
    "lilas": "b2a1ce",
    "azul": "2483cb",
    "verde": "3a9c74",
    "ocre": "d09961",
    "rosa": "e94b72",
    "lima": "b9d948",
    "areia": "f0d7a1",
    "ferrugem": "b64028",
}
SIGNS = (
    ("BAR DO ALTO", "Petiscos   •   Caldo de cana   •   Sucos", "ffe3a2", "b82320"),
    ("AÇAÍ DA VILA", "AÇAÍ  •  CUPUAÇU  •  VITAMINAS", "502353", "b5e344"),
    ("AUTO PEÇAS", "MORRO AZUL     |     ÓLEO E FREIOS", "224675", "ffca28"),
    ("PADARIA", "Pão da Serra   •   Quentinho todo dia", "ae261d", "ffda84"),
    ("CORTE FINO", "B A R B E A R I A     •     D E S D E   1 9 9 7", "1f342e", "f2d594"),
    ("SACOLÃO", "Frutas   •   Legumes   •   Verduras", "178854", "ffe041"),
    ("BOM SOM", "ELETRÔNICA   |   CONSERTO DE CELULARES", "fc4c2b", "292531"),
    ("MERCADINHO", "C A N T O   D A   M A T A", "0874a3", "ffdf63"),
)
PANES = (
    "janela",
    "vidro",
    "cortina",
    "escuro",
    "porta",
    "grade",
    "metal",
    "azulejo",
    "vent",
    "motor",
    "cartaz",
    "cobogo",
    "brasil",
    "toldo",
    "caderno",
    "madeira",
)
COLOURS = {
    "cement": "928878",
    "slab": "beb4a6",
    "roof": "999893",
    "zinco": "666c6d",
    "shadow": "20232a",
    "steel": "424444",
    "pvc": "d7d2c8",
    "tile": "eee6d0",
    "iron": "573428",
    "rust": "ad502d",
    "tank": "0787ba",
    "tanklip": "044d92",
    "tanktop": "159ed7",
    "pipe": "a66e46",
    "sand": "d79748",
    "plank": "72452b",
    "bamboo": "b69167",
    "teal": "067b79",
    "leaf": "337636",
    "light": "7ebf40",
    "grass": "495e28",
    "banana": "e3d84a",
    "chili": "ee3926",
    "lemon": "bad919",
    "soda": "f88c13",
    "red": "c51f27",
    "wine": "862938",
    "melon": "f88478",
    "pink": "f33793",
    "apricot": "ffc54b",
    "green": "1ca472",
    "navy": "223a75",
    "denim": "447fc6",
    "linen": "fff1df",
    "white": "f4f3f4",
    "mesh": "282726",
    "violet": "903578",
    "ocean": "2fb8d0",
    "beer": "5b2c14",
    "jade": "185746",
    "plum": "62314b",
    "sky": "a7cee4",
    "gold": "d68c2b",
    "grout": "645c52",
    "cobalt": "0051b8",
    "orange": "e64e16",
    "ink": "1b1a20",
    "lime": "c6d963",
}
CELLS = {k: (1024 * (i % 4), 512 * (i // 4), 1024, 512) for i, k in enumerate(WALLS)}
CELLS.update({f"tag{k}": (k * 1024, 2048, 1024, 512) for k in range(2)})
CELLS.update({f"shelf{k}": (2048 + k * 512, 2048, 512, 512) for k in range(4)})
CELLS.update({f"sign{k}": ((k % 4) * 1024, 2560 + (k // 4) * 256, 1024, 256) for k in range(8)})
CELLS.update({f"art{k}": (768 * k, 3072, 768, 768) for k in range(4)})
CELLS.update({k: (3072 + i % 4 * 256, 3072 + i // 4 * 256, 256, 256) for i, k in enumerate(PANES)})
CELLS.update({k: (i % 24 * 128, 3840 + i // 24 * 128, 128, 128) for i, k in enumerate(COLOURS)})


def rgb(code):
    """sRGB triple for a hex triplet. Pure."""
    return np.array(tuple(bytes.fromhex(code)), "f")


def pixels(array):
    """8-bit texture from RGB in byte units. Pure."""
    from PIL import Image

    return Image.fromarray(np.uint8(np.clip(array, 0, 255)))


@lru_cache(maxsize=12)
def scan(key, width, height):
    """Illumination of a shipped CC0 surface as contrast about zero."""
    from PIL import Image

    with Image.open(ASSETS / "textures" / key / (key + "_2K-JPG_Color.jpg")) as photo:
        grey = np.asarray(photo.convert("L").resize((width, height)), "f")
    return (grey - grey.mean()) / max(grey.std(), 1.0)


def wall(rng, name, colour):
    """Build the red block courses first. Where the plaster has detached, expose either mortar or brick."""
    from PIL import Image

    def noise(h, w):
        field = rng.standard_normal((h, w), dtype="f")
        return np.asarray(Image.fromarray(field).resize((1024, 512), Image.Resampling.BICUBIC))

    y, x = np.mgrid[0:512, 0:1024].astype("f")
    # Roughly 20 x 30 cm clay blocks, with the half-block joint offset alternating by course.
    row = y / 34.0 + 0.026 * noise(17, 19)
    col = x / 47.0 + 0.5 * (row.astype(int) % 2) + 0.025 * noise(15, 27)
    q = np.minimum(np.minimum(row % 1, 1 - row % 1), np.minimum(col % 1, 1 - col % 1))
    brick = rng.normal(1.0, 0.11, (16, 24))[row.astype(int), col.astype(int)]
    brick *= 1.0 + 0.046 * np.sin(2.15 * x) + 0.024 * noise(34, 430)
    texture = np.roll(scan("PaintedPlaster017", 1024, 512), rng.integers(30, 980), axis=1)
    block = rgb(WALLS[name] if name in ("tijolo", "olaria") else WALLS["tijolo"]) * brick[..., None]
    rough = noise(512, 1024)
    joint = q + 0.008 * rough + 0.005 * texture
    block[joint < 0.053] *= 0.79
    block[joint < 0.032] = rgb("c6aa93") * (0.76 + 0.08 * rough[joint < 0.032, None])
    if name in ("tijolo", "olaria"):
        face = block
        # The incomplete top floors show rough masonry filling the concrete frame and hand-patched joints.
        score = rng.normal(0.0, 1.0, (16, 24))[row.astype(int), col.astype(int)]
        exposed = (score < -1.60) & (joint > 0.085) & (col * 4 % 1 > 0.23) & (row * 2 % 1 > 0.26)
        face[exposed] *= 0.44
        mortar = noise(10, 52) + 0.47 * texture + 0.28 * rough
        face[mortar > 1.69] = rgb("a79a87")
    else:
        face = np.broadcast_to(rgb(colour), block.shape).copy()
        patch = 0.82 * noise(7, 12) + 0.36 * noise(25, 41) + 0.21 * noise(87, 120) + 0.095 * rough
        patch += 0.13 * scan("Plaster001", 1024, 512)
        # Exposed concrete and thin white lime bloom at the edges of a lost patch.
        level = 1.08 if name in ("cinza", "ocre", "areia", "cal") else 1.62
        face[patch > level - 0.14] = rgb("dbcdba")
        face[patch > level] = rgb("988f80")
        face[patch > level + 0.35] = block[patch > level + 0.35]
    # Water pools against the upper edge first. A few dark runnels extend far down the wall.
    rain = noise(3, 105) + 0.47 * noise(9, 280) + 0.34 * noise(13, 46)
    drip = np.maximum(0.0, 0.61 * rain + 0.34 * noise(6, 15)) * np.exp(-y / 161.0)
    runoff = np.minimum(1.0, 0.88 * np.exp(-y / 69.0) + drip)
    tide = np.exp(-(512 - y) / 69.0) * np.clip(1.09 + 0.39 * noise(7, 24), 0.32, 1.3)
    moisture = np.clip(runoff + tide, 0.0, 1.0)
    moss = np.clip(1.23 * moisture + 0.41 * noise(19, 31) + 0.17 * texture + 0.17 * rough - 0.82, 0.0, 1.0)
    moss *= np.minimum(1.0, 2.0 * moisture)
    value = 0.99 + 0.057 * texture + 0.037 * rough + 0.05 * noise(6, 13)
    value *= 1.0 - 0.14 * np.exp(-y / 28.0) - 0.42 * moisture
    face = face * (1.0 - 0.84 * moss[..., None]) + rgb("505732") * 0.84 * moss[..., None]
    face *= np.clip(value, 0.35, 1.3)[..., None]
    return pixels(face)


def lettering(im, box, label, colour, *, outline=None, heavy=True):
    """Fit lettering into the given rectangle using the project's own fonts."""
    from PIL import Image, ImageDraw, ImageFont

    font = ImageFont.truetype(
        str(ASSETS / "fonts" / ("ArchivoBlack-Regular.ttf" if heavy else "LiberationSans-Bold.ttf")), 150
    )
    a, b, c, d = font.getbbox(label)
    mask = Image.new("L", (c - a + 24, d - b + 24))
    pen = ImageDraw.Draw(mask)
    pen.text((12 - a, 12 - b), label, font=font, fill=255, stroke_width=7 if outline else 0)
    x, y, w, h = box
    if outline:
        im.paste("#" + outline, (x, y, x + w, y + h), mask.resize((w, h)))
        pen.rectangle((0, 0, c - a + 23, d - b + 23), fill=0)
        pen.text((12 - a, 12 - b), label, font=font, fill=255)
    im.paste("#" + colour, (x, y, x + w, y + h), mask.resize((w, h)))


def shop_sign(index):
    """Signboard of a neighbourhood shop with a secondary line and an emblem."""
    from PIL import Image, ImageDraw

    title, sub, base, ink = SIGNS[index]
    pic = Image.new("RGB", (1024, 256), "#" + base)
    pen = ImageDraw.Draw(pic)
    pen.rectangle((0, 178, 1023, 255), "#" + ink)
    pen.line((0, 174, 1024, 174), "white", 6)
    pen.line((0, 8, 1024, 8), "#" + ink, 7)
    pen.ellipse((25, 28, 153, 155), "#" + ink, "#fff8dd", 6)
    for k in range(10):
        p, q = (k - 0.5) * pi / 5, k * pi / 5
        pen.polygon(
            [(90, 91), (90 + 55 * cos(p), 91 + 55 * sin(p)), (90 + 38 * cos(q), 91 + 38 * sin(q))], "#" + base
        )
    pen.ellipse((55, 56, 125, 126), "#fff5cd")
    lettering(pic, (58, 65, 66, 52), str(12 + index * 7), base)
    lettering(pic, (159, 16, 851, 159), title, ink, outline="f3ead1" if index in (0, 3, 6) else "192131")
    lettering(pic, (60, 181, 904, 66), sub, base, heavy=False)
    return pixels(np.asarray(pic) * (1.0 + 0.037 * scan("Plaster001", 1024, 256)[..., None]))


def rollup(rng, variant):
    """Original spray lettering with a dark offset, cutbacks, drips and steel laths."""
    from PIL import Image, ImageDraw

    im = Image.new("RGB", (1024, 512), ["#697c89", "#c6ab83"][variant])
    pen = ImageDraw.Draw(im)
    dark, colour = ("252036", "79fbd3") if not variant else ("163146", "ffbd22")
    for _ in range(550):
        x, y = rng.normal((512, 260), (215, 110))
        r = rng.choice([1, 2, 4, 8, 14, 24, 46])
        pen.ellipse((x - r, y - r, x + r, y + r), fill=rng.choice(("#" + dark, "#e73160", "#1dbda8")))
    for k in range(4):
        x = k * 209 + 78
        h = rng.integers(210, 330)
        letter = ("VIDA", "RIMA")[variant][k]
        y = int(246 - h * 0.54)
        for offset, ink, edge in ((23, dark, dark), (10, "c92565", "f7f2c2"), (0, colour, dark)):
            lettering(im, (int(x + offset), y + offset, 271, int(h)), letter, ink, outline=edge)
        for j in range(5):
            u, v = int(x + rng.integers(60, 185)), int(y + h) - 40
            pen.line((u, v, u, v + rng.integers(22, 112)), "#" + dark, rng.integers(2, 7).item())
    im = im.transform(
        im.size,
        Image.Transform.AFFINE,
        (1, 0.24, -58, -0.074, 1, 44),
        Image.Resampling.BICUBIC,
        fillcolor="#8c938f",
    )
    v = np.arange(512)[:, None, None] % 19
    return pixels(np.array(im) * (0.96 + 0.15 * np.sin(v * 0.33) - 0.28 * (v < 1)))


def stock(index):
    """Shelves of tins, glass bottles and boxed dry goods laid out behind the counter."""
    from PIL import Image, ImageDraw

    rng = Random(index + 63)
    pic = Image.new("RGB", (512, 512), "#1d1716")
    pen = ImageDraw.Draw(pic)
    for k in range(6):
        y = 81 + k * 83
        pen.rectangle((0, y, 512, y + 8), "#8c7761")
        pen.line((0, y, 512, y), "#e5bf7d", 2)
        for j in range(16):
            if rng.random() < 0.14:
                continue
            x = j * 32
            h = rng.choice([39, 47, 59])
            color = rng.choice(["#913627", "#345345", "#706b42", "#907129", "#d48621", "#bba576", "#004775"])
            pen.rounded_rectangle((x, y - h, x + 26, y - 3), radius=4, fill=color)
            if k % 2:
                pen.rectangle((x + 8, y - h - 11, x + 19, y - h), color)
                pen.rectangle((x + 8, y - h - 15, x + 19, y - h - 11), "#c8ac75")
            pen.rectangle((x + 2, y - h + 11, x + 24, y - h + 24), rng.choice(["#d5af84", "#bc281e", "#ecc567"]))
            pen.line((x + 4, y - h + 17, x + 19, y - h + 17), "#524337", 3)
            pen.rectangle((x + 3, y - h + 4, x + 5, y - 7), "#b9a17c")
    return pic


def pane(index):
    """Paint the small fittings seen through the grills, the vent faces and the curbside boards."""
    from PIL import Image, ImageDraw

    rng = Random(index + 88)
    pic = Image.new("RGB", (256, 256), "#242328")
    d = ImageDraw.Draw(pic)
    if index < 4:
        d.rectangle((0, 0, 256, 256), ["#2f4246", "#333839", "#93897f", "#272627"][index])
        for x in range(0, 255, 86):
            if index == 0:
                # Broken hillside skyline and the cables above the alley reflected in the glass.
                for j in range(6):
                    u = x + j * 14
                    h = rng.randrange(61, 138)
                    d.rectangle((u, 0, u + 14, h), "#86999e")
                    d.rectangle((u, h, u + 14, h + rng.randrange(16, 45)), "#556164")
                for j in range(3):
                    d.line((x, 46 + j * 3, x + 85, 17 + j * 4), "#42494b", 1)
            if index == 3:
                for y in range(0, 256, 14):
                    d.rectangle((x, y, x + 85, y + 4), "#505555")
            if index in (1, 2):
                start = x + 4
                for j in range(8 if index == 2 else 3):
                    col = rng.choice(["#c8ab97", "#e5ccac", "#998475", "#d1b798"])
                    d.polygon(
                        [
                            (start + 7 * j, 34),
                            (start + 7 * j + 5, 35),
                            (start + 9 * j + 7, 223),
                            (start + 9 * j, 225),
                        ],
                        col,
                    )
            d.rectangle((x, 0, x + 85, 255), outline="#242426", width=7)
            d.line((x + 1, 0, x + 1, 255), "#b9b3a5", 4)
        d.rectangle((5, 5, 251, 73), outline="#23252a", width=6)
        d.rectangle((2, 2, 254, 254), outline="#989387", width=9)
        y, x = np.mgrid[0:256, 0:256]
        shade = 1.0 - 0.53 * np.exp(-y / 55.0) - 0.19 * np.exp(-x / 31.0) - 0.22 * np.exp((x - 255) / 28.0)
        return pixels(np.array(pic) * shade[..., None])
    elif index == 4:
        for i in range(8):
            d.rectangle((i * 32, 0, i * 32 + 29, 255), rng.choice(["#7d4630", "#975c35", "#773d24"]))
        for y in (22, 231):
            d.rectangle((0, y - 3, 255, y + 3), "#553522")
        d.ellipse((26, 128, 45, 138), fill="#dca93f")
    elif index == 5:
        for k in range(8):
            d.line((17 + k * 32, 0, 17 + k * 32, 256), "#88908a", 9)
        for k in range(5):
            d.line((0, 28 + k * 50, 256, 28 + k * 50), "#716c5e", 7)
    elif index in (6, 8):
        for k in range(32):
            d.rectangle((0, k * 8, 255, k * 8 + 5), "#999a9a" if index == 6 else "#686e70")
            d.line((0, k * 8, 256, k * 8), "#eeeeee", 2)
    elif index == 7:
        for j in range(6):
            for i in range(6):
                d.rectangle((43 * i, 43 * j, 43 * i + 41, 43 * j + 41), ("#3753a2", "#ebe9db")[(i + j) % 2])
    elif index == 9:
        d.rectangle((0, 0, 256, 256), "#d0cec1")
        d.ellipse((11, 11, 245, 245), "#222932")
        for r in range(11, 121, 7):
            d.ellipse((128 - r, 128 - r, 128 + r, 128 + r), outline="#7b7971", width=3)
        for i in range(16):
            d.line((128, 128, 128 + 120 * cos(i * pi / 8), 128 + 120 * sin(i * pi / 8)), "#9f9e96", 3)
        d.ellipse((103, 103, 153, 153), "#d3d4c7")
    elif index == 10:
        d.rectangle((0, 0, 256, 256), "#ebc929")
        lettering(pic, (0, 10, 256, 88), "SAMBA", "232852")
        lettering(pic, (0, 98, 256, 65), "NA LAJE", "ad2d21")
        lettering(pic, (8, 181, 240, 41), "SÁBADO  •  18H", "182446")
    elif index == 11:
        d.rectangle((0, 0, 256, 256), "#b26e50")
        for x in range(0, 256, 64):
            for y in range(0, 256, 64):
                for a in range(4):
                    u, v = x + 32 + 14 * cos(a * pi / 2), y + 32 + 14 * sin(a * pi / 2)
                    d.ellipse((u - 10, v - 10, u + 10, v + 10), "#382324", "#d19980", 2)
    elif index == 12:
        d.rectangle((0, 0, 256, 256), "#138347")
        d.polygon([(16, 128), (128, 28), (240, 128), (128, 228)], "#f4c729")
        d.ellipse((72, 56, 184, 200), "#18347e")
        d.arc((-79, 91, 192, 329), 265, 332, "#dfdfc5", 12)
        for i in range(20):
            x, y = rng.randrange(98, 152), rng.randrange(127, 179)
            d.ellipse((x, y, x + 2, y + 2), "#eeeeef")
    elif index == 13:
        for i in range(8):
            d.rectangle((i * 32, 0, i * 32 + 31, 255), ("#bd232a", "#ffe8be")[i % 2])
    elif index == 14:
        lettering(pic, (0, 8, 256, 59), "HOJE", "eece2f")
        for i, label in enumerate(("Café  3", "Suco  7", "Pão   4", "Açaí  9")):
            lettering(pic, (30, 62 + 45 * i, 190, 43), label, "f2eece", heavy=False)
    else:
        return pixels((1 + scan("Planks023A", 256, 256)[..., None] * 0.18) * rgb("985f39"))
    return pic


def atlas(path):
    """Construct the shared JPEG and extend each crop into its own gutter for mip filtering."""
    from PIL import Image

    rng = np.random.default_rng(98)
    image = Image.new("RGB", (EDGE, EDGE))

    def put(key, pic):
        x, y, w, h = CELLS[key]
        g = min(9, h // 32)
        values = np.asarray(pic.resize((w - 2 * g, h - 2 * g)), "f")
        values *= 1.0 + rng.standard_normal((*values.shape[:2], 1), dtype="f") * 0.023
        image.paste(pixels(np.pad(values, ((g, g), (g, g), (0, 0)), mode="edge")), (x, y))

    for name, colour in WALLS.items():
        put(name, wall(rng, name, colour))
    for k in range(2):
        put(f"tag{k}", rollup(rng, k))
    for k in range(8):
        put(f"sign{k}", shop_sign(k))
    murals = Image.open(HERE / "favela_murals.jpg").convert("RGB")
    n = murals.width // 2
    for k in range(4):
        x, y = k % 2 * n, k // 2 * n
        put(f"art{k}", murals.crop((x, y, x + n, y + n)))
        put(f"shelf{k}", stock(k))
    for i, name in enumerate(PANES):
        put(name, pane(i))
    grain = scan("Concrete034", 128, 128)
    for name, colour in COLOURS.items():
        amount = 0.18 if name in ("slab", "cement", "grout", "roof", "rust") else 0.053
        put(name, pixels((1.0 + grain * amount)[..., None] * rgb(colour)))
    image.save(path, "JPEG", quality=90, subsampling=0, optimize=True)


def tile_uv(key, u, v):
    """Atlas UV with half a gutter to spare at both edges. Pure."""
    x, y, w, h = CELLS[key]
    g = min(9, h // 32)
    return (x + g + (w - 2 * g) * u) / EDGE, 1.0 - (y + g + (h - 2 * g) * v) / EDGE


class House:
    """Faces in AC axes. Wall coordinates run left to right in local X, the camera sees the front from -Z."""

    def __init__(self, role, image, offset):
        import bpy

        self.lod = role.endswith("lod")
        self.mat = bpy.data.materials.new(role)
        self.mat.use_nodes = True
        tree = self.mat.node_tree
        picture = tree.nodes.new("ShaderNodeTexImage")
        picture.image = image
        shader = tree.nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = 0.86
        tree.links.new(picture.outputs["Color"], shader.inputs["Base Color"])
        self.collection = bpy.data.collections.new(role)
        bpy.context.scene.collection.children.link(self.collection)
        self.offset = offset
        self.turn = 0
        self.origin = (0.0, 0.0)
        self.faces, self.points, self.uv = [], [], []

    def face(self, key, *points, uv=None, both=False):
        """Create a polygon with the front lettering increasing towards -X."""
        a, b = ((1, 0), (0, 1), (-1, 0), (0, -1))[self.turn]
        start = len(self.points)
        self.faces.append(tuple(range(start, start + len(points))))
        dx, dz = self.origin
        self.points.extend((dx + a * x - b * z, -dz - b * x - a * z, y) for x, y, z in points)
        if uv is None:
            uv = ((1, 1), (1, 0), (0, 0), (0, 1))[: len(points)]
        self.uv.extend(tile_uv(key, u, v) for u, v in uv)
        if both:
            self.face(key, *points[::-1], uv=uv[::-1])

    def panel(self, key, x, y, z, w, h, **kw):
        """Stand one face at local depth z, bottom at y."""
        self.face(key, (x - w / 2, y, z), (x - w / 2, y + h, z), (x + w / 2, y + h, z), (x + w / 2, y, z), **kw)

    def box(self, key, x, y, z, w, h, d, gone=()):
        """Closed prism with its foot at x,y,z. gone: sides that another face covers (front, back, top, bottom)."""
        # A handrail, window trim or a piece of fruit is smaller than one pixel at 200 m.
        # Keep the outline of each slab, canopy and starter bar for the changeover.
        if self.lod and min(w, h, d) < 0.12 and not (key == "rust" and h > 0.3):
            return
        foot = [(x + i * w / 2, y, z + j * d / 2) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
        top = [(u, y + h, v) for u, _, v in foot]
        for j, side in enumerate(("left", "front", "right", "back")):
            if side in gone:
                continue
            # Narrow reveals use only a strip of the mortar grain, so it does not smear across a long lintel.
            span = d if j % 2 == 0 else w
            u, v = min(1.0, span / h), min(1.0, h / span)
            crop = [(u, v), (u, 0), (0, 0), (0, v)] if key in COLOURS else None
            self.face(key, foot[j - 1], top[j - 1], top[j], foot[j], uv=crop)
        if "bottom" not in gone:
            self.face(key, *foot)
        if "top" not in gone:
            self.face(key, *top[::-1])

    def pole(self, key, a, b, r, n=5):
        """Narrow round extrusion from a to b."""
        if self.lod:
            return
        axis = np.subtract(b, a).astype(float)
        axis /= np.linalg.norm(axis)
        u = np.cross(axis, (1.0, 0.0, 0.0) if abs(axis[0]) < 0.9 else (0.0, 0.0, 1.0))
        u *= r / np.linalg.norm(u)
        v = np.cross(axis, u)
        ring = [u * cos(i * tau / n) + v * sin(i * tau / n) for i in range(n)]
        for i in range(n):
            self.face(key, a + ring[i - 1], a + ring[i], b + ring[i], b + ring[i - 1])

    def lathe(self, x, y, z, profile, n):
        """Connect (height, radius, finish) rings. The final ring has a lid."""
        if self.lod and profile[0][1] < 0.5:
            return
        base = []
        for j, (rise, r, key) in enumerate(profile):
            top = [(x + r * cos(a * tau / n), y + rise, z + r * sin(a * tau / n)) for a in range(n)]
            if j:
                for i in range(n):
                    self.face(key, base[i - 1], top[i - 1], top[i], base[i])
            base = top
        for i in range(n):
            self.face(key, top[i], top[i - 1], (x, y + rise, z))

    def part(self, name, *, last=False):
        """One editable piece of the house in the gallery."""
        import bpy

        if not self.faces or (self.lod and not last):
            return
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.uv_layers.new().data.foreach_set("uv", np.asarray(self.uv, "f").ravel())
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(name, mesh)
        self.collection.objects.link(obj)
        obj.location = self.offset
        self.faces, self.points, self.uv = [], [], []


# W, D and the colours upwards from the street. The last floor sometimes steps back beneath a rooftop extension.
STREET = (
    (7, 8, "ouro tijolo cal"),
    (6, 7, "rosa ceu"),
    (9, 9, "azul cinza tijolo tijolo"),
    (8, 7, "cal coral hortela"),
    (6, 8, "verde tijolo tijolo cal olaria"),
    (8, 9, "hortela cal"),
    (7, 7, "cinza tijolo ouro"),
    (9, 8, "azulejo ceu azul tijolo"),
)
HOUSES = (
    (6, 8, "coral tijolo olaria"),
    (8, 9, "lilas ouro ceu"),
    (5, 7, "cal verde cinza tijolo"),
    (7, 8, "cinza tijolo"),
    (9, 8, "areia hortela tijolo olaria tijolo"),
    (6, 7, "azul tijolo"),
    (8, 7, "cal ocre verde"),
    (7, 9, "tijolo rosa cal tijolo"),
)
HILLS = (
    (6, 7, "tijolo tijolo"),
    (7, 7, "cal ceu tijolo"),
    (8, 8, "olaria"),
    (6, 9, "tijolo cinza tijolo"),
    (8, 7, "verde tijolo"),
    (7, 9, "areia"),
    (6, 8, "cinza tijolo ouro olaria"),
    (9, 8, "tijolo coral"),
)
TOWERS = (
    (9, 9, "cinza tijolo tijolo olaria tijolo cal tijolo"),
    (8, 8, "tijolo tijolo olaria tijolo cinza"),
    (6, 8, "olaria cinza tijolo tijolo"),
    (7, 9, "tijolo tijolo olaria"),
)
FLOOR = 2.85
# While a house stands upright, the pavement follows the ramp. A metre of buried concrete
# takes up the fall under the outer end of a nine metre frontage on the steeper streets.
FOOT = 1.0
# AC draws with a near plane of 0.1 m and 24 bits of depth, which makes one step 54 mm at 300 m, the reach of a house.
# Closer faces flicker through each other. So a picture on a wall fills an exact opening of it (pierced), a face under
# another one is left out (gone), and what projects does so by at least PROUD metres.
PROUD = 0.052
DECK = 0.06
PANE = ("janela", "vidro", "cortina", "escuro")


def opening(b, x, y, z, w, h, depth, key, trim):
    """A real opening. Reveal and soffit lead to the recessed pane or the back of a shop."""
    for side in (-1, 1):
        a = x + side * w / 2
        b.face(trim, (a, y, z), (a, y + h, z), (a, y + h, z + depth), (a, y, z + depth), both=True)
    for level in (y, y + h):
        b.face(
            trim,
            (x - w / 2, level, z),
            (x + w / 2, level, z),
            (x + w / 2, level, z + depth),
            (x - w / 2, level, z + depth),
            both=True,
        )
    b.panel(key, x, y, z + depth, w, h)


def _turn(a, b, c):
    """Signed area of a flat triangle, negative when it runs clockwise. Pure."""
    return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2


def _solid(triangles):
    """Dissolve triangles without area into the neighbour along their long side. Pure.

    They arise between openings of the same height."""
    triangles = [list(t) for t in triangles]
    while flat := next((t for t in triangles if abs(_turn(*t)) < 1e-9), None):
        triangles.remove(flat)
        a, middle, c = sorted(flat)
        beside = next(t for t in triangles if a in t and c in t)
        triangles.remove(beside)
        triangles += [[middle if q == end else q for q in beside] for end in (a, c)]
    return triangles


def pierced(b, key, x, y, z, w, h, holes):
    """A wall face with its foot at x,y,z and exact openings (left, right, foot, top).

    The openings are in metres from the middle of that foot. Every triangle ends at the corners of the wall and its openings. A corner halfway along a neighbour's edge would
    let single pixels of daylight through."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon

    u, v = (min(1.0, w / h), min(1.0, h / w)) if key in COLOURS else (1.0, 1.0)
    # An opening over the full height divides the wall into two.
    split = sorted(q for q in holes if q[2] <= 0 and q[3] >= h)
    ends = [-w / 2, *(end for q in split for end in q[:2]), w / 2]
    for left, right in zip(ends[::2], ends[1::2]):
        assert right > left - 1e-6, (key, ends)
        if right - left < 0.0001:
            continue
        inside = [q for q in holes if q not in split and left < q[0] and q[1] < right]
        rings = [[(i, k), (i, m), (j, m), (j, k)] for i, j, k, m in [(left, right, 0.0, h), *inside]]
        points = [q for ring in rings for q in ring]
        area = 0.0
        for tri in _solid([points[c] for c in corners] for corners in tessellate_polygon(
            [[Vector((*q, 0.0)) for q in ring] for ring in rings]
        )):
            turn = _turn(*tri)
            area += abs(turn)
            # Clockwise like panel(), so that it faces the street.
            tri = tri if turn < 0 else tri[::-1]
            b.face(key, *((x + i, y + k, z) for i, k in tri), uv=[(u * (0.5 - i / w), v * (1 - k / h)) for i, k in tri])
        rest = h * (right - left) - sum((j - i) * (m - k) for i, j, k, m in inside)
        assert abs(area - rest) < 1e-4, (key, holes, area, rest)
    whole = [q for q in holes if -w / 2 < q[0] and q[1] < w / 2 and q[2] > 0 and q[3] < h]
    assert len(split) + len(whole) == len(holes), holes


def facade(b, key, w, y, z, holes, x=0.0):
    """A storey of wall around doors and windows, keeping the brick courses and runoff aligned over the whole floor.

    holes: (x, sill, width, height, depth, pane) from the middle of the wall. Depth 0: a picture flush with the wall."""
    pierced(b, key, x, y, z, w, FLOOR, [(u - q / 2, u + q / 2, sill, sill + h) for u, sill, q, h, _, _ in holes])
    for u, sill, width, height, depth, pane in holes:
        if depth and (not b.lod or depth > 1):
            opening(b, x + u, y + sill, z, width, height, depth, pane, "slab" if depth < 0.5 else "cement")
        else:
            b.panel(pane, x + u, y + sill, z, width, height)


def bars(b, x, y, z, w, h, tone):
    """Welded steel grilles across the recessed openings."""
    for level in (0.12, h / 2, h - 0.12):
        b.box(tone, x, y + level, z - 0.03, w + 0.04, 0.034, 0.04)
    for i in range(1, 9):
        b.box(tone, x + w * (i / 9 - 0.5), y, z - 0.045, 0.024, h, 0.026)


def ac_unit(b, x, y, z):
    """Split unit with brackets, a condenser fan, side grille and drain."""
    for dx in (-0.31, 0.31):
        b.box("steel", x + dx, y - 0.05, z - 0.21, 0.06, 0.065, 0.51)
    b.box("pvc", x, y, z - 0.235, 0.88, 0.51, 0.42, gone=() if b.lod else ("front",))
    if b.lod:
        return
    pierced(b, "pvc", x, y, z - 0.445, 0.88, 0.51, [(-0.105, 0.385, 0.01, 0.5), (-0.3805, -0.1455, 0.105, 0.415)])
    b.panel("motor", x + 0.14, y + 0.01, z - 0.445, 0.49, 0.49)
    b.panel("vent", x - 0.263, y + 0.105, z - 0.445, 0.235, 0.31)
    b.box("steel", x - 0.27, y + 0.095, z - 0.455, 0.17, 0.052, 0.022)
    b.pole("pvc", (x - 0.4, y + 0.13, z - 0.13), (x - 0.56, y - 0.38, z - 0.04), 0.026)


def laundry(b, x, y, z, w, rng):
    """Sagging washing line with pegged towels, shirts and trousers."""
    span = rng.uniform(0.53, 0.87) * w
    x += rng.uniform(-0.48, 0.48) * (w - span)
    drop = rng.uniform(0.42, 1.11)
    slope = rng.uniform(-0.22, 0.19)

    def cord(t):
        return x + span * (t - 0.5), y - drop * t * (1.0 - t) + slope * t, z

    for t in (0.0, 1.0):
        u, _, _ = cord(t)
        b.pole("steel", cord(t), (u, y - 2.28, z), 0.021)
    for i in range(7):
        b.pole("ink", cord(i / 7), cord((i + 1) / 7), 0.009, 3)
    dyes = rng.choice(
        (
            ("white", "linen", "navy", "jade", "pink", "soda", "apricot"),
            ("red", "sky", "denim", "white", "wine", "plum"),
            ("navy", "gold", "ocean", "green", "mesh", "linen"),
        )
    )
    dyes = rng.sample(dyes, len(dyes))
    left = rng.uniform(0.04, 0.3)
    for dye in dyes:
        shirt, jeans = rng.choice(((True, False), (False, True), (False, False)))
        width = 0.67 if shirt else rng.uniform(0.38, 0.47) if jeans else rng.uniform(0.45, 0.84)
        if left + width > span:
            break
        length = rng.uniform(0.79, 1.1) if jeans else rng.uniform(0.44, 0.84)
        phase = rng.random() * tau
        sway = rng.uniform(-0.09, 0.11)

        def point(a, c, left=left, width=width, phase=phase, sway=sway, length=length):
            q = a / 7.0 - 0.5
            u, v, _ = cord((left + width * (q + 0.5)) / span)
            d = 0.19 * sin(9 * q + phase) + 0.09 * sin(24 * q)
            return u + sway * c, v - length * c + 0.03 * d, z + 0.087 * c + d * (0.06 + c * 0.26)

        if b.lod:
            b.face(dye, point(0, 0), point(7, 0), point(7, 1), point(0, 1))
        for j in range(0 if b.lod else 7):
            for t, s in ((0.0, 0.32), (0.32, 1.0)):
                if t and ((shirt and j in (0, 6)) or (jeans and j == 3)):
                    continue
                b.face(dye, point(j, t), point(j + 1, t), point(j + 1, s), point(j, s), both=True)
        for dx in (0.11, 0.89):
            u, v, _ = cord((left + dx * width) / span)
            b.box("bamboo", u, v - 0.044, z, 0.03, 0.095, 0.045)
        left += width + rng.uniform(0.09, 0.32)


def distant_rail(b, x, y, z, w, metal):
    """A few continuous steel strips keep the balcony's apparent colour and height at distance."""
    for level in (0.16, 0.86):
        b.panel(metal, x, y + level, z, w, 0.135)
    # The posts stand between the strips. Their feet below the lower one are less than a pixel at this distance.
    for j in range(6):
        b.panel(metal, x + (w - 0.114) * (j / 5 - 0.5), y + 0.295, z, 0.103, 0.565)


def deck(b, key, x, y, z, w, foot, front, roofed):
    """Floor of a balcony from the wall at z to front metres before it, DECK above the storey's slab.

    foot: its underside from y, over the street only: the slab's own edge projects below the wall. roofed: it lies on
    the roof of a deeper storey. Closed at the back too, because the Library offers balconies without their house."""
    if not b.lod:
        b.box(key, x, y, z - front / 2, w, DECK, front)
    if not roofed:
        top, gone = (DECK, ("back",)) if b.lod else (0.0, ("top",))
        b.box(key, x, y + foot, z - (front + 0.0615) / 2, w, top - foot, front - 0.0615, gone=gone)


def balcony(b, x, y, z, w, rng, washing, roofed):
    """Projected slab, a handrail with end returns, laundry pole and rain pipe."""
    deck(b, "cement", x, y, z, w, -0.12, 1.12, roofed)
    b.box("tile", x, y + DECK - 0.11, z - 1.15, w, 0.11, 0.06, gone=("back",))
    metal = rng.choice(("pvc", "iron", "steel", "teal"))
    if b.lod:
        distant_rail(b, x, y, z - 1.06, w, metal)
    for dy in (0.21, 0.98):
        b.box(metal, x, y + dy, z - 1.06, w, 0.045, 0.045)
        for dx in (-w / 2 + 0.03, w / 2 - 0.03):
            b.box(metal, x + dx, y + dy, z - 0.55, 0.046, 0.045, 1.06)
    count = int(w / 0.17)
    for j in range(count + 1):
        u = (w - 0.06) * (j / count - 0.5)
        b.box(metal, x + u, y + 0.03, z - 1.06, 0.023, 0.96, 0.023)
    if washing:
        laundry(b, x, y + 2.24, z - 0.97, w - 0.2, rng)


def roof(b, x, y, z, w, d, key, slant=0.33):
    """Sloping corrugated sheets, folded eaves and timbers. Cheap single sheet across the valley."""
    n = 2 * round(w / 0.14)

    def edge(i, side):
        return x + w * (i / n - 0.5), y + (i % 2) * 0.045 + slant * side, z + d * (side - 0.5)

    if b.lod:
        b.face(key, edge(0, 0), edge(0, 1), edge(n, 1), edge(n, 0), both=True)
        return
    for i in range(n):
        b.face(key, edge(i, 0), edge(i, 1), edge(i + 1, 1), edge(i + 1, 0), both=True)
        for side in (0, 1):
            a, c = edge(i, side), edge(i + 1, side)
            b.face(
                key, a, c, (c[0], y + slant * side - 0.05, c[2]), (a[0], y + slant * side - 0.05, a[2]), both=True
            )
    for side in (-1, 1):
        b.box("plank", x, y - 0.14 + slant * (side + 1) / 2, z + side * (d / 2 - 0.13), w - 0.12, 0.13, 0.11)


def tank(b, x, y, z, light=False):
    """Blue roof cistern. Fortlev 1000 L outside dimensions, including the flared rim and lid."""
    light = light or b.lod
    profile = (
        [(0.0, 0.58, "tank"), (0.85, 0.74, "tank"), (0.97, 0.76, "tanklip")]
        if light
        else [
            (0.0, 0.575, "tank"),
            (0.055, 0.60, "tanklip"),
            (0.19, 0.62, "tank"),
            (0.21, 0.64, "tanklip"),
            (0.25, 0.63, "tank"),
            (0.55, 0.677, "tank"),
            (0.58, 0.69, "tanklip"),
            (0.61, 0.69, "tank"),
            (0.8, 0.73, "tank"),
            (0.82, 0.76, "tanklip"),
            (0.89, 0.76, "tanklip"),
            (0.97, 0.57, "tanktop"),
        ]
    )
    b.lathe(x, y, z, profile, 9 if light else 24)
    if not light:
        b.pole("pipe", (x, y + 0.12, z - 0.44), (x, y + 0.12, z - 0.88), 0.035)
        b.pole("pipe", (x, y + 0.12, z - 0.88), (x, y - 0.04, z - 0.88), 0.035)


def dish(b, x, y, z, side):
    """Parabolic dish and projecting feed arm, on a pole fixed to the roof."""
    b.pole("steel", (x, y, z), (x, y + 1.32, z), 0.041)
    axis = np.array([0.48 * side, 0.56, -0.68])
    u = np.array([0.816, 0.0, 0.576 * side])
    v = np.cross(axis, u)
    centre = np.array([x, y + 1.18, z])

    def point(radius, i):
        a = i * tau / 20
        return centre + radius * (u * cos(a) + v * sin(a)) + 0.68 * axis * radius**2

    if b.lod:
        for i in range(0, 20, 2):
            b.face("pvc", centre, point(0.42, i), point(0.42, i + 2), both=True)
        b.box("steel", x, y, z, 0.12, 1.18, 0.12)
        return
    for i in range(20):
        b.face("slab", centre, point(0.14, i), point(0.14, i + 1), both=True)
        for a, c in ((0.14, 0.28), (0.28, 0.42)):
            b.face("pvc", point(a, i), point(c, i), point(c, i + 1), point(a, i + 1), both=True)
    focus = centre + axis * 0.48
    b.pole("steel", point(0.42, 15), focus, 0.018)
    b.pole("ink", focus, focus + 0.085 * axis, 0.046)


def pot(b, x, y, z, rng):
    """Succulent or banana plant in a clay pot under the window."""
    b.lathe(x, y, z, [(0.0, 0.14, "rust"), (0.38, 0.206, "rust"), (0.45, 0.22, "iron")], 9)
    for i in range(13):
        a = i * 2.39
        spread = rng.uniform(0.14, 0.37)
        up = rng.uniform(0.28, 0.92)
        tone = rng.choice(("leaf", "grass", "light"))
        if b.lod:
            continue

        def leaf(s, t, spread=spread, a=a, up=up):
            w = 0.094 * s * sin(t * pi)
            return (
                x + spread * t * cos(a) - w * sin(a),
                y + 0.38 + up * t * (1.9 - t) - 0.034 * abs(s),
                z + spread * t * sin(a) + w * cos(a),
            )

        for t in (0.0, 0.33, 0.67):
            for side in (-1, 1):
                b.face(
                    tone,
                    leaf(side, t),
                    leaf(side, min(t + 0.33, 1.0)),
                    leaf(0, min(t + 0.33, 1.0)),
                    leaf(0, t),
                    both=True,
                )


def canopy(b, x, y, z, w, key):
    """Street awning, scalloped valance and diagonal struts."""
    for side in (-1, 1):
        u = x + side * (w * 0.5 - 0.13)
        b.pole("steel", (u, y - 0.81, z + 0.135), (u, y - 0.23, z - 1.11), 0.027)
    b.face(
        key,
        (x - w / 2, y, z),
        (x + w / 2, y, z),
        (x + w / 2, y - 0.25, z - 1.22),
        (x - w / 2, y - 0.25, z - 1.22),
        both=True,
    )
    if b.lod:
        b.panel(key, x, y - 0.43, z - 1.22, w, 0.18)
        return
    for i in range(12):
        dx = w / 12
        u = x - w * 0.5 + dx * i
        v = y - 0.25
        colour = ("linen" if i % 2 else "red") if key == "toldo" else key
        a = z - 1.22
        b.panel(colour, u + dx / 2, v - 0.1, a, dx, 0.1, both=True)
        for j in range(5):

            def arc(k, u=u, dx=dx, v=v, a=a):
                return u + dx * (0.5 - 0.5 * cos(k * pi / 5)), v - 0.1 - 0.08 * sin(k * pi / 5), a

            b.face(colour, (u + 0.5 * dx, v - 0.1, a), arc(j), arc(j + 1), both=True)


def seating(b, x, z, key):
    """A pair of moulded plastic stools in front of a counter."""
    for c in (-1, 1):
        u = x + c * 0.54
        b.box(key, u, 0.52, z, 0.35, 0.08, 0.35)
        for a in (-1, 1):
            for d in (-1, 1):
                b.pole(key, (u + 0.165 * a, 0.06, z + 0.165 * d), (u + 0.115 * a, 0.54, z + 0.115 * d), 0.026, 5)
        b.box("tile", u, 0.6, z, 0.11, 0.015, 0.11)


def fruit(b, x, z, rng):
    """Crates of mixed fruit banked up towards the shop."""
    for j, key in enumerate(("lemon", "chili", "soda", "banana")):
        u = x + (j - 1.5) * 0.81
        b.box("plank", u, 0.12, z + 0.015, 0.75, 0.66, 0.65)
        for i in range(4):
            b.box("sand", u, 0.17 + i * 0.15, z - 0.336, 0.73, 0.11, PROUD, gone=("back",))
        for i in range(4):
            for k in range(3):
                px, pz = u + (i - 1.5) * 0.17, z + (k - 1) * 0.18
                py = 0.77 + 0.024 * k + rng.uniform(-0.015, 0.035)
                b.lathe(
                    px, py, pz, [(0.0, 0.04, key), (0.064, 0.087, key), (0.132, 0.066, key), (0.155, 0.03, key)], 6
                )


def counter(b, x, z, w, index, rng):
    """The service recess of a street shop, with a different occupation behind each opening."""
    if index in (2, 6):
        return
    # The recess has a floor of its own behind the wall.
    b.box("cement", x, -FOOT, z - 0.08, w, FOOT + 0.105, 0.16, gone=("back",))
    if index == 5:
        b.box("cement", x, -FOOT, z - 0.5325, 3.42, FOOT + 0.12, 0.745)
        fruit(b, x, z - 0.5, rng)
        return
    for side in (-1, 1):
        u = x + side * (w * 0.5 - 0.31)
        b.box("steel", u, 0.1, z + 0.8, 0.55, 2.01, 0.57, gone=("front",))
        pierced(b, "steel", u, 0.1, z + 0.515, 0.55, 2.01, [(-0.235, 0.235, 0.08, 1.91)])
        b.panel(f"shelf{index % 4}", u, 0.18, z + 0.515, 0.47, 1.83)
        b.box("white", u, 1.98, z + 0.486, 0.52, 0.085, 0.048)
    b.box("madeira", x, 0.1, z + 0.29, w - 0.7, 0.87, 0.59)
    for i in range(4):
        b.box("plank", x, 0.16 + 0.19 * i, z - 0.03, w - 0.65, 0.036, 0.055)
    b.box("tile", x, 0.97, z + 0.27, w - 0.48, 0.076, 0.78)
    if index in (0, 1, 7):
        for i in range(9):
            c = rng.choice(("beer", "jade", "soda"))
            b.lathe(
                x + (i - 4) * 0.105,
                1.046,
                z + 0.13,
                [
                    (0.0, 0.043, c),
                    (0.15, 0.043, c),
                    (0.17, 0.043, "apricot"),
                    (0.21, 0.035, c),
                    (0.23, 0.017, c),
                    (0.286, 0.017, c),
                ],
                6,
            )
        b.box("cement", x, -FOOT, z - 0.565, 1.92, FOOT + 0.06, 0.81)
        seating(b, x, z - 0.68, "red" if index != 1 else "violet")
        b.panel("caderno", x + 0.98, 0.22, z - 0.115, 0.62, 0.7)
    elif index == 3:
        for i in range(3):
            b.box("pvc", x, 1.06 + 0.26 * i, z + 0.2, 2.8, 0.038, 0.52)
            for k in range(7):
                loaf = "sand" if k % 2 else "gold"
                b.box(loaf, x + (k - 3) * 0.36, 1.098 + i * 0.26, z + 0.2, 0.32, 0.11, 0.42, gone=("bottom",))
    else:
        for sign in (-1, 1):
            b.box("linen", x + 0.9 * sign, 1.05, z + 0.29, 0.66, 0.8, 0.084, gone=("front",))
            pierced(b, "linen", x + 0.9 * sign, 1.05, z + 0.248, 0.66, 0.8, [(-0.29, 0.29, 0.04, 0.76)])
            b.panel("janela", x + 0.9 * sign, 1.09, z + 0.248, 0.58, 0.72)


def shop(w, k):
    """Recessed sales floor or tagged roller shutter, beside a narrower home entrance with a poster or vent above it."""
    side = (-1) ** k
    x, door = 0.83 * side, -side * (w / 2 - 0.85)
    depth = 0.135 if k in (2, 6) else 1.65
    key = {2: "tag0", 6: "tag1"}.get(k, f"shelf{k % 4}")
    width = w - 2.24
    above = (door, 2.31, 1.04, 0.34, 0.0, "cobogo") if k % 3 else (door, 2.32, 0.45, 0.44, 0.0, "cartaz")
    return [(door, 0.13, 1.03, 2.14, 0.21, "grade" if k % 2 else "porta"), (x, 0.105, width, 2.14, depth, key), above]


def storefront(b, w, z, k, rng):
    """Mount the fascia below the projecting slab wherever the first floor has a balcony."""
    side = (-1) ** k
    x, door = 0.83 * side, -side * (w / 2 - 0.85)
    width = w - 2.24
    mount = z - (1.14 if gallery_floor(k, 1) and k not in (0, 1) else 0.14)
    for end in (-1, 1):
        length = z - mount
        b.box("steel", x + end * (width * 0.5 - 0.16), 2.52, z - length * 0.5, 0.087, 0.11, length)
    # Its box ends at the slab above the shop, whose top is level with its own.
    thick = min(0.24, z - 0.0615 - (mount - 0.12))
    b.box("steel", x, 2.27, mount - 0.12 + thick / 2, width + 0.18, 0.58, thick, gone=("front",))
    edge = width / 2 + 0.065
    pierced(b, "steel", x, 2.27, mount - 0.12, width + 0.18, 0.58, [(-edge, edge, 0.02, 0.55)])
    b.panel(f"sign{k}", x, 2.29, mount - 0.12, width + 0.13, 0.53)
    b.box("slab", door, -FOOT, z - 0.1925, 1.22, FOOT + 0.13, 0.385, gone=("back",))
    for dx in (-0.5, 0.5):
        b.box("iron", x + dx * width, 0.12, z - 0.04, 0.075, 2.18, 0.105)
    if k in (1, 3, 7):
        canopy(b, x, 2.27, z - 0.1, width + 0.25, ("toldo" if k == 3 else "denim" if k == 7 else "violet"))
    elif k in (0, 4, 5):
        roof(b, x, 2.10, z - 0.62, width + 0.3, 1.29, "rust" if k == 0 else "zinco", 0.15)
    counter(b, x, z, width, k, rng)
    b.part("Balcão e marquise")


def gallery_floor(k, level):
    """Whether floor level of street house k has a balcony. Pure."""
    return level and ((k + level) % 3 == 1 or (k in (2, 4, 5) and level == 1))


def frontage(b, y, z, w, paint, k, store, rng, roofed):
    """Street wall with a shop, mural, windows or balcony. roofed: it is set back on the roof of the storey below."""
    floor = round(y / FLOOR)
    count = 3 if w >= 7.0 and k % 3 else 2
    centres = [w * ((i + 0.5) / count - 0.5) for i in range(count)]
    width = min(1.58, w / count - 0.69)
    holes = []
    gallery = gallery_floor(k, floor)
    door = (k + floor) % count
    if not floor and store:
        facade(b, paint, w, y, z, shop(w, k))
        storefront(b, w, z, k, rng)
        return
    mural = not store and not floor and k in (8, 10, 12, 14)
    if mural:
        centres = [-w / 2 + 0.92, 0.67]
        holes = [
            (centres[0], 0.14, 1.0, 2.15, 0.22, "porta"),
            (0.81, 0.0, min(w - 2.0, 3.65), FLOOR, 0.0, f"art{(k - 8) // 2}"),
        ]
        door = 0
    else:
        for i, x in enumerate(centres):
            if (not floor or gallery) and i == door:
                holes.append((x, 0.13, 1.0, 2.14, 0.21, "grade" if k % 2 else "porta"))
            else:
                holes.append((x, 0.92, width, 1.27, 0.17, rng.choice(PANE)))
    facade(b, paint, w, y, z, holes)
    for x, sill, wide, high, depth, pane in holes:
        if pane.startswith("art"):
            continue
        if sill < 0.3:
            drop = 0 if floor else FOOT
            b.box("slab", x, y - drop, z - 0.205, wide + 0.12, drop + 0.13, 0.41, gone=("back",))
            if not floor:
                b.panel("cartaz", x - 0.69, y + 1.69, z - 0.055, 0.24, 0.31)
            continue
        # Both end at the wall: the reveal has its own sill and soffit.
        b.box("slab", x, y + sill - 0.078, z - 0.085, wide + 0.2, 0.085, 0.17, gone=("back",))
        b.box("tile" if k % 2 else "slab", x, y + sill + high, z - 0.0595, wide + 0.23, 0.113, 0.119, gone=("back",))
        if floor < 2 or k % 2:
            bars(b, x, y + sill, z, wide, high, "steel" if k % 3 else "pvc")
        if (k + floor) % 3 == 0 and x == centres[-1]:
            ac_unit(b, x, y + 0.31, z)
    if gallery:
        washing = (k, floor) in ((0, 1), (4, 3), (7, 3), (8, 2), (14, 2))
        balcony(b, 0, y, z, w - 0.19, rng, washing, roofed)
        if not washing and (floor + k) % 2 == 0:
            pot(b, (-1) ** k * (w / 2 - 0.65), y + DECK, z - 0.58, rng)
    if not floor and not mural:
        roof(b, centres[door], 2.17, z - 0.51, 1.78, 1.17, "rust" if k % 3 else "zinco", 0.23)
        u = centres[door] + (0.86 if door == 0 else -0.86)
        b.box("cement", u, -FOOT, z - 0.32, 0.62, FOOT + 0.08, 0.73)
        pot(b, u, y + 0.08, z - 0.44, rng)
    b.part(f"Piso {floor + 1} | fachada")


def back(b, key, y, z, w, k, level, hill, seed):
    """Secondary elevations, visible around hairpins and across the valley. Their pictures are flush with the wall."""
    if not hill and level == 1 and k in (1, 3) and seed % 2:
        facade(b, key, w, y, z, [(0.0, 0.045, 3.16, 2.76, 0.0, f"art{(seed // 2 + k) % 4}")])
        return
    door = hill and not level and k == 0
    panes = [(w * 0.252 * s, PANE[(seed + s + k + level) % 4]) for s in ((1,) if door else (-1, 1))]
    holes = [(x, 0.91, 1.31, 1.18, 0.0, pane) for x, pane in panes]
    if door:
        holes.append((-0.25 * w, 0.1, 1.1, 2.2, 0.0, "grade"))
    if hill or level:
        facade(b, key, w, y, z, holes)
    else:
        # A steel grille covers all but the frame of these windows.
        pierced(b, key, 0, y, z, w, FLOOR, [(x - 0.655, x + 0.655, 0.91, 2.09) for x, _ in panes])
        for x, pane in panes:
            pierced(b, pane, x, y + 0.91, z, 1.31, 1.18, [(-0.61, 0.61, 0.055, 1.135)])
            b.panel("grade", x, y + 0.965, z, 1.22, 1.08)
    if not hill:
        for x, _ in panes:
            b.box("slab", x, y + 0.82, z - 0.046, 1.47, 0.09, 0.092, gone=("back",))


def cabin(b, key, x, y, z, w, h, d, *fronts):
    """Room on a roof with a door or vent (picture, foot, width, height) flush in its front and in its back."""
    b.box(key, x, y, z, w, h, d, gone=("front", "back"))
    for side, (pane, foot, wide, high) in zip((1, -1), fronts, strict=True):
        b.turn = 1 - side
        pierced(b, key, side * x, y, side * z - d / 2, w, h, [(-wide / 2, wide / 2, foot, foot + high)])
        b.panel(pane, side * x, y + foot, side * z - d / 2, wide, high)
    b.turn = 0


def hill_roof(b, w, d, y, k):
    """Keep the rooftop silhouettes at distance with a tiny footprint in the skyline budget."""
    side = (-1) ** k
    tank_x = side * (w / 2 - 0.95)
    if k % 2:
        door, window = ("porta", 0.02, 0.84, 1.88), ("vidro", 0.65, 1.19, 0.97)
        cabin(b, "olaria", w * 0.16, y, 0.5, w * 0.48, 2.0, d * 0.54, door, window)
        b.box("roof", w * 0.16, y + 1.93, 0.5, w * 0.48 + 0.12, 0.17, d * 0.54 + 0.12)
    elif k % 4 == 0:
        b.box("zinco", 0, y + 1.8, 0.24, w - 0.21, 0.17, d - 0.8)
        for u in (-1, 1):
            for v in (-1, 1):
                b.box("cement", u * (w / 2 - 0.34), y, 0.24 + v * (d / 2 - 0.62), 0.19, 1.83, 0.19)
    if k != 21:
        tank(b, tank_x, y, -d / 2 + 1.12, True)
    for sign in (-1, 1):
        b.box("cement", 0, y, sign * (d / 2 - 0.064), w, 0.32, 0.13)
    if k % 3:
        b.pole("steel", (tank_x, y, d / 2 - 0.47), (tank_x, y + 3.19, d / 2 - 0.47), 0.034, 4)
        b.box("steel", tank_x, y + 3.11, d / 2 - 0.47, 1.32, 0.048, 0.045)


def terrace(b, w, d, y, k, rng):
    """A partial rooftop storey, a covered drying terrace or a bare slab with starter bars."""
    side = (-1) ** k
    z = d / 2
    for angle in range(4):
        b.turn = angle
        width, depth = (w, d) if angle % 2 == 0 else (d, w)
        b.box("cement", 0, y, -depth / 2 + 0.07, width - 0.28 * (angle % 2), 0.28, 0.14, gone=("top",))
        b.box("slab", 0, y + 0.28, -depth / 2 + 0.07, width + (0.04 if angle % 2 == 0 else -0.32), 0.045, 0.18)
    b.turn = 0
    if k % 3 == 0:
        roof(b, 0, y + 1.98, 0, w + 0.12, d + 0.12, rng.choice(("zinco", "roof", "rust")))
        for s in (-1, 1):
            for end in (-1, 1):
                b.box("cement", s * (w * 0.5 - 0.23), y, end * (z - 0.22), 0.18, 2.23 + end * 0.167, 0.18)
        if k == 12:
            laundry(b, 0, y + 1.74, -z + 0.23, w - 0.52, rng)
    elif k % 3 == 1:
        x = 0.205 * w * side
        door, vent = ("porta", 0.04, 1.01, 2.02), ("cobogo", 1.22, 1.03, 0.72)
        cabin(b, "tijolo", x, y, 0.37, w * 0.48, 2.47, d * 0.64, door, vent)
        b.box("plank", x, y + 2.42, 0.37 + d * 0.32, w * 0.48, 0.29, 0.12)
        roof(b, x, y + 2.42, 0.37, w * 0.51, d * 0.71, "roof")
    else:
        for s in (-1, 1):
            for e in (-1, 1):
                x, v = (w * 0.5 - 0.21) * s, (d * 0.5 - 0.21) * e
                b.box("cement", x, y, v, 0.24, 0.62, 0.24)
                for i in (-1, 1):
                    b.box("rust", x + 0.077 * i, y + 0.62, v, 0.024, rng.uniform(0.36, 1.12), 0.026)
    b.part("Laje e cobertura")
    tank(b, -side * (w * 0.5 - 1.16), y, -z + 1.27)
    if k % 4 == 0:
        tank(b, -side * (w * 0.5 - 1.16), y, -z + 3.0)
    if k % 3:
        dish(b, w * 0.5 * side - 0.84 * side, y, -z + 0.76, side)
    b.part("Reservatório e antena")


def hill_footing(b, w, d, bottom, k):
    """A lower floor opens to the slope beneath the road entrance. The plinth below stays closed."""
    b.box("cinza", 0, bottom, 0, w, -bottom - FLOOR, d)
    for side in range(4):
        b.turn = side
        span, depth = (d, w) if side % 2 else (w, d)
        if side:
            back(b, "tijolo", -FLOOR, -depth / 2, span, side, -1, True, k)
        else:
            b.panel("tijolo", 0, -FLOOR, -depth / 2, span, FLOOR)
    b.turn = 0
    b.box("cement", 0, -0.17, 0, w + 0.12, 0.17, d + 0.12)


def flag(b, y, z):
    """Cloth draped over the rail. Separate faces prevent dark coplanar shadowing."""
    if b.lod:
        b.panel("brasil", 0, y, z - 0.04, 1.29, 0.89)
        return
    for side in (-1, 1):

        def point(t, h, side=side):
            fold = 0.023 * sin(t * 9 * pi) + 0.019 * sin(t * 4 * pi)
            return 1.29 * (t - 0.5), y + 0.89 * h + 0.2 * fold, z + side * 0.005 - (1.0 - h) * (0.055 + fold)

        for i in range(16):
            a, c = i / 16, (i + 1) / 16
            if side == 1:
                a, c = c, a
            b.face(
                "brasil",
                point(a, 0),
                point(a, 1),
                point(c, 1),
                point(c, 0),
                uv=((1 - a, 1), (1 - a, 0), (1 - c, 0), (1 - c, 1)),
            )


def build_house(b, spec, k):
    """Build one shopfront, one home or one lighter variant for the hillside."""
    w, d, palette = spec
    store, hill = k < 8, k >= 16
    rng = Random(765 + k)
    paint = palette.split()
    bottom = -8 if hill else -4
    if hill:
        hill_footing(b, w, d, bottom, k)
    else:
        b.box("cinza" if k % 2 else "tijolo", 0, bottom, 0, w, -bottom, d)
    b.part("Fundação")
    z = -d / 2
    for level, key in enumerate(paint):
        y = level * FLOOR
        if level and level == len(paint) - 1 and k % 4 in (0, 1):
            z += 1.28
        for side in range(4):
            b.turn = side
            width, depth = (w, d) if not side % 2 else (d, w)
            u = 0.0
            if side % 2:
                width = d / 2 - z
                u = (d / 2 + z) * (0.5 if side == 1 else -0.5)
            if not side and not hill:
                frontage(b, y, z, w, key, k, store, rng, z > -d / 2)
                continue
            wall = "olaria" if key == "azulejo" else key
            offset = z if not side else -depth / 2
            if side % 2 and z > -d / 2:
                # The last side window sits inside the shorter set-back storey.
                facade(b, wall, width, y, offset, [(0.0, 1.0, 1.21, 1.1, 0.0, "vidro")], u)
            else:
                back(b, wall, y, offset, width, side, level, hill, k)
        b.turn = 0
        b.box("slab" if level % 2 else "cement", 0, y + FLOOR - 0.142, 0, w + 0.108, 0.142, d + 0.123)
        if not hill and key in ("tijolo", "olaria"):
            for s in (-1, 1):
                b.box("cement", s * (w / 2 + PROUD - 0.125), y, z + 0.03, 0.25, FLOOR - 0.138, 0.22)
        b.part(f"Piso {level + 1} | alvenaria e laje")
    h = len(paint) * FLOOR
    if hill:
        hill_roof(b, w, d, h, k)
        return
    # Long PVC rain pipes with couplings, pinned against the corner and stopping above the pavement.
    x = (-1) ** k * (w / 2 - 0.11)
    start = 0.25
    high = h - (FLOOR if z > -d / 2 else 0.0)
    b.pole("pvc", (x, start, -d / 2 - 0.164), (x, high, -d / 2 - 0.164), 0.052, 8)
    for i in range(int(high)):
        b.box("steel", x, i + 0.52, -d / 2 - 0.12, 0.13, 0.048, 0.215)
    if k == 9:
        flag(b, FLOOR + 0.14, -d / 2 - 1.087)
    b.part("Tubulação")
    terrace(b, w, d, h, k, rng)


def stairs(b, y, z, w):
    """External stair to the first home, with a concrete landing and a continuous steel rail."""
    count = 17
    step = (w - 2.6) / count
    if b.lod:
        start, end = w / 2 - 0.23, -w / 2 + 2.37
        b.box("cement", start - step / 2, y - FOOT, z - 0.65, step, FOOT, 0.96)
        b.face(
            "slab",
            (start, y, z - 1.19),
            (start, y - 0.31, z - 1.19),
            (end, y + FLOOR - 0.31, z - 1.19),
            (end, y + FLOOR, z - 1.19),
        )
        b.face(
            "slab",
            (start, y, z - 1.19),
            (end, y + FLOOR, z - 1.19),
            (end, y + FLOOR, z - 0.11),
            (start, y, z - 0.11),
        )
        b.face(
            "cement",
            (start, y - 0.31, z - 0.11),
            (end, y + FLOOR - 0.31, z - 0.11),
            (end, y + FLOOR - 0.31, z - 1.19),
            (start, y - 0.31, z - 1.19),
        )
        b.box("cement", -w / 2 + 1.23, y + FLOOR - 0.23, z - 0.655, 2.4, 0.23, 1.19)
        return
    for j in range(count):
        x = w / 2 - 0.23 - (j + 0.5) * step
        h = (j + 1) * FLOOR / count
        base = y + h - 0.29 if j else y - FOOT
        b.box("cement", x, base, z - 0.65, step + 0.003, y + h - 0.044 - base, 1.08, gone=("top",))
        b.box("slab", x, y + h - 0.044, z - 0.65, step + 0.016, 0.044, 1.13)
        if j % 2 == 0:
            b.pole("steel", (x, y + h, z - 1.11), (x, y + h + 0.95, z - 1.11), 0.027)
    b.pole("steel", (w / 2 - 0.23, y + 0.95, z - 1.11), (-w / 2 + 2.37, y + FLOOR + 0.95, z - 1.11), 0.036)
    b.box("cement", -w / 2 + 1.196, y + FLOOR - 0.23, z - 0.655, 2.332, 0.23, 1.19)
    for x in (-w / 2 + 0.24, -w / 2 + 2.21):
        b.box("cinza", x, y - FOOT, z - 1.05, 0.23, FOOT + FLOOR - 0.23, 0.22)
    b.box("steel", -w / 2 + 1.22, y + FLOOR + 0.94, z - 1.11, 2.37, 0.054, 0.054)
    for j in range(10):
        b.box("steel", -w / 2 + 0.12 + j * 0.237, y + FLOOR, z - 1.11, 0.033, 0.95, 0.033)


def ironwork(b, x, y, z, w, style, roofed):
    """Street-specific balcony fronts. A diamond lattice, paired scrolls and a grille over perforated brickwork.

    roofed: the balcony lies on the roof of the deeper storey below."""
    metal = ("steel", "iron", "pvc", "teal")[style]
    face = z - 1.21
    deck(b, "grout", x, y, z, w, -0.196, 1.255 if b.lod else 1.1825, roofed)
    if b.lod:
        distant_rail(b, x, y, face, w, metal)
        return
    b.box("slab", x, y + DECK - 0.1, z - 1.25, w, 0.10, 0.135, gone=("back",))
    for end in (-1, 1):
        u = x + (w / 2 - 0.055) * end
        b.box("cement", u, y + DECK, z - 0.63, 0.098, 0.86 - DECK, 1.12)
        b.box(metal, u, y + 0.88, z - 0.59, 0.074, 0.061, 1.24)
        if not roofed:
            b.box("cement", u, y - 0.53, z - 0.455, 0.14, 0.334, 0.77)
    for level in (0.14, 0.82, 0.955):
        b.box(metal, x, y + level, face, w, 0.053, 0.056)
    n = round(w / 0.73)
    pitch = (w - 0.11) / n
    for j in range(n + 1):
        u = x - (w - 0.11) / 2 + j * pitch
        b.box(metal, u, y, face, 0.048, 0.96, 0.048)
        if j == n:
            break
        if style in (0, 3):
            for side in (-1, 1):
                for row in (-1, 1):
                    a = (u + pitch * (0.5 + 0.47 * side), y + 0.51, face)
                    c = (u + pitch * 0.5, y + 0.51 + 0.31 * row, face)
                    b.pole(metal, a, c, 0.021)
            if style == 3:
                b.box(metal, u + pitch * 0.5, y + 0.16, face, 0.03, 0.69, 0.03)
        elif style == 1:
            for mirror in (-1, 1):
                for i in range(11):

                    def point(k, u=u, mirror=mirror):
                        t = k / 11
                        a = 1.5 * pi * t
                        return (
                            u + pitch * (0.5 + mirror * (0.32 - 0.28 * t) * sin(a)),
                            y + 0.5 + 0.31 * cos(a),
                            face,
                        )

                    b.pole(metal, point(i), point(i + 1), 0.018, 4)
        else:
            b.box("rust", u + pitch / 2, y + 0.03, face + 0.087, pitch - 0.035, 0.65, 0.124, gone=("front",))
            hole = (0.02 - pitch / 2, pitch / 2 - 0.02, 0.034, 0.604)
            pierced(b, "rust", u + pitch / 2, y + 0.03, face + 0.025, pitch - 0.035, 0.65, [hole])
            b.panel("cobogo", u + pitch / 2, y + 0.064, face + 0.025, pitch - 0.04, 0.57)


def tower_floor(b, k, w, d, level, paint, rng, roofed):
    """The exposed posts, rain-darkened brick and hanging galleries of the taller street elevations."""
    y, z = level * FLOOR, -d / 2
    gate = not level and k == 1
    landing = k == 0 and level == 1
    stair = k == 0 and level < 2
    if gate:
        holes = [(-2.87, 0.11, 1.19, 2.16, 0.22, "porta"), (0.96, 0.08, 5.08, 2.54, 0.18, "metal")]
    elif stair:
        holes = [(-w / 2 + 1.08, 0.12, 1.06, 2.16, 0.16, "grade"), (0.0, 1.26, 1.62, 0.73, 0.11, "cobogo")]
        if level:
            holes += [(w * 0.29, 0.89, 1.22, 1.15, 0.17, "janela")]
    else:
        door = w * 0.258 * (-1) ** k
        holes = [
            (door, 0.13, 1.02, 2.13, 0.185, "porta" if level % 2 else "grade"),
            (-door, 0.93, 1.42, 1.16, 0.18, rng.choice(PANE)),
        ]
        if w > 7.0:
            holes.append((0.0, 1.04, 1.18, 1.0, 0.165, "vidro"))
    facade(b, paint, w, y, z, holes)
    for u, sill, width, height, depth, pane in holes:
        if pane not in PANE:
            continue
        b.box("slab", u, y + sill - 0.085, z - 0.0955, width + 0.18, 0.089, 0.191, gone=("back",))
        if level < 3:
            bars(b, u, y + sill, z, width, height, "iron")
    for s in (-1, 1):
        if b.lod:
            b.panel("cement", s * (w * 0.5 + PROUD - 0.12), y, z - 0.068, 0.24, FLOOR - 0.118)
        else:
            b.box("cement", s * (w * 0.5 + PROUD - 0.12), y, z + 0.037, 0.24, FLOOR - 0.118, 0.21)
            b.box("grout", s * (w * 0.5 + PROUD - 0.075), y, -0.42, 0.15, FLOOR - 0.118, 0.19)
    if stair and not landing:
        stairs(b, y, z, w)
        b.box("cement", -w / 2 + 1.08, y - FOOT, z - 0.275, 1.23, FOOT + 0.12, 0.55, gone=("back",))
    elif level and not landing:
        ironwork(b, 0, y, z, w - 0.19, k, roofed)
        if (k, level) in ((0, 4), (2, 1)):
            laundry(b, 0, y + 2.24, z - 0.91, w - 0.6, rng)
        elif level % 2:
            pot(b, (-1) ** k * (w * 0.5 - 0.61), y + DECK, z - 0.56, rng)
    elif not stair:
        b.box("cement", 0, y - FOOT, z - 0.275, w - 0.25, FOOT + 0.12, 0.55, gone=("back",))
        if k == 1:
            b.panel("cartaz", -2.02, 0.91, z - 0.057, 0.42, 0.49)
        else:
            u = w * 0.258 * (-1) ** k
            roof(b, u, 2.25, z - 0.6, 1.99, 1.22, "zinco", 0.13)
    for side in (1, 2, 3):
        b.turn = side
        span, depth = (d, w) if side % 2 else (w, d)
        back(b, paint, y, -depth / 2, span, side, level, False, 4 + k)
    b.turn = 0
    b.box("cement", 0, y + FLOOR - 0.15, 0, w + 0.12, 0.15, d + 0.12)
    b.part(f"Laje {level + 1} | concreto e tijolo aparente")


def tower(b, spec, k):
    """A narrow house among rough brick additions, or a terraced tower with a roof on each setback."""
    width, depth, palette = spec
    b.box("cinza", 0, -4, 0, width, 4.0, depth)
    b.part("Fundação")
    rng = Random(78 + k)
    for level, paint in enumerate(palette.split()):
        # Add each later storey against the back wall. A metre of slab stays open as a balcony.
        step = (int(level >= 3) + int(level >= 5)) if k == 0 else int(level >= 3)
        w, d = width - 0.82 * step, depth - 1.12 * step
        b.origin = 0.29 * step, 0.56 * step
        tower_floor(b, k, w, d, level, paint, rng, level in ((3, 5) if k == 0 else (3,)))
    terrace(b, w, d, (level + 1) * FLOOR, k, rng)


def render(bpy, offsets, out):
    """Render the exported scale from street and roof level, without the foundations."""
    from mathutils import Vector

    scene = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=280.0)
    floor = bpy.context.object
    floor.location.z = 0.012
    ground = bpy.data.materials.new("Piso")
    ground.diffuse_color = (0.19, 0.175, 0.164, 1.0)
    floor.data.materials.append(ground)
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    scene.world = bpy.data.worlds.new("Dia")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.58, 0.76, 0.98, 1.0)
    bpy.ops.object.light_add(type="SUN", rotation=(-0.7, 0.45, -0.08))
    sun = bpy.context.object.data
    sun.angle = 0.099
    sun.energy = 3.58
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 6
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.resolution_x, scene.render.resolution_y = 1680, 860
    for i, (p, t, lens) in enumerate(
        (
            ((11, 31, 5.1), (8, 0, 6.2), 36),
            ((-15, 29, 4.0), (-12, 0, 5.0), 34),
            ((11, 5, 4.7), (10, -24, 5.7), 33),
            ((-18, 3, 7.0), (-16, -24, 5.7), 30),
            ((0, -14, 16.0), (0, -48, 5), 20),
            ((23, 66, 34.0), (0, -20, 5.0), 54),
            ((4, -35, 9.0), (0, -72, 10.6), 24),
            ((-22, 8, 2.0), (-1, 4, 3.8), 31),
            ((-19, -12, 1.58), (-24, -20, 2.38), 29),
            ((27, 22, 18.0), (11, 0, 9.0), 30),
            ((-14, 206, 8.0), (-8, 0, 6.0), 180),
            ((10, 138, 20.0), (0, -72, 10.6), 139),
        )
    ):
        for obj, (_, oy, _) in offsets.items():
            lod = obj.active_material.name.endswith("lod")
            obj.hide_render = (
                lod != (i >= 10) or oy >= p[1] - 6.0 or (i == 4 and oy != -48.0) or (i in (6, 11) and oy != -72.0)
            )
        cam.location = p
        cam.data.lens = lens
        cam.rotation_euler = (Vector(t) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out / f"rio{i}.png")
        bpy.ops.render.render(write_still=True)


def build(sheet, out=None):
    """Save editable house groups and then zero their display positions for the game."""
    import bpy
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    image = bpy.data.images.load(sheet)
    image.pack()
    image.filepath = "//favelas.jpg"
    image.packed_files[0].filepath = image.filepath
    offsets = {}
    for j, (prefix, specs) in enumerate((("loja", STREET), ("casa", HOUSES), ("morro", HILLS), ("laje", TOWERS))):
        left = -0.5 * sum(spec[0] + 0.31 for spec in specs)
        for i, spec in enumerate(specs):
            offset = left + spec[0] * 0.5, -j * 24.0, 0.0
            for suffix in ("",) if prefix == "morro" else ("", "lod"):
                b = House(prefix + str(i) + suffix, image, offset)
                if j == 3:
                    tower(b, spec, i)
                else:
                    build_house(b, spec, 8 * j + i)
                b.part(b.mat.name if b.lod else "Laje", last=True)
                for obj in b.collection.objects:
                    offsets[obj] = offset
                b.collection.hide_viewport = b.lod
            left += spec[0] + 0.31
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.type = "SOLID"
            view.shading.color_type = "TEXTURE"
            view.shading.show_cavity = True
            view.overlay.show_overlays = False
            view.region_3d.view_rotation = Vector((-0.31, -1, -0.28)).to_track_quat("-Z", "Y")
            view.region_3d.view_location = (0, -3.0, 6.0)
            view.region_3d.view_distance = 51.0
    # A removable pavement shows the street datum in Blender while leaving the foundations editable.
    bpy.ops.mesh.primitive_plane_add(size=220.0)
    ground = bpy.context.object
    ground.name = "Rua | Apenas na galeria"
    ground.location.z = 0.012
    ground.data.materials.append(bpy.data.materials.new("Asfalto"))
    ground.data.materials[0].diffuse_color = (0.18, 0.166, 0.144, 1.0)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "song-favelas.blend"), compress=True, relative_remap=False)
    bpy.data.objects.remove(ground, do_unlink=True)
    for collection in bpy.data.collections:
        collection.hide_viewport = False
    for obj in offsets:
        obj.location = (0.0, 0.0, 0.0)
    bpy.ops.export_scene.gltf(
        filepath=str(ASSETS / "music/favelas.glb"),
        export_format="GLB",
        export_animations=False,
        export_image_format="AUTO",
    )
    if out:
        for obj, pos in offsets.items():
            obj.location = pos
        render(bpy, offsets, Path(out))


if __name__ == "__main__":
    if "bpy" in sys.modules:
        build(*sys.argv[sys.argv.index("--") + 1 :])
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "favelas.jpg"
            atlas(path)
            subprocess.run(
                ["blender", "-b", "--python-exit-code", "1", "-P", __file__, "--", str(path), *sys.argv[1:]],
                check=True,
            )
