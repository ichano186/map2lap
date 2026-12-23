"""Surfaces of the Grand Prix design's models and how their GLBs are read.

tools/data/music/build_grandprix.py names a finish for every mesh. Plain colours share one picture: a column for each
colour, dark at its foot and full at its top, and the V of every vertex is the shade that Blender baked for it. So corners
and undersides are dark without a picture per model. Everything is in metres, fronts face local -Z."""
from functools import lru_cache
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from app import paths
from track import kn5, songalpinepit, songcache, songgpcolours, songkit, songpit, songredwoodroad, songstructures, textures

SHEET, PALETTE = "grandprix_signs.jpg", "grandprix_palette.dds"
COLUMN, TALL = 16, 128          # Pixels per colour across, and up its shades.
DARKEST = .30                   # What is left of a colour where no sky reaches: light from its neighbours.
TILE = {"concrete": 3., "block": 4., "rail": 4., "wire": .24, "timber": 2.}     # Metres per repeat of a surface.
GLOW = {"cold": (255, 255, 255), "warm": (255, 206, 140), "signlit": None}
SHINE = {"cold": 1.7, "warm": 1.5, "signlit": .75}
# How strongly a surface mirrors the sky straight on, at a grazing angle, and how soon: galvanised steel, enamel, glass.
MIRROR = {"metal": (.10, .42, 3.), "paint": (.015, .16, 5.), "rail": (.07, .34, 3.), "glass": (.10, .75, 4.)}
LIGHT = {"ksAmbient": .43, "ksDiffuse": .30, "ksSpecular": .08, "ksSpecularEXP": 18.}
GLOSS = {"metal": (.45, 45.), "rail": (.35, 30.), "paint": (.16, 40.), "glass": (.9, 120.)}
CLEAR = ("glass", "wire")


def _props(values):
    """KN5 properties; a tuple becomes a colour. Pure."""
    return [(key, *((0., (0., 0.), value) if isinstance(value, tuple) else (value, (0., 0.), (0., 0., 0.))), (0., 0., 0., 0.))
            for key, value in values.items()]


def columns():
    """Every colour of the palette in order. Pure."""
    return {**songgpcolours.PLAIN, **songgpcolours.MEAN}


@lru_cache(maxsize=1)
def _places():
    return {key: k for k, key in enumerate(columns())}


def swatch(key, shade):
    """Palette coordinates of a colour for baked shades 0 to 1. Pure."""
    # The outer texels would blend with the picture's other end.
    return np.column_stack((np.full(len(shade), (_places()[key]+.5)*COLUMN/1024), .04+.92*np.asarray(shade)))


def palette():
    """The picture of all plain colours: a Pillow image. Pure."""
    shade = 1.-(np.arange(TALL)+.5)/TALL
    light = DARKEST+(1.-DARKEST)*np.clip((shade-.04)/.92, 0., 1.)
    picture = np.zeros((TALL, 1024, 3))
    for key, k in _places().items():
        picture[:, k*COLUMN:(k+1)*COLUMN] = light[:, None, None]*columns()[key]
    return Image.fromarray(picture.astype("uint8"))


def _dds(image, alpha=False):
    return textures.dds_mipmaps(image, alpha=alpha, smallest=1)


@songcache.stored
def _palette():
    # BC7: the ends of a BC1 block would mix two neighbouring colours.
    return textures.dds_mipmaps(palette(), smallest=1, bc7=True)


@songcache.stored
def _rail():
    """Hot-dip galvanised steel, four metres of beam by the 0.66 m its wave measures: DDS. Pure."""
    shape, density = (256, 1024), (256/.66, 1024/TILE["rail"])
    rng = np.random.default_rng(1950)
    grey = 1.+.05*songredwoodroad._clouds(shape, density, .012, rng)+.04*songredwoodroad._clouds(shape, density, .25, rng)
    # The two valleys of the wave see less sky, and splashes dry under its lower half.
    v = 1.-(np.arange(shape[0])+.5)/shape[0]
    groove = np.exp(-((v-.5)/.13)**2)+.7*np.exp(-(v/.07)**2)+.7*np.exp(-((1.-v)/.07)**2)
    grey *= (1.-.34*groove)[:, None]
    dirt = np.clip(.10+.22*np.clip(v-.35, 0., 1.)[:, None]+.07*songredwoodroad._clouds(shape, density, .09, rng), 0., .5)[..., None]
    colour = grey[..., None]*np.array(songgpcolours.MEAN["rail"])
    return _dds(Image.fromarray((colour*(1.-dirt)+np.array([84., 74., 62.])*dirt).clip(0, 255).astype("uint8")))


@songcache.stored
def _block():
    """Barrier concrete, four metres long and two of its outline high: streaks from the top, splashes and black tyre marks: DDS.

    V runs from the top edge down the front, where the ground lies about 1.02 m further. Pure."""
    size = 1024
    photo = songkit.photo("Concrete034", "Color")
    grey = np.asarray(Image.fromarray(photo.astype("uint8")).resize((size//2, size//2), Image.Resampling.LANCZOS), float).mean(axis=2)
    grey = np.tile(1.+.9*(grey/grey.mean()-1.), (2, 4))
    shape, density = grey.shape, (size/2., 2*size/TILE["block"])
    rng = np.random.default_rng(1951)
    down = 2.*(1.-(np.arange(shape[0])+.5)/shape[0])
    run = songredwoodroad._soft(rng.standard_normal(shape, dtype="f"), (.35*density[0], .008*density[1]))
    run = np.clip(run/run.std(), 0., 2.)*np.exp(-down/.45)[:, None]
    grey = grey*(1.-.10*run)
    splash = np.exp(-abs(1.02-down)/.13)[:, None]*(.55+.25*songredwoodroad._clouds(shape, density, .15, rng))
    colour = grey[..., None]*np.array(songgpcolours.MEAN["block"])
    colour += (np.array([96., 88., 74.])-colour)*np.clip(.65*splash, 0., .8)[..., None]
    marks = Image.new("L", (shape[1], shape[0]))
    from PIL import ImageDraw
    pen = ImageDraw.Draw(marks)
    for _ in range(9):
        x, y, long = rng.uniform(0, shape[1]-420), rng.uniform(.42, .85), rng.uniform(120, 400)
        rise, wide = rng.uniform(-24, 14), int(rng.uniform(8, 26))
        row = (1.-y/2.)*shape[0]
        pen.line([(x+t*long, row+rise*np.sin(1.6*t)) for t in np.linspace(0, 1, 12)], fill=int(rng.uniform(70, 190)), width=wide)
    marks = np.asarray(marks.filter(ImageFilter.GaussianBlur(3)), float)/255.
    marks = marks*np.clip(.75+.35*songredwoodroad._clouds(shape, density, .03, rng), 0., 1.)
    colour += (np.array([34., 33., 33.])-colour)*marks[..., None]
    return _dds(Image.fromarray(colour.clip(0, 255).astype("uint8")))


@songcache.stored
def _wire():
    """Chain-link of 6 cm diamonds in 4 mm wire, 24 cm square, with coverage as alpha: DDS. Pure."""
    big, metres = 1024, TILE["wire"]
    v, u = np.meshgrid(*[(np.arange(big)+.5)*metres/big]*2, indexing="ij")
    cover, light = np.zeros((big, big)), np.zeros((big, big))
    for sign in (-1, 1):
        across = ((u+sign*v+.03) % .06-.03)/np.sqrt(2.)
        near = np.clip((.0024-abs(across))/.0003, 0., 1.)
        # A round wire is bright on its upper side.
        light = np.where(near > 0., .75+.35*np.clip(-across/.0024*sign, -1., 1.), light)
        cover = np.maximum(cover, near)
    # Colour everywhere, or the smaller levels would mix black into the wire.
    light = np.where(cover > 0., light, .8)
    picture = np.dstack([light*c for c in (150., 154., 158.)]+[255.*cover]).clip(0, 255).astype("uint8")
    return _dds(Image.fromarray(picture).resize((256, 256), Image.Resampling.BOX), alpha=True)


def _mirrored(name, picture, key):
    """A KN5 material whose shine follows MIRROR and GLOSS: (material, images). Pure."""
    straight, grazing, power = MIRROR[key]
    strength, narrow = GLOSS[key]
    values = {**LIGHT, "ksSpecular": strength, "ksSpecularEXP": narrow, "useDetail": 0., "detailUVMultiplier": 1., "fresnelC": straight,
              "fresnelEXP": power, "fresnelMaxLevel": grazing, "isAdditive": 0., "sunSpecular": 0., "sunSpecularEXP": 10.}
    flat, full = (songkit.png(np.broadcast_to(np.array(c), (4, 4, 3))) for c in ((128., 128., 255.), (255., 255., 255.)))
    maps = zip(("txDiffuse", "txNormal", "txMaps", "txDetail"), (picture[0], "grandprix_flat.png", "grandprix_maps.png", "grandprix_maps.png"))
    return (kn5.Material(name, "ksPerPixelMultiMap", 0, 0, 0, _props(values), [(slot, k, file) for k, (slot, file) in enumerate(maps)]),
            {picture[0]: picture[1], "grandprix_flat.png": flat, "grandprix_maps.png": full})


def finish(key):
    """KN5 material and {image name: bytes} for a finish of pieces."""
    name = "grandprix_"+key
    if key in ("metal", "paint"):
        return _mirrored(name, (PALETTE, _palette()), key)
    if key == "rail":
        return _mirrored(name, ("grandprix_rail.dds", _rail()), key)
    if key == "glass":
        # Tinted enough to be seen as a pane and clear enough to show the lounge behind it.
        straight, grazing, power = MIRROR[key]
        strength, narrow = GLOSS[key]
        pane = _dds(Image.new("RGBA", (4, 4), (30, 38, 44, 96)), alpha=True)
        values = {**LIGHT, "ksSpecular": strength, "ksSpecularEXP": narrow, "fresnelC": straight, "fresnelEXP": power, "fresnelMaxLevel": grazing,
                  "isAdditive": 0.}
        return kn5.Material(name, "ksPerPixelReflection", 1, 0, 0, _props(values), [("txDiffuse", 0, "grandprix_glass.dds")]), {"grandprix_glass.dds": pane}
    if key == "wire":
        return (kn5.Material(name, "ksPerPixel", 1, 0, 0, _props(LIGHT), [("txDiffuse", 0, "grandprix_wire.dds")]), {"grandprix_wire.dds": _wire()})
    if key == "block":
        return kn5.Material(name, "ksPerPixel", 0, 0, 0, _props(LIGHT), [("txDiffuse", 0, "grandprix_block.dds")]), {"grandprix_block.dds": _block()}
    if key in ("concrete", "timber"):
        scan = {"concrete": "Concrete034", "timber": "Planks037A"}[key]
        colour, relief = f"grandprix_{key}.dds", f"grandprix_{key}_nm.dds"
        return (kn5.Material(name, "ksPerPixelNM", 0, 0, 0, _props(LIGHT), [("txDiffuse", 0, colour), ("txNormal", 1, relief)]),
                {colour: songkit.coloured(scan, songgpcolours.MEAN[key]), relief: songkit.normal(scan)})
    if key in GLOW:
        light = _props({**LIGHT, "ksEmissive": (SHINE[key],)*3})
        if key == "signlit":
            return kn5.Material(name, "ksPerPixel", 0, 0, 0, light, [("txDiffuse", 0, SHEET)]), {SHEET: _signs()}
        file = f"grandprix_{key}.png"
        return kn5.Material(name, "ksPerPixel", 0, 0, 0, light, [("txDiffuse", 0, file)]), {file: songkit.png(np.full((4, 4, 3), GLOW[key], float))}
    if key == "lamp":
        # CSP's box lighting finds the garages' lamps by this material name.
        paint = kn5.Material(songpit.BOX_LIGHT, "ksPerPixel", 0, 0, 0, _props({**LIGHT, "ksEmissive": (1.5,)*3}), [("txDiffuse", 0, "grandprix_lamp.png")])
        return paint, {"grandprix_lamp.png": songkit.png(np.full((4, 4, 3), 255.))}
    if key == "sign":
        return kn5.Material(name, "ksPerPixel", 0, 0, 0, _props(LIGHT), [("txDiffuse", 0, SHEET)]), {SHEET: _signs()}
    raise KeyError(key)


def _signs():
    return Path(paths.ROOT, "assets/music", SHEET).read_bytes()


def finish_uv(key, uv, far=False):
    """Finish and upward-counting UVs for a source material and its baked shades. Pure."""
    slot = key
    if key in songgpcolours.PLAIN:
        slot, uv = "paint" if far or key in songgpcolours.PAINT else "metal", swatch(key, uv[:, 1])
    elif far and key in songgpcolours.MEAN:
        slot, uv = "paint", swatch(key, np.full(len(uv), .8))
    elif key in TILE:
        uv = uv/([TILE[key], .66] if key == "rail" else [TILE[key], 2.] if key == "block" else TILE[key])
    return slot, uv


@lru_cache(maxsize=None)
def pieces(asset):
    """{model: {finish: (positions, normals, uv, triangles)}} of a GLB, plain colours merged into "metal" and "paint". Pure.

    A model whose name ends in "far" wears the palette alone, but for its netting and signs: one or two draw calls."""
    model, found = songstructures._model(asset), {}
    for instance in model.instances:
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        name = model.document["nodes"][instance.node]["name"].rsplit(" ", 1)[0]
        far = name.endswith("far")
        for index in instance.primitives:
            part = model.primitives[index]
            key = model.materials[part.material]["name"]
            uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
            slot, uv = finish_uv(key, uv, far)
            found.setdefault(name, {}).setdefault(slot, []).append(
                (part.positions @ turn.T+shift, part.normals @ turn.T, uv, np.asarray(part.indices).reshape(-1, 3)))
    return {name: {key: songkit.joined(parts) for key, parts in kinds.items()} for name, kinds in found.items()}


def mesh(name, material, key, points, uv, triangles, normals):
    """KN5 meshes of one finish: panes and netting are see-through and cast no shadow. Pure."""
    nodes = songalpinepit._mesh(name, material, points, uv, triangles, normals)
    for node in nodes:
        if key in CLEAR:
            node.transparent, node.cast_shadows = 1, 0
    return nodes


class Shop(songalpinepit._Shop):
    """Collects the materials and images that a building uses, one material per finish."""

    def get(self, key):
        """The index of the material for a finish."""
        if key not in self.index:
            paint, images = finish(key)
            self.add(key, paint, images)
        return self.index[key]

    def board(self, key, image):
        """A board painted for this track under finish key."""
        name = f"grandprix_{key}.jpg"
        return self.add(key, kn5.Material(f"{self.prefix}_{key}", "ksPerPixel", 0, 0, 0, _props(LIGHT), [("txDiffuse", 0, name)]), {name: image})


@lru_cache(maxsize=1)
def bent_rail():
    """Four metres of guardrail for songrails to bend along the pit's access roads: ({"pos", "uv"}, triangles). Pure.

    Its beams face -z, towards the lane on its left. Moved by half its depth, so that songrails' contact lies on them."""
    parts = songkit.joined([part for part in pieces("grandprix")["railfar"].values()])
    points = parts[0]-[0., 0., parts[0][:, 2].max()/2]
    keep = points[:, 1] > -.05
    # songlandscape.instances counts V downwards, as glTF does.
    points[:, 1] = np.where(keep, points[:, 1], -.02)
    return {"pos": points, "uv": parts[2]*[1., -1.]}, parts[3]


def bent_rail_picture(name):
    """The picture of bent_rail under the KN5 name that songrails expects."""
    return name, _palette()
