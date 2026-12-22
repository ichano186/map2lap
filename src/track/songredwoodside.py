"""Redwood's Blender models along the road: guardrail, trunk sleeves, the tree that the road runs through, fallen giants.

tools/data/music/build_redwood.py models them. Its material names are keys of SURFACES, its UVs are metres. Each model
lies once in map2lap_redwood.kn5 and map2lap_redwood.lua places it. The pit and the gates are the Alpine pass's timber
buildings. Fronts face local -Z, heights are in metres."""
from functools import lru_cache
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app import paths
from track import (kn5, songalpine, songalpinefarm, songalpinepit, songbuild, songorbit, songredwood, songredwoodlife, songscenery,
                   songstructures, songtown, songwear)

UP = songtown.UP
ASSET, RINGS = "redwood", "redwood_rings.jpg"
# The forest's own kit, then the places (build_redwood_life.py) and the elk (build_redwood_elk.py).
KITS = (ASSET, "redwood_life", "redwood_elk")
# Photo, metres per repeat, tint.
SURFACES = {"bark": ("metasequoia_bark", 3.2, (1.22, 1.10, 1.02)), "char": ("metasequoia_bark", 2.2, (.24, .20, .19)),
            "timber": ("Planks037A", 2., (1.05, .92, .78)), "moss": ("moss_wood", 2.4, (.46, .56, .40)),
            "soil": ("forest_ground_04", 3., (.85, .68, .55)), "stone": ("mossy_stone_wall", 3., (1.05, 1., .95)),
            "shake": ("AlpineShingles", 2., (.66, .56, .47)), "pine": ("Planks037A", 2., (1.75, 1.5, 1.15)),
            "carved": ("Planks037A", 1.4, (.95, .60, .38)), "forest": ("Planks023A", 1.5, (.42, .72, .46)),
            "concrete": ("Concrete034", 4., (.98, .95, .86))}
SOLID = {"brown": (72, 42, 26), "cream": (232, 214, 168), "red": (158, 30, 26), "chrome": (196, 200, 204), "white": (226, 222, 210),
         "teal": (44, 132, 134), "glass": (34, 44, 52), "yellow": (214, 160, 36), "steel": (120, 124, 128), "orange": (206, 110, 40),
         "canvas": (188, 176, 142), "tentblue": (40, 88, 150), "rubber": (26, 26, 27), "denim": (56, 72, 108), "plaid": (150, 34, 30),
         "skin": (206, 158, 124), "leather": (76, 48, 30), "reed": (112, 124, 62), "iron": (32, 32, 34), "antler": (150, 124, 90)}
# What shines by itself: colour and strength. Neon and fire outshine the forest's shade by day.
GLOW = {"neonred": ((255, 60, 40), (11., 1.1, .6)), "neonteal": ((110, 255, 235), (1.3, 8., 7.2)), "lamp": ((255, 226, 176), (5., 3.9, 2.3)),
        "ember": ((255, 110, 30), (9., 2.4, .3)), "flame": ((255, 170, 60), (12., 4.8, .8))}
ELK = ("elkgraze", "elkstand", "elklie", "bullgraze", "bullstand")
RUST = (74, 50, 36)
SHORT, LONG = 4., 8.    # Straight pieces of rail. Eight metres on an 85 m bend leave the line by 9 cm.
# A rail stands outside bends tighter than BEND metres of radius from LEAD metres before to LEAD metres after them, on the
# approaches to a bridge and where the ground falls by more than DROP metres. Openings below twice CLOSE metres close.
BEND, LEAD, BRIDGE_LEAD, DROP, CLOSE = 260., 22., 26., 3., 18.
TRUNKS = ("trunka", "trunkb", "trunkc", "trunka", "trunkd", "trunkc")


@lru_cache(maxsize=1)
def parts():
    """The kit as {model: {finish: (positions, normals, uv, triangles)}}. Pure."""
    found = {}
    for model, instance in ((m, i) for m in map(songstructures._model, KITS) for i in m.instances):
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        name = model.document["nodes"][instance.node]["name"].rsplit(" ", 1)[0]
        for index in instance.primitives:
            part = model.primitives[index]
            key = model.materials[part.material]["name"]
            uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
            if key in SURFACES:
                uv = uv/SURFACES[key][1]
            found.setdefault(name, {}).setdefault(key, []).append(
                (part.positions @ turn.T+shift, part.normals @ turn.T, uv, np.asarray(part.indices).reshape(-1, 3)))
    result = {}
    for name, finishes in found.items():
        result[name] = {}
        for key, pieces in finishes.items():
            first = np.cumsum([0]+[len(p[0]) for p in pieces[:-1]])
            result[name][key] = (*(np.concatenate([p[k] for p in pieces]) for k in range(3)),
                                 np.concatenate([p[3]+a for p, a in zip(pieces, first)]))
    return result


def barrier():
    """The timber rail that songrails bends along the road: ({"pos", "uv"}, triangles). Pure."""
    p, _, uv, faces = parts()["barrier"]["timber"]
    return {"pos": p, "uv": uv}, faces


def _image(array):
    """Encoded RGB picture. Pure."""
    stream = io.BytesIO()
    Image.fromarray(np.asarray(array).clip(0, 255).astype("uint8")).save(stream, "JPEG", quality=91)
    return stream.getvalue()


def finish(key):
    """KN5 material and images for one finish of the kit. Pure."""
    if key in ELK:
        name = f"redwood_{key}.jpg"
        return songalpine._material("redwood_"+key, name), {name: Path(paths.ROOT, "assets/music", name).read_bytes()}
    if key in SOLID or key in GLOW:
        colour, light = GLOW.get(key, (SOLID.get(key), None))
        name = f"redwood_{key}.jpg"
        paint = songscenery._light_material("redwood_"+key, light, name, lit=True) if light else songalpine._material("redwood_"+key, name)
        if key in ("chrome", "glass", "teal"):
            polish = {"ksSpecular": .8, "ksSpecularEXP": 60.}
            paint.props = [(name_, polish.get(name_, value), *rest) for name_, value, *rest in paint.props]
        return paint, {name: _image(np.full((16, 16, 3), colour, float))}
    if key not in SURFACES:
        images = ({RINGS: Path(paths.ROOT, "assets/music", RINGS).read_bytes()} if key == "rings" else
                  {"redwood_steel.jpg": _image(np.full((16, 16, 3), RUST, float))})
        return songalpine._material("redwood_"+key, next(iter(images))), images
    source, _, tint = SURFACES[key]
    (_, data), (normal, relief) = songalpine.photo(source, "redwood_"+source.lower())
    # Trunks fill the view, the timber and moss never do.
    side = 2048 if key == "bark" else 1024
    colour, bumps = (np.asarray(Image.open(io.BytesIO(raw)).convert("RGB").resize((side, side), Image.Resampling.LANCZOS), float)
                     for raw in (data, relief))
    paint = songalpine._material("redwood_"+key, f"redwood_{key}.jpg")
    paint.shader = "ksPerPixelNM"
    normal = normal.replace(".dds", ".jpg")
    paint.maps.append(("txNormal", 1, normal))
    return paint, {f"redwood_{key}.jpg": _image(colour*tint), normal: _image(bumps)}


def library(ext, rows):
    """Write every placed model once and the rows (model, foot, side, up, look) for map2lap_redwood.lua."""
    kit, root = parts(), kn5.Node(1, ASSET, 1, matrix=tuple(np.eye(4).ravel()))
    slots, materials, images = {}, [], {}
    for name in sorted({row[0] for row in rows}):
        songbuild.checkpoint()
        for key, (points, normals, uv, faces) in kit[name].items():
            if key not in slots:
                slots[key] = len(materials)
                paint, pictures = finish(key)
                materials.append(paint)
                images.update(pictures)
            root.children += songalpinepit._mesh(f"nocol_redwood_{name}_{key}", slots[key], points, uv, faces, normals)
    kn5.write(ext/"map2lap_redwood.kn5", list(images.items()), materials, root)
    (ext/"map2lap_redwood.json").write_text(json.dumps(rows, allow_nan=False, separators=(",", ":")))


def _piece(role, a, b, sign, right):
    """A straight model between two points of the collision line, its front to the road. Pure."""
    side = songstructures._unit(b-a)
    out = sign*right*[1., 0., 1.]
    out = songstructures._unit(out-(out @ side)*side)
    if np.cross(UP, out) @ side < 0:
        side = -side
    rows = []
    songtown.put(rows, role, .5*(a+b), np.stack((side, np.cross(out, side), out)))
    return rows[0]


def _near(mask, distance, reach):
    """mask with every row that lies within reach metres of a set one. Pure."""
    at = distance[mask]
    if not len(at):
        return mask.copy()
    k = np.searchsorted(at, distance).clip(1, len(at)-1) if len(at) > 1 else np.zeros(len(distance), int)
    return np.minimum(abs(at[k]-distance), abs(at[np.maximum(k-1, 0)]-distance)) <= reach


def fenced(pit, left, right, items, height):
    """Whether a rail stands on the left and right of each row of the road, (rows, 2). Pure.

    A park road has one outside its bends, on bridges and above a drop; elsewhere the forest is open to the road.
    items: songredwoodlife's places. height(px, pz): the finished ground."""
    deck, result = pit.deck, []
    bend = songwear.curvature(deck.distance, deck.centre, deck.right)
    bridge = np.any([abs(deck.distance-p.station) < p.half+BRIDGE_LEAD for p in items if p.kind == "bridge"] or
                    [np.zeros(len(deck.distance), bool)], axis=0)
    for sign, line in ((-1, left), (1, right)):
        out = (line-deck.centre)[:, ::2]
        out /= np.linalg.norm(out, axis=1)[:, None]
        drop = np.any([line[:, 1]-height(*(line[:, ::2]+reach*out).T) > DROP for reach in (5., 11.)], axis=0)
        # Positive curvature turns to the right, so the left side is outside.
        need = _near(-sign*bend > 1./BEND, deck.distance, LEAD) | drop | bridge
        # Short openings between two rails close; a rail ends only where the road is calm again.
        result.append(~_near(~_near(need, deck.distance, CLOSE), deck.distance, CLOSE))
    return np.column_stack(result)


def rails(pit, left, right, plan):
    """The timber guardrail on the collision lines wherever fenced asks for one. It leaves room for the pit, the tree
    over the road and the sawn trunks. Pure."""
    deck, rows = pit.deck, []
    ground = plan["ground"][:3]
    needed = fenced(pit, left, right, plan["places"], lambda px, pz: songalpinefarm.height(*ground, px, pz))
    curve = abs(songwear.curvature(deck.distance, deck.centre, deck.right))
    gaps = [(f.station, 8.5 if f.role in songredwood.ARCHES else 2.3, f.sign) for f in plan.get("features", ())
            if f.role in (*songredwood.ARCHES, "sawna", "sawnb")]
    for sign, line in ((-1, left), (1, right)):
        free = needed[:, int(sign > 0)]
        if sign > 0:
            free = free & (pit.width(deck.distance) <= 0.)
        for station, half, own in gaps:
            if own in (0, sign):
                free = free & (abs(deck.distance-station) > half)
        along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]

        def at(s):
            return np.array([np.interp(s, along, c) for c in line.T])
        s = 0.
        while s < along[-1]-SHORT:
            i, j = np.searchsorted(along, [s, min(s+LONG, along[-1]-1e-6)])
            k = np.searchsorted(along, s+SHORT)
            if not free[max(0, i-1):k+1].all():
                s += 1.
                continue
            span = slice(max(0, i-1), j+1)
            long = s+LONG <= along[-1] and free[span].all() and curve[span].max() < 1/90.
            step = LONG if long else SHORT
            rows.append(_piece("raillong" if long else "rail", at(s), at(s+step), sign, deck.right[i]))
            s += step
    return rows


def sleeves(plan):
    """A detailed lower trunk for every giant near the road, scaled like its tree. Pure."""
    rows = []
    for k, tree in enumerate(plan["trees"]):
        if tree["model"] not in songredwood.GIANTS or tree["near"] >= songredwood.SLEEVES:
            continue
        turn, size = np.radians(tree["angle"]), tree["size"]
        wide = size*tree["width"]
        frame = np.array([[np.cos(turn), 0., -np.sin(turn)], [0., 1., 0.], [np.sin(turn), 0., np.cos(turn)]])
        songtown.put(rows, TRUNKS[k % len(TRUNKS)], tree["pos"], frame*[[wide], [size], [wide]])
    return rows


def build(ext, pit, left, right, plan, seed):
    """Write the model library and its placements."""
    rows = rails(pit, left, right, plan)+sleeves(plan)
    for f in plan["features"]:
        songtown.put(rows, f.role, f.foot, f.frame)
    ground = plan["ground"][:3]
    rows += songredwoodlife.models(plan["places"], pit, left, right, lambda px, pz: songalpinefarm.height(*ground, px, pz), seed)
    library(ext, rows)
    along = ", ".join(p.role for p in plan["places"])
    return (f"Roadside: {len(rows)} models, {sum(f.role in songredwood.ARCHES for f in plan['features'])} trees over the road\n"
            f"Places: {along or 'none'}")


def air(ext, analysis):
    """The song's energy for the mist and sunbeams of map2lap_redwoodair.lua."""
    (ext/"map2lap_redwoodair.json").write_text(json.dumps({"music": songorbit.music_curves(analysis)}, allow_nan=False,
                                                          separators=(",", ":")))
