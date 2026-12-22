"""Where the coast road of Norway meets the sea: which side the water lies on, the sounds it bridges, the spurs it
tunnels through and the villages on the shore.

A Site is found from the road alone, before the ground exists. songnorway shapes the ground around it, and the other
songnorway modules build on it. Dimensions in metres, stations in metres along the deck."""
from dataclasses import dataclass

import numpy as np

from track import songalpine as mountain
from track import songbuild, songorbit, songstructures, songwear
from track.songpit import RUNOUT

UP = np.array([0., 1., 0.])
# A cove's water lies FREEBOARD under its lowest stretch of road: a high tide in a winter storm stays below the asphalt.
FREEBOARD, BED = 5., 14.
# The water stays on one side of the road for about COVE metres, then changes over.
COVE = 1300.
# A song's road may climb hundreds of metres. A cove whose road never comes down to within SHORE metres of the sea holds a
# lake of its own height instead, so that the driver always has water beside them.
SHORE = 24.
# A place about every GAP metres, so that open shore road remains the rule.
GAP = (520., 900.)
# Tightest bend that a bridge or a tunnel follows, as a radius.
BRIDGE_BEND, TUNNEL_BEND, VILLAGE_BEND = 170., 130., 120.
# Above CABLE metres over the water a long bridge hangs from pylons. A lower one stands on piers.
CABLE = 13.
# A fishing village stands on a quay below the road, up to this many metres under it. Higher up lie farms on the hillside.
WHARF = 24.


@dataclass(frozen=True)
class Site:
    """half: half its length along the road. sign: the water's side, 0 for both. role: the variant."""
    kind: str
    role: str
    station: float
    half: float
    sign: int
    centre: np.ndarray
    frame: np.ndarray  # rows along the road, up and to its right
    height: float      # of the road above the sea
    reach: tuple = (0., 0.)

    @property
    def span(self):
        """First and last station. Pure."""
        return self.station-self.half, self.station+self.half

    def local(self, x, z):
        """Metres along the road and to its right from the site's centre for points x, z. Pure."""
        dx, dz = x-self.centre[0], z-self.centre[2]
        return dx*self.frame[0, 0]+dz*self.frame[0, 2], dx*self.frame[2, 0]+dz*self.frame[2, 2]


def level(right):
    """Rows along the road, up and to the right for something that stands upright. Pure."""
    right = songstructures._unit(right*[1., 0., 1.])
    return np.stack((np.cross(UP, right), UP, right))


@dataclass(frozen=True)
class Water:
    """The waters along the road. side: per deck row, -1 (left) to 1 (right), the side of the open water. level: per deck
    row, the height of the water there. body: per deck row, 0 for the sea, else the number of a lake. levels: by body."""
    side: np.ndarray
    level: np.ndarray
    body: np.ndarray
    levels: tuple

    @property
    def sea(self):
        """Height of the sea. Pure."""
        return self.levels[0]


def waters(deck, lines, seed):
    """Lay the sea and the lakes along the road. lines: its two edges, each (n, 3). Pure.

    Where the open water changes sides, over about 260 m, the road runs between two shores."""
    rng = songorbit._random(seed, "norway/cove")
    d, side = deck.distance, rng.choice((-1., 1.))
    low = np.min([np.asarray(line)[:, 1] for line in (*lines, deck.centre)], axis=0)
    knots, signs = [0.], [side]
    while knots[-1] < d[-1]:
        knots.append(knots[-1]+COVE*rng.uniform(.7, 1.3))
        signs.append(-signs[-1])
    k = np.searchsorted(knots, d, side="right")-1
    ease = mountain._smooth((d-np.array(knots)[k])/260.)
    now = np.array(signs)[k]
    levels, body = [float(low.min()-FREEBOARD)], np.zeros(len(d), int)
    for cove in np.unique(k):
        floor = float(low[k == cove].min()-FREEBOARD)
        if floor > levels[0]+SHORE:
            body[k == cove] = len(levels)
            levels.append(floor)
    return Water(np.where(k > 0, now*(2.*ease-1.), now), np.array(levels)[body], body, tuple(levels))


def nearest(x, z, clearance, deck, reach):
    """Grid points within reach of the road: (rows, columns, nearest deck row, distance to it, distance to the nearest
    other leg of the road). Pure."""
    j, i = np.nonzero(clearance < reach)
    road, d = deck.centre[::2][:, [0, 2]], deck.distance[::2]
    best, gap, other = np.empty(len(j), int), np.empty(len(j)), np.empty(len(j))
    # Points of one 64 m square share the stretch of road that can be nearest to any of them.
    order = np.lexsort((i//max(1, int(64./(x[1]-x[0]))), j//max(1, int(64./(z[1]-z[0])))))

    def part(s):
        songbuild.checkpoint()
        px, pz = x[i[s]], z[j[s]]
        lo, hi = (px.min(), pz.min()), (px.max(), pz.max())
        away = np.hypot(np.maximum(np.maximum(lo[0]-road[:, 0], road[:, 0]-hi[0]), 0.),
                        np.maximum(np.maximum(lo[1]-road[:, 1], road[:, 1]-hi[1]), 0.))
        size = np.hypot(hi[0]-lo[0], hi[1]-lo[1])
        near = np.flatnonzero(away < away.min()+size+240.)
        gaps = np.hypot(px[:, None]-road[None, near, 0], pz[:, None]-road[None, near, 1])
        k = np.argmin(gaps, axis=1)
        along = abs(d[None, near]-d[near[k]][:, None])
        far = np.where(np.minimum(along, d[-1]-along) > 170., gaps, np.inf).min(axis=1)
        return s, 2*near[k], gaps[np.arange(len(k)), k], far
    for s, *values in songbuild.ordered(part, (order[a:a+2048] for a in range(0, len(order), 2048))):
        best[s], gap[s], other[s] = values
    return j, i, best, gap, other


def beside(x, z, i, j, row, deck):
    """Which side of the road the grid points (rows j, columns i) with nearest deck row row lie on: -1 or 1. Pure."""
    offset = np.stack((x[i], z[j]), axis=1)-deck.centre[row][:, [0, 2]]
    return np.sign((offset*deck.right[row][:, [0, 2]]).sum(axis=1))


def sites(pit, seed, water, loud=None):
    """Bridges, tunnels and villages in road order. loud(station): the song's energy there, 0 to 1. Pure.

    Bridges look for the loudest and highest spot around, tunnels for the straightest."""
    deck, rng = pit.deck, songorbit._random(seed, "norway/sites")
    d, plan = deck.distance, deck.centre[:, ::2]
    curve = abs(songwear.curvature(d, deck.centre, deck.right))
    apron, side = pit.width(d) > 0., water.side
    low = (pit.access_end if pit.circuit else pit.origin+pit.access_end)+90.
    high = d[-1]-(pit.access_end if pit.circuit else RUNOUT)-60.
    result = []

    def others(station, near):
        """Road points of another leg than the one at station. Pure."""
        gap = abs(d-station)
        return plan[(np.minimum(gap, d[-1]-gap) if pit.circuit else gap) > near]

    def free(at, half):
        return low+half < at < high-half and all(abs(at-p.station) > half+p.half+75. for p in result)

    def fit(kind, role, at, half, bend, room):
        """The site at a station, or None where a bend, the pit or another leg of the road is in its way."""
        rows = abs(d-at) < half+12.
        if not free(at, half) or apron[rows].any() or curve[rows].max() > 1./bend:
            return None
        centre, right, _ = deck.frame(np.asarray(float(at)))
        frame, rest = level(right), others(at, half+90.)
        steps, reach = np.arange(20., 301., 10.), []
        for sign in (-1, 1):
            line = centre[[0, 2]]+steps[:, None]*sign*frame[2, ::2]
            gap = np.hypot(*(line[:, None]-rest[None]).transpose(2, 0, 1)).min(axis=1) if len(rest) else np.full(len(line), 1e3)
            blocked = np.flatnonzero(gap < .7*half+34.)
            reach.append(float(steps[blocked[0]]-10.) if len(blocked) else 300.)
        if min(reach) < room:
            return None
        now = float(np.interp(at, d, side))
        return Site(kind, role, float(at), float(half), int(np.sign(now)) or 1, centre, frame,
                    float(centre[1]-np.interp(at, d, water.level)), tuple(reach))

    def bridge(station):
        for half in (rng.uniform(105., 150.), rng.uniform(70., 95.)):
            found = [p for step in np.arange(-300., 301., 20.)
                     if (p := fit("bridge", "girder", station+step, half, BRIDGE_BEND, 60.))]
            if found:
                best = max(found, key=lambda p: (loud(p.station) if loud else 0.)+min(p.height, 24.)/16.
                           - abs(p.station-station)/900.)
                # Never two of the tall ones in a row, so that each stays a landmark.
                last = max((q for q in result if q.kind == "bridge"), key=lambda q: q.station, default=None)
                tall = best.height > CABLE and half > 100. and (last is None or last.role != "cable")
                role = "cable" if tall else "girder"
                return Site(**{**best.__dict__, "role": role, "sign": 0})
        return None

    def tunnel(station):
        for half in (rng.uniform(90., 140.), rng.uniform(60., 80.)):
            found = [p for step in np.arange(-300., 301., 20.)
                     if (p := fit("tunnel", "rock", station+step, half, TUNNEL_BEND, 70.))]
            if found:
                return min(found, key=lambda p: 40.*curve[abs(d-p.station) < half].max()+abs(p.station-station)/600.)
        return None

    def village(station):
        half = rng.uniform(80., 120.)
        found = []
        for step in np.arange(-300., 301., 20.):
            if p := fit("village", "farm", station+step, half, VILLAGE_BEND, 40.):
                rows = abs(d-p.station) < half
                shore = abs(side[rows]).min() > .9 and np.ptp(water.level[rows]) < .1 and p.height < WHARF
                found.append((abs(step)/600.-1.*shore, p, shore))
        if not found:
            return None
        _, best, shore = min(found, key=lambda f: f[0])
        count = sum(q.role in ("harbour", "wharf") for q in result)
        role = ("harbour" if count % 2 == 0 else "wharf") if shore else "farm"
        return Site(**{**best.__dict__, "role": role})
    # The first village lies near the start, so that everyone sees one, and a bridge follows.
    order, station = ["village", "bridge", "tunnel"], low+rng.uniform(150., 260.)
    find = {"bridge": bridge, "tunnel": tunnel, "village": village}
    while station < high:
        for kind in dict.fromkeys(order):
            if place := find[kind](station):
                result.append(place)
                order.remove(kind)
                break
        if not order:
            order = [str(k) for k in rng.permutation(["bridge", "bridge", "tunnel", "village"])]
        station += rng.uniform(*GAP)
    return sorted(result, key=lambda p: p.station)


def share(items, distance, kinds, ramp=20.):
    """How far each deck row lies in one of the sites of kinds: 1 inside, easing to 0 over ramp metres outside. Pure."""
    result = np.zeros(len(distance))
    for p in items:
        if p.kind in kinds:
            result = np.maximum(result, mountain._smooth((p.half+ramp-abs(distance-p.station))/ramp))
    return result


def carried(items, distance):
    """Rows of the road that a bridge carries, where no retaining wall stands. Pure."""
    result = np.zeros(len(distance), bool)
    for p in items:
        if p.kind == "bridge":
            result |= abs(distance-p.station) < p.half-1.
    return result


def loudness(analysis, pit):
    """The song's energy, 0 to 1, as a function of the station: the road spends its length evenly on the song. Pure."""
    energy = np.asarray(songorbit.music_curves(analysis)["energy"], float)
    # A phrase counts, not a beat.
    width = max(1, len(energy)//40)
    energy = np.convolve(np.pad(energy, width, mode="edge"), np.ones(2*width+1)/(2*width+1), mode="valid")
    low, high = np.percentile(energy, (5, 95))
    share = np.clip((energy-low)/max(1e-6, high-low), 0., 1.)
    first, last = pit.origin, pit.deck.distance[-1]-(0. if pit.circuit else RUNOUT)
    return lambda station: float(np.interp((station-first)/(last-first), np.linspace(0., 1., len(share)), share))


def survey(pit, seed, analysis):
    """The waters, the places and the rows on bridges of one road, as the plan that songnorway builds on. Pure."""
    deck = pit.deck
    edge = deck.width[:, None]*deck.right
    water = waters(deck, (deck.centre-edge, deck.centre+edge), seed)
    items = sites(pit, seed, water, loudness(analysis, pit))
    return {"water": water, "sites": items, "open": carried(items, deck.distance)}
