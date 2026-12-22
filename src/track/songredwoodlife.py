"""Places along Redwood's road: bridges over gorges, clearings in the forest and rest stops.

A place shapes everything around it at once: the ground, its soil, the trees that stay away and the models. All of it lies
behind the collision line or under the road, so nothing here needs a collision of its own. Dimensions in metres."""
from dataclasses import dataclass

import numpy as np

from track import obj_to_kn5, songalpine as mountain, songorbit, songstructures, songtown, songwear

# What a place can be. Every role of a kind has its turn before one returns.
ROLES = {"bridge": ("trestle", "covered", "concrete"), "meadow": ("elk", "pond", "burn"),
         "stop": ("diner", "camp", "gifts", "gas")}
# One place about every 20 to 30 seconds of driving, so that the forest between them stays the rule.
GAP = (750., 1350.)
BED, STOREY, BAY = 6., 6., 8.
# Half the width of the road, shoulder and verge that the bridge models are made for.
NOMINAL = 10.
PAD = (31., 36.)        # Half the length of a rest stop along the road and its depth from the collision line.


@dataclass
class Place:
    """frame: rows along the road, up and away from it. reach: free metres on the left and right of a bridge."""
    kind: str
    role: str
    station: float
    half: float
    sign: int
    centre: np.ndarray
    frame: np.ndarray
    radius: float = 0.
    depth: float = 0.
    fall: float = 0.
    reach: tuple = (0., 0.)
    phase: float = 0.

    def local(self, x, z):
        """Metres along the road and away from the place's centre for points x, z. Pure."""
        dx, dz = x-self.centre[0], z-self.centre[2]
        return dx*self.frame[0, 0]+dz*self.frame[0, 2], dx*self.frame[2, 0]+dz*self.frame[2, 2]


def loudness(analysis, pit):
    """The song's energy, 0 to 1, as a function of the station: the road spends its length evenly on the song. Pure."""
    energy = np.asarray(songorbit.music_curves(analysis)["energy"], float)
    # A phrase counts, not a beat.
    width = max(1, len(energy)//40)
    energy = np.convolve(np.pad(energy, width, mode="edge"), np.ones(2*width+1)/(2*width+1), mode="valid")
    low, high = pit.origin, pit.deck.distance[-1]
    return lambda station: float(np.interp((station-low)/(high-low), np.linspace(0., 1., len(energy)), energy))


def _level(out):
    """Rows along the road, up and out for something that stands upright. Pure."""
    out = songstructures._unit(out*[1., 0., 1.])
    return np.stack((np.cross([0., 1., 0.], out), [0., 1., 0.], out))


def places(pit, left, right, height, seed, loud=None):
    """The places along the driven stretch in road order. Pure.

    height(px, pz): the ground. loud(station): the song's energy there, 0 to 1. Bridges look for the loudest spot nearby."""
    deck, rng = pit.deck, songorbit._random(seed, "redwood/places")
    d, plan = deck.distance, deck.centre[:, ::2]
    curve = abs(songwear.curvature(d, deck.centre, deck.right))
    aprons = pit.width(d) > 0.
    low = (pit.access_end if pit.circuit else pit.origin+pit.access_end)+260.
    high = d[-1]-(pit.access_end if pit.circuit else 0.)-330.

    def others(station, near):
        """Road points that belong to another leg than the one at station."""
        gap = abs(d-station)
        return plan[(np.minimum(gap, d[-1]-gap) if pit.circuit else gap) > near]

    def bridge(at, role, half, depth, phase):
        rows = abs(d-at) < half+30.
        if aprons[rows].any() or curve[rows].max() > 1/210.:
            return None
        centre, across, _ = deck.frame(np.asarray(float(at)))
        frame, rest, reach = _level(across), others(at, half+90.), []
        for sign in (-1, 1):
            line = centre[[0, 2]]+np.arange(20., 261., 10.)[:, None]*sign*frame[2, ::2]
            gap = np.hypot(*(line[:, None]-rest[None]).transpose(2, 0, 1)).min(axis=1) if len(rest) else np.full(len(line), 1e3)
            free = np.arange(20., 261., 10.)[gap < half*.6+34.]
            reach.append(float(free[0]-10.) if len(free) else 260.)
        if min(reach) < 60.:
            return None
        # The creek runs down the hillside that the road crosses.
        a, b = (height(*(centre[[0, 2]]+s*80.*frame[2, ::2])[:, None])[0] for s in (-1, 1))
        fall = float(np.clip((b-a)/160., -.12, .12))
        return Place("bridge", role, float(at), half, 0, centre, frame, depth=depth, fall=fall, reach=tuple(reach), phase=phase)

    def beside(kind, role, at, half, deep, sign):
        rows = abs(d-at) < half+18.
        if (sign > 0 and aprons[rows].any()) or curve[rows].max() > 1/110.:
            return None
        line = (left, right)[int(sign > 0)]
        foot = np.array([np.interp(at, d, c) for c in line.T])
        _, across, _ = deck.frame(np.asarray(float(at)))
        frame = _level(sign*across)
        middle = foot+.5*deep*frame[2]
        # No other leg, and no bend of this one, may cross the ground of the place.
        cover = [middle+a*half*frame[0]+b*.5*deep*frame[2] for a in (-1., -.5, 0., .5, 1.) for b in (-.55, 0., 1.)]
        cover = np.array(cover)[:, ::2]
        edge = np.hypot(*(cover[:, None]-plan[None]).transpose(2, 0, 1))-np.linalg.norm((line-deck.centre)[:, ::2], axis=1)
        if edge.min() < 1.5 or (len(rest := others(at, half+60.)) and
                                np.hypot(*(cover[:, None]-rest[None]).transpose(2, 0, 1)).min() < 38.):
            return None
        far = foot+deep*frame[2]
        rise = (height(far[:1], far[2:])[0]-foot[1])/deep
        if abs(rise) > (.34 if kind == "stop" else .42):
            return None
        fall = float(np.clip(rise, -.02, .02) if kind == "stop" else np.clip(rise, -.13, .13))
        return Place(kind, role, float(at), half, sign, foot, frame, radius=deep, fall=fall, phase=float(rng.uniform(0., 6.28)))

    def fit(kind, station):
        """The place of this kind that suits best within reach of station, or None."""
        # Every variant has its turn before one returns, and none follows itself.
        seen = [p.role for p in result if p.kind == kind]
        rarest = min(map(seen.count, ROLES[kind]))
        role = str(rng.choice([r for r in ROLES[kind] if seen.count(r) == rarest and r not in seen[-1:]]))
        if kind == "bridge":
            half, depth, phase = rng.uniform(40., 66.), rng.uniform(22., 37.), rng.uniform(0., 6.28)
            found = [p for step in np.arange(-280., 281., 20.) if free(station+step, half)
                     and (p := bridge(station+step, role, half, min(depth, .8*half), phase))]
            return max(found, key=lambda p: (loud(p.station) if loud else 0.)-abs(p.station-station)/2000., default=None)
        half, deep = PAD if kind == "stop" else 2*(rng.uniform(52., 88.),)
        first = 1 if rng.random() < .5 else -1
        for step in sorted(np.arange(-280., 281., 20.), key=abs):
            for sign in (first, -first):
                if free(station+step, half) and (p := beside(kind, role, station+step, half, deep*(1. if kind == "stop" else 1.5), sign)):
                    return p
        return None

    def free(at, half):
        return low+half < at < high-half and all(abs(at-p.station) > half+p.half+110. for p in result)
    result, station, order = [], low+rng.uniform(90., 300.), []
    while station < high:
        if not order:
            order = [str(k) for k in rng.permutation(["bridge", "meadow", "stop", "stop"])]
            if result and order[0] == result[-1].kind:
                order = order[1:]+order[:1]
        for kind in dict.fromkeys(order):
            if place := fit(kind, station):
                result.append(place)
                order.remove(kind)
                break
        station += rng.uniform(*GAP)
    return sorted(result, key=lambda p: p.station)


def _channel(p, x, z):
    """A gorge on points x, z: metres from its creek along the road, metres across the road and how far it is cut, 0 to 1."""
    along, away = p.local(x, z)
    bend = 11.*mountain._smooth((abs(away)-24.)/60.)*np.sin(away/43.+p.phase)
    reach = np.where(away < 0, *p.reach)
    return along-bend, away, mountain._smooth((reach-abs(away))/(.32*reach))


def bed(p, away):
    """Height of a gorge's floor away metres to the right of the road. Pure."""
    return p.centre[1]-p.depth+p.fall*away


def shape(items, x, z, y, clearance, seed):
    """The ground y[z, x] with every place's gorge, clearing or terrace cut into it. Pure."""
    y, rng = y.copy(), songorbit._random(seed, "redwood/shape")
    rough = mountain._noise(x, z, 23., rng)-.5
    for p in items:
        size = max(p.half, *p.reach, p.radius)+60.
        i = slice(*np.searchsorted(x, [p.centre[0]-size, p.centre[0]+size]))
        j = slice(*np.searchsorted(z, [p.centre[2]-size, p.centre[2]+size]))
        xx, zz = np.meshgrid(x[i], z[j])
        own, noise, off = y[j, i], rough[j, i], clearance[j, i]
        if p.kind == "bridge":
            along, away, cut = _channel(p, xx, zz)
            t = np.maximum(0., abs(along)-BED)/(p.half-BED)
            # Ledges of harder rock break the walls. They fade out where the wall carries the road's abutment.
            wall = p.depth*(t+.16*np.sin(2.*np.pi*1.5*t)*(t < 1.)*(1.-t))+5.*noise*np.clip(4.*t*(1.-t), 0., 1.)
            y[j, i] = np.where(cut > 0., np.minimum(own, own+cut*(bed(p, away)+wall-own)), own)
            continue
        along, away = p.local(xx, zz)
        if p.kind == "stop":
            inside = np.minimum(p.half-abs(along), p.radius-away)/11.+1.
        else:
            inside = (1.-np.hypot(along/p.half, (away-.5*p.radius)/(.5*p.radius)))*p.half/20.
        share = mountain._smooth(inside)*mountain._smooth((away+1.)/7.)*mountain._smooth(off/7.)
        level = p.centre[1]-.12+p.fall*np.maximum(0., away)
        # The road climbs past a rest stop, whose terrace is level. A clearing follows it.
        if p.kind == "meadow":
            level = level+p.phase/40.*noise*4.+slope(p)*along
        if p.role == "pond":
            level = level-2.1*mountain._smooth(1.35*(1.-np.hypot(along/(.50*p.half), (away-.52*p.radius)/(.27*p.radius))))
        y[j, i] = own+share*(level-own)
    return y


def slope(p):
    """A clearing's own gentle grade along the road. Pure."""
    return .012*np.sin(p.phase)


def soil(items, x, z, weights):
    """The layers' weights (moss, rock, duff, litter) with meadows and trodden ground laid over them. Pure."""
    weights = weights.copy()
    xx, zz = np.meshgrid(x, z)
    for p in items:
        if p.kind == "bridge":
            along, away, cut = _channel(p, xx, zz)
            share, mix = .85*cut*(abs(along) < BED+1.5), (0., 1., 0., 0.)
        elif p.kind == "stop":
            along, away = p.local(xx, zz)
            share = .92*mountain._smooth(np.minimum(p.half-abs(along), np.minimum(away+3., p.radius-away))/7.)
            mix = (.12, 0., .25, .63)
        else:
            along, away = p.local(xx, zz)
            share = mountain._smooth((1.12-np.hypot(along/p.half, (away-.5*p.radius)/(.5*p.radius)))/.2)*(away > -4.)
            mix = (.38, 0., .62, 0.) if p.role == "burn" else (1., 0., 0., 0.)
        weights = weights*(1.-share)+np.array(mix)[:, None, None]*share
    return weights


def blocked(items, px, pz, margin=0.):
    """Whether something with a root of margin metres at px, pz would stand in a place. Pure."""
    result = np.zeros(len(px), bool)
    for p in items:
        if p.kind == "bridge":
            along, away, cut = _channel(p, px, pz)
            # Clear of the creek all along it and of the bridge's spreading feet beside the road.
            result |= (cut > .05) & (abs(along) < BED+2.+margin)
            result |= (abs(along) < p.half+6.) & (abs(away) < 1.45*NOMINAL+p.depth/7.+margin)
            continue
        along, away = p.local(px, pz)
        if p.kind == "stop":
            result |= (abs(along) < p.half+margin) & (away > -2.) & (away < p.radius+margin)
        else:
            result |= np.hypot(along/(p.half+margin), (away-.5*p.radius)/(.5*p.radius+margin)) < .97
    return result


def spans(items, distance):
    """Rows of the road that a bridge carries, where no retaining wall stands. Pure."""
    result = np.zeros(len(distance), bool)
    for p in items:
        if p.kind == "bridge":
            result |= abs(distance-p.station) < p.half-1.
    return result


def water(items, material):
    """The creeks under the bridges and the ponds as KN5 meshes. Pure."""
    nodes = []
    for p in items:
        if p.kind == "bridge":
            away = np.arange(-.84*p.reach[0], .84*p.reach[1], 6.)
            bend = 11.*mountain._smooth((abs(away)-24.)/60.)*np.sin(away/43.+p.phase)
            rows = p.centre+(bend[:, None]+[[-1., 1.]]*len(away)*np.array(BED+2.5))[..., None]*p.frame[0]+away[:, None, None]*p.frame[2]
            rows[..., 1] = bed(p, away)[:, None]+.42
            points = rows.reshape(-1, 3)
            faces = (2*np.arange(len(away)-1)[:, None, None]+[[0, 1, 2], [1, 3, 2]]).reshape(-1, 3)
            uv = np.column_stack((np.tile([0., 1.4], len(away)), away.repeat(2)/12.))
        elif p.role == "pond":
            t = np.linspace(0., 2.*np.pi, 49)[:-1]
            rim = p.centre+(.47*p.half*np.cos(t))[:, None]*p.frame[0]+(.52*p.radius+.25*p.radius*np.sin(t))[:, None]*p.frame[2]
            points = np.vstack((rim.mean(axis=0), rim))
            points[:, 1] = p.centre[1]-.95+.52*p.fall*p.radius
            k = np.arange(48)
            faces, uv = np.column_stack((0*k, 1+k, 1+(k+1) % 48)), points[:, [0, 2]]/12.
        else:
            continue
        a, b, c = points[faces[0]]
        faces = faces if np.cross(b-a, c-a)[1] > 0 else faces[:, ::-1]
        nodes += obj_to_kn5.mesh_nodes(f"nocol_redwood_water_{p.station:.0f}", material, True, points, uv, faces)
    return nodes


# ---------------------------------------------------------------- models

def _stretch(rows, role, a, b, side, size=(1., 1.)):
    """A model one metre long along its x laid from a to b. side: the direction its z should point to."""
    along = b-a
    axis = songstructures._unit(along)
    out = songstructures._unit(side-(side @ axis)*axis)
    songtown.put(rows, role, a, np.stack((along, np.cross(out, axis)*size[0], out*size[1])))


def _bridge(p, deck, reach, ground, rows):
    """The bridge's deck pieces in bays of BAY metres and what carries them down to ground(px, pz)."""
    count = int(np.ceil(2.*p.half/BAY))
    stations = p.station-.5*count*BAY+BAY*np.arange(count+1)
    joints = []
    for s in stations:
        centre, across, _ = deck.frame(np.asarray(float(s)))
        joints.append((centre, across, float(np.interp(s, deck.distance, reach))/NOMINAL))
    concrete = p.role == "concrete"
    for (a, right, wide), (b, _, _) in zip(joints, joints[1:]):
        along = (b-a)/BAY
        right = songstructures._unit(right-(right @ songstructures._unit(along))*songstructures._unit(along))
        frame = np.stack((along, np.cross(right, songstructures._unit(along)), right*wide))
        songtown.put(rows, "spanstone" if concrete else "span", .5*(a+b), frame)
        if p.role == "covered":
            songtown.put(rows, "cover", .5*(a+b), frame)
    if p.role == "covered":
        for (centre, right, wide), sign in ((joints[0], -1), (joints[-1], 1)):
            look = _level(right)
            # The sign faces whoever arrives.
            songtown.put(rows, "portal", centre, np.stack((sign*look[0], look[1], sign*look[2]*wide)))
    foot = np.array([ground(c[:1], c[2:])[0] for c, _, _ in joints])
    if concrete:
        # An arch from wall to wall, columns between it and the deck.
        t = np.linspace(-1., 1., count+1)
        crown = np.array([c[1] for c, _, _ in joints])-2.2
        rise = max(6., min(.86*p.depth, crown.min()-foot.min()-3.))
        for sign in (-1, 1):
            rib = np.array([c+sign*.66*NOMINAL*w*songstructures._unit(r*[1., 0., 1.]) for c, r, w in joints])
            level = crown-rise*t**2
            line = np.column_stack((rib[:, 0], level, rib[:, 2]))
            for k in range(count):
                _stretch(rows, "rib", line[k], line[k+1], joints[k][1])
            for k in range(count+1):
                top = np.array([rib[k, 0], joints[k][0][1]-1., rib[k, 2]])
                base = top*[1., 0., 1.]+[0., max(level[k], foot[k]-1.), 0.]
                if top[1]-base[1] > 1.4:
                    _stretch(rows, "column", base, top, joints[k][1])
        return
    for k, (centre, right, wide) in enumerate(joints):
        look = _level(right)
        drop = centre[1]-foot[k]-1.
        for storey in range(int(np.ceil((drop+1.)/STOREY)) if drop > .8 else 0):
            frame = look*[[1.], [1.], [wide]]
            songtown.put(rows, f"bent{min(storey, 6)}", centre-[0., 1.+STOREY*storey, 0.], frame)


def _turned(p, angle, scale=1.):
    """The place's frame turned by angle: at 0 a model's front looks at the road. Pure."""
    c, s = np.cos(angle), np.sin(angle)
    return np.stack((c*p.frame[0]+s*p.frame[2], p.frame[1], c*p.frame[2]-s*p.frame[0]))*scale


# Models of a rest stop: metres along the road and from the collision line, and the turn in degrees.
STOPS = {"diner": (("diner", 3., 19., 0.), ("neon", -16., 4.5, 0.), ("pickup", -9., 9.5, 78.), ("camper", 21., 9., 96.),
                   ("table", -19., 15., 20.), ("table", -23., 21., -35.), ("bin", -13.5, 15., 0.)),
         "camp": (("camper", -19., 20., 12.), ("tenta", -5., 24., -14.), ("tentb", 8., 26., 24.), ("tentc", 20., 21., -30.),
                  ("fire", 4., 15., 0.), ("fire", -12., 14.5, 40.), ("table", 11., 13.5, 65.), ("table", -20., 11., -10.),
                  ("woodpile", -2., 12., 8.), ("pickup", 22., 9., 104.), ("signcamp", -27., 3.4, -12.)),
         "gifts": (("shop", 4., 20., 0.), ("giant", -13., 9., 0.), ("bear", -5., 8.5, 10.), ("bear", 0., 7.5, -15.),
                   ("bear", 13., 8.5, 25.), ("eagle", 7.5, 7.5, 0.), ("signgifts", 21., 4., 10.), ("table", -23., 17., 40.),
                   ("pickup", 23., 13., 82.)),
         "gas": (("station", 2., 22., 0.), ("canopy", 0., 10.5, 0.), ("pump", -3.4, 10.5, 0.), ("pump", 3.4, 10.5, 0.),
                 ("pole", -17., 4.5, 0.), ("pickup", 14., 11., 86.), ("camper", -20., 18., 80.), ("woodpile", 13., 21., 0.))}


def _stop(p, ground, rng, rows):
    """A rest stop's models, the whole layout mirrored on every second one."""
    flip = 1. if rng.random() < .5 else -1.
    for role, along, away, turn in STOPS[p.role]:
        along, away = flip*along+rng.uniform(-.7, .7), away+rng.uniform(-.4, .4)
        foot = p.centre+along*p.frame[0]+away*p.frame[2]
        foot[1] = ground(foot[:1], foot[2:])[0]
        songtown.put(rows, role, foot, _turned(p, np.radians(flip*turn)))


def _meadow(p, ground, rng, rows):
    """A clearing's sign and whoever lives in it: elk, burnt trunks or the reeds around a pond."""
    def put(role, along, away, angle, scale=1.):
        foot = p.centre+along*p.frame[0]+away*p.frame[2]
        foot[1] = ground(foot[:1], foot[2:])[0]-.03
        songtown.put(rows, role, foot, _turned(p, angle, scale))
    put({"elk": "signelk", "pond": "signpond", "burn": "signburn"}[p.role], rng.choice((-.62, .62))*p.half, .27*p.radius, 0.)

    def scatter(count, room, low=.16, high=.84):
        """Up to count spots in the clearing, room metres apart."""
        spots = []
        for _ in range(count*12):
            a, r = rng.uniform(0., 2.*np.pi), rng.uniform(0., 1.)**.5
            along, away = .8*p.half*r*np.cos(a), p.radius*(.5+.5*(high-low)*r*np.sin(a))
            if p.role == "pond" and np.hypot(along/(.56*p.half), (away-.52*p.radius)/(.31*p.radius)) < 1.:
                continue
            if len(spots) < count and all(np.hypot(along-u, away-v) > room for u, v in spots):
                spots.append((along, away))
        return spots
    if p.role == "burn":
        for along, away in scatter(int(rng.integers(13, 22)), 7.):
            put(str(rng.choice(("snaga", "snagb", "snagc"))), along, away, rng.uniform(0., 6.28), rng.uniform(.7, 1.25))
        return
    if p.role == "pond":
        t = rng.uniform(0., 6.28)
        for k in range(26):
            a = t+k*.2417+rng.uniform(-.09, .09)
            if k % 9 > 5:
                continue
            put("reeds", .50*p.half*np.cos(a), p.radius*(.52+.275*np.sin(a)), a, rng.uniform(.8, 1.3))
    # A herd keeps together and grazes in much the same direction. One or two bulls stand at its edge.
    heading, herd = rng.uniform(0., 6.28), scatter(int(rng.integers(7, 13) if p.role == "elk" else rng.integers(2, 5)), 4.2, .2, .62)
    for k, (along, away) in enumerate(herd):
        bull = k < 1+(len(herd) > 9)
        role = str(rng.choice(("bullstand", "bullgraze"))) if bull else str(rng.choice(("elkgraze", "elkstand", "elklie"), p=(.5, .28, .22)))
        put(role, along, away, heading+rng.normal(0., .7), rng.uniform(.9, 1.08))


def models(items, pit, left, right, height, seed):
    """Every place's models as library rows. height(px, pz): the finished ground. Pure."""
    deck, rows = pit.deck, []
    # The wider side counts, so that both rails stand on the bridge.
    reach = np.maximum(*(np.linalg.norm(line-deck.centre, axis=1) for line in (left, right)))
    for p in items:
        rng = songorbit._random(seed, f"redwood/place/{p.station:.0f}")
        if p.kind == "bridge":
            _bridge(p, deck, reach, height, rows)
        else:
            (_stop if p.kind == "stop" else _meadow)(p, height, rng, rows)
    return rows
