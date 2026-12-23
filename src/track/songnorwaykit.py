"""Norway's Blender models as one CSP library: their paints, a distant copy of the large ones and the file that
map2lap_norway.lua reads.

tools/data/music/build_norway.py models them; its material names are keys of SURFACES, SOLID and GLOW, its UVs are metres.
Plain colours share one palette sheet, and beyond FAR metres a whole model wears that sheet: a village on the far shore
costs a draw call or two per house. What shines is a material of its own that the script lights at dusk."""
from functools import lru_cache
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app.paths import ROOT
from track import kn5, songalpine, songalpinepit, songbuild, songcache, songplaces, songstructures

# Photo, metres per repeat, the colour its mean is brought to and how much of its own colour variation stays.
SURFACES = {"red": ("WoodSiding012", 2.4, (122, 30, 25), .35), "ochre": ("WoodSiding012", 2.4, (158, 104, 42), .35),
            "clapboard": ("WoodSiding012", 2.4, (206, 206, 200), .25), "teal": ("WoodSiding012", 2.4, (48, 92, 98), .3),
            "tarred": ("Planks037A", 2., (46, 40, 36), .5), "timber": ("Planks023A", 1.5, (88, 84, 80), .8),
            "slate": ("AlpineShingles", 2., (74, 78, 84), .5), "stone": ("Bricks113A", 2.5, (104, 106, 110), .5),
            "concrete": ("Concrete034", 4., (150, 152, 154), .5), "snow": ("snow_02", 3., (214, 222, 234), .6),
            "rock": ("seaside_rock", 3., (78, 80, 86), .5)}
SOLID = {"white": (222, 224, 224), "grey": (112, 118, 124), "steel": (120, 126, 132), "galvanised": (138, 144, 150),
         "iron": (30, 31, 34), "iron_red": (164, 30, 24), "iron_white": (224, 226, 226), "glass": (32, 42, 52), "ice": (158, 196, 214),
         "orange": (222, 96, 24), "blue": (30, 66, 120), "rubber": (24, 24, 26), "fish": (164, 150, 120), "gold": (196, 156, 66),
         "dark": (28, 32, 42), "green": (34, 74, 54), "reflector": (232, 232, 220), "sign_blue": (18, 52, 128),
         "red_flag": (178, 18, 36), "blue_flag": (0, 32, 92)}
# Colour by day, and what it sends out after dusk: warm rooms, lamps and the marks of shipping.
GLOW = {"window": ((168, 132, 84), (1.7, 1.02, .42)), "lamp": ((236, 222, 196), (2., 1.5, .85)), "beacon": ((244, 236, 214), (4., 3.4, 2.3)),
        "redlight": ((170, 30, 24), (2.4, .12, .07)), "greenlight": ((30, 150, 80), (.1, 1.8, .6))}
SHINY = ("glass", "ice", "steel", "galvanised")
# RAIL: the palette once more for songscenery, since a KN5 holds each picture's name once.
SWATCHES, PALETTE, RAIL = 8, "norway_palette.png", "norway_rail.png"
# Models that are seen from far away, and the distance beyond which they wear the palette alone.
FAR = {"rorbu": 130., "cottage": 130., "villa": 150., "barn": 150., "warehouse": 170., "church": 220., "lighthouse": 260., "sjark": 90.,
       "quay": 110., "rack": 120., "ship": 500., "icefall": 160., "parapet": 90., "rail": 70., "bank": 80., "boulders": 90.}
PIXELS = 1024


@lru_cache(maxsize=1)
def models():
    """The kit as {model: {paint: (positions, normals, uv in metres, triangles)}}. Pure."""
    model = songstructures._model("norway")
    result = {}
    for instance in model.instances:
        role, key = model.document["nodes"][instance.node]["name"].rsplit(" ", 1)
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        for index in instance.primitives:
            part = model.primitives[index]
            uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
            result.setdefault(role, {})[key] = (part.positions @ turn.T+shift, part.normals @ turn.T, uv,
                                                np.asarray(part.indices).reshape(-1, 3))
    return result


def _photo(scan, suffix):
    """A scan's map at PIXELS a side as float RGB. Pure."""
    file = Path(ROOT, "assets/textures", scan, f"{scan}_2K-JPG_{suffix}.jpg")
    if not file.is_file():
        raise FileNotFoundError(f"{file} is missing: run tools/get_textures.py")
    return np.asarray(Image.open(file).convert("RGB").resize((PIXELS, PIXELS), Image.Resampling.BOX), "f")


@lru_cache(maxsize=None)
def photo(key):
    """The painted photo of a SURFACES entry as JPEG bytes, for Track Studio. Pure."""
    stream = io.BytesIO()
    Image.fromarray(np.clip(_painted(key), 0., 255.).astype("uint8")).save(stream, "JPEG", quality=92)
    return stream.getvalue()


def _dds(pixels):
    """Pixels as a mipped DDS. Pure."""
    stream = io.BytesIO()
    Image.fromarray(np.clip(pixels, 0., 255.).astype("uint8")).save(stream, "PNG", compress_level=0)
    return songalpine.mipped(stream.getvalue())


def _painted(key):
    """The photo of a SURFACES entry in its paint: its light and dark stay, its own hue gives way. Pure."""
    scan, _, paint, own = SURFACES[key]
    photo = _photo(scan, "Color")
    grey = photo.mean(axis=2, keepdims=True)
    mean = grey.mean()
    # Snow hardly varies in brightness. Raising it in proportion would turn its specks into dirt.
    contrast = .45 if key in ("snow", "clapboard") else .9
    tone = 1.+contrast*(grey/mean-1.)
    return (tone+own*(photo-grey)/mean)*np.array(paint, "f")


@lru_cache(maxsize=None)
@songcache.stored
def _colour(key):
    """_painted as DDS. Pure."""
    return _dds(_painted(key))


@lru_cache(maxsize=None)
@songcache.stored
def _normal(scan):
    """A scan's DirectX normal map as DDS. Pure."""
    return _dds(_photo(scan, "NormalDX"))


def _keys():
    """Every paint in palette order. Pure."""
    return (*SURFACES, *SOLID, *GLOW)


def _swatch(key):
    """UV of the middle of a paint's swatch on the palette, v counted upwards as obj_to_kn5 expects it. Pure."""
    k = _keys().index(key)
    return (np.array((k % SWATCHES, k//SWATCHES))+.5)/SWATCHES*[1., -1.]


@lru_cache(maxsize=1)
def palette():
    """One flat sheet with every paint: PNG bytes. Pure."""
    cells = np.zeros((SWATCHES, SWATCHES, 3), "uint8")
    for k, key in enumerate(_keys()):
        cells[k//SWATCHES, k % SWATCHES] = SURFACES[key][2] if key in SURFACES else SOLID[key] if key in SOLID else GLOW[key][0]
    stream = io.BytesIO()
    Image.fromarray(cells.repeat(16, axis=0).repeat(16, axis=1)).save(stream, "PNG")
    return stream.getvalue()


class Shop:
    """Collects the materials and images that a KN5 uses. first: index of the first one in the file. lit: whether what
    shines does so by day too, for models inside the track's own file, which no script lights."""

    def __init__(self, first=0, lit=False):
        self.first, self.lit, self.materials, self.images, self.index = first, lit, [], {}, {}

    def get(self, key):
        """Index of the material for a paint, "palette" or "shiny"."""
        if key in self.index:
            return self.index[key]
        if key in SURFACES:
            songbuild.checkpoint()
            scan = SURFACES[key][0]
            # The ground has a norway_snow.dds of its own.
            colour, normal = f"norway_paint_{key}.dds", f"norway_paint_{scan.lower()}_nm.dds"
            paint = songalpine._material("norway_"+key, colour)
            paint.shader = "ksPerPixelNM"
            paint.maps.append(("txNormal", 1, normal))
            self.images.update({colour: _colour(key), normal: _normal(scan)})
        else:
            paint = songalpine._material("norway_"+key, PALETTE)
            self.images[PALETTE] = palette()
            if key == "shiny":
                polish = {"ksSpecular": .55, "ksSpecularEXP": 45.}
                paint.props = [(name, polish.get(name, value), *rest) for name, value, *rest in paint.props]
            if key in GLOW:
                paint.props.append(("ksEmissive", 0., (0., 0.), GLOW[key][1] if self.lit else (0., 0., 0.), (0., 0., 0., 0.)))
        self.index[key] = self.first+len(self.materials)
        self.materials.append(paint)
        return self.index[key]


@lru_cache(maxsize=1)
def guardrail():
    """Four metres of the steel guardrail on the palette alone, without its snow, for songrails: (vertices, triangles).
    Its beam faces -z. The banks beside the road carry the snow there. Pure."""
    p, n, uv, faces = _joined([(p, n, np.broadcast_to(_swatch(key)*[1., -1.], (len(p), 2)), t)
                               for key, (p, n, _, t) in models()["rail"].items() if key != "snow"])
    vertices = np.zeros(len(p), [("pos", "<f4", 3), ("normal", "<f4", 3), ("uv", "<f4", 2)])
    vertices["pos"], vertices["normal"], vertices["uv"] = p, n, uv
    return vertices, faces


def _joined(parts):
    """Several (positions, normals, uv, triangles) as one. Pure."""
    first = np.cumsum([0]+[len(p[0]) for p in parts[:-1]])
    return (*(np.concatenate([p[k] for p in parts]) for k in range(3)), np.concatenate([p[3]+a for p, a in zip(parts, first)]))


def pieces(finishes, plain=False):
    """A model's parts by material: {material key: (positions, normals, uv, triangles)}. plain: on the palette alone, but
    for what shines. Pure."""
    groups = {}
    for key, (p, n, uv, t) in finishes.items():
        if key in SURFACES and not plain:
            groups[key] = [(p, n, uv/SURFACES[key][1], t)]
            continue
        group = key if key in GLOW else "shiny" if key in SHINY and not plain else "palette"
        groups.setdefault(group, []).append((p, n, np.broadcast_to(_swatch(key), (len(p), 2)), t))
    return {key: _joined(parts) for key, parts in groups.items()}


def far(role):
    """Metres beyond which a model shows its plain copy, or None. Pure."""
    return next((d for name, d in FAR.items() if role.startswith(name)), None)


def library(ext, rows, **scene):
    """Write the models that rows use to ext/map2lap_norway.kn5, and rows with scene's values for the Lua script.

    rows: [role, x, y, z, side, up, look], as songtown.put makes them."""
    shop, root, distant = Shop(), kn5.Node(1, "norway", 1, matrix=tuple(np.eye(4).ravel())), []
    for role in sorted({row[0] for row in rows}):
        songbuild.checkpoint()
        for suffix in ("", "far") if far(role) else ("",):
            for key, (p, n, uv, t) in pieces(models()[role], plain=bool(suffix)).items():
                part = f"glow_{key}" if key in GLOW else key
                nodes = songalpinepit._mesh(f"nocol_norway_{role}{suffix}_{part}", shop.get(key), p, uv, t, n)
                root.children += nodes
                distant += nodes if suffix else []
    songplaces.simplify(distant)
    kn5.write(ext/"map2lap_norway.kn5", list(shop.images.items()), shop.materials, root)
    limits = {role: far(role) for role in {row[0] for row in rows} if far(role)}
    glow = {key: light for key, (_, light) in GLOW.items()}
    (ext/"map2lap_norway.json").write_text(json.dumps({"rows": rows, "far": limits, "glow": glow, **scene}, allow_nan=False,
                                                      separators=(",", ":")))
    songplaces.install(ext)
