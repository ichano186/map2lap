"""Redwood's pit and gates: a ranger station of log lodges, a fallen trunk as pit wall, a start gate of living trunks and a
park entrance as finish.

tools/data/music/build_redwood_pit.py models them on the Alpine pass's frames, so the same code places them. Their
materials are songredwoodside.SURFACES, SOLID and, inside the workshops, songalpinepit's."""
from dataclasses import replace
from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from app import paths
from track import songalpinepit as alpine
from track import songpit, songpresets, songredwoodside, songscenery, songstructures

SOLID = {key: songredwoodside.SOLID[key] for key in ("brown", "cream")}
NOMINAL = 20.           # Metres between the legs for which build_redwood_pit models a beam.


class _Shop(alpine._Shop):
    """The materials that a building uses, this design's finishes before the Alpine workshops'."""

    def get(self, key):
        """The index of the material named key in the GLB."""
        if key in self.index:
            return self.index[key]
        if key in SOLID:
            stream = io.BytesIO()
            Image.new("RGB", (8, 8), SOLID[key]).save(stream, "JPEG", quality=95)
            return self.board(key, stream.getvalue())
        if key in songredwoodside.SURFACES or key == "rings":
            paint, images = songredwoodside.finish(key)
            return self.add(key, replace(paint, name=f"{self.prefix}_{key}"), images)
        return super().get(key)


@lru_cache(maxsize=None)
def _parts(asset):
    """songalpinepit._parts with this design's metres per repeat. Pure."""
    result = []
    for name, key, p, n, uv, triangles in alpine._parts(asset):
        if key in songredwoodside.SURFACES:
            uv = uv/songredwoodside.SURFACES[key][1]
        result.append((name, key, p, n, uv, triangles))
    return result


def _board(lines, size=(2048, 400)):
    """Letters routed into a brown board: centred lines of (text, share of the height) as JPEG bytes. Pure."""
    width, height = size
    grain = np.asarray(Image.open(io.BytesIO(songredwoodside.finish("timber")[1]["redwood_timber.jpg"])).convert("L")
                       .resize((1024, 1024)), float)
    grain = np.tile(.5+.5*grain/grain.mean(), (height//1024+1, width//1024+1))[:height, :width]
    letters, groove = Image.new("L", size), Image.new("L", size)
    y = free = (height-height*sum(share for _, share in lines))/(len(lines)+1)
    for label, share in lines:
        points = int(height*share)
        font = ImageFont.truetype(str(paths.FONTS)+"/LiberationSans-Bold.ttf", points)
        wide = ImageDraw.Draw(letters).textlength(label, font=font)
        if wide > .84*width:
            font = ImageFont.truetype(str(paths.FONTS)+"/LiberationSans-Bold.ttf", int(points*.84*width/wide))
        at = (width/2, y+height*share/2)
        ImageDraw.Draw(groove).text((at[0]-3, at[1]-4), label, font=font, fill=255, anchor="mm", stroke_width=2)
        ImageDraw.Draw(letters).text(at, label, font=font, fill=255, anchor="mm")
        y += height*share+free
    image = grain[..., None]*np.array(SOLID["brown"])
    for mask, colour in ((groove, (22, 12, 8)), (letters, SOLID["cream"])):
        cover = np.asarray(mask, float)[..., None]/255.
        image = image*(1.-cover)+cover*np.array(colour)*(.75+.25*grain[..., None])
    stream = io.BytesIO()
    Image.fromarray(image.clip(0, 255).astype("uint8")).save(stream, "JPEG", quality=92)
    return stream.getvalue()


def fittings(pit, first_material, line_material):
    """The ranger station, the log pit wall with the physical divider hidden in it and the painted lines in line_material:
    (materials, images, nodes)."""
    plain = songpresets.Preset("redwood", "Redwood", False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=line_material, line_material=line_material)
    for node in nodes:
        if node.name.startswith("1WALL_"):
            node.renderable = node.cast_shadows = 0
    nodes += songpit._mouth_lines(pit, line_material)
    shop = _Shop("redwood_pit", first_material)
    for asset, name, centres, out in (
            ("redwood_pitlane", "nocol_redwood_pit", (0.,), 0.),
            ("redwood_pitwall", "nocol_redwood_pitwall", np.arange(-songpit.GARAGE_END+4., songpit.GARAGE_END, 8.), alpine.PIT_WALL),
            ("redwood_pitstand", "nocol_redwood_pitstand", alpine.STANDS, alpine.PIT_WALL)):
        nodes += alpine._along(pit, asset, name, shop, centres, out, _parts)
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
    places = {"Leg": [(slim, a), (1., b)], "Beam": [((b-a)/NOMINAL, .5*(a+b))], "Sign": [(1., 0.)]}
    nodes, lenses = [], []
    for name, key, p, n, uv, triangles in _parts("redwood_gate"):
        kind, _, part = name.partition(" ")
        if kind == "Lens":
            if role == "start":
                lenses.append((int(part), centre+p @ axis, uv, triangles, n @ axis))
            continue
        if kind not in (role.title(), "Lamps") or kind == "Lamps" and role != "start":
            continue
        material = shop.index["sign_"+role] if key == "sign" else shop.get(key)
        for scale, shift in places.get(part, [(1., 0.)]):
            world = centre+(p*[scale, 1., 1.]+[shift, 0., 0.]) @ axis
            turned = songstructures._unit(n/[scale, 1., 1.]) @ axis
            nodes += alpine._mesh(f"nocol_redwood_gate_{role}_{(part or kind).lower()}_{key}", material, world, uv, triangles, turned)
    return nodes, lenses


def gates(pit, title, data, first_material):
    """The start gate with AC's start lights and, on an open stage, the park entrance as finish: (materials, images,
    nodes). Writes data/startinglights.ini."""
    shop = _Shop("redwood_gate", first_material)
    shop.board("sign_start", _board([("START", .44), (title, .24)]))
    nodes, lenses = _gate(pit, "start", pit.station(alpine.START_AHEAD), alpine.PIT_WALL, alpine.SLIM, shop)
    nodes += alpine._start_lights(lenses, shop, data)
    if not pit.circuit:
        shop.board("sign_finish", _board([("FINISH", .44), (title, .24)]))
        nodes += _gate(pit, "finish", pit.deck.distance[-1]-songpit.RUNOUT, songscenery.SHOULDER_WIDTH+1.4, 1., shop)[0]
    return shop.materials, list(shop.images.items()), nodes
