"""Plot the Rio blocks against the actual road edges, including curves, banks and pit tapers."""

from dataclasses import dataclass, field
from functools import lru_cache
import math

import numpy as np

from track import (songalpine, songalpinepit, songatlas, songbuild, songorbit, songpit, songstructures,
                   songtijuca, songtown)


UP = songtown.UP
KERB = .21  # Height of the concrete footway where it meets the gutter.
# Stacked buildings form the deepest canyons. Shops and homes share the footpath between alley openings.
STORES = tuple(f"loja{i}" for i in range(8))
HOMES = tuple(f"casa{i}" for i in range(8))
TALL = tuple(f"laje{i}" for i in range(4))
DISTANT = tuple(f"morro{i}" for i in range(8))
PITCH = 32.  # A cell fits a whole three-house hillside row and both its eaves.


def _cells(x, z, w, h):
    """Horizontal grid cells touched by an axis-aligned box with half-extents w,h. Pure."""
    for i in range(math.floor((x-w)/PITCH), math.floor((x+w)/PITCH)+1):
        for j in range(math.floor((z-h)/PITCH), math.floor((z+h)/PITCH)+1):
            yield i, j


class Plots:
    """Horizontal building rectangles and banked road strips. Test both sides separately at the asymmetric pit."""

    def __init__(self, sides):
        self.plots = []
        self.occupied = {}
        self.road = {}
        left, right = (rim[:, ::2] for rim in sides)
        quads = np.stack((left[:-1], left[1:], right[1:], right[:-1]), axis=1)
        low, high = quads.min(axis=1), quads.max(axis=1)
        for i, ((x, z), (w, h)) in enumerate(zip((low+high)*.5, (high-low)*.5)):
            for cell in _cells(x, z, w, h):
                self.road.setdefault(cell, []).append(i)
        self.road = {k: quads[v] for k, v in self.road.items()}

    def room(self, p, frame, width, depth):
        """Keep all four corners off the road and separate rotated plots along either rectangle's axes. Pure."""
        x, z = float(p[0]), float(p[2])
        a, b = float(frame[0, 0]), float(frame[0, 2])
        w, h = .5*width, .5*depth
        for cell in _cells(x, z, abs(a)*w+abs(b)*h, abs(a)*h+abs(b)*w):
            if cell in self.road:
                q = self.road[cell]
                dx, dz = q[:, :, 0]-x, q[:, :, 1]-z
                tx, tz = dx*a+dz*b, dz*a-dx*b
                # A separating axis of the plot is enough to accept a quad. Err on the side
                # of the racing surface when only an axis of the quad would separate them.
                if np.any((tx.max(1) > -w) & (tx.min(1) < w) & (tz.max(1) > -h) & (tz.min(1) < h)):
                    return False
            for cx, cz, u, v, s, t in self.occupied.get(cell, ()):
                dx, dz = cx-x, cz-z
                co, si = abs(a*u+b*v), abs(a*v-b*u)
                if (abs(dx*a+dz*b) < w+s*co+t*si and abs(dz*a-dx*b) < h+s*si+t*co and
                        abs(dx*u+dz*v) < s+w*co+h*si and abs(dz*u-dx*v) < t+w*si+h*co):
                    return False
        return True

    def reserve(self, p, frame, width, depth):
        """Keep an accepted plot free of later buildings and tree trunks."""
        x, z = float(p[0]), float(p[2])
        a, b = float(frame[0, 0]), float(frame[0, 2])
        w, h = .5*width, .5*depth
        self.plots.append((x, z, math.hypot(w, h)))
        entry = x, z, a, b, w, h
        for cell in _cells(x, z, abs(a)*w+abs(b)*h, abs(a)*h+abs(b)*w):
            self.occupied.setdefault(cell, []).append(entry)


@dataclass
class Site:
    """A pavement point, metres on the road and the local frame with +Z pointing away from the street."""

    station: float
    foot: np.ndarray
    frame: np.ndarray


def footpath(d, gaps, room):
    """Width of the sidewalk and rise of the parapet at each station. Pure."""
    # Keep a broad landing in front of shops and stairs, then taper with the last building at a clearing.
    verge = np.zeros_like(d)
    for a, b in gaps:
        verge = np.maximum(verge, songalpine._smooth((np.minimum(d-a, b-d)-4.)/6.))
    width = np.minimum((5.72-5.22*verge)[:, None], np.maximum(.5, np.broadcast_to(room, (len(d), 2))))
    return width, .57*verge


class Side:
    """Metres along one kerb. The inside of a corner needs fewer shop fronts than the outside."""

    def __init__(self, pit, rim, sign, walk=None):
        self.sign = sign
        self.rim = rim
        self.arc = np.r_[0., np.linalg.norm(np.diff(rim[:, ::2], axis=0), axis=1).cumsum()]
        self.distance = pit.deck.distance
        self.walk = walk
        self.offset = pit.offset
        self.finish = None if pit.circuit else self.distance[-1]-songpit.RUNOUT

    def at(self, s, half=1.):
        """Street tangent and height at s horizontal metres along this side, fitted across a frontage. Pure."""
        t = [s-half, s, s+half]
        start, centre, end = np.array([np.interp(t, self.arc, v) for v in self.rim.T]).T
        axis = self.sign*(end-start)
        axis /= math.hypot(axis[0], axis[2])
        out = np.array([-axis[2], 0., axis[0]])
        # Shear only the feet of kerbside props with the slope. Walls, doors and wires remain upright.
        return Site(float(np.interp(s, self.arc, self.distance)), centre+KERB*UP, np.stack((axis, UP, out)))

    def gate(self, d):
        """Distance to the nearest timing pier on this side. Pure."""
        start = abs(self.offset(d)-songalpinepit.START_AHEAD) if self.sign < 0 else math.inf
        return min(start, abs(self.finish-d)) if self.finish else start

    def space(self, s, half):
        """Narrowest pavement across a plot, including the two adjacent kerb stations on a taper. Pure."""
        i, j = self.arc.searchsorted([s-half, s+half])
        return self.walk[max(i-1, 0):j+1].min()


def _both():
    return {-1: [], 1: []}


@dataclass
class Streets:
    plots: Plots
    rows: list = field(default_factory=list)
    houses: dict = field(default_factory=_both)
    poles: dict = field(default_factory=_both)
    openings: dict = field(default_factory=_both)
    alleys: list = field(default_factory=list)


@lru_cache(maxsize=1)
def dimensions():
    """Footprint of each house from the Blender foundation below the ground floor. Pure."""
    result = {}
    for key, (v, _) in songstructures._parts("favelas").items():
        if not key.endswith("lod"):
            p = v["pos"]
            foot = p[p[:, 1] == p[:, 1].min()]
            result[key] = tuple(float(n) for n in np.ptp(foot[:, ::2], axis=0))
    return result


def _openings(pit, zones, layout, rng):
    """A few hillside views on alternating sides, keeping the portal spans as the deepest streets. Pure given rng."""
    openings = _both()
    d, spans = layout
    blocked = [*zones, *((d[a], d[b]) for a, b in spans)]
    low = pit.origin + pit.access_end + 150.
    high = pit.deck.distance[-1] - (pit.access_end if pit.circuit else songpit.RUNOUT) - 100.
    sign = 1 if rng.random() < .5 else -1
    for start in np.arange(low, high, 800.):
        candidates = np.arange(start, min(start+715., high), 28.)
        for a, b in blocked:
            candidates = candidates[(candidates < a-90.) | (candidates > b+90.)]
        if len(candidates):
            s = rng.choice(candidates)
            r = rng.uniform(38., 73.)
            openings[sign].append((s-r, s+r))
            sign *= -1
    return openings


def _inside(d, spans, margin=0.):
    return any(a-margin <= d <= b+margin for a, b in spans)


def _posts(streets, pit, side, zones, rng):
    """Stagger masts wherever the overhead lines stay clear of a timing board, forest or garage."""
    s = rng.uniform(3., 25.)
    while s < side.arc[-1]-2.:
        site = side.at(s)
        d = site.station
        # The arm projects 3 m over the kerb. A cut at the finish keeps hanging wire off the truss.
        # A concrete mast has a 45 cm foot centred 49 cm behind the kerb.
        if (side.gate(d) > 5. and side.space(s, .23) >= .72 and not _inside(d, zones, -6.) and
                (side.sign < 0 or abs(side.offset(d)) > pit.access_end+5.)):
            site.foot += .49*site.frame[2]
            site.frame[0, 1] = 0.
            songtown.put(streets.rows, "pole", site.foot, site.frame)
            streets.poles[side.sign].append(site)
        s += rng.uniform(20., 32.)


def _choose(rng, roles, previous):
    """Keep distinct colours between neighbours, with a shorter memory for the four tallest blocks. Pure given rng."""
    recent = set(previous[-(len(roles)-1):])
    available = [r for r in roles if r not in recent]
    return available[rng.integers(len(available))]


def _rotate(frame, angle):
    co, si = math.cos(angle), math.sin(angle)
    return np.array([[co, 0., si], [0., 1., 0.], [-si, 0., co]]) @ frame


# One stall or a group of small objects sharing a shopfront, in metres along and out from the kerb.
STANDS = ((("fruit", -.65, 1.45), ("crates", 1.94, .94)),
          (("cafe", -.5, 1.57), ("board", 1.66, 1.)),
          (("kiosk", .56, 1.42), ("pots", -2.13, 1.05)))
SMALL = ((("moto", -.91, 1.), ("scooter", 1.54, 1.)),
         (("board", .85, .68), ("crates", -.75, .83)),
         (("pots", .16, .86),), (("bin", -.65, .71),), (("moto", 1.2, .92),),
         (("scooter", -.74, .82),), (("hydrant", -1.32, .46),),
         (("bollard", -1.13, .39), ("bollard", .12, .39), ("bollard", 1.33, .39)))
ALLEYS = (("steps", 5.35), ("mural", 5.95), ("shutter", 4.25), ("laundry", 6.15))


def _furniture(streets, side, s, props, pole_stations, rng):
    """Place a small group of props on the sloping footpath, leaving space at the lampposts."""
    if not props:
        return
    jitter = rng.uniform(-.26, .26)
    for role, offset, depth in props:
        x = s + side.sign*(offset+jitter)
        site = side.at(x)
        yaw = rng.uniform(-.25, .25) if role in ("moto", "scooter", "pots", "board", "bin") else 0.
        v = songstructures._parts("beco")[role][0]["pos"]
        length = max(abs(v[:, 0]).max(), .14)
        if side.gate(site.station) < length+1.55 or np.any(abs(pole_stations-site.station) < length+.72):
            continue
        offset = depth+rng.uniform(-.045, .12)
        scale = rng.uniform(.94, 1.015)
        extent = (abs(math.sin(yaw))*length + math.cos(yaw)*abs(v[:, 2]).max())*scale
        if offset+extent <= side.space(x, length*scale+.12):
            songtown.put(streets.rows, role, site.foot+site.frame[2]*offset, _rotate(site.frame, yaw), scale)


def _alley(streets, side, s, rng):
    """A shaded passage behind a mural, a stair, a closed shop or a clothes line. Return metres used."""
    role, length = ALLEYS[rng.integers(len(ALLEYS))]
    site = side.at(s+length/2., length/2.)
    depth = rng.uniform(2.2, 3.55)
    p = site.foot+site.frame[2]*depth
    if depth+1. <= side.space(s+length/2., length/2.) and streets.plots.room(p, site.frame, length-.26, 2.):
        songtown.put(streets.rows, role, p, site.frame)
        streets.plots.reserve(p, site.frame, length-.26, 2.)
        streets.alleys.append(site)
    return length


def _supported(grid, p, frame, width, depth, scale):
    """Check the four corners and the middle of both walls against the final terrain. Pure."""
    span = np.array([-.5, 0., .5])[:, None, None]*width*frame[0]
    samples = p + span + np.array([-.5, .5])[:, None]*depth*frame[2]
    floor = songtijuca.height(grid, samples[:, :, 0], samples[:, :, 2])
    # The street models have four metres of masonry below the ground floor. Embed the foot by 20 cm.
    return floor.min() >= p[1]-4.*scale+.2


def _row(streets, pit, side, zones, grid, rng):
    """Fill successive parcels, following the kerb until a building touches the previous corner or a return."""
    poles = np.array([site.station for site in streets.poles[side.sign]])
    previous = []
    end = 0.
    s = rng.uniform(.55, 3.5)
    while s+10. < side.arc[-1]:
        if len(previous) % 40 == 0:
            songbuild.checkpoint()
        d = np.interp(s, side.arc, side.distance)
        if _inside(d, zones, -1.) or _inside(d, streets.openings[side.sign]):
            s += 4.
            continue
        if s >= end:
            # A lively strip of stores, an unfinished brick canyon or a quieter residential block.
            district = rng.integers(3)
            end = s+rng.uniform(72., 170.)
        if rng.random() < .115:
            s += _alley(streets, side, s, rng)
        tall = rng.random() < (.48 if district == 1 else .13)
        shop = rng.random() < (.68 if district == 0 else .30)
        role = _choose(rng, TALL if tall else STORES if shop else HOMES, previous)
        w, depth = dimensions()[role]
        scale = np.array([rng.uniform(.926, 1.069), rng.uniform(.92, 1.14), 1.])
        width = w*scale[0]
        activity = rng.random()
        if activity < (.24 if district == 0 else .078) and width > 6.:
            props = STANDS[rng.integers(len(STANDS))]
            setback = rng.uniform(4.01, 4.82)
        elif activity < (.88 if shop else .66):
            props = SMALL[rng.integers(len(SMALL))]
            setback = rng.uniform(2.47, 3.20)
        else:
            props = ()
            setback = rng.uniform(1.47, 2.15)
        u = s+width*.5
        site = side.at(u, width*.5)
        if _inside(site.station, zones) or _inside(site.station, streets.openings[side.sign]):
            s += width
            continue
        if side.sign > 0 and songpit.GARAGE_END < abs(side.offset(site.station)) < pit.access_end+3.:
            # The backs of the pits can have neighbours, but retain both sight lines along the steep taper.
            s += 3.
            continue
        frame = site.frame.copy()
        frame[0, 1] = 0.
        frame = _rotate(frame, rng.uniform(-.019, .019))
        p = site.foot + frame[2]*(setback+.5*depth)
        # Keep a hand's breadth for the eaves. Move a parcel along a little around inside curves.
        if not streets.plots.room(p, frame, width+.19, depth+.19):
            s += .91
            continue
        if not _supported(grid, p, frame, width, depth, scale[1]):
            s += width
            continue
        streets.plots.reserve(p, frame, width+.19, depth+.19)
        songtown.put(streets.rows, role, p, frame*scale[:, None])
        streets.houses[side.sign].append(Site(site.station, p-frame[2]*(.5*depth-.11), frame))
        previous.append(role)
        _furniture(streets, side, u, props, poles, rng)
        s += width+rng.uniform(.25, .68)


def streets(pit, sides, zones, plan, seed):
    """First row of real facades and shopfronts on both edges of the song. Pure."""
    result = Streets(Plots(sides))
    layout = plan.get("layout") or songstructures.tunnel_layout(pit.deck, pit.circuit, pit)
    result.openings = _openings(pit, zones, layout, songorbit._random(seed, "bairros/mirantes"))
    for sign, rim in zip((-1, 1), sides):
        walk, _ = footpath(pit.deck.distance, zones+result.openings[sign], plan.get("room", np.inf))
        side = Side(pit, rim, sign, walk[:, int(sign > 0)])
        _posts(result, pit, side, zones, songorbit._random(seed, f"bairros/luz/{sign}"))
        _row(result, pit, side, zones, plan["terrain"], songorbit._random(seed, f"bairros/rua/{sign}"))
    return result


@lru_cache(maxsize=1)
def groups():
    """Triples of skyline houses for one draw each. Varied depths, heights and rooflines share an atlas. Pure."""
    rng = songorbit._random("rio", "bairros/skyline")
    modules = songstructures._parts("favelas")
    result = {}
    for i in range(18):
        roles = rng.choice(DISTANT, 3, replace=False)
        widths = [dimensions()[key][0] for key in roles]
        # An irregular alley in each group keeps the roofscape broken, even on a level ridge.
        gaps = rng.uniform(.26, .83, 2)
        x = -.5*(sum(widths)+sum(gaps))
        points, faces, count = [], [], 0
        for role, width, gap in zip(roles, widths, [*gaps, 0.]):
            v, f = modules[role]
            house = v.copy()
            p = house["pos"]
            p[:, 0] += x+.5*width
            p[:, 2] += rng.uniform(-.6, .6)
            above = p[:, 1] > -.5
            p[above, 1] = p[above, 1]*rng.uniform(.91, 1.15)+rng.uniform(-.28, .83)
            points.append(house)
            faces.append(f+count)
            count += len(v)
            x += width+gap
        result[f"bairro{i}"] = (np.concatenate(points), np.concatenate(faces))
    return result


@lru_cache(maxsize=1)
def _bounds():
    result = {key: dimensions()[key] for key in DISTANT}
    for key, (v, _) in groups().items():
        result[key] = tuple(float(n) for n in 2.*abs(v["pos"][:, ::2]).max(axis=0))
    return result


def _sites(deck, sign, zones, rng, near):
    """Candidate rows between the road and the rock face. Street stations are metres, depths run up the slope."""
    # The first terraces appear between adjacent alleys. Higher up, clusters leave green ravines in between.
    interval = 9.1 if near else 23.65
    depths = np.arange(17., 43., 10.) if near else np.arange(47., 257., 11.6)
    d, v = np.meshgrid(np.arange(4., deck.distance[-1], interval), depths)
    d = (d+rng.uniform(-.16, .16, d.shape)*interval+rng.uniform(0., interval, (len(depths), 1))).ravel()
    v = v.ravel()+rng.uniform(-.92, .92, d.shape)
    centres = np.arange(-100., deck.distance[-1]+220., 295.)
    centres += rng.uniform(-82., 82., len(centres))
    radius = rng.uniform(85., 209., len(centres))
    offset = rng.uniform(75., 149., len(centres))
    # Nearest cluster on either side of an along-road sample.
    j = np.searchsorted(centres, d).clip(1, len(centres)-1)
    score = np.minimum.reduce([((d-centres[k])/radius[k])**2 + ((v-offset[k])/133.)**2 for k in (j-1, j)])
    keep = (d <= deck.distance[-1]) & (score+rng.uniform(-.25, .25, len(d)) < (1.43 if near else 1.))
    for a, b in zones:
        keep &= (d < a-18.) | (d > b+18.) | (v > 145.)
    d, v = d[keep], v[keep]
    c, right, _ = deck.frame(d)
    out = songstructures._unit(right*[1., 0., 1.])*sign
    width = np.interp(d, deck.distance, deck.width)
    return c+out*(width+2.2+v)[:, None], out


def _on_slope(streets, grid, sites, near, rng):
    """Turn homes to face down the slope. Use the finished terrain at both downhill corners."""
    p, facing = sites
    if not len(p):
        return
    x, z = p[:, 0], p[:, 2]
    # Sample the contour across the depth of a house so small stones cannot turn a whole row.
    gx = songtijuca.height(grid, x+5., z)-songtijuca.height(grid, x-5., z)
    gz = songtijuca.height(grid, x, z+5.)-songtijuca.height(grid, x, z-5.)
    slope = np.hypot(gx, gz)
    turn = np.arctan2(facing[:, 0], facing[:, 2])
    if not near:
        turn = np.where(slope > 1., np.arctan2(gx, gz), turn)
    turn += rng.uniform(-.14, .14, len(x))
    frames = np.zeros((len(turn), 3, 3))
    frames[:, 0, 0] = frames[:, 2, 2] = np.cos(turn)
    frames[:, 2, 0], frames[:, 0, 2] = np.sin(turn), -np.sin(turn)
    frames[:, 1, 1] = 1.
    roles = rng.choice(DISTANT if near else tuple(groups()), len(x))
    widths = np.array([_bounds()[k] for k in roles])+.23
    # Ground tests across the ends and the middle of every individual foundation.
    samples = np.stack(np.meshgrid(np.linspace(-.5, .5, 7), [-.5, 0., .5]), axis=-1).reshape(-1, 2)
    corners = p[:, None]+(samples*widths[:, None])@frames[:, ::2]
    y = songtijuca.height(grid, corners[:, :, 0], corners[:, :, 2])
    low, high = y.min(axis=1), y.max(axis=1)
    # Eight metres of brick under each foot. Avoid burying the shortest homes or exposing their bottom face.
    p[:, 1] = np.clip(y[:, 10]+rng.uniform(.1, 1.2, len(x)), high-1.6, low+7.26)
    sy = rng.uniform(.99, 1.19, len(x))
    for i in np.flatnonzero(high-low < 8.86):
        q, frame = p[i], frames[i]
        if streets.plots.room(q, frame, *widths[i]):
            streets.plots.reserve(q, frame, *widths[i])
            frame[1, 1] = sy[i]
            songtown.put(streets.rows, str(roles[i]), q, frame)


def hills(streets, pit, zones, plan, seed):
    """Terraces above the urban sections. Keep the foreground clear of houses across nearby switchbacks."""
    for near in (True, False):
        for sign in (-1, 1):
            songbuild.checkpoint()
            rng = songorbit._random(seed, f"bairros/morro/{near}/{sign}")
            sites = _sites(pit.deck, sign, zones, rng, near)
            _on_slope(streets, plan["terrain"], sites, near, rng)
    songatlas.clear(plan, streets.plots.plots)


def _plant_line(streets, plan, side, stations, depths, canopy, rng):
    """Jitter a line of trunks on the ground behind the walk or a jungle parapet. Keep the downhill side anchored."""
    if not len(stations):
        return
    s = np.interp(stations, side.distance, side.arc)
    a, b = np.interp(s, side.arc, side.rim[:, 0]), np.interp(s, side.arc, side.rim[:, 2])
    dx = np.interp(s+1., side.arc, side.rim[:, 0])-np.interp(s-1., side.arc, side.rim[:, 0])
    dz = np.interp(s+1., side.arc, side.rim[:, 2])-np.interp(s-1., side.arc, side.rim[:, 2])
    m = side.sign*depths/np.maximum(np.hypot(dx, dz), .01)
    x, z = a-dz*m, b+dx*m
    heights = songtijuca.height(plan["terrain"], x, z)
    models = songtijuca.CANOPY if canopy else songtijuca.UNDERSTORY
    choices = rng.integers(len(models), size=len(stations))
    # Lower walls can carry overhanging crowns. Keep trunks and undergrowth out of all asphalt and buildings.
    width = 3.25 if canopy else 1.15
    frame = np.eye(3)
    for i, p in enumerate(zip(x, heights-.18, z)):
        if streets.plots.room(p, frame, width, width):
            plan["trees"].append(songtijuca.tree(models[choices[i]], p, rng))


def plant(streets, pit, sides, zones, plan, seed):
    """Fill forest sections, green glimpses between terraces and the occasional opening onto the hills."""
    rng = songorbit._random(seed, "bairros/verde")
    for sign, rim in zip((-1, 1), sides):
        side = Side(pit, rim, sign)
        for a, b in zones:
            # Low, split leaves reach the wall. Higher broadleaf crowns and slender palms meet above the road.
            for depth, spacing, tall in ((1.85, 2.1, False), (2.92, 5.3, True), (4.6, 2.4, False),
                                         (7.5, 5.4, True), (11.4, 3.45, False), (14.2, 5.3, True)):
                stations = np.arange(a+9., b-9., spacing)
                stations += rng.uniform(-.42, .42, len(stations))*spacing
                depths = depth*rng.uniform(.73, 1.33, len(stations))
                _plant_line(streets, plan, side, stations, depths, tall, rng)
        for a, b in streets.openings[sign]:
            stations = np.arange(a+3., b-3., 3.45)
            _plant_line(streets, plan, side, stations+rng.uniform(-1., 1., len(stations)),
                        rng.uniform(2.45, 6., len(stations)), False, rng)
        for depth in np.arange(10., 50., 5.7):
            stations = np.arange(3., pit.deck.distance[-1]-3., 6.15)
            stations += rng.uniform(-2.7, 2.7, len(stations))
            # The jungle is solid. Leave open shafts of light at the lookout points.
            weights = np.full(len(stations), .68)
            for a, b in zones:
                weights[(stations > a) & (stations < b)] = .98
            for a, b in streets.openings[sign]:
                weights[(stations > a) & (stations < b)] = .17
            stations = stations[rng.random(len(stations)) < weights]
            _plant_line(streets, plan, side, stations, depth+rng.uniform(-3., 3., len(stations)), True, rng)
            songbuild.checkpoint()
