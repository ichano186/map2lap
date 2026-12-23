"""Grand Prix's pit and gantries: twenty garages under a glazed lounge with the winners' podium over the start line, race
control at the end of the lane, a concrete pit wall with ten teams' stands, a start gantry and an open stage's finish.

tools/data/music/build_grandprix.py models them on the Alpine pit's frames, so the same code bends them onto the road."""
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from app import paths
from track import songalpinepit as alpine
from track import songgpkit, songpit, songpresets, songscenery, songstructures

NOMINAL = 20.               # Metres between the legs for which build_grandprix models a beam.
# The teams' stands on the pit wall, one for each pair of garages. The gantry's leg at START_AHEAD stands between two.
STANDS = 19.2*(np.arange(10)-4.5)
WALLS = np.arange(-songpit.GARAGE_END+4., songpit.GARAGE_END, 8.)
# What stands in a garage and in the lounge above it is drawn up to here: about eight bays from the fast lane.
INSIDE = 75.


def _board(lines, size=(2048, 400), ground=(20, 22, 28)):
    """White letters on a dark panel: centred lines of (text, share of the height) as JPEG bytes. Pure."""
    width, height = size
    image = Image.new("RGB", size, ground)
    pen = ImageDraw.Draw(image)
    free = (height-height*sum(share for _, share in lines))/(len(lines)+1)
    y = free
    for k, (label, share) in enumerate(lines):
        points = int(height*share)
        font = ImageFont.truetype(str(paths.FONTS)+"/ArchivoBlack-Regular.ttf", points)
        wide = pen.textlength(label, font=font)
        if wide > .9*width:
            font = font.font_variant(size=int(points*.9*width/wide))
        pen.text((width/2, y+height*share/2), label, font=font, fill=(244, 244, 240) if k == 0 else (236, 184, 24), anchor="mm")
        y += height*share+free
    stream = io.BytesIO()
    image.save(stream, "JPEG", quality=93)
    return stream.getvalue()


def _bent(pit, name, shop, parts, centres, out=0.):
    """parts (x along the lane, z right of the race edge plus out) bent along the pit around each centre: KN5 meshes."""
    nodes = []
    for key, (p, n, uv, triangles) in parts.items():
        points, normals = [], []
        for centre in centres:
            edge, right, up, forward = pit.axes(centre+p[:, 0])
            points.append(edge+(p[:, 2:]+out)*right+p[:, 1:2]*up)
            normals.append(n[:, :1]*forward+n[:, 1:2]*up+n[:, 2:]*right)
        faces = np.concatenate([triangles+k*len(p) for k in range(len(centres))])
        nodes += songgpkit.mesh(f"{name}_{key}", shop.get(key), key, np.concatenate(points), np.tile(uv, (len(centres), 1)), faces,
                                np.concatenate(normals))
    return nodes


def fittings(pit, first_material, line_material):
    """The pit building, the pit wall with the physical divider hidden in it and the painted lines in line_material:
    (materials, images, nodes)."""
    plain = songpresets.Preset("grandprix", "Grand Prix", False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=line_material, line_material=line_material)
    for node in nodes:
        if node.name.startswith("1WALL_"):
            node.renderable = node.cast_shadows = 0
    nodes += songpit._mouth_lines(pit, line_material)
    shop = songgpkit.Shop("grandprix_pit", first_material)
    for name, parts in songgpkit.pieces("grandprix_pitlane").items():
        made = _bent(pit, "nocol_grandprix_"+name.lower(), shop, parts, (0.,))
        if name.startswith("Bay"):
            for node in made:
                node.lod_out = INSIDE
                node.cast_shadows = 0           # The building's own shadow covers them.
        nodes += made
    for name, parts in songgpkit.pieces("grandprix_pitwall").items():
        nodes += _bent(pit, "nocol_grandprix_pit"+name.lower(), shop, parts, WALLS[int(name[4:])::4], alpine.PIT_WALL)
    for name, parts in songgpkit.pieces("grandprix_pitstand").items():
        nodes += _bent(pit, "nocol_grandprix_pit"+name.lower(), shop, parts, STANDS[int(name[5:]):][:1], alpine.PIT_WALL)
    return shop.materials, list(shop.images.items()), nodes


@lru_cache(maxsize=1)
def _gate_parts():
    return songgpkit.pieces("grandprix_gate")


def _gate(pit, role, station, right_out, slim, shop):
    """The gantry role at a deck station, its right leg right_out metres from the race edge and slim times as wide.
    Returns its meshes and the lenses' (index, points, uv, triangles, normals)."""
    centre, right, _ = pit.deck.frame(np.asarray(station, float))
    up = np.array([0., 1., 0.])
    left = -songstructures._unit(right*[1., 0., 1.])
    axis = np.stack((left, up, np.cross(left, up)))
    rim = float(np.interp(station, pit.deck.distance, pit.deck.rim))
    a, b = -(rim+right_out), rim+songscenery.SHOULDER_WIDTH+1.4
    places = {"Leg": [(slim, a), (1., b)], "Beam": [((b-a)/NOMINAL, .5*(a+b))], "Sign": [(1., 0.)]}
    nodes, lenses = [], []
    for name, parts in _gate_parts().items():
        if name.startswith("Lens"):
            if role == "start":
                p, n, uv, triangles = parts["lens"]
                lenses.append((int(name[4:]), centre+p @ axis, uv, triangles, n @ axis))
            continue
        kind, _, part = name.partition(" ")
        if kind == "Lamps" and role != "start" or kind != "Lamps" and kind != role.title():
            continue
        for key, (p, n, uv, triangles) in parts.items():
            for scale, shift in places.get(part, [(1., 0.)]):
                world = centre+(p*[scale, 1., 1.]+[shift, 0., 0.]) @ axis
                turned = songstructures._unit(n/[scale, 1., 1.]) @ axis
                nodes += songgpkit.mesh(f"nocol_grandprix_gate_{role}_{(part or kind).lower()}_{key}", shop.get(key), key, world, uv, triangles, turned)
    return nodes, lenses


def gates(pit, title, data, first_material):
    """The start gantry with AC's start lights and, on an open stage, the finish: (materials, images, nodes).
    Writes data/startinglights.ini."""
    shop = songgpkit.Shop("grandprix_gate", first_material)
    shop.board("sign_start", _board([("START", .46), (title, .26)]))
    nodes, lenses = _gate(pit, "start", pit.station(alpine.START_AHEAD), alpine.PIT_WALL, alpine.SLIM, shop)
    nodes += alpine._start_lights(sorted(lenses, key=lambda lens: lens[0]), shop, data)
    if not pit.circuit:
        shop.board("sign_finish", _board([("FINISH", .46), (title, .26)]))
        nodes += _gate(pit, "finish", pit.deck.distance[-1]-songpit.RUNOUT, songscenery.SHOULDER_WIDTH+1.4, 1., shop)[0]
    return shop.materials, list(shop.images.items()), nodes
