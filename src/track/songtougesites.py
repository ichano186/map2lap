"""Level places beside the Touge road for its grandstand, filling station, shrines, lookouts and village.

Each place follows the road's grade along its front, and the hillside is graded to it before the forest is planted.
All dimensions in metres; signs are -1 left and 1 right of the driving direction."""
from dataclasses import dataclass

import numpy as np

from track import songorbit, songpit, songstructures, songwear

UP = np.array([0., 1., 0.])
# Half the front, depth behind the rail.
SIZES = {"station": (9.5, 14.), "shrine": (6., 17.), "lookout": (15., 9.), "tofu": (6., 11.), "housea": (6.8, 11.),
         "houseb": (5.8, 11.5), "housec": (6.4, 11.)}
FALL = 9.               # Width of the graded bank around a place.
STRAIGHT = 1/85.        # On a tighter bend the rail would cut through a building's front.
VIEW = 150.             # A lookout sees this far over the trees below it.


@dataclass
class Site:
    """One place. foot: on the collision line. frame: rows along the road, up and away from it. grade: rise per metre
    along the first axis."""
    role: str
    station: float
    sign: int
    foot: np.ndarray
    frame: np.ndarray
    grade: float
    half: float
    depth: float

    def local(self, px, pz):
        """Metres along the front and away from the road. Pure."""
        dx, dz = px-self.foot[0], pz-self.foot[2]
        return dx*self.frame[0, 0]+dz*self.frame[0, 2], dx*self.frame[2, 0]+dz*self.frame[2, 2]

    def at(self, along, out, lift=0.):
        """World position of a point on the place's own plane. Pure."""
        return self.foot+along*self.frame[0]+out*self.frame[2]+(along*self.grade+lift)*UP


def pose(pit, sides, sign, station):
    """Point on the collision line, level frame facing the road and the grade along its first axis. Pure."""
    d = pit.deck.distance
    line = sides[int(sign > 0)]
    foot = np.array([np.interp(station, d, c) for c in line.T])
    a, b = (np.array([np.interp(np.clip(station+s, 0., d[-1]), d, c) for c in line.T]) for s in (-4., 4.))
    run = np.hypot(*(b-a)[::2])
    _, right, _ = pit.deck.frame(np.asarray(float(station)))
    look = songstructures._unit(sign*right*[1., 0., 1.])
    side = np.cross(UP, look)
    return foot, np.stack((side, UP, look)), float((b-a)[1]/run*np.sign(np.dot(side, b-a)))


def bends(pit):
    """Signed curvature per deck row, 1/m. Pure."""
    return songwear.curvature(pit.deck.distance, pit.deck.centre, pit.deck.right)


def horizon(foot, look, ground, extent):
    """Tangent of the highest skyline over the middle of the view from foot along look, -1 at most open.

    extent: (x, z) axes of the ground. Rays end at its rim, behind which only the plain with its towns lies. Pure."""
    x, z = extent
    out = np.geomspace(35., 2200., 40)
    slopes = []
    for turn in (-.42, -.21, 0., .21, .42):
        c, s = np.cos(turn), np.sin(turn)
        px, pz = foot[0]+out*(look[0]*c-look[2]*s), foot[2]+out*(look[0]*s+look[2]*c)
        inside = (px > x[0]) & (px < x[-1]) & (pz > z[0]) & (pz < z[-1])
        # Crowns stand about 20 m above the slopes beyond the cleared view.
        crown = np.where(out > VIEW, 20., 0.)
        slopes.append(((ground(px, pz)+crown-foot[1]-1.5)/out)[inside].max(initial=-1.))
    return float(np.median(slopes))


def _ranges(pit, seed):
    """Wanted places as (role, sides, first and last station), in order of their claim to the ground. Pure."""
    length = pit.deck.distance[-1]
    rng = songorbit._random(seed, "touge/sites")
    if pit.circuit:
        low, high = pit.access_end+40., length-pit.access_end-40.
        village = low+.5*(high-low)
        start = float(pit.station(-40.))
    else:
        low, high = pit.origin+pit.access_end+60., length-songpit.RUNOUT-330.
        village = length-songpit.RUNOUT-20.
        start = pit.origin-40.
    wanted = [("station", (-1,), start-70., start+70.), ("tofu", (-1, 1), village-150., village-20.)]
    for k in range(9):
        role = ("housea", "housec", "houseb")[k % 3]
        wanted.append((role, (1, -1) if k % 2 else (-1, 1), village-270., village+20.))
    if high-low > 300.:
        # A view about every kilometre and a half, a shrine in the forest every two and a half.
        for role, pitch in (("lookout", 1400.), ("shrine", 2500.)):
            cuts = np.linspace(low, high, max(1, round((high-low)/pitch))+1)
            wanted += [(role, (-1, 1), a+.1*(b-a), b-.1*(b-a)) for a, b in zip(cuts[:-1], cuts[1:])]
        wanted.append(("housec", (-1, 1), low+rng.uniform(.2, .4)*(high-low), low+.7*(high-low)))
    return wanted


def start(stand, pit):
    """The Site of the grandstand at the grid. stand: its songstand.Place. Pure."""
    # Its foundation begins with the model's front wall, its floor is level whatever the road does.
    return Site("stand", float(pit.station(0.)), -1, stand.origin, stand.axis, 0., float(stand.high[0]), float(stand.high[2]))


def choose(pit, sides, room, ground, clearance, seed, extent, stand=None):
    """Sites on the raw hillside. ground and clearance sample the terrain at (px, pz); room is the free width behind each
    collision line. extent: see horizon. stand: the songstand.Place of the grandstand, which no other place can give way
    to. Pure."""
    deck = pit.deck
    curve = np.abs(bends(pit))
    result = [start(stand, pit)] if stand else []
    taken = [(site.sign, site.station, site.half) for site in result]
    for role, signs, low, high in _ranges(pit, seed):
        half, depth = SIZES[role]
        best = None
        for sign in signs:
            # Houses line both sides of the street: the other one only where the first has no ground left.
            if best and role.startswith("house"):
                break
            for station in np.arange(max(low, half+4.), min(high, deck.distance[-1]-half-4.), 6.):
                if any(s == sign and abs(station-at) < half+reach+2. for s, at, reach in taken):
                    continue
                rows = abs(deck.distance-station) < half+6.
                if sign > 0 and (pit.width(deck.distance[rows]) > 0.).any() or curve[rows].max() > STRAIGHT:
                    continue
                if room is not None and room[rows, int(sign > 0)].min() < 1.:
                    continue
                foot, frame, grade = pose(pit, sides, sign, station)
                site = Site(role, float(station), sign, foot, frame, grade, half, depth)
                u, v = (g.ravel() for g in np.meshgrid(np.linspace(-half, half, 5), np.linspace(2., depth+4., 4)))
                points = foot+u[:, None]*frame[0]+v[:, None]*frame[2]
                # The nearest road must be this one, or the place would lie on another leg of a hairpin.
                own = np.interp(station, deck.distance, np.linalg.norm(sides[int(sign > 0)]-deck.centre, axis=1))+v
                if (clearance(points[:, 0], points[:, 2]) < own-6.).any():
                    continue
                step = ground(points[:, 0], points[:, 2])-foot[1]-u*grade
                cost = np.abs(step).mean()
                if role == "lookout":
                    skyline = horizon(foot, frame[2], ground, extent)
                    if skyline > -.015:
                        continue
                    # One degree of open valley is worth two metres of digging.
                    cost += 115.*skyline
                elif np.abs(step).max() > 14.:
                    continue
                if best is None or cost < best[0]:
                    best = cost, site
        if best:
            result.append(best[1])
            taken.append((best[1].sign, best[1].station, half))
    return result


def _box(site, x, z, margin):
    """Index slices of the grid around a site's box. Pure."""
    corners = np.array([site.at(a, b) for a in (-site.half-margin, site.half+margin) for b in (-margin, site.depth+margin)])
    i = np.searchsorted(x, [corners[:, 0].min(), corners[:, 0].max()])
    j = np.searchsorted(z, [corners[:, 2].min(), corners[:, 2].max()])
    return slice(max(0, i[0]-1), i[1]+1), slice(max(0, j[0]-1), j[1]+1)


def level(x, z, y, sites, free, lawn):
    """The ground graded to every place, lawn metres below its plane. The grandstand is on stilts: the hill is cut away for it
    and never filled up. free(px, pz): metres clear of the road. Pure."""
    y = y.copy()
    for site in sites:
        i, j = _box(site, x, z, FALL)
        px, pz = np.meshgrid(x[i], z[j])
        u, v = site.local(px, pz)
        off = np.hypot(np.maximum(0., abs(u)-site.half), np.maximum(0., v-site.depth))
        t = np.clip(1.-off/FALL, 0., 1.)
        stand = site.role == "stand"
        weight = t*t*(3.-2.*t)*(v > (0. if stand else 1.))*(free(px.ravel(), pz.ravel()).reshape(px.shape) > 1.)
        change = site.foot[1]+u*site.grade-lawn-y[j, i]
        y[j, i] += weight*(np.minimum(change, 0.) if stand else change)
    return y


def paved(x, z, sites):
    """0 to 1: trodden ground in front of the buildings and on the lookouts. Pure."""
    result = np.zeros((len(z), len(x)))
    for site in sites:
        i, j = _box(site, x, z, 3.)
        u, v = site.local(*np.meshgrid(x[i], z[j]))
        off = np.maximum(abs(u)-site.half, v-site.depth+2.)
        result[j, i] = np.maximum(result[j, i], np.clip(1.-off/3., 0., 1.)*(v > 0.))
    return result


def clear(px, pz, top, sites):
    """Whether a tree whose crown reaches the height top may stand at each point: off the places and out of the lookouts'
    view. Pure."""
    keep = np.ones(len(px), bool)
    for site in sites:
        u, v = site.local(px, pz)
        keep &= (abs(u) > site.half+2.) | (v < 0.) | (v > site.depth+2.)
        if site.role == "lookout":
            keep &= (v < 0.) | (v > VIEW) | (abs(u) > site.half+5.+.5*v) | (top < site.foot[1]+.5)
    return keep
