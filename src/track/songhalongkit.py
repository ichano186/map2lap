"""The Ha Long models as one CSP library: their paints, their three levels of detail and the file the Lua script reads.

A house wears up to thirty paints. Plain colours therefore share one palette sheet, and beyond the last detail distance
the whole model wears that sheet, so a village on the far shore costs one draw call per house.
"""

from functools import lru_cache
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app.paths import ROOT
from track import kn5, songalpine, songalpinepit, songbuild, songhalongpaint, songstructures

SURFACES, SOLID = songhalongpaint.SURFACES, songhalongpaint.SOLID
TOWERS = ("needle", "dome", "wall", "stack", "table", "fin", "islet", "arch")
# The towers and the mountain that carries a road tunnel, which songhalongbay bends along each road.
ROCK = (*TOWERS, "tunnel")
# Houses whose windows light up at night (songrooms), those on rafts included.
HOMES = ("tube", "merchant", "stilt", "float")
BUFFALO = ("buffalograze", "buffalostand", "buffalolie")
# What glows after dark, on a material of its own.
GLOW = tuple(k for k in SOLID if k.startswith("lantern_") or k == "window")
# Half the width in metres of the tunnel's bore as sculpted.
BORE = 14.5
# Metres of rock per repeat of the close-up grain.
GRAIN = 5.5
SWATCHES = (16, 8)  # columns, rows
PALETTE = "halong_palette.png"
# Pixels of a photo. A repeat spans about two metres, so this is two millimetres each: finer than a driver sees.
PIXELS = 1024
# Metres to which the full model and its first copy show, by the start of the role's name.
DISTANCES = {"needle": (240, 800), "dome": (260, 900), "wall": (280, 950), "stack": (280, 950), "table": (260, 900),
             "fin": (240, 800), "islet": (130, 420), "arch": (300, 900), "tunnel": (420, 1100), "junk": (130, 520), "trawler": (95, 360),
             "sampan": (55, 200), "basket": (45, 160), "float": (100, 380), "pagoda": (160, 620), "temple": (130, 500),
             "tube": (85, 330), "merchant": (85, 330), "stilt": (85, 330), "garage": (110, 420), "timing": (160, 600)}
STREET = (48, 190)


def _swatch(key):
    """UV of a colour's cell on the palette, with v up as obj_to_kn5 reads it. Pure."""
    k = (list(SOLID)+list(SURFACES)).index(key)
    return (k % SWATCHES[0]+.5)/SWATCHES[0], -(k//SWATCHES[0]+.5)/SWATCHES[1]


def palette():
    """All plain colours and the mean colour of each photo on one sheet: PNG bytes. Pure."""
    colours = [*SOLID.values(), *(s[2] for s in SURFACES.values())]
    cells = np.zeros((SWATCHES[1]*SWATCHES[0], 3), "uint8")
    cells[:len(colours)] = colours
    sheet = cells.reshape(SWATCHES[1], SWATCHES[0], 3).repeat(32, 0).repeat(32, 1)
    stream = io.BytesIO()
    Image.fromarray(sheet).save(stream, "PNG")
    return stream.getvalue()


@lru_cache(maxsize=1)
def models():
    """The village kit as {role: {paint: (positions, normals, uv in metres, triangles)}}. A role ending in lod is the
    distant copy. Pure."""
    model = songstructures._model("halong")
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


@lru_cache(maxsize=1)
def karst():
    """The limestone models as {name: (positions, normals, uv, triangles)}, copies ending in lod and far. Pure."""
    model = songstructures._model("halong_karst")
    result = {}
    for instance in model.instances:
        part = model.primitives[instance.primitives[0]]
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        uv = np.column_stack((part.uvs[:, 0], -part.uvs[:, 1])).astype(float)
        result[model.document["nodes"][instance.node]["name"]] = (
            part.positions @ turn.T+shift, part.normals @ turn.T, uv, np.asarray(part.indices).reshape(-1, 3))
    return result


@lru_cache(maxsize=1)
def solids():
    """Corner points of each tower for clearance checks: {name: (n, 3)}. Pure."""
    return {name: karst()[name+"lod"][0] for name in TOWERS}


@lru_cache(maxsize=None)
def size(role):
    """Lowest and highest corner of a village model in its own metres. Pure."""
    p = np.concatenate([part[0] for part in models()[role].values()])
    return p.min(axis=0), p.max(axis=0)


def _photo(scan, suffix):
    """A scan's colour or normal map at PIXELS a side: float RGB. Pure."""
    file = Path(ROOT, "assets/textures", scan, f"{scan}_2K-JPG_{suffix}.jpg")
    if not file.is_file():
        raise FileNotFoundError(f"{file} is missing: run tools/get_textures.py")
    return np.asarray(Image.open(file).convert("RGB").resize((PIXELS, PIXELS), Image.Resampling.BOX), "f")


def _png(pixels):
    """Pixels as quickly written PNG bytes. Pure."""
    stream = io.BytesIO()
    Image.fromarray(np.clip(pixels, 0., 255.).astype("uint8")).save(stream, "PNG", compress_level=0)
    return stream.getvalue()


def _tinted(key):
    """The photo of a SURFACES entry brought to its colour: float RGB. Pure."""
    scan, _, mean, _ = SURFACES[key]
    photo = _photo(scan, "Color")
    return photo if mean is None else photo*(np.array(mean)/photo.mean(axis=(0, 1)))


@lru_cache(maxsize=None)
def _colour(key):
    """A SURFACES entry for the track, as DDS. Pure."""
    return songalpine.mipped(_png(_tinted(key)))


@lru_cache(maxsize=None)
def picture(key):
    """A SURFACES entry for Track Studio, half the track's size, as JPEG. Pure."""
    stream = io.BytesIO()
    image = Image.fromarray(np.clip(_tinted(key), 0., 255.).astype("uint8"))
    image.resize((PIXELS//2, PIXELS//2), Image.Resampling.BOX).save(stream, "JPEG", quality=92)
    return stream.getvalue()


@lru_cache(maxsize=None)
def _normal(scan):
    """The scan's DirectX normal map as DDS. Pure."""
    return songalpine.mipped(_png(_photo(scan, "NormalDX")))


@lru_cache(maxsize=1)
def _skins():
    """Colour (its alpha 0 lets the detail through) and normal DDS of each tower from the GLB, in the order (name, colour, normal). Pure."""
    model = songstructures._model("halong_karst")
    result = []
    for surface in model.materials:
        if surface["name"] not in ROCK:
            continue
        pick = (surface["pbrMetallicRoughness"]["baseColorTexture"]["index"], surface["normalTexture"]["index"])
        colour, normal = (model.images[model.document["textures"][k]["source"]] for k in pick)
        # glTF normals have green up, AC reads DirectX ones.
        relief = np.array(Image.open(io.BytesIO(normal)).convert("RGB"))
        relief[..., 1] = 255-relief[..., 1]
        result.append((surface["name"], songalpine.mipped(colour, alpha=0), songalpine.mipped(_png(relief))))
    return result


@lru_cache(maxsize=None)
def grain(across):
    """Close-up rock that repeats every GRAIN metres, around a mean of one half: DDS. A tower is wider round than it is
    high while AC scales both directions alike, so the sheet holds the scan across times side by side. Pure."""
    fine, broad = (_photo(scan, "Color").mean(axis=2) for scan in ("marble_cliff_02", "marble_cliff_05"))
    def even(photo):
        return photo/songalpine._wrapped_blur(photo, (PIXELS/7., PIXELS/7.))
    grey = 127.5*(1.+.85*(even(fine)-1.)+.35*(even(broad)-1.))
    sheet = Image.fromarray(np.clip(grey, 0., 255.).astype("uint8")).resize((2*PIXELS//(1 << (across-1).bit_length()), PIXELS), Image.Resampling.BOX)
    sheet = np.tile(np.asarray(sheet), (1, across))
    return songalpine.mipped(_png(np.repeat(sheet[..., None], 3, axis=2)))


def _repeats(key):
    """(Copies of the grain up the rock, copies side by side in one sheet) for a tower's texture. Pure."""
    p, _, uv, faces = karst()[key]
    a, b, c = np.moveaxis(p[faces], 1, 0)
    u, v, w = np.moveaxis(uv[faces], 1, 0)
    # Metres per unit of u and of v from the triangles' edges.
    edge, turn = np.concatenate((b-a, c-b, a-c)), np.concatenate((v-u, w-v, u-w))
    length = np.linalg.norm(edge, axis=1)
    along = [np.median((length/np.maximum(abs(turn[:, k]), 1e-9))[(abs(turn[:, 1-k]) < 1e-5) & (abs(turn[:, k]) > 1e-5)]) for k in (0, 1)]
    return max(1, round(along[1]/GRAIN)), int(np.clip(round(along[0]/along[1]), 1, 4))


class Shop:
    """Collects the materials and images a KN5 uses. first: index of the first one in the file."""

    def __init__(self, first=0):
        self.first, self.materials, self.images, self.index = first, [], {}, {}

    def _add(self, key, material, images):
        self.index[key] = self.first+len(self.materials)
        self.materials.append(material)
        self.images.update(images)
        return self.index[key]

    def _mapped(self, key, colour, normal, specular):
        """A photographed material with its relief."""
        paint = songalpine._material("halong_"+key, colour[0])
        paint.shader = "ksPerPixelNM"
        paint.props = [(n, specular if n == "ksSpecular" else v, *rest) for n, v, *rest in paint.props]
        paint.maps.append(("txNormal", 1, normal[0]))
        return self._add(key, paint, dict((colour, normal)))

    def _rock(self, key, colour, normal):
        """A tower's own colour map times the close-up grain. The grain's mean is one half, so the light doubles."""
        up, across = _repeats(key)
        light = {"ksAmbient": 2.*songalpine.LIGHT["ksAmbient"], "ksDiffuse": 2.*songalpine.LIGHT["ksDiffuse"], "ksSpecular": .02,
                 "ksSpecularEXP": 10., "useDetail": 1., "detailUVMultiplier": float(up), "fresnelC": 0., "fresnelEXP": 5.,
                 "fresnelMaxLevel": 0., "isAdditive": 0., "sunSpecular": 0., "sunSpecularEXP": 10.}
        props = [(name, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for name, value in light.items()]
        names = f"halong_{key}.dds", f"halong_{key}_nm.dds", "halong_rock_maps.png", f"halong_grain{across}.dds"
        paint = kn5.Material("halong_"+key, "ksPerPixelMultiMap", 0, 0, 0, props,
                             [(slot, k, name) for k, (slot, name) in enumerate(zip(("txDiffuse", "txNormal", "txMaps", "txDetail"), names))])
        flat = _png(np.broadcast_to(np.array([255., 128., 0.]), (4, 4, 3)))
        return self._add(key, paint, dict(zip(names, (colour, normal, flat, grain(across)))))

    def get(self, key):
        """Index of the material for a paint, a tower, "hide", "palette" or "glow"."""
        if key in self.index:
            return self.index[key]
        if key in SURFACES:
            songbuild.checkpoint()
            scan, _, _, specular = SURFACES[key]
            return self._mapped(key, (f"halong_{key}.dds", _colour(key)), (f"halong_{scan.lower()}_nm.dds", _normal(scan)), specular)
        if key in ROCK:
            _, colour, normal = next(s for s in _skins() if s[0] == key)
            return self._rock(key, colour, normal)
        if key in BUFFALO:
            hide = Path(ROOT, "assets/music", "halong_"+key+".jpg").read_bytes()
            return self._add(key, songalpine._material("halong_"+key, f"halong_{key}.jpg"), {f"halong_{key}.jpg": hide})
        paint = songalpine._material("halong_"+key, PALETTE)
        if key == "glow":
            paint.props.append(("ksEmissive", 0., (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)))
        return self._add(key, paint, {PALETTE: palette()})


def _joined(parts):
    """Several (positions, normals, uv, triangles) as one. Pure."""
    offsets = np.cumsum([0]+[len(p[0]) for p in parts[:-1]])
    return (*(np.concatenate([p[k] for p in parts]) for k in range(3)),
            np.concatenate([p[3]+o for p, o in zip(parts, offsets)]))


def pieces(role, shop, *, plain=False):
    """A village model as [(material index, positions, normals, uv, triangles)], small colours on the palette.
    plain: the photos as well, for the farthest view."""
    groups = {}
    for key, (p, n, uv, t) in models()[role].items():
        if key in SURFACES and not plain:
            groups[key] = [(p, n, uv/SURFACES[key][1], t)]
        else:
            groups.setdefault("glow" if key in GLOW else "palette", []).append(
                (p, n, np.broadcast_to(_swatch(key), (len(p), 2)), t))
    return [(shop.get(key), *_joined(parts)) for key, parts in groups.items()]


def _buffalo(role, shop):
    """The animal's mesh with its hide."""
    v, f = songstructures._parts("halong_"+role)["hide"]
    return [(shop.get(role), v["pos"], v["normal"], v["uv"]*[1., -1.], f)]


def _meshes(role, shop, bent):
    """Yield (name with level, pieces) for every level of a role. bent: {role: {level: mesh}} of this track's tunnels."""
    if role in bent:
        for level in ("", "lod", "far"):
            yield role+level, [(shop.get("tunnel"), *bent[role][level])]
        return
    if role in TOWERS:
        for level in ("", "lod", "far"):
            yield role+level, [(shop.get(role), *karst()[role+level])]
    elif role in BUFFALO:
        yield role, _buffalo(role, shop)
    else:
        yield role, pieces(role, shop)
        yield role+"lod", pieces(role+"lod", shop)
        yield role+"far", pieces(role+"lod", shop, plain=True)


def distances(role, scale):
    """Metres to which the full model and its first copy show, growing with its scale. None without copies. Pure."""
    if role in BUFFALO:
        return []
    near, far = next((d for name, d in DISTANCES.items() if role.startswith(name)), STREET)
    return [round(near*scale), round(far*scale)]


def library(ext, rows, bent, **scene):
    """Write the models that rows use to ext/map2lap_halong.kn5, and rows with scene's values for the Lua script.

    rows: [role, x, y, z, side, up, look], as songtown.put makes them. bent: see _meshes."""
    shop, root = Shop(), kn5.Node(1, "halong", 1, matrix=tuple(np.eye(4).ravel()))
    for role in sorted({r[0] for r in rows}):
        songbuild.checkpoint()
        for name, parts in _meshes(role, shop, bent):
            for material, p, n, uv, t in parts:
                # The Lua script finds the lanterns by this name and lights them after dark.
                part = "glow" if material == shop.index.get("glow") else material
                root.children += songalpinepit._mesh(f"nocol_halong_{name}_{part}", material, p, uv, t, n)
    kn5.write(ext/"map2lap_halong.kn5", list(shop.images.items()), shop.materials, root)
    data = [r+distances(r[0], float(np.linalg.norm(r[4:7]))) for r in rows]
    (ext/"map2lap_halong.json").write_text(json.dumps({"rows": data, **scene}, allow_nan=False, separators=(",", ":")))
