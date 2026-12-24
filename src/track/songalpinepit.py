"""The Alpine pass's pit village, pit wall, grandstand and start and finish gates.

tools/data/music/build_alpine_pit.py models them in Blender. Their GLBs hold geometry only: each material's name is a key
of SURFACES (a photo from assets/textures) or SOLID (a plain colour), and the UVs are metres along each face.
"""
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from app import paths
from track import kn5, obj_to_kn5, songalpine, songdesign, songjet, songpit, songpresets, songscenery, songstructures

# Photo, metres per repeat, tint (1 keeps the photo).
SURFACES = {
    "larch": ("Planks037A", 2., (1.8, 1.68, 1.5)),
    "greywood": ("Planks023A", 1.5, (1.55, 1.58, 1.6)),
    "shingle": ("AlpineShingles", 2., (1., 1., 1.)),
    "rubble": ("Bricks096", 2.5, (1.1, 1.08, 1.08)),
    "ashlar": ("Bricks113A", 2.5, (1., 1., 1.)),
    "plaster": ("Plaster001", 3., (1., .98, .94)),
    "green": ("Planks023A", 1.5, (.5, 1.2, .72)),
    "limestone": ("marble_cliff_05", 5., (1.05, 1.02, .96)),
    "hay": ("Grass004", 1.2, (1.33, 1.03, 1.5)),
}
SOLID = {"paint": (232, 228, 214), "red": (168, 26, 22), "geranium": (196, 22, 30), "leaf": (52, 92, 34),
         "iron": (32, 32, 34), "glass": (34, 44, 52), "lamp": (255, 222, 170), "rubber": (24, 24, 25),
         "brass": (150, 112, 48), "gold": (206, 160, 62), "leather": (52, 32, 20), "water": (70, 92, 98),
         "yellow": (226, 178, 24), "arnica": (236, 170, 18), "bell": (88, 84, 186), "clover": (190, 92, 142),
         "steel": (134, 138, 142), "blue": (34, 66, 122), "canvas": (164, 152, 126), "screen": (52, 92, 120), "plumage": (96, 70, 46),
         "lamp_off": (196, 194, 182)}
LIGHT = {"ksAmbient": .41, "ksDiffuse": .30, "ksSpecular": .04, "ksSpecularEXP": 12.}
# Lantern glass at dusk: a warm glow below white-out.
GLOW = (1.1, .85, .5)
# The crews' screens on the pit wall shine a little, by day and night.
SCREEN = (.25, .5, .7)
# The gate stands this far ahead of the start line (as songjet.boards), in view of the whole grid.
START_AHEAD = songdesign.COURSE["gateLead"]
# The gate's right leg stands on the pit wall, whose middle is this far from the race edge, narrowed to its width there.
PIT_WALL, SLIM = 1.75, .7
SPAN = 2.
# The crews' stands on the pit wall, metres along the lane from its middle: clear of the gate's leg at START_AHEAD.
STANDS = (-76.8, -57.6, -38.4, -19.2, 0., 38.4, 57.6, 76.8)


def _props(**more):
    """KN5 properties of LIGHT. Pure."""
    values = [(key, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for key, value in LIGHT.items()]
    return values+[(key, 0., (0., 0.), value, (0., 0., 0., 0.)) for key, value in more.items()]


@lru_cache(maxsize=None)
def _photo(key):
    """The tinted colour map and the normal map of a SURFACES key: ((name, bytes), (name, bytes)). Pure."""
    source, _, tint = SURFACES[key]
    (colour, data), (normal, relief) = songalpine.photo(source, "alpine_"+source.lower())
    if tint != (1., 1., 1.):
        image = np.asarray(Image.open(io.BytesIO(data)).convert("RGB"), float)*tint
        stream = io.BytesIO()
        Image.fromarray(image.clip(0, 255).astype(np.uint8)).save(stream, "JPEG", quality=92)
        colour, data = f"alpine_{key}.jpg", stream.getvalue()
    return (colour, data), (normal, relief)


def _board_image(lines, size, ground):
    """A painted wooden board with centred lines of (text, share of the height): JPEG bytes. Pure."""
    width, height = size
    wood = Image.open(io.BytesIO(_photo("greywood")[0][1])).convert("L").resize((1024, 1024))
    grain = np.asarray(wood, float)
    grain = np.tile(grain/grain.mean(), (height//1024+1, width//1024+1))[:height, :width]
    image = Image.fromarray((grain[..., None]*ground).clip(0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(image)
    margin = height//24
    draw.rectangle((margin, margin, width-margin, height-margin), outline=SOLID["paint"], width=max(2, height//60))
    free = (height-height*sum(share for _, share in lines))/(len(lines)+1)
    y = free
    for label, share in lines:
        points = int(height*share)
        font = ImageFont.truetype(str(paths.FONTS)+"/LiberationSans-Bold.ttf", points)
        wide = draw.textlength(label, font=font)
        if wide > width*.92:
            font = ImageFont.truetype(str(paths.FONTS)+"/LiberationSans-Bold.ttf", int(points*width*.92/wide))
        draw.text((width/2, y+height*share/2), label, font=font, fill=SOLID["paint"], anchor="mm")
        y += height*share+free
    stream = io.BytesIO()
    image.save(stream, "JPEG", quality=92)
    return stream.getvalue()


class _Shop:
    """Collects the KN5 materials and images that a building uses, one material per key."""

    def __init__(self, prefix, first_material):
        self.prefix, self.first = prefix, first_material
        self.materials, self.images, self.index = [], {}, {}

    def add(self, key, material, images):
        self.index[key] = self.first+len(self.materials)
        self.materials.append(material)
        self.images.update(images)
        return self.index[key]

    def board(self, key, image):
        """A per-track painted board under material name key."""
        name = f"alpine_{key}.jpg"
        return self.add(key, kn5.Material(f"{self.prefix}_{key}", "ksPerPixel", 0, 0, 0, _props(),
                                          [("txDiffuse", 0, name)]), {name: image})

    def picture(self, key, image):
        """Material key with its own painted skin, image (JPEG bytes)."""
        return self.board(key, image)

    def get(self, key):
        """The index of the material named key in the GLB."""
        if key in self.index:
            return self.index[key]
        name = f"{self.prefix}_{key}"
        if key in SURFACES:
            colour, normal = _photo(key)
            return self.add(key, kn5.Material(name, "ksPerPixelNM", 0, 0, 0, _props(),
                                              [("txDiffuse", 0, colour[0]), ("txNormal", 1, normal[0])]),
                            dict((colour, normal)))
        stream = io.BytesIO()
        Image.new("RGB", (4, 4), SOLID[key]).save(stream, "PNG")
        glow = dict(ksEmissive=GLOW) if key == "lamp" else dict(ksEmissive=SCREEN) if key == "screen" else {}
        # CSP's box lighting finds the lanterns by this material name.
        return self.add(key, kn5.Material(songpit.BOX_LIGHT if key == "lamp" else name, "ksPerPixel", 0, 0, 0,
                                          _props(**glow), [("txDiffuse", 0, f"alpine_{key}.png")]),
                        {f"alpine_{key}.png": stream.getvalue()})


@lru_cache(maxsize=None)
def _parts(asset):
    """The GLB's meshes as (object, material, positions, normals, uv, triangles); UVs with v up, photos' in repeats,
    painted boards' filling 0..1. Pure."""
    model = songstructures._model(asset)
    result = []
    for instance in model.instances:
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        name = model.document["nodes"][instance.node]["name"]
        for index in instance.primitives:
            part = model.primitives[index]
            key = model.materials[part.material]["name"]
            uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
            if key in SURFACES:
                uv = uv/SURFACES[key][1]
            elif key in ("sign", "banner"):
                uv = (uv-uv.min(axis=0))/np.ptp(uv, axis=0)
            result.append((name.rsplit(" ", 1)[0], key, part.positions @ turn.T+shift, part.normals @ turn.T, uv,
                           np.asarray(part.indices).reshape(-1, 3)))
    return result


def _mesh(name, material, points, uv, triangles, normals):
    """Shadow-casting KN5 meshes. Pure."""
    nodes = obj_to_kn5.mesh_nodes(name, material, True, points, uv, triangles, normals=normals)
    for node in nodes:
        node.cast_shadows = 1
    return nodes


def _along(pit, asset, name, shop, centres=(0.,), out=0., parts=None):
    """Bend asset (x along the lane, z right of the race edge plus out) along the pit, once around each centre. parts: reads the asset (_parts)."""
    nodes = []
    for _, key, p, n, uv, triangles in (parts or _parts)(asset):
        material = shop.get(key)
        points, normals = [], []
        for centre in centres:
            edge, right, up, forward = pit.axes(centre+p[:, 0])
            points.append(edge+(p[:, 2:]+out)*right+p[:, 1:2]*up)
            normals.append(n[:, :1]*forward+n[:, 1:2]*up+n[:, 2:]*right)
        faces = np.concatenate([triangles+k*len(p) for k in range(len(centres))])
        nodes += _mesh(f"{name}_{key}", material, np.concatenate(points), np.tile(uv, (len(centres), 1)), faces,
                       np.concatenate(normals))
    return nodes


def fittings(pit, first_material, line_material):
    """The pit village: (materials, images, nodes) with the houses, the stone pit wall, the physical divider hidden in
    it and the painted lines in line_material."""
    plain = songpresets.Preset("alpine", "Alpine", False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=line_material, line_material=line_material)
    for node in nodes:
        if node.name.startswith("1WALL_"):
            node.renderable = node.cast_shadows = 0
    nodes += songpit._mouth_lines(pit, line_material)
    shop = _Shop("alpine_pit", first_material)
    nodes += _along(pit, "alpine_pitlane", "nocol_alpine_pit", shop)
    nodes += _along(pit, "alpine_pitwall", "nocol_alpine_pitwall", shop,
                    np.arange(-songpit.GARAGE_END+4., songpit.GARAGE_END, 8.), PIT_WALL)
    nodes += _along(pit, "alpine_pitstand", "nocol_alpine_pitstand", shop, STANDS, PIT_WALL)
    return shop.materials, list(shop.images.items()), nodes


def grandstand(pit, left, right, first_material, title):
    """The larch grandstand beyond the left verge with the song's title on its board: (materials, images, nodes), all
    empty where a close return leaves no room."""
    placed = songpit._stand_frame(pit, left, right, songstructures._model("alpine_grandstand").bounds)
    if placed is None:
        return [], [], []
    origin, axis = placed
    shop = _Shop("alpine_stand", first_material)
    shop.board("banner", _board_image([(title, .62)], (2048, 194), (118, 26, 22)))
    nodes = []
    for _, key, p, n, uv, triangles in _parts("alpine_grandstand"):
        nodes += _mesh(f"nocol_alpine_stand_{key}", shop.get(key), origin+p @ axis, uv, triangles, n @ axis)
    return shop.materials, list(shop.images.items()), nodes


def _gate_frame(pit, role, nominal):
    """Gate centre, axes and transforms of the supports and beam on the banked deck. Pure.

    The kit's X points left, Y up and Z forward. The right foot of the start gate stands on the narrow pit wall.
    Alpine repeats short spans, other kits stretch one beam from its nominal length.
    """
    if role == "start":
        station, right_out, slim = pit.station(START_AHEAD), PIT_WALL, SLIM
    else:
        station, right_out, slim = pit.deck.distance[-1]-songpit.RUNOUT, songscenery.SHOULDER_WIDTH+1.4, 1.
    centre, right, _ = pit.deck.frame(np.asarray(station, float))
    up = np.array([0., 1., 0.])
    left = -songstructures._unit(right*[1., 0., 1.])
    axis = np.stack((left, up, np.cross(left, up)))
    rim = float(np.interp(station, pit.deck.distance, pit.deck.rim))
    a, b = -(rim+right_out), rim+songscenery.SHOULDER_WIDTH+1.4
    if nominal:
        places = {"Leg": [(slim, a), (1., b)], "Beam": [((b-a)/nominal, .5*(a+b))]}
    else:
        count = max(1, round((b-a)/SPAN))
        stretch = (b-a)/(count*SPAN)
        places = {"Tower": [(slim, a), (1., b)], "Span": [(stretch, a+k*SPAN*stretch) for k in range(count)]}
    return centre, axis, places


def gate(pit, role, shop, asset, parts, nominal=None, mesh=None):
    """Fit the gate kit's parts to the track. Return its meshes and the numbered lenses of the start lights."""
    centre, axis, places = _gate_frame(pit, role, nominal)
    nodes, lenses = [], []
    for name, key, p, n, uv, triangles in parts:
        if name.startswith("Lens"):
            if role == "start":
                lenses.append((int(name[4:]), centre+p @ axis, uv, triangles, n @ axis))
            continue
        kind, _, part = name.partition(" ")
        if kind == "Lamps" and role != "start" or nominal and kind not in (role.title(), "Lamps"):
            continue
        label = (part or kind) if nominal else name
        tag = f"nocol_{asset}_{role}_{label.lower()}_{key}"
        for scale, shift in places.get(label, [(1., 0.)]):
            world = centre+(p*[scale, 1., 1.]+[shift, 0., 0.]) @ axis
            turned = songstructures._unit(n/[scale, 1., 1.]) @ axis
            if mesh:
                nodes += mesh(tag, shop.get(key), key, world, uv, triangles, turned)
            else:
                material = shop.index["sign_"+role] if key == "sign" else shop.get(key)
                nodes += _mesh(tag, material, world, uv, triangles, turned)
    return nodes, lenses


def _start_lights(lenses, shop, data):
    """AC's start lights from lenses (index, points, uv, triangles, normals). Writes data/startinglights.ini."""
    songjet.enable_start_lights(data)
    stream, nodes = io.BytesIO(), []
    Image.new("RGB", (4, 4), (70, 8, 8)).save(stream, "PNG")
    for k, points, uv, triangles, normals in lenses:
        lamp = shop.add(f"lens{k}", kn5.Material(f"alpine_start_lamp_{k}", "ksPerPixel", 0, 0, 0,
                                                 _props(ksEmissive=(0., 0., 0.)), [("txDiffuse", 0, "alpine_lens.png")]),
                        {"alpine_lens.png": stream.getvalue()})
        nodes += obj_to_kn5.mesh_nodes(f"KS_START_LIGHT_{k}", lamp, True, points, uv, triangles, normals=normals)
    return nodes


def gates(pit, title, data, first_material):
    """The start gate with AC's start lights and, on an open stage, the finish gate: (materials, images, nodes).
    Writes data/startinglights.ini."""
    shop = _Shop("alpine_gate", first_material)
    size, green = (1792, 332), (34, 74, 48)
    words = songdesign.gate("alpine")
    shop.board("sign_start", _board_image([(words["start"], .44), (title, .24)], size, green))
    nodes, lenses = gate(pit, "start", shop, "alpine_gate", _parts("alpine_gate"))
    nodes += _start_lights(lenses, shop, data)
    if not pit.circuit:
        shop.board("sign_finish", _board_image([(words["finish"], .44), (title, .24)], size, green))
        nodes += gate(pit, "finish", shop, "alpine_gate", _parts("alpine_gate"))[0]
    return shop.materials, list(shop.images.items()), nodes
