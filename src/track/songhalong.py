"""The villages and roadside of Ha Long. Positions are in AC metres with +Y up, model fronts facing local -Z.

Streets of narrow painted houses and old merchant halls stand on level plots behind a raised pavement, with lanterns
strung across. Between the villages lie stalls, shrines, power lines and rice fields with huts and buffalo. The bay with
its towers and boats is songhalongbay's, the ground songkarst's.
"""

import numpy as np

from scenery import lamps
from track import (obj_to_kn5, songalpine, songalpinepit, songhalongbay, songhalongkit, songjet, songkarst, songlamps, songlandscape, songmorocco,
                   songorbit, songpit, songpostes, songpresets, songrails, songrooms, songscenery, songstructures, songtown)
from track import songbuild

UP = songtown.UP
CONFIG = lamps.CONDITIONS + """[CONDITION_40]
; By day a tunnel needs far more light than at night, when the eyes have opened.
NAME = HALONG_DAY
INPUT = SUN
LUT = (|0=1|84=1|91=0|180=0)
LAG = 0.97
""" + songkarst.CONFIG + songlamps.workshop_config("halong") + """
[INCLUDE: common/materials_track.ini]

[Material_Water]
Materials = halong_water
Type = SEA
UseRecommendedTextures = 1

[MATERIAL_ADJUSTMENT_...]
MATERIALS = halong_glow
KEY_0 = ksEmissive
VALUE_0 = 1.5, 0.92, 0.42, 1
VALUE_0_OFF = 0, 0, 0
CONDITION = NIGHT_SMOOTH
""" + lamps.config(["halong_lantern_core"], include=False, colour="1, 0.55, 0.24", range_m=16, spot=170, intensity=4) + """
; Inside a mountain the floodlights burn all day: no NIGHT_SMOOTH.
[LIGHT_SERIES_...]
DESCRIPTION = rock tunnel floodlights
MATERIALS = halong_tunnel_lens
CLUSTER_THRESHOLD = 1
OFFSET = 0, -0.1, 0
DIRECTION = 0, -1, 0
COLOR = 1, 0.86, 0.62, 3
SPOT = 176
SPOT_SHARPNESS = 0.2
RANGE = 30
RANGE_GRADIENT_OFFSET = 0.3
FADE_AT = 420
FADE_SMOOTH = 60
SPECULAR_MULT = 0.6
SHADOWS = 0

[LIGHT_SERIES_...]
DESCRIPTION = rock tunnel floodlights by day
MATERIALS = halong_tunnel_lens
CLUSTER_THRESHOLD = 1
OFFSET = 0, -0.1, 0
DIRECTION = 0, -1, 0
COLOR = 1, 0.86, 0.62, 26
SPOT = 176
SPOT_SHARPNESS = 0.2
RANGE = 30
RANGE_GRADIENT_OFFSET = 0.3
FADE_AT = 420
FADE_SMOOTH = 60
SPECULAR_MULT = 0.6
SHADOWS = 0
CONDITION = HALONG_DAY

[LIGHT_SERIES_...]
DESCRIPTION = rock tunnel vault by day
MATERIALS = halong_tunnel_lens
CLUSTER_THRESHOLD = 1
OFFSET = 0, -5, 0
DIRECTION = 0, 1, 0
COLOR = 1, 0.80, 0.56, 6
SPOT = 170
SPOT_SHARPNESS = 0.1
RANGE = 17
RANGE_GRADIENT_OFFSET = 0.3
FADE_AT = 300
FADE_SMOOTH = 60
SPECULAR_MULT = 0
SHADOWS = 0
CONDITION = HALONG_DAY

; What the bright road throws back at the vault and the lanterns.
[LIGHT_SERIES_...]
DESCRIPTION = rock tunnel vault
MATERIALS = halong_tunnel_lens
CLUSTER_THRESHOLD = 1
OFFSET = 0, -5, 0
DIRECTION = 0, 1, 0
COLOR = 1, 0.80, 0.56, 0.8
SPOT = 170
SPOT_SHARPNESS = 0.1
RANGE = 17
RANGE_GRADIENT_OFFSET = 0.3
FADE_AT = 300
FADE_SMOOTH = 60
SPECULAR_MULT = 0
SHADOWS = 0
"""
# Street fronts by their model, and the two that stand on piles where the ground falls away behind the pavement.
TUBES = ("tube1", "tube2", "tube3", "tube4", "tube5", "tube6")
HALLS = ("merchant1", "merchant2", "merchant3", "merchant4")
STILTS = ("stilt1", "stilt2")
STALLS = ("stall1", "stall2", "stall3", "stall4")
# Depth in metres of the hidden plinth under a house, and of the piles under a stilt house.
PLINTH, PILES = 2.1, 4.6

# Height of the stone kerb along the open road, and metres between the painted posts on it. A full parapet would hide the
# bay from a driver's eye 1.1 m above the asphalt.
KERB, POSTS = .34, 5.
# Height in metres of the floodlights over the road in a tunnel: clear of any lorry, under the vault at 5.4 m aside.
LAMP_HEIGHT = 6.9
# Metres of grass between the shoulder and the parapet on the open road: the sea starts right behind it.
VERGE = 3.2

quarters, pavement = songmorocco.quarters, songmorocco.pavement


def runoff(pit, field, zones):
    """Verge width per row and side in metres: VERGE, less in the villages, the full field where the pit needs it. Pure."""
    width = songmorocco.runoff(pit, field, zones)
    # Beside the pit field_edges spends the right-hand field on the apron. Ease back over its taper.
    apron = pit.width(pit.deck.distance)/23.5
    narrow = np.minimum(width, VERGE)
    narrow[:, 1] += apron*(width[:, 1]-narrow[:, 1])
    return narrow


class Streets(songmorocco.Plots):
    """Building sites free of the road, the pit, the towers and each other. homes: (role, x, y, z, radius). kit: whose models."""

    def __init__(self, pit, sides, plan, discs, kit=songhalongkit.KIT):
        super().__init__(pit, sides, plan)
        self.kit = kit
        self.homes, self.pit, self.sides = [], pit, sides
        self.level, self.rice, self.clearance = plan["sea"], plan["rice"], plan["terrain"][3]
        for x, z, radius, _ in discs:
            # A plot looks one 64 m bucket around itself. Enter wide towers in each bucket they touch.
            for i in range(int((x-radius)//64), int((x+radius)//64)+1):
                for j in range(int((z-radius)//64), int((z+radius)//64)+1):
                    self.occupied.setdefault((i, j), []).append((x, z, radius))

    def ground(self, x, z):
        """Height of the finished terrain. Pure."""
        return songkarst.height(self.grid, x, z)

    def reserve(self, role, spots, y):
        """Take the circles (x, z, radius) that a model covers."""
        for x, z, radius in spots:
            self.occupied.setdefault((int(x//64), int(z//64)), []).append((x, z, radius))
            self.plots.append((x, z, radius))
            self.homes.append((role, x, y, z, radius))

    def stand(self, role, foot, frame, scale=1., *, plinth=PLINTH, floor=None, squeeze=.9):
        """Put a model on a free site. floor: its height, else that of the highest ground under it. The ground may not
        fall more than plinth below. Returns whether it stands."""
        lo, hi = self.kit.size(role)
        width, depth = (hi-lo)[0]*scale, (hi[2]-max(lo[2], -.6))*scale
        radius = min(width, depth)/2.
        # Circles in a row along the longer side.
        n = int(np.ceil(max(width, depth)/min(width, depth)-.05))
        t = (np.arange(n)+.5)/n-.5
        local = np.zeros((n, 3))
        local[:, 0 if width > depth else 2] = t*max(width, depth)
        local[:, 2] += (hi[2]+max(lo[2], -.6))*scale/2.
        spots = foot+local @ frame
        if not all(self.room(p, radius*squeeze) for p in spots):
            return False
        corners = foot+np.array([[x, 0., z] for x in (-width/2., 0., width/2.) for z in (0., depth/2., depth)]) @ frame
        h = self.ground(corners[:, 0], corners[:, 2])
        y = h.max()+.06 if floor is None else floor
        if y-h.min() > plinth*scale or h.max() > y+.5 or h.min() < self.level+(-2.5 if role in STILTS else .4):
            return False
        songtown.put(self.rows, role, [foot[0], y, foot[2]], frame, scale)
        self.reserve(role, [(p[0], p[2], radius*squeeze) for p in spots], y)
        return True


def _deal(names, rng):
    """Endless names, shuffled so that none returns within the next few. Pure given rng."""
    recent = []
    while True:
        choice = [n for n in names if n not in recent]
        name = choice[rng.integers(len(choice))]
        recent = (recent+[name])[-max(1, len(names)//2):]
        yield name


class Kerb:
    """The outer edge of one side of the road by metres along it, with the pavement behind."""

    def __init__(self, pit, rim, sign, zones, plan):
        d = pit.deck.distance
        self.d, self.rim, self.sign, self.pit = d, rim, sign, pit
        self.walk = songmorocco.pavement(d, zones, plan.get("room", songscenery.FIELD))[:, int(sign > 0)]
        self.run = np.r_[0., np.linalg.norm(np.diff(rim, axis=0), axis=1).cumsum()]

    def at(self, run):
        """(Point on the collision line, axes facing the road, pavement width, deck station) at run metres. Pure."""
        s = np.interp(run, self.run, self.d)
        point = np.array([np.interp(run, self.run, c) for c in self.rim.T])
        _, right, _ = self.pit.deck.frame(s)
        return point, songtown.basis(self.sign*right), np.interp(s, self.d, self.walk), s


def _street(streets, kerb, zone, rng, lamps_out):
    """One side of a village street: runs of house fronts with gaps where the bay shows, stalls and lamps in them."""
    a, b = np.interp(zone, kerb.d, kerb.run)
    tubes, halls, stalls, piles = (_deal(n, rng) for n in (TUBES, HALLS, STALLS, STILTS))
    at, block = a+6., rng.integers(4, 8)
    market = True
    while at < b-4.:
        if block == 0:
            # The gap: a market canopy or two stalls in front of the water.
            point, frame, walk, _ = kerb.at(at+6.)
            foot = point+(walk+.7)*frame[2]
            floor = point[1]+.22
            if market and streets.stand("market", foot, frame, floor=floor, plinth=.9):
                market = False
            else:
                for shift in (-2.4, 2.4):
                    p = point+(walk+.5)*frame[2]+shift*frame[0]
                    streets.stand(next(stalls), p, frame, floor=floor, plinth=.75)
            at += 13.
            block = rng.integers(3, 8)
            continue
        role = next(halls) if rng.random() < .36 else next(tubes)
        for role in (role, next(tubes), next(piles)):
            lo, hi = streets.kit.size(role)
            width = hi[0]-lo[0]
            point, frame, walk, _ = kerb.at(at+width/2.)
            stilt = role in STILTS
            foot = point+(walk+rng.uniform(.05, .4)+(2.2 if stilt else 0.))*frame[2]
            floor = point[1]+(.0 if stilt else .27)
            if streets.stand(role, foot, frame, floor=floor, plinth=PILES if stilt else PLINTH, squeeze=.86):
                at += width+rng.uniform(-.05, .22)
                block -= 1
                break
        else:
            at += 3.5
    for run in np.arange(a+9.+7.*(kerb.sign > 0), b-5., 24.):
        point, frame, walk, _ = kerb.at(run)
        foot = point+.80*frame[2]+.24*UP
        songtown.put(streets.rows, "lamp", foot, frame)
        lamps_out.append(foot+2.6*UP-1.25*frame[2])


def _garlands(streets, pit, sides, zone):
    """Strings of lanterns over the street between two masts on the pavements, four metres behind the parapets and clear of
    the house fronts. Where another road or a plot leaves no room for a mast, no string hangs. A kit without a mast hangs them all."""
    deck = pit.deck
    for s in np.arange(zone[0]+16., zone[1]-10., 32.):
        i = int(np.searchsorted(deck.distance, s))
        left, right = (r[i] for r in sides)
        if songkarst.straightness(deck, s) > 6.:
            continue
        a, b = left+4.*songstructures._unit(left-right), right+4.*songstructures._unit(right-left)
        middle, span = (a+b)/2., np.linalg.norm((b-a)[[0, 2]])
        frame = songtown.basis(np.cross((b-a), UP))
        if span/18. > 1.7:
            continue
        scale = max(1., span/18.)
        foot = middle+(max(a[1], b[1])-middle[1]+.4)*UP
        ends = foot+scale*np.array([[-9., 6.6, 0.], [9., 6.6, 0.]]) @ frame
        masts = "mast" in streets.kit.models()
        if masts and not all(streets.room(p, .15) for p in ends):
            continue
        songtown.put(streets.rows, "garland", foot, frame, scale)
        if not masts:
            continue
        for p, ground in zip(ends, (a[1], b[1]) if (a-b) @ frame[0] < 0. else (b[1], a[1])):
            # A mast is 10.4 m long below the wire and stands at least one metre deep.
            songtown.put(streets.rows, "mast", p, frame, max(1., (p[1]-ground+1.)/10.4))
            streets.reserve("mast", [(p[0], p[2], .15)], ground)


def _tunnel_lights(streets, stations):
    """Floodlights in two rows under the roof of every rock tunnel, with strings of lanterns between them. Returns the
    corners of the lenses, (n, 4, 3)."""
    lenses, deck, reach = [], streets.pit.deck, songhalongbay.Road(streets.pit, streets.sides).reach
    # A trough of glass: its two long sides show the driver a glowing bar, its floor lights the road.
    a, b = np.array([[-.42, -.01, -.15], [.42, -.01, -.15]]), np.array([[-.42, -.12, -.09], [.42, -.12, -.09]])
    c, d = b*[1., 1., -1.], a*[1., 1., -1.]
    lens = np.array([[p[0], p[1], q[1], q[0]] for p, q in ((a, b), (b, c), (c, d))])
    lens = np.concatenate((lens, lens[:, ::-1]))
    for s in stations:
        rows = abs(deck.distance-s) < songkarst.TUNNEL+4.
        wide = max(1., (reach[rows].max()+2.5)/songhalongkit.BORE)
        for k, along in enumerate(np.arange(-songkarst.TUNNEL+7., songkarst.TUNNEL-5., 12.)):
            centre, right, _ = deck.frame(s+along)
            frame = songtown.basis(np.cross(right, UP))
            for x in (-5.4, 5.4):
                foot = centre+wide*x*frame[0]+LAMP_HEIGHT*UP
                songtown.put(streets.rows, "tunnellamp", foot, frame)
                lenses += list(foot+lens @ frame)
            if k % 2:
                # The garland is 18 m long. Its ends disappear in the rock 8 m above the road.
                songtown.put(streets.rows, "garland", centre+6.*np.cross(right, UP), frame, 1.3*wide)
    return np.array(lenses).reshape(-1, 4, 3)


def _behind(streets, pit, sides, zones, rng):
    """Pagodas, temples and lanes of houses on the land behind the streets and along the open road."""
    deck, holy = pit.deck, songhalongbay._cycle(("pagoda", "temple"), rng)
    tubes, halls, piles = (_deal(n, rng) for n in (TUBES, HALLS, STILTS))

    def sites(s, low, high, n):
        for out in np.linspace(low, high, n):
            for sign in rng.permutation((-1., 1.)):
                centre, right, _ = deck.frame(s)
                i = int(np.searchsorted(deck.distance, s).clip(0, len(deck.distance)-1))
                rim = np.linalg.norm(sides[int(sign > 0)][i]-centre)
                yield centre+sign*(rim+out)*right, songtown.basis(sign*right)
    # A pagoda or a temple at each end of a village, then about every 700 m.
    wanted = [t for a, b in zones for t in (a-40., b+45.)]+list(np.arange(pit.origin+380., deck.distance[-1]-200., 640.))
    for s in wanted:
        s = float(np.clip(s, 5., deck.distance[-1]-5.))
        songbuild.checkpoint()
        role = next(holy)
        for shift in (0., 45., -45., 90., -90., 140.):
            t = float(np.clip(s+shift, 5., deck.distance[-1]-5.))
            hit = next(((p, f) for p, f in sites(t, 5., 80., 16) if streets.stand(role, p, f, plinth=2.4)), None)
            if hit:
                p, frame = hit
                # Its gate towards the road, where there is room for one.
                streets.stand("gate", p-7.*frame[2], frame, plinth=2.2)
                break
    # Hamlets: loose groups of houses on the flat land behind.
    for s in np.arange(60., deck.distance[-1], 46.):
        for p, frame in sites(float(s), 26., 95., 6):
            if rng.random() < .42:
                role = next(piles) if rng.random() < .45 else next(halls) if rng.random() < .4 else next(tubes)
                turn = songtown.basis(frame[2]+rng.normal(size=3)*[.25, 0., .25])
                if streets.stand(role, p+rng.normal(size=3)*[4., 0., 4.], turn, plinth=PILES if role in STILTS else PLINTH):
                    break


def _fields(streets, rng):
    """Life in the rice: buffalo in small herds, field huts, scarecrows and stooks of straw."""
    x, z, _ = streets.grid
    viable = np.flatnonzero((streets.rice.ravel() > .7) & (streets.clearance.ravel() < 170.))
    if not len(viable):
        return
    area = len(viable)*(x[1]-x[0])*(z[1]-z[0])
    for role, every, scale in (("fieldhut", 5200., 1.), ("haystack", 2600., 1.), ("scarecrow", 3000., 1.), ("herd", 6000., 1.)):
        for cell in rng.choice(viable, min(len(viable), 1+int(area/every))):
            j, i = np.unravel_index(cell, streets.rice.shape)
            p, frame = np.array([x[i], 0., z[j]]), songhalongbay._turned(rng.uniform(0., 2.*np.pi))
            if role != "herd":
                streets.stand(role, p, frame, scale*rng.uniform(.85, 1.15), plinth=1.)
                continue
            for k in range(rng.integers(1, 5)):
                q = p+[rng.uniform(-7., 7.), 0., rng.uniform(-7., 7.)]
                if streets.room(q, 1.7):
                    # Loose: the first animals up and down the coast show each pose.
                    pose = songhalongkit.BUFFALO[(k+int(cell)) % 3]
                    # A lying one wallows, so its two metres of belly show no gap where the field slopes.
                    q[1] = streets.ground(q[0], q[2])-(.18 if pose == "buffalolie" else .03)
                    songtown.put(streets.rows, pose, q, songhalongbay._turned(rng.uniform(0., 2.*np.pi)), rng.uniform(.8, 1.08))
                    streets.reserve(pose, [(q[0], q[2], 1.5)], q[1])


def _wayside(streets, pit, sides, zones, plan, rng, plants):
    """Between the villages: stalls, shrines, kilometre stones, fences and thickets of bamboo behind the parapet."""
    stalls = _deal(STALLS, rng)
    for sign, rim in zip((-1, 1), sides):
        kerb = Kerb(pit, rim, sign, zones, plan)
        for run in np.arange(20.+40.*(sign > 0), kerb.run[-1], 7.):
            point, frame, _, s = kerb.at(run)
            if not songkarst.open_road(pit, zones+plan["bores"], s, 12.):
                continue
            roll = rng.random()
            # Where the bay lies right behind the kerb, nothing tall may stand in front of it.
            out = point+np.array([14., 30., 50.])[:, None]*frame[2]
            view = np.mean(streets.ground(out[:, 0], out[:, 2]) < streets.level+1.2) > .4
            if view and roll < .56 and run % 210. >= 7.:
                continue
            place = point+(1.3+rng.uniform(0., .8))*frame[2]
            if run % 210. < 7.:
                streets.stand(next(stalls), place+.8*frame[2], frame, plinth=.75)
            elif run % 500. < 7.:
                streets.stand("shrine", place+.6*frame[2], frame, plinth=.7)
            elif run % 250. < 7. and sign > 0:
                streets.stand("milestone", point+.75*frame[2], frame, plinth=.3)
            elif roll < .10:
                streets.stand("fence", place, frame, plinth=.6)
            elif roll < .62:
                name, low, high, out = (("halong_bamboo", 7.5, 13., 5.) if roll < .24 else ("rio_banana", 2.8, 5., 2.9) if roll < .36
                                        else ("halong_fan", 3., 6.5, 3.4) if roll < .46 else ("halong_bush", 1.4, 2.8, 2.))
                p = point+(out+rng.uniform(0., 7.))*frame[2]
                h = streets.ground(p[0], p[2])
                if streets.room(p, 1.6) and h > streets.level+.7:
                    p[1] = h-.12
                    plants.append(songkarst.plant(name, p, rng.uniform(low, high), rng))


def _line(streets, pit, sides, zones, plan):
    """A row of power poles along the left with sagging cables: rows, and wires for songpostes.bundles."""
    kerb = Kerb(pit, sides[0], -1, zones, plan)
    arms, wires = [], []
    for run in np.arange(14., kerb.run[-1]-10., 36.):
        point, frame, walk, s = kerb.at(run)
        inside = any(a-4. < s < b+4. for a, b in zones)
        foot = point+(.62 if inside else 1.05)*frame[2]
        ground = streets.ground(foot[0], foot[2])
        foot[1] = point[1]+.24 if inside else ground
        free = all((foot[0]-u)**2+(foot[2]-v)**2 > (r+.3)**2 for u, v, r in streets.occupied.get(streets.cell(foot), ()))
        if not free or point[1]-ground > 1.9 and not inside:
            arms.append(None)
            continue
        songtown.put(streets.rows, "pole", foot, frame)
        arms.append([foot+np.array([x, y, 0.]) @ frame for y in (8.02, 7.32) for x in (-.75, -.35, .35, .75)])
    for k, (a, b) in enumerate(zip(arms, arms[1:])):
        if a and b:
            wires += [(p, q, .55+.12*((3*k+j) % 5), .013+.004*(j % 2)) for j, (p, q) in enumerate(zip(a, b)) if j != 5]
    return wires


def _piers(streets, pit, zones, rng):
    """Timber piers from the beach into the water, two off each village."""
    deck = pit.deck
    for a, b in zones:
        for s in (a+.3*(b-a), a+.72*(b-a)):
            for sign in rng.permutation((-1., 1.)):
                centre, right, _ = deck.frame(s)
                out = np.arange(24., 170., 1.5)
                p = centre+sign*out[:, None]*right
                wet = np.flatnonzero(streets.ground(p[:, 0], p[:, 2]) < streets.level-.35)
                if len(wet) and wet[0] > 0:
                    foot = np.array([p[wet[0]-1, 0], streets.level, p[wet[0]-1, 2]])
                    if streets.room(foot+7.*sign*right, 4.):
                        # The pier runs to local -Z, so the model looks back at the land.
                        songtown.put(streets.rows, "pier", foot, songtown.basis(-sign*right))
                        streets.reserve("pier", [(foot[0]+5.*sign*right[0], foot[2]+5.*sign*right[2], 4.5)], foot[1])
                        break


def garages(pit):
    """Twenty open workshops three metres behind the pit boxes on the banked apron. Pure."""
    rows = []
    for k, (origin, frame) in enumerate(songlamps.bays(pit)):
        songtown.put(rows, "garage1" if k//2 % 2 else "garage2", origin-3.6*frame[2], frame)
    return rows


def settle(pit, sides, zones, plan, seed, discs=None):
    """Everything built by people, boats included, as a Streets with the library rows, plus its lamps, wires and plants."""
    if discs is None:
        _, discs = songhalongbay.towers(pit, sides, zones, plan, seed)
    rng = songorbit._random(seed, "halong/villages")
    streets = Streets(pit, sides, plan, discs)
    streets.lamps, streets.plants = [], []
    streets.tunnel_lamps = _tunnel_lights(streets, plan["tunnels"])
    for zone in zones:
        for sign, rim in zip((-1, 1), sides):
            songbuild.checkpoint()
            _street(streets, Kerb(pit, rim, sign, zones, plan), zone, rng, streets.lamps)
        _garlands(streets, pit, sides, zone)
    _behind(streets, pit, sides, zones, rng)
    streets.wires = _line(streets, pit, sides, zones, plan)
    _wayside(streets, pit, sides, zones, plan, rng, streets.plants)
    _fields(streets, rng)
    _piers(streets, pit, zones, rng)
    streets.rows.extend(garages(pit))
    piers = [(x, z, r, 0.) for role, x, _, z, r in streets.homes if role == "pier"]
    streets.rows.extend(songhalongbay.fleet(pit, sides, zones, plan, seed, discs+piers))
    return streets


def _cores(points, material, world="halong"):
    """Small glowing hearts inside the lowest lantern of each street lamp, the sources of its light at night. Pure."""
    if not points:
        return []
    ring = np.array([[1., 0., 0.], [0., 0., 1.], [-1., 0., 0.], [0., 0., -1.], [0., 1., 0.], [0., -1., 0.]])*.10
    faces = np.array([[a, (a+1) % 4, tip] if tip == 5 else [(a+1) % 4, a, tip] for a in range(4) for tip in (4, 5)])
    solid = np.stack([p+ring for p in points])
    return songlandscape.instances(world+"_lantern_core", material, solid, np.zeros((6, 2)), faces)


def build(ext, pit, left, right, zones, plan, seed, first_material):
    """Write the shared models with all their places, and return the parts that belong in the track file: (materials,
    images, nodes). Completes the TreeFX list in plan."""
    sides = left, right
    rows, discs = songhalongbay.towers(pit, sides, zones, plan, seed)
    songbuild.checkpoint()
    streets = settle(pit, sides, zones, plan, seed, discs)
    bent = {row[0]: meshes for row, meshes, _ in songhalongbay.tunnels(songhalongbay.Road(pit, sides), plan["tunnels"], plan)}
    shore = [(x, z, r) for x, z, r, _ in discs]
    clear_trees(plan, streets.plots+shore)
    plan["trees"] += streets.plants+songhalongbay.greenery(rows, bent, pit, seed)
    x, z = plan["terrain"][:2]
    songhalongkit.KIT.library(ext, rows+streets.rows, bent, sea=round(plan["sea"], 3), bounds=[float(v) for v in (x[0], z[0], x[-1], z[-1])],
                          music=plan.get("music"), heights=plan["heights"])
    songrooms.write(ext, streets.rows, "halong")
    (ext/"map2lap_halong.png").write_bytes(songhalongbay.chart(plan, rows))
    (ext/"map2lap_halong_fields.png").write_bytes(plan["flooded"])
    shop = songhalongkit.KIT.shop(first_material)
    stone, white, red, walk = (shop.get(key) for key in ("coral", "whitepaint", "redpaint", "concrete"))
    wire = songalpine._material("halong_wire", "music_light.png")
    dim = {"ksAmbient": .025, "ksDiffuse": .016, "ksSpecular": .034}
    wire.props = [(key, dim.get(key, value), *rest) for key, value, *rest in wire.props]
    water, image = songhalongbay.water_material()
    paint = [*shop.materials, wire, water, songscenery._light_material("halong_lantern_core", (.8, .32, .12)),
             songscenery._light_material("halong_tunnel_lens", (26., 21., 14.))]
    nodes = []
    for sign, rim in zip((-1, 1), sides):
        nodes += songmorocco._walk(pit, rim, sign, zones, stone, plan, parapet(pit.deck.distance, zones))
        nodes += _posts(pit, rim, sign, zones, white, red)
    nodes += songpostes.bundles(streets.wires, first_material+len(shop.materials)) if streets.wires else []
    nodes += songhalongbay.sea(plan, first_material+len(shop.materials)+1)
    nodes += _walks(pit, sides, plan["bores"], walk)
    nodes += _cores(streets.lamps, first_material+len(shop.materials)+2)
    nodes += songscenery._quads("nocol_halong_tunnel_lens", first_material+len(shop.materials)+3, streets.tunnel_lamps) if len(streets.tunnel_lamps) else []
    return paint, [*shop.images.items(), image], nodes


def parapet(d, zones):
    """Height of the wall behind the verge per deck row: chest high in the villages, a kerb where the bay opens. Pure."""
    height = np.full_like(d, KERB)
    for a, b in zones:
        height = np.maximum(height, KERB+(.64-KERB)*songalpine._smooth((np.minimum(d-a, b-d)+12.)/10.))
    return height


def _walks(pit, sides, bores, material):
    """Concrete strips over the verge inside the rock tunnels, where no grass would grow. Two centimetres proud of the
    ground that carries the tyres. Pure."""
    nodes, d = [], pit.deck.distance
    for a, b in bores:
        k = np.flatnonzero((d > a+4.) & (d < b-4.))
        for sign, rim in zip((-1, 1), sides):
            inner, outer = songscenery.runoff_edge(pit, sign)[k]+.02*UP, rim[k]+.02*UP
            points = np.stack((inner, outer), axis=1).reshape(-1, 3)
            cells = np.arange(len(k)-1)[:, None, None]*2+np.array([[0, 1, 2], [2, 1, 3]])
            uv = np.column_stack((np.tile([0., 1.1], len(k)), np.repeat(d[k]/1.5, 2)))
            nodes += obj_to_kn5.mesh_nodes("nocol_halong_tunnel_walk", material, True, points, uv,
                                           (cells if sign > 0 else cells[..., ::-1]).reshape(-1, 3), up=True)
    return nodes


def _posts(pit, rim, sign, zones, white, red):
    """The white concrete posts with red heads that line Vietnamese roads, on the kerb of the open stretches. Pure."""
    d = pit.deck.distance
    run = np.r_[0., np.linalg.norm(np.diff(rim, axis=0), axis=1).cumsum()]
    poses = []
    for s in np.arange(2., run[-1], POSTS):
        station = np.interp(s, run, d)
        if any(a-6. < station < b+6. for a, b in zones):
            continue
        _, right, _ = pit.deck.frame(station)
        frame = songtown.basis(sign*right)
        poses.append((np.array([np.interp(s, run, c) for c in rim.T])+.17*frame[2], frame))
    if not poses:
        return []
    square = np.array([[-1., -1.], [1., -1.], [1., 1.], [-1., 1.]])
    sides = np.array([[[j, 4+j, (j+1) % 4], [(j+1) % 4, 4+j, 4+(j+1) % 4]] for j in range(4)]).reshape(-1, 3)
    nodes = []
    for name, material, rings in (("post", white, ((.25, .085), (.86, .075))), ("post_head", red, ((.86, .078), (1.06, .070), (1.10, .045)))):
        p = np.concatenate([np.column_stack((square[:, 0]*r, np.full(4, y), square[:, 1]*r)) for y, r in rings])
        f = np.concatenate([sides+4*k for k in range(len(rings)-1)]+[np.array([[0, 2, 1], [0, 3, 2]])+4*(len(rings)-1)])
        # Flat faces: every triangle its own corners.
        solid = np.stack([o+p[f.ravel()] @ frame for o, frame in poses])
        new = songlandscape.instances(f"halong_{name}_{'left' if sign < 0 else 'right'}", material, solid,
                                      p[f.ravel()][:, :2], np.arange(f.size).reshape(-1, 3))
        for node in new:
            node.cast_shadows = 1
        nodes += new
    return nodes


def clear_trees(plan, plots):
    """Drop the wild trees inside the (x, z, radius) plots of houses and towers from plan."""
    cells = {}
    for x, z, r in plots:
        r += 2.2
        for i in range(int((x-r)//32), int((x+r)//32)+1):
            for j in range(int((z-r)//32), int((z+r)//32)+1):
                cells.setdefault((i, j), []).append((x, z, r))
    plan["trees"] = [t for t in plan["trees"] if not any(
        (t["pos"][0]-x)**2+(t["pos"][2]-z)**2 < r*r for x, z, r in cells.get((int(t["pos"][0]//32), int(t["pos"][2]//32)), ()))]


def fittings(pit, first_material, line_material, kit=songhalongkit.KIT, stone="coral"):
    """AC's pit walls and markings with a stone paint of the kit on the divider, and the workshop lights: (materials,
    images, nodes). The workshops themselves come with the village library."""
    plain = songpresets.Preset(kit.world, kit.world, False, False, None, None, False)
    _, _, nodes = songpit.fittings(pit, first_material, plain, base_material=first_material, line_material=line_material)
    nodes += songpit._mouth_lines(pit, line_material)
    wall = next(node for node in nodes if node.name == "1WALL_music_lane_divider")
    points = wall.vertices["pos"].reshape(-1, 4, 3)
    along = np.r_[0., np.linalg.norm(np.diff(points[:, 0], axis=0), axis=1).cumsum()]
    wall.vertices["uv"] = np.column_stack((along.repeat(4), np.tile([0., 1.06, 1.66, 2.72], len(points))))/2.
    shop = kit.shop(first_material)
    shop.get(stone)
    lights, heads = songlamps.workshop(pit, kit.world, first_material+1)
    return [*shop.materials, *lights], list(shop.images.items()), nodes+heads


def timing(pit, title, data, materials, textures, *, kit=songhalongkit.KIT, captions=("XUẤT PHÁT", "ĐÍCH"), ground=(122, 24, 20)):
    """The kit's timing gate over the start and, on a Route, the finish, with AC's six start lights under the board.
    ground: colour of the board."""
    world = kit.world
    songjet.enable_start_lights(data)
    shop = kit.shop(len(materials))
    parts = kit.pieces("timing", shop)
    known = {name for name, _ in textures}
    materials.extend(shop.materials)
    textures.extend(item for item in shop.images.items() if item[0] not in known)
    nodes = []
    starts = [("start", captions[0], pit.station(songalpinepit.START_AHEAD))]
    if not pit.circuit:
        starts.append(("finish", captions[1], pit.deck.distance[-1]-songpit.RUNOUT))
    for role, caption, station in starts:
        centre, right, _ = pit.deck.frame(station)
        across = songmorocco._horizontal(right)
        half = np.interp(station, pit.deck.distance, pit.deck.width)
        # The outer posts stand behind the collision line. On the grid the right-hand pair rides the pit divider.
        outer = half+songscenery.SHOULDER_WIDTH+2.+.75
        inner = outer if role == "finish" else half+songalpinepit.PIT_WALL
        centre = centre+across*((inner-outer)*.5)
        span = (inner+outer)*.5
        frame = np.stack((-across, UP, np.cross(UP, across)))
        for k, (material, p, n, uv, t) in enumerate(parts):
            p = p.copy()
            # Stretch the beams, never the posts or the carved ends.
            p[:, 0] += (span-10.)*np.clip(p[:, 0]/9.3, -1., 1.)
            if role == "start":
                # The two posts of a pair stand along the 60 cm divider, their stone bases trimmed to its width.
                base = (p[:, 0] < -span+.6) & (p[:, 1] < 1.6)
                p[base, 0] = -span+(p[base, 0]+span)*.8
            nodes += songalpinepit._mesh(f"nocol_{world}_timing_{role}_{k}", material, centre+p @ frame, uv, t, n @ frame)
        axes = np.stack((across, UP, -frame[2]))
        # The painted board hangs in front of the teak one, whose face lies 10 cm from the middle.
        nodes += songtown.sign(world, role, caption, title, centre-.80*axes[2]-.22*UP, axes, .62*(span-1.), ground,
                               materials, textures)
        if role == "start":
            nodes += songtown.signals(world, centre-.42*axes[2]-.62*UP, axes, 7.4, materials, textures)
    return nodes
