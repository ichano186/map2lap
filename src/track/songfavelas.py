"""The Rio street scene. All positions are in AC metres with +Y up, storefronts facing local -Z."""

import numpy as np

from track import (obj_to_kn5, songalpine, songalpinepit, songasfalto, songbairros, songbuild, songdesign, songjet, songlamps,
                   songmasonry, songorbit, songpit, songpostes, songpresets, songretaining, songrooms, songscenery, songstructures, songtijuca,
                   songtown, songwet)

UP = songtown.UP
BECO = "favelas_beco.jpg"
HOMES = "favelas_homes.jpg"
KERB = songbairros.KERB
CONFIG = songtijuca.CONFIG+songpostes.CONFIG+songlamps.workshop_config("favelas")


def forest(pit, layout, seed):
    """Short stretches of forest between the dense portal blocks, in metres along the pit deck. Pure."""
    stations, spans = layout
    # Keep several blocks of houses between the pit or finish and the first tree tunnel.
    low = pit.origin + pit.access_end + 160.
    high = pit.deck.distance[-1] - (pit.access_end if pit.circuit else songpit.RUNOUT) - 160.
    if high-low < 140.:
        return []
    # A quick glimpse of forest in a short track, a new gorge about every two minutes on a long song.
    count = 1 + int((high-low)/5500.)
    length = min(495., max(135., .15*(high-low)/count))
    rng = songorbit._random(seed, "favelas/forest")
    zones = []
    cuts = np.linspace(low, high, count+1)
    for start, end in zip(cuts[:-1], cuts[1:]):
        centre = start+rng.uniform(.39, .66)*(end-start)
        gaps, cursor = [], start
        for a, b in spans:
            left, right = stations[a]-38., stations[b]+38.
            if right <= start or left >= end:
                continue
            gaps.append((cursor, left))
            cursor = max(cursor, right)
        gaps.append((cursor, end))
        # Prefer a complete canopy close to the chosen centre, then the longest available gap.
        gaps = [(a, b) for a, b in gaps if b-a >= 115.]
        if gaps:
            a, b = min(gaps, key=lambda g: (max(0., length-(g[1]-g[0])), abs(centre-sum(g)/2)))
            extent = min(length, b-a)
            s = float(np.clip(centre-extent/2, a, b-extent))
            zones.append((s, float(s+extent)))
    return zones


def canopy(d, zones):
    """Coverage of forest stretches at stations d with a 30 m transition along each end. Pure."""
    cover = np.zeros_like(d, dtype=float)
    for a, b in zones:
        cover = np.maximum(cover, songalpine._smooth(np.minimum(d-a, b-d)/30.))
    return cover


def runoff(pit, field, zones):
    """Drain behind the shoulder, opening out beyond the last storefront. Preserve pit and return clearances. Pure."""
    d = pit.deck.distance
    # A single gutter course in town and an extra metre and a half in forest.
    width = np.minimum(np.broadcast_to(field, (len(d), 2)), (songasfalto.DRAIN+1.55*canopy(d, zones))[:, None])
    # field_edges spends 11 m of the field extending the right-hand pit apron at full width.
    # Ease to the original width before its taper, even when both ends of a lap share the pit.
    t = pit.width(d)/23.5
    width[:, 1] += t*(np.broadcast_to(field, width.shape)[:, 1]-width[:, 1])
    return width


def fittings(pit, first_material, line_material):
    """Keep the AC pit walls and markings. Workshop bays are placed from the shared street library."""
    plain = songpresets.Preset("favelas", "Favelas", False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=first_material, line_material=line_material)
    nodes += songpit._mouth_lines(pit, line_material)
    wall = next(node for node in nodes if node.name == "1WALL_music_lane_divider")
    points = wall.vertices["pos"].reshape(-1, 4, 3)
    along = np.r_[0., np.linalg.norm(np.diff(points[:, 0], axis=0), axis=1).cumsum()]
    wall.vertices["uv"] = np.column_stack((along.repeat(4), np.tile([0., 1.06, 1.66, 2.72], len(points))))/4.
    paint, image = songasfalto.divider()
    lights, lamps = songlamps.workshop(pit, "favelas", first_material+1)
    return [paint, *lights], [image], nodes+lamps


def garages(pit):
    """Twenty 9.6 m working bays, three metres behind the pit boxes, on the banked apron. Pure."""
    rows = []
    for origin, frame in songlamps.bays(pit):
        songtown.put(rows, "garage", origin, frame)
    return rows


def _steel(role, foot, frame, material):
    """An upright section of the gantry with independent horizontal and vertical scales. Pure."""
    verts, faces = songstructures._parts("beco")[role]
    normals = songstructures._unit(verts["normal"] @ np.linalg.inv(frame).T)
    return songalpinepit._mesh("nocol_favelas_"+role, material, foot+verts["pos"]@frame,
                              verts["uv"]*[1., -1.], faces, normals)


def timing(pit, title, data, materials, textures):
    """Level truss with two individually sized legs. On the starting grid one sits on the pit divider."""
    songjet.enable_start_lights(data)
    first = len(materials)
    textures.append(songstructures.diffuse_texture("beco", "pier", BECO))
    materials.append(songalpine._material("favelas_steel", BECO))
    nodes = []
    mounts = []
    gate = songdesign.gate("favelas")
    stations = [("start", gate["start"], pit.station(songalpinepit.START_AHEAD))]
    if not pit.circuit:
        stations.append(("finish", gate["finish"], pit.deck.distance[-1]-songpit.RUNOUT))
    for role, caption, d in stations:
        centre, right, _ = pit.deck.frame(d)
        forward, _, across = songtown.basis(right)
        half = np.interp(d, pit.deck.distance, pit.deck.width)
        # A pier is 58 cm wide. Its concrete base sits inside the 60 cm divider or behind the gutter.
        curb = half+songscenery.SHOULDER_WIDTH+songasfalto.DRAIN+.42
        feet = [centre-curb*right+UP*(KERB-.095)]
        if role == "start":
            feet.append(centre+(half+songalpinepit.PIT_WALL)*right)
        else:
            feet.append(centre+curb*right+UP*(KERB-.095))
        origin = .5*(feet[0]+feet[1])
        origin[1] = max(p[1] for p in feet)
        scale = np.dot(feet[1]-feet[0], across)/20.
        for foot in feet:
            height = 5.5+origin[1]-foot[1]
            nodes += _steel("pier", foot, np.stack((-across, UP*(height/5.5), forward)), first)
        nodes += _steel("gantry", origin, np.stack((-across*scale, UP, forward)), first)
        mounts.append((origin, np.stack((-across, UP, forward)), 10.*scale))
        axes = np.stack((across, UP, -forward))
        nodes += songtown.sign("favelas", role, caption, title, origin, axes, 5.15*scale,
                               (9, 75, 58), materials, textures)
        if role == "start":
            nodes += songtown.signals("favelas", origin, axes, 10.*scale, materials, textures)
    return nodes + songlamps.gates(mounts, materials, timing=True, world="favelas")


def pavement(d, zones, room):
    """Walkable platform between the lip of the gutter and the edge of a plot. Pure."""
    return songbairros.footpath(d, zones, room)[0]


def _walk(pit, sign, rim, gaps, plan, slot):
    """Raised pavement against the collision line. At a lookout it narrows into a retaining wall. Pure."""
    d = pit.deck.distance
    along = np.r_[0., np.linalg.norm(np.diff(rim, axis=0), axis=1).cumsum()]
    walks, rise = songbairros.footpath(d, gaps, plan.get("room", np.inf))
    width = walks[:, int(sign > 0)]
    out = songstructures._unit(sign*pit.deck.right*[1., 0., 1.])
    top = rim+(KERB+.025+rise[:, None])*UP
    cap = top+.19*out
    inner = rim+.19*out+KERB*UP
    outer = rim+width[:, None]*out+KERB*UP
    i = 2*np.arange(len(d)-1)[:, None, None]
    faces = (i+[[0, 1, 2], [1, 3, 2]]).reshape(-1, 3)
    label = "left" if sign < 0 else "right"
    nodes = []
    for name, a, b in (("curb", rim-.16*UP, top), ("cap", top, cap), ("lip", cap, inner),
                       ("pavement", inner, outer)):
        points = np.stack((a, b), axis=1).reshape(-1, 3)
        depth = np.linalg.norm(a-b, axis=1)
        uv = np.column_stack((along.repeat(2), np.stack((0.*d, depth), axis=1).ravel()))/4.
        nodes += obj_to_kn5.mesh_nodes(f"nocol_favelas_{name}_{label}", slot, True, points, uv,
                                       faces if sign > 0 else faces[:, ::-1])
    return nodes + songretaining.wall("nocol_favelas_retaining_"+label, outer, sign, plan["terrain"],
                                      plan.get("masonry", slot), songmasonry.REPEAT)


def build(ext, pit, left, right, zones, plan, seed, first_material):
    """Write all unique models and placements. The main KN5 holds only the bespoke street geometry and glass."""
    sides = left, right
    blocks = songbairros.streets(pit, sides, zones, plan, seed)
    songbuild.checkpoint()
    songbairros.hills(blocks, pit, zones, plan, seed)
    songbairros.plant(blocks, pit, sides, zones, plan, seed)
    blocks.rows.extend(garages(pit))
    # Store every atlas once in the CSP library. Switch to detailed walls about three seconds before arrival.
    songtown.library(ext, "favelas", blocks.rows, [("favelas", HOMES), ("beco", BECO)],
                     groups={"favelas": songbairros.groups()}, distances={"favelas": 225, "beco": 145})
    songrooms.write(ext, blocks.rows, "favelas")
    wire = songalpine._material("favelas_wire", "music_light.png")
    values = {"ksAmbient": .025, "ksDiffuse": .016, "ksSpecular": .034}
    wire.props = [(key, values.get(key, value), *rest) for key, value, *rest in wire.props]
    # The white tile is provided by songscenery. CSP illuminates the diffusers at night.
    glass = songscenery._light_material(songpostes.GLASS, (.42, .34, .23))
    walkway, pavement = songasfalto.walkway()
    nodes = []
    for sign, rim in zip((-1, 1), sides):
        nodes += _walk(pit, sign, rim, zones+blocks.openings[sign], plan, first_material)
    nodes += songpostes.bundles(songpostes.cables(blocks, pit, seed), first_material+1)
    lamps, centres = songpostes.glass(blocks, first_material+2)
    songwet.write_lights(ext, centres)
    return [walkway, wire, glass], [pavement], nodes+lamps
