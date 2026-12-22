"""Norway's pit and gates: a row of harbour warehouses, a snowy bulwark as pit wall, a boathouse over the start and two
harbour lights at the finish.

tools/data/music/build_norway_pit.py models them. Their materials are songnorwaykit's and, inside the boxes,
songalpinepit's."""
from dataclasses import replace
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from app import paths
from track import kn5, obj_to_kn5, songalpinepit, songdesign, songjet, songnorwaykit, songpit, songpresets, songscenery, songstructures

NOMINAL = 20.           # Metres between the legs for which build_norway_pit models a beam.
# The box lamps of songscenery with a softer glass: the script brightens the dusk, and a tube as bright as elsewhere would
# burn out to red.
LIGHTING = songscenery.STANDALONE_BOX_LIGHTING.replace("VALUE_0 = 1, 0.87, 0.69, 20", "VALUE_0 = 1, 0.87, 0.69, 4")
RED, WHITE = (112, 26, 22), (236, 238, 236)


class _Shop(songalpinepit._Shop):
    """The materials that a building uses: this design's paints before those of the Alpine workshops."""

    def __init__(self, prefix, first_material):
        super().__init__(prefix, first_material)
        self.kit = songnorwaykit.Shop(lit=True)

    def get(self, key):
        """The index of the material named key in the GLB. A lamp keeps the name by which CSP lights the boxes."""
        if key in self.index:
            return self.index[key]
        if key == "lamp" or key not in songnorwaykit._keys():
            return super().get(key)
        name = key if key in songnorwaykit.SURFACES or key in songnorwaykit.GLOW else "palette"
        if name not in self.index:
            paint = self.kit.materials[self.kit.get(name)]
            self.add(name, replace(paint, name=f"{self.prefix}_{name}"), dict(self.kit.images))
        self.index[key] = self.index[name]
        return self.index[key]


@lru_cache(maxsize=None)
def _parts(asset):
    """songalpinepit._parts with this design's metres per repeat and its plain colours on the palette sheet. Pure."""
    result = []
    for name, key, p, n, uv, triangles in songalpinepit._parts(asset):
        if key in songnorwaykit.SURFACES:
            uv = uv/songnorwaykit.SURFACES[key][1]
        elif key in songnorwaykit._keys() and key != "lamp":
            uv = np.broadcast_to(songnorwaykit._swatch(key), uv.shape).copy()
        result.append((name, key, p, n, uv, triangles))
    return result


def _along(pit, asset, name, shop, centres=(0.,), out=0.):
    """Bend asset (x along the lane, z right of the race edge plus out) along the pit, once around each centre. Parts that
    share a material become one mesh."""
    groups = {}
    for _, key, p, n, uv, triangles in _parts(asset):
        for centre in centres:
            edge, right, up, forward = pit.axes(centre+p[:, 0])
            groups.setdefault(shop.get(key), []).append((edge+(p[:, 2:]+out)*right+p[:, 1:2]*up,
                                                         n[:, :1]*forward+n[:, 1:2]*up+n[:, 2:]*right, uv, triangles))
    nodes = []
    for material, parts in groups.items():
        points, normals, uv, faces = songnorwaykit._joined(parts)
        nodes += songalpinepit._mesh(f"{name}_{material-shop.first}", material, points, uv, faces, normals)
    return nodes


def _board(lines, size, ground=RED):
    """White letters painted on boards: centred lines of (text, share of the height) as JPEG bytes. Pure."""
    width, height = size
    grain = np.asarray(Image.open(io.BytesIO(songnorwaykit.songalpine.photo("Planks023A", "x")[0][1])).convert("L").resize((1024, 1024)), float)
    grain = np.tile(.7+.3*grain/grain.mean(), (height//1024+1, width//1024+1))[:height, :width, None]
    image = Image.new("RGB", size, ground)
    draw = ImageDraw.Draw(image)
    edge = height//22
    draw.rectangle((edge, edge, width-edge, height-edge), outline=WHITE, width=max(3, height//46))
    free = (height-height*sum(share for _, share in lines))/(len(lines)+1)
    y = free
    for label, share in lines:
        points = int(height*share)
        font = ImageFont.truetype(str(paths.FONTS)+"/LiberationSans-Bold.ttf", points)
        wide = draw.textlength(label, font=font)
        if wide > .88*width:
            font = ImageFont.truetype(str(paths.FONTS)+"/LiberationSans-Bold.ttf", int(points*.88*width/wide))
        draw.text((width/2, y+height*share/2), label, font=font, fill=WHITE, anchor="mm")
        y += height*share+free
    stream = io.BytesIO()
    Image.fromarray((np.asarray(image, float)*grain).clip(0, 255).astype("uint8")).save(stream, "JPEG", quality=92)
    return stream.getvalue()


def fittings(pit, first_material, line_material):
    """The warehouses, the bulwark with the physical divider hidden in it and the painted lines in line_material:
    (materials, images, nodes)."""
    plain = songpresets.Preset("norway", "Norway", False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=line_material, line_material=line_material)
    for node in nodes:
        if node.name.startswith("1WALL_"):
            node.renderable = node.cast_shadows = 0
    nodes += songpit._mouth_lines(pit, line_material)
    shop = _Shop("norway_pit", first_material)
    for asset, name, centres, out in (
            ("norway_pitlane", "nocol_norway_pit", (0.,), 0.),
            ("norway_pitwall", "nocol_norway_pitwall", np.arange(-songpit.GARAGE_END+4., songpit.GARAGE_END, 8.), songalpinepit.PIT_WALL),
            ("norway_pitstand", "nocol_norway_pitstand", songalpinepit.STANDS, songalpinepit.PIT_WALL)):
        nodes += _along(pit, asset, name, shop, centres, out)
    return shop.materials, list(shop.images.items()), nodes


def _gate(pit, role, station, right_out, slim, shop):
    """The gate role at a deck station, its right leg right_out metres from the race edge and slim times as wide.
    Returns its meshes and the lenses' (index, points, uv, triangles, normals)."""
    centre, right, _ = pit.deck.frame(np.asarray(station, float))
    up = np.array([0., 1., 0.])
    left = -songstructures._unit(right*[1., 0., 1.])
    axis = np.stack((left, up, np.cross(left, up)))
    rim = float(np.interp(station, pit.deck.distance, pit.deck.rim))
    a, b = -(rim+right_out), rim+songscenery.SHOULDER_WIDTH+1.4
    places = {"Leg": [(slim, a), (1., b)], "Beam": [((b-a)/NOMINAL, .5*(a+b))]}
    nodes, lenses = [], []
    for name, key, p, n, uv, triangles in _parts("norway_gate"):
        kind, _, part = name.partition(" ")
        if kind == "Lens":
            if role == "start":
                lenses.append((int(part), centre+p @ axis, uv, triangles, n @ axis))
            continue
        if kind != role.title() and not (kind == "Lamps" and role == "start"):
            continue
        material = shop.index["sign_"+role] if key == "sign" else shop.get(key)
        for scale, shift in places.get(part, [(1., 0.)]):
            world = centre+(p*[scale, 1., 1.]+[shift, 0., 0.]) @ axis
            turned = songstructures._unit(n/[scale, 1., 1.]) @ axis
            nodes += songalpinepit._mesh(f"nocol_norway_gate_{role}_{(part or kind).lower()}_{key}", material, world, uv, triangles, turned)
    return nodes, lenses


def gates(pit, title, data, first_material):
    """The start gate with AC's start lights and, on an open stage, the finish gate: (materials, images, nodes). Writes
    data/startinglights.ini."""
    shop, words = _Shop("norway_gate", first_material), songdesign.gate("norway")
    shop.add("sign_start", *_sign("start", [(words["start"], .44), (title, .24)], (2048, 539)))
    nodes, lenses = _gate(pit, "start", pit.station(songalpinepit.START_AHEAD), songalpinepit.PIT_WALL, songalpinepit.SLIM, shop)
    songjet.enable_start_lights(data)
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), (70, 8, 8)).save(stream, "PNG")
    for k, points, uv, triangles, normals in lenses:
        lamp = shop.add(f"lens{k}", kn5.Material(f"norway_start_lamp_{k}", "ksPerPixel", 0, 0, 0,
                                                 songalpinepit._props(ksEmissive=(0., 0., 0.)), [("txDiffuse", 0, "norway_lens.png")]),
                        {"norway_lens.png": stream.getvalue()})
        nodes += obj_to_kn5.mesh_nodes(f"KS_START_LIGHT_{k}", lamp, True, points, uv, triangles, normals=normals)
    if not pit.circuit:
        shop.add("sign_finish", *_sign("finish", [(words["finish"], .44), (title, .24)], (2048, 544)))
        nodes += _gate(pit, "finish", pit.deck.distance[-1]-songpit.RUNOUT, songscenery.SHOULDER_WIDTH+1.4, 1., shop)[0]
    return shop.materials, list(shop.images.items()), nodes


def _sign(role, lines, size):
    """The material and image of a gate's board, lit by its own lamps so that it reads at night. Pure."""
    name = f"norway_sign_{role}.jpg"
    return (kn5.Material(f"norway_sign_{role}", "ksPerPixel", 0, 0, 0, songalpinepit._props(ksEmissive=(.55, .5, .42)),
                         [("txDiffuse", 0, name)]), {name: _board(lines, size)})
