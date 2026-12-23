"""Fit Blender guardrails to song lane changes and the outer shoulders of the pit access roads."""
import numpy as np

from track import obj_to_kn5, songcourse, songdesign, songlandscape, songpit, songstructures

# One second at 100 km/h from the shoulder to the full 85.5 cm height.
RAMP = 28.
# From the outside of a 1.8 m shoulder to the centre of its rail and lamp sockets.
INSET = .33
SHEET = "music_streets.jpg"


def module(world):
    """Four metres of a daylight design's own rail along x: (vertices, triangles). Pure."""
    if world == "redwood":
        from track import songredwoodside
        return songredwoodside.barrier()
    if world == "norway":
        from track import songnorwaykit
        return songnorwaykit.guardrail()
    if world == "grandprix":
        from track import songgpkit
        return songgpkit.bent_rail()
    asset, name = songdesign.WORLDS[world]["rail"].split(":")
    return songstructures._parts(asset)[name]


def finish(world):
    """The picture on a daylight design's rail: (name, bytes)."""
    if world == "redwood":
        from track import songredwoodside
        return SHEET, songredwoodside.finish("timber")[1]["redwood_timber.jpg"]
    if world == "grandprix":
        from track import songgpkit
        return songgpkit.bent_rail_picture("grandprix_rails.dds")
    asset, name = songdesign.WORLDS[world]["rail"].split(":")
    return songstructures.diffuse_texture(asset, name, SHEET)


def rounded_wall(line, closed=False):
    """Round contact normals along XYZ stations. Carry any extra profile coordinates on the same curve. Pure."""
    # A glancing tyre can catch on a four-degree joint at a pit mouth. Connect adjacent
    # chord midpoints with a quadratic tangent to both. At 2 m pitch this rounds a
    # four-degree joint by just 17 mm, keeping the invisible wall on the concrete lip.
    mid = .5*(line[1:]+line[:-1])
    if closed:
        mid = np.vstack((mid[-1], mid))
    control = line[:-1] if closed else line[1:-1]
    a = control-mid[:-1]
    b = mid[1:]-control
    cross = a[:, 0]*b[:, 2]-a[:, 2]*b[:, 0]
    dot = (a[:, (0, 2)]*b[:, (0, 2)]).sum(axis=1)
    # Under a degree per collision face in a bend. Keep one face along a straight
    # and avoid tiny triangles at a short final sample of a Route.
    pieces = np.clip(np.ceil(abs(np.arctan2(cross, dot))/np.deg2rad(.8)), 1, 6).astype(int)
    i = np.repeat(np.arange(len(pieces)), pieces)
    t = ((np.arange(len(i))-np.repeat(pieces.cumsum()-pieces, pieces))/pieces[i])[:, None]
    curve = control[i]-(1-t)**2*a[i]+t*t*b[i]
    if closed:
        return np.vstack((curve, mid[-1]))
    return np.vstack((line[0], curve, mid[-1], line[-1]))


def wall(name, material, rows):
    """Double-sided, hidden AC wall strips from successive rows of foot/top pairs. Pure."""
    stride = rows.shape[1]
    starts = np.arange(0, (len(rows)-1)*stride, 2)[:, None, None]
    faces = (starts + np.array([[0, 1, stride], [1, stride+1, stride]])).reshape(-1, 3)
    points = rows.reshape(-1, 3)
    nodes = obj_to_kn5.mesh_nodes("1WALL_music_"+name, material, True,
                                  points, np.zeros((len(points), 2)), faces)
    for node in nodes:
        front = node.indices.reshape(-1, 3)
        node.indices = np.concatenate((front, front[:, ::-1])).ravel()
        node.renderable = node.cast_shadows = 0
    return nodes


def _contact(name, material, path, parts):
    """Continuous contact on the two faces of a fitted rail, clear of the lane and pit mouths. Pure."""
    # Use the Blender envelope. Colliding with individual bolts, joints or posts would catch a sliding tyre.
    height, half = np.max([np.abs(v["pos"][:, 1:]).max(axis=0) for v, _ in parts], axis=0)
    foot, right, rise = path
    # Match _fit at the crown, including the buried ends. Sink the toe 12 cm as on the
    # garage divider. No transverse end faces or sloping top to trip a wheel at a taper.
    toe = foot-.1*songstructures._unit(rise)
    top = foot+(height+.02)*rise
    offset = half*right
    rows = np.column_stack((toe-offset, top-offset, toe+offset, top+offset))
    # AC also looks for PIT anywhere in the name. A second surface key cancels WALL.
    return wall(name.replace("pit_rail_", "access_rail_"), material, rounded_wall(rows).reshape(-1, 4, 3))


def _open_sections(start, end, portals):
    """Parts of a taper outside the tunnel shells, with the two ends that meet a portal marked. Pure."""
    joined = False
    for entrance, exit in portals:
        if exit < start:
            continue
        if entrance > end:
            break
        if start < entrance:
            yield start, entrance, joined, True
        start = exit
        joined = True
    if start < end:
        yield start, end, joined, False


def _approaches(runs, portals, low, high):
    """Leave a full ramp before or after a portal, up to the nearest pit mouth or road end. Pure."""
    sections = []
    for a, b in runs:
        for start, end, first, last in _open_sections(a, b, portals):
            # A taper may begin just a metre before the tunnel. Start the rise on the preceding
            # constant-width shoulder and join an earlier rail if the extra approach reaches it.
            if last:
                start = min(start, end-RAMP)
            if first:
                end = max(end, start+RAMP)
            start, end = max(low, start), min(high, end)
            if start >= end:
                continue
            while sections and start <= sections[-1][1]:
                prev, stop, first, _ = sections.pop()
                start, end = min(start, prev), max(stop, end)
            sections.append((start, end, first, last))
    return sections


def _ease(distance, length):
    """Smooth rise over length metres with level ends. Pure."""
    t = np.clip(distance/length, 0., 1.)
    return t*t*(3-2*t)


def _path(deck, sign, section, pit_width, height):
    """Feet, lateral axes and vertical scales at the one-metre ribs of a model of that height. Pure."""
    start, end, join_start, join_end = section
    # Fit whole four-metre modules between the exact endpoints, including portals between road rows.
    count = max(1, round((end-start)/4))
    at = np.linspace(start, end, 4*count+1)
    centre, right, up = deck.frame(at)
    rim = np.interp(at, deck.distance, deck.rim)
    if pit_width is not None:
        # The asphalt follows straight chords between sampled rows, including around the lap seam.
        rim += np.interp(at, deck.distance, pit_width)
    # The inner beam face meets the tunnel panel 1.37 m off the road. This leaves the
    # 14 cm luminous rim clear even beside the broader base of the pit panels.
    foot = centre + (sign*(rim-INSET))[:, None]*right
    # Keep full height at a portal even where the pit leaves less than a full ramp.
    ramp = min(RAMP, end-start) if join_start or join_end else RAMP
    rise = np.ones_like(at)
    if not join_start:
        rise *= _ease(at-start, ramp)
    if not join_end:
        rise *= _ease(end-at, ramp)
    # Sink the tips 2 cm. Keep 2% (17.5 mm) of the section there so the cap triangles
    # retain area beneath the shoulder without the model showing through the deck underside.
    # Of a rail over 93 cm keep less, 19 mm: 2% of Grand Prix's 1.10 m would stand 2.4 mm proud of the shoulder.
    tip = min(.02, .019/(height+.02))
    return foot-.02*up, right, (tip+(1-tip)*rise)[:, None]*up


def _fit(vertices, path):
    """Map GLB X along the ribs, Y up and Z to driver's right, keeping inserts on their panels. Pure."""
    x, y, z = vertices["pos"].astype(float).T
    # Each module is split at whole metres. Bend the panel and its decals on the same chord.
    step = np.minimum((x+2).astype(int), 3)
    i = np.arange(0, len(path[0])-1, 4)[:, None]+step
    t = (x+2-step)[:, None]
    def along(axis):
        return axis[i] + t*(axis[i+1]-axis[i])
    foot, right, height = path
    return along(foot) + (y+.02)[:, None]*along(height) + z[:, None]*along(right)


def sheet(world):
    """KN5 name of the texture on a daylight world's panel. Kits other than the streets bring a picture of their own. Pure."""
    asset = songdesign.WORLDS[world]["rail"].split(":")[0]
    return SHEET if asset == "streets" else asset+".jpg"


def _panels(world, name, material, path):
    """Fit the timber, stone or concrete module to the same ribs as the shoulder."""
    v, f = module(world)
    nodes = songlandscape.instances(world+"_"+name, material, _fit(v, path), v["uv"], f)
    for node in nodes:
        node.cast_shadows = 1
    return nodes


def divider(pit, material):
    """Dress the 60 cm wide timing-wall collider up to the 94 cm top on both sides of the lap seam."""
    at = np.arange(-songpit.GARAGE_END, songpit.GARAGE_END+1)
    edge, right, up, _ = pit.axes(at)
    # The broad foot of the sandstone is 45 cm wide and its coping sits at 87.8 cm.
    path = edge+1.75*right-.02*up, right*(.30/.225), up*(.96/.898)
    return _panels("morocco", "divider", material, path)


def _rail(deck, sign, section, name, materials, pit_width=None, *, world=None):
    """Bend one run of local panels or twin beams onto the banked deck."""
    asset = "rail_twin" if pit_width is None else "rail_panel"
    parts = {"rail": module(world)} if world else songstructures._parts(asset)
    path = _path(deck, sign, section, pit_width, max(v["pos"][:, 1].max() for v, _ in parts.values()))
    if world:
        fitted = path
        if world in ("norway", "grandprix") and sign < 0:
            # Their beam stands in front of the posts, so on the left the module runs the other way round.
            fitted = path[0][::-1], -path[1][::-1], path[2][::-1]
        panels = _panels(world, name, materials["rail"], fitted)
        return panels + _contact(name, materials["rail"], path, parts.values())
    nodes = _contact(name, materials["housing"], path, parts.values())
    name = "nocol_music_"+name
    roles = {**materials, "accent": materials["magenta" if sign < 0 else "cyan"]}
    if pit_width is None:
        roles["screen"] = materials["screen_left" if sign < 0 else "screen_right"]
    for role, (vertices, faces) in parts.items():
        points = _fit(vertices, path)
        triangles = faces + (np.arange(len(points))*len(vertices))[:, None, None]
        batch = obj_to_kn5.mesh_nodes(name+"_"+role, roles[role], True, points.reshape(-1, 3),
                                      np.tile(vertices["uv"]*[1., -1.], (len(points), 1)), triangles.reshape(-1, 3))
        for node in batch:
            node.cast_shadows = 0
            if role == "screen":
                # AC culls back faces. Show the same single translucent sheet from both sides.
                node.transparent = 1
                back = node.indices.reshape(-1, 3)[:, ::-1]
                node.indices = np.concatenate((node.indices, back.ravel()))
        nodes.extend(batch)
    return nodes


def merge_rails(deck, base_lanes, portals, materials, pit=None, *, circuit=False, world=None):
    """Local rails on the shoulder where a lane opens or closes, cut at tunnel portals."""
    pitch = songcourse.CIRCUIT_LANE if circuit else songcourse.ROUTE_LANE
    left, right = songcourse.lane_split(2*deck.width/pitch, base_lanes)
    nodes = []
    for sign, side, count in ((-1, "left", left), (1, "right", right)):
        # Ignore sub-millimetre roundoff in the banked width on constant stretches.
        section = np.flatnonzero(abs(np.diff(count))*pitch > .0002)
        if not len(section):
            continue
        low, high = 0., deck.distance[-1]
        if pit is not None and sign > 0:
            low = pit.station(songpit.ACCESS_END)
            if pit.circuit:
                high = pit.station(-songpit.ACCESS_END)
        runs = [deck.distance[[run[0], run[-1]+1]]
                for run in np.split(section, np.flatnonzero(np.diff(section) != 1)+1)]
        for i, span in enumerate(_approaches(runs, portals, low, high)):
            nodes.extend(_rail(deck, sign, span, f"merge_rail_{side}_{i}", materials, world=world))
    return nodes


def pit_rails(deck, pit, materials, *, world=None):
    """Follow the outer rim of the banked deck around both pit access roads."""
    width = pit.width(deck.distance)
    nodes = []
    for label, ends in (("entry", [-songpit.ACCESS_END, -songpit.GARAGE_END]),
                        ("exit", [songpit.GARAGE_END, songpit.ACCESS_END])):
        start, end = pit.station(ends)
        nodes.extend(_rail(deck, 1, (start, end, False, False),
                           "pit_rail_"+label, materials, width, world=world))
    return nodes
