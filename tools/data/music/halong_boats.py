"""The boats of the Ha Long song design. The water line is y = 0, the bow points towards -X, metres.

A hull is a grid of frames: length stations by points from gunwale to gunwale, drawn outside and inside, so a boat is
seen into from a cliff road above it.
"""
from functools import partial
from math import cos, pi, sin, tau

import numpy as np

import halong_parts as kit


def _rng(name):
    return np.random.default_rng([ord(c) for c in name])


def hull(m, length, beam, side, draught, bow=1.2, stern=.6, paint="plank", band=None, full=.55, inside="plank", transom=.55, rail="teak"):
    """A planked hull. side: height of the gunwale amidships, bow and stern: how much higher it sweeps at the ends,
    full: how square its sections are, transom: width of the stern compared with the beam.
    Returns gunwale(t, s): the rail's point at share t from bow to stern on side s."""
    n, k = (9, 3) if m.lod else (33, 9)
    t = np.linspace(0., 1., n)

    def shape(t):
        wide = beam/2.*np.where(t < .5, np.sin(pi*np.clip(t, 0., .5))**.72, transom+(1.-transom)*np.cos(pi*(t-.5))**1.0)
        top = side+bow*np.clip(1.-t/.55, 0., 1.)**2.2+stern*np.clip((t-.55)/.45, 0., 1.)**2.
        keel = -draught*np.clip(np.sin(pi*np.clip(t*.93+.05, 0., 1.)), 0., 1.)**.6
        x = -length/2.+length*t
        return x, wide, top, keel
    x, wide, top, keel = shape(t)
    a = np.linspace(0., 1., k)

    def side_grid(shrink=0.):
        w = np.maximum(wide-shrink, 0.)[:, None]
        return np.stack((np.broadcast_to(x[:, None], (n, k)), top[:, None]+(keel+shrink-top)[:, None]*a, w*(1.-a**(1./(1.-full)))), axis=-1)
    outer, inner = side_grid(), side_grid(.07)
    # Both skins end in the stem: keep the inner one behind it.
    inner[..., 0] += .10*np.clip(1.-t/.2, 0., 1.)[:, None]
    # The stem rakes forward.
    for grid in (outer, inner):
        rake = np.clip(1.-t/.25, 0., 1.)[:, None]**2
        grid[..., 0] += rake*(grid[..., 1]-side)*-.28
    for s in (-1., 1.):
        o, i = outer*[1., 1., s], inner*[1., 1., s]
        strips = [(paint, 0, k)] if not band or m.lod else [(band, 0, 3), (paint, 2, k)]
        for key, p, q in strips:
            for j in range(n-1):
                for c in range(p, q-1):
                    quad, uv = [o[j, c], o[j+1, c], o[j+1, c+1], o[j, c+1]], [(a[c]*1.6, x[j]), (a[c]*1.6, x[j+1]), (a[c+1]*1.6, x[j+1]), (a[c+1]*1.6, x[j])]
                    m.face(key, quad if s < 0 else quad[::-1], uv if s < 0 else uv[::-1], True)
        for j in range(n-1):
            for c in range(k-1):
                quad, uv = [i[j, c], i[j+1, c], i[j+1, c+1], i[j, c+1]], [(a[c]*1.6, x[j]), (a[c]*1.6, x[j+1]), (a[c+1]*1.6, x[j+1]), (a[c+1]*1.6, x[j])]
                m.face(inside, quad if s > 0 else quad[::-1], uv if s > 0 else uv[::-1], True)
        kit.tube(m, rail, o[:, 0]+(0., .02, 0.), .055 if beam > 2. else .035, 6)
        if beam > 2. and not m.lod:
            kit.tube(m, rail, o[:, 2]+(0., 0., s*.02), .04, 6)
    # The transom.
    ring = np.concatenate((outer[-1], (outer[-1]*[1., 1., -1.])[-2::-1]))
    m.face(paint, ring, ring[:, [2, 1]])
    m.face(inside, ring[::-1]-(.05, 0., 0.), ring[::-1][:, [2, 1]])
    if not m.lod:
        for j in range(3, n-2, 3):
            path = np.concatenate((inner[j], (inner[j]*[1., 1., -1.])[-2::-1]))
            kit.tube(m, inside, path*[1., 1., .99], .03, 5)

    def gunwale(u, s):
        return np.array([np.interp(u, t, outer[:, 0, 0]), np.interp(u, t, outer[:, 0, 1]), s*np.interp(u, t, outer[:, 0, 2])])
    return gunwale


def deck(m, gunwale, a, b, drop, key="plank"):
    """A planked deck between shares a and b of the length, drop metres below the gunwale."""
    t = np.linspace(a, b, 3 if m.lod else 15)
    grid = np.array([[gunwale(u, s)*[1., 1., .97]-(0., drop, 0.) for u in t] for s in (-1., 0., 1.)])
    grid[..., 1] = grid[0, :, 1]
    kit.sheet(m, key, grid)


def eye(m, gunwale, u=.10):
    """The painted eyes that let a Vietnamese boat find its way."""
    if m.lod:
        return
    for s in (-1., 1.):
        p, q = gunwale(u, s), gunwale(u+.06, s)
        along = (q-p)/np.linalg.norm(q-p)
        out = np.cross((0., 1., 0.), along)*(1. if s > 0 else -1.)
        out = out if out[2]*s > 0 else -out
        c = (p+q)/2.-(0., .30, 0.)
        for r, key, lift in ((.20, "white", .05), (.11, "black", .07), (.04, "white", .085)):
            ring = [c+out*lift+along*1.5*r*cos(a)+np.array([0., r*sin(a), 0.]) for a in np.linspace(0., tau, 18)[:-1]]
            n = np.cross(ring[1]-ring[0], ring[2]-ring[0])
            m.face(key, ring if n @ out > 0 else ring[::-1], [(k*.01, 0.) for k in range(17)])


def batten_sail(m, foot, height, width, sheet=.35, key="sail", battens=7, rake=.05):
    """A fan-shaped junk sail on its mast: battens hold panels that belly between them, its leech scalloped.

    foot: the mast's step. sheet: radians the boom swings off the centre line. The sail reaches back along +X."""
    foot = np.asarray(foot, float)
    along = np.array([cos(sheet), 0., sin(sheet)])
    belly = np.array([-sin(sheet), 0., cos(sheet)])
    mast = lambda h: foot+np.array([rake*h, h, 0.])
    kit.tube(m, "teak", [mast(h) for h in np.linspace(0., height*1.12, 4)], [.15, .14, .11, .06], 12)
    rows, cols = battens*(1 if m.lod else 5), 4 if m.lod else 20
    low = height*.13
    grid, uv = [], []
    for j in range(rows+1):
        t = j/rows
        panel = t*battens
        within = panel-min(int(panel), battens-1)
        # Each batten is a spoke of the fan: the higher, the steeper it stands.
        lift = .06+.62*t**1.4
        reach = width*(1.-.42*t**2.2)*(1.-.05*sin(pi*within))
        luff = -width*.20*(1.-.55*t)
        row, line = [], []
        for i in range(cols+1):
            u = i/cols
            f = luff+(reach-luff)*u
            y = low+t*(height*.90-low)+max(f, 0.)*lift*.55
            out = .10*width*sin(pi*u)*(.6+.4*sin(pi*within))+.05*width*sin(pi*within)*sin(pi*u)
            row.append(mast(y)+along*f+belly*out)
            line.append((f, y))
        grid.append(row)
        uv.append(line)
    grid = np.array(grid)
    kit.sheet(m, key, grid, np.array(uv), two=True)
    step = rows//battens
    for j in range(0, rows+1, step):
        for off in (-1, 1):
            if m.lod and off > 0:
                continue
            kit.tube(m, "bamboo", grid[j]+belly*.035*off, .035 if j else .06, 6)
        if not m.lod:
            kit.tube(m, "rope", [grid[j, -1], foot+along*width*1.02+(0., .45, 0.)], .008, 4, False)
    if not m.lod:
        kit.tube(m, "rope", [mast(height*1.1), grid[-1, cols//2]], .012, 4, False)


def junk(m, name, sails=3, key="sail", paint="teak"):
    """A Ha Long junk, 23 m long: swept wooden hull, high stern with cabins and galleries, two or three battened sails."""
    rng = _rng(name)
    rim = hull(m, 23., 6.0, 1.75, 1.3, 1.7, 1.5, paint, "redpaint" if name == "junk1" else "plank", .60, "plank", .72)
    deck(m, rim, .07, .97, .45)
    eye(m, rim)
    # The cabin: windows between posts, a covered gallery and a railed roof deck.
    y, x0, x1, wide = 1.35, -3.4, 9.6, 3.9
    for s in (-1, 1):
        part = kit.Part(m.lod)
        run = x1-x0
        count = 7
        holes = [(-run/2.+(k+.5)*run/count, 1.0, 1.05, 1.0) for k in range(count)]
        kit.wall(part, "teak", -run/2., run/2., 0., 2.4, 0., holes, .12)
        for x, sill, w, h in holes:
            kit.window(part, x, sill, 0., w, h, "whitepaint", rng=rng)
        for k in range(count+1):
            part.box("teak", (-run/2.+k*run/count, 1.2, -.04), (.12, 2.4, .10), grain=1, rng=rng)
        m.turned(part, 0. if s < 0 else pi, ((x0+x1)/2., y, s*wide/2.))
    for x, turn in ((x0, pi/2.), (x1, -pi/2.)):
        part = kit.Part(m.lod)
        kit.wall(part, "teak", -wide/2., wide/2., 0., 2.4, 0., [(0., .05, 1.1, 2.0)], .1)
        kit.pane(part, "dark", 0., .05, .09, 1.1, 2.0)
        m.turned(part, turn, (x, y, 0.))
    top = y+2.45
    m.box("plank", ((x0+x1)/2., top, 0.), (x1-x0+1.4, .12, wide+1.5), rng=rng)
    m.box("redpaint", ((x0+x1)/2., top-.12, 0.), (x1-x0+1.5, .14, wide+1.6), rng=rng)
    a, b, z = x0-.6, x1+.6, wide/2.+.65
    for p, q in (((a, -z), (b, -z)), ((a, z), (b, z)), ((a, -z), (a, z)), ((b, -z), (b, z))):
        kit.balustrade(m, p, q, top+.06, "wood", .85)
    # The wheelhouse with its swept roof, deck chairs under a striped awning.
    m.box("teak", (7.4, top+1.15, 0.), (2.6, 2.2, 2.6), rng=rng)
    for s in (-1, 1):
        m.box("glass", (7.4, top+1.45, s*1.31), (2.1, .8, .02))
    m.box("glass", (6.09, top+1.45, 0.), (.02, .8, 2.1))
    kit.swept_roof(m, 2.6, 2.6, top+2.25, .75, "tiles", .35, .5, .5, "redpaint", x=7.4, rib=.6)
    grid = np.array([[(x, top+2.35-.10*sin(pi*u)+.25*(1.-v*v), v*z) for u, x in enumerate(np.linspace(.4, 5.4, 4))] for v in np.linspace(-1., 1., 7)])
    kit.sheet(m, "cream", grid, two=True)
    for x in (.4, 5.4):
        for s in (-1, 1):
            m.log("teak", (x, top, s*z), (x, top+2.35, s*z), .04, 7)
    if not m.lod:
        for k in range(4):
            x = 1.0+1.1*k
            for s in (-1, 1):
                seat = np.array([[(x+u, top+.35+max(0., u-.35)*.9-.05*sin(pi*u), s*1.4+v) for u in np.linspace(-.6, .9, 7)] for v in (-.3, .3)])
                kit.sheet(m, "cream", seat, two=True)
                for v in (-.3, .3):
                    m.beam("teak", (x-.55, top+.06, s*1.4+v), (x+.45, top+.55, s*1.4+v), .04, .05)
                    m.beam("teak", (x+.35, top+.06, s*1.4+v), (x-.35, top+.36, s*1.4+v), .04, .05)
        for u in np.linspace(.35, .92, 8):
            for s in (-1, 1):
                p = rim(u, s)
                ring = [p+(.33*cos(t), -.55+.33*sin(t), s*.12) for t in np.linspace(0., tau, 19)]
                kit.tube(m, "rubber", ring, .085, 8, False)
        for k in range(9):
            kit.lantern(m, (x0+.6+1.45*k, top-.55, -(wide/2.+.55)), .16, "lantern_red", .18)
        # Anchor windlass at the bow.
        m.log("teak", (-8.6, 2.1, -.9), (-8.6, 2.1, .9), .16, 12)
        kit.tube(m, "rope", [(-8.6+.18*cos(t), 2.1+.18*sin(t), -.5+t*.012) for t in np.linspace(0., 60., 240)], .02, 4, False)
    kit.tube(m, "teak", [(-10.6, 3.0, 0.), (-13.6, 4.1, 0.)], [.12, .06], 8)
    batten_sail(m, (-7.4, 1.3, 0.), 10.5, 4.3, .42, key, 6, -.06)
    batten_sail(m, (-1.6, 1.3, 0.), 15.0, 6.6, .34, key, 8)
    if sails > 2:
        batten_sail(m, (9.9, 3.2, 0.), 8.2, 3.6, .25, key, 5, .08)
    # The national flag at the stern.
    kit.tube(m, "teak", [(11.2, 3.0, 0.), (12.5, 5.6, 0.)], .035, 7)
    cloth = np.array([[(12.4+1.35*u, 5.5-.9*v-.18*u, .14*sin(6.*u+v)) for u in np.linspace(0., 1., 9)] for v in np.linspace(0., 1., 4)])
    kit.sheet(m, "flag", cloth, two=True)


def trawler(m, name, paint="bluepaint", band="redpaint"):
    """A wooden fishing boat, 14 m long: bright hull, wheelhouse aft, derricks with lamps and hanging nets."""
    rng = _rng(name)
    rim = hull(m, 14., 4.1, 1.15, 1.0, 1.35, .55, paint, band, .60, "greenpaint", .78, "whitepaint")
    deck(m, rim, .08, .97, .42)
    eye(m, rim)
    part = kit.Part(m.lod)
    y, x0, x1, wide = .78, 1.6, 5.2, 2.5
    for s in (-1, 1):
        side = kit.Part(m.lod)
        kit.wall(side, "whitepaint", -1.8, 1.8, 0., 2.2, 0., [(-1., 1.1, .9, .7), (.2, 1.1, .9, .7), (1.2, .05, .65, 1.8)], .06)
        for x in (-1., .2):
            kit.window(side, x, 1.1, 0., .9, .7, "bluepaint", rng=rng)
        kit.pane(side, "dark", 1.2, .05, .06, .65, 1.8)
        part.turned(side, 0. if s < 0 else pi, ((x0+x1)/2., y, s*wide/2.))
    for x, turn in ((x0, pi/2.), (x1, -pi/2.)):
        side = kit.Part(m.lod)
        kit.wall(side, "whitepaint", -wide/2., wide/2., 0., 2.2, 0., [(-.62, 1.1, .95, .75), (.62, 1.1, .95, .75)], .06)
        for z in (-.62, .62):
            kit.window(side, z, 1.1, 0., .95, .75, "bluepaint", rng=rng)
        part.turned(side, turn, (x, y, 0.))
    m.extend(part)
    m.box(band, ((x0+x1)/2., y+2.27, 0.), (x1-x0+.9, .14, wide+.8), rng=rng)
    m.box("blueiron", (x1+.9, y+2.05, 0.), (1.9, .05, wide+.4))
    kit.tube(m, "whitepaint", [(x0-.3, y, 0.), (x0-.3, y+6.2, 0.)], [.10, .05], 9)
    for s in (-1, 1):
        kit.tube(m, "whitepaint", [(x0-.3, y+1.4, 0.), (x0-3.6, y+4.6, s*2.4)], [.07, .04], 7)
        kit.tube(m, "rope", [(x0-3.6, y+4.6, s*2.4), (x0-.3, y+6.1, 0.)], .012, 4, False)
        if not m.lod:
            for k in range(6):
                x = -4.4+1.0*k
                kit.lathe(m, "white", (x, y+2.55, s*1.35), [(0., -.13), (.07, -.10), (.10, 0.), (.06, .09), (.05, .16)], 9)
        kit.tube(m, "dark", [(-4.6, y+2.75, s*1.35), (1.6, y+2.75, s*1.35)], .025, 5)
        m.log("whitepaint", (-4.6, y, s*1.35), (-4.6, y+2.75, s*1.35), .04, 7)
    cols, rows = (4, 2) if m.lod else (19, 9)
    net = np.array([[(x0-3.4+3.0*u, y+4.3+.9*u-v*(3.0-.9*abs(2.*u-1.)), 2.2*(1.-u)*(1.-.5*v)+.12*sin(12.*u)*v) for u in np.linspace(0., 1., cols)] for v in np.linspace(0., 1., rows)])
    kit.sheet(m, "net", net, two=True)
    if not m.lod:
        for k in range(16):
            x, z = rng.uniform(-3.6, .4), rng.uniform(-1.2, 1.2)
            m.box(rng.choice(("bluecloth", "orange", "white")), (x, y+.18+(.33 if k > 10 else 0.), z), (.62, .30, .42), np.array([[cos(k), 0., sin(k)], [0., 1., 0.], [-sin(k), 0., cos(k)]]))
        for k in range(7):
            kit.lathe(m, "orange", (-5.0+.08*k, y+.22+.05*(k % 3), -.8+.26*k), [(.14*sin(t), -.14*cos(t)) for t in np.linspace(0., pi, 8)], 12)
        for u in np.linspace(.3, .9, 5):
            for s in (-1, 1):
                p = rim(u, s)
                kit.tube(m, "rubber", [p+(.27*cos(t), -.42+.27*sin(t), s*.11) for t in np.linspace(0., tau, 17)], .075, 7, False)
    cloth = np.array([[(x0-.3+.95*u, y+6.1-.62*v-.1*u, .10*sin(6.*u+v)) for u in np.linspace(0., 1., 7)] for v in (0., .5, 1.)])
    kit.sheet(m, "flag", cloth, two=True)


def person(m, x, y, z, turn=0., shirt="bluecloth", rowing=False):
    """A seated fisher under a conical hat."""
    c, s = cos(turn), sin(turn)

    def at(*p):
        return np.array([x+c*p[0]-s*p[2], y+p[1], z+s*p[0]+c*p[2]])
    kit.tube(m, shirt, [at(0., .02, 0.), at(0., .22, 0.), at(-.04, .45, 0.), at(-.05, .56, 0.), at(-.05, .62, 0.)], [.15, .165, .185, .12, .06], 12)
    kit.lathe(m, "skin", at(-.07, .62, 0.), [(0., 0.), (.07, .03), (.098, .12), (.09, .20), (0., .25)], 12)
    kit.lathe(m, "bamboo", at(-.07, .765, 0.), [(.235, 0.), (.12, .085), (0., .175), ], 16)
    kit.lathe(m, "bamboo", at(-.07, .765, 0.), [(0., .165), (.12, .078), (.235, -.006)], 16)
    for side in (-1, 1):
        kit.tube(m, "black", [at(0., .08, side*.09), at(-.36, .20, side*.13), at(-.42, -.18, side*.12)], [.085, .07, .05], 9)
        hand = at(-.42, .34, side*.16) if rowing else at(-.30, .16, side*.12)
        kit.tube(m, shirt, [at(-.05, .52, side*.17), at(-.16, .32, side*.24), hand], [.06, .05, .04], 8)
        kit.lathe(m, "skin", hand, [(0., -.05), (.045, 0.), (0., .05)], 7)


def oar(m, grip, blade, wide=.09, length=.62):
    """An oar from its grip to the tip of the blade, both (x, y, z)."""
    grip, blade = np.asarray(grip, float), np.asarray(blade, float)
    way = (blade-grip)/np.linalg.norm(blade-grip)
    kit.tube(m, "plank", [grip, blade-way*length*.7], .021, 7)
    across = np.cross(way, (0., 1., 0.))
    across /= np.linalg.norm(across)
    m.box("plank", blade-way*length/2., (length, .022, wide*2.), np.stack((way, np.cross(across, way), across)), grain=0)


def sampan(m, name, roof=True, paint="plank"):
    """A narrow rowing boat, 6 m long, with an arched bamboo cover and its rower."""
    rng = _rng(name)
    rim = hull(m, 6.2, 1.35, .42, .28, .42, .34, paint, None, .55, "plank", .45)
    for u in (.22, .74, .86):
        p, q = rim(u, -1.), rim(u, 1.)
        m.beam("plank", p-(0., .10, 0.), q-(0., .10, 0.), .24, .04, rng=rng)
    if roof:
        n = 4 if m.lod else 13
        arch = np.array([[(x, .42+.92*sin(a), -.64*cos(a)) for x in np.linspace(-.9, 1.0, 5)] for a in np.linspace(0., pi, n)])
        kit.sheet(m, "mat", arch, two=True)
        if not m.lod:
            for x in (-.9, .05, 1.0):
                kit.tube(m, "bamboo", [(x, .42+.94*sin(a), -.66*cos(a)) for a in np.linspace(0., pi, 13)], .02, 5)
    person(m, 1.75, .34, 0., 0., "cloth" if name == "sampan1" else "greencloth", True)
    for s in (-1, 1):
        oar(m, (1.30, .76, s*.16), (.35, -.22, s*2.35))
    if not m.lod:
        for k in range(3):
            kit.lathe(m, "mat", (-1.55+.5*k, .12, .1*(-1)**k), [(0., 0.), (.17, .02), (.23, .24), (.21, .24), (.16, .05)], 13)
            for j in range(7):
                m.blob(("orange", "lemon", "melon")[k], (-1.55+.5*k+.09*cos(j), .32, .1*(-1)**k+.09*sin(j)), .07, rng=rng, jitter=.04)


def basket(m, name="basket"):
    """A round basket boat of woven bamboo, 2 m across, with its paddler."""
    outline = [(0., -.16), (.55, -.13), (.86, .06), (1.0, .34), (1.03, .50)]
    kit.lathe(m, "mat", (0., 0., 0.), outline, 24)
    kit.lathe(m, "mat", (0., .02, 0.), [(r*.96, y) for r, y in outline[::-1]], 24)
    for y in (.50, .40):
        kit.tube(m, "bamboo", [(1.03*cos(t), y, 1.03*sin(t)) for t in np.linspace(0., tau, 9 if m.lod else 33)], .035, 7, False)
    m.box("plank", (.25, .22, 0.), (.28, .04, 1.75))
    person(m, .25, .22, 0., 0., "bluecloth", True)
    oar(m, (-.05, .98, .10), (-1.42, -.20, .16), .10, .5)


MODELS = {
    "junk1": partial(junk, name="junk1"),
    "junk2": partial(junk, name="junk2", sails=2, key="cream", paint="plank"),
    "trawler1": partial(trawler, name="trawler1"),
    "trawler2": partial(trawler, name="trawler2", paint="greenpaint", band="whitepaint"),
    "trawler3": partial(trawler, name="trawler3", paint="redpaint", band="bluepaint"),
    "sampan1": partial(sampan, name="sampan1"),
    "sampan2": partial(sampan, name="sampan2", roof=False, paint="bluepaint"),
    "basket": basket,
}
