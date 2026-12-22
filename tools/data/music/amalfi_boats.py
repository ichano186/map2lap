"""The boats of the Amalfi song design. The water line is y = 0, the bow points towards -X, metres."""
from functools import partial
from math import cos, pi, sin, tau

import numpy as np

import amalfi_houses as house
import halong_parts as kit
from amalfi_street import loft
from halong_boats import deck, hull, oar


def gozzo(m, name, paint="white", band="bluepaint", cover=True):
    """The coast's double-ended wooden boat, 6.6 m: bright hull, varnished rail, a sun awning, nets and floats."""
    rng = house._rng(name)
    rim = hull(m, 6.6, 2.2, .72, .50, .62, .42, paint, band, .55, "plank", .30, "teak")
    deck(m, rim, .03, .28, .10, "teak")
    deck(m, rim, .28, .95, .42)
    for u in (.42, .62, .80):
        p, q = rim(u, -1.), rim(u, 1.)
        m.beam("teak", p-(0., .12, 0.), q-(0., .12, 0.), .26, .05, rng=rng)
    m.box("bluepaint" if paint != "bluepaint" else "white", (.1, .62, 0.), (1.1, .5, .7), rng=rng)
    if cover:
        for x in (-.6, 1.8):
            for s in (-1, 1):
                m.log("steel", (x, .6, s*.85), (x, 2.15, s*.80), .018, 6)
        roof = np.array([[(x, 2.2+.16*(1.-(z/.95)**2), z) for z in np.linspace(-.95, .95, 7)] for x in (-.8, .6, 2.)])
        kit.sheet(m, "white", roof, two=True)
    else:
        for s in (-1, 1):
            oar(m, (1.0, 1.0, s*.3), (-.6, .72, s*1.5))
        for k in range(8):
            m.blob("orange", (2.0+.07*k, .66, -.4+.11*k), .09, rng=rng, jitter=.05)
        kit.lathe(m, "straw", (1.6, .4, .3), [(.0, 0.), (.26, .02), (.33, .26), (.30, .26), (.24, .05)], 13)
    for u in (.35, .55, .75):
        for s in (-1, 1):
            p = rim(u, s)
            kit.lathe(m, "white", p+(0., -.52, s*.10), [(0., 0.), (.08, .05), (.09, .28), (.02, .36)], 9)


def smooth_hull(m, length, beam, free, draught, paint, stripe=None, stern=.86, flare=.18):
    """A modern hull of fine sections, white or varnished. Returns gunwale(x) = (half width, height)."""
    n = 11 if m.lod else 41
    t = np.linspace(0., 1., n)
    half = beam/2.*np.where(t < .5, np.sin(pi*np.clip(t, 0., .5))**.80, stern+(1.-stern)*np.cos(pi*(t-.5)))
    top = free*(1.+.55*(1.-t)**2.2)
    x = -length/2.+length*t
    rows = []
    for a, h, y, f in zip(x, half, top, t):
        keel = -draught*min(1., (f/.16)**.6 if f > 0 else 0.)
        s = np.linspace(0., 1., 11)
        yy = y+(keel-y)*s
        zz = h*(1.-flare*np.sin(pi*s))*(1.-s**5.)
        fwd = -.30*free*(1.-f)**3*(1.-s)
        side = np.column_stack((a+fwd, yy, zz))
        rows.append(side)
    for s in (1., -1.):
        grid = np.array(rows)*[1., 1., s]
        for a, b in zip(grid, grid[1:]):
            for j in range(10):
                q = [a[j], b[j], b[j+1], a[j+1]]
                key = stripe if stripe and j == 1 else paint
                m.face(key, q[::-1] if s < 0 else q, [(p[1]*1.6, p[0]) for p in (q[::-1] if s < 0 else q)], True)
    last = np.concatenate((rows[-1], (rows[-1]*[1., 1., -1.])[::-1]))
    m.face(paint, last[::-1], last[::-1][:, [2, 1]])
    m.face(paint, last, last[:, [2, 1]])
    return lambda u: (np.interp(u, x, half), np.interp(u, x, top))


def flat_deck(m, rim, a, b, key, drop=.02):
    """A cambered deck from x = a to b."""
    x = np.linspace(a, b, 4 if m.lod else 17)
    grid = []
    for u in x:
        w, h = rim(u)
        grid.append([(u, h-drop+.04*(1.-s*s), s*w*.985) for s in np.linspace(-1., 1., 7)])
    kit.sheet(m, key, np.array(grid))


def runabout(m):
    """A varnished mahogany runabout, 8 m, with cream cushions and a raked screen."""
    rim = smooth_hull(m, 8.2, 2.3, .72, .45, "mahogany", "white")
    flat_deck(m, rim, -4.0, -.6, "mahogany")
    flat_deck(m, rim, 1.9, 4.08, "mahogany")
    flat_deck(m, rim, -.6, 1.9, "teak", .42)
    for z in np.linspace(-.8, .8, 9):
        m.beam("white", (-3.4+.5*abs(z), rim(-2.)[1]+.10, z*.5), (-.65, rim(-.6)[1]+.035, z), .012, .012)
    for x in (.15, 1.55):
        m.box("crema2", (x, .52, 0.), (.55, .22, 1.7))
        m.box("crema2", (x+.30, .80, 0.), (.14, .42, 1.7))
    arc = [(-.55-.35*cos(a)*.6, .95, .95*sin(a)) for a in np.linspace(-pi/2., pi/2., 11)]
    kit.sheet(m, "glass", np.array([arc, [(p[0]+.22, 1.32, p[2]*.92) for p in arc]]), two=True)
    kit.tube(m, "chrome", [(p[0]+.22, 1.32, p[2]*.92) for p in arc], .018, 6)
    kit.tube(m, "steel", [(4.05, .75, 0.), (4.35, 1.75, 0.)], .015, 5)
    flag = np.array([[(4.33+.55*u, 1.7-.38*v, .04*sin(6.*u)) for u in np.linspace(0., 1., 7)] for v in (0., 1.)])
    for a, b, key in ((0, 3, "greencloth"), (2, 5, "white"), (4, 7, "flag")):
        kit.sheet(m, key, flag[:, a:b], two=True)


def sail(m, corners, key="canvas", belly=.5, n=9):
    """A triangular sail between tack, clew and head, filled by belly metres to +Z."""
    a, b, c = (np.asarray(p, float) for p in corners)
    n = 4 if m.lod else n
    v = np.linspace(0., 1., n)
    grid = np.array([[a+(c-a)*q+(b-a)*(1.-q)*p+np.array([0., 0., belly*sin(pi*min(1., p*1.1+.02))*(1.-q)**.5*(.35+q*(1.-q)*2.6)]) for p in np.linspace(0., 1., n)] for q in v*.995])
    kit.sheet(m, key, grid, two=True)


def yacht(m, name="yacht1", sails=True):
    """A cruising sloop, 13 m, under main and jib, or at anchor with her sails furled."""
    rim = smooth_hull(m, 13., 3.7, 1.15, .7, "white", "majblue", .72)
    flat_deck(m, rim, -6.4, 6.45, "teak")
    rows = []
    for x, w, h in ((-2.9, .5, .02), (-2.4, .95, .34), (-.5, 1.15, .52), (1.4, 1.15, .52), (1.9, 1.05, .30), (2.0, 1.0, .02)):
        y = rim(x)[1]
        a = np.linspace(0., pi, 13)
        rows.append(np.column_stack((np.full(13, x), y+h*np.sin(a)**.4, w*np.sign(np.cos(a))*abs(np.cos(a))**.4)))
    loft(m, "white", rows)
    for s in (-1, 1):
        for x in (-1.7, -.6, .5):
            q = [(x, rim(x)[1]+.15, s*1.17), (x+.8, rim(x)[1]+.15, s*1.18), (x+.8, rim(x)[1]+.38, s*1.12), (x, rim(x)[1]+.38, s*1.11)]
            m.face("glass", q if s > 0 else q[::-1], [(p[0], p[1]) for p in q])
        x = np.linspace(-6.2, 6.3, 5 if m.lod else 12)
        line = [(u, rim(u)[1]+.65, s*rim(u)[0]*.97) for u in x]
        kit.tube(m, "steel", line, .010, 4, False)
        for p in line:
            m.log("steel", (p[0], p[1]-.65, p[2]), p, .014, 5)
    kit.tube(m, "white", [(-1.3, 1.4, 0.), (-1.3, 17.2, 0.)], [.10, .06], 9)
    kit.tube(m, "white", [(-1.3, 2.55, 0.), (4.3, 2.6, .3 if sails else 0.)], .07, 8)
    for a, b in (((-6.6, 1.75, 0.), (-1.35, 16.6, 0.)), ((6.4, 1.3, 0.), (-1.3, 17.1, 0.)), ((-1., 1.3, 1.75), (-1.3, 16., 0.)), ((-1., 1.3, -1.75), (-1.3, 16., 0.))):
        kit.tube(m, "steel", [a, b], .010, 4, False)
    if sails:
        sail(m, ((-1.18, 2.75, 0.), (4.1, 2.8, .3), (-1.2, 16.8, 0.)), belly=.75)
        sail(m, ((-6.35, 1.9, 0.), (-1.0, 2.0, 1.0), (-1.5, 15.9, 0.)), belly=.85)
    else:
        kit.tube(m, "blue", [(-1.2, 2.75, 0.), (1.5, 2.85, 0.), (4.2, 2.75, 0.)], [.20, .17, .10], 9)
        kit.tube(m, "blue", [(-6.4, 2.1, 0.), (-1.6, 15.6, 0.)], .055, 7)


def ferry(m):
    """The white coast ferry, 32 m: two glazed decks, a wheelhouse, benches and a striped awning on top."""
    rim = smooth_hull(m, 32., 7.4, 2.1, 1.2, "white", "majblue", .92, .10)
    flat_deck(m, rim, -15.6, 15.9, "ferrydeck")
    for x0, x1, w, y in ((-9.5, 13.5, 6.0, 2.0), (-7., 10., 5.4, 4.6)):
        m.box("white", ((x0+x1)/2., y+1.25, 0.), (x1-x0, 2.5, w))
        m.box("white", ((x0+x1)/2.+.3, y+2.55, 0.), (x1-x0+1.6, .12, w+.7))
        for s in (-1, 1):
            count = int((x1-x0)/1.9)
            for k in range(count):
                x = x0+.9+1.9*k
                m.box("glass", (x+.6, y+1.5, s*(w/2.+.01)), (1.5, 1.0, .04))
            for h in (.5, .95):
                kit.tube(m, "steel", [(x0-1.5, y+2.6+h, s*w/2.), (x1+.8, y+2.6+h, s*w/2.)], .025, 5, False)
        m.box("glass", (x0-.02, y+1.5, 0.), (.04, 1.0, w-.8))
    m.box("white", (-6.2, 8.2, 0.), (3.2, 2.0, 3.6))
    m.box("glass", (-7.82, 8.5, 0.), (.05, .9, 3.2))
    for s in (-1, 1):
        m.box("glass", (-6.2, 8.5, s*1.82), (2.6, .9, .05))
    for k in range(9):
        x = -3.2+1.4*k
        m.box("majblue", (x, 7.6, 0.), (.5, .10, 4.4))
        m.box("majblue", (x+.25, 7.95, 0.), (.08, .55, 4.4))
    kit.tube(m, "white", [(-5.4, 9.2, 0.), (-5.2, 13., 0.)], [.12, .05], 7)
    kit.tube(m, "white", [(-5.4, 11.4, -1.1), (-5.4, 11.4, 1.1)], .05, 6)


def buoys(m):
    """A line of orange floats that keeps boats off a bathing beach, 12 m long."""
    kit.tube(m, "rope", [(x, .03, .25*sin(x)) for x in np.linspace(-6., 6., 13)], .02, 4, False)
    for k in range(9):
        x = -6.+1.5*k
        kit.lathe(m, "orange", (x, -.12, .25*sin(x)), [(0., 0.), (.16, .06), (.19, .18), (.12, .30), (0., .34)], 12)


MODELS = {
    "gozzo1": partial(gozzo, name="gozzo1"), "gozzo2": partial(gozzo, name="gozzo2", paint="bluepaint", band="white", cover=False),
    "gozzo3": partial(gozzo, name="gozzo3", paint="greenpaint", band="white"), "gozzo4": partial(gozzo, name="gozzo4", paint="white", band="redpaint", cover=False),
    "runabout": runabout, "yacht1": yacht, "yacht2": partial(yacht, name="yacht2", sails=False), "ferry": ferry, "buoys": buoys,
}
