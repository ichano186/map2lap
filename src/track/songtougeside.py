"""Everything that stands along the Touge road: guardrails, walls, signs, the rest area, shrines, lookouts and village.

tools/data/music/build_touge.py models all of it in Blender. Its material names are keys of SURFACES (a photo),
PAINT (a matt colour), GLOW (a shining one) or touge_signs.jpg, and its UVs are metres. Each model lies once in
map2lap_touge.kn5 and map2lap_touge.lua places it. Only lamp glass and the timing gates go into the track's own KN5,
where CSP finds the lamps by material. Fronts face local -Z, heights are in metres."""
from functools import lru_cache
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app import paths
from scenery import lamps
from track import (kn5, obj_to_kn5, songalpine, songalpinefarm, songalpinepit, songasfalto, songbuild, songjet, songlamps,
                   songorbit, songpit, songpresets, songscenery, songstructures, songtouge, songtougesites, songtown)

UP = songtown.UP
ASSET, SHEET = "touge", "touge_signs.jpg"
# Photo, metres per repeat, tint.
SURFACES = {"concrete": ("Concrete034", 3., (.86, .87, .82)), "granite": ("Concrete034", 2., (.80, .80, .77)),
            "darkwood": ("Planks023A", 1.5, (.42, .34, .28)), "wood": ("Planks037A", 2., (1.3, 1.1, .9)),
            "plaster": ("Plaster001", 3., (.92, .90, .84)), "moss": ("Ground048", 3., (.72, .80, .52))}
PAINT = {"white": (206, 206, 200), "steel": (128, 132, 136), "iron": (38, 38, 41), "vermilion": (176, 44, 24),
         "orange": (226, 104, 24), "mirror": (150, 164, 176), "rubber": (22, 22, 23), "pane": (28, 34, 42),
         "tiles": (52, 56, 64), "skin": (196, 150, 120), "hair": (24, 20, 18), "denim": (46, 62, 96),
         "red": (170, 26, 26), "cream": (214, 204, 176), "black": (30, 30, 32), "navy": (30, 40, 82),
         "green": (38, 92, 62), "rope": (190, 172, 122)}
# Shares of white-out by night. A reflector answers no headlamp in AC, so it glimmers by itself.
GLOW = {"warm": (255, 186, 100), "cold": (206, 230, 255), "paper": (236, 156, 78), "tail": (120, 8, 8),
        "reflector": (150, 70, 12)}
LAMPS = {"sodium": ("1, 0.58, 0.22", 27., 150, 6.), "white": ("0.86, 0.94, 1", 15., 160, 4.),
         "warm": ("1, 0.72, 0.42", 11., 165, 3.2)}
CONFIG = (songtouge.CONFIG
          + "".join(lamps.config(["touge_glass_"+key], include=k == 0, colour=colour, range_m=reach, spot=spot,
                                 intensity=power, glass=9, specular=.5)
                    for k, (key, (colour, reach, spot, power)) in enumerate(LAMPS.items()))
          + """
[MATERIAL_ADJUSTMENT_...]
MATERIALS = touge_start, touge_finish
KEY_0 = ksEmissive
VALUE_0 = 0.62, 0.66, 0.72, 1
VALUE_0_OFF = 0, 0, 0
CONDITION = NIGHT_SMOOTH
""")

# Straight pieces of rail and wall. Eight metres on an 85 m bend leave the line by 9 cm.
SHORT, LONG = 4., 8.
# songalpine.raised_verge lets the hillside rise at one in one from about 8 m behind the line on a long song's 5 m grid.
# The models' shoulders meet that slope 14 m behind a wall and 17 m behind a framed cut: the ground there must be at
# least this high, or their backs would stand free.
WALL, FRAME = 4.3, 7.6
# The shortest run of one kind: posts and walls that alternate every few metres look like debris.
RUN = 24.
PALETTE = 16            # Pixels per colour. UVs hit its middle, clear of the neighbours in every mip level.


@lru_cache(maxsize=1)
def _swatches():
    """Column of each plain colour in the shared strip. Pure."""
    return {name: k for k, name in enumerate((*PAINT, *GLOW))}


@lru_cache(maxsize=1)
def parts():
    """The kit as {model: {finish: (positions, normals, uv, triangles)}}. Plain colours merge into "paint" and "glow",
    lamp glass keeps its light_ key. Pure."""
    model = songstructures._model(ASSET)
    found = {}
    column = _swatches()
    for instance in model.instances:
        turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
        name = model.document["nodes"][instance.node]["name"].rsplit(" ", 1)[0]
        for index in instance.primitives:
            part = model.primitives[index]
            key = model.materials[part.material]["name"]
            uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
            finish = key
            if key in SURFACES:
                uv = uv/SURFACES[key][1]
            elif key in column:
                finish = "glow" if key in GLOW else "paint"
                uv = np.broadcast_to([(column[key]+.5)/len(column), .5], uv.shape)
            found.setdefault(name, {}).setdefault(finish, []).append(
                (part.positions @ turn.T+shift, part.normals @ turn.T, uv, np.asarray(part.indices).reshape(-1, 3)))
    result = {}
    for name, finishes in found.items():
        result[name] = {}
        for finish, pieces in finishes.items():
            first = np.cumsum([0]+[len(p[0]) for p in pieces[:-1]])
            result[name][finish] = (*(np.concatenate([p[k] for p in pieces]) for k in range(3)),
                                    np.concatenate([p[3]+a for p, a in zip(pieces, first)]))
    return result


def _image(array, kind="JPEG"):
    """Encoded RGB picture. Pure."""
    stream = io.BytesIO()
    Image.fromarray(np.asarray(array).clip(0, 255).astype("uint8")).save(stream, kind, **({"quality": 91} if kind == "JPEG" else {}))
    return stream.getvalue()


def finish(key):
    """KN5 material and images for one finish of the kit. Pure."""
    if key in SURFACES:
        source, _, tint = SURFACES[key]
        (_, data), (normal, relief) = songalpine.photo(source, "touge_"+source.lower())
        colour = np.asarray(Image.open(io.BytesIO(data)).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS), float)
        bumps = np.asarray(Image.open(io.BytesIO(relief)).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS))
        paint = songalpine._material("touge_"+key, f"touge_{key}.jpg")
        paint.shader = "ksPerPixelNM"
        normal = normal.replace(".dds", ".jpg")
        paint.maps.append(("txNormal", 1, normal))
        return paint, {f"touge_{key}.jpg": _image(colour*tint), normal: _image(bumps)}
    if key in ("sign", "signlit"):
        texture, images = SHEET, {SHEET: Path(paths.ROOT, "assets/music", SHEET).read_bytes()}
    else:
        strip = np.repeat(np.array([[*PAINT.values(), *GLOW.values()]], float), PALETTE, axis=1).repeat(PALETTE, axis=0)
        texture, images = "touge_paint.png", {"touge_paint.png": _image(strip, "PNG")}
    paint = songalpine._material("touge_"+key, texture)
    shine = {"glow": 1.15, "signlit": .75}.get(key)
    if shine:
        paint.props.append(("ksEmissive", 0., (0., 0.), (shine,)*3, (0., 0., 0., 0.)))
    return paint, images


def library(ext, rows):
    """Write every placed model once and the rows (model, foot, side, up, look) for map2lap_touge.lua."""
    kit, root = parts(), kn5.Node(1, ASSET, 1, matrix=tuple(np.eye(4).ravel()))
    slots, materials, images = {}, [], {}
    for name in sorted({row[0] for row in rows}):
        for key, (points, normals, uv, faces) in kit[name].items():
            if key.startswith("light_"):
                continue
            if key not in slots:
                slots[key] = len(materials)
                paint, pictures = finish(key)
                materials.append(paint)
                images.update(pictures)
            root.children += songalpinepit._mesh(f"nocol_touge_{name}_{key}", slots[key], points, uv, faces, normals)
    kn5.write(ext/"map2lap_touge.kn5", list(images.items()), materials, root)
    (ext/"map2lap_touge.json").write_text(json.dumps(rows, allow_nan=False, separators=(",", ":")))


# ---------------------------------------------------------------- the road's edges

def _open(pit, sign):
    """Whether each deck row has a rail or wall: everywhere but along the pit lane's own side. Pure."""
    width = pit.width(pit.deck.distance)
    return width <= 0. if sign > 0 else np.ones(len(width), bool)


def kinds(pit, sides, plan, sign):
    """0 rail, 1 block wall or 2 framed cut per deck row, from the finished ground behind the line. Pure."""
    deck, line = pit.deck, sides[int(sign > 0)]
    out = sign*songstructures._unit(deck.right*[1., 0., 1.])
    x, z, y = plan["ground"][:3]

    def rise(metres):
        p = line+metres*out
        return songalpinefarm.height(x, z, y, p[:, 0], p[:, 2])-line[:, 1]
    kind = np.where(rise(10.) < 1., 0, np.where(rise(17.) > FRAME, 2, np.where(rise(14.) > WALL, 1, 0)))
    # A wall leans back 1.2 m and its shoulder runs on for six more: not in front of a building or the grid.
    for site in plan.get("sites", ()):
        if site.sign == sign:
            kind[abs(deck.distance-site.station) < site.half+3.] = 0
    room = np.broadcast_to(plan.get("room", songtouge.SHELF), (len(line), 2))[:, int(sign > 0)]
    kind[room < .95*songtouge.SHELF] = 0
    start = 0
    for stop in [*np.flatnonzero(np.diff(kind))+1, len(kind)]:
        if deck.distance[min(stop, len(kind)-1)]-deck.distance[start] < RUN:
            kind[start:stop] = 0
        start = stop
    return kind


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


def edges(pit, left, right, plan):
    """Rails on the valley side, walls and framed cuts where the hillside climbs, end to end on both lines. Pure."""
    deck, rows = pit.deck, []
    curve = np.abs(songtougesites.bends(pit))
    for sign, line in ((-1, left), (1, right)):
        kind, free = kinds(pit, (left, right), plan, sign), _open(pit, sign)
        along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]

        def at(s):
            return np.array([np.interp(s, along, c) for c in line.T])
        s = 0.
        while s < along[-1]-SHORT:
            i, j = np.searchsorted(along, [s, min(s+LONG, along[-1]-1e-6)])
            if not free[i]:
                s += 1.
                continue
            span = slice(max(0, i-1), j+1)
            long = s+LONG <= along[-1] and free[span].all() and np.ptp(kind[span]) == 0 and curve[span].max() < 1/90.
            step = LONG if long else SHORT
            role = ("rail", "wall", "frame")[kind[i]]+("long" if long else "")
            rows.append(_piece(role, at(s), at(s+step), sign, deck.right[i]))
            s += step
    return rows


# ---------------------------------------------------------------- places and signs

def _site_rows(site, rng):
    """A place's building with its lights, cars, people and banners. Pure."""
    rows = []

    def put(role, along, out, turn=0., lift=0.):
        c, s = np.cos(turn), np.sin(turn)
        frame = np.array([[c, 0., -s], [0., 1., 0.], [s, 0., c]]) @ site.frame
        songtown.put(rows, role, site.at(along, out, lift), frame)
    cars = ("coupea", "coupeb", "coupec", "couped")
    if site.role == "station":
        put("station", 0., 7.2)
        put(cars[rng.integers(4)], -4.2, 3.7, np.pi)
        put("soba", 8.9, 2.2)
    elif site.role == "lookout":
        put("drinks", -11.6, 4.6)
        put("rest", 13.8, 1.1)
        for k, along in enumerate(np.linspace(-6.4, 9.2, 5)):
            if rng.random() < .8:
                put(cars[(k+rng.integers(4)) % 4], along, 4.4, np.pi/2+rng.uniform(-.06, .06))
        put("crowd"+"abc"[rng.integers(3)], 1.4, 1.1)
        put("pole", -8.4, 7.6)
    elif site.role == "shrine":
        put("torii", 0., 2.4)
        for out in (4.2, 7.):
            for side in (-1, 1):
                put("lantern", side*2.3, out)
        put("shrine", 0., 13.4)
    elif site.role == "tofu":
        put("tofu", 0., 6.4)
        put("couped", -.4, 1.75, 0.)
    else:
        put(site.role, 0., 6.2)
    return rows


def _bend_sites(pit):
    """The tightest row of each bend under 110 m radius and its outer side. Pure."""
    d = pit.deck.distance
    curve = songtougesites.bends(pit)
    tight = abs(curve) > 1/110.
    result, start = [], None
    for k in range(len(d)+1):
        inside = k < len(d) and tight[k] and (start is None or np.sign(curve[k]) == np.sign(curve[start]))
        if inside and start is None:
            start = k
        elif not inside and start is not None:
            if d[k-1]-d[start] > 14.:
                peak = start+int(np.argmax(abs(curve[start:k])))
                result.append((d[start], d[peak], d[k-1], -int(np.sign(curve[peak])), abs(curve[peak])))
            start = k if k < len(d) and tight[k] else None
    return result


def roadside(pit, left, right, plan, seed):
    """Rows for all signs, mirrors, lamps, spectators and places behind the rails. Pure."""
    sides, deck, rows = (left, right), pit.deck, []
    rng = songorbit._random(seed, "touge/roadside")
    kind = {sign: kinds(pit, sides, plan, sign) for sign in (-1, 1)}
    room = np.broadcast_to(plan.get("room", songtouge.SHELF), (len(deck.distance), 2))
    sites = plan.get("sites", ())
    used = {-1: [], 1: []}

    def place(role, sign, station, out, clear, *, lift=0., wall=False):
        """Put role behind the line unless a wall, the pit, a building or an earlier model is in the way."""
        k = int(np.clip(np.searchsorted(deck.distance, station), 1, len(deck.distance)-2))
        if not 5. < station < deck.distance[-1]-5. or (sign > 0 and pit.width(deck.distance[k]) > 0.):
            return False
        if (kind[sign][k-1:k+2] != 0).any() != wall or room[k, int(sign > 0)] < min(out, songtouge.SHELF)-.05:
            return False
        if any(abs(station-at) < clear+reach for at, reach in used[sign]):
            return False
        foot, frame, _ = songtougesites.pose(pit, sides, sign, station)
        songtown.put(rows, role, foot+out*frame[2]+lift*UP, frame)
        used[sign].append((station, clear))
        return True
    for site in sites:
        rows += _site_rows(site, rng)
        used[site.sign].append((site.station, site.half))
    for k, (start, peak, end, outer, curve) in enumerate(_bend_sites(pit)):
        if curve > 1/60.:
            place("mirror", outer, peak, .55, 1.2)
        # Watchers gather where cars slide: behind the rail, or up on the wall with their feet at its coping.
        if curve > 1/75. and rng.random() < .55:
            role = "crowd"+"abc"[rng.integers(3)]
            place(role, outer, peak+7., .8, 3.) or place(role, outer, peak, 1.3, 3., lift=2.62, wall=True)
        # A driver sees the arrows on the outside point into the bend.
        arrow = "left" if outer > 0 else "right"
        for station in np.arange(start+4., end-2., 12. if curve > 1/60. else 18.):
            place(arrow, outer, station, .45, .8)
        place(("bend", "limit")[k % 2], -1, start-55., .6, 1.)
    if not pit.circuit:
        place("pass", -1, pit.origin+pit.access_end+70., 1., 2.4) or place("pass", 1, pit.origin+pit.access_end+90., 1., 2.4)
    # Single lamps in the dark: every forty metres in the village and on the grid, elsewhere one in 300 m.
    village = [s.station for s in sites if s.role in ("tofu", "housea", "houseb", "housec")]
    station, last = 20., -1e9
    while station < deck.distance[-1]-10.:
        lively = any(abs(station-v) < 35. for v in village) or abs(pit.offset(station)) < pit.access_end
        if station-last > (39. if lively else 300.) and (place("pole", -1, station, .8, .7) or place("pole", 1, station, .8, .7)):
            last = station
        station += 7.
    for station in np.arange(400., deck.distance[-1]-200., 1100.):
        for shift in (0., 30., 60., 90.):
            if place("drinks", 1 if rng.random() < .5 else -1, station+shift, 1.2, 3.):
                break
    for origin, frame in songlamps.bays(pit):
        songtown.put(rows, "garage", origin, frame)
    return rows


# ---------------------------------------------------------------- the track's own KN5

def glass(rows, first_material):
    """Lamp glass of all placed models: (materials, meshes). CSP turns each quad into a light by night. Pure."""
    kit, materials, nodes = parts(), [], []
    for slot, key in enumerate(LAMPS):
        materials.append(songscenery._light_material("touge_glass_"+key, (0., 0., 0.), lit=True))
        points, faces, count = [], [], 0
        for row in rows:
            part = kit[row[0]].get("light_"+key)
            if part is None:
                continue
            values = np.asarray(row[1:], float)
            points.append(values[:3]+part[0] @ values[3:].reshape(3, 3))
            faces.append(part[3]+count)
            count += len(part[0])
        if points:
            nodes += obj_to_kn5.mesh_nodes("nocol_touge_glass_"+key, first_material+slot, True, np.concatenate(points),
                                           np.zeros((count, 2)), np.concatenate(faces))
    for node in nodes:
        node.cast_shadows = 0
    return materials, nodes


def build(ext, pit, left, right, plan, seed, first_material):
    """Write the model library and its placements. Return the main KN5's (materials, images, meshes)."""
    rows = edges(pit, left, right, plan)
    songbuild.checkpoint()
    rows += roadside(pit, left, right, plan, seed)
    library(ext, rows)
    materials, nodes = glass(rows, first_material)
    return materials, [], nodes


def fittings(pit, first_material, line_material):
    """AC's pit walls and painted lines. The garages come from the library."""
    plain = songpresets.Preset("touge", "Touge", False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=first_material, line_material=line_material)
    nodes += songpit._mouth_lines(pit, line_material)
    wall = next(node for node in nodes if node.name == "1WALL_music_lane_divider")
    points = wall.vertices["pos"].reshape(-1, 4, 3)
    along = np.r_[0., np.linalg.norm(np.diff(points[:, 0], axis=0), axis=1).cumsum()]
    wall.vertices["uv"] = np.column_stack((along.repeat(4), np.tile([0., 1.06, 1.66, 2.72], len(points))))/4.
    paint, image = songasfalto.divider()
    return [paint], [image], nodes


def timing(pit, title, data, materials, textures):
    """Lattice gantries over the start and, on a Route, the finish. One leg of the first stands on the pit divider."""
    songjet.enable_start_lights(data)
    slots, kit, nodes = {}, parts(), []

    def draw(name, foot, frame, scale=1.):
        """Model name with its x axis stretched by scale."""
        for key, (points, normals, uv, faces) in kit[name].items():
            if key not in slots:
                slots[key] = len(materials)
                if key.startswith("light_"):
                    slots[key] = next(i for i, m in enumerate(materials) if m.name == "touge_glass_"+key[6:])
                else:
                    paint, pictures = finish(key)
                    materials.append(paint)
                    known = {n for n, _ in textures}
                    textures.extend(item for item in pictures.items() if item[0] not in known)
            turned = songstructures._unit(normals/[scale, 1., 1.]) @ frame
            meshes = songalpinepit._mesh(f"nocol_touge_{name}_{key}", slots[key], foot+(points*[scale, 1., 1.]) @ frame, uv,
                                         faces, turned)
            nodes.extend(meshes)
    stations = [("start", "START", pit.station(songalpinepit.START_AHEAD))]
    if not pit.circuit:
        stations.append(("finish", "GOAL", pit.deck.distance[-1]-songpit.RUNOUT))
    for role, caption, d in stations:
        centre, right, _ = pit.deck.frame(d)
        forward, _, across = songtown.basis(right)
        half = np.interp(d, pit.deck.distance, pit.deck.width)
        beside = half+songscenery.SHOULDER_WIDTH+songtouge.GUTTER+.6
        feet = [centre-beside*right, centre+(half+songalpinepit.PIT_WALL if role == "start" else beside)*right]
        origin = .5*(feet[0]+feet[1])
        origin[1] = max(p[1] for p in feet)
        scale = np.dot(feet[1]-feet[0], across)/20.
        frame = np.stack((-across, UP, forward))
        for foot in feet:
            draw("gatepost", foot, frame*[[1.], [(5.9+origin[1]-foot[1])/5.9], [1.]])
        draw("gatespan", origin, frame, scale)
        axes = np.stack((across, UP, -forward))
        nodes += songtown.sign(ASSET, role, caption, title, origin, axes, 5.15*scale, (18, 66, 150), materials, textures)
        if role == "start":
            nodes += songtown.signals(ASSET, origin, axes, 10.*scale, materials, textures)
    return nodes
