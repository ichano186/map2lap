"""Norway: the ground of a winter coast road. Snowy walls of rock, the sea and its fjords, the sounds under the bridges,
the spurs over the tunnels and the quays of the villages.

songmars.terrain supplies the hillside that carries the road and songalpine's carver its rock faces. songnorwaycoast says
where the water and the places lie. Everything solid stands behind the collision line. Dimensions in metres."""
import io

import numpy as np
from PIL import Image

from track import obj_to_kn5, songalpine as mountain
from track import songalpinefarm, songbuild, songdesign, songnorwaycoast as coast, songorbit

STEEPEST = 1.7          # Gabbro walls of 60 degrees rise straight from the shore.
# Fresh snow, dark rock, wet shingle at the waterline and snow with stones showing through.
LAYERS, GRADE = songdesign.mountain("norway")
STONE = GRADE["G"][0]
CLIFFS = {source: (metres, (STONE, .18, *grade[2:]), contrast)
          for source, (metres, grade, contrast) in mountain.CLIFFS.items()}
CONFIG = """
[SHADER_REPLACEMENT_...]
MATERIALS = norway_terrain, norway_cliff_?
CAST_SHADOWS = TERRAIN

[TREES]
LIST_0 = trees/trees.txt

[INCLUDE: common/materials_track.ini]

[Material_Water]
Materials = norway_water
Type = SEA
UseRecommendedTextures = 1
"""
# Metres of ploughed snow between the shoulder and the guardrail, on open road, on a bridge and in a tunnel.
VERGE, KERB, WALK = 2.2, .7, 1.1
HELD = 45.               # A lake is at least twice this wide.
LEDGE = 2.5             # Ground kept behind the guardrail before the bank falls to the water.
BANK = .95              # Metres of fall per metre of the rocky bank.
SHELF = 34.             # Depth of the level ground behind the road in a village.
QUAY, APRON = 2.4, 17.  # Height of a village's quay over the water and its width.
# A tunnel's rock stands ROOF over the road at the portal and SPUR more in the middle.
ROOF, SPUR = 13., 34.
CEILING = 8.2           # Highest point of the bore over the road.
FJORD = 270.            # A lake's far shore begins this far from the road.
WATER = (16, 34, 46)
CHART, FATHOMS, CHART_FILE = 1024, 14., "map2lap_norway.png"
height = songalpinefarm.height


def relief(x, z, clearance, seed):
    """Low humps beside the road on songmars' coarse grid, and no ridge: shape raises the mountains. Pure."""
    rng = songorbit._random(seed, "norway/relief")
    humps = 5.*(mountain._noise(x, z, 95., rng)-.5)+2.*(mountain._noise(x, z, 40., rng)-.5)
    return mountain._smooth((clearance-22.)/50.)*humps, np.zeros_like(clearance)


def runoff(pit, field, items):
    """Verge width per row and side: narrower on bridges and in tunnels, the full field where the pit needs it. Pure."""
    d = pit.deck.distance
    width = np.full(len(d), VERGE)
    for kind, narrow in (("bridge", KERB), ("tunnel", WALK)):
        width -= coast.share(items, d, (kind,))*(VERGE-narrow)
    width = np.minimum(np.broadcast_to(field, (len(d), 2)), width[:, None])
    apron = pit.width(d)/23.5
    width[:, 1] += apron*(np.broadcast_to(field, (len(d), 2))[:, 1]-width[:, 1])
    return width


def massif(x, z, seed):
    """Height of the mountains over their feet: sharp ridges between broad cirques. Pure."""
    rng = songorbit._random(seed, "norway/massif")
    xx, zz = np.meshgrid(x, z)
    # Value noise shows its square lattice in a ridge. Bend the ground and turn every octave by another angle.
    xx, zz = (axis+150.*(mountain._noise(x, z, 520., rng)-.5)+50.*(mountain._noise(x, z, 170., rng)-.5) for axis in (xx, zz))
    total, weight, size = 0., 1., 1.
    for octave in range(4):
        turn = rng.uniform(0., np.pi)
        u, v = np.cos(turn)*xx+np.sin(turn)*zz, np.cos(turn)*zz-np.sin(turn)*xx
        crest = (1.-abs(2.*mountain._noise_at(u, v, 980./2.05**octave, rng)-1.))**1.7
        total, weight, size = total+size*weight*crest, np.clip(1.5*crest, 0., 1.), size*.46
    return 45.+390.*(total/1.8)**1.1*(.6+.4*mountain._noise(x, z, 1300., rng))


def _strayed(x, z, clearance, seed):
    """Rows and columns to look a point up at that wander off with its distance to the road, so that no shore and no
    watershed follows the straight line halfway between two roads. Pure."""
    rng = songorbit._random(seed, "norway/stray")
    pitch, reach = max(x[1]-x[0], z[1]-z[0]), np.clip((clearance-45.)/160., 0., 1.)
    j, i = np.mgrid[:len(z), :len(x)]
    step = [reach*(190.*(mountain._noise(x, z, 260., rng)-.5)+70.*(mountain._noise(x, z, 90., rng)-.5))/pitch for _ in range(2)]
    return (j+step[0]).round().astype(int).clip(0, len(z)-1), (i+step[1]).round().astype(int).clip(0, len(x)-1)


def _spread(mask, steps, grow):
    """mask grown (or shrunk) by steps cells in all eight directions. Beyond the border it counts as unset. Pure."""
    result = mask if grow else ~mask
    for _ in range(steps):
        wide = np.pad(result, 1, constant_values=not grow)
        result = np.logical_or.reduce([wide[1+a:1+a+mask.shape[0], 1+b:1+b+mask.shape[1]] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    return result if grow else ~result


def lakes(y, level, body, pitch):
    """Where the land can hold a lake: the ground y without any water must not lie below the bed, and there must be room.
    On a steep hillside between two legs of the road a lake would stand on a ledge above the lower one. Pure."""
    held = (body > 0) & (y > level-coast.BED-4.)
    steps = max(1, int(round(HELD/pitch)))
    kept = np.zeros(body.shape, bool)
    for k in np.unique(body[held]):
        own = held & (body == k)
        kept |= own & _spread(_spread(own, steps, False), steps+1, True)
    return kept


def basin(x, z, y, clearance, pit, rims, water, seed):
    """The coarse hillside y with mountains on the land's side and the water's bed on the other: (height, level of the
    water around each point, number of that water or -1 on dry land, share of open water, 0 to 1). Pure."""
    rng = songorbit._random(seed, "norway/basin")
    deck, noise, smooth = pit.deck, mountain._noise, mountain._smooth
    j, i, row, gap, _ = coast.nearest(x, z, clearance, deck, np.inf)
    across = coast.beside(x, z, i, j, row, deck)
    pitch = max(x[1]-x[0], z[1]-z[0])

    def field(values):
        """A value per grid point as the grid itself. Pure."""
        result = np.zeros(clearance.shape)
        result[j, i] = values
        return result[stray]
    stray = _strayed(x, z, clearance, seed)
    # Where two legs of the road meet, one's bay ends at the other's land: ease the step over some 60 m.
    bay = mountain._blur(field(smooth((across*water.side[row]+.15)/.9)), max(1, int(round(26./pitch))))
    level, body, rim = field(water.level[row]), field(water.body[row]).astype(int), field(rims[row]+LEDGE+pitch)
    peaks = massif(x, z, seed)
    mount = smooth((clearance-38.)/330.)*peaks
    kept = (body == 0) | lakes(y+(1.-bay)*mount, level, body, pitch)
    level, body = np.where(kept, level, water.sea), np.where(kept, body, -1)
    # Two waters of different height never touch: a neck of land divides them.
    soft = mountain._blur(level, max(1, int(round(40./pitch))))
    neck = smooth((abs(soft-level)-.4)/2.2)
    rise = np.where(kept, 1.-bay, 1.)*mount
    # A lake lies in a cirque, so mountains stand behind it as well. The open sea has only skerries.
    rise = np.maximum(rise, (body > 0)*bay*smooth((clearance-FJORD)/260.)*peaks)
    edge = np.minimum.outer(np.minimum(z-z[0], z[-1]-z), np.minimum(x-x[0], x[-1]-x))
    ground = y+rise
    bed = level-coast.BED
    fall = np.clip(1.15*np.maximum(ground-bed, 0.), 26., 300.)
    width = rim+7.*noise(x, z, 60., rng)
    land = 1.-smooth((clearance-width)/fall)
    wet = bay*(1.-neck)*np.where(body > 0, smooth((FJORD+150.-clearance)/130.), 1.)*(body >= 0)
    ground = ground+wet*(1.-land)*np.minimum(bed-ground, 0.)
    # Skerries: low backs of bare rock, washed smooth, and now and then a steep island.
    backs = smooth((noise(x, z, 105., rng)-.66)/.16)*(5.5+9.*noise(x, z, 47., rng))
    isle = smooth((noise(x, z, 420., rng)-.70)/.16)*smooth((clearance-190.)/120.)*.45*peaks
    off = wet*(1.-land)*smooth((clearance-rim-55.)/50.)*(body == 0)*smooth((edge-30.)/90.)
    ground = np.where(off*(backs+isle) > .2, np.maximum(ground, bed+off*(coast.BED-4.+backs+isle)), ground)
    # Towards the open sea the ground ends under water, out of sight.
    open_ = smooth(1.-(edge-20.)/110.)*(body == 0)*bay
    return ground+open_*np.minimum(bed-ground, 0.), level, body, wet


def shoreline(x, z, y, clearance, pit, rims, water, wet, seed):
    """The bank on the water's side on the fine grid: it falls LEDGE metres behind the guardrail at BANK metres per metre
    to the bed. songmars' slope starts level and would hide the water from a car. wet: basin's share of open water, so
    that the bank ends where the water does. Pure."""
    deck = pit.deck
    j, i, row, gap, other = coast.nearest(x, z, clearance, deck, 190.)
    across, d = coast.beside(x, z, i, j, row, deck), deck.distance[row]
    rng = songorbit._random(seed, "norway/shore")
    free = mountain._smooth((across*water.side[row]-.1)/.7)*mountain._smooth((other-gap-14.)/30.)
    free *= mountain._smooth((wet[j, i]-.15)/.6)
    free *= mountain._smooth((abs(pit.offset(d))-pit.access_end-20.)/50.)
    ragged = 6.*mountain._noise(x, z, 40., rng)[j, i]+3.*mountain._noise(x, z, 13., rng)[j, i]
    slope = BANK*(.8+.5*mountain._noise(x, z, 90., rng)[j, i])
    cap = deck.centre[row, 1]-.4-slope*np.maximum(gap-rims[row]-LEDGE-ragged*mountain._smooth((gap-rims[row])/15.), 0.)
    result = y.copy()
    result[j, i] += free*np.minimum(np.maximum(cap, water.level[row]-coast.BED)-y[j, i], 0.)
    return result


def spurs(x, z, y, clearance, pit, items, water, seed):
    """The coarse ground with a ridge of rock across the road at every tunnel, which falls into the water beside it.
    Pure."""
    result = y.copy()
    rng = songorbit._random(seed, "norway/spurs")
    rough = mountain._noise(x, z, 45., rng)
    for p in (p for p in items if p.kind == "tunnel"):
        size = p.half+170.
        u, v = slice(*np.searchsorted(x, [p.centre[0]-size, p.centre[0]+size])), slice(*np.searchsorted(z, [p.centre[2]-size, p.centre[2]+size]))
        along, away = p.local(*np.meshgrid(x[u], z[v]))
        inside = p.half-abs(along)
        top = np.where(inside > 0., ROOF+SPUR*mountain._smooth(inside/48.), ROOF+1.35*inside)+7.*(rough[v, u]-.3)
        slope = pit.deck.centre
        # The ridge follows the road's own grade and ends in the water. Inland it joins the mountain.
        road = np.interp(p.station+along, pit.deck.distance, slope[:, 1])
        seawards = np.maximum(away*p.sign-24., 0.)
        drop = np.where(away*p.sign > 0., .62*seawards+.0035*seawards**2, .48*np.maximum(-away*p.sign-60., 0.))
        result[v, u] = np.maximum(result[v, u], road+top-drop)
    return result


def _tunnel_rock(x, z, clearance, pit, items):
    """Grid points whose nearest stretch of road runs inside a tunnel: (rows, columns, deck row, distance to it). Pure."""
    j, i, row, gap, _ = coast.nearest(x, z, clearance, pit.deck, 64.)
    inside = np.zeros(len(row), bool)
    for p in items:
        if p.kind == "tunnel":
            inside |= abs(pit.deck.distance[row]-p.station) < p.half
    return j[inside], i[inside], row[inside], gap[inside]


def sounds(x, z, y, items, water, seed):
    """Cut the sound under every bridge into the fine ground. Pure."""
    y, rng = y.copy(), songorbit._random(seed, "norway/sounds")
    rough, bend = mountain._noise(x, z, 24., rng)-.5, mountain._noise(x, z, 110., rng)-.5
    for p in (p for p in items if p.kind == "bridge"):
        size = max(p.half, *p.reach)+90.
        i, j = slice(*np.searchsorted(x, [p.centre[0]-size, p.centre[0]+size])), slice(*np.searchsorted(z, [p.centre[2]-size, p.centre[2]+size]))
        along, away = p.local(*np.meshgrid(x[i], z[j]))
        off = mountain._smooth((abs(away)-22.)/70.)
        along = along+off*130.*bend[j, i]
        reach = np.where(away < 0, *p.reach)
        half = p.half*(1.-.4*np.clip(abs(away)/reach, 0., 1.)**1.5)
        t = abs(along)/half
        bed = p.centre[1]-p.height-coast.BED
        # Steep banks of bare rock, a little broken, up to the abutments. Behind them and at its ends the valley rises
        # until it meets the hill, so that nothing marks where the cut stops.
        bank = mountain._smooth((t-.66)/.34)*(p.centre[1]-bed+2.)+9.*rough[j, i]*mountain._smooth(4.*(1.-t))
        bank += 1.25*half*np.maximum(t-1., 0.)+1.1*np.maximum(abs(away)-.62*reach, 0.)*(1.+.8*rough[j, i])
        y[j, i] = np.minimum(y[j, i], np.where(size-np.maximum(abs(along), abs(away)) > 8., bed+bank, np.inf))
    return y


def quayside(rise, pitch):
    """Metres from the guardrail to the foot of the bank above a quay, for a road that lies rise metres over it.

    The bank begins one cell of the ground behind the rail: nearer, its triangles would cut the retaining wall into teeth.
    Pure."""
    return 1.5*pitch+np.maximum(rise-.4, 0.)/.9


def dams(y, level, clear, pitch, rng_noise):
    """Hold every lake in: where the water of a neighbour stands lower, a ragged sill rises over the lake's level. clear:
    share of each point that is free of the road. rng_noise: 0 to 1 per point. Pure."""
    low, crest = np.pad(level, 1).astype(float), np.full(level.shape, -np.inf)
    # Outside the ground there is no water at all, so its border holds the lake as well.
    low[[0, -1]], low[:, [0, -1]] = level.min(), level.min()
    for ring in range(max(3, int(round(26./pitch)))):
        low = np.minimum.reduce([low, *(np.roll(low, s, a) for a in (0, 1) for s in (-1, 1))])
        near = low[1:-1, 1:-1] < level-.5
        # Two cells of crest, then a slope of one to one into the lake.
        height = level+2.5+9.*rng_noise-1.1*pitch*max(0, ring-1)
        crest = np.where(near & np.isneginf(crest), height, crest)
    return y+clear*np.maximum(crest-y, 0.)


def divides(x, z, y, level, clearance, seed):
    """The coarse ground with a mountain ridge between two waters of different height. Without it the ground between a high
    lake and the valley beside it would be one sheer wall. level: height of the water around each point. Its flanks fall
    to both sides, about 45 degrees steep, and end ahead of the road on either side. Pure."""
    rng = songorbit._random(seed, "norway/divides")
    noise, pitch = mountain._noise, max(x[1]-x[0], z[1]-z[0])
    around = np.stack([np.pad(level, 1, mode="edge")[1+b:1+b+len(z), 1+a:1+a+len(x)] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    high, drop = around.max(axis=0), np.ptp(around, axis=0)
    crest = high+5.+(.10+.45*noise(x, z, 130., rng)**2+.10*noise(x, z, 45., rng))*np.minimum(drop, 240.)
    ridge = np.pad(np.where(drop > .5, crest, -np.inf), 1, constant_values=-np.inf)
    steep = pitch*(.75+.7*noise(x, z, 85., rng))
    for _ in range(int(400./(.75*pitch))):
        near = np.maximum.reduce([np.roll(ridge, (a, b), (0, 1))[1:-1, 1:-1]-steep*np.hypot(a, b)
                                  for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b])
        ridge[1:-1, 1:-1] = np.maximum(ridge[1:-1, 1:-1], near)
    # The road keeps its open side: the mountain begins 45 metres beside it.
    room = np.maximum(level, y)+1.5*np.maximum(clearance-45., 0.)
    return np.maximum(y, np.minimum(ridge[1:-1, 1:-1], room))


def terraces(x, z, y, clearance, pit, rims, items, water):
    """Level ground for the villages: a shelf behind the road and, at a fishing village, a quay over the water. Returns the
    height and the share of each point in one. Pure."""
    deck, result, cover = pit.deck, y.copy(), np.zeros_like(y)
    towns = [p for p in items if p.kind == "village"]
    if not towns:
        return result, cover
    j, i, row, gap, other = coast.nearest(x, z, clearance, deck, rims.max()+95.)
    across, d, smooth = coast.beside(x, z, i, j, row, deck), deck.distance[row], mountain._smooth
    out = gap-rims[row]
    for p in towns:
        inside = smooth((p.half+26.-abs(d-p.station))/26.)*smooth((other-gap-10.)/20.)
        inland = across != p.sign
        share = inside*np.where(inland, smooth((SHELF+15.-out)/15.), 0.)
        lawn = deck.centre[row, 1]-.3+.03*np.maximum(out, 0.)
        if p.role == "farm":
            # The fields fall gently towards the water before the bank begins.
            share = np.maximum(share, inside*np.where(inland, 0., smooth((SHELF-out)/14.)))
            lawn = np.where(inland, lawn, deck.centre[row, 1]-.3-.09*np.maximum(out, 0.))
        else:
            quay = water.level[row]+QUAY
            foot = quayside(deck.centre[row, 1]-quay, max(x[1]-x[0], z[1]-z[0]))
            flat = np.where(out < foot, quay+.9*(foot-out), quay).clip(None, deck.centre[row, 1]-.4)
            # Beyond the quay's edge the bottom is deep enough for a trawler.
            flat = np.where(out > foot+APRON, water.level[row]-6., np.maximum(flat, quay))
            share = np.where(inland, share, inside*smooth((foot+APRON+34.-out)/20.))
            lawn = np.where(inland, lawn, flat)
        here = result[j, i]+share*(lawn-result[j, i])
        result[j, i], cover[j, i] = here, np.maximum(cover[j, i], share)
    return result, cover


def shape(x, z, y, clearance, seed, plan, verge, trace):
    """The finished ground on the fine grid: (x, z, height, clearance). Keeps what lies in it in plan.

    verge: (pit, left, right, room) as songalpine.raised_verge takes them. plan["water"], plan["sites"]: songnorwaycoast."""
    pit, left, right = verge[:3]
    water, items, deck = plan["water"], plan["sites"], pit.deck
    rims = np.maximum(*(np.linalg.norm((r-deck.centre)[:, [0, 2]], axis=1) for r in (left, right)))
    y, level, body, wet = basin(x, z, y, clearance, pit, rims, water, seed)
    y = divides(x, z, y, level, clearance, seed)
    wet = wet*mountain._smooth((level+4.-y)/4.)
    y = spurs(x, z, y, clearance, pit, items, water, seed)
    # The carver leaves the ground beside the road alone. A tunnel's ridge is mountain right over it.
    open_ = clearance.copy()
    for p in (p for p in items if p.kind == "tunnel"):
        along, _ = p.local(*np.meshgrid(x, z))
        open_ += 70.*mountain._smooth((p.half-8.-abs(along))/12.)*(clearance < 90.)
    xf, zf, yf, _ = mountain.refine(x, z, y, open_, seed, trace)
    cf = mountain._linear(x, z, clearance, xf, zf)
    near = np.meshgrid(xf, zf)
    wet = height(x, z, wet, *near)
    # The two levels of neighbouring waters stay two levels: between them lies a neck of land.
    step = (len(xf)-1)//(len(x)-1)
    level = level[np.ix_((np.arange(len(zf))+step//2)//step, (np.arange(len(xf))+step//2)//step)]
    # The carver cuts gorges. Behind the shore they would become ponds in the middle of the land.
    yf = np.where(wet < .3, np.maximum(yf, height(x, z, y, *near)-6.), yf)
    rock = yf
    yf = shoreline(xf, zf, yf, cf, pit, rims, water, wet, seed)
    yf, town = terraces(xf, zf, yf, cf, pit, rims, items, water)
    yf = mountain.raised_verge(xf, zf, yf, *verge)
    j, i, row, _ = _tunnel_rock(xf, zf, cf, pit, items)
    yf[j, i] = np.maximum(rock[j, i], deck.centre[row, 1]+ROOF-1.)
    yf = sounds(xf, zf, yf, items, water, seed)
    pitch = max(xf[1]-xf[0], zf[1]-zf[0])
    ragged = mountain._noise(xf, zf, 60., songorbit._random(seed, "norway/dams"))
    yf = dams(yf, level, mountain._smooth((cf-rims.max()-5.)/12.), pitch, ragged)
    # A shallow that only just breaks the surface would flicker in the swell.
    yf = np.where(abs(yf-level+.2) < .5, level-.7, yf)
    plan.update(town=town, levels=level, bodies=(x, z, body), bay=wet)
    return xf, zf, yf, cf


def layers(x, z, y, clearance, town, level, seed, crest):
    """Weights of snow, rock, shingle and thin snow over stones, summing to 1. Pure."""
    rng = songorbit._random(seed, "norway/ground")
    noise, smooth = mountain._noise, mountain._smooth
    slope = np.hypot(*np.gradient(mountain._blur(y, max(1, int(round(3./(x[1]-x[0]))))), z, x))
    # Snow slides off at about 45 degrees, holds on ledges and collects in the gullies.
    rock = smooth((slope-.80+.20*crest+.30*(noise(x, z, 38., rng)-.5))/.34)
    # Steep faces are a mesh of their own, without the layer of thin snow. They stand in rock that reaches some metres
    # beyond them, so that both sides of the border wear the same.
    faces = (np.hypot(*np.gradient(y, z, x)) > np.tan(np.radians(mountain.CLIFF_ANGLE-4.))).astype("f")
    near = smooth(2.2*mountain._blur(faces, max(1, int(round(3./(x[1]-x[0]))))))
    rock = np.maximum(rock, near)
    # Waves and salt keep a band over the waterline bare.
    splash = 1.-smooth((y-level-1.1-2.2*noise(x, z, 30., rng))/1.1)
    splash *= smooth((level-y+30.)/4.)
    wet = splash*(1.-smooth((slope-.5)/.3))
    rock = np.maximum(rock, splash)*(1.-wet)
    thin = (1.-rock-wet)*smooth((noise(x, z, 60., rng)+.5*slope+.25*noise(x, z, 14., rng)-.86)/.22)
    thin = np.maximum(thin, (1.-rock-wet)*.75*town*smooth((noise(x, z, 19., rng)-.42)/.2))
    thin *= 1.-near
    return np.stack((1.-rock-wet-thin, rock, wet, thin)).clip(0., 1.)


def _colours(x, z, y, weights, seed, crest, level):
    """songalpine's tones with snow that stays white: its meadow would turn yellow on the dry ribs. Pure given seed."""
    rng = songorbit._random(seed, "norway/bake")
    snow, rock, wet, thin = weights
    tones = mountain._tones(x, z, y, np.stack((0.*snow, rock, wet+snow+thin, 0.*snow)), rng, crest)
    drift = 1.17+.05*mountain._noise(x, z, 34., rng)
    white = np.stack((.985*drift, 1.005*drift, 1.045*drift))
    colour = tones["colour"]*(1.+(snow+thin)*(white-1.))
    # Below the surface the bed darkens within a few metres.
    tones["colour"] = colour*(1.-.62*mountain._smooth((level-y)/3.))*(1.-.30*wet)
    return tones, rng


def _open_portals(nodes, pit, items, reach):
    """Remove the triangles of the terrain that would close a tunnel's bore. reach: half the width of the opening per deck
    row. The headwalls of songnorwaybridge cover the edge."""
    deck = pit.deck
    share = np.array([[a, b, 1.-a-b] for a in (0., .25, .5, .75, 1.) for b in (0., .25, .5, .75, 1.) if a+b <= 1.])
    for p in (p for p in items if p.kind == "tunnel"):
        rows = np.flatnonzero(abs(deck.distance-p.station) < p.half+16.)
        line, half = deck.centre[rows], reach[rows]
        low, high = line.min(axis=0)-20., line.max(axis=0)+20.
        for node in nodes:
            points = node.vertices["pos"].astype(float)
            if np.any(points.max(axis=0)[[0, 2]] < low[[0, 2]]) or np.any(points.min(axis=0)[[0, 2]] > high[[0, 2]]):
                continue
            faces = node.indices.reshape(-1, 3)
            corners = points[faces]
            close = np.flatnonzero(np.all((corners.max(axis=1) > low) & (corners.min(axis=1) < high), axis=1))
            if not len(close):
                continue
            spots = np.einsum("sk,nkd->nsd", share, corners[close]).reshape(-1, 3)
            away = np.hypot(spots[:, None, 0]-line[None, :, 0], spots[:, None, 2]-line[None, :, 2])
            k = away.argmin(axis=1)
            over = spots[:, 1]-line[k, 1]
            hit = (away[np.arange(len(k)), k] < half[k]) & (over > .05) & (over < CEILING+.6)
            gone = close[hit.reshape(-1, len(share)).any(axis=1)]
            node.indices = np.delete(faces, gone, axis=0).ravel()
    return [node for node in nodes if len(node.indices)]


def landscape(x, z, y, clearance, seed, material, plan=None, verge=None):
    """Terrain nodes with their maps and paints, as songalpine.landscape. Keeps ground, waters and trees in plan."""
    trace, plan = {}, {} if plan is None else plan
    xf, zf, yf, cf = shape(x, z, y, clearance, seed, plan, verge, trace)
    level = plan["levels"]
    weights = layers(xf, zf, yf, cf, plan["town"], level, seed, trace["crest"])
    plan["ground"] = plan["terrain"] = xf, zf, yf, cf
    from track import songnorwaytrees
    plan["trees"] = songnorwaytrees.trees(plan, verge, weights, seed)
    if "step" in plan:
        plan["step"]("song_cliffs")
    tones, rng = _colours(xf, zf, yf, weights, seed, trace["crest"], level)
    macro, mask = mountain._macro(xf, zf, tones["colour"], weights), mountain._mask(weights, rng)
    paint, images, nodes = mountain.bake(xf, zf, yf, cf, seed, material, tones, macro, mask, rng, world="norway",
                                         layers=LAYERS, cliffs=CLIFFS)
    pit, left, right = verge[:3]
    reach = np.maximum(*(np.linalg.norm((r-pit.deck.centre)[:, [0, 2]], axis=1) for r in (left, right)))
    nodes = _open_portals(nodes, pit, plan["sites"], reach+.7)
    paint.append(mountain._material("norway_water", "norway_water.png"))
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), WATER).save(stream, "PNG")
    images.append(("norway_water.png", stream.getvalue()))
    nodes += sheets(plan, material+len(paint)-1)
    return paint, images, nodes


def finish(base, dx, dz):
    """The ground material with this design's photo layers and its images."""
    return mountain.finish(base, dx, dz, layers=LAYERS, grade=GRADE)


# ---------------------------------------------------------------- water

def sheets(plan, material):
    """The surface of the sea, out to beyond the horizon, and of every lake as far as its shores. Pure."""
    x, z, body = plan["bodies"]
    xf, zf, yf, _ = plan["terrain"]
    water = plan["water"]
    nodes = _open_sea(x, z, water.sea, material)
    low = np.empty(body.shape)
    step = (len(xf)-1)//(len(x)-1)
    # The lowest ground around each coarse corner, so that no shore cell is missed.
    wide = np.pad(yf, step, mode="edge")
    low[:] = np.min([wide[step+dj:step+dj+len(zf):step, step+di:step+di+len(xf):step]
                     for dj in (-step, 0, step) for di in (-step, 0, step)], axis=0)
    for k, level in enumerate(water.levels):
        if k == 0:
            continue
        own = body == k
        # Beyond its own ground the sheet may only run into a bank. Over lower land it would hang in the air.
        held = own | (yf[::step, ::step] > level)
        cell = own & (low < level+.2)
        cell = cell[:-1, :-1] | cell[1:, :-1] | cell[:-1, 1:] | cell[1:, 1:]
        cell &= held[:-1, :-1] & held[1:, :-1] & held[:-1, 1:] & held[1:, 1:]
        j, i = np.nonzero(cell)
        if len(j):
            nodes += _cells(x, z, i, j, level, f"nocol_norway_water_{k}", material)
    return nodes


def _cells(x, z, i, j, level, name, material):
    """Level grid cells at columns i and rows j as KN5 meshes. Pure."""
    columns = len(x)
    corner = (j*columns+i)[:, None]+[0, 1, columns, columns+1]
    used, at = np.unique(corner, return_inverse=True)
    at = at.reshape(-1, 4)
    points = np.column_stack((x[used % columns], np.full(len(used), level), z[used//columns]))
    faces = at[:, [[0, 2, 1], [1, 2, 3]]].reshape(-1, 3)
    return obj_to_kn5.mesh_nodes(name, material, True, points, points[:, [0, 2]]/12., faces, up=True)


def _open_sea(x, z, level, material):
    """One flat sheet to beyond the horizon, in cells so that AC can sort it. Pure."""
    far = np.array([800., 2200., 4500., 9000.])
    u, v = (np.r_[a[0]-far[::-1], np.linspace(a[0], a[-1], max(3, int(np.ptp(a)//400.)+1)), a[-1]+far] for a in (x, z))
    j, i = np.mgrid[:len(v)-1, :len(u)-1].reshape(2, -1)
    return _cells(u, v, i, j, level, "nocol_norway_water_0", material)


def chart(plan):
    """What the water's shader needs of the ground: red the depth over FATHOMS, green the share of calm water in a fjord
    or a harbour, over the terrain's rectangle with low z on top. PNG bytes. Pure."""
    x, z, y, _ = plan["terrain"]
    u, v = np.linspace(x[0], x[-1], CHART), np.linspace(z[0], z[-1], CHART)
    i = np.clip(np.round((u-x[0])/(x[1]-x[0])).astype(int), 0, len(x)-1)
    j = np.clip(np.round((v-z[0])/(z[1]-z[0])).astype(int), 0, len(z)-1)
    at = np.ix_(j, i)
    depth = (plan["levels"]-y)[at]/FATHOMS
    lake = (plan["levels"] > plan["water"].sea+.1)[at]
    calm = np.maximum(.75*lake, mountain._blur(plan["town"][at], 8))
    pixels = np.stack((depth, calm, 0.*depth), axis=2)
    stream = io.BytesIO()
    Image.fromarray((255.*np.clip(pixels, 0., 1.)).round().astype("uint8")).save(stream, "PNG")
    return stream.getvalue()


def write(ext, plan):
    """Write the trees and the water's chart. Return the line for the log."""
    from track import songnorwaytrees
    (ext/CHART_FILE).write_bytes(chart(plan))
    placed = mountain.write_trees(ext, plan["trees"], songnorwaytrees.model)
    kinds = [p.role if p.kind == "village" else p.kind for p in plan["sites"]]
    return f"Norway: {', '.join(kinds)}; {len(plan['water'].levels)} waters; {placed or 'no trees'}"
