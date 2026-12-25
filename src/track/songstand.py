"""The grandstands of the designs that model their own: Morocco, Ha Long, Amalfi, Norway, Redwood and Touge.

tools/data/music/build_medina_stand.py and build_stands.py model them as assets/music/<name>_grandstand.glb: x along the
road, y up, z away from the road with the front wall at 0, UVs in metres. A stand wears its design's paints. Three more
names have a meaning here: `banner` is the board with the song's title, `lamp` the glass that lights the rows at night, and
Morocco's `grandstand` is the shared sheet of the medina."""
from collections import namedtuple
from dataclasses import dataclass, replace
from functools import lru_cache

import numpy as np

from scenery import lamps
from track import (kn5, songalpine, songalpinepit, songamalfi, songdesign, songhalongkit, songmorocco, songnorwaykit, songnorwaypit, songpit,
                   songredwoodpit, songredwoodside, songscenery, songstructures, songtougeside)

BOARD = 2048, 292           # Pixels of the title: every model's board is seven times as wide as it is high.
CROWN = 5.                  # Half the crown of a large tree, metres.
# room: metres between the usual 0.28 m behind the wall and the foremost part of the model. light: colour at night.
Look = namedtuple("Look", "room light")
LOOKS = {
    "morocco": Look(0., "1, 0.53, 0.19"),
    "halong": Look(0., "1, 0.55, 0.24"),
    "amalfi": Look(0., "1, 0.72, 0.42"),
    # The boathouses' gables pass behind the roof of the start gate, and the ploughed snow lies in front of them.
    "norway": Look(1.35, "1, 0.72, 0.38"),
    # The log beam of the start gate reaches 3.2 m behind the wall, over the stand's stone piers.
    "redwood": Look(.6, "1, 0.74, 0.44"),
    "touge": Look(0., "1, 0.72, 0.42"),
}


@dataclass(frozen=True)
class Place:
    """Where a design's stand is. axis: rows along the road, up and away from it. low, high: the model's corners."""
    world: str
    origin: np.ndarray
    axis: np.ndarray
    low: np.ndarray
    high: np.ndarray

    def circles(self):
        """Circles (x, z, radius) that cover the ground of the stand. Pure."""
        depth = .5*(self.high[2]-self.low[2])
        count = int(np.ceil((self.high[0]-self.low[0])/depth))
        edges = np.linspace(self.low[0], self.high[0], count+1)
        half = .5*(edges[1]-edges[0])
        local = np.column_stack((edges[:-1]+half, np.zeros(count), np.full(count, self.low[2]+depth)))
        return [(float(x), float(z), float(np.hypot(half, depth))) for x, _, z in self.origin+local @ self.axis]


def place(world, pit, left, right):
    """The Place of the design's stand beyond the left wall at the grid, or None: it has none of its own, or the road comes
    back too close. Pure."""
    if world not in LOOKS:
        return None
    low, high = np.asarray(songstructures._model(asset(world)).bounds, float)
    found = songpit._stand_frame(pit, left, right, (low-[0., 0., LOOKS[world].room], high))
    return found and Place(world, *found, low, high)


def asset(world):
    """The model's name in the catalogue. Pure."""
    return songdesign.CATALOG["worlds"][world]["stand"]


def clear(plan):
    """Take the trees out of plan whose crowns would reach into its stand."""
    stand = plan.get("stand")
    if not stand or not plan.get("trees"):
        return
    local = (np.array([tree["pos"] for tree in plan["trees"]], float)-stand.origin) @ stand.axis.T
    inside = (np.abs(local[:, 0]) < stand.high[0]+CROWN) & (local[:, 2] > stand.low[2]-CROWN) & (local[:, 2] < stand.high[2]+CROWN)
    plan["trees"] = [tree for tree, hit in zip(plan["trees"], inside) if not hit]


# ---------------------------------------------------------------- paints

class _Paints(songalpinepit._Shop):
    """A shop whose materials come from paint(key) -> (material, images)."""

    def __init__(self, prefix, first_material, paint):
        super().__init__(prefix, first_material)
        self.paint = paint

    def get(self, key):
        """The index of the material named key."""
        if key in self.index:
            return self.index[key]
        material, images = self.paint(key)
        return self.add(key, replace(material, name=f"{self.prefix}_{key}"), images)


def _kit(kit):
    """Paint and mapping of a town kit (songkit.Kit): photos in metres, plain colours on its palette. Pure."""
    def paint(key):
        shop = kit.shop()
        shop.get(key)
        return shop.materials[0], shop.images

    def mapping(key):
        if key in kit.surfaces:
            return key, kit.surfaces[key][1], None
        return "glow" if key in kit.glow else "palette", 1., kit.swatch(key)
    return lambda prefix, first: _Paints(prefix, first, paint), mapping


def _medina(_):
    """Material and image of the medina's sheet."""
    return songalpine._material("", songmorocco.SHEET), dict([songstructures.diffuse_texture("medina", "rose", songmorocco.SHEET)])


def _norway(key):
    """The key itself, metres per repeat and swatch of one of Norway's paints. Pure."""
    if key in songnorwaykit.SURFACES:
        return key, songnorwaykit.SURFACES[key][1], None
    return key, 1., songnorwaykit._swatch(key)


def _redwood(key):
    """The key itself and metres per repeat of one of Redwood's paints. Pure."""
    return key, songredwoodside.SURFACES[key][1] if key in songredwoodside.SURFACES else 1., None


def _touge(key):
    """Finish, metres per repeat and swatch of one of Touge's paints. Pure."""
    if key in songtougeside.SURFACES:
        return key, songtougeside.SURFACES[key][1], None
    strip = songtougeside._swatches()
    if key in strip:
        return "glow" if key in songtougeside.GLOW else "paint", 1., ((strip[key]+.5)/len(strip), .5)
    return key, 1., None


# Each design's shop (prefix, first material) and its mapping: name in the GLB -> (paint, metres per repeat, swatch).
PAINTS = {
    "morocco": (lambda prefix, first: _Paints(prefix, first, _medina), lambda key: (key, 1., None)),
    "halong": _kit(songhalongkit.KIT),
    "amalfi": _kit(songamalfi.KIT),
    "norway": (songnorwaypit._Shop, _norway),
    "redwood": (lambda prefix, first: _Paints(prefix, first, songredwoodside.finish), _redwood),
    "touge": (lambda prefix, first: _Paints(prefix, first, songtougeside.finish), _touge),
}


@lru_cache(maxsize=None)
def _model(world):
    """The stand as {paint: (positions, normals, uv, triangles)}, parts that share a paint joined. Pure."""
    model, mapping, found = songstructures._model(asset(world)), PAINTS[world][1], {}
    for instance in model.instances:
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        for index in instance.primitives:
            part = model.primitives[index]
            key = model.materials[part.material]["name"]
            uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
            if key == "banner":
                uv = (uv-uv.min(axis=0))/np.ptp(uv, axis=0)
            elif key != "lamp":
                key, metres, swatch = mapping(key)
                uv = uv/metres if swatch is None else np.broadcast_to(swatch, uv.shape)
            found.setdefault(key, []).append((part.positions @ turn.T+shift, part.normals @ turn.T, uv,
                                              np.asarray(part.indices).reshape(-1, 3)))
    result = {}
    for key, parts in found.items():
        starts = np.cumsum([0]+[len(p) for p, *_ in parts])
        result[key] = (*(np.concatenate([part[k] for part in parts]) for k in range(3)),
                       np.concatenate([part[3]+start for part, start in zip(parts, starts)]))
    return result


def _board(world, title):
    """The painted board with the song's title, in the colours of the design's gates: JPEG bytes. Pure."""
    lines, colour = [(title, .62)], songdesign.gate(world)["colour"]
    ground = tuple(int(colour[k:k+2], 16) for k in (1, 3, 5))
    if world == "redwood":
        return songredwoodpit._board(lines, BOARD)
    if world == "norway":
        return songnorwaypit._board(lines, BOARD, ground)
    return songalpinepit._board_image(lines, BOARD, ground)


# ---------------------------------------------------------------- the track file

def build(stand, title, first_material):
    """The stand at its Place with the song's title on its board: (materials, images, nodes), all empty without one."""
    if stand is None:
        return [], [], []
    world, prefix = stand.world, f"{stand.world}_stand"
    shop = PAINTS[world][0](prefix, first_material)
    shop.add("lamp", songscenery._light_material(prefix+"_lamp", (0., 0., 0.), lit=True), {})
    picture = prefix+"_title.jpg"
    shop.add("banner", kn5.Material(prefix+"_title", "ksPerPixel", 0, 0, 0, songalpinepit._props(ksEmissive=(0., 0., 0.)),
                                    [("txDiffuse", 0, picture)]), {picture: _board(world, title)})
    groups = {}
    for key, part in _model(world).items():
        groups.setdefault(shop.get(key), []).append(part)
    nodes = []
    for material, parts in groups.items():
        name = shop.materials[material-first_material].name
        for p, n, uv, triangles in parts:
            nodes += songalpinepit._mesh("nocol_"+name, material, stand.origin+p @ stand.axis, uv, triangles, n @ stand.axis)
    return shop.materials, list(shop.images.items()), nodes


def config(stand):
    """The stand's light at night for ext_config.ini, which includes CSP's conditions already: lamps over the rows, lit
    lanterns and windows, and a board that can be read. Pure."""
    if stand is None:
        return ""
    prefix = stand.world+"_stand"
    # The lamps hang 4 to 5 m above the rows, 6 to 9 m apart.
    result = "\n"+lamps.config([prefix+"_lamp"], include=False, colour=LOOKS[stand.world].light, range_m=15, spot=155,
                               intensity=5, glass=9, specular=.4)
    lit = {prefix+"_title": "0.79, 0.72, 0.58, 1"}
    if stand.world in ("halong", "amalfi"):
        lit[prefix+"_glow"] = "1.5, 0.92, 0.42, 1"
    for name, colour in lit.items():
        result += f"""
[MATERIAL_ADJUSTMENT_...]
MATERIALS = {name}
KEY_0 = ksEmissive
VALUE_0 = {colour}
VALUE_0_OFF = 0, 0, 0
CONDITION = NIGHT_SMOOTH
"""
    return result
