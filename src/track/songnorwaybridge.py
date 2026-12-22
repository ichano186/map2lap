"""Norway's bridges over the sounds and its tunnels through the spurs, bent along the road.

A bridge carries the road between its two abutments: a girder that grows deeper over its piers, or a slim deck that hangs
from two pylons. A tunnel is a blasted bore whose first metres are lined with concrete. Everything lies under the road or
behind the collision lines and only its looks matter. Offsets across are metres from the middle of the road, to the right;
heights are metres over the asphalt."""
import io

import numpy as np
from PIL import Image

from track import obj_to_kn5, songnorway, songnorwaykit, songorbit, songstructures

STEP = 4.               # Metres between two sections of a swept body.
OVERHANG = .60          # The deck's cornice stands out this far beyond the collision line.
SLAB = -.16             # Its upper side: below the asphalt and the ploughed verge.
SLIM, DEEP = 1.9, 5.2   # Depth of the girder in the middle of a span and over a pier.
LINING, HEAD = 9., 4.5  # Metres of concrete inside a portal, and how far its headwall stands before the rock.
WALL, SPRING = .9, 2.6  # From the collision line to the tunnel's wall, and the height where its vault begins.
LAMPS = 12.
# Sodium light, and in the middle of a tunnel the blue that Norway's longest one keeps its drivers awake with.
LENS = {"norway_tunnel_lens": ((255, 224, 178), (3.2, 2.4, 1.4)), "norway_tunnel_blue": ((150, 200, 255), (.8, 1.9, 3.4))}
SERIES = """
[LIGHT_SERIES_...]
DESCRIPTION = {name}
MATERIALS = {name}
CLUSTER_THRESHOLD = 1
OFFSET = 0, {offset}, 0
DIRECTION = 0, {way}, 0
COLOR = {colour}
SPOT = 174
SPOT_SHARPNESS = 0.2
RANGE = {reach}
RANGE_GRADIENT_OFFSET = 0.3
FADE_AT = 420
FADE_SMOOTH = 60
SPECULAR_MULT = {shine}
SHADOWS = 0
"""


def config():
    """The tunnels' lights, by day and night: down onto the road and back up to the vault. Pure."""
    text = ""
    for name, colour, power in zip(LENS, ("1, 0.80, 0.50", "0.25, 0.60, 1"), (5., 2.4)):
        text += SERIES.format(name=name, offset=-.1, way=-1, colour=f"{colour}, {power}", reach=26, shine=.6)
        text += SERIES.format(name=name, offset=-5.5, way=1, colour=f"{colour}, {.3*power:.2f}", reach=17, shine=0)
    return text


class Frames:
    """Sections of the road at stations: point(across, high) places offsets that stand upright or lean with the bank."""

    def __init__(self, deck, stations):
        self.stations = np.asarray(stations, float)
        self.centre, self.right, self.up = deck.frame(self.stations)
        level = self.right*[1., 0., 1.]
        self.level = level/np.linalg.norm(level, axis=1)[:, None]

    def points(self, across, high, upright=False):
        """World points (stations, corners, 3) for offsets of the same shape. Pure."""
        side, up = (self.level, np.broadcast_to([0., 1., 0.], self.up.shape)) if upright else (self.right, self.up)
        return self.centre[:, None]+across[..., None]*side[:, None]+high[..., None]*up[:, None]


def sweep(name, material, rings, along, repeat, *, closed=True, inward=False, smooth=False, ends=False):
    """A body from sections (rows, corners, 3) that run clockwise seen in driving direction. Pure.

    along: metres of each row. repeat: metres per repeat of the photo. inward: seen from inside."""
    rows, corners = rings.shape[:2]
    if closed:
        rings, corners = np.concatenate((rings, rings[:, :1]), axis=1), corners+1
    around = np.r_[0., np.linalg.norm(np.diff(rings.mean(axis=0), axis=0), axis=1).cumsum()]
    uv = np.stack(np.broadcast_arrays(np.asarray(along)[:, None], around[None]), axis=2)/repeat
    base = (np.arange(rows-1)[:, None]*corners+np.arange(corners-1)).ravel()[:, None, None]
    faces = (base+np.array([[0, 1, corners], [1, corners+1, corners]])).reshape(-1, 3)
    if inward:
        faces = faces[:, ::-1]
    nodes = obj_to_kn5.mesh_nodes(name, material, smooth, rings.reshape(-1, 3), uv.reshape(-1, 2), faces)
    if ends:
        for ring, last in ((rings[0], False), (rings[-1], True)):
            fan = np.array([[0, k, k+1] for k in range(1, corners-2)])
            flat = np.column_stack((ring @ songstructures._unit(ring[1]-ring[0]), ring[:, 1]))/repeat
            nodes += obj_to_kn5.mesh_nodes(name+"_end", material, False, ring, flat, fan[:, ::-1] if last else fan)
    return nodes


def _outward(nodes, middle):
    """Turn whole meshes of a convex body so that they face away from middle. Pure apart from the nodes."""
    for node in nodes:
        points, faces = node.vertices["pos"].astype(float), node.indices.reshape(-1, 3)
        a, b, c = (points[faces[:, k]] for k in range(3))
        if (np.cross(b-a, c-a)*(a-middle)).sum() < 0:
            node.indices = faces[:, ::-1].ravel()
            node.vertices["normal"] *= -1
    return nodes


def prism(name, material, low, high, repeat):
    """An upright convex body between two rings (corners, 3). Pure."""
    n, middle = len(low), .5*(low.mean(axis=0)+high.mean(axis=0))
    nodes, sides = [], []
    points, uv = [], []
    for k in range(n):
        j = (k+1) % n
        wide = np.linalg.norm(low[j]-low[k])
        sides += [[len(points), len(points)+1, len(points)+2], [len(points), len(points)+2, len(points)+3]]
        points += [low[k], low[j], high[j], high[k]]
        uv += [(0., low[k, 1]), (wide, low[j, 1]), (wide, high[j, 1]), (0., high[k, 1])]
    nodes += obj_to_kn5.mesh_nodes(name, material, False, np.array(points), np.array(uv)/repeat, np.array(sides))
    cap = np.array([[0, k, k+1] for k in range(1, n-1)])
    for ring, end in ((high, "_top"), (low, "_under")):
        nodes += obj_to_kn5.mesh_nodes(name+end, material, False, ring, ring[:, [0, 2]]/repeat, cap)
    # Each of the faces decides for itself: rings may run either way.
    for node in nodes:
        points, faces = node.vertices["pos"].astype(float), node.indices.reshape(-1, 3).copy()
        a, b, c = (points[faces[:, k]] for k in range(3))
        wrong = (np.cross(b-a, c-a)*((a+b+c)/3.-middle)).sum(axis=1) < 0
        node.vertices["normal"][faces[wrong].ravel()] *= -1
        faces[wrong] = faces[wrong][:, ::-1]
        node.indices = faces.astype(node.indices.dtype).ravel()
    return nodes


def _block(centre, along, across, long, wide):
    """A level rectangle around centre. Pure."""
    return np.array([centre+i*.5*long*along+j*.5*wide*across for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def _bar(name, material, a, b, radius, sides=4):
    """A straight cable or tube. Pure."""
    axis = songstructures._unit(b-a)
    side = songstructures._unit(np.cross(axis, [0., 1., 0.] if abs(axis[1]) < .95 else [1., 0., 0.]))
    up, turn = np.cross(side, axis), np.linspace(0., 2.*np.pi, sides+1)[:-1, None]
    ring = radius*(np.cos(turn)*side+np.sin(turn)*up)
    uv = np.tile([[0., 0.]], (2*sides, 1))+songnorwaykit._swatch("white")
    k, fan = np.arange(sides), np.array([[0, i+1, i] for i in range(1, sides-1)])
    faces = np.concatenate([np.column_stack((k, (k+1) % sides, k+sides)), np.column_stack(((k+1) % sides, (k+1) % sides+sides, k+sides)),
                            fan, fan[:, ::-1]+sides])
    nodes = obj_to_kn5.mesh_nodes(name, material, True, np.vstack((a+ring, b+ring)), uv, faces)
    return _outward(nodes, .5*(a+b))


def _merged(nodes):
    """Meshes of the same material as few KN5 meshes, so that eighty cables cost one draw call. Pure."""
    groups = {}
    for node in nodes:
        groups.setdefault(node.material, []).append(node)
    result = []
    for group in groups.values():
        batch, size = [], 0
        for node in [*group, None]:
            if batch and (node is None or size+len(node.vertices) > 60000):
                first = np.cumsum([0]+[len(n.vertices) for n in batch[:-1]])
                head = batch[0]
                head.indices = np.concatenate([n.indices.astype(np.int64)+a for n, a in zip(batch, first)]).astype(np.uint16)
                head.vertices = np.concatenate([n.vertices for n in batch])
                points = head.vertices["pos"].astype(float)
                centre = .5*(points.min(axis=0)+points.max(axis=0))
                head.bs_center, head.bs_radius = tuple(centre.tolist()), float(np.linalg.norm(points-centre, axis=1).max())
                result.append(head)
                batch, size = [], 0
            if node is not None:
                batch.append(node)
                size += len(node.vertices)
    return result


def _sides(p, deck, rims, stations):
    """The collision lines' distances from the middle at stations, left and right. Pure."""
    return tuple(np.interp(stations, deck.distance, rim) for rim in rims)


def bridge(p, deck, rims, ground, shop):
    """One bridge's meshes. rims: (left, right) metres to the collision lines per deck row. ground(px, pz): its height."""
    name, concrete = f"nocol_norway_bridge_{p.station:.0f}", shop.get("concrete")
    count = int(np.ceil(2.*p.half/STEP))
    d = np.linspace(p.station-p.half-3., p.station+p.half+3., count+3)
    road, (a, b) = Frames(deck, d), _sides(p, deck, rims, d)
    a, b, middle = a+OVERHANG, b+OVERHANG, .5*(b-a)
    half, t = .5*(a+b), d-p.station
    cable = p.role == "cable"
    piers = np.array((-.52, .52))*p.half if cable else np.array((-.42, .42))*p.half
    # Over a pier the girder carries most, in the middle of a span least: its lower edge runs in arches.
    off = np.min([abs(t-s) for s in piers], axis=0)/(.42*p.half)
    depth = np.full(len(d), 1.7) if cable else SLIM+(DEEP-SLIM)*np.clip(1.-off, 0., 1.)**2
    share = ((-1., SLAB), (1., SLAB), (1., -.62), (.58, -1.02), (.44, None), (-.44, None), (-.58, -1.02), (-1., -.62))
    across = np.column_stack([middle+s*half for s, _ in share])
    high = np.column_stack([-depth-.4 if h is None else np.full(len(d), h) for _, h in share])
    nodes = sweep(name, concrete, road.points(across, high), d, 4., ends=True)
    for s in (0, -1):
        # The abutment that ends in the rock.
        wide = 2.*half[s]+.6
        top = road.centre[s]+road.level[s]*middle[s]+[0., SLAB-.3, 0.]
        along = np.cross([0., 1., 0.], road.level[s])
        high_ring = _block(top, along, road.level[s], 3.4, wide)
        nodes += prism(name+"_abutment", concrete, high_ring-[0., 8., 0.], high_ring, 4.)
    for s in piers:
        centre, right, _ = deck.frame(np.asarray(p.station+s))
        frame = np.array([np.cross([0., 1., 0.], songstructures._unit(right*[1., 0., 1.])), songstructures._unit(right*[1., 0., 1.])])
        side, shift = np.interp(p.station+s, d, half), np.interp(p.station+s, d, middle)
        foot = centre+shift*frame[1]
        floor = float(ground(foot[:1], foot[2:])[0])-2.
        if not cable:
            low, top = foot*[1., 0., 1.]+[0., floor, 0.], foot-[0., DEEP, 0.]
            nodes += prism(name+"_pier", concrete, _block(low, *frame, 3.6, 1.15*side), _block(top, *frame, 2.3, .82*side), 4.)
            nodes += prism(name+"_foot", concrete, _block(low, *frame, 7., 1.6*side), _block(low+[0., 2.+max(1., foot[1]-p.height-floor+.7), 0.], *frame, 7., 1.6*side), 4.)
            continue
        nodes += _pylon(name, p, deck, d, foot, frame, side, floor, s, road, a, b, shop)
    return _merged(nodes)


def _pylon(name, p, deck, d, foot, frame, side, floor, s, road, a, b, shop):
    """Two legs beside the road that lean towards each other, their ties and the fan of cables."""
    concrete, white, nodes = shop.get("concrete"), shop.get("palette"), []
    rise = .50*p.half+9.
    base = foot*[1., 0., 1.]+[0., floor, 0.]
    tops = {}
    for sign in (-1, 1):
        at = [base+sign*(side+2.3)*frame[1], foot+sign*(side+1.5)*frame[1], foot+sign*(.42*side)*frame[1]+[0., rise, 0.]]
        for low, high, wide in ((at[0], at[1], (3.4, 2.8)), (at[1], at[2], (2.8, 1.9))):
            nodes += prism(name+"_pylon", concrete, _block(low, *frame, wide[0], .62*wide[0]), _block(high, *frame, wide[1], .62*wide[1]), 4.)
        tops[sign] = at[2]
    for high, wide in ((-3.4, 2.*side+3.6), (.60*rise, None), (rise-1., None)):
        share = max(0., high)/rise
        wide = wide or 2.*((1.-share)*(side+1.5)+share*.42*side)
        c = foot+[0., high, 0.]
        nodes += prism(name+"_tie", concrete, _block(c-[0., .9, 0.], *frame, 1.7, wide), _block(c+[0., .9, 0.], *frame, 1.7, wide), 4.)
    reach = .52*p.half
    for way in (-1., 1.):
        # Inwards the two fans meet in the middle of the bridge, outwards they end over the abutment.
        end = min(reach, p.half-abs(s)-2.) if way*s > 0 else reach-3.
        for k, off in enumerate(np.linspace(end, 9., max(3, int(end/7.5)))):
            at = p.station+s+way*off
            i = np.clip(np.searchsorted(d, at), 1, len(d)-1)
            u = (at-d[i-1])/(d[i]-d[i-1])
            c, right = (1-u)*road.centre[i-1]+u*road.centre[i], songstructures._unit((1-u)*road.right[i-1]+u*road.right[i])
            for sign, edge in ((-1, a), (1, b)):
                anchor = c+sign*(np.interp(at, d, edge)-.12)*right-[0., .3, 0.]
                nodes += _bar(name+"_cable", white, anchor, tops[sign]-[0., 1.+1.1*k, 0.], .075)
    lamp = foot+[0., rise+.8, 0.]
    low, high = _block(lamp, *frame, .5, .5), _block(lamp+[0., .7, 0.], *frame, .5, .5)
    beacon = prism(name+"_beacon", shop.get("redlight"), low, high, 1.)
    for node in beacon:
        node.vertices["uv"] = songnorwaykit._swatch("redlight")*[1., -1.]
    return nodes+beacon


def _vault(wide, tall, count=13):
    """The bore's section from the left foot over the crown to the right one as (across, high), for half widths (left,
    right). Pure."""
    a = np.linspace(np.pi, 0., count)
    x, y = np.cos(a), SPRING+(tall-SPRING)*np.sin(a)
    across = np.where(x < 0., wide[0][:, None]*x, wide[1][:, None]*x)
    across = np.column_stack((-wide[0], across, wide[1]))
    return across, np.broadcast_to(np.r_[-.5, y, -.5], across.shape).copy()


def tunnel(p, deck, rims, shop, lenses, seed):
    """One tunnel's bore, lining, headwalls, pavements, lamps and fans. lenses: material of each name in LENS."""
    name, rng = f"nocol_norway_tunnel_{p.station:.0f}", songorbit._random(seed, f"norway/tunnel/{p.station:.0f}")
    concrete, nodes, tall = shop.get("concrete"), [], songnorway.CEILING
    first, last = p.span
    d = np.arange(first-HEAD, last+HEAD+.1, 2.)
    d = np.r_[d, last+HEAD] if d[-1] < last+HEAD-.05 else d
    road = Frames(deck, d)
    wide = [side+WALL for side in _sides(p, deck, rims, d)]
    across, high = _vault(wide, tall)
    # The blasted rock lies outside the clear section and never inside it. The lining hides where it begins.
    inside = np.minimum(d-first, last-d)
    blasted = np.clip((inside-LINING+3.)/3., 0., 1.)[:, None]
    bumps = _blasted(rng, across.shape)*blasted
    n = np.stack((across/np.maximum(abs(across), .5), np.clip((high-1.)/tall, 0., 1.)), axis=2)
    rock = road.points(across+(.12+.75*bumps)*n[..., 0], high+(.12+.6*bumps)*n[..., 1]*(high > 0.))
    nodes += sweep(name+"_rock", shop.get("rock"), rock, d, 3., closed=False, inward=True)
    for rows in (inside <= LINING, ):
        for part in (d < p.station, d > p.station):
            k = np.flatnonzero(rows & part)
            nodes += sweep(name+"_lining", concrete, road.points(across, high)[k], d[k], 4., closed=False, inward=True)
    # Pavements from the shoulder to the wall cover the verge, which outside carries snow.
    for sign, w in ((-1, wide[0]), (1, wide[1])):
        inner = np.interp(d, deck.distance, deck.rim)+.06
        x = sign*np.column_stack((inner, inner, w+.4))
        y = np.tile([-.1, .10, .10], (len(d), 1))
        nodes += sweep(name+"_walk", concrete, road.points(x, y), d, 4., closed=False, inward=sign < 0)
    for s, way in ((0, -1.), (-1, 1.)):
        nodes += _headwall(name, road, s, way, [w[s] for w in wide], tall, shop)
    nodes += _fittings(name, p, deck, tall, shop, lenses)
    return _merged(nodes)


def _blasted(rng, shape):
    """Rough noise in 0 to 1 over rows and corners, a little smoothed so that blocks and not needles stand out. Pure
    given rng."""
    field = rng.random(shape)
    field = .5*field+.25*(np.roll(field, 1, 0)+np.roll(field, 1, 1))
    return (field-field.min())/np.ptp(field)


def _headwall(name, road, s, way, wide, tall, shop):
    """The concrete front around a portal with its return, a cap of snow and a lamp. way: out of the tunnel."""
    across, high = _vault([np.array([w]) for w in wide], tall)
    across, high = across[0], high[0]
    # The outer edge stands on the ground in front of the rock and has a flat top.
    reach = np.where(across < 0., wide[0], wide[1])
    outer = np.sign(across+1e-9)*np.minimum(1.45*abs(across)+4.4*(abs(across)/reach)**.3, reach+4.4)
    top = np.where(high <= SPRING, high*2.0, tall+2.7)
    outer[0], outer[-1], top[0], top[-1] = -wide[0]-5.4, wide[1]+5.4, -2.5, -2.5
    inner = road.centre[s]+across[:, None]*road.right[s]+high[:, None]*road.up[s]
    rim = road.centre[s]+outer[:, None]*road.level[s]+top[:, None]*[0., 1., 0.]
    forward = songstructures._unit(way*np.cross([0., 1., 0.], road.level[s]))
    outwards = road.centre[s]-road.centre[1 if s == 0 else -2]
    forward = forward if forward @ outwards > 0 else -forward
    n = len(across)
    faces = np.array([[k, k+1, n+k] for k in range(n-1)]+[[k+1, n+k+1, n+k] for k in range(n-1)])
    points = np.vstack((inner, rim))
    normal = np.cross(points[faces[:, 1]]-points[faces[:, 0]], points[faces[:, 2]]-points[faces[:, 0]])
    faces[normal @ forward < 0] = faces[normal @ forward < 0][:, ::-1]
    uv = np.column_stack((np.r_[across, outer], np.r_[high, top]))/4.
    nodes = obj_to_kn5.mesh_nodes(name+"_front", shop.get("concrete"), False, points, uv, faces)
    # The wall is a metre and a half thick. Snow lies along its top.
    for low, height, key in ((0., 0., "concrete"), (.02, .42, "snow")):
        k = np.arange(n) if key == "concrete" else np.flatnonzero(top > tall)
        a = rim[k]+[0., low, 0.]
        strip = np.stack((a, a+[0., height, 0.]+.12*height*forward, a+[0., .9*height, 0.]-1.5*forward, a-1.5*forward), axis=1)
        if key == "concrete":
            strip = strip[:, [0, 3]]
        rows, m = strip.shape[:2]
        flat = strip.reshape(-1, 3)
        base = (np.arange(rows-1)[:, None]*m+np.arange(m-1)).ravel()[:, None, None]
        tri = (base+np.array([[0, m, 1], [1, m, m+1]])).reshape(-1, 3)
        a0, b0, c0 = (flat[tri[:, i]] for i in range(3))
        # Outwards is away from the strip's own core. For the wall's upper side that core lies below it.
        core = strip.mean(axis=1)[tri[:, 0]//m]-[0., .5 if key == "concrete" else 0., 0.]
        wrong = (np.cross(b0-a0, c0-a0)*((a0+b0+c0)/3.-core)).sum(axis=1) < 0
        tri[wrong] = tri[wrong][:, ::-1]
        uv = np.column_stack((np.repeat(np.r_[0., np.linalg.norm(np.diff(rim[k], axis=0), axis=1).cumsum()], m), np.tile(np.arange(m)*.5, rows)))/3.
        nodes += obj_to_kn5.mesh_nodes(f"{name}_{key}", shop.get(key), key == "snow", flat, uv, tri)
    return nodes


def _fittings(name, p, deck, tall, shop, lenses):
    """Lamps along the crown, blue ones in the middle, and pairs of fans."""
    nodes, first = [], p.station-p.half
    count = max(2, int(2.*p.half/LAMPS))
    for k in range(count):
        s = first+(k+.5)*2.*p.half/count
        centre, right, up = deck.frame(np.asarray(s))
        along = np.cross(up, right)
        blue = abs(s-p.station) < min(26., .3*p.half)
        c = centre+(tall-.30)*up
        ring = np.array([c+i*.75*along+j*.17*right for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        key = list(LENS)[int(blue)]
        nodes += prism(name+"_lens", lenses[key], ring-.07*up, ring, 1.)
        nodes += prism(name+"_case", shop.get("palette"), ring, ring+.12*up, 1e6)
        if k % 5 == 2 and not blue:
            for side in (-1.15, 1.15):
                a = centre+(tall-1.0)*up+side*right+(LAMPS/2-1.6)*along
                nodes += _bar(name+"_fan", shop.get("palette"), a, a+3.2*along, .48, 14)
    return nodes


def build(pit, left, right, items, ground, seed, first_material):
    """All bridges and tunnels: (materials, images, nodes). ground(px, pz): the finished height of the terrain."""
    deck, shop = pit.deck, songnorwaykit.Shop(first_material, lit=True)
    rims = [np.linalg.norm((line-deck.centre)[:, [0, 2]], axis=1) for line in (left, right)]
    lenses = {}
    if any(p.kind == "tunnel" for p in items):
        for name, (colour, light) in LENS.items():
            stream = io.BytesIO()
            Image.new("RGB", (4, 4), colour).save(stream, "PNG")
            paint = songnorwaykit.songalpine._material(name, name+".png")
            paint.props.append(("ksEmissive", 0., (0., 0.), light, (0., 0., 0., 0.)))
            lenses[name] = first_material+len(shop.materials)
            shop.materials.append(paint)
            shop.images[name+".png"] = stream.getvalue()
    nodes = []
    for p in items:
        if p.kind == "bridge":
            nodes += bridge(p, deck, rims, ground, shop)
        elif p.kind == "tunnel":
            nodes += tunnel(p, deck, rims, shop, lenses, seed)
    return shop.materials, list(shop.images.items()), nodes
