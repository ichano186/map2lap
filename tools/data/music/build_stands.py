"""Build the grandstands of five daylight designs: blender -b -P tools/data/music/build_stands.py [-- [--preview DIR] [names]]

Each goes to assets/music/<name>.glb in glTF axes and metres: x along the road, y up, the front at z = 0 looks to -z and
the rows rise away from the road. y = 0 is the road at the start line. A material's name is its paint in the design's own
kit, `banner` is the board that carries the title, seven times as wide as high. `lamp` is glass that throws light on the
rows by night: songstand and studio_rules read the places of the lamps from it. Lanterns, bulbs and windows only glow.
Morocco's stand is in build_medina_stand.py.

- amalfi_grandstand: stucco steps with majolica risers between two houses, a tiled dome in the middle. The hillside drops
  towards the sea by up to 31 m within the stand's depth, so it stands on two storeys of arches and a tall foot.
- halong_grandstand: three swept roofs on lacquered columns over a stone terrace, with silk lanterns.
- norway_grandstand: seven boathouses side by side under snow, their gables to the road.
- redwood_grandstand: log benches under a mossy shake roof on whole trunks, a carved bear at each end.
- touge_grandstand: a festival stand on tall timber stilts, since the slope falls away by up to 14 m behind the road.

With --preview the named stands are only rendered, and faces that AC would leave out shine magenta."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT/"src")]
import alpine_kit as kit  # noqa: E402
import build_alpine_pit as alpine  # noqa: E402
from alpine_kit import Mesh  # noqa: E402

X, Y, Z = np.eye(3)
HALF, BACK = 36., 10.6         # Half the length, and the back wall: room that every start has (songpit._stand_frame).
ROWS, RISE, TREAD = 8, .43, .86


def quad_up(m, key, x0, x1, y, z0, z1):
    """A level floor seen from above."""
    m.quad(key, [(x0, y, z0), (x0, y, z1), (x1, y, z1), (x1, y, z0)], grain=X)


def quad_front(m, key, x0, x1, y0, y1, z):
    """An upright face towards the road."""
    m.quad(key, [(x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z)], grain=-X)


def quad_side(m, key, x, z0, z1, y0, y1, out):
    """An upright face at x that looks along x to the side out. y1: its height at z0 and at z1."""
    a, b = y1 if isinstance(y1, tuple) else (y1, y1)
    q = [(x, y0, z0), (x, y0, z1), (x, b, z1), (x, a, z0)]
    m.quad(key, q if out < 0 else q[::-1], grain=Z)


def quad_back(m, key, x0, x1, y0, y1, z):
    """An upright face away from the road."""
    m.quad(key, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], grain=X)


def ceiling(m, key, x0, x1, y, z0, z1):
    """A level surface seen from below."""
    m.quad(key, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], grain=X)


def title(m, x, y, z, width, height):
    """The board that the build paints with the song's title: its middle at (x, y)."""
    a, b = width/2., height/2.
    m.quad("banner", [(x-a, y+b, z), (x+a, y+b, z), (x+a, y-b, z), (x-a, y-b, z)], grain=-X)


def lamp(m, x, y, z, metal="dark", drop=.5, size=.17):
    """A shade on a rod with the glass below it. y: the glass."""
    m.box(metal, (x, y+.16+drop/2., z), (.03, drop, .03))
    t = tau*np.arange(9)/8.
    for i in range(8):
        for a, b, way in ((.10, size+.10, 1), (.085, size+.08, -1)):   # The outside, and the inside a little smaller.
            face = [(x+r*cos(u), h, z+r*sin(u)) for r, h, u in ((b, y+.03, t[i+1]), (b, y+.03, t[i]), (a, y+.2, t[i]), (a, y+.2, t[i+1]))]
            m.quad(metal, face[::way])
    m.box("lamp", (x, y, z), (size, size, size))


def spans(low, high, aisles, wide=1.1):
    """The stretches of bench between low and high beside the aisles, mirrored for negative low. Pure."""
    stops = [low, *(v for a in aisles for v in (a-wide/2., a+wide/2.)), high]
    return list(zip(stops[::2], stops[1::2]))


def rows(m, low, high, floor, first, step, riser, seat, aisles=(), stair=None, sides=True):
    """Steps from low to high along x, both beside the pavilion and mirrored. seat(m, a, b, y, z) draws a stretch of
    bench. sides: close the ends below the steps. Returns the height of the gallery behind the last row."""
    for s in (-1, 1):
        a, b = (low, high) if s > 0 else (-high, -low)
        for k in range(ROWS):
            y, z = floor+RISE*(k+1), first+TREAD*k
            riser(m, a, b, y-RISE, y, z, k)
            quad_up(m, step, a, b, y, z, z+TREAD)
            for x, out in ((a, -1), (b, 1)) if sides else ():
                quad_side(m, step, x, z, BACK, y-RISE, y, out)
            for c, d in spans(low+.12, high-.12, aisles):
                seat(m, *((c, d) if s > 0 else (-d, -c)), y, z)
            for at in aisles:
                m.box(stair or step, (s*at, y-.75*RISE, z-.2), (1.05, RISE/2., .42))
    return floor+RISE*ROWS


def plain(key):
    """Risers of one paint."""
    return lambda m, a, b, y0, y1, z, _: quad_front(m, key, a, b, y0, y1, z)


def cushions(m, rng, a, b, y, z, keys, deep=.44, high=.10, chance=.6):
    """Cushions left on a bench whose top is at y."""
    n = max(1, round((b-a)/1.5))
    for k in range(n):
        if rng.random() < chance:
            w = rng.uniform(.5, (b-a)/n-.12)
            m.box(str(rng.choice(keys)), (a+(b-a)*(k+.5)/n+rng.uniform(-.05, .05), y+high/2., z), (w, high, deep), skip=((1, -1),))


# ---------------------------------------------------------------- Amalfi

def amalfi():
    """Stucco steps with painted tiles between two houses, lemon awnings, and a loggia under a majolica dome."""
    import amalfi_houses as houses
    import amalfi_street as street
    import halong_parts as hp
    deep, foot, houses.FOOT = 22., 33., 33.
    rng, m = np.random.default_rng(1953), hp.Part()
    loge, end, floor, first = 5.2, 29.4, 1.5, 2.2
    for s, name, look in ((-1, "stand-a", dict(floors=3, paint="rosa", shutters="greenpaint", ground="lemons", crown="parasol")),
                          (1, "stand-b", dict(floors=2, paint="giallo", shutters="bluepaint", ground="ceramic", crown="vault"))):
        part = hp.Part()
        houses.casa(part, name, w=6.4, d=BACK, blooms=0, **look)
        m.extend(part, (s*(end+3.2), 0., 0.))
    tiles = (("majblue", "white"), ("majgreen", "lemoncloth"), ("majblue", "lemoncloth"), ("white", "majgreen"))

    def riser(m, a, b, y0, y1, z, k):
        """Every other riser is laid with painted tiles."""
        if k % 2:
            quad_front(m, "lime", a, b, y0, y1, z)
            return
        n = round((b-a)/RISE)
        for i in range(n):
            quad_front(m, tiles[k//2][i % 2], a+(b-a)*i/n, a+(b-a)*(i+1)/n, y0, y1, z)

    def seat(m, a, b, y, z):
        """A chestnut plank laid on the step."""
        m.box("teak", ((a+b)/2., y+.05, z+.27), (b-a, .1, .46), rng=rng)
        cushions(m, rng, a, b, y+.1, z+.27, ("lemoncloth", "blue", "cloth", "white", "greencloth"))
    top = rows(m, loge, end, floor, first, "lime", riser, seat, (13.2, 21.2), "stone")
    gallery = first+ROWS*TREAD

    def striped(x, w, keys):
        """Cloth in stripes from the back wall's posts to the front ones, with a valance towards the road."""
        xs = np.linspace(x-w/2., x+w/2., 10)
        for k, (a, b) in enumerate(zip(xs, xs[1:])):
            fall = [(top+3.05-.95*t-.12*sin(pi*t), BACK-.35-5.4*t) for t in (0., .33, .67, 1.)]
            hp.sheet(m, keys[k % 2], np.array([[(u, y, z) for u in (a, b)] for y, z in fall]), two=True, smooth=False)
            y, z = fall[-1]
            hp.sheet(m, keys[k % 2], np.array([[(u, y-d, z-.01) for u in (a, b)] for d in (0., .3)]), two=True, smooth=False)
    for s in (-1, 1):
        a, b = sorted((s*loge, s*end))
        quad_front(m, "stone", a, b, -3., 1.95, 0.)
        n = round((b-a)/.45)
        for i in range(n):
            quad_front(m, ("majblue", "white", "lemoncloth", "white")[i % 4], a+(b-a)*i/n, a+(b-a)*(i+1)/n, 1.38, 1.83, -.02)
        m.box("white", ((a+b)/2., 2.02, .2), (b-a, .16, .52))
        quad_up(m, "cotto", a, b, floor, .4, first)
        quad_up(m, "cotto", a, b, top, gallery, BACK)
        # Lemon and blue cloth over the upper rows, and pots and lights along the front wall.
        for k in range(6):
            x = a+(b-a)*(k+.5)/6.
            striped(x, (b-a)/6.-.35, ("lemoncloth", "white") if k % 2 else ("blue", "white"))
            houses.kit.lathe(m, "cotto", (x+1., 2.1, .2), [(0., .01), (.13, 0.), (.19, .28), (.22, .29), (.22, .34), (.18, .34), (0., .3)], 12)
            houses.bloom(m, (x+1., 2.58, .2), (.26, .2, .26), 60, rng, ("leaf", "leaf", "geranium"), .085)
        for k in range(7):
            x = a+(b-a)*k/6.
            m.log("whitepaint", (x, top, BACK-.35), (x, top+3.1, BACK-.35), .06, 8)
            m.log("whitepaint", (x, top-1.6, BACK-5.6), (x, top+2.15, BACK-5.6), .05, 8)
        for k in range(4):
            # Two rows of lamps under the cloth and above the front rows.
            lamp(m, a+(b-a)*(k+.5)/4., top+1.7, BACK-4.2, "greenpaint", .75)
        street.festoon_line(m, (a, 4.9, .3), ((a+b)/2., 4.9, .3), .55, 12)
        street.festoon_line(m, ((a+b)/2., 4.9, .3), (b, 4.9, .3), .55, 12)
        m.log("whitepaint", ((a+b)/2., 2.0, .3), ((a+b)/2., 5.0, .3), .05, 8)
    # The loggia: doors below, a balcony with three arches, the dome above.
    upper, crown = 4.3, 9.0
    houses.arcade(m, "bianco", -loge, loge, -3., upper, -.5, [(x, 0., 1.9, 3.0) for x in (-3.3, 0., 3.3)], .5, "white")
    for x in (-3.3, 0., 3.3):
        m.box("greenpaint", (x, 1.5, .02), (1.9, 3.1, .08), grain=1, rng=rng)
    houses.arcade(m, "bianco", -loge, loge, upper, crown, -.5, [(x, upper+.02, 2.3, 3.3) for x in (-3.3, 0., 3.3)], .5, "white")
    quad_up(m, "cotto", -loge, loge, upper+.02, 0., 7.6)
    m.quad("lime", [(loge, crown-.7, 7.6), (-loge, crown-.7, 7.6), (-loge, crown-.7, 0.), (loge, crown-.7, 0.)])
    quad_front(m, "crema", -loge, loge, upper, crown-.7, 7.6)
    quad_up(m, "cotto", -loge, loge, crown, -.5, BACK)
    for x in (-3.3, 0., 3.3):
        hp.balustrade(m, (x-1.15, -.42), (x+1.15, -.42), upper+.02, "turned", .9)
        houses.lampion(m, x, upper+2.4, 7.6)
        lamp(m, x, crown-1.5, 3., "greenpaint", .6)
        m.box("teak", (x, upper+.45, 5.6), (1.7, .5, .6), rng=rng)
        m.box("lemoncloth", (x, upper+.75, 5.6), (1.6, .1, .56))
    for s in (-1, 1):
        x = s*loge
        quad_side(m, "bianco", x, -.5, BACK, -.2, crown, s)
        quad_side(m, "crema", x-.25*s, 0., 7.6, upper, crown-.7, -s)
        houses.creeper(m, [(s*(loge-.3), 0., -.6), (s*(loge-.35), 2.4, -.64), (s*(loge-.2), 5.2, -.64), (s*(loge-.35), 7.6, -.64)], rng, 260, .3)
    for y in (upper, crown):
        m.box("white", (0., y+.02, -.56), (2*loge+.3, .22, .3))
    hp.balustrade(m, (-loge, -.4), (loge, -.4), crown+.1, "steel", .8)
    hp.lathe(m, "bianco", (0., crown, 5.), [(4.1, 0.), (4.1, 1.5), (4.35, 1.6), (4.35, 1.85), (4.0, 1.9)], 40)
    for k in range(12):
        a = tau*(k+.5)/12.
        m.box("glass", (4.1*cos(a), crown+.8, 5.+4.1*sin(a)), (.6, .85, .08), np.array([[-sin(a), 0., cos(a)], [0., 1., 0.], [-cos(a), 0., -sin(a)]]))
    houses.dome(m, (0., crown+1.9, 5.), 4.05, .95)
    m.box("majblue", (0., 3.68, -.62), (7.7, 1.2, .1))
    title(m, 0., 3.68, -.68, 7.42, 1.06)
    # The side towards the sea: two storeys of arches and a wall with windows, on the slope.
    rear = hp.Part(lod=True)     # Seen from the bends below, never from nearby.
    n = 9
    bays = [(k-(n-1)/2.)*(2*end/n) for k in range(n)]
    houses.arcade(rear, "drystone", -end, end, -deep, -9.6, 0., [(x, -deep, 4.4, 11.2) for x in bays], 1.1)
    houses.arcade(rear, "stone", -end, end, -9.6, -.2, 0., [(x, -9.0, 4.4, 7.9) for x in bays], 1.1, "stone")
    quad_front(rear, "drystone", -end, end, -deep, -.2, 1.1)
    quad_front(rear, "drystone", -end, end, -foot, -deep, 0.)
    rear.box("stone", (0., -deep, -.1), (2*end, .4, .4))
    rear.box("white", (0., -9.6, -.08), (2*end, .3, .3))
    rear.box("white", (0., -.2, -.08), (2*end, .3, .3))
    holes = [(x, 1.2, 1.0, 1.7) for x in bays if abs(x) > loge+1.]
    hp.wall(rear, "bianco", -end, end, -.2, top+.9, 0., holes, .2)
    for x, y, w, h in holes:
        hp.window(rear, x, y, 0., w, h, "white", "bluepaint", rng.random() < .3, rng=rng)
    rear.box("white", (0., top+.92, .05), (2*end, .14, .34))
    quad_front(rear, "bianco", -loge, loge, top+.9, crown, -.01)
    for x in (-2.6, 2.6):
        rear.box("glass", (x, 7.2, -.03), (1.1, 1.7, .06))
        rear.box("bluepaint", (x-.85, 7.2, -.05), (.55, 1.7, .06), grain=1)
        rear.box("bluepaint", (x+.85, 7.2, -.05), (.55, 1.7, .06), grain=1)
    m.turned(rear, pi, (0., 0., BACK))
    for s in (-1, 1):
        a, b = sorted((s*loge, s*end))
        m.quad("bianco", [(b, top, BACK-.2), (a, top, BACK-.2), (a, top+.9, BACK-.2), (b, top+.9, BACK-.2)])
    return m


# ---------------------------------------------------------------- Ha Long

def coffer(m, w, y, rise, over, x):
    """The boarded ceiling of an open hall. halong_parts.swept_roof has an underside at its eaves only, up to a third of the
    slope: the ceiling closes it at that height. w, y, rise, over: as given to the roof, which is 8.6 m deep around z = 5.1."""
    half, deep = w/2.+over, 4.3+over
    ridge = max(.25, half-.82*deep)
    t = 1./3.
    a, b, high = ridge+(half-ridge)*(1.-t)+.12, deep*(1.-t)+.12, y+rise*(.42*t+.58*t**1.9)-.14
    ceiling(m, "teak", x-a, x+a, high, 5.1-b, 5.1+b)
    # The corners of the roof sweep up from it: a board all round fills what opens there.
    top = high+.5
    quad_front(m, "teak", x-a, x+a, high, top, 5.1-b)
    quad_back(m, "teak", x-a, x+a, high, top, 5.1+b)
    for side in (-1, 1):
        quad_side(m, "teak", x+side*a, 5.1-b, 5.1+b, high, top, side)


def silk(m, hp, centre, size, key, drop):
    """A silk lantern for a row of many: the kit's own has four times as many faces."""
    c = np.asarray(centre, float)
    hp.lathe(m, key, c, [(size*r, size*y) for r, y in ((.28, -.78), (.78, -.55), (1., -.18), (1., .18), (.78, .55), (.28, .78))], 12)
    for y in (-.84, .76):
        hp.lathe(m, "gold", c+(0., y*size, 0.), [(0., 0.), (.32*size, 0.), (.32*size, .08*size), (0., .08*size)], 8, False)
    m.box("rope", c+(0., .84*size+drop/2., 0.), (.014, drop, .014))
    m.box("gold", c-(0., 1.15*size, 0.), (.05, .6*size, .05))


def halong():
    """Three swept roofs on red columns over a stone terrace, silk lanterns between them, dragons on the middle ridge."""
    import halong_houses as houses
    import halong_parts as hp
    rng, m = np.random.default_rng(1994), hp.Part()
    foot, floor, first, loge, end = 6., 1.5, 2.1, 7.2, 35.
    m.box("stone", (0., (floor-foot)/2., BACK/2.), (2*end, floor+foot, BACK), rng=rng, skip=((1, -1),))

    def seat(m, a, b, y, z):
        """A teak plank on short posts."""
        m.box("teak", ((a+b)/2., y+.36, z+.42), (b-a, .07, .40), rng=rng)
        for x in np.linspace(a+.25, b-.25, max(2, round((b-a)/2.2))):
            m.box("teak", (x, y+.17, z+.42), (.08, .33, .32), grain=1)
        cushions(m, rng, a, b, y+.395, z+.42, ("cloth", "bluecloth", "greencloth", "orange", "cloth"), .36, .08, .5)
    top = rows(m, loge, end-.4, floor, first, "plank", plain("bamboo"), seat, (15.6, 25.4), "stone")
    gallery = first+ROWS*TREAD
    for s in (-1, 1):
        a, b = sorted((s*loge, s*(end-.4)))
        quad_up(m, "plank", a, b, top, gallery, BACK-.3)
        m.box("lime", (s*(end+loge)/2., floor+.48, .16), (end-loge, .1, .34))
        hp.balustrade(m, (a, .16), (b, .16), floor, "breeze", .46)
        m.box("ochre", (s*(end-.2), (floor+top+.9)/2., BACK/2.+.9), (.4, top+.9-floor, BACK-1.8))
        m.box("lime", (s*(end-.2), top+.95, BACK/2.+.9), (.56, .14, BACK-1.7))
    # Roofs: the wings tuck under the eaves of the hall in the middle.
    hp.swept_roof(m, 2*loge+4.6, 8.6, 7.7, 4.0, "tiles", .95, None, 1.5, z=5.1)
    for s in (-1, 1):
        hp.swept_roof(m, 25.2, 8.6, 6.35, 3.1, "tiles", .85, None, 1.15, x=s*22.6, z=5.1)
        coffer(m, 25.2, 6.35, 3.1, 1.15, s*22.6)
    coffer(m, 2*loge+4.6, 7.7, 4.0, 1.5, 0.)
    columns = [s*x for s in (-1, 1) for x in (loge, *np.linspace(loge+5.5, end-.5, 5)[:])]
    for x in columns:
        high = 7.7 if abs(x) <= loge else 6.35
        for z in (.75, 9.3):
            low = floor if z < 5. else top
            hp.lathe(m, "stone", (x, low, z), [(.34, 0.), (.36, .12), (.24, .26)], 14)
            m.log("lacquer", (x, low+.24, z), (x, high+.1, z), .18, 14)
        for y in (1.2, high-floor-.8):
            hp.tube(m, "gold", [(x, floor+y, .75), (x, floor+y+.1, .75)], .195, 14, False)
        for k in (-1, 1):
            path = [(x+k*.17, high-1.25, .75), (x+k*.3, high-.85, .75), (x+k*.62, high-.62, .75), (x+k*1.0, high-.5, .75)]
            if abs(path[-1][0]) < end:
                hp.tube(m, "gold", path, [.03, .06, .06, .03], 6)
    for s in (-1, 1):
        for z in (.75, 9.3):
            m.box("lacquer", (s*(end+loge)/2., 6.2, z), (end-loge, .32, .2), rng=rng)
        m.box("gold", (s*(end+loge)/2., 5.98, .75), (end-loge, .05, .16))
        bays = np.linspace(loge+5.5, end-.5, 5)
        for a, b in zip((loge, *bays), bays):
            for f, key in ((.3, "lantern_red"), (.7, "lantern_gold" if (a > 18.) else "lantern_red")):
                silk(m, hp, (s*(a+(b-a)*f), 4.95, .6), .36, key, .72)
        for k, x in enumerate(np.linspace(loge+3.2, end-3.2, 4)):
            lamp(m, s*x, 5.75, 4.9, "gold", 1.1)
        # A woven screen closes the back between the columns, above it the wind goes through.
        quad_front(m, "mat", *sorted((s*loge, s*(end-.4))), top, top+1.35, 9.45)
        quad_back(m, "mat", *sorted((s*loge, s*(end-.4))), top, top+1.35, 9.47)
        m.box("teak", (s*(end+loge)/2., top+1.4, 9.5), (end-loge, .12, .16), rng=rng)
    # The hall in the middle: steps between stone dragons, a raised floor and the board under the eaves.
    hall = 2.7
    # The steps are cut into the platform, so that nothing reaches out to the road.
    deep, flight = 3.0, 7
    m.box("stone", (0., (hall-foot)/2., (BACK+deep)/2.), (2*loge-.1, hall+foot, BACK-deep), rng=rng, skip=((1, -1),))
    for s in (-1, 1):
        m.box("stone", (s*(loge+2.2)/2., (hall-foot)/2., deep/2.+.05), (loge-2.2-.05, hall+foot, deep-.1), rng=rng, skip=((1, -1),))
    for k in range(flight):
        high = hall*(k+1)/(flight+1)
        m.box("stone", (0., (high-foot)/2., .1+deep*(k+.5)/flight), (4.4, high+foot, deep/flight), rng=rng, skip=((1, -1), (2, 1)))
    for s in (-1, 1):
        path = [(s*2.3, hall+.35+.1*sin(3.2*t)-2.1*t, deep-(deep-.1)*t) for t in np.linspace(0., 1., 9)]
        hp.tube(m, "stone", path, np.linspace(.26, .17, 9), 8)
        hp.lathe(m, "stone", (s*2.3, .75, .1), [(.02, 0.), (.26, .1), (.3, .26), (.2, .45), (.06, .54), (0., .56)], 10)
        hp.balustrade(m, *sorted(((s*2.8, .3), (s*(loge-.2), .3))), hall, "turned", .85)
        m.box("lacquer", (s*(loge-.0), 7.5, 5.), (.2, .32, 8.6), rng=rng)
    m.box("lacquer", (0., 7.45, .75), (2*loge, .34, .22), rng=rng)
    m.box("lacquer", (0., 7.45, 9.3), (2*loge, .34, .22), rng=rng)
    hp.panels(m, 0., 9.05, 9., 3.6, hall, "teak", 4, rng)
    quad_front(m, "ochre", -loge, loge, hall, 7.4, 9.32)
    for x in (-3.4, 0., 3.4):
        m.box("teak", (x, hall+.45, 6.4), (2.1, .12, 1.0), rng=rng)
        for u in (-.9, .9):
            m.box("teak", (x+u, hall+.2, 6.4), (.1, .42, .9), grain=1)
        m.box("teak", (x, hall+.95, 6.9), (2.1, .9, .08), rng=rng)
        m.box("cloth", (x, hall+.55, 6.35), (1.9, .1, .8))
    for x in (-3.4, 3.4):
        lamp(m, x, 6.6, 4.6, "gold", 1.7)
    m.box("lacquer", (0., 6.55, .5), (8.7, 1.42, .12))
    for y in (-1, 1):
        m.box("gold", (0., 6.55+y*.66, .42), (8.7, .09, .08))
    for x in (-1, 1):
        m.box("gold", (x*4.3, 6.55, .42), (.09, 1.4, .08), grain=1)
    title(m, 0., 6.55, .43, 8.4, 1.2)
    for x in (-5.8, 5.8):
        silk(m, hp, (x, 6.0, .55), .55, "lantern_red", .95)
    ridge = 7.7+4.0+.30
    for s in (-1, 1):
        t = np.linspace(0., 1., 20)
        path = np.column_stack((s*(.6+3.0*t), ridge+.34+.24*np.sin(9.*t)+.12*(1.-t), 0.*t+5.1))
        hp.tube(m, "mint", path, .08+.12*np.sin(pi*np.clip(t*.9+.1, 0., 1.)), 8)
        for k in range(1, 18):
            m.beam("gold", path[k]+(0., .12, 0.), path[k]+(s*.1, .36, 0.), .02, .08)
    hp.lathe(m, "gold", (0., ridge+.1, 5.1), [(0., 0.), (.2, .1), (.27, .3), (.2, .5), (.06, .6), (0., .85)], 12)
    # Behind: ochre walls with green shutters above the stone base.
    rear = hp.Part(lod=True)
    holes = [(s*x, 1.9, 1.1, 1.6) for s in (-1, 1) for x in np.linspace(loge+2.8, end-2.8, 6)]
    hp.wall(rear, "ochre", -end, end, 0., top, 0., holes, .2, (.8, "damp"))
    for x, y, w, h in holes:
        hp.window(rear, x, y, 0., w, h, "whitepaint", "greenpaint", rng.random() < .25, rng=rng)
    rear.box("lime", (0., top+.02, -.04), (2*end, .16, .24))
    hp.wall(rear, "ochre", -loge, loge, top, 7.4, .9)
    m.turned(rear, pi, (0., 0., BACK+.02))
    for s in (-1, 1):
        a, b = sorted((s*loge, s*end))
        hp.balustrade(m, (a, BACK-.15), (b, BACK-.15), top, "breeze", .9)
        houses.flag(m, s*(end-.5), 5.2, .5, 1.3)
    return m


# ---------------------------------------------------------------- Norway

def norway():
    """Seven boathouses side by side: painted gables, lit windows and deep snow over timber benches."""
    import build_norway as nk
    rng, m = np.random.default_rng(1911), Mesh()
    count, wide = 7, 9.6
    end, foot, floor, first = count*wide/2., 6., 1.45, 2.1
    colours = ("red", "ochre", "clapboard", "red", "teal", "clapboard", "red")
    m.box("stone", (0., (.75-foot)/2., .3), (2*end, .75+foot, .6), rng=rng, skip=((1, -1),))
    m.box("tarred", (0., 1.15, .3), (2*end, .8, .4), grain=0, rng=rng)
    for x in np.arange(-end+1.7, end, 3.4):
        m.box("timber", (x, 1.1, .1), (.26, 1.0, .12), grain=1, rng=rng)

    def seat(m, a, b, y, z):
        """A plank bench, and the hides that people sit on."""
        m.box("ochre", ((a+b)/2., y+.38, z+.45), (b-a, .08, .40), grain=0, rng=rng)
        for x in np.linspace(a+.3, b-.3, max(2, round((b-a)/2.4))):
            m.box("timber", (x, y+.17, z+.45), (.09, .34, .32), grain=1)
        cushions(m, rng, a, b, y+.42, z+.45, ("red", "white", "blue", "grey", "ochre"), .42, .07, .5)
    top = rows(m, 0., end-.3, floor, first, "timber", plain("clapboard"), seat, (4.8, 14.4, 24.), "timber")
    gallery = first+ROWS*TREAD
    quad_up(m, "timber", -end, end, floor, .5, first)
    quad_up(m, "timber", -end, end, top, gallery, BACK)
    # Snow that nobody has cleared from the parapet and against the foot.
    for k in range(18):
        nk.cushion(m, (-end+2*end*(k+.5)/18., 1.54, .3), (2*end/18.-.1, .52), rng, rng.uniform(.14, .26))
        nk.cushion(m, (-end+2*end*(k+.5)/18.+rng.uniform(-.6, .6), -.12, -.15), (rng.uniform(3.2, 4.6), 1.1), rng, rng.uniform(.3, .6))
    for k in range(count):
        x, colour = wide*(k-(count-1)/2.), colours[k]
        trim, a = "white" if colour != "clapboard" else "red", wide/2.
        eave, rise = (7.9, 4.3) if k == 3 else (6.5, 3.7 if k % 2 else 3.3)
        ridge, front, rear = eave+rise, -.55, BACK
        for z, n in ((front, -1.), (rear, 1.)):
            low = eave-.55 if n < 0 else -foot
            face = np.array([(x-a, low, z), (x-a, eave, z), (x, ridge, z), (x+a, eave, z), (x+a, low, z)])
            out = np.cross(face[1]-face[0], face[2]-face[0])[2]
            m.quad(colour, face if out*n > 0 else face[::-1], offset=rng.uniform(0., 9., 2), grain=X)
            back_face = face-n*.06*Z
            m.quad("timber", back_face[::-1] if out*n > 0 else back_face, grain=X)
            for s in (-1, 1):
                m.beam(trim, (x-s*.08, ridge+.06, z+.34*n), (x+s*(a+.03), eave-.03, z+.34*n), .05, .28)
        m.box(trim, (x, eave-.52, front-.03), (wide, .2, .1), grain=0)
        for s in (-1, 1):
            slope = np.array([(x, ridge, front-.35), (x, ridge, rear+.35), (x+s*a, eave, rear+.35), (x+s*a, eave, front-.35)])
            up = np.cross(slope[1]-slope[0], slope[2]-slope[0])[1] > 0
            m.quad("timber", (slope[::-1] if up else slope)-.01*Y, grain=Z)
            # Rafters under the boards.
            for z in np.arange(front+.9, rear, 2.4):
                m.beam("timber", (x, ridge-.16, z), (x+s*(a-.1), eave-.12, z), .12, .2, rng=rng)
        nk.blanket(m, [(x-a, eave+.05), (x, ridge+.05), (x+a, eave+.05)], front-.42, rear+.42, rng, .36, 8)
        for z in np.arange(front+.9, rear, 2.4):
            m.box("timber", (x, eave-.1, z), (wide-.1, .2, .16), grain=0, rng=rng)
        # The gable towards the road: windows, or the board in the middle.
        if k == 3:
            m.box("white", (x, eave+.6, front-.05), (6.9, 1.12, .08))
            title(m, x, eave+.6, front-.10, 6.65, .95)
            nk.window(m, (x, eave+2.15, front), -Z, .9, 1.0, trim)
        else:
            for u in (-1.7, 0., 1.7):
                nk.window(m, (x+u, eave+.75, front), -Z, .85, 1.1, trim)
            if rise > 3.5:
                nk.window(m, (x, eave+2.15, front), -Z, .6, .7, trim)
        for u in (-3., 0., 3.):
            nk.window(m, (x+u, 2.2, rear), Z, .95, 1.25, trim)
            nk.window(m, (x+u, eave-1.6, rear), Z, .95, 1.25, trim)
        # One lamp at the front beam, one over the upper rows.
        lamp(m, x, eave-1.1, .35, "iron", .5, .22)
        lamp(m, x, eave-.75, 6.2, "iron", .6, .22)
    for k in range(count+1):
        x = wide*(k-count/2.)
        x = np.clip(x, -end+.17, end-.17)
        high = 6.5
        m.box("tarred", (x, (high+.6)/2., .3), (.32, high-.6, .32), grain=1, rng=rng)
        m.box("tarred", (x, (high+top)/2., BACK-.3), (.3, high-top, .3), grain=1, rng=rng)
        for d in (-1, 1):
            if abs(x+d*1.3) < end:
                m.beam("tarred", (x, high-1.5, .3), (x+d*1.3, high-.25, .3), .16, .16, rng=rng)
    for x in (-wide/2., wide/2.):
        m.box("tarred", (x, 7.2, .3), (.32, 1.5, .32), grain=1, rng=rng)
    for s in (-1, 1):
        # Boarded ends, and a flag before each.
        quad_side(m, "red", s*end, -.55, BACK, -foot, 6.5, s)
        quad_side(m, "timber", s*(end-.08), -.55, BACK, -foot, 6.5, -s)
        for z in (3.4, 7.4):
            nk.window(m, (s*end, 4.6, z), s*X, .95, 1.25)
            nk.window(m, (s*end, 1.9, z), s*X, .95, 1.25)
        flag = nk.flagpole()
        m.extend(flag, (s*(end+.45), 0., .4))
    quad_front(m, "clapboard", -end, end, top, 6.5, BACK-.12)
    quad_front(m, "clapboard", -wide/2., wide/2., 6.4, 7.9, BACK-.12)
    for s in (-1, 1):
        # The middle house is taller than its neighbours: its cheeks above their eaves.
        for x, out in ((s*wide/2., s), (s*(wide/2.-.06), -s)):
            quad_side(m, "red" if out == s else "timber", x, -.55, BACK, 6.2, 7.95, out)
        m.box("tarred", (s*wide/2., 6.32, (BACK-.6)/2.), (.3, .5, BACK+.5), grain=2, rng=rng)
        m.box("white", (s*wide/2., 7.2, -.57), (.16, 1.6, .1), grain=1)
    return m


# ---------------------------------------------------------------- Redwood

def redwood():
    """Log benches under a mossy roof of shakes on whole trunks, with a park sign in the middle gable."""
    import build_redwood_pit as pit
    rng, m = np.random.default_rng(1968), Mesh()
    end, foot, floor, first, loge = 35., 6., 1.4, 2.1, 6.4
    pit.frustum(m, "stone", (0., .35), -foot, .95, (end+.35, .42), (end+.2, .32), rng)
    pit.log(m, (-end-.3, 1.22, .35), (end+.3, 1.22, .35), .30, rng, 14)

    def seat(m, a, b, y, z):
        """A trunk with its top adzed flat."""
        m.log("bark", (a, y+.2, z+.46), (b, y+.2, z+.46), .2, 9, rng=rng, ends=False)
        m.box("pine", ((a+b)/2., y+.41, z+.46), (b-a, .05, .33), grain=0, rng=rng)
        for x, s in ((a, -1), (b, 1)):
            t = tau*np.arange(9)/9.
            ring = np.column_stack((np.full(9, x), y+.2+.2*np.sin(t), z+.46+.2*np.cos(t)))
            uv = np.column_stack((.5+.47*np.cos(t), .5+.47*np.sin(t)))
            m.face("rings", ring if s < 0 else ring[::-1], uv if s < 0 else uv[::-1])
        cushions(m, rng, a, b, y+.435, z+.46, ("plaid", "forest", "canvas", "denim"), .4, .07, .4)
    top = rows(m, 0., end-.4, floor, first, "timber", plain("timber"), seat, (6.4, 15.5, 25.), "timber")
    gallery = first+ROWS*TREAD
    quad_up(m, "timber", -end, end, floor, .5, first)
    quad_up(m, "timber", -end, end, top, gallery, BACK)
    wall, z0, z1 = 6.5, .8, BACK-.2
    old = Mesh()
    ridge = alpine.gable_roof(old, -end, end, z0, z1, wall, rng, eave=1.7, gables=(1., 1.), guards=False)
    m.extend(pit.refinish(old))
    slope = np.tan(alpine.PITCH)
    pit.moss(m, -end, end, ridge, (z0+z1)/2., slope, rng, 60)
    for k in range(9):
        x = (k-4)*(end-.6)/4.
        if k == 4:
            continue
        # A trunk with its flared root carries the front beam. A thinner one stands behind.
        for low, high, a, b in ((-foot, .9, .74, .62), (.9, 2.1, .62, .46), (2.1, wall, .46, .40)):
            t = tau*np.arange(17)/16.
            for i in range(16):
                q = [(x+r*cos(u), y, .75+r*sin(u)) for r, y, u in ((a, low, t[i+1]), (a, low, t[i]), (b, high, t[i]), (b, high, t[i+1]))]
                m.face("bark", q, [(t[i+1]*a, low), (t[i]*a, low), (t[i]*a, high), (t[i+1]*a, high)], True)
        pit.log(m, (x, top, BACK-.5), (x, wall+.1, BACK-.5), .26, rng, 12)
        for d in (-1, 1):
            if abs(x+d*1.7) < end:
                pit.log(m, (x+d*.25, wall-1.9, .75), (x+d*1.75, wall-.1, .75), .13, rng, 9)
        light = Mesh()
        alpine.lantern(light, (x, 3.6, .22), -Z, rng)
        # The wall lanterns light the road, the lamps over the rows hang between them.
        m.extend(pit.refinish(light))
        lamp(m, x-np.sign(k-4)*(end-.6)/8., wall-.55, 5., "iron", .8, .2)
    for a, b in ((-end-.8, -loge+.3), (loge-.3, end+.8)):
        pit.log(m, (a, wall+.05, .75), (b, wall+.05, .75), .34, rng, 16)
    pit.log(m, (-end-.8, wall+.05, BACK-.5), (end+.8, wall+.05, BACK-.5), .30, rng, 14)
    # The gable over the middle: a truss of whole logs with the routed sign on chains.
    peak, half, fall, front = wall+5.3, loge+1.7, .62, -1.7
    for s in (-1, 1):
        pit.roof(m, [(0., peak+.12, front), (s*half, peak+.12-half*fall, front), (s*half, peak+.12-half*fall, 4.), (0., peak+.12, 6.4)], rng, Z)
        pit.log(m, (0., peak-.15, front+.3), (s*(half-.15), peak-.15-(half-.15)*fall, front+.3), .24, rng, 14)
        pit.log(m, (s*.3, wall+1.05, front+.3), (s*3.1, peak-.2-3.1*fall, front+.3), .15, rng, 10)
        x = s*loge
        m.box("stone", (x, .35-foot/2., -.75), (1.5, 1.9+foot, 1.5), rng=rng)
        pit.log(m, (x, 1.25, -.75), (x, peak-.3-loge*fall, -.75), .46, rng, 18)
        m.box("stone", (s*(loge+2.1), .1-foot/2., -.75), (1.5, .5+foot, 1.3), rng=rng)
        m.extend(pit.bear(1.35), (s*(loge+2.1), .7, -.75))
    pit.log(m, (-half+.5, wall+.85, front+.3), (half-.5, wall+.85, front+.3), .27, rng, 16)
    pit.log(m, (0., wall+.9, front+.3), (0., peak-.2, front+.3), .2, rng, 12)
    pit.log(m, (0., peak-.12, front-.4), (0., peak-.12, 6.), .2, rng, 12)
    pit.moss(m, -loge, loge, peak-.06, 1.2, fall, rng, 0)
    y, z = wall-.75, front+.28
    for d in (-1, 1):
        lamp(m, d*2.4, wall-.4, 4.4, "iron", .9, .2)
    m.box("brown", (0., y, z), (9.2, 1.5, .1), grain=0, rng=rng)
    for d in (-1, 1):
        m.box("timber", (0., y+d*.75, z), (9.4, .12, .16), grain=0, rng=rng)
        m.box("iron", (d*3.9, y+1.15, z), (.05, .8, .05), grain=1)
    title(m, 0., y, z-.06, 9.03, 1.29)
    for s in (-1, 1):
        # Log walls close the ends like a cabin, stepping up with the rows.
        for k in range(17):
            h = .25+k*.38
            start = .9 if h < floor+1. else min(first+(h-floor-1.)/RISE*TREAD, 7.6)
            pit.log(m, (s*(end-.05), h, start-.25), (s*(end-.05), h, BACK+.25), .21, rng, 10)
        quad_side(m, "stone", s*(end+.1), .4, BACK, -foot, .2, s)
    old = Mesh()
    alpine.boards(old, "timber", (-end, -foot, BACK), (end, -foot, BACK), top+foot+1., Z, rng, pitch=.5)
    m.extend(old)
    quad_front(m, "timber", -end, end, top, top+1., BACK-.04)
    m.box("timber", (0., top+1.04, BACK), (2*end, .1, .3), grain=0, rng=rng)
    return m


# ---------------------------------------------------------------- Touge

def touge():
    """A summer festival above the valley: dark timber under tiled roofs, paper lanterns, a drum tower, stilts below."""
    import build_touge as tk
    rng, m = np.random.default_rng(1986), Mesh()
    end, floor, first, loge, deep = 35., 1.4, 2.1, 4.4, 17.
    m.box("granite", (0., (.55-deep)/2., .3), (2*end, .55+deep, .6), rng=rng, skip=((1, -1),))
    m.box("darkwood", (0., 1.0, .3), (2*end, .9, .16), grain=0, rng=rng)
    m.box("darkwood", (0., 1.5, .3), (2*end+.2, .12, .34), grain=0, rng=rng)
    # The red and white curtain of a festival along the front.
    n = 72
    for k in range(n):
        a, b = -end+2*end*k/n, -end+2*end*(k+1)/n
        z = .17 if k % 2 else .15
        if min(abs(a), abs(b)) < loge+.2:
            continue
        quad_front(m, "red" if k % 2 else "white", a, b, .5, 1.42, z)

    def seat(m, a, b, y, z):
        """A low bench with tatami-like covers."""
        m.box("wood", ((a+b)/2., y+.34, z+.44), (b-a, .07, .42), grain=0, rng=rng)
        for x in np.linspace(a+.3, b-.3, max(2, round((b-a)/2.4))):
            m.box("darkwood", (x, y+.15, z+.44), (.08, .32, .34), grain=1)
        cushions(m, rng, a, b, y+.375, z+.44, ("navy", "red", "cream", "green"), .38, .07, .55)
    top = rows(m, loge, end-.1, floor, first, "darkwood", plain("darkwood"), seat, (13., 24.), "darkwood", sides=False)
    gallery = first+ROWS*TREAD
    for s in (-1, 1):
        a, b = sorted((s*loge, s*end))
        quad_up(m, "darkwood", a, b, floor, .4, first)
        quad_up(m, "darkwood", a, b, top, gallery, BACK)
        roof = Mesh()
        half = (end-loge)/2.
        tk.tiled_roof(roof, half-.2, 3.3, 7.3, 1.85, rng, over=.95, sides=.5)
        m.extend(roof, (s*(loge+half), 0., 7.0))
        ceiling(m, "darkwood", a, b, 7.36, 3.6, BACK-.1)
        posts = np.linspace(loge+.5, end-.3, 7)
        for x in posts:
            m.box("darkwood", (s*x, (7.4+floor+2.2)/2., 3.8), (.2, 7.4-floor-2.2, .2), grain=1, rng=rng)
            m.box("darkwood", (s*x, (7.4+top)/2., BACK-.25), (.2, 7.4-top, .2), grain=1, rng=rng)
            m.beam("darkwood", (s*x, 7.2, 3.8), (s*x, 7.2, BACK-.25), .16, .26, rng=rng)
        for z in (3.8, BACK-.25):
            m.box("darkwood", (s*(loge+end)/2., 7.25, z), (end-loge, .26, .2), grain=0, rng=rng)
        # Lattice behind the last row, and paper lanterns in two lines.
        m.box("darkwood", (s*(loge+end)/2., top+.95, BACK-.2), (end-loge, .1, .12), grain=0, rng=rng)
        for x in np.arange(loge+.2, end, .42):
            m.box("darkwood", (s*x, top+.47, BACK-.2), (.06, .95, .05), grain=1)
        for x in np.arange(loge+1.6, end-.6, 1.9):
            paper(m, tk, (s*x, 6.35, 3.62))
        for x in np.linspace(loge+4., end-.4, 5):
            # Poles along the front carry the second line.
            m.log("darkwood", (s*x, 1.4, .3), (s*x, 5.0, .3), .055, 8)
        line = np.linspace(loge+.4, end-.4, 15)
        for x, y in zip(line, 4.72-.28*np.abs(np.sin(np.linspace(0., 4*pi, 15)))):
            paper(m, tk, (s*x, y-.2, .3), .2)
        for a, b in zip(line, line[1:]):
            m.log("black", (s*a, 4.76, .3), (s*b, 4.76, .3), .012, 4, ends=False)
        for x in np.linspace(loge+3.5, end-3.5, 4):
            lamp(m, s*x, 6.45, 5.6, "black", .7, .16)
        for x, name in ((9.5, "oden"), (18.5, "soba"), (28., "oden")):
            m.extend(tk.banner(name), (s*x, 1.45, .12))
        for k, x in enumerate((8.2, 16.5, 21., 29.5)):
            row = (2, 4, 3, 1)[k]
            m.extend(tk.crowd(11+k+10*(s > 0), 3), (s*x, floor+RISE*(row+1), first+TREAD*row+.02))
        # Boards close the ends.
        for x, out in ((s*(end-.02), s), (s*(end-.1), -s)):
            q = [(x, floor-.62, .4), (x, top-.62, BACK), (x, top+1., BACK), (x, floor+1., .4)]
            m.quad("darkwood", q if out < 0 else q[::-1], grain=Z)
        m.beam("darkwood", (s*(end-.06), floor+1., .4), (s*(end-.06), top+1., BACK), .18, .1, rng=rng)
    # The drum tower in the middle: two decks, a tiled roof and strings of lanterns to the wings.
    deck, eave = 4.6, 8.6
    tower = 3.6
    m.box("granite", (0., (.6-deep)/2., (BACK-.4)/2.), (2*loge, .6+deep, BACK+.4), rng=rng)
    quad_back(m, "darkwood", -loge, loge, .6, deck, BACK)
    for x in (-tower, tower):
        for z in (-.05, 6.8):
            m.box("darkwood", (x, eave/2., z), (.34, eave, .34), grain=1, rng=rng)
    for s in (-1, 1):
        quad_side(m, "darkwood", s*(loge+.02), .34, BACK, .5, deck, s)   # Covers the open end of the steps.
    quad_front(m, "darkwood", -loge, loge, .5, deck, .35)
    tk.picture(m, "noren", (0., 2.55, .18), 4.2, .92)
    m.log("wood", (-2.4, 3.05, .2), (2.4, 3.05, .2), .035, 8)
    tk.lattice(m, (-1.15, 1.6, .22), 2.1, 2.1, "paper", 7, 5)
    tk.lattice(m, (1.15, 1.6, .22), 2.1, 2.1, "paper", 7, 5)
    m.box("darkwood", (0., deck, 3.4), (2*loge+.5, .2, 8.2), grain=0, rng=rng)
    for z in (-.55, 7.3):
        for y in (.45, .9):
            m.box("vermilion", (0., deck+y, z), (2*loge+.4, .1, .1), grain=0)
    for x in np.linspace(-loge-.1, loge+.1, 8):
        m.box("vermilion", (x, deck+.5, -.55), (.1, 1.0, .1), grain=1)
    for x in (-loge-.12, loge+.12):
        for y in (.45, .9):
            m.box("vermilion", (x, deck+y, 3.4), (.1, .1, 7.8), grain=2)
    # A great drum on its frame, heads towards the road and the valley.
    c = np.array((0., deck+1.75, 2.6))
    tk.lathe(m, "vermilion", c-Z*.95, [(.92, 0.), (1.08, .45), (1.12, .95), (1.08, 1.45), (.92, 1.9)], axis=Z, sides=28)
    for z, n in ((-.955, -1), (.955, 1)):
        t = tau*np.arange(28)/28.
        ring = c+Z*z+np.outer(np.cos(t), X)*.92+np.outer(np.sin(t), Y)*.92
        m.face("cream", ring[::-1] if n < 0 else ring, np.column_stack((np.cos(t), np.sin(t)))[::-1 if n < 0 else 1])
        for a in t:
            m.box("black", c+Z*(z-.03*n)+1.0*(cos(a)*X+sin(a)*Y), (.05, .05, .05))
    for s in (-1, 1):
        m.beam("darkwood", c+(s*1.1, -1.65, -.5), c+(s*.75, -.5, -.5), .16, .16, rng=rng)
        m.beam("darkwood", c+(s*1.1, -1.65, .5), c+(s*.75, -.5, .5), .16, .16, rng=rng)
    m.box("darkwood", (0., eave-.15, -.05), (2*tower+.6, .3, .24), grain=0, rng=rng)
    m.box("darkwood", (0., eave-.15, 6.8), (2*tower+.6, .3, .24), grain=0, rng=rng)
    roof = Mesh()
    tk.tiled_roof(roof, tower+.3, 3.7, eave, 2.3, rng, over=1.1, sides=.8)
    m.extend(roof, (0., 0., 3.4))
    ceiling(m, "darkwood", -tower-.4, tower+.4, eave-.02, -.4, 7.2)
    m.box("wood", (0., eave-.95, -.36), (7.9, 1.2, .1), grain=0, rng=rng)
    for d in (-1, 1):
        m.box("black", (0., eave-.95+d*.6, -.4), (8.0, .08, .12), grain=0)
    title(m, 0., eave-.95, -.42, 7.7, 1.1)
    for x in (-2.3, 2.3):
        lamp(m, x, eave-1.1, 1.2, "black", .8, .16)
    for s in (-1, 1):
        for x in (1.1, 2.4, 3.7):
            paper(m, tk, (s*x, eave-1.98, -.2), .24)
    # Stilts and ties carry the back over the slope, as under a temple's terrace.
    under = floor-.15
    posts = np.linspace(-end+.4, end-.4, 17)
    for x in posts:
        for z, high in ((5.8, under+RISE*3), (BACK-.3, top-.1)):
            m.log("darkwood", (x, -deep, z), (x, high, z), .19, 10, ends=False)
        for y in np.arange(-deep+2., 1.2, 3.1):
            m.box("darkwood", (x, y, (5.8+BACK)/2.), (.12, .3, BACK-5.2), grain=2)
    for y in np.arange(-deep+2.4, 1.6, 3.1):
        for z in (5.8, BACK-.3):
            m.box("darkwood", (0., y, z), (2*end, .3, .12), grain=0)
    ceiling(m, "darkwood", -end, end, floor-.2, .6, first)
    m.quad("darkwood", [(-end, floor-.2, first), (end, floor-.2, first), (end, top-.2, gallery), (-end, top-.2, gallery)], grain=X)
    ceiling(m, "darkwood", -end, end, top-.2, gallery, BACK)
    m.box("darkwood", (0., top-.08, BACK), (2*end, .3, .12), grain=0, rng=rng)
    return m


def paper(m, tk, centre, size=.27):
    """A paper lantern with black caps, hanging by its upper one."""
    c = np.asarray(centre, float)
    tk.lathe(m, "paper", c-Y*1.15*size, [(.55*size, 0.), (.92*size, .35*size), (size, 1.15*size), (.92*size, 1.95*size), (.55*size, 2.3*size)], sides=10)
    for y in (-1.22, 1.22):
        tk.lathe(m, "black", c+Y*(y-.12)*size, [(0., 0.), (.6*size, .0), (.6*size, .24*size), (0., .24*size)], sides=10, smooth=False)
    m.log("black", c+Y*1.2*size, c+Y*(1.2*size+.3), .01, 4, ends=False)


STANDS = {"amalfi_grandstand": amalfi, "halong_grandstand": halong, "norway_grandstand": norway,
          "redwood_grandstand": redwood, "touge_grandstand": touge}


def dress(name):
    """The game's photos and colours on the preview's materials. Back faces shine magenta."""
    import bpy
    if name.startswith(("amalfi", "halong")):
        import coastal_models
        from track import songamalfipaint, songhalongpaint
        paint = songamalfipaint if name.startswith("amalfi") else songhalongpaint
        for material in bpy.data.materials:
            if material.name == "banner":
                continue
            coastal_models.dress(material, paint.SURFACES, {**paint.SOLID, "lamp": (255, 226, 176)})
            tree = material.node_tree
            side, alarm, mix = (tree.nodes.new("ShaderNode"+k) for k in ("NewGeometry", "Emission", "MixShader"))
            alarm.inputs["Color"].default_value = (1., 0., 1., 1.)
            output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
            for a, b in ((side.outputs["Backfacing"], mix.inputs[0]), (tree.nodes["Principled BSDF"].outputs[0], mix.inputs[1]),
                         (alarm.outputs[0], mix.inputs[2]), (mix.outputs[0], output.inputs["Surface"])):
                tree.links.new(a, b)
        return
    if name.startswith("norway"):
        import build_norway as part
        part.PHOTOS.setdefault("banner", None)
        part.TINT.setdefault("banner", (.02, .06, .2))
    elif name.startswith("redwood"):
        import build_redwood_pit as part
        for material in bpy.data.materials:
            if colour := {"plaid": (.31, .015, .012), "canvas": (.5, .44, .27), "denim": (.04, .065, .15)}.get(material.name):
                material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*colour, 1.)
    else:
        import build_touge as part
        for material in bpy.data.materials:
            material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*part.COLOURS.get(material.name, (.4, .05, .04)), 1.)
    part.dress()


def night(mesh):
    """Turn the day off, the glowing paints on, and light the rows with a spot at every lamp."""
    import bpy
    scene = bpy.context.scene
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.012, .018, .04, 1.)
    bpy.data.lights["sun"].energy = .03
    for material in bpy.data.materials:
        base = material.node_tree and material.node_tree.nodes.get("Principled BSDF")
        if base and (material.name in ("lamp", "window", "paper", "bulb", "shoplight", "banner") or material.name.startswith("lantern_")):
            colour = base.inputs["Base Color"].default_value
            base.inputs["Emission Color"].default_value = (1., .72, .4, 1.) if material.name in ("lamp", "window") else colour
            base.inputs["Emission Strength"].default_value = 6. if material.name == "lamp" else .6 if material.name == "banner" else 1.6
    glass = [np.mean([f[0] for f in mesh.parts["lamp"][k:k+6]], axis=(0, 1)) for k in range(0, len(mesh.parts["lamp"]), 6)]
    for x, y, z in glass:
        data = bpy.data.lights.new("lamp", "SPOT")
        data.energy, data.color, data.spot_size, data.spot_blend, data.use_shadow = 420., (1., .72, .42), 2.8, .6, False
        light = bpy.data.objects.new("lamp", data)
        light.location = x, -z, y-.15
        scene.collection.objects.link(light)
    return len(glass)


def shoot(folder, name, mesh):
    """The stand from the grid, from the pit wall, in the middle and from behind, and by night from the grid."""
    import bpy
    from mathutils import Vector
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 1500, 844
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.5, .66, .9, 1.)

    def at(p):
        return Vector((p[0], -p[2], p[1]))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.
    sun.rotation_euler = Vector((-.5, -.75, -.75)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.clip_end = 2000.
    scene.collection.objects.link(camera)
    scene.camera = camera
    ground = None
    for view, eye, aim, lens, low in (("front", (6., 5., -50.), (0., 4.5, 0.), 21., 0.), ("driver", (30., 1.3, -13.), (-6., 5., 3.), 24., 0.),
                                      ("middle", (9., 4., -19.), (1., 5.6, 2.), 30., 0.), ("back", (-40., 6., 46.), (0., 0., 6.), 26., -12.), ("night", (26., 3., -26.), (4., 4.5, 2.), 24., 0.)):
        if ground:
            bpy.data.objects.remove(ground)
        bpy.ops.mesh.primitive_plane_add(size=800., location=(0., 0., low-.03))
        ground = bpy.context.object
        if view == "night":
            print(f"  lamps: {night(mesh)}", flush=True)
        camera.location, camera.data.lens = at(eye), lens
        camera.rotation_euler = (at(aim)-at(eye)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(folder/f"{name}-{view}.png")
        bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    folder = None
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        args = args[args.index("--preview")+2:]
        folder.mkdir(parents=True, exist_ok=True)
    for name in args or STANDS:
        alpine.reset()
        mesh = STANDS[name]()
        points = np.concatenate([f[0] for faces in mesh.parts.values() for f in faces])
        triangles = sum(len(f[0])-2 for faces in mesh.parts.values() for f in faces)
        print(f"{name}: {triangles} triangles, {np.round(points.min(0), 2)} to {np.round(points.max(0), 2)}, {sorted(mesh.parts)}", flush=True)
        heavy = sorted(((sum(len(f[0])-2 for f in faces), key) for key, faces in mesh.parts.items()), reverse=True)[:7]
        print("  most:", ", ".join(f"{key} {n}" for n, key in heavy), flush=True)
        objs = kit.objects(mesh, name)
        if folder:
            dress(name)
            shoot(folder, name, mesh)
        else:
            kit.export(ROOT/"assets/music"/(name+".glb"), objs)


if __name__ == "__main__":
    main()
