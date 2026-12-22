"""What stands along the coast road of the Amalfi song design: little cars and scooters, lemon stands, lamps, festival
lights, the timing gate, terrace walls with lemon groves, and the arches that carry the road. Fronts face -Z, metres."""
from functools import partial
from math import cos, pi, sin, tau

import numpy as np

import amalfi_houses as house
import halong_parts as kit

FOOT = house.FOOT
_rng = house._rng


def wheel(m, x, y, z, r, wide=.13, hub="chrome"):
    """A tyre on a chrome cap, its axle along Z."""
    n = 10 if m.lod else 24
    ring = [(x+(r-.05)*cos(t), y+(r-.05)*sin(t), z) for t in np.linspace(0., tau, n)]
    kit.tube(m, "rubber", ring, wide*.5, 9, False)
    for s in (-1, 1):
        disc = [(x+(r-.06)*cos(t), y+(r-.06)*sin(t), z+s*wide*.32) for t in np.linspace(0., tau, n)[:-1]]
        for key, f, lift in (("dark", 1., 0.), (hub, .68, .02), ("white", .22, .035)):
            p = [np.array([x+(q[0]-x)*f, y+(q[1]-y)*f, q[2]+s*lift]) for q in disc]
            m.face(key, p if s > 0 else p[::-1], [(q[0], q[1]) for q in p])


def loft(m, key, sections, smooth=True, close=False):
    """A skin over sections: arrays of points with one count, laid from front to back."""
    grid = np.asarray(sections, float)
    if m.lod:
        grid = grid[::2] if len(grid) % 2 else np.concatenate((grid[::2], grid[-1:]))
    middle = grid.reshape(-1, 3).mean(axis=0)
    for a, b in zip(grid, grid[1:]):
        for j in range(len(a)-(0 if close else 1)):
            k = (j+1) % len(a)
            q = [a[j], b[j], b[k], a[k]]
            n = np.cross(q[2]-q[0], q[3]-q[1])
            if n @ (np.mean(q, axis=0)-middle) < 0.:
                q = q[::-1]
            if np.linalg.norm(n) > 1e-7:
                m.face(key, q, [(p[2], p[1]) for p in q], smooth)


def cinquecento(m, name, paint="skypaint"):
    """A small rounded car of the sixties, 3 m long, its nose towards -X. Folded roof, chrome bumpers, luggage on top."""
    rng = _rng(name)
    # Outline from the nose to the tail: x, sill, shoulder height, half width at the shoulder.
    body = np.array([(-1.47, .34, .52, .40), (-1.44, .27, .62, .54), (-1.34, .23, .72, .61), (-1.10, .21, .80, .645), (-.70, .20, .855, .66),
                     (-.30, .20, .87, .665), (.20, .20, .88, .665), (.70, .20, .87, .66), (1.05, .21, .83, .645), (1.32, .23, .74, .61),
                     (1.44, .28, .63, .54), (1.48, .35, .52, .42)])
    x = np.linspace(-1.47, 1.48, 33)
    sill, top, wide = (np.interp(x, body[:, 0], body[:, k]) for k in (1, 2, 3))
    ring = []
    for a, lo, hi, w in zip(x, sill, top, wide):
        t = np.linspace(-pi/2., pi/2., 25)
        e = .5
        yy = (lo+hi)/2.+(hi-lo)/2.*np.sign(np.sin(t))*abs(np.sin(t))**e
        zz = w*abs(np.cos(t))**e
        half = np.column_stack((np.full(25, a), yy, zz))
        ring.append(np.concatenate((half, (half*[1., 1., -1.])[::-1][1:-1])))
    loft(m, paint, ring, close=True)
    for end in (0, -1):
        p = ring[end]
        m.face(paint, p if np.cross(p[1]-p[0], p[2]-p[0])[0]*(-1 if end == 0 else 1) > 0 else p[::-1], p[:, [2, 1]])
    # The glasshouse, narrower towards a round roof.
    cab = np.array([(-.72, .84, .60), (-.42, 1.16, .55), (-.25, 1.29, .52), (.10, 1.335, .51), (.55, 1.30, .50), (.86, 1.13, .52), (1.10, .82, .57)])
    u = np.linspace(-.72, 1.10, 19)
    roof, width = np.interp(u, cab[:, 0], cab[:, 1]), np.interp(u, cab[:, 0], cab[:, 2])
    ring = []
    for a, hi, w in zip(u, roof, width):
        lo = np.interp(a, x, top)-.05
        t = np.linspace(0., pi, 17)
        ring.append(np.column_stack((np.full(17, a), lo+(hi-lo)*np.sin(t)**.45, w*np.sign(np.cos(t))*abs(np.cos(t))**.5*np.where(np.sin(t) > .5, .93, 1.))))
    loft(m, paint, ring)
    # Glass a hair outside the skin: windscreen, rear and side windows.
    for a0, a1, b0, b1, w in ((-.655, -.40, .905, 1.17, .44), (1.055, .86, .885, 1.11, .43)):
        s = -1. if a0 < 0 else 1.
        q = [(a0+s*.035, b0, w), (a0+s*.035, b0, -w), (a1+s*.035, b1, -w*.88), (a1+s*.035, b1, w*.88)]
        n = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
        m.face("glass", q if n[0]*s > 0 else q[::-1], [(p[2], p[1]) for p in q])
    for s in (-1, 1):
        for a, b in ((-.46, .16), (.22, .74)):
            q = [(a, .915, s*.585), (b, .915, s*.585), (b-(.10 if b > .5 else 0.), 1.20, s*.535), (a+(.20 if a < 0 else 0.), 1.20, s*.535)]
            m.face("glass", q if s > 0 else q[::-1], [(p[0], p[1]) for p in q])
        for c in (-.98, .92):
            wheel(m, c, .265, s*.60, .265)
            arch = [(c+.33*cos(a), .265+.33*sin(a), s*.655) for a in np.linspace(-.1, pi+.1, 6 if m.lod else 19)]
            kit.tube(m, "dark", arch, .035, 6)
        # Round eyes, small lamps, door line, handle and mirror.
        kit.lathe(part := kit.Part(m.lod), "chrome", (0., 0., 0.), [(.105, 0.), (.115, .03), (.098, .045)], 18)
        kit.lathe(part, "white", (0., 0., 0.), [(.10, .038), (.06, .062), (0., .07)], 18)
        turn = np.array([[0., 0., 1.], [-1., .12, 0.], [0., 1., 0.]])
        m.extend(part, (-1.36, .63, s*.43), turn)
        m.box("flag", (1.425, .60, s*.42), (.05, .13, .08))
        if not m.lod:
            for a in (-.52, .20):
                m.box("dark", (a, .60, s*.668), (.008, .52, .006))
            m.box("chrome", (.10, .72, s*.675), (.12, .02, .02))
            m.box("chrome", (-.05, .44, s*.668), (2.1, .018, .012))
            kit.tube(m, "chrome", [(-.50, .88, s*.62), (-.52, .98, s*.74)], .009, 5)
            m.blob("chrome", (-.52, 1., s*.76), .055, (.4, 1., 1.))
    for a, h in ((-1.51, .37), (1.52, .39)):
        path = [(a*(1.-.10*abs(z/.62)**2.4), h, z) for z in np.linspace(-.62, .62, 9)]
        kit.tube(m, "chrome", path, .032, 7)
    m.box("white", (-1.535, .30, 0.), (.012, .09, .30))
    if name.endswith("1"):
        for a in (-.05, .45):
            kit.tube(m, "chrome", [(a, 1.30, -.48), (a, 1.40, -.46), (a, 1.40, .46), (a, 1.30, .48)], .012, 5)
        m.box("wood", (.05, 1.50, .05), (.62, .19, .46), rng=house.own(rng))
        m.box("cloth", (.45, 1.47, -.05), (.34, .13, .60), rng=house.own(rng))


def ape(m, name="ape"):
    """A three-wheeled delivery van with its bed full of lemon crates."""
    rng = _rng(name)
    paint = "majblue" if name == "ape" else "greenpaint"
    rows = []
    for x, lo, hi, w in ((-1.45, .45, .80, .30), (-1.38, .32, 1.0, .46), (-1.18, .28, 1.32, .57), (-.90, .28, 1.58, .62), (-.45, .28, 1.62, .63), (-.36, .28, 1.60, .62)):
        t = np.linspace(-pi/2., pi/2., 13)
        half = np.column_stack((np.full(13, x), (lo+hi)/2.+(hi-lo)/2.*np.sign(np.sin(t))*abs(np.sin(t))**.32, w*abs(np.cos(t))**.32))
        rows.append(np.concatenate((half, (half*[1., 1., -1.])[::-1][1:-1])))
    loft(m, paint, rows, close=True)
    m.face(paint, rows[0][::-1], rows[0][::-1][:, [2, 1]])
    m.face(paint, rows[-1], rows[-1][:, [2, 1]])
    q = [(-1.30, 1.02, .42), (-1.30, 1.02, -.42), (-1.02, 1.48, -.46), (-1.02, 1.48, .46)]
    q = [np.add(p, (-.055, .02, 0.)) for p in q]
    m.face("glass", q[::-1], [(p[2], p[1]) for p in q])
    m.face("glass", q, [(p[2], p[1]) for p in q])
    for s in (-1, 1):
        q = [(-.98, .98, s*.637), (-.50, .98, s*.642), (-.50, 1.42, s*.632), (-.85, 1.42, s*.627)]
        m.face("glass", q if s > 0 else q[::-1], [(p[0], p[1]) for p in q])
        wheel(m, .82, .24, s*.55, .24)
        m.blob("white", (-1.42, .74, s*.28), .075, (.5, 1., 1.))
        m.box(paint, (.62, .66, s*.66), (1.95, .30, .05))
    wheel(m, -1.16, .24, 0., .24)
    m.box(paint, (.62, .49, 0.), (1.95, .07, 1.36))
    for x in (-.34, 1.58):
        m.box(paint, (x, .66, 0.), (.05, .30, 1.34))
    for i in range(3):
        for j in range(2):
            c = np.array([-.02+.60*i, .66+.0*j, -.32+.64*j])
            m.box("wood", c, (.56, .26, .58), rng=house.own(rng), skip=((1, 1),))
            for _ in range(5 if m.lod else 22):
                m.blob("lemon", c+(rng.uniform(-.22, .22), .13+rng.uniform(0., .06), rng.uniform(-.23, .23)), .058 if not m.lod else .10, (1.3, 1., 1.), rng, .06)


def vespa(m, name, paint="sun"):
    """A scooter on its stand, nose towards -X: leg shield, step, rounded cowls, round lamp on the handlebar."""
    lean = .07
    part = kit.Part(m.lod)
    wheel(part, -.62, .22, 0., .22, .10)
    wheel(part, .60, .22, 0., .22, .10)
    # Leg shield and foot board in one sweep.
    path = np.array([(-.40, .98), (-.445, .75), (-.40, .50), (-.30, .32), (-.08, .27), (.18, .27)])
    wide = np.array([.16, .27, .27, .23, .19, .17])
    kit.sheet(part, paint, np.array([[(x+.03*(z/.2)**2*(y > .4), y, z) for z in np.linspace(-w, w, 9)] for (x, y), w in zip(path, wide)]), two=True)
    rows = []
    for x, lo, hi, w in ((.12, .28, .62, .10), (.20, .24, .74, .17), (.38, .20, .78, .24), (.62, .22, .77, .25), (.84, .32, .72, .19), (.98, .44, .62, .08)):
        t = np.linspace(0., tau, 19)[:-1]
        rows.append(np.column_stack((np.full(18, x), (lo+hi)/2.+(hi-lo)/2.*np.sin(t), w*np.cos(t))))
    loft(part, paint, rows, close=True)
    part.face(paint, rows[0], rows[0][:, [2, 1]])
    part.face(paint, rows[0][::-1], rows[0][::-1][:, [2, 1]])
    part.face(paint, rows[-1][::-1], rows[-1][::-1][:, [2, 1]])
    part.face(paint, rows[-1], rows[-1][:, [2, 1]])
    for x, w, long in ((.24, .125, .17), (.62, .13, .20)):
        part.blob("leather", (x, .80, 0.), 1., (long, .055, w))
    part.box("leather", (.42, .795, 0.), (.40, .07, .22))
    fender = [np.column_stack((np.full(9, -.62+.29*cos(a)), .22+.29*sin(a)*np.ones(9)+.02*np.sin(np.linspace(0., pi, 9)), .085*np.cos(np.linspace(0., pi, 9)))) for a in np.linspace(.35, pi-.55, 9)]
    kit.sheet(part, paint, np.array(fender), two=True)
    kit.tube(part, paint, [(-.62, .30, 0.), (-.50, .62, 0.), (-.42, 1.02, 0.)], [.035, .04, .05], 9)
    kit.tube(part, "chrome", [(-.34, 1.06, -.33), (-.42, 1.05, -.10), (-.42, 1.05, .10), (-.34, 1.06, .33)], .016, 7)
    for s in (-1, 1):
        kit.tube(part, "rubber", [(-.35, 1.06, s*.23), (-.33, 1.06, s*.35)], .022, 7)
        if not m.lod:
            kit.tube(part, "chrome", [(-.36, 1.07, s*.25), (-.34, 1.24, s*.30)], .007, 4)
            part.blob("chrome", (-.34, 1.28, s*.31), .05, (.35, 1., 1.))
    part.blob(paint, (-.46, 1.06, 0.), .09, (1., .9, 1.05))
    part.blob("white", (-.525, 1.065, 0.), .062, (.5, 1., 1.))
    part.box("flag", (.985, .56, 0.), (.03, .06, .08))
    if name.endswith("1"):
        part.box("wood", (.86, .92, 0.), (.34, .22, .34))
        house.bloom(part, (.86, 1.10, 0.), (.17, .12, .17), 120, _rng(name), ("leaf", "geranium", "sun", "white"), .05)
    m.extend(part, (0., 0., 0.), np.array([[1., 0., 0.], [0., cos(lean), sin(lean)], [0., -sin(lean), cos(lean)]]))


def bus(m):
    """A blue country bus of the coast line, 9.6 m long, waiting in its bay. Nose towards -X."""
    y0, y1, w = .42, 3.02, 1.2
    n = 21
    t = np.linspace(0., tau, 4*n+1)[:-1]
    e = .22
    ring = np.column_stack(((y0+y1)/2.+(y1-y0)/2.*np.sign(np.sin(t))*abs(np.sin(t))**e, w*np.sign(np.cos(t))*abs(np.cos(t))**e))
    rows = []
    for x, f in ((-4.78, .80), (-4.74, .90), (-4.62, .97), (-4.35, 1.), (-2., 1.), (2., 1.), (4.45, 1.), (4.68, .97), (4.78, .90)):
        mid = (y0+y1)/2.
        rows.append(np.column_stack((np.full(len(ring), x), mid+(ring[:, 0]-mid)*f, ring[:, 1]*f)))
    loft(m, "sitablue", rows, close=True)
    m.face("sitablue", rows[0][::-1], rows[0][::-1][:, [1, 0]])
    m.face("sitablue", rows[-1], rows[-1][:, [1, 0]])
    m.quad("glass", [(-4.83, 1.35, 1.02), (-4.83, 1.35, -1.02), (-4.80, 2.62, -1.0), (-4.80, 2.62, 1.0)][::-1])
    m.quad("glass", [(-4.83, 1.35, 1.02), (-4.83, 1.35, -1.02), (-4.80, 2.62, -1.0), (-4.80, 2.62, 1.0)])
    m.quad("glass", [(4.80, 1.5, 1.), (4.80, 1.5, -1.), (4.80, 2.5, -1.), (4.80, 2.5, 1.)])
    m.quad("glass", [(4.80, 1.5, 1.), (4.80, 1.5, -1.), (4.80, 2.5, -1.), (4.80, 2.5, 1.)][::-1])
    m.box("amber", (-4.82, 2.80, 0.), (.02, .20, 1.5))
    for s in (-1, 1):
        m.box("white", (0., 1.22, s*1.205), (9.0, .16, .012))
        for k in range(6):
            q = [(-3.6+1.33*k, 1.45, s*1.212), (-2.42+1.33*k, 1.45, s*1.212), (-2.42+1.33*k, 2.52, s*1.212), (-3.6+1.33*k, 2.52, s*1.212)]
            m.face("glass", q if s > 0 else q[::-1], [(p[0], p[1]) for p in q])
        for x in (-3.0, 2.75):
            wheel(m, x, .48, s*1.06, .48, .27)
            kit.tube(m, "dark", [(x+.56*cos(a), .48+.56*sin(a), s*1.19) for a in np.linspace(0., pi, 6 if m.lod else 17)], .05, 6)
        m.blob("white", (-4.80, .86, s*.86), .13, (.3, 1., 1.))
        m.box("flag", (4.79, .95, s*.95), (.03, .35, .14))
        kit.tube(m, "dark", [(-4.7, 2.45, s*1.1), (-4.95, 2.4, s*1.36), (-4.95, 1.95, s*1.38)], .02, 5)
        m.box("dark", (-4.95, 2.05, s*1.39), (.04, .36, .2))
    m.box("dark", (0., .40, 0.), (8.6, .2, 2.2))


def stand(m, name, cloth=("lemoncloth", "white"), kind="lemons"):
    """A wayside stand under a striped cloth, 3.6 m wide: giant lemons, or painted plates and jars."""
    rng = _rng(name)
    for x in (-1.7, 1.7):
        for z, h in ((-.3, 2.25), (1.5, 2.65)):
            m.log("wood", (x, -1.2, z), (x, h, z), .045, 8)
    house.striped(m, 0., 2.75, 1.7, 3.9, 2.2, cloth, .5)
    if kind == "lemons":
        house.fruit(m, 0., 3.2, rng, .1)
        for k in range(7):
            # Lemon braids hang from the front pole.
            x = -1.45+.48*k
            kit.tube(m, "rope", [(x, 2.2, -.25), (x, 1.55, -.25)], .008, 4, False)
            for j in range(2 if m.lod else 6):
                m.blob("lemon", (x+.045*(-1)**j, 2.05-.10*j, -.27), .06, (1., 1.3, 1.), rng, .05)
                house.bloom(m, (x, 2.1-.10*j, -.25), (.10, .06, .08), 8, rng, ("leaf",), .06)
        for k in range(4):
            kit.lathe(m, "limoncello", (1.1+.14*k, .74, .52), [(.05, 0.), (.05, .2), (.018, .26), (.018, .34)], 10)
    else:
        for row in range(3):
            y, z = .55+.42*row, .2+.45*row
            m.box("wood", (0., y, z), (3.3, .04, .45), rng=house.own(rng))
            for k in range(8):
                if row == 1 and k % 2:
                    r = rng.uniform(.09, .14)
                    kit.lathe(m, str(rng.choice(("majblue", "lemon", "white", "majgreen"))), (-1.4+.4*k, y+.02, z), [(.5*r, 0.), (r, r), (.6*r, 2.1*r), (.75*r, 2.6*r)], 14)
                else:
                    house.plate(m, (-1.4+.4*k, y+.20, z+.12), .17, rng.choice(house.PLATES, 3, False))
        for k in range(9):
            house.plate(m, (-1.5+.375*k, 2.28, -.33), .13, rng.choice(house.PLATES, 3, False))
    m.box("straw", (1.45, .45, 1.15), (.42, .05, .42))
    for a in (-.18, .18):
        for b in (-.18, .18):
            m.log("wood", (1.45+a, 0., 1.15+b), (1.45+a, .45, 1.15+b), .018, 5)


def terrazza(m):
    """The terrace of a trattoria, 9 x 4.4 m: tables under lemon vines, a menu board and strings of bulbs."""
    rng = _rng("terrazza")
    m.box("stone", (0., -FOOT/2.+.02, 2.2), (9., FOOT+.1, 4.4))
    m.quad("cotto", [(-4.45, .08, 4.35), (4.45, .08, 4.35), (4.45, .08, .05), (-4.45, .08, .05)])
    house.pergola(m, 0., 2.2, 8.2, 3.6, .08, 2.6, rng, False)
    for k in range(6 if m.lod else 34):
        m.blob("lemon", (rng.uniform(-4., 4.), 2.45+rng.uniform(-.2, .1), rng.uniform(.5, 4.)), .065, (1., 1.35, 1.), rng, .05)
    for x in (-3.3, -1.1, 1.1, 3.3):
        for z in (1.1, 3.2):
            house.table(m, x, .08, z, rng)
    for z in (.45, 3.95):
        festoon_line(m, (-4.3, 2.5, z), (4.3, 2.5, z), .28, 14)
    kit.balustrade(m, (4.4, 4.33), (-4.4, 4.33), .08, "iron", .95)
    m.box("dark", (-4.1, .75, -.28), (.62, 1.0, .05), np.array([[1., 0., 0.], [0., .97, .22], [0., -.22, .97]]))
    house.pot(m, 4.1, 0., -.3, rng, "lemon", .25)


def festoon_line(m, a, b, sag, bulbs):
    """A cable with warm bulbs from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0., 1., 5 if m.lod else 21)
    kit.tube(m, "black", a+t[:, None]*(b-a)-sag*(4.*t*(1.-t))[:, None]*np.array([0., 1., 0.]), .011, 4, False)
    for f in (np.arange(bulbs)+.5)/bulbs:
        p = a+f*(b-a)-(0., sag*4.*f*(1.-f)+.09, 0.)
        m.blob("bulb", p, .062, (1., 1.2, 1.))


def festoon(m):
    """Bulbs and paper pennants across a street, 18 m between their ends at y = 6.6."""
    festoon_line(m, (-9., 6.6, 0.), (9., 6.6, 0.), 1.0, 26)
    if m.lod:
        return
    for k in range(34):
        x = -8.6+.52*k
        y = 6.6-1.0*(1.-(x/9.)**2)
        p = [(x-.13, y, .02), (x+.13, y, .02), (x, y-.36, .02)]
        for order in (1, -1):
            m.face(("majblue", "lemon", "white", "cloth")[k % 4], p[::order], [(0., 0.), (.2, 0.), (.1, .3)])


def luminaria(m):
    """A festival arch over the road: a white timber lattice set with coloured bulbs, its feet 19 m apart."""
    for s in (-1, 1):
        for x in (8.4, 9.5):
            m.box("white", (s*x, 3.1, 0.), (.12, 8., .12), grain=1)
        for y in np.arange(.4, 6.8, .8):
            m.beam("white", (s*8.4, y, 0.), (s*9.5, y+.8, 0.), .09, .07)
            m.beam("white", (s*9.5, y, 0.), (s*8.4, y+.8, 0.), .09, .07)
    n = 12 if m.lod else 44
    t = np.linspace(pi, 0., n)
    for r, h in ((8.4, 3.2), (9.5, 4.3)):
        kit.tube(m, "white", [(r*cos(a), 7.1+h*sin(a), 0.) for a in t], .07, 6, False)
    for k in range(n):
        a = t[k]
        m.beam("white", (8.4*cos(a), 7.1+3.2*sin(a), 0.), (9.5*cos(a), 7.1+4.3*sin(a), 0.), .09, .07)
    colours = ("bulb", "bulb_red", "bulb", "bulb_blue", "bulb", "bulb_green")
    size = .13
    for r, h, count in ((8.4, 3.2, 40), (8.95, 3.75, 34), (9.5, 4.3, 46)):
        for k in range(0, count, 3 if m.lod else 1):
            a = pi*(k+.5)/count
            m.blob(colours[k % 6], (r*cos(a), 7.1+h*sin(a), -.10), size*(1.6 if m.lod else 1.))
    for f in range(3):
        c = np.array([(-4.6, 0., 4.6)[f], (8.55, 9.35, 8.55)[f], 0.])
        for r, k0 in ((.35, 0), (.72, 1)):
            count = 8 if r < .5 else 16
            for k in range(0, count, 2 if m.lod else 1):
                a = tau*k/count
                m.blob(colours[(k+k0) % 6], c+(r*cos(a), r*sin(a)-.75, -.06), .11)
            kit.tube(m, "white", [c+(r*cos(a), r*sin(a)-.75, 0.) for a in np.linspace(0., tau, 9 if m.lod else 21)], .025, 5, False)
    for s in (-1, 1):
        for y in np.arange(.8, 7., .55):
            m.blob(colours[int(y*5) % 6], (s*8.95, y, -.08), size)


def lamp(m):
    """A cast iron street lamp with one scrolled arm and a six-sided lantern, 4.2 m tall."""
    kit.lathe(m, "iron", (0., -.4, 0.), [(.20, 0.), (.20, .55), (.12, .70), (.14, .80), (.07, 1.0), (.06, 2.8), (.09, 2.86), (.05, 2.95), (.045, 4.4), (.07, 4.45), (0., 4.6)], 12)
    kit.tube(m, "iron", [(0., 3.55, 0.), (0., 3.95, -.25), (0., 4.05, -.62), (0., 3.92, -.88), (0., 3.72, -.9)], .024, 7)
    kit.tube(m, "iron", [(0., 3.2, 0.), (0., 3.35, -.25), (0., 3.62, -.42), (0., 3.86, -.36), (0., 3.82, -.22)], .016, 6)
    kit.lathe(m, "bulb", (0., 3.16, -.9), [(.08, 0.), (.165, .40)], 6, False)
    kit.lathe(m, "iron", (0., 3.54, -.9), [(.21, 0.), (.12, .12), (.05, .17), (0., .24)], 6, False)
    kit.lathe(m, "iron", (0., 3.10, -.9), [(0., 0.), (.09, .02), (.09, .06)], 6, False)
    if not m.lod:
        for k in range(6):
            a = k*tau/6
            kit.tube(m, "iron", [(.085*cos(a), 3.16, -.9+.085*sin(a)), (.17*cos(a), 3.56, -.9+.17*sin(a))], .009, 4, False)


def mirror(m):
    """The round traffic mirror at a blind bend, on a red and white pole."""
    for k in range(6):
        m.log(("white", "flag")[k % 2], (0., -.6+.55*k, 0.), (0., -.05+.55*k, 0.), .035, 9)
    m.log("steel", (0., 2.6, 0.), (0., 3.0, 0.), .035, 8)
    part = kit.Part(m.lod)
    kit.lathe(part, "flag", (0., 0., 0.), [(0., .02), (.50, .02), (.52, -.05), (.46, -.07)], 28)
    kit.lathe(part, "chrome", (0., 0., 0.), [(.47, -.065), (.30, -.115), (.12, -.135), (0., -.14)][::-1], 28)
    m.extend(part, (0., 2.75, -.05), np.array([[1., 0., 0.], [0., .12, .99], [0., -.99, .12]]))


def shrine(m):
    """A wayside Madonna: a plastered niche with a tiled hood, flowers and a votive light."""
    m.box("stone", (0., -.3, .1), (1.3, 1.6, .9))
    house.arcade(m, "celeste", -.55, .55, .5, 2.35, -.25, [(0., .85, .72, 1.15)], .45, "white")
    for s in (-1, 1):
        m.quad("bianco", [(s*.55, .5, -.25), (s*.55, .5, .5), (s*.55, 2.35, .5), (s*.55, 2.35, -.25)][::-s])
    kit.pane(m, "majblue", 0., .85, .19, .75, 1.2)
    kit.lathe(m, "white", (0., .87, .02), [(.13, 0.), (.12, .12), (.10, .45), (.06, .52), (.075, .60), (.06, .68), (0., .72)], 14)
    kit.lathe(m, "sky", (0., .87, .035), [(.14, 0.), (.13, .3), (.115, .5), (.09, .63), (.03, .73)], 14)
    kit.gable_roof(m, 1.2, .85, 2.35, .35, "tiles", .14, "white", 0., .12, sag=0., thick=.05)
    for side in (-1, 1):
        kit.gable(m, "bianco", .85, 2.35, .33, side*.55, side)
    house.pot(m, -.32, .87, -.12, _rng("sh"), r=.08)
    house.pot(m, .32, .87, -.12, _rng("si"), r=.08)
    m.blob("bulb_red", (.2, .95, -.15), .05)


def milestone(m):
    """A white kilometre stone of the coast road with a blue cap."""
    m.box("bianco", (0., .25, 0.), (.34, 1.1, .20))
    m.box("majblue", (0., .86, 0.), (.36, .14, .22))
    m.box("dark", (0., .48, -.104), (.2, .12, .004))


def bench(m):
    """A masonry bench set with painted tiles."""
    m.box("bianco", (0., .1, .25), (2.2, .75, .55))
    m.box("bianco", (0., .75, .50), (2.2, .62, .16))
    for k in range(11):
        for j in range(3):
            m.box(("majblue", "white", "lemon")[(k+j) % 3], (-1.+.2*k, .56+.2*j, .415), (.185, .185, .012))
        m.box(("lemon", "majblue")[k % 2], (-1.+.2*k, .485, .22), (.185, .015, .45))


def macera(m, name, trees=2):
    """A terrace of the lemon gardens, 9 m along the slope: a dry stone wall, chestnut poles, lemon trees under a net."""
    rng = _rng(name)
    n, k = (5, 2) if m.lod else (25, 9)
    u = np.linspace(-4.5, 4.5, n)
    v = np.linspace(-4.5, 1.7, k)
    bulge = rng.normal(0., .035, (k, n))
    bulge[:, [0, -1]] = 0.
    grid = np.stack((np.broadcast_to(u, (k, n)), np.broadcast_to(v[:, None], (k, n)), .10*(v[:, None]-1.7)/3.+bulge), axis=-1)
    for a in range(k-1):
        for b in range(n-1):
            q = [grid[a, b+1], grid[a, b], grid[a+1, b], grid[a+1, b+1]]
            m.face("drystone", q, [(-p[0], p[1]) for p in q], True)
    m.quad("drystone", [(-4.5, 1.7, .5), (4.5, 1.7, .5), (4.5, 1.7, 0.), (-4.5, 1.7, 0.)])
    m.quad("soil", [(-4.5, 1.62, 4.2), (4.5, 1.62, 4.2), (4.5, 1.62, .5), (-4.5, 1.62, .5)])
    y = 1.62
    for x in (-4.2, 0., 4.2):
        for z in (.8, 3.8):
            m.log("wood", (x, y-.4, z), (x, y+3.1, z), .055, 7)
        m.log("wood", (x, y+3.0, .4), (x, y+3.0, 4.1), .045, 6)
    for z in (.8, 2.3, 3.8):
        m.log("wood", (-4.5, y+3.08, z), (4.5, y+3.08, z), .04, 6)
    for i in range(trees):
        x = (i-(trees-1)/2.)*9./trees+rng.uniform(-.3, .3)
        lemon_tree(m, x, y, 2.3+rng.uniform(-.3, .3), rng)


def lemon_tree(m, x, y, z, rng, size=1.):
    """A lemon tree with dense dark leaves and big bright fruit."""
    kit.tube(m, "wood", [(x, y-.1, z), (x+.05, y+.6*size, z), (x-.05, y+1.15*size, z+.05)], [.09, .07, .05], 7)
    for a in range(5):
        t = a*tau/5.
        c = np.array([x+.72*size*cos(t), y+1.75*size, z+.72*size*sin(t)])
        kit.tube(m, "wood", [(x, y+1.0*size, z), (x+.35*size*cos(t), y+1.4*size, z+.35*size*sin(t)), c], [.045, .03, .015], 5)
        house.bloom(m, c, (.72*size, .62*size, .72*size), 330, rng, ("leaf", "leaf", "leaf2", "leafdark"), .115)
    house.bloom(m, (x, y+2.25*size, z), (.8*size, .5*size, .8*size), 330, rng, ("leaf", "leaf2", "leaf2"), .115)
    for _ in range(10 if m.lod else 46):
        v = rng.normal(size=3)
        v /= np.linalg.norm(v)
        m.blob("lemon", (x+1.32*size*v[0], y+1.85*size+.80*size*v[1], z+1.32*size*v[2]), .075 if not m.lod else .11, (1., 1.35, 1.), rng, .05)


def stairs(m):
    """A flight of whitewashed steps climbing 5 m into the hill between two low walls, with pots on every landing."""
    rng = _rng("stairs")
    n = 6 if m.lod else 28
    rise, run = 5./n, 8.4/n
    for k in range(n):
        m.box("stone", (0., rise*(k+1)-(FOOT*.5+.0)/1., run*(k+.5)), (2.0, FOOT, run+.02), rng=house.own(rng))
        if not m.lod:
            m.box("white", (0., rise*(k+1)+.004, run*k+.05), (2.0, .02, .09))
    for s in (-1, 1):
        q = [(s*1.12, -FOOT, -.1), (s*1.12, -FOOT, 8.4), (s*1.12, 5.7, 8.4), (s*1.12, .75, -.1)]
        for x, order in ((s*1.12, 1), (s*.98, -1)):
            p = [(x, a[1], a[2]) for a in q][::order*s]
            m.face("bianco", p[::-1], [(a[2], a[1]) for a in p[::-1]])
        m.beam("white", (s*1.05, .78, -.1), (s*1.05, 5.73, 8.4), .24, .07)
        m.quad("bianco", [(s*1.12, -FOOT, -.1), (s*.98, -FOOT, -.1), (s*.98, .75, -.1), (s*1.12, .75, -.1)][::s])
        for k in range(4):
            f = (k+.6)/4.
            house.pot(m, s*.78, 5.*f+.12, 8.4*f, rng, ("geranium", "lemon")[k % 2], .14)
    creep = [(1.05, .8, .3), (1.05, 2., 2.4), (1.05, 3.3, 4.6), (1.05, 4.4, 6.4)]
    house.creeper(m, creep, rng, 1300, .32)


def tunnellamp(m):
    """A sodium floodlight on two rods from the roof. Its lens, .84 x .26 m at y = 0, is the track's."""
    m.box("steel", (0., .015, 0.), (.96, .17, .38))
    m.box("dark", (0., -.004, 0.), (.90, .02, .32))
    for x in (-.34, .34):
        m.log("steel", (x, .17, 0.), (x, 4., 0.), .018, 6)


def timing(m):
    """The timing gate, its feet 20 m apart: plastered piers with majolica bands, a name board and boughs of lemons."""
    rng = _rng("timing")
    for s in (-1, 1):
        m.box("stone", (s*10., .1, 0.), (1.5, 2.4, 1.5))
        m.box("bianco", (s*10., 4.9, 0.), (1.1, 7.4, 1.1), grain=1)
        for y in (1.6, 5.5):
            for f in range(4):
                a = f*pi/2.
                out = np.array([cos(a), 0., sin(a)])
                side = np.cross((0., 1., 0.), out)
                for k in range(5):
                    for j in range(2):
                        m.box(("majblue", "lemon", "majgreen", "white")[(k+2*j+f) % 4], np.array([s*10., y+.22*j, 0.])+out*.555+side*(-.44+.22*k),
                              (.205, .205, .02), np.stack((side, (0., 1., 0.), out)))
        m.box("white", (s*10., 8.68, 0.), (1.4, .2, 1.4))
        house.pot(m, s*10., 8.78, 0., rng, "lemon", .42)
        for k in range(4):
            house.bloom(m, (s*(10.-.45*k), 6.1+.25*k, -.45), (.45, .55, .30), 330, rng, hang=1.2)
    m.box("bianco", (0., 7.25, 0.), (19.2, 2.1, .30))
    m.box("white", (0., 8.36, 0.), (19.4, .16, .46))
    m.box("white", (0., 6.16, 0.), (19.4, .16, .46))
    count = 24 if m.lod else 78
    for k in range(count):
        x = -9.3+18.6*k/(count-1)
        for y in (6.36, 8.14):
            m.box(("majblue", "lemon")[k % 2], (x, y, -.16), (18.6/count*.86, .16, .03))
    kit.gable_roof(m, 19.2, .7, 8.44, .55, "tiles", .22, "white", sag=0., thick=.06)
    for k in range(17):
        x = -8.8+1.1*k
        house.bloom(m, (x, 6.0, -.12), (.62, .20, .25), 130, rng, ("leaf", "leaf", "leaf2"), .11, .15)
        for _ in range(1 if m.lod else 4):
            m.blob("lemon", (x+rng.uniform(-.5, .5), 5.86+rng.uniform(-.12, .08), -.2+rng.uniform(-.12, .12)), .10, (1., 1.35, 1.), rng, .05)


def lido(m):
    """A strip of beach club, 12 m wide: three rows of umbrellas with loungers, blue and white cabins behind."""
    rng = _rng("lido")
    for row in range(3):
        for k in range(5):
            x, z = -4.8+2.4*k, 1.2+3.*row
            key = ("lemoncloth", "blue", "lemoncloth")[row]
            house.parasol(m, x, 0., z, key, 1.12, 2.1)
            for s in (-1, 1):
                c = np.array([x+s*.55, .28, z-.25])
                m.box("white", c, (.60, .06, 1.35))
                m.box(key, c+(0., .05, 0.), (.52, .05, 1.3))
                m.box("white", c+(0., .24, .82), (.60, .06, .62), np.array([[1., 0., 0.], [0., .78, .62], [0., -.62, .78]]))
                m.box(key, c+(0., .30, .80), (.52, .05, .58), np.array([[1., 0., 0.], [0., .78, .62], [0., -.62, .78]]))
    for k in range(7):
        x = -4.8+1.6*k
        key = ("bluepaint", "whitepaint")[k % 2]
        m.box(key, (x, .2, 10.8), (1.5, 4.0, 1.5), rng=house.own(rng))
        m.box("white", (x, 1.0, 10.02), (.72, 1.9, .05))
        kit.gable_roof(m, 1.5, 1.5, 2.2, .45, "whitepaint", .10, "white", x, 10.8, sag=0., thick=.04)


def pier(m):
    """A concrete landing stage, 3.2 m wide and 14 m long towards -Z, with bollards, ladders and a lamp."""
    m.box("concrete", (0., -2.4, -6.9), (3.2, 6., 14.2))
    m.box("stone", (0., .64, -6.9), (3.4, .14, 14.4))
    for k in range(4):
        for s in (-1, 1):
            kit.lathe(m, "iron", (s*1.35, .70, -1.5-3.8*k), [(.12, 0.), (.09, .12), (.15, .26), (0., .32)], 12)
    kit.lathe(m, "iron", (1.2, .7, -13.4), [(.08, 0.), (.04, .3), (.04, 2.6)], 9)
    m.blob("bulb", (1.2, 3.42, -13.4), .17)
    for s in (-1, 1):
        kit.tube(m, "steel", [(-1.75, -1.5, -8.+s*.22), (-1.75, .9, -8.+s*.22), (-1.45, 1.4, -8.+s*.22), (-1.1, .7, -8.+s*.22)], .025, 6)
    for k in range(0 if m.lod else 7):
        kit.tube(m, "steel", [(-1.75, -1.3+.33*k, -8.22), (-1.75, -1.3+.33*k, -7.78)], .018, 5)


MODELS = {
    "cinquecento1": partial(cinquecento, name="cinquecento1"), "cinquecento2": partial(cinquecento, name="cinquecento2", paint="crema2"),
    "cinquecento3": partial(cinquecento, name="cinquecento3", paint="flag"), "ape1": partial(ape, name="ape"), "ape2": partial(ape, name="ape2"),
    "vespa1": partial(vespa, name="vespa1", paint="mintpaint"), "vespa2": partial(vespa, name="vespa2", paint="flag"),
    "vespa3": partial(vespa, name="vespa3", paint="crema2"), "bus": bus,
    "stand1": partial(stand, name="stand1"), "stand2": partial(stand, name="stand2", cloth=("blue", "white"), kind="ceramic"),
    "stand3": partial(stand, name="stand3", cloth=("greencloth", "white")), "stand4": partial(stand, name="stand4", cloth=("cloth", "white"), kind="ceramic"),
    "terrazza": terrazza, "garland": festoon, "luminaria": luminaria, "lamp": lamp, "mirror": mirror, "shrine": shrine, "milestone": milestone,
    "bench": bench, "macera1": partial(macera, name="macera1"), "macera2": partial(macera, name="macera2", trees=3),
    "stairs": stairs, "tunnellamp": tunnellamp, "timing": timing, "lido": lido, "pier": pier,
}
