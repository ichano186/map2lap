"""Ha Long's model kit (songkit) and the limestone it shares with the Amalfi coast: towers, an arch, a tunnel mountain.

A coast's Rocks give the stone its colour and carry the tunnels that songhalongbay bent along the road.
"""

from functools import lru_cache
import io
from pathlib import Path

import numpy as np
from PIL import Image

from app.paths import ROOT
from track import kn5, songalpine, songhalongpaint, songkit, songstructures

TOWERS = ("needle", "dome", "wall", "stack", "table", "fin", "islet", "arch")
# The towers and the mountain that carries a road tunnel, which songhalongbay bends along each road.
ROCK = (*TOWERS, "tunnel")
# Houses whose windows light up at night (songrooms), those on rafts included.
HOMES = ("tube", "merchant", "stilt", "float")
BUFFALO = ("buffalograze", "buffalostand", "buffalolie")
# What glows after dark, on a material of its own.
GLOW = tuple(k for k in songhalongpaint.SOLID if k.startswith("lantern_") or k == "window")
# Half the width in metres of the tunnel's bore as sculpted.
BORE = 14.5
# Metres of rock per repeat of the close-up grain.
GRAIN = 5.5
PIXELS = songkit.PIXELS
# Metres to which the full model and its first copy show, by the start of the role's name.
DISTANCES = {"needle": (240, 800), "dome": (260, 900), "wall": (280, 950), "stack": (280, 950), "table": (260, 900),
             "fin": (240, 800), "islet": (130, 420), "arch": (300, 900), "tunnel": (420, 1100), "junk": (130, 520), "trawler": (95, 360),
             "sampan": (55, 200), "basket": (45, 160), "float": (100, 380), "pagoda": (160, 620), "temple": (130, 500),
             "tube": (85, 330), "merchant": (85, 330), "stilt": (85, 330), "garage": (110, 420), "timing": (160, 600)}
STREET = (48, 190)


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
def _skin(name, tint):
    """Colour (its alpha 0 lets the detail through) and normal DDS of a tower from the GLB. tint: factors on red, green
    and blue. Pure."""
    model = songstructures._model("halong_karst")
    surface = next(m for m in model.materials if m["name"] == name)
    pick = (surface["pbrMetallicRoughness"]["baseColorTexture"]["index"], surface["normalTexture"]["index"])
    colour, normal = (model.images[model.document["textures"][k]["source"]] for k in pick)
    if tint != (1., 1., 1.):
        colour = songkit.png(np.asarray(Image.open(io.BytesIO(colour)).convert("RGB"), "f")*np.array(tint, "f"))
    # glTF normals have green up, AC reads DirectX ones.
    relief = np.array(Image.open(io.BytesIO(normal)).convert("RGB"))
    relief[..., 1] = 255-relief[..., 1]
    return songalpine.mipped(colour, alpha=0), songalpine.mipped(songkit.png(relief))


@lru_cache(maxsize=None)
def grain(across):
    """Close-up rock that repeats every GRAIN metres, around a mean of one half: DDS. A tower is wider round than it is
    high while AC scales both directions alike, so the sheet holds the scan across times side by side. Pure."""
    fine, broad = (songkit.photo(scan, "Color").mean(axis=2) for scan in ("marble_cliff_02", "marble_cliff_05"))
    def even(photo):
        return photo/songalpine._wrapped_blur(photo, (PIXELS/7., PIXELS/7.))
    grey = 127.5*(1.+.85*(even(fine)-1.)+.35*(even(broad)-1.))
    sheet = Image.fromarray(np.clip(grey, 0., 255.).astype("uint8")).resize((2*PIXELS//(1 << (across-1).bit_length()), PIXELS), Image.Resampling.BOX)
    sheet = np.tile(np.asarray(sheet), (1, across))
    return songalpine.mipped(songkit.png(np.repeat(sheet[..., None], 3, axis=2)))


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


def rock_material(world, key, tint):
    """A tower's own colour map times the close-up grain: (material, images). The grain's mean is one half, so the light
    doubles. Pure."""
    up, across = _repeats(key)
    light = {"ksAmbient": 2.*songalpine.LIGHT["ksAmbient"], "ksDiffuse": 2.*songalpine.LIGHT["ksDiffuse"], "ksSpecular": .02,
             "ksSpecularEXP": 10., "useDetail": 1., "detailUVMultiplier": float(up), "fresnelC": 0., "fresnelEXP": 5.,
             "fresnelMaxLevel": 0., "isAdditive": 0., "sunSpecular": 0., "sunSpecularEXP": 10.}
    props = [(name, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for name, value in light.items()]
    names = f"{world}_{key}.dds", f"{world}_{key}_nm.dds", f"{world}_rock_maps.png", f"{world}_grain{across}.dds"
    paint = kn5.Material(f"{world}_{key}", "ksPerPixelMultiMap", 0, 0, 0, props,
                         [(slot, k, name) for k, (slot, name) in enumerate(zip(("txDiffuse", "txNormal", "txMaps", "txDetail"), names))])
    flat = songkit.png(np.broadcast_to(np.array([255., 128., 0.]), (4, 4, 3)))
    return paint, dict(zip(names, (*_skin(key, tint), flat, grain(across))))


class Rocks(songkit.Kit):
    """A kit whose rows may also name the limestone models. tint: factors on their colour."""

    def __init__(self, *args, tint=(1., 1., 1.)):
        super().__init__(*args)
        self.tint = tint

    def meshes(self, role, shop, extra):
        """See Kit.meshes. extra: {role: {level: mesh}} of this track's tunnels."""
        if role not in extra and role not in TOWERS:
            yield from super().meshes(role, shop, extra)
            return
        key = "tunnel" if role in extra else role
        if key not in shop.index:
            shop.add(key, *rock_material(self.world, key, self.tint))
        for level in ("", "lod", "far"):
            yield role+level, [(shop.index[key], *(extra[role][level] if role in extra else karst()[role+level]))]


class Halong(Rocks):
    """Ha Long's kit, which has buffaloes with a hide of their own."""

    def meshes(self, role, shop, extra):
        """See Rocks.meshes."""
        if role not in BUFFALO:
            yield from super().meshes(role, shop, extra)
            return
        name = f"halong_{role}.jpg"
        if role not in shop.index:
            shop.add(role, songalpine._material("halong_"+role, name), {name: Path(ROOT, "assets/music", name).read_bytes()})
        v, f = songstructures._parts("halong_"+role)["hide"]
        yield role, [(shop.index[role], v["pos"], v["normal"], v["uv"]*[1., -1.], f)]

    def distances(self, role, scale):
        """See Kit.distances. The animals have one level."""
        return [] if role in BUFFALO else super().distances(role, scale)


KIT = Halong("halong", songhalongpaint, GLOW, DISTANCES, STREET, HOMES)
