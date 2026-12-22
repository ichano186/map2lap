"""What stands beside Norway's road: guardrails and ploughed snow, fishing villages with their quays and boats, farms, ice
falls, boulders and the ships out on the water.

tools/data/music/build_norway.py models everything once, songnorwaykit writes the library and map2lap_norway.lua places it
around the camera. Positions follow the road: a station along the deck, metres out from the collision line on one side, and
a height. Fronts face local -Z."""
import io
import json

import numpy as np
from PIL import Image

from scenery import lamps
from track import (songalpine, songalpinefarm, songalpinepit, songbuild, songnorway, songnorwaybridge, songnorwaykit, songorbit,
                   songpit, songstructures, songtown, songwear)

UP = songtown.UP
SHORT, LONG = 4., 8.    # Pieces of rail. Eight metres on an 85 m bend leave the line by 9 cm.
# A rail stands outside bends tighter than BEND metres of radius from LEAD metres before to LEAD metres after them, before a
# bridge or a tunnel and where the ground falls by more than DROP metres. Elsewhere the plough's snow is the only edge.
BEND, LEAD, APPROACH, DROP, CLOSE = 240., 22., 28., 2.6, 18.
STAKES = 25.            # Metres between two snow poles, as on the real mountain roads.
LAMP_GAP, LAMP_HIGH, LAMP_ARM = 34., 7.50, 1.97
# Metres along the pit from its middle to the posts on the pit wall, halfway between the crews' huts.
PIT_POSTS = np.arange(-86.4, 87., 19.2)
LENS = "norway_street_lens"
FRONTS = ("cottagea", "cottageb", "cottagec", "cottaged", "villa")
CABINS = ("rorbua", "rorbub", "rorbua", "rorbuc", "rorbua", "rorbud")
BOATS = ("sjarka", "sjarkb", "sjarkc")


class Place:
    """The road, its collision lines and the ground, as coordinates for placing things. rows collects the placements."""

    def __init__(self, pit, left, right, plan):
        self.pit, self.deck, self.lines, self.plan = pit, pit.deck, {-1: left, 1: right}, plan
        self.rims = {s: np.linalg.norm((line-pit.deck.centre)[:, [0, 2]], axis=1) for s, line in self.lines.items()}
        self.edge = np.maximum(self.rims[-1], self.rims[1])     # What songnorway.terraces measures from.
        self.x, self.z, self.y, self.clearance = plan["ground"]
        self.rows, self.taken = [], []

    def ground(self, px, pz):
        """Height of the finished terrain. Pure."""
        return songalpinefarm.height(self.x, self.z, self.y, np.asarray(px, float), np.asarray(pz, float))

    def water(self, px, pz):
        """Height of the water that belongs to the point. Pure."""
        i, j = (np.clip(np.round((p-g[0])/(g[1]-g[0])).astype(int), 0, len(g)-1) for p, g in ((np.asarray(px), self.x), (np.asarray(pz), self.z)))
        return self.plan["levels"][j, i]

    def room(self, p):
        """Metres from a point to the middle of the nearest road. Pure."""
        return float(songalpinefarm.height(self.x, self.z, self.clearance, p[0], p[2]))

    def at(self, station, sign, out, high=0., wide=False):
        """The point out metres beyond the collision line and the level frame whose front faces the road. wide: measured
        from the wider of both sides, as the villages' terraces are."""
        centre, right, _ = self.deck.frame(np.asarray(float(station)))
        look = songstructures._unit(sign*right*[1., 0., 1.])
        rim = np.interp(station, self.deck.distance, self.edge if wide else self.rims[sign])
        return centre+look*(rim+out)+[0., high, 0.], songtown.basis(look)

    def put(self, role, foot, frame, radius=0., scale=1.):
        """Place a model unless something with a radius stands there already."""
        if radius:
            if any((foot[0]-x)**2+(foot[2]-z)**2 < (radius+r)**2 for x, z, r in self.taken):
                return False
            self.taken.append((foot[0], foot[2], radius))
        songtown.put(self.rows, role, foot, frame, scale)
        return True

    def stand(self, role, station, sign, out, radius, *, wide=True, turn=0., sink=.05, step=1.2, scale=1.):
        """Place a model on the ground where that is level enough under it and no other road runs past."""
        foot, frame = self.at(station, sign, out, wide=wide)
        a = np.linspace(0., 2.*np.pi, 9)[:-1]
        ring = self.ground(foot[0]+.8*radius*np.cos(a), foot[2]+.8*radius*np.sin(a))
        rim = float(np.interp(station, self.deck.distance, self.edge))
        if np.ptp(ring) > step or self.room(foot) < min(rim+out, rim+radius)-1.5:
            return False
        foot[1] = ring.min()+.25*np.ptp(ring)-sink
        return self.put(role, foot, turned(frame, turn), radius, scale)


def turned(frame, degrees):
    """frame turned about the vertical. Pure."""
    c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
    return np.array([[c, 0., -s], [0., 1., 0.], [s, 0., c]]) @ frame


def _piece(rows, role, a, b, sign, right):
    """A straight model between two points beside the road, its front to it."""
    side = songstructures._unit(b-a)
    out = sign*right*[1., 0., 1.]
    out = songstructures._unit(out-(out @ side)*side)
    if np.cross(UP, out) @ side < 0:
        side = -side
    songtown.put(rows, role, .5*(a+b), np.stack((side, np.cross(out, side), out)))


def _near(mask, distance, reach):
    """mask with every row that lies within reach metres of a set one. Pure."""
    at = distance[mask]
    if len(at) < 2:
        return abs(distance-at[0]) <= reach if len(at) else mask.copy()
    k = np.searchsorted(at, distance).clip(1, len(at)-1)
    return np.minimum(abs(at[k]-distance), abs(at[k-1]-distance)) <= reach


def edges(place):
    """What stands on the collision line per deck row and side: 0 nothing, 1 ploughed snow, 2 a guardrail, 3 a parapet.
    (rows, 2). Pure."""
    deck, items = place.deck, place.plan["sites"]
    d = deck.distance
    bend = songwear.curvature(d, deck.centre, deck.right)
    bridge = np.any([abs(d-p.station) < p.half for p in items if p.kind == "bridge"] or [np.zeros(len(d), bool)], axis=0)
    tunnel = np.any([abs(d-p.station) < p.half+songnorwaybridge.HEAD for p in items if p.kind == "tunnel"] or [np.zeros(len(d), bool)], axis=0)
    result = np.zeros((len(d), 2), int)
    for column, sign in enumerate((-1, 1)):
        line = place.lines[sign]
        out = (line-deck.centre)[:, ::2]
        out = out/np.linalg.norm(out, axis=1)[:, None]
        drop = np.any([line[:, 1]-place.ground(*(line[:, ::2]+reach*out).T) > DROP for reach in (5., 10.)], axis=0)
        # Positive curvature turns to the right, so the left side is outside.
        need = _near(-sign*bend > 1./BEND, d, LEAD) | drop | _near(bridge | tunnel, d, APPROACH)
        need = ~_near(~_near(need, d, CLOSE), d, CLOSE)
        kind = np.where(need, 2, 1)
        kind[bridge], kind[tunnel] = 3, 0
        if sign > 0:
            kind[place.pit.width(d) > 0.] = 0
        result[:, column] = kind
    return result


def roadside(place, seed):
    """Rails, parapets, banks of snow and snow poles along both collision lines."""
    rng, deck = songorbit._random(seed, "norway/edge"), place.deck
    kinds, curve = edges(place), abs(songwear.curvature(deck.distance, deck.centre, deck.right))
    for column, sign in enumerate((-1, 1)):
        songbuild.checkpoint()
        line, kind = place.lines[sign], kinds[:, column]
        along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]

        def at(s):
            return np.array([np.interp(s, along, c) for c in line.T])
        s = 0.
        while s < along[-1]-SHORT:
            i, k, j = (max(0, int(v)) for v in np.searchsorted(along, [s, s+SHORT, min(s+LONG, along[-1]-1e-6)]))
            now = kind[i]
            same = (kind[max(0, i-1):j+1] == now).all() and s+LONG <= along[-1]
            if not now or not (kind[max(0, i-1):k+1] == now).all() or now == 1 and not same:
                s += 1.
                continue
            step = LONG if now == 1 or now == 2 and same and curve[max(0, i-1):j+1].max() < 1/90. else SHORT
            role = "bank"+"abc"[int(rng.integers(3))] if now == 1 else "parapet" if now == 3 else "raillong" if step == LONG else "rail"
            a, b = at(s), at(s+step)
            if now == 1:
                # The plough throws the snow just past the line, so nobody drives through it.
                shift = .45*songstructures._unit(sign*deck.right[i]*[1., 0., 1.])-[0., .06, 0.]
                a, b = a+shift, b+shift
            _piece(place.rows, role, a, b, sign, deck.right[i])
            s += step
        for station in np.arange(12., deck.distance[-1], STAKES):
            k = min(int(np.searchsorted(deck.distance, station)), len(kind)-1)
            if kind[k] in (1, 2):
                foot, frame = place.at(station, sign, .30)
                foot[1] = line[k, 1]-.1
                lean = turned(frame, rng.uniform(0., 360.))
                lean[1] = songstructures._unit(lean[1]+[rng.normal(0., .025), 0., rng.normal(0., .025)])
                songtown.put(place.rows, "stake", foot, lean)


def _facing(frame, sign, way):
    """A frame for something whose front looks along the road: against the traffic for way 1, with it for -1. Pure."""
    forward = np.cross(UP, sign*frame[2])
    return songtown.basis(way*forward)


def harbour(place, p, rng, counts):
    """A fishing village: the quay with its cabins, sheds and boats on the water's side, houses on the other."""
    sign, level = p.sign, float(place.water(*place.at(p.station, p.sign, 24., wide=True)[0][[0, 2]]))
    quay = level+songnorway.QUAY
    deck = place.deck

    def front(station):
        """Distance of the quay's edge from the collision line, as songnorway.terraces laid it."""
        high = float(np.interp(station, deck.distance, deck.centre[:, 1]))
        return float(songnorway.quayside(high-quay, max(place.x[1]-place.x[0], place.z[1]-place.z[0])))+songnorway.APRON

    def on(station, out, y):
        foot, frame = place.at(station, sign, out, wide=True)
        foot[1] = y
        return foot, frame
    # The quay's edge, eight metres at a time along the line that it follows.
    stations = np.arange(p.station-p.half+4., p.station+p.half-4., 1.)
    line = np.array([on(s, front(s), quay)[0] for s in stations])
    along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]
    for s in np.arange(0., along[-1]-8., 8.):
        a, b = (np.array([np.interp(t, along, c) for c in line.T]) for t in (s, s+8.))
        right = np.array([np.interp(np.interp(s+4., along, stations), deck.distance, c) for c in deck.right.T])
        _piece(place.rows, "quay", a, b, sign, right)
    first, last = p.station-p.half+12., p.station+p.half-12.
    # Cabins on piles along one half of the edge, boats along the other.
    cabins = first+.50*(last-first) if p.role == "harbour" else first+.38*(last-first)
    station = first
    while station < cabins:
        role = CABINS[int(rng.integers(len(CABINS)))]
        foot, frame = on(station, front(station)+5.4, quay)
        place.put(role, foot, frame, 3.9)
        station += rng.uniform(8.6, 10.6)
    station = cabins+6.
    while station < last-4.:
        foot, frame = on(station, front(station)+2.75, level)
        place.put(BOATS[int(rng.integers(3))], foot, _facing(frame, sign, 1. if rng.random() < .5 else -1.), 5.2)
        if rng.random() < .55:
            place.put(BOATS[int(rng.integers(3))], foot+4.4*frame[2], _facing(frame, sign, 1.), 0.)
        station += rng.uniform(13.5, 19.)
    # On the quay itself.
    middle = .5*(cabins+last)
    if p.role == "harbour":
        foot, frame = on(middle, front(middle)-9.8, quay)
        place.put("warehouse", foot, _facing(frame, sign, 1.), 12.)
        place.put("crane", *on(middle+16., front(middle+16.)-1.8, quay), 1.6)
    else:
        for k in range(3):
            station = middle-20.+20.5*k
            place.put("rack", *on(station, front(station)-8.6, quay), 8.6)
    for station in np.arange(first, last, 11.):
        if rng.random() < .7:
            foot, frame = on(station+rng.uniform(-3., 3.), front(station)-rng.uniform(3., 5.), quay)
            place.put("stack", foot, turned(frame, rng.uniform(-40., 40.)), 1.9)
    foot, frame = on(first+3., front(first+3.)-12.5, quay)
    place.put("flagpole", foot, _facing(frame, sign, 1.), 1.)
    street(place, p, -sign, rng, counts, p.role == "harbour")
    light(place, p, level, front, rng)


def street(place, p, sign, rng, counts, church):
    """Houses behind the road: a row along it, some behind that, cars and somebody's snowman. church: with a church."""
    station = p.station-p.half+12.
    if church:
        # It stands back from the road at the village's middle, its door to the water.
        place.stand("church", p.station, sign, 27., 10.5, step=2.4)
    while station < p.station+p.half-8.:
        role = FRONTS[int(rng.integers(len(FRONTS)))]
        out = rng.uniform(10., 14.)
        if place.stand(role, station, sign, out, 5.6, turn=rng.uniform(-9., 9.)):
            counts["houses"] += 1
            if rng.random() < .55:
                place.stand("car"+"abc"[int(rng.integers(3))], station+rng.uniform(6.4, 7.4), sign, rng.uniform(4.5, 6.5), 2.3, turn=rng.uniform(70., 110.))
            if rng.random() < .30:
                place.stand("snowman", station-5.5, sign, rng.uniform(3.5, 6.), .7, turn=rng.uniform(-30., 30.))
        if rng.random() < .55:
            place.stand(("cottagec", "cottagea", "barn")[int(rng.integers(3))], station+rng.uniform(-4., 4.), sign, rng.uniform(28., 33.), 7., turn=rng.uniform(-30., 30.), step=2.)
        station += rng.uniform(15., 20.)


def light(place, p, level, front, rng):
    """The lighthouse: on the best skerry or point before the village, else at the end of its quay."""
    along, away = np.meshgrid(np.arange(-p.half-90., p.half+91., 6.), np.arange(front(p.station)+34., 190., 6.))
    edge = float(np.interp(p.station, place.deck.distance, place.edge))
    spot = p.centre+along.ravel()[:, None]*p.frame[0]+(p.sign*(edge+away.ravel()))[:, None]*p.frame[2]
    high = place.ground(spot[:, 0], spot[:, 2])-level
    flat = np.max([abs(place.ground(spot[:, 0]+3.5*a, spot[:, 2]+3.5*b)-level-high) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))], axis=0)
    room = np.array([place.room(s) for s in spot])
    ok = (high > .9) & (high < 9.) & (flat < 2.6) & (room > edge+26.)
    if ok.any():
        k = np.flatnonzero(ok)[np.argmax((high-.5*flat+rng.uniform(0., 1.5, len(high)))[ok])]
        foot = spot[k]*[1., 0., 1.]+[0., level+high[k]-.3*flat[k], 0.]
    else:
        end = p.station+p.half-7.
        foot, _ = place.at(end, p.sign, front(end)-5., wide=True)
        foot[1] = level+songnorway.QUAY
    place.put("lighthouse", foot, songtown.basis(foot-p.centre), 4.)


def farm(place, p, rng, counts):
    """A farm on the hillside: a barn, houses and a rack of fish for the household on both sides of the road."""
    street(place, p, -p.sign, rng, counts, False)
    place.stand("barn", p.station+.35*p.half, -p.sign, 24., 9., turn=90., step=2.4)
    for k, role in enumerate(("barn", "cottagec", "rack", "cottageb")):
        place.stand(role, p.station-.6*p.half+.42*p.half*k, p.sign, rng.uniform(15., 21.), (9., 6., 9., 6.)[k], turn=rng.uniform(-20., 20.), step=3.)


def signs(place, items):
    """Blue name boards before the places."""
    names = {"harbour": "signharbour", "wharf": "signlight", "cable": "signisland", "farm": "signnorth"}
    done = set()
    for p in items:
        role, station = names.get(p.role), p.station-p.half-42.
        if role and role not in done and not any(q.span[0]-12. < station < q.span[1]+12. for q in items):
            foot, frame = place.at(station, 1, 1.9)
            if place.pit.width(np.array([station]))[0] > 0.:
                continue
            foot[1] = float(place.ground(foot[0], foot[2]))+.1
            place.put(role, foot, _facing(frame, 1, 1.), 1.5)
            done.add(role)


def nature(place, seed):
    """Boulders on the shore, frozen waterfalls in the walls and stone men on the heights."""
    rng, deck, items = songorbit._random(seed, "norway/stones"), place.deck, place.plan["sites"]
    last_fall = -1e3
    clear = [(p.station-p.half-14., p.station+p.half+14.) for p in items]
    for station in np.arange(20., deck.distance[-1]-20., 14.):
        if any(a < station < b for a, b in clear):
            continue
        for sign in (-1, 1):
            if sign > 0 and place.pit.width(np.array([station]))[0] > 0.:
                continue
            outs = np.arange(4., 46., 1.5)
            points = np.array([place.at(station, sign, o)[0] for o in outs])
            high = place.ground(points[:, 0], points[:, 2])
            rise = np.interp(outs+5.5, outs, high)-high
            wall = np.flatnonzero((rise[:-4] > 10.) & (outs[:-4] < 30.))
            if len(wall) and station-last_fall > 260.:
                k = wall[0]
                foot, frame = place.at(station, sign, outs[k]+2.2)
                foot[1] = high[k]-.8
                if place.put("icefall", foot, frame, 6., rng.uniform(.8, 1.25)*min(1.35, rise[k]/12.)):
                    last_fall = station
                    continue
            if rng.random() < .42:
                k = int(rng.integers(len(outs)))
                foot = points[k].copy()
                if place.room(foot) < np.interp(station, deck.distance, place.edge)+3.2:
                    continue
                size = rng.uniform(.6, 1.5)
                foot[1] = high[k]-.18*size
                place.put(f"boulders{rng.integers(3)}", foot, turned(np.eye(3), rng.uniform(0., 360.)), 1.6*size, size)
            elif rng.random() < .03:
                foot = points[2].copy()
                foot[1] = high[2]
                place.put("cairn", foot, turned(np.eye(3), rng.uniform(0., 360.)), .8, rng.uniform(1., 1.5))


def afloat(place, seed):
    """Boats and buoys out on the water along the whole road and one coastal steamer in the widest bay."""
    rng, deck, water = songorbit._random(seed, "norway/boats"), place.deck, place.plan["water"]
    best = None
    a = np.linspace(0., 2.*np.pi, 13)[:-1]

    def depth(p, reach):
        """Least depth of the water within reach metres of a point."""
        px, pz = p[0]+reach*np.cos(a), p[2]+reach*np.sin(a)
        return float((place.water(px, pz)-place.ground(px, pz)).min())
    for station in np.arange(120., deck.distance[-1]-60., 95.):
        side = float(np.interp(station, deck.distance, water.side))
        if abs(side) < .9:
            continue
        sign = int(np.sign(side))
        out = rng.uniform(45., 190.)
        foot, frame = place.at(station, sign, out)
        inside = place.x[0]+90. < foot[0] < place.x[-1]-90. and place.z[0]+90. < foot[2] < place.z[-1]-90.
        if not inside or place.room(foot) < 40.:
            continue
        foot[1] = float(place.water(foot[0], foot[2]))
        if depth(foot, 9.) > 2.:
            role = str(rng.choice((*BOATS, "rowboat", "buoy", "buoy")))
            if rng.random() < .62:
                place.put(role, foot, turned(frame, rng.uniform(0., 360.)), 9.)
        # The steamer keeps to the sea: a lake has no way in.
        far, frame = place.at(station, sign, 215.)
        body = water.body[min(int(np.searchsorted(deck.distance, station)), len(water.body)-1)]
        if body == 0 and place.x[0]+90. < far[0] < place.x[-1]-90. and place.z[0]+90. < far[2] < place.z[-1]-90. and place.room(far) > 120.:
            low = depth(far, 52.)
            if low > 5.2 and (best is None or low > best[0]):
                best = low, far*[1., 0., 1.]+[0., water.sea, 0.], frame
    if best:
        place.put("ship", best[1], turned(best[2], 12.), 50.)


def lit(place):
    """Stations and sides of the lamp posts: along every village and at both ends of a bridge. Pure."""
    result = []
    for p in place.plan["sites"]:
        if p.kind == "village":
            for k, station in enumerate(np.arange(p.station-p.half+8., p.station+p.half-4., LAMP_GAP)):
                result.append((float(station), -1 if k % 2 else 1))
        elif p.kind == "bridge":
            result += [(p.span[0]-9., -1), (p.span[0]-9., 1), (p.span[1]+9., -1), (p.span[1]+9., 1)]
    last, items = place.deck.distance[-1], place.plan["sites"]
    inside = [q.span for q in items if q.kind != "village"]
    return [(s, side) for s, side in result if 5. < s < last-5. and not (side > 0 and place.pit.width(np.array([s]))[0] > 0.)
            and not any(a-1. < s < b+1. for a, b in inside)]


def pit_posts(pit):
    """Foot and frame of the lamp posts on the pit wall, whose arms reach over the pit lane. Pure."""
    edge, right, up, _ = pit.axes(PIT_POSTS)
    return [(e+songalpinepit.PIT_WALL*r, songtown.basis(-r)) for e, r in zip(edge, right)]


def access(pit):
    """Stations of the lamp posts along the pit's entry and exit, from the mouths on. Pure."""
    at = np.arange(songpit.GARAGE_END+16., songpit.ACCESS_END, LAMP_GAP)
    stations = pit.station(np.r_[-at[::-1], at])
    return [float(s) for s in stations[pit.width(stations) > 1.]]


def posts(place, material):
    """The lamp posts' placements and, in the track's own file, their lit glasses: (materials, images, nodes)."""
    nodes, stand = [], pit_posts(place.pit)
    for station, sign in [*lit(place), *((s, 1) for s in access(place.pit))]:
        foot, frame = place.at(station, sign, .75)
        k = min(int(np.searchsorted(place.deck.distance, station)), len(place.deck.distance)-1)
        foot[1] = place.lines[sign][k, 1]-.15
        stand.append((foot, frame))
    for foot, frame in stand:
        songtown.put(place.rows, "lamppost", foot, frame)
        glass = foot+(LAMP_HIGH-.04)*UP-LAMP_ARM*frame[2]
        ring = np.array([glass+.09*i*frame[0]+.25*j*frame[2] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        nodes += songnorwaybridge.prism("nocol_norway_street_lens", material, ring-.03*UP, ring, 1.)
    if not nodes:
        return [], [], []
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), (255, 226, 176)).save(stream, "PNG")
    paint = songalpine._material(LENS, LENS+".png")
    # Each glass stays a mesh of its own: CSP finds a lamp per cluster of vertices, and distant ones are culled.
    return [paint], [(LENS+".png", stream.getvalue())], nodes


def build(ext, pit, left, right, plan, seed, analysis, first_material):
    """Write the library, its placements and the sky's data. Return bridges, tunnels and lamps for the track's own file:
    (materials, images, nodes)."""
    place, rng = Place(pit, left, right, plan), songorbit._random(seed, "norway/village")
    counts = {"houses": 0}
    roadside(place, seed)
    for p in plan["sites"]:
        if p.kind == "village":
            songbuild.checkpoint()
            (farm if p.role == "farm" else harbour)(place, p, rng, counts)
    signs(place, plan["sites"])
    nature(place, seed)
    afloat(place, seed)
    materials, images, nodes = songnorwaybridge.build(pit, left, right, plan["sites"], place.ground, seed, first_material)
    more = posts(place, first_material+len(materials))
    x, z = plan["terrain"][:2]
    music = songorbit.music_curves(analysis)
    songnorwaykit.library(ext, place.rows, music=music)
    bounds = [float(v) for v in (x[0], z[0], x[-1], z[-1])]
    (ext/"map2lap_norwaysky.json").write_text(json.dumps({"music": music, "sea": plan["water"].sea, "bounds": bounds,
                                                          "fathoms": songnorway.FATHOMS}, allow_nan=False, separators=(",", ":")))
    return materials+more[0], images+more[1], nodes+more[2]


def lights(pit, plan):
    """The CSP lights of the street lamps and the tunnels. Pure."""
    return songnorwaybridge.config()+lamps.config([LENS], include=False, colour="1, 0.72, 0.38", spot=158, range_m=26, intensity=4.5, glass=5)
