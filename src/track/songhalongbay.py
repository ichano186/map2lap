"""The bay of Ha Long: limestone towers, junks, trawlers, floating villages and the water itself.

Towers stand where a height grid could not carry them. They crowd the coast, squeeze the road between them, span it as
an arch and close the horizon. Everything is a (role, position, axes) row for songhalongkit.library.
"""

import io

import numpy as np
from PIL import Image

from track import obj_to_kn5, songalpine, songbuild, songhalongkit, songkarst, songorbit, songpit, songtown

UP = songtown.UP
# (name, share near the road, lowest and highest scale there).
KINDS = (("needle", .20, .6, 1.25), ("stack", .17, .55, 1.15), ("dome", .15, .5, 1.05), ("wall", .12, .55, 1.),
         ("fin", .16, .55, 1.2), ("table", .08, .5, .95), ("islet", .12, .6, 1.5))
# Horizontal room kept to the barrier in metres, and free height over the road under an arch.
ASIDE, OVERHEAD = 1.6, 6.5
# The towers beyond the ground: to HORIZON metres from it, where the haze takes them.
HORIZON = 3300.
# Pixels a side of the map that tells the water shader the depth and the wind where the rice grows.
CHART = 1024
FATHOMS = 12.  # depth in metres that the chart's red channel spans


def _turned(angle):
    """Axes of a model turned about the vertical. Pure."""
    return songtown.basis(np.array([np.sin(angle), 0., np.cos(angle)]))


class Road:
    """Clearances to every leg of the road, its barriers and the pit. All in horizontal metres."""

    def __init__(self, pit, sides):
        self.pit = pit
        self.centre = pit.deck.centre
        self.rims = np.stack([np.linalg.norm((r-self.centre)[:, [0, 2]], axis=1) for r in sides])
        self.reach = self.rims.max(axis=0)

    def gap(self, x, z):
        """(Distance to the nearest road centre, its row). Pure."""
        away = np.hypot(self.centre[:, 0]-x, self.centre[:, 2]-z)
        k = int(np.argmin(away))
        return away[k], k

    def free(self, points, aside=ASIDE, overhead=OVERHEAD):
        """Whether solid points (n, 3) leave the road, both barriers and its headroom alone. Pure."""
        lo, hi = points.min(axis=0)-60., points.max(axis=0)+60.
        c = self.centre
        near = np.flatnonzero((c[:, 0] > lo[0]) & (c[:, 0] < hi[0]) & (c[:, 2] > lo[2]) & (c[:, 2] < hi[2]))
        if not len(near):
            return True
        away = np.hypot(points[:, None, 0]-c[None, near, 0], points[:, None, 2]-c[None, near, 2])
        under = points[:, None, 1] < c[None, near, 1]+overhead
        return not np.any((away < self.reach[near]+aside) & under)


def _place(role, foot, frame, scale):
    """A library row for one model, and its corner points in the world. Pure."""
    rows = []
    songtown.put(rows, role, foot, frame, scale)
    return rows[0], songhalongkit.solids()[role]*scale @ frame+foot


def _radius(role):
    """Radius in metres of the waterline of a tower at scale one. Pure."""
    p = songhalongkit.solids()[role]
    ring = p[abs(p[:, 1]) < 4.]
    return float(np.hypot(ring[:, 0], ring[:, 2]).max())


def _footing(grid, role, foot, frame, scale, level):
    """Height for a tower whose sunken foot reaches the ground all round, or None on a slope too steep. Pure."""
    p = songhalongkit.solids()[role]*scale
    ring = p[abs(p[:, 1]) < 4.*scale] @ frame+foot
    h = songkarst.height(grid, ring[:, 0], ring[:, 2])
    low, high = h.min(), h.max()
    if low < level-1.:
        # In the water, or on the shore with its foot in it.
        return level
    # The foot goes 14 m down at scale one. Keep two of them in the ground.
    return low+min(4.*scale, .25*(high-low)) if high-low < 26.*scale else None


def arches(road, sites, grid):
    """Rock arches over the road at the deck stations of songkarst.headlands: [(row, points, foot, radius)]. Pure."""
    result, deck = [], road.pit.deck
    for s in sites:
        centre, right, _ = deck.frame(s)
        frame = songtown.basis(np.cross(right, UP))
        rows = (deck.distance > s-32.) & (deck.distance < s+32.)
        base = deck.centre[rows, 1].min()-1.2
        for scale in (1., 1.12, 1.25):
            foot = np.array([centre[0], base, centre[2]])
            row, points = _place("arch", foot, frame, scale)
            legs = points[points[:, 1] < base-10.*scale]
            ground = songkarst.height(grid, legs[:, 0], legs[:, 2])
            if (ground-legs[:, 1]).min() > 0. and road.free(points):
                result.append((row, points, foot, _radius("arch")*scale))
                break
    return result


def _bend(p, n, deck, station, wide, deep):
    """A mesh of the straight tunnel mountain laid along the road: (positions from the road at station, normals). Pure.

    wide: factor across the road. deep: factor on everything below the road, to reach the ground."""
    at = np.clip(station+p[:, 2], 0., deck.distance[-1])
    centre, right, _ = deck.frame(at)
    side = right*[1., 0., 1.]
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    # Up x ahead points to the left of travel, as in songtown.basis: the triangles keep their winding.
    side, ahead = -side, np.cross(-side, UP)
    # Beyond either end of the deck the mountain runs straight on.
    over = station+p[:, 2]-at
    height = np.where(p[:, 1] < 0., deep*p[:, 1], p[:, 1])
    foot = deck.frame(station)[0]
    points = centre-foot+wide*p[:, :1]*side+height[:, None]*UP+over[:, None]*ahead
    return points, n[:, :1]*side+n[:, 1:2]*UP+n[:, 2:]*ahead


def tunnels(road, sites, plan):
    """Mountains over the road at the stations of songkarst.tunnels: [(row, meshes, discs)], meshes per level and their
    foot in the world, discs as towers returns them. Pure."""
    result, deck, grid = [], road.pit.deck, plan["terrain"][:3]
    for number, s in enumerate(sites):
        songbuild.checkpoint()
        foot = deck.frame(s)[0]
        rows = abs(deck.distance-s) < songkarst.TUNNEL+4.
        # A metre and a half between the kerb and the rock, which stands up to a metre in front of the drawn bore.
        wide = max(1., (road.reach[rows].max()+2.5)/songhalongkit.BORE)
        p, n = songhalongkit.karst()["tunnellod"][:2]
        low = p[:, 1] < p[:, 1].min()+3.
        points = _bend(p, n, deck, s, wide, 1.)[0][low]+foot
        ground = np.maximum(songkarst.height(grid, points[:, 0], points[:, 2]), plan["sea"]-4.)
        deep = max(1., float((1.+(points[:, 1]-ground+2.)/-p[low, 1].clip(None, -1.)).max()))
        meshes = {"foot": foot}
        for level in ("", "lod", "far"):
            p, n, uv, t = songhalongkit.karst()["tunnel"+level]
            meshes[level] = (*_bend(p, n, deck, s, wide, deep), uv, t)
        discs = []
        for along in (-60., -20., 20., 60.):
            c = deck.frame(s+along)[0]
            discs.append((c[0], c[2], 56.*wide, foot[1]))
        row = []
        songtown.put(row, f"tunnel{number}", foot, np.eye(3))
        result.append((row[0], meshes, discs))
    return result


def _candidates(road, bay, rng):
    """Endless (role, x, z, angle, scale) proposals beside the road, one in four right behind the wall. bay: side of the
    water along the road (songkarst.seaward), where the towers keep their distance. Pure given rng."""
    deck = road.pit.deck
    shares = np.array([k[1] for k in KINDS])
    while True:
        name, _, low, high = KINDS[rng.choice(len(KINDS), p=shares/shares.sum())]
        s = rng.uniform(0., deck.distance[-1])
        centre, right, _ = deck.frame(s)
        scale = rng.uniform(low, high)
        # One in four hugs the wall. The rest thin out over the bay.
        hug = rng.random() < .27
        rim = np.interp(s, deck.distance, road.reach)
        out = rim+_radius(name)*scale+rng.uniform(2., 10.) if hug else rim+45.+420.*rng.random()**1.5
        side = rng.choice((-1., 1.))
        if side*np.interp(s, deck.distance, bay) > 0. and out < rim+130. and rng.random() < .8:
            continue
        p = centre+side*out*right
        yield name, p[0], p[2], rng.uniform(0., 2.*np.pi), scale*(1. if out < 160. else 1.3), s


def towers(pit, sides, zones, plan, seed):
    """Limestone towers on the coast and out to the horizon: (rows, [(x, z, radius, height at the waterline)])."""
    road, grid, level = Road(pit, sides), plan["terrain"][:3], plan["sea"]
    rng = songorbit._random(seed, "halong/towers")
    x, z = grid[:2]
    placed = arches(road, plan["headlands"], grid)
    rows = [row for row, *_ in placed]
    discs = [(foot[0], foot[2], radius, foot[1]) for _, _, foot, radius in placed]
    for row, _, circles in tunnels(road, plan["tunnels"], plan):
        rows.append(row)
        discs += circles
    wanted = int(np.clip(pit.deck.distance[-1]/24., 45, 330))
    proposals = _candidates(road, songkarst.seaward(pit.deck, seed), rng)
    for n in range(wanted*14):
        if len(rows) >= wanted:
            break
        if n % 64 == 0:
            songbuild.checkpoint()
        name, px, pz, angle, scale, s = next(proposals)
        radius = _radius(name)*scale
        gap, k = road.gap(px, pz)
        if name == "islet" and gap < 110.:
            # A rock of a few metres, made to be seen across the water.
            continue
        # The harbour in front of a village stays open, and so do the pit and the grid.
        if not songkarst.open_road(pit, zones, pit.deck.distance[k], 20.) and gap < 210.:
            continue
        if any(np.hypot(px-u, pz-v) < .72*(radius+r) for u, v, r, _ in discs):
            continue
        frame, foot = _turned(angle), np.array([px, 0., pz])
        base = _footing(grid, name, foot, frame, scale, level)
        if base is None:
            continue
        foot[1] = base
        row, points = _place(name, foot, frame, scale)
        if gap < 330. and not road.free(points):
            continue
        rows.append(row)
        discs.append((px, pz, radius, base))
    rows += horizon(x, z, level, discs, rng)
    return rows, discs


def horizon(x, z, level, discs, rng):
    """Large towers in loose chains out in the sea beyond the ground: library rows. Extends discs."""
    middle = np.array([x.mean(), z.mean()])
    half = np.array([np.ptp(x), np.ptp(z)])/2.
    names = ("dome", "wall", "stack", "table", "fin", "needle")
    rows = []
    # About one chain of islands per 450 m of shoreline seen from the road.
    chains = int(np.clip((half.sum()*4.+8.*HORIZON*.5)/480., 24, 60))
    for _ in range(chains):
        side = rng.integers(4)
        along, out = rng.uniform(-1., 1.), 90.+(HORIZON-90.)*rng.random()**1.4
        axis = side % 2
        p = np.empty(2)
        p[axis] = middle[axis]+(1 if side < 2 else -1)*(half[axis]+out)
        p[1-axis] = middle[1-axis]+along*(half[1-axis]+.75*HORIZON)
        lie = rng.uniform(0., np.pi)
        for k in range(rng.integers(1, 6)):
            name = names[rng.integers(len(names))]
            scale = rng.uniform(.9, 1.7)*(1.+.35*out/HORIZON)
            q = p+k*rng.uniform(70., 120.)*np.array([np.cos(lie), np.sin(lie)])+rng.normal(size=2)*22.
            radius = _radius(name)*scale
            if np.all(abs(q-middle) < half+radius) or any(np.hypot(q[0]-u, q[1]-v) < .8*(radius+r) for u, v, r, _ in discs):
                continue
            songtown.put(rows, name, np.array([q[0], level, q[1]]), _turned(rng.uniform(0., 2.*np.pi)), scale)
            discs.append((q[0], q[1], radius, level))
    return rows


# Plant, lowest and highest height in metres, and the running share of the plants on the rocks.
LEDGES = (("halong_bush", 1.5, 3.6, .62), ("halong_fan", 2.2, 5., .84), ("alpine_ash", 3.5, 6.5, 1.))


def greenery(rows, bent, pit, seed, kinds=LEDGES, plant=songkarst.plant):
    """Bushes, fan palms and small trees on the ledges and summits of the towers a driver sees up close: TreeFX list. bent: the
    meshes of this track's tunnels by role. kinds: as LEDGES. plant: the design's own placement."""
    rng = songorbit._random(seed, "halong/ledges")
    centre = pit.deck.centre[::4]
    result = []
    for row in rows:
        foot, frame = np.array(row[1:4]), np.array(row[4:13]).reshape(3, 3)
        gap = np.hypot(centre[:, 0]-foot[0], centre[:, 2]-foot[2]).min()
        if row[0] not in (*songhalongkit.TOWERS, *bent) or gap > 380.:
            continue
        songbuild.checkpoint()
        p, n, _, faces = bent[row[0]]["lod"] if row[0] in bent else songhalongkit.karst()[row[0]+"lod"]
        corners, scale = p[faces], np.linalg.norm(frame[0])
        flat = np.flatnonzero((n[faces].mean(axis=1)[:, 1] > .62) & (corners[:, :, 1].min(axis=1) > 3.5))
        if not len(flat):
            continue
        area = np.linalg.norm(np.cross(corners[flat, 1]-corners[flat, 0], corners[flat, 2]-corners[flat, 0]), axis=1)
        count = int((60 if gap < 190. else 26)*min(1.6, scale*scale*1.3))
        if row[0] in bent:
            # A whole mountain, with jungle on its back.
            count = 420
        for k in flat[rng.choice(len(flat), count, p=area/area.sum())]:
            weight = rng.dirichlet((1., 1., 1.))
            pos = (weight @ corners[k]) @ frame+foot-.12*UP
            roll = rng.random()
            name, low, high, _ = next(kind for kind in kinds if roll < kind[3])
            result.append(plant(name, pos, rng.uniform(low, high), rng))
    return result


class Water:
    """Free sea surface inside the ground: where a hull has depth, distance to towers, the road and other hulls."""

    def __init__(self, road, plan, discs):
        self.road, self.grid, self.level = road, plan["terrain"][:3], plan["sea"]
        self.taken = [(u, v, r) for u, v, r, _ in discs]

    def deep(self, x, z, radius, depth):
        """Whether the bed lies depth metres down all round. Pure."""
        a = np.linspace(0., 2.*np.pi, 9)
        px, pz = np.r_[x, x+radius*np.cos(a)], np.r_[z, z+radius*np.sin(a)]
        gx, gz = self.grid[:2]
        if px.min() <= gx[0] or px.max() >= gx[-1] or pz.min() <= gz[0] or pz.max() >= gz[-1]:
            return False
        return songkarst.height(self.grid, px, pz).max() < self.level-depth

    def take(self, x, z, radius, depth=1.6, air=2.):
        """Reserve a berth if it is free."""
        if not self.deep(x, z, radius, depth):
            return False
        if any(np.hypot(x-u, z-v) < radius+r+air for u, v, r in self.taken):
            return False
        self.taken.append((x, z, radius))
        return True


def _cycle(names, rng):
    """Each name in turn from a random start, so a short road shows every model before one comes back."""
    names = list(names)
    k = rng.integers(len(names))
    while True:
        yield names[k % len(names)]
        k += 1


def floating_village(water, x, z, look, houses, craft, rows, rng, count=11):
    """Rafts in loose rows around x, z with their boats alongside. Appends to rows; returns the number of houses."""
    frame, done = songtown.basis(look), 0
    slots = [(i, j) for j in range(3) for i in range(-3, 4)]
    rng.shuffle(slots)
    for i, j in slots:
        if done == count:
            break
        p = np.array([x, water.level, z])+frame[0]*(i*14.+7.*(j % 2)+rng.uniform(-1.5, 1.5))+frame[2]*(j*15.+rng.uniform(-2., 2.))
        if not water.take(p[0], p[2], 5.6, 1.2, .6):
            continue
        done += 1
        turn = frame if rng.random() < .75 else frame*[[-1.], [1.], [-1.]]
        songtown.put(rows, next(houses), p, turn)
        for _ in range(rng.integers(1, 3)):
            a = rng.uniform(0., 2.*np.pi)
            q = p+9.2*np.array([np.cos(a), 0., np.sin(a)])
            if water.take(q[0], q[2], 2.4, .8, .4):
                songtown.put(rows, next(craft), q, _turned(rng.uniform(0., 2.*np.pi)))
    return done


def fleet(pit, sides, zones, plan, seed, discs):
    """Everything that floats inside the ground: library rows. The largest and nearest berths go first."""
    road = Road(pit, sides)
    water = Water(road, plan, discs)
    rng = songorbit._random(seed, "halong/fleet")
    deck, rows = pit.deck, []
    houses = _cycle(("float1", "float2", "float3", "float4"), rng)
    craft = _cycle(("sampan1", "basket", "sampan2", "basket", "sampan1"), rng)
    junks, trawlers = _cycle(("junk1", "junk1", "junk2"), rng), _cycle(("trawler1", "trawler2", "trawler3"), rng)

    def offshore(s, low, high, tries=24):
        """Points beside the road at a deck station, nearest first."""
        centre, right, _ = deck.frame(s)
        for out in np.linspace(low, high, tries//2):
            for sign in rng.permutation((-1., 1.)):
                yield centre+sign*out*right, sign*right
    # Villages lie off every town and about each kilometre along the open coast.
    sites = [(a+b)/2.+t for a, b in zones for t in (-90., 90.)]
    sites += [s for s in np.arange(300., deck.distance[-1], 950.) if not any(abs(s-t) < 420. for t in sites)]
    for s in sites:
        songbuild.checkpoint()
        for p, look in offshore(float(np.clip(s, 5., deck.distance[-1]-5.)), 62., 210.):
            if water.deep(p[0], p[2], 20., 1.2) and floating_village(water, p[0], p[2], look, houses, craft, rows, rng) > 3:
                break
    for s in np.arange(120., deck.distance[-1], 210.):
        for p, _ in offshore(s+rng.uniform(-60., 60.), 75.+rng.uniform(0., 90.), 380.):
            if water.take(p[0], p[2], 15., 2.4, 14.):
                songtown.put(rows, next(junks), [p[0], water.level, p[2]], _turned(rng.uniform(0., 2.*np.pi)), rng.uniform(.95, 1.2))
                break
    for s in np.arange(60., deck.distance[-1], 170.):
        for p, _ in offshore(s+rng.uniform(-50., 50.), 55.+rng.uniform(0., 60.), 260.):
            if water.take(p[0], p[2], 8., 1.6, 5.):
                songtown.put(rows, next(trawlers), [p[0], water.level, p[2]], _turned(rng.uniform(0., 2.*np.pi)))
                break
    for s in np.arange(30., deck.distance[-1], 80.):
        for p, _ in offshore(s+rng.uniform(-30., 30.), 46.+rng.uniform(0., 50.), 200.):
            if water.take(p[0], p[2], 3.4, .8, 3.):
                songtown.put(rows, next(craft), [p[0], water.level, p[2]], _turned(rng.uniform(0., 2.*np.pi)))
                break
    return rows


def _outline(row):
    """(x, z, waterline radius in metres at 64 angles) of a tower's library row. Pure."""
    foot, frame = np.array(row[1:4]), np.array(row[4:13]).reshape(3, 3)
    p = songhalongkit.solids()[row[0]]
    ring = p[abs(p[:, 1]) < 2.5] @ frame
    turn = (np.arctan2(ring[:, 2], ring[:, 0])/(2.*np.pi) % 1.)*64.
    reach = np.hypot(ring[:, 0], ring[:, 2])
    k = turn.astype(int) % 64
    # The smallest radius of each sector: the undercut line where the water meets the rock.
    near = np.full(64, np.inf)
    np.minimum.at(near, k, reach)
    known = np.flatnonzero(np.isfinite(near))
    return foot[0], foot[2], np.interp(np.arange(64), known, near[known], period=64)


def chart(plan, rows):
    """What the shaders need to know of the ground: red the depth over FATHOMS, green the rice, blue how close
    a tower is that the water mirrors, over the terrain's rectangle with low z on top. PNG bytes. Pure."""
    x, z, y, _ = plan["terrain"]
    u, v = np.linspace(x[0], x[-1], CHART), np.linspace(z[0], z[-1], CHART)
    i = np.clip(np.round((u-x[0])/(x[1]-x[0])).astype(int), 0, len(x)-1)
    j = np.clip(np.round((v-z[0])/(z[1]-z[0])).astype(int), 0, len(z)-1)
    depth = (plan["sea"]-y[np.ix_(j, i)]).astype(float)
    mirror = np.zeros_like(depth)
    # The notch at a tower's foot is shallow: foam gathers there too.
    for row in rows:
        if row[0] not in songhalongkit.TOWERS or abs(row[2]-plan["sea"]) > .5:
            continue
        a, b, line = _outline(row)
        radius = line.max()
        reach = 2.6*radius+14.
        south = slice(*np.searchsorted(v, (b-reach, b+reach)))
        cols = slice(*np.searchsorted(u, (a-reach, a+reach)))
        if depth[south, cols].size:
            du, dv = u[None, cols]-a, v[south, None]-b
            ring = np.hypot(du, dv)-np.interp((np.arctan2(dv, du)/(2.*np.pi) % 1.)*64., np.arange(64), line, period=64)
            mirror[south, cols] = np.maximum(mirror[south, cols], 1.-np.maximum(ring, 0.)/(1.7*radius))
            depth[south, cols] = np.minimum(depth[south, cols], np.maximum(.35, 1.7*ring))
    pixels = np.stack((depth/FATHOMS, plan["rice"][np.ix_(j, i)], mirror), axis=2)
    stream = io.BytesIO()
    Image.fromarray((255.*np.clip(pixels, 0., 1.)).round().astype("uint8")).save(stream, "PNG")
    return stream.getvalue()


def sea(plan, material, world="halong"):
    """The water: one flat sheet to beyond the horizon towers, in cells so that AC can sort it. Pure."""
    x, z = plan["terrain"][:2]
    far = np.array([700., 1800., 3600., 6500.])
    u, v = (np.r_[a[0]-far[::-1], np.linspace(a[0], a[-1], max(3, int(np.ptp(a)//400.)+1)), a[-1]+far] for a in (x, z))
    points = np.stack(np.meshgrid(u, v), axis=2).reshape(-1, 2)
    j, i = np.mgrid[:len(v)-1, :len(u)-1].reshape(2, -1)
    a = j*len(u)+i
    faces = np.stack((a, a+len(u), a+1, a+1, a+len(u), a+len(u)+1), axis=1).reshape(-1, 3)
    solid = np.column_stack((points[:, 0], np.full(len(points), plan["sea"]), points[:, 1]))
    return obj_to_kn5.mesh_nodes(f"nocol_{world}_sea", material, True, solid, points/12., faces, up=True)


def water_material(world="halong", colour=(26, 112, 104)):
    """The base under the sea shader, and its flat colour: (material, image)."""
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), colour).save(stream, "PNG")
    return songalpine._material(world+"_water", world+"_water.png"), (world+"_water.png", stream.getvalue())
