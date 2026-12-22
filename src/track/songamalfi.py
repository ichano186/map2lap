"""The villages and roadside of the Amalfi coast. Positions are in AC metres with +Y up, model fronts facing local -Z.

A village stands in rows up the slope and down to its beach: shops and cafés along the road, houses, a hotel and the
church above them, a lido and a pier below. Between the villages lie lemon terraces, villas, watchtowers and wayside
stands, with boats and sea stacks in the water. The ground is songcostiera's; plots, kerbs and tunnels are Ha Long's.
"""

import numpy as np

from track import (songalpine, songamalfifar, songamalfipaint, songbuild, songcostiera, songhalong, songhalongbay, songhalongkit, songlandscape,
                   songmorocco, songorbit, songpostes, songrails, songrooms, songscenery, songstructures, songtown)

UP = songtown.UP
GLOW = ("window", "shoplight", "bulb", "bulb_red", "bulb_blue", "bulb_green")
HOMES = ("casa", "hotel")
# Metres to the full and textured models. Even after the incoming 8% margin and a 12 m camera step, a driver at
# 250 km/h sees the shop fronts and bus at full detail for nearly two seconds before passing them.
DISTANCES = {"needle": (240, 800), "stack": (280, 950), "fin": (240, 800), "islet": (130, 420), "dome": (260, 900), "wall": (280, 950),
             "table": (260, 900), "arch": (300, 900), "tunnel": (420, 1100), "casa": (155, 540), "hotel": (190, 680), "church": (220, 780),
             "tower": (190, 700), "garage": (175, 560), "timing": (180, 640), "yacht": (150, 540), "ferry": (210, 760), "gozzo": (95, 320),
             "runabout": (100, 320), "macera": (130, 500), "luminaria": (160, 520), "lido": (140, 450), "bus": (150, 420),
             "cinquecento": (105, 290), "ape": (100, 280), "stand": (110, 320), "terrazza": (130, 360), "pier": (145, 460)}


class Amalfi(songhalongkit.Rocks):
    """Keep shadows of the building and its roof steady when small details change level."""

    def meshes(self, role, shop, extra):
        """Use a mipmapped elevation instead of thousands of tiny pieces on the far hillside."""
        if not role.startswith("casa"):
            yield from super().meshes(role, shop, extra)
            return
        yield role, self.pieces(role, shop)
        yield role+"lod", self.pieces(role+"lod", shop)
        model, dds = songamalfifar.house(self, role)
        key = self.world+"_"+role+"far"
        image = key+".dds"
        material = shop.add(key, songalpine._material(key, image), {image: dds})
        yield role+"far", [(material, *model)]

    def shadowless(self, name):
        """Slats, window bars, blossom and bulbs are narrower than a sun shadow texel at street distances. Pure."""
        if name.startswith((*HOMES, "garage", "church", "tower")) and not name.endswith("far"):
            return "glow", "palette", "greenpaint", "bluepaint", "whitepaint", "redpaint"
        return ("glow",)


# The stone of the Ha Long towers in the cream of this coast.
KIT = Amalfi("amalfi", songamalfipaint, GLOW, DISTANCES, (90, 245), HOMES, tint=(1.14, 1.08, .98))
# Every light and shader block of Ha Long applies here to the materials of the same name. The lamps are bulbs, not silk.
CONFIG = songcostiera.coast_config(songhalong.CONFIG).replace(
    "HALONG", "AMALFI").replace("Ha Long", "Amalfi").replace("1, 0.55, 0.24", "1, 0.72, 0.42")

SHOPS = ("casa1", "casa2", "casa3", "casa5", "casa6", "casa7", "casa9", "casa10", "casa11")
QUIET = ("casa4", "casa8", "casa12")
CASE = (*SHOPS, *QUIET)
STANDS = ("stand1", "stand2", "stand3", "stand4")
CARS = ("cinquecento1", "vespa1", "cinquecento2", "vespa2", "ape1", "cinquecento3", "vespa3", "ape2")
# The buried walls of a house reach FOOT metres down (tools/data/music/amalfi_houses.py).
FOOT = 8.
# Height in metres of the low kerb on the land's side, of the plinth under the arched parapet, and of the parapet in all.
KERB, PLINTH = .30, .04
# Rows of houses up the slope: metres behind the first one.
STEPS_UP = (15., 28., 41., 55., 70., 86.)
STEPS_DOWN = (24., 37., 50.)

quarters, pavement, runoff = songhalong.quarters, songhalong.pavement, songhalong.runoff


class Coast(songhalong.Streets):
    """Building sites on a slope. frames face the road or the sea."""

    def __init__(self, pit, sides, plan, discs):
        super().__init__(pit, sides, plan, discs, KIT)
        self.lamps, self.plants, self.wires = [], [], []

    def perch(self, role, foot, frame, scale=1., squeeze=.84):
        """Put a house on the slope: its floor at the ground under its front, its back in the hill, its foundation in the
        open below. Returns whether it stands."""
        lo, hi = self.kit.size(role)
        width, depth = (hi-lo)[0]*scale, min(hi[2], 12.)*scale
        radius = min(width, depth)/2.
        n = int(np.ceil(max(width, depth)/min(width, depth)-.05))
        t = (np.arange(n)+.5)/n-.5
        local = np.zeros((n, 3))
        local[:, 0 if width > depth else 2] = t*max(width, depth)
        local[:, 2] += depth/2.
        spots = foot+local @ frame
        if not all(self.room(p, radius*squeeze) for p in spots):
            return False
        ends = foot+np.array([[x, 0., z] for x in (-width/2., 0., width/2.) for z in (0., 2.6, depth)]) @ frame
        h = self.ground(ends[:, 0], ends[:, 2]).reshape(3, 3)
        # The ground stays below the floor for the depth of a shop, then the hill takes the back rooms.
        y = max(h[:, 0].max(), h[:, 1].max()-.5)+.12
        if y-h.min() > (FOOT-.6)*scale or h[:, 2].max() > y+7.*scale or h.min() < self.level+1.2:
            return False
        songtown.put(self.rows, role, [foot[0], y, foot[2]], frame, scale)
        self.reserve(role, [(p[0], p[2], radius*squeeze) for p in spots], y)
        return True

    def place(self, role, foot, frame, radius, scale=1.):
        """Put a small thing at foot if its circle is free. Returns whether it stands."""
        if any((foot[0]-u)**2+(foot[2]-v)**2 < (r+radius)**2 for u, v, r in self.occupied.get(self.cell(foot), ())):
            return False
        songtown.put(self.rows, role, foot, frame, scale)
        self.reserve(role, [(foot[0], foot[2], radius)], foot[1])
        return True


def _street(coast, kerb, zone, inland, rng):
    """One side of the road through a village: shops wall to wall on the land's side; towards the sea every few houses a
    terrace under lemons, a stand or a bench in front of the view."""
    a, b = np.interp(zone, kerb.d, kerb.run)
    shops, quiet, stands = (songhalong._deal(n, rng) for n in (SHOPS, QUIET, STANDS))
    gaps = 0
    at, block = a+4., rng.integers(5, 9) if inland else 0
    while at < b-4.:
        if block == 0:
            point, frame, walk, _ = kerb.at(at+5.)
            foot, floor = point+(walk+.5)*frame[2], point[1]+.24
            if inland:
                # A flight of steps between two houses, up to the rows behind.
                foot = kerb.at(at+1.5)[0]+(walk+.3)*frame[2]
                foot[1] = floor
                coast.place("stairs", foot, frame, 1.)
                at += 3.
            elif rng.random() < .62 and coast.stand("terrazza", foot, frame, floor=floor, plinth=FOOT):
                at += 10.
            else:
                coast.stand(next(stands), foot, frame, floor=floor, plinth=2.2)
                bench = kerb.at(at+9.)[0]+(walk-.7)*frame[2]+.24*UP
                coast.place("bench", bench, songtown.basis(-frame[2]), 1.)
                at += 12.
            # Three gaps in a row show the bay, then a few houses close it again.
            gaps = (gaps+1) % 3
            block = rng.integers(5, 9) if inland else 0 if gaps else rng.integers(2, 5)
            continue
        role = next(shops) if rng.random() < .8 else next(quiet)
        lo, hi = KIT.size(role)
        for role in (role, next(quiet)):
            lo, hi = KIT.size(role)
            # Awnings and balconies reach over the pavement; the walls themselves stand side by side.
            width = min(hi[0]-lo[0], 9.6)
            point, frame, walk, _ = kerb.at(at+width/2.)
            foot = point+(walk+rng.uniform(.05, .35))*frame[2]
            if coast.stand(role, foot, frame, floor=point[1]+.27, plinth=FOOT-.5, squeeze=.80):
                at += width+rng.uniform(-.1, .15)
                block -= 1
                break
        else:
            at += 3.
    for run in np.arange(a+7.+9.*inland, b-4., 22.):
        point, frame, walk, _ = kerb.at(run)
        foot = point+.70*frame[2]+.25*UP
        songtown.put(coast.rows, "lamp", foot, frame)
        coast.lamps.append(foot+3.36*UP-.9*frame[2])


def _bus_pose(kerb, at):
    """Pitch a coach to the pavement under its axles. Return (foot, frame), or None on a tight bend. Pure."""
    # Local X goes from nose to tail. The axle centres of the Blender model are at -3 and +2.75 m.
    # The lamps stand 70 cm from the rim. Leave room for their posts and for the mirrors either side.
    def axle(x):
        point, frame, _, _ = kerb.at(at-x)
        return point+2.55*frame[2]+.26*UP

    front, back = axle(-3.), axle(2.75)
    # Reject a clipped kerb end or a bend that shortens the 5.75 m wheelbase by more than a tyre's width.
    if np.linalg.norm(back-front) < 5.5:
        return None
    along = songstructures._unit(back-front)
    side = songstructures._unit(np.cross(along, UP))
    origin = front+3.*along
    for x in (-4.95, 0., 4.9):
        point, frame, walk, _ = kerb.at(at-x)
        out = (origin+x*along-point)@frame[2]
        if out < 2.25 or out > walk-1.55:
            return None
    return origin, np.stack((along, np.cross(side, along), side))


def _parked(coast, kerb, zone, rng):
    """Vespas, little cars and an Ape on the pavement, nose to tail along the kerb, and the bus at its stop."""
    a, b = np.interp(zone, kerb.d, kerb.run)
    cars, at = songhalong._deal(CARS, rng), a+12.
    bus = rng.uniform(a+30., max(a+31., b-30.))
    while at < b-8.:
        point, frame, walk, _ = kerb.at(at)
        if walk < 3.6:
            at += 4.
            continue
        turn = frame*[[-1.], [1.], [-1.]] if kerb.sign > 0 else frame
        if at > bus:
            # Use two metres of the 14 m stop for the rear overhang. Its bumper reaches 4.91 m back,
            # just enough to clip the last scooter or small car at the shortest parking interval.
            pose = _bus_pose(kerb, at+2.)
            if pose and coast.place("bus", *pose, 1.3):
                bus = np.inf
                at += 14.
                continue
        role = next(cars)
        if role.startswith("vespa"):
            # Scooters stand in a row, noses to the kerb.
            for k in range(rng.integers(2, 5)):
                skew = songtown.basis(frame[0]+rng.normal(0., .10, 3)*[1., 0., 1.])
                songtown.put(coast.rows, f"vespa{(k+int(at)) % 3+1}", point+(1.4*frame[2]+.95*k*frame[0]+.26*UP), skew)
            at += 7.
        else:
            songtown.put(coast.rows, role, point+1.35*frame[2]+.26*UP, turn)
            at += 5.5
        at += rng.choice((1., 2., 9., 16.))


def _rows(coast, kerb, zone, steps, rng, upwards):
    """Rows of houses behind the street, up the slope or down to the beach, every one with its front to the sea."""
    a, b = np.interp(zone, kerb.d, kerb.run)
    case = songhalong._deal(CASE, rng)
    for k, out in enumerate(steps):
        songbuild.checkpoint()
        # The village narrows with its height: a triangle of roofs, as Positano shows from the sea.
        trim = (b-a)*(.045*k if upwards else .06*k)
        at = a+trim+rng.uniform(0., 6.)
        while at < b-trim-4.:
            point, frame, walk, _ = kerb.at(at)
            foot = point+(walk+out+rng.uniform(-1.6, 1.6))*frame[2]
            look = frame if upwards else frame*[[-1.], [1.], [-1.]]
            if not upwards:
                # Below the road the fronts look away from it, so the plot starts at the seaward end.
                foot = foot+9.*frame[2]
            turn = songtown.basis(look[2]+.10*rng.normal()*look[0])
            role = next(case)
            if coast.perch(role, foot, turn, rng.uniform(.92, 1.06)):
                at += 7.2+rng.uniform(0., 1.)
                if rng.random() < .28:
                    # A garden between two houses.
                    gap = rng.uniform(4., 10.)
                    for _ in range(int(gap/2.4)):
                        name, low, high = (("amalfi_cypress", 6., 11.), ("amalfi_oleander", 1.8, 3.2), ("amalfi_olive", 3., 4.6),
                                           ("amalfi_pine", 7., 11.), ("amalfi_pear", 1.2, 2.2))[rng.integers(5 if upwards else 3)]
                        p = foot+(4.6+rng.uniform(0., gap-1.))*frame[0]+rng.uniform(0., 7.)*frame[2]
                        p[1] = coast.ground(p[0], p[2])-.15
                        coast.plants.append(songcostiera.plant(name, p, rng.uniform(low, high), rng))
                    at += gap
            else:
                at += 3.2


def _landmarks(coast, kerb, zone, rng):
    """The church and the hotel of a village on the slope above the street."""
    a, b = np.interp(zone, kerb.d, kerb.run)
    middle = (a+b)/2.
    for role, wish, outs in (("church", middle+rng.uniform(-.12, .12)*(b-a), (15., 20., 26., 34., 9.)),
                             ("hotel", middle+rng.choice((-1., 1.))*.30*(b-a), (14., 20., 28., 9.))):
        for shift in (0., 14., -14., 28., -28., 45., -45.):
            point, frame, walk, _ = kerb.at(np.clip(wish+shift, a+12., b-12.))
            if any(coast.perch(role, point+(walk+out)*frame[2], frame, squeeze=.9) for out in outs):
                break


def _shore(coast, pit, side, station, rng):
    """The point where the strand below a deck station meets dry sand, and the way out to sea, or None. Pure."""
    centre, right, _ = pit.deck.frame(station)
    way = side*right*[1., 0., 1.]
    way /= np.linalg.norm(way)
    out = np.arange(18., 220., 1.)
    p = centre+out[:, None]*way
    h = coast.ground(p[:, 0], p[:, 2])
    wet = np.flatnonzero(h < coast.level+.15)
    if not len(wet) or wet[0] < 14 or h[wet[0]-12] > coast.level+2.6:
        return None
    return p[wet[0]], way


def _beach(coast, pit, side, zone, rng):
    """Umbrellas in rows, a pier with its boats and gozzi drawn up on the pebbles under each village."""
    for k, share in enumerate(np.linspace(.10, .90, 9)):
        found = _shore(coast, pit, side, zone[0]+share*(zone[1]-zone[0]), rng)
        if not found:
            continue
        water, way = found
        look = songtown.basis(-way)
        if k == 4:
            foot = np.array([water[0], coast.level+.25, water[2]])-2.*way
            songtown.put(coast.rows, "pier", foot, look)
            coast.reserve("pier", [(foot[0]+t*way[0], foot[2]+t*way[2], 2.6) for t in (2., 7., 12.)], foot[1])
            continue
        foot = water-12.5*way
        foot[1] = coast.ground(foot[0], foot[2])
        shore = water-1.5*way
        # The strand falls towards the water: set the sheet of umbrellas by its middle.
        foot[1] = .5*(foot[1]+coast.ground(shore[0], shore[2]))+.12
        songtown.put(coast.rows, "lido", shore*[1., 0., 1.]+foot[1]*UP, look)
        coast.reserve("lido", [(foot[0]+t*look[0, 0], foot[2]+t*look[0, 2], 5.) for t in (-3., 3.)], foot[1])
        for j in range(3):
            p = water-(1.+j)*way+(8.5+2.6*j)*look[0]
            p[1] = coast.ground(p[0], p[2])+.42
            songtown.put(coast.rows, f"gozzo{(j+k) % 4+1}", p, songtown.basis(look[0]+.15*rng.normal()*look[2]), .85)


def _garlands(coast, pit, sides, zone, rng):
    """Bulbs and pennants across the street, and the festival arch at the entrance of the village."""
    songhalong._garlands(coast, pit, sides, zone)
    for s in (zone[0]+8., zone[1]-8.):
        i = int(np.searchsorted(pit.deck.distance, s).clip(0, len(pit.deck.distance)-1))
        left, right = (r[i] for r in sides)
        middle, span = (left+right)/2., np.linalg.norm((right-left)[[0, 2]])
        frame = songtown.basis(np.cross(right-left, UP))
        # The feet stand 90 cm behind the collision line, the arch grows with the road.
        songtown.put(coast.rows, "luminaria", middle+(min(left[1], right[1])-middle[1])*UP, frame, (span+3.6)/16.8)


def _terraces(coast, pit, kerb, zones, plan, rng):
    """Lemon gardens: dry stone walls one above the other on the land's slope along the open road. A wall runs on over at
    least three modules, each at most a step above the last, or is not built. The modules are nine metres long and overlap,
    because the slope opens like a fan round a bend. Pure given rng."""
    at = 30.
    while at < kerb.run[-1]-20.:
        if not songcostiera.songkarst.open_road(pit, zones+plan["bores"], kerb.at(at)[3], 26.):
            at += 12.
            continue
        length, levels = rng.integers(5, 13), rng.integers(4, 9)
        for level in range(levels):
            run = []
            for k in range(length+1):
                spot = _bed(coast, kerb, at+8.3*k, 8.+5.2*level+.04*(k % 2)) if k < length else None
                if run and (spot is None or abs(spot[0][1]-run[-1][0][1]) > 1.4):
                    if len(run) >= 3:
                        for j, (foot, frame) in enumerate(run):
                            songtown.put(coast.rows, f"macera{(j+level) % 2+1}", foot, frame)
                            coast.reserve("macera", [(p[0], p[2], 2.3) for p in (foot+2.*frame[2]+t*frame[0] for t in (-2.4, 2.4))], foot[1])
                    run = []
                if spot:
                    run.append(spot)
        at += 8.3*length+rng.uniform(40., 150.)


def _bed(coast, kerb, run, out):
    """Foot and frame of one lemon bed out metres behind the kerb, or None where the slope is no garden. Pure."""
    point, frame, walk, s = kerb.at(min(run, kerb.run[-1]))
    foot = point+(walk+out)*frame[2]
    back = foot+4.*frame[2]
    h, top = coast.ground(foot[0], foot[2]), coast.ground(back[0], back[2])
    # The soil lies at the height of the slope behind the bed. A wall holds four metres at most.
    if not .4 < top-h < 4. or not coast.room(foot+2.*frame[2], 2.2):
        return None
    foot[1] = top-1.55
    return foot, frame


def _bends(deck):
    """Sideways bend in metres per deck row over 24 m either way: large where a driver cannot see round. Pure."""
    d = deck.distance
    p = deck.centre
    ahead, back = (np.stack([np.interp(d+t, d, c) for c in p.T], axis=1) for t in (24., -24.))
    return np.linalg.norm(((ahead+back)/2.-p)[:, [0, 2]], axis=1)


def _wayside(coast, pit, kerbs, zones, plan, rng):
    """Between the villages: villas, stands with lemons and plates, shrines, mirrors, kilometre stones."""
    land, sea = kerbs
    stands, villas = songhalong._deal(STANDS, rng), songhalong._deal(CASE, rng)
    solid = zones+plan["bores"]
    bend = _bends(pit.deck)
    last = -1e9
    for run in np.arange(24., land.run[-1]-10., 6.):
        point, frame, walk, s = land.at(run)
        if not songcostiera.songkarst.open_road(pit, solid, s, 14.):
            continue
        step = int(run//6.)
        if step % 44 == 6:
            coast.stand(next(stands), point+1.7*frame[2], frame, plinth=1.6, squeeze=.7)
        elif step % 60 == 31:
            coast.stand("shrine", point+1.0*frame[2], frame, plinth=1.)
        if step % 83 == 12 and kerbs:
            songtown.put(coast.rows, "milestone", point+.55*frame[2], frame)
        i = int(np.searchsorted(pit.deck.distance, s).clip(0, len(bend)-1))
        if bend[i] > 1.6 and run-last > 130.:
            # The mirror stands outside the bend and looks at both arms of it.
            last = run
            songtown.put(coast.rows, "mirror", point+.55*frame[2]-.05*UP, frame)
        if step % 9 == 4 and rng.random() < .55:
            for out in (13., 22., 34., 48.):
                if coast.perch(next(villas), point+(out+rng.uniform(-2., 2.))*frame[2], frame, rng.uniform(.95, 1.1)):
                    break
    _towers(coast, pit, (sea, land), solid, rng)


def _towers(coast, pit, kerbs, solid, rng):
    """Watchtowers against the Saracens, about two to a kilometre: on a spur over the water where one is level enough, or
    else on the slope above the road."""
    towers, last = songhalongbay._cycle(("tower1", "tower2"), rng), -1e9
    for s in np.arange(120., pit.deck.distance[-1]-60., 40.):
        if s-last < 420. or not songcostiera.songkarst.open_road(pit, solid, s, 30.):
            continue
        for kerb, out in ((k, o) for k in kerbs for o in (11., 16., 23., 32., 42.)):
            point, frame, _, _ = kerb.at(np.interp(s, kerb.d, kerb.run))
            foot = point+out*frame[2]
            # A tower stands by its middle, on a foot that reaches eleven metres down.
            h = coast.ground(*(foot+6.*np.array([[np.cos(t), 0., np.sin(t)] for t in np.arange(0., 6.2, .8)])).T[[0, 2]])
            if np.ptp(h) < 9.5 and h.min() > coast.level+2. and coast.room(foot, 6.):
                foot[1] = min(h.max(), h.min()+8.)
                role, last = next(towers), s
                songtown.put(coast.rows, role, foot, frame)
                coast.reserve(role, [(foot[0], foot[2], 6.5)], foot[1])
                break


def _verge(coast, pit, kerbs, zones, plan, rng):
    """Oleander, broom, agaves and prickly pears right behind the kerbs, thick on the land's side, low towards the sea."""
    for inland, kerb in zip((True, False), kerbs):
        for run in np.arange(9., kerb.run[-1], 2.6 if inland else 4.5):
            point, frame, walk, s = kerb.at(run)
            if any(a-6. < s < b+6. for a, b in zones+plan["bores"]) or rng.random() < .35:
                continue
            roll = rng.random()
            name, low, high = (("amalfi_oleander", 1.7, 3.1) if roll < .30 and inland else ("amalfi_broom", .7, 1.3) if roll < .52
                               else ("amalfi_agave", .7, 1.4) if roll < .70 else ("amalfi_pear", .9, 1.9) if roll < .84 else ("amalfi_macchia", .9, 1.7))
            p = point+(1.9+rng.uniform(0., 2.6))*frame[2]
            if not coast.room(p, .8):
                continue
            p[1] = coast.ground(p[0], p[2])-.1
            # Towards the sea nothing may rise above the parapet's coping by more than a flower.
            if not inland and p[1]+high > point[1]+1.5:
                continue
            coast.plants.append(songcostiera.plant(name, p, rng.uniform(low, high), rng))


def stacks(road, plan, side, seed):
    """Faraglioni in the water off the cliffs, one group about every 600 m, and an arch over the road where a headland
    allows it: (library rows, discs as songhalongbay.towers returns them)."""
    rng = songorbit._random(seed, "amalfi/faraglioni")
    deck, grid, level = road.pit.deck, plan["terrain"][:3], plan["sea"]
    rows, discs = [], []
    for row, _, circles in songhalongbay.tunnels(road, plan["tunnels"], plan):
        rows.append(row)
        discs += circles
    kinds = songhalongbay._cycle(("needle", "stack", "fin", "arch", "stack", "needle"), rng)
    water = songhalongbay.Water(road, plan, discs)
    for s in np.arange(150., deck.distance[-1], 480.):
        songbuild.checkpoint()
        for out in rng.permutation(np.arange(105., 330., 25.)):
            centre, right, _ = deck.frame(float(s+rng.uniform(-90., 90.)))
            p = centre+side*out*right
            if not water.deep(p[0], p[2], 26., 3.):
                continue
            # A large rock and one or two smaller ones in its lee.
            for k in range(rng.integers(2, 4)):
                q = p+(k*rng.uniform(26., 40.))*np.array([np.cos(s+k), 0., np.sin(s+k)])
                name, scale = next(kinds), rng.uniform(.46, .78)*(1.-.24*k)
                radius = songhalongbay._radius(name)*scale
                if road.gap(q[0], q[2])[0] < radius+42. or not water.take(q[0], q[2], radius, 1., 3.):
                    continue
                songtown.put(rows, name, [q[0], level, q[2]], songhalongbay._turned(rng.uniform(0., 2.*np.pi)), scale)
                discs.append((q[0], q[2], radius, level))
            break
    # Li Galli: a few islands far out, where the haze takes them.
    x, z = grid[:2]
    middle, half = np.array([x.mean(), z.mean()]), np.array([np.ptp(x), np.ptp(z)])/2.
    for _ in range(9):
        a = rng.uniform(0., 2.*np.pi)
        p = middle+np.array([np.cos(a), np.sin(a)])*(half.max()*1.42+rng.uniform(150., 1500.))
        name, scale = ("islet", "table", "dome", "wall")[rng.integers(4)], rng.uniform(.8, 1.7)
        songtown.put(rows, name, [p[0], level, p[1]], songhalongbay._turned(rng.uniform(0., 2.*np.pi)), scale)
        discs.append((p[0], p[1], songhalongbay._radius(name)*scale, level))
    return rows, discs


def fleet(road, plan, side, zones, discs, seed):
    """Everything that floats: gozzi and floats off each village, yachts at anchor and under sail, runabouts, a ferry."""
    rng, water, deck = songorbit._random(seed, "amalfi/fleet"), songhalongbay.Water(road, plan, discs), road.pit.deck
    rows = []

    def moor(role, s, low, high, radius, depth, heading=None):
        """Berth one hull on the sea's side of a station, as near as it fits."""
        centre, right, _ = deck.frame(float(np.clip(s, 5., deck.distance[-1]-5.)))
        for out in np.linspace(low, high, 14):
            p = centre+side*out*right
            if water.take(p[0], p[2], radius, depth, 3.):
                look = songhalongbay._turned(rng.uniform(0., 2.*np.pi)) if heading is None else songtown.basis(right)
                songtown.put(rows, role, [p[0], water.level, p[2]], look)
                return True
        return False
    boats = songhalongbay._cycle(("gozzo1", "gozzo2", "runabout", "gozzo3", "gozzo4"), rng)
    yachts = songhalongbay._cycle(("yacht2", "yacht1", "yacht2"), rng)
    for a, b in zones:
        moor("ferry", (a+b)/2.+rng.uniform(-60., 60.), 120., 300., 18., 2., 0.)
        for s in np.arange(a+10., b, 26.):
            moor(next(boats), s, 55.+rng.uniform(0., 45.), 260., 3.6, .7)
        for s in np.arange(a+30., b, 110.):
            moor("buoys", s, 60., 200., 6.3, .5, 0.)
    for s in np.arange(60., deck.distance[-1], 105.):
        moor(next(boats), s+rng.uniform(-30., 30.), 60.+rng.uniform(0., 90.), 320., 3.6, 1.)
    for s in np.arange(90., deck.distance[-1], 150.):
        moor(next(yachts), s+rng.uniform(-50., 50.), 110.+rng.uniform(0., 170.), 480., 7.5, 2.)
    return rows


def settle(pit, sides, zones, plan, seed):
    """Everything built, parked and moored as a Coast with the library rows, its lamps, wires and plants, and the tunnels'
    meshes: (coast, bent, discs)."""
    side = plan["side"]
    road = songhalongbay.Road(pit, sides)
    rows, discs = stacks(road, plan, side, seed)
    bent = {row[0]: meshes for row, meshes, _ in songhalongbay.tunnels(road, plan["tunnels"], plan)}
    rng = songorbit._random(seed, "amalfi/villages")
    coast = Coast(pit, sides, plan, discs)
    coast.rocks = rows
    coast.tunnel_lamps = songhalong._tunnel_lights(coast, plan["tunnels"])
    by_sign = {sign: songhalong.Kerb(pit, rim, sign, zones, plan) for sign, rim in zip((-1, 1), sides)}
    land, sea = by_sign[int(-side)], by_sign[int(side)]
    for zone in zones:
        songbuild.checkpoint()
        _street(coast, land, zone, True, rng)
        _street(coast, sea, zone, False, rng)
        for kerb in (land, sea):
            _parked(coast, kerb, zone, rng)
        _landmarks(coast, land, zone, rng)
        _rows(coast, land, zone, STEPS_UP, rng, True)
        _rows(coast, sea, zone, STEPS_DOWN, rng, False)
        _beach(coast, pit, side, zone, rng)
        _garlands(coast, pit, sides, zone, rng)
    _wayside(coast, pit, (land, sea), zones, plan, rng)
    _terraces(coast, pit, land, zones, plan, rng)
    _verge(coast, pit, (land, sea), zones, plan, rng)
    coast.rows.extend(songhalong.garages(pit))
    piers = [(x, z, r, 0.) for role, x, _, z, r in coast.homes if role == "pier"]
    coast.rows.extend(fleet(road, plan, side, zones, discs+piers, seed))
    return coast, bent, discs


def _parapet(pit, rim, sign, material):
    """The arched wall on the collision line of the sea's side, bent along the road in four-metre modules. Pure."""
    run = np.r_[0., np.linalg.norm(np.diff(rim, axis=0), axis=1).cumsum()]
    count = max(1, int(round(run[-1]/4.)))
    at = np.linspace(0., run[-1], 4*count+1)
    foot = np.stack([np.interp(at, run, c) for c in rim.T], axis=1)
    station = np.interp(at, run, pit.deck.distance)
    _, right, _ = pit.deck.frame(station)
    right = songmorocco._horizontal(right)
    # The wall is 48 cm deep over its coping. Its inner face stands on the collision line.
    path = foot+sign*.24*right-.02*UP, right, np.broadcast_to(UP, right.shape)
    return songrails._panels("amalfi", "parapet_"+("left" if sign < 0 else "right"), material, path)


def _clear_road(plants, pit, sides, walk):
    """Keep the entire rotating crown off every leg, including the pit apron and the pavements. Pure."""
    if not plants:
        return []
    deck = pit.deck
    c, right = deck.centre, deck.right
    limits = np.stack([np.linalg.norm((side-c)[:, [0, 2]], axis=1) for side in sides], axis=1)+walk
    # A narrow verge can end inside the row of garages. Protect the full paved taper on the pit side alone.
    limits[:, 1] = np.maximum(limits[:, 1], deck.width+pit.width(deck.distance))
    low = np.minimum.reduce([c[:, 1], *(side[:, 1] for side in sides)])
    high = np.maximum.reduce([c[:, 1], *(side[:, 1] for side in sides)])+songhalongbay.OVERHEAD
    x, y, z = np.asarray([p["pos"] for p in plants]).T
    size = np.asarray([p["size"] for p in plants])
    height, foot, reach = np.asarray([songcostiera.plant_bounds(p["model"]) for p in plants]).T*size
    # 35 cm covers the two-metre spacing of the road rows, rounding of placements and sway in the wind.
    radius = reach*np.asarray([p["width"] for p in plants])+.35
    widest = radius.max()
    clear = np.ones(len(x), bool)
    # Cull whole stretches in plan before comparing crowns with individual cross sections. On a hairpin both
    # arms matter, whereas plants above the roof of a tunnel or below a bridge can stay.
    for start in range(0, len(c), 64):
        s = slice(start, start+64)
        cx, _, cz = c[s].T
        span = limits[s].max()+widest
        i = np.flatnonzero(clear & (x > cx.min()-span) & (x < cx.max()+span) & (z > cz.min()-span) & (z < cz.max()+span))
        if not len(i):
            continue
        dx, dz = x[i, None]-cx, z[i, None]-cz
        width = np.where(dx*right[s, 0]+dz*right[s, 2] > 0., limits[s, 1], limits[s, 0])
        beside = dx*dx+dz*dz < (width+radius[i, None])**2
        across = (y[i, None]+height[i, None] >= low[s]) & (y[i, None]+foot[i, None] < high[s])
        clear[i] = ~np.any(beside & across, axis=1)
    return [p for p, keep in zip(plants, clear) if keep]


def build(ext, pit, left, right, zones, plan, seed, first_material):
    """Write the shared models with all their places, and return the parts that belong in the track file: (materials,
    images, nodes). Completes the TreeFX list in plan."""
    sides = left, right
    coast, bent, discs = settle(pit, sides, zones, plan, seed)
    songhalong.clear_trees(plan, coast.plots+[(x, z, r) for x, z, r, _ in discs])
    plants = plan["trees"]+coast.plants+_greenery(coast.rocks, bent, pit, seed)
    walk = pavement(pit.deck.distance, zones, plan.get("room", songscenery.FIELD))
    plan["trees"] = _clear_road(plants, pit, sides, walk)
    x, z = plan["terrain"][:2]
    rows = coast.rocks+coast.rows
    KIT.library(ext, rows, bent, sea=round(plan["sea"], 3), bounds=[float(v) for v in (x[0], z[0], x[-1], z[-1])], music=plan.get("music"))
    songrooms.write(ext, coast.rows, "amalfi")
    (ext/"map2lap_amalfi.png").write_bytes(songhalongbay.chart(plan, coast.rocks))
    shop = KIT.shop(first_material)
    stone, walk = shop.get("stone"), shop.get("concrete")
    water, image = songhalongbay.water_material("amalfi", (18, 62, 104))
    rail = songalpine._material("amalfi_parapet", songrails.sheet("amalfi"))
    first = first_material+len(shop.materials)
    paint = [*shop.materials, water, songscenery._light_material("amalfi_lantern_core", (.9, .55, .22)),
             songscenery._light_material("amalfi_tunnel_lens", (26., 21., 14.)), rail]
    nodes, seaside = [], int(plan["side"])
    for sign, rim in zip((-1, 1), sides):
        d = pit.deck.distance
        low = np.full_like(d, PLINTH) if sign == seaside else np.maximum(KERB, .48*songcostiera.built(d, zones, 12.))
        nodes += songmorocco._walk(pit, rim, sign, zones, stone, plan, low)
        if sign == seaside:
            nodes += _parapet(pit, rim, sign, first+3)
    nodes += songhalongbay.sea(plan, first, "amalfi")
    nodes += songhalong._walks(pit, sides, plan["bores"], walk)
    nodes += songhalong._cores(coast.lamps, first+1, "amalfi")
    if len(coast.tunnel_lamps):
        nodes += songscenery._quads("nocol_amalfi_tunnel_lens", first+2, coast.tunnel_lamps)
    return paint, [*shop.images.items(), image, songstructures.diffuse_texture("amalfi_rail", "amalfi", songrails.sheet("amalfi"))], nodes


def _greenery(rows, bent, pit, seed):
    """Macchia and a few pines on the backs of the tunnel headlands and the nearest sea stacks: TreeFX list."""
    return songhalongbay.greenery(rows, bent, pit, seed, (("amalfi_macchia", 1.2, 2.8, .66), ("amalfi_broom", 1., 1.8, .84), ("amalfi_pine", 5., 9., 1.)),
                                  songcostiera.plant)


def fittings(pit, first_material, line_material):
    """See songhalong.fittings."""
    return songhalong.fittings(pit, first_material, line_material, KIT, "stone")


def timing(pit, title, data, materials, textures):
    """See songhalong.timing."""
    return songhalong.timing(pit, title, data, materials, textures, kit=KIT, captions=("PARTENZA", "TRAGUARDO"), ground=(28, 70, 138))
