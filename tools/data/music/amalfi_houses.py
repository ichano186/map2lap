"""The buildings of the Amalfi song design: stacked pastel houses, a hotel, the domed church, watchtowers, garages.

Each function draws one model onto a halong_parts.Part, footprint centred on x = 0, its front at z = 0 and the house
behind it (+Z). Walls run FOOT metres into the ground, because every plot here lies on a slope.
"""
from functools import partial
from math import cos, pi, sin, tau

import numpy as np

import halong_parts as kit

FOOT = 8.
STOREY = 3.3
BLOOMS = ("bougain", "bougain", "bougain", "leaf", "leaf2")


def _rng(name):
    return np.random.default_rng([ord(c) for c in name])


def own(rng):
    """A generator of its own for one part, so that the distant copy, which draws fewer details, makes the same choices."""
    return np.random.default_rng(rng.integers(1 << 32))


def arcade(m, key, x0, x1, y0, y1, z, arches, depth=.35, trim=None):
    """The front wall at z with round-headed openings (x, sill, width, height to the crown). The reveal goes depth into the
    house. trim: material of a raised band around each arch."""
    n = 4 if m.lod else 14
    edge = x0
    for x, sill, w, h in sorted(arches):
        a, b, spring = x-w/2., x+w/2., sill+h-w/2.
        kit.wall(m, key, edge, a, y0, y1, z)
        if sill > y0:
            kit.wall(m, key, a, b, y0, sill, z)
        t = np.linspace(pi, 0., n+1)
        curve = np.column_stack((x+w/2.*np.cos(t), spring+w/2.*np.sin(t)))
        for p, q in zip(curve, curve[1:]):
            m.face(key, [(q[0], q[1], z), (p[0], p[1], z), (p[0], y1, z), (q[0], y1, z)],
                   [(-q[0], q[1]), (-p[0], p[1]), (-p[0], y1), (-q[0], y1)])
        ring = np.concatenate(([[a, sill]], curve, [[b, sill]]))
        run = np.r_[0., np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
        for k, (p, q) in enumerate(zip(ring, ring[1:])):
            m.face(key, [(p[0], p[1], z), (p[0], p[1], z+depth), (q[0], q[1], z+depth), (q[0], q[1], z)],
                   [(0., run[k]), (depth, run[k]), (depth, run[k+1]), (0., run[k+1])], 0 < k < len(ring)-2)
        m.face(key, [(b, sill, z), (a, sill, z), (a, sill, z+depth), (b, sill, z+depth)], [(0., 0.), (w, 0.), (w, depth), (0., depth)])
        if trim and not m.lod:
            kit.tube(m, trim, np.column_stack((ring, np.full(len(ring), z-.02))), .07, 6)
        edge = b
    kit.wall(m, key, edge, x1, y0, y1, z)


def shell(m, paint, w, d, top, side=None, base="stone", low=.5):
    """The side and back walls, standing on a rubble plinth that goes FOOT into the hill."""
    x = w/2.
    for s in (-1, 1):
        for key, a, b, out in ((side or paint, low, top, 0.), (base, -FOOT, low, .05)):
            p = [(s*(x+out), a, -out), (s*(x+out), a, d), (s*(x+out), b, d), (s*(x+out), b, -out)]
            p = p if s > 0 else p[::-1]
            m.face(key, p[::-1], [(q[2], q[1]) for q in p[::-1]])
    m.quad(side or paint, [(-x, low, d), (x, low, d), (x, top, d), (-x, top, d)])
    m.quad(base, [(-x, -FOOT, d), (x, -FOOT, d), (x, low, d), (-x, low, d)])
    m.quad(base, [(x, -FOOT, -.05), (-x, -FOOT, -.05), (-x, 0., -.05), (x, 0., -.05)])


def side_windows(m, w, d, floors, shutters, rng, trim="white"):
    """Two shuttered windows per floor in each flank, a little proud of the wall. The hillside houses show their sides."""
    rng = own(rng)
    for s in (-1, 1):
        for f in range(floors):
            for z in ((d*.28, d*.68) if d > 7. else (d*.45,)):
                if rng.random() < .14:
                    continue
                y = f*STOREY+1.15
                part = kit.Part(m.lod)
                part.box(trim, (0., .7, -.03), (1.16, 1.66, .08))
                kit.pane(part, "window" if rng.random() < .3 else "glass", 0., .0, -.075, .9, 1.4)
                for k in (-1, 1):
                    part.box(shutters, (k*(.45+.24), .7, -.07), (.46, 1.44, .05), grain=1)
                    if not m.lod:
                        for j in range(9):
                            part.box(shutters, (k*.69, .10+.15*j, -.105), (.36, .035, .03))
                if not m.lod:
                    part.box(trim, (0., .7, -.085), (.05, 1.4, .03), grain=1)
                    part.box(trim, (0., .85, -.085), (.9, .04, .03))
                part.box("stone", (0., -.10, -.09), (1.3, .08, .2))
                m.turned(part, s*pi/2., (s*w/2., y, z))


def bloom(m, centre, spread, count, rng, keys=BLOOMS, size=.10, hang=0.):
    """Bougainvillea or any climber: count small folded leaves scattered over an ellipsoid spread, sinking by hang."""
    rng = own(rng)
    count = count//7 if m.lod else count
    size *= 2.4 if m.lod else 1.
    c, r = np.asarray(centre, float), np.asarray(spread, float)
    for _ in range(count):
        v = rng.normal(size=3)
        v *= rng.uniform(.55, 1.)/np.linalg.norm(v)
        p = c+v*r-(0., hang*rng.random()**2, 0.)
        a = rng.normal(size=3)
        a /= np.linalg.norm(a)
        b = np.cross(a, rng.normal(size=3))
        b /= np.linalg.norm(b)
        s = size*rng.uniform(.6, 1.25)
        q = [p-a*s, p+b*s*.62, p+a*s, p-b*s*.62]
        key = keys[rng.integers(len(keys))]
        uv = [(0., 0.), (.1, 0.), (.1, .1), (0., .1)]
        m.face(key, q, uv)
        m.face(key, q[::-1], uv)


def creeper(m, path, rng, count=900, width=.45, keys=BLOOMS):
    """A climber that follows path, a list of points, with its woody stem."""
    rng = own(rng)
    p = np.asarray(path, float)
    if not m.lod:
        kit.tube(m, "wood", p, np.linspace(.05, .02, len(p)), 6)
    run = np.r_[0., np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    steps = max(3, int(run[-1]/.5))
    for f in np.linspace(0., 1., steps):
        c = [np.interp(f*run[-1], run, a) for a in p.T]
        bloom(m, c, (width*(.6+.6*f), width*.7, width*.55), int(count/steps), rng, keys, hang=.5*f)


def pot(m, x, y, z, rng, plant="geranium", r=.17):
    """A terracotta pot with a geranium, a succulent or a small lemon tree."""
    rng = own(rng)
    kit.lathe(m, "cotto", (x, y, z), [(0., .01), (.70*r, 0.), (r, 1.45*r), (1.16*r, 1.5*r), (1.16*r, 1.8*r), (.95*r, 1.8*r), (.9*r, 1.6*r), (0., 1.6*r)], 14)
    top = y+1.7*r
    if plant == "lemon":
        m.log("wood", (x, top-.05, z), (x+.02, top+.75, z), .022, 6)
        bloom(m, (x, top+1.1, z), (.42, .45, .42), 420, rng, ("leaf", "leaf", "leaf2"), .075)
        for _ in range(3 if m.lod else 12):
            v = rng.normal(size=3)
            v /= np.linalg.norm(v)
            m.blob("lemon", (x+.40*v[0], top+1.05+.40*v[1], z+.40*v[2]), .05, (1., 1.3, 1.), rng, .05)
        return
    bloom(m, (x, top+.16, z), (1.3*r, 1.0*r, 1.3*r), 170, rng, ("leaf", "leaf2", "leaf") if plant == "green" else ("leaf", "leaf", "geranium"), .05)


def striped(m, x, y, z, w, reach, keys=("blue", "white"), drop=.55):
    """A striped cloth awning with a scalloped valance over a door or a window."""
    n = max(4, 2*round(w/.44)+1)
    xs = np.linspace(x-w/2., x+w/2., n+1)
    for k, (a, b) in enumerate(zip(xs, xs[1:])):
        key = keys[k % 2]
        t = np.linspace(0., 1., 2 if m.lod else 5)
        grid = np.array([[(u, y-drop*v-.05*sin(pi*v), z-reach*v) for u in (a, b)] for v in t])
        kit.sheet(m, key, grid, two=True, smooth=False)
        mid = (a+b)/2.
        edge = [(a, 0.), (a, -.16), (mid, -.24), (b, -.16), (b, 0.)]
        face = [(u, y-drop+v, z-reach) for u, v in edge]
        m.face(key, face, edge)
        m.face(key, face[::-1], edge[::-1])
    if not m.lod:
        for s in (-1, 1):
            kit.tube(m, "dark", [(x+s*w/2., y-drop-.45, z), (x+s*w/2., y-drop, z-reach)], .014, 5)


def lampion(m, x, y, z):
    """A wrought iron wall lamp with a warm glass."""
    kit.tube(m, "dark", [(x, y, z), (x, y+.22, z-.12), (x, y+.24, z-.34), (x, y+.1, z-.42)], .015, 5)
    kit.lathe(m, "bulb", (x, y-.22, z-.42), [(.05, 0.), (.10, .24), (.02, .30)], 6, False)
    kit.lathe(m, "dark", (x, y+.03, z-.42), [(.13, 0.), (.05, .08), (0., .12)], 6, False)


def balcony(m, x, y, z, w, rng, out=.95, rail="iron", bloomed=False):
    """A slab on two scrolled brackets with an iron railing, pots and now and then a cascade of bougainvillea."""
    rng = own(rng)
    m.box("white", (x, y-.07, z-out/2.), (w, .14, out))
    m.box("cotto", (x, y+.005, z-out/2.), (w-.06, .02, out-.06))
    for s in (-1, 1):
        kit.tube(m, "white", [(x+s*w*.36, y-.65, z), (x+s*w*.36, y-.42, z-.18), (x+s*w*.36, y-.14, z-out*.75)], [.05, .07, .05], 6)
    front = z-out+.05
    kit.balustrade(m, (x-w/2.+.05, front), (x+w/2.-.05, front), y, rail, .95)
    for s in (-1, 1):
        kit.balustrade(m, (x+s*(w/2.-.05), front), (x+s*(w/2.-.05), z), y, rail, .95)
    for k in range(int(w/.62)):
        if rng.random() < .55:
            pot(m, x-w/2.+.34+.62*k, y, front+.24, rng, r=.13)
    if bloomed:
        for k in range(4):
            bloom(m, (x+w*(k-1.5)*.22, y+.55, front-.04), (w*.17, .34, .2), 260, rng, hang=1.1)


def laundry(m, a, b, y, z, rng):
    """Washing on a line from x = a to b."""
    rng = own(rng)
    kit.tube(m, "white", [(a, y, z), ((a+b)/2., y-.06, z), (b, y, z)], .008, 4, False)
    at = a+.2
    while at < b-.5:
        w, h = rng.uniform(.35, .8), rng.uniform(.45, .95)
        n = 2 if m.lod else 7
        u, v = np.linspace(0., 1., n), np.linspace(0., 1., 2 if m.lod else 4)
        wave = rng.uniform(0., 6.)
        grid = np.array([[(at+w*p, y-.04-h*q, z+.05*q*sin(7.*p+wave)) for p in u] for q in v])
        kit.sheet(m, str(rng.choice(("white", "white", "blue", "cloth", "sun", "white"))), grid, two=True)
        at += w+rng.uniform(.05, .22)


def vault(m, x0, x1, z0, z1, y, rise, key="lime"):
    """A whitewashed barrel vault, the old roof of this coast, its axis along Z, with its two tympana."""
    n = 5 if m.lod else 17
    t = np.linspace(pi, 0., n)
    c, r = (x0+x1)/2., (x1-x0)/2.
    ring = np.column_stack((c+r*np.cos(t), y+rise*np.sin(t)))
    kit.sheet(m, key, np.array([[(a, b, z) for a, b in ring] for z in np.linspace(z0, z1, 2 if m.lod else 5)]))
    for z, order in ((z0, -1), (z1, 1)):
        p = [(a, b, z) for a, b in ring][::order]
        m.face(key, p[::-1], [(q[0], q[1]) for q in p[::-1]])
    if not m.lod:
        kit.tube(m, key, np.column_stack((ring, np.full(n, z0-.02))), .06, 6)


def hip_roof(m, w, d, y, rise, over=.4, z=0.):
    """A low hipped roof of barrel tiles with straight eaves, its ridge along the longer side."""
    a, b = w/2.+over, d/2.+over
    run = max(a-b, 0.), max(b-a, 0.)
    foot = [(-a, -b), (a, -b), (a, b), (-a, b)]
    top = [(-run[0], -run[1]), (run[0], -run[1]), (run[0], run[1]), (-run[0], run[1])]
    lay = [np.array([(x, y, c+z) for x, c in foot]), np.array([(x, y+rise, c+z) for x, c in top])]
    for k in range(4):
        j = (k+1) % 4
        p = [lay[0][j], lay[0][k], lay[1][k], lay[1][j]]
        if np.linalg.norm(p[3]-p[2]) < 1e-6:
            p = p[:3]
        along = kit.unit(p[0]-p[1])
        up = kit.unit(np.cross(np.cross(along, p[2]-p[1]), along))
        m.face("tiles", p, [((q-p[1]) @ along, (q-p[1]) @ up) for q in p])
        kit.tube(m, "tiles", [lay[0][k]+(0., .02, 0.), lay[1][k]+(0., .04, 0.)], .10, 7)
        m.beam("white", lay[0][k]-(0., .07, 0.), lay[0][j]-(0., .07, 0.), .10, .14)
        if m.lod:
            continue
        length = np.linalg.norm(p[0]-p[1])
        for f in np.arange(.2, length-.1, .30):
            q = p[1]+along*f
            m.log("tiles", q-up*.06+(0., .03, 0.), q+up*.22+(0., .04, 0.), .065, 7)
    m.quad("whitepaint", [lay[0][k]-(0., .13, 0.) for k in (0, 1, 2, 3)])
    if sum(run) > .05:
        m.box("tiles", (0., y+rise+.03, z), (2.*run[0]+.2, .16, 2.*run[1]+.2))


def terrace(m, w, d, y, paint, rng, crown):
    """What stands on a flat roof: parapet, tiles, pergola or parasols, pots, chimney, aerial."""
    rng = own(rng)
    m.quad("cotto", [(-w/2., y, d), (w/2., y, d), (w/2., y, 0.), (-w/2., y, 0.)])
    if crown == "rail":
        kit.balustrade(m, (-w/2.+.08, .08), (w/2.-.08, .08), y, "turned", .92)
    else:
        m.box(paint, (0., y+.35, .10), (w, .90, .20))
        m.box("white", (0., y+.83, .10), (w+.10, .07, .32))
    for s in (-1, 1):
        m.box(paint, (s*(w/2.-.10), y+.35, d/2.+.1), (.20, .90, d-.2))
        m.box("white", (s*(w/2.-.10), y+.83, d/2.+.1), (.30, .06, d-.2))
    m.box(paint, (0., y+.35, d-.10), (w-.4, .90, .20))
    for x in np.arange(-w/2.+.55, w/2.-.3, 1.05):
        if rng.random() < .7:
            pot(m, x, y, .46, rng, rng.choice(("geranium", "green", "geranium")))
    # Chimney with a tiled hat.
    x = w*rng.choice((-.32, .32))
    m.box("white", (x, y+.8, d*.82), (.62, 1.6, .5))
    m.box("tiles", (x, y+1.70, d*.82), (.80, .10, .66))
    if not m.lod:
        x = -x
        kit.tube(m, "steel", [(x, y, d*.7), (x, y+2.5, d*.7)], .015, 5)
        for k in range(6):
            m.box("steel", (x, y+2.45, d*.7-.36+.14*k), (.62-.05*k, .014, .014))
    if crown == "pergola":
        pergola(m, 0., d*.5, w*.74, min(3.4, d*.5), y, 2.35, rng, rng.random() < .55)
    elif crown == "parasol":
        for x in (-w*.22, w*.22):
            parasol(m, x, y, d*.36, rng.choice(("white", "sun", "blue")), 1.25)
            table(m, x, y, d*.36, rng)
    elif crown == "laundry":
        laundry(m, -w*.42, w*.42, y+1.95, d*.55, rng)
        for s in (-1, 1):
            m.log("steel", (s*w*.42, y, d*.55), (s*w*.42, y+2., d*.55), .025, 6)


def pergola(m, x, z, w, d, y, h, rng, flowers=True):
    """Chestnut poles that carry vine, bougainvillea or lemons."""
    rng = own(rng)
    for a in (-w/2., 0., w/2.) if w > 4. else (-w/2., w/2.):
        for b in (-d/2., d/2.):
            m.log("wood", (x+a, y, z+b), (x+a, y+h, z+b), .06, 8)
    for b in (-d/2., d/2.):
        m.log("wood", (x-w/2.-.25, y+h, z+b), (x+w/2.+.25, y+h, z+b), .055, 8)
    for a in np.linspace(-w/2.-.1, w/2.+.1, max(3, int(w/.55))):
        m.log("wood", (x+a, y+h+.09, z-d/2.-.35), (x+a, y+h+.09, z+d/2.+.35), .035, 6)
    keys = BLOOMS if flowers else ("leaf", "leaf", "leaf2")
    for a in np.linspace(-.42, .42, max(2, int(w/1.1))):
        for b in (-.33, 0., .33):
            bloom(m, (x+a*w, y+h+.18, z+b*d), (w*.16, .16, d*.2), 170, rng, keys, hang=.55)


def parasol(m, x, y, z, key, radius=1.3, height=2.35):
    """A cloth umbrella with eight ribs and a valance."""
    n = 8 if m.lod else 24
    t = np.linspace(0., tau, n+1)
    rows = [[(x+r*cos(a), y+height-.42*(r/radius)**1.3-.04*(1.-abs(cos(4.*a)))*r, z+r*sin(a)) for a in t] for r in (1e-4, radius*.5, radius)]
    rows.append([(p[0], p[1]-.17, p[2]) for p in rows[-1]])
    kit.sheet(m, str(key), np.array(rows), two=True)
    m.log("white", (x, y, z), (x, y+height+.08, z), .025, 7)


def table(m, x, y, z, rng, cloth=("white", "sun", "blue")):
    """A round café table with its cloth, two glasses and two wicker chairs."""
    rng = own(rng)
    key = str(rng.choice(cloth))
    kit.lathe(m, key, (x, y, z), [(.46, .56), (.42, .74), (0., .75)], 16)
    kit.lathe(m, "dark", (x, y, z), [(.22, 0.), (.04, .04), (.035, .72)], 10)
    turn = rng.uniform(0., tau)
    for s in (0., pi):
        a = turn+s
        out = np.array([cos(a), 0., sin(a)])
        axes = np.stack((out, (0., 1., 0.), np.cross(out, (0., 1., 0.))))
        c = np.array([x, y, z])+.78*out
        m.box("straw", c+(0., .45, 0.), (.40, .05, .42), axes)
        m.box("straw", c+.19*out+(0., .72, 0.), (.04, .52, .42), axes)
        if not m.lod:
            for p in (-.17, .17):
                for q in (-.18, .18):
                    leg = c+p*axes[0]+q*axes[2]
                    m.log("wood", leg, leg+(0., .45, 0.), .016, 5)
            kit.lathe(m, "steel", c-.52*out+(0., .75, 0.), [(.03, 0.), (.006, .01), (.006, .09), (.035, .13), (.03, .2)], 8)


def front(m, paint, w, y, holes, shutters, rng, trim="white", arched=False, balconies=(), lit=.0):
    """One storey of a facade: shuttered windows and doors with white surrounds."""
    rng = own(rng)
    if arched:
        arcade(m, paint, -w/2., w/2., y, y+STOREY, 0., [(x, s, a, h+a*.25) for x, s, a, h in holes], .22, trim)
        for x, s, a, h in holes:
            kit.pane(m, "glass", x, s, .18, a, h+a*.25)
            if not m.lod:
                m.box("greenpaint", (x, s+h*.5, .15), (.07, h, .05), grain=1)
                m.box("greenpaint", (x, s+h-a*.25, .15), (a, .07, .05))
    else:
        kit.wall(m, paint, -w/2., w/2., y, y+STOREY, 0., holes, .2)
        for x, s, a, h in holes:
            kit.window(m, x, s, 0., a, h, trim, shutters, rng.random() < lit, rng=own(rng))
            m.box(trim, (x, s+h+.09, -.03), (a+.36, .18, .10))
            for k in (-1, 1):
                m.box(trim, (x+k*(a/2.+.09), s+h/2., -.02), (.16, h, .06), grain=1)
    for x, a, full in balconies:
        balcony(m, x, y+.02, 0., a, rng, bloomed=full)


def shopfront(m, w, rng, kind, paint):
    """The ground floor by the road: arched shops with goods outside, or a plain green door between small windows."""
    rng = own(rng)
    if kind == "door":
        x = -w*.22
        holes = [(x, 0., 1.15, 2.35), (w*.22, 1.0, .95, 1.25)]
        kit.wall(m, paint, -w/2., w/2., 0., STOREY, 0., holes, .3)
        kit.window(m, w*.22, 1., 0., .95, 1.25, "white", "greenpaint", bars=True, rng=own(rng))
        m.box("greenpaint", (x, 1.17, .22), (1.15, 2.35, .07), grain=1, rng=own(rng))
        if not m.lod:
            for a in (-1, 1):
                for b, h in ((.55, .75), (1.55, .85)):
                    m.box("greenpaint", (x+a*.27, b, .175), (.36, h, .03), grain=1)
            m.blob("gold", (x+.07, 1.1, .14), .035)
        m.box("stone", (x, .04, -.20), (1.6, .16, .5))
        pot(m, x-.95, .0, -.28, rng, "lemon", .22)
        lampion(m, x+.85, 2.35, 0.)
        return
    count = 2 if w > 5.2 else 1
    span = min(2.5, (w-1.)/count-.35)
    xs = (np.arange(count)-(count-1)/2.)*(w/count)
    arcade(m, paint, -w/2., w/2., 0., STOREY, 0., [(x, 0., span, 2.75) for x in xs], .34, "stone")
    m.quad("cotto", [(-w/2., .02, 2.6), (w/2., .02, 2.6), (w/2., .02, 0.), (-w/2., .02, 0.)])
    kit.pane(m, "shoplight", 0., 0., 2.6, w-.4, STOREY-.2)
    for s in (-1, 1):
        x = s*(w/2.-.2)
        q = [(x, 0., .34), (x, 0., 2.6), (x, STOREY, 2.6), (x, STOREY, .34)]
        m.quad("crema", q if s < 0 else q[::-1])
    for x in xs:
        if kind == "ceramic":
            plates(m, x, span, rng)
        elif kind == "lemons":
            fruit(m, x, span, rng)
        else:
            table(m, x-.2, 0., -1.15, rng)
            m.box("wood", (x, .55, 1.4), (span*.8, 1.1, .5), rng=own(rng))
        if kind != "ceramic" or rng.random() < .5:
            striped(m, x, 2.98, -.02, span+.5, 1.25, (("lemoncloth", "white"), ("blue", "white"), ("greencloth", "white"), ("cloth", "white"))[rng.integers(4)])
    lampion(m, w/2.-.26, 2.5, 0.)


PLATES = ("majblue", "lemon", "majgreen", "white", "cloth", "sea")


def plate(m, c, r, keys, out=(0., 0., -1.)):
    """A painted plate that hangs facing out: rim, ring and heart in three colours."""
    out = np.asarray(out, float)
    a = np.cross((0., 1., 0.), out)
    n = 8 if m.lod else 20
    t = np.linspace(0., tau, n+1)[:-1]
    for k, (f, key) in enumerate(zip((1., .74, .40), keys)):
        ring = [np.asarray(c)+out*(.012*(k+1))+r*f*(a*cos(u)+np.array([0., 1., 0.])*sin(u)) for u in t]
        flip = np.cross(ring[1]-ring[0], ring[2]-ring[0]) @ out < 0.
        m.face(key, ring[::-1] if flip else ring, [(cos(u)*r, sin(u)*r) for u in t])


def plates(m, x, span, rng):
    """Vietri ceramics: plates on the wall either side of a shop arch and jars on the step."""
    rng = own(rng)
    for s in (-1, 1):
        for j in range(2 if m.lod else 5):
            r = rng.uniform(.13, .20)
            plate(m, (x+s*(span/2.+.26), .75+.44*j, -.03), r, rng.choice(PLATES, 3, False))
    for k in range(4):
        r = rng.uniform(.13, .22)
        u = x-span/2.+.3+k*(span-.6)/3.
        if abs(u-x) < .35:
            continue
        outline = [(.55*r, 0.), (r, .9*r), (1.02*r, 1.4*r), (.62*r, 2.2*r), (.5*r, 2.5*r), (.68*r, 2.8*r)]
        for a, b, key in ((0, 3, "white"), (2, 5, str(rng.choice(("majblue", "lemon", "majgreen")))), (4, 6, "white")):
            kit.lathe(m, key, (u, 0., -.35), outline[a:b] if not m.lod else outline[a:b], 16)
    for y in (.7, 1.3, 1.9):
        m.box("wood", (x, y, 2.3), (span, .04, .35))
        for k in range(int(span/.36)):
            plate(m, (x-span/2.+.3+.36*k, y+.18, 2.2), .15, rng.choice(PLATES, 3, False))


def fruit(m, x, span, rng, z=-.75):
    """Crates of lemons as large as a hand on a slanting stand."""
    rng = own(rng)
    for row in range(2):
        y = .38+.32*row
        for k in range(int(span/.62)):
            c = np.array([x-span/2.+.34+.62*k, y, z+.42*row])
            m.box("wood", c, (.56, .05, .40), rng=own(rng))
            for s in (-1, 1):
                m.box("wood", c+(0., .08, s*.2), (.56, .13, .02), rng=own(rng))
            key = ("lemon", "lemon", "orange", "lemon")[(k+row) % 4]
            for j in range(4 if m.lod else 14):
                m.blob(key, c+(rng.uniform(-.22, .22), .09+.05*(j > 8), rng.uniform(-.14, .14)), .055 if not m.lod else .1, (1.25, 1., 1.), rng, .06)
        m.box("wood", (x, y/2., z+.42*row+.05), (span-.2, y, .04), rng=own(rng))


def casa(m, name, w=6.4, d=8.5, floors=3, paint="pesca", shutters="greenpaint", ground="door", crown="parapet", loggia=None, blooms=1,
         side=None, balconied=1):
    """A coast house: pastel lime plaster on a rubble plinth, white surrounds, louvred shutters, balconies, a loggia with
    round arches, and a roof that is a terrace, a whitewashed vault or tiles. loggia: the floor that opens in arches."""
    rng = _rng(name)
    top = STOREY*floors
    shell(m, paint, w, d, top, side)
    side_windows(m, w, d, floors, shutters, rng)
    shopfront(m, w, rng, ground, paint)
    n = max(2, round(w/2.5))
    xs = (np.arange(n)-(n-1)/2.)*(w/n)
    for f in range(1, floors):
        y = f*STOREY
        if f == loggia:
            span = w/n-.55
            arcade(m, paint, -w/2., w/2., y, y+STOREY, 0., [(x, y+.02, span, 2.75) for x in xs], .35, "white")
            kit.pane(m, "crema", 0., y, 2.0, w-.3, STOREY)
            m.quad("cotto", [(-w/2., y+.02, 2.), (w/2., y+.02, 2.), (w/2., y+.02, 0.), (-w/2., y+.02, 0.)])
            m.quad("white", [(w/2., y+STOREY-.06, 2.), (-w/2., y+STOREY-.06, 2.), (-w/2., y+STOREY-.06, 0.), (w/2., y+STOREY-.06, 0.)])
            for x in xs:
                kit.balustrade(m, (x-span/2., .12), (x+span/2., .12), y+.02, "turned", .85)
                m.box("greenpaint", (x, y+1.15, 1.95), (1., 2.3, .06), grain=1)
            lampion(m, 0., y+2.3, 0.)
            continue
        full = f % 2 == balconied % 2
        holes = [(x, y+(.04 if full else .95), .95, 2.2 if full else 1.4) for x in xs]
        rows = [(x, min(1.75, w/n-.2), blooms > 1 and rng.random() < .5) for x in xs] if full and rng.random() < .6 else [(0., w-.5, blooms > 1)] if full else []
        front(m, paint, w, y, holes, shutters, rng, balconies=rows, lit=.25)
        if not full:
            m.box("white", (0., y-.05, -.04), (w+.04, .16, .12))
    m.box("white", (0., top+.02, -.08), (w+.16, .18, .3))
    if crown == "vault":
        count = 2 if w > 6. else 1
        span = (w-.2)/count
        for k in range(count):
            a = -w/2.+.1+k*span
            vault(m, a+.05, a+span-.05, .25, d-.2, top+.1, span*.24)
        m.quad("lime", [(-w/2., top+.09, d), (w/2., top+.09, d), (w/2., top+.09, 0.), (-w/2., top+.09, 0.)])
    elif crown == "tiles":
        hip_roof(m, w, d, top+.2, 1.3, .45, d/2.)
    else:
        terrace(m, w, d, top+.08, paint, rng, crown)
    if blooms:
        s = rng.choice((-1, 1))
        x = s*(w/2.-.35)
        creeper(m, [(x, 0., -.12), (x+.1*s, 1.6, -.16), (x-.3*s, 3.1, -.22), (x-1.1*s, 3.7, -.3), (x-2.2*s, 3.8, -.3)], rng, 1500)


def hotel(m):
    """A white hotel in three steps down the rock, each with its arcade, striped parasols and a balustrade."""
    rng = _rng("hotel")
    w = 17.
    for k, (z, floors, wide) in enumerate(((0., 2, w), (4.2, 4, w*.86), (8.2, 6, w*.62))):
        part = kit.Part(m.lod or k == 2)  # the top step stands 16 m above the road
        n = round(wide/2.6)
        xs = (np.arange(n)-(n-1)/2.)*(wide/n)
        top = floors*STOREY
        shell(part, "bianco", wide, 4.4 if k < 2 else 6.5, top, low=.5)
        for f in range(max(0, floors-3), floors):
            y = f*STOREY
            if f == floors-1:
                arcade(part, "bianco", -wide/2., wide/2., y, y+STOREY, 0., [(x, y+.02, wide/n-.6, 2.75) for x in xs], .4, "white")
                kit.pane(part, "shoplight", 0., y, 1.8, wide-.3, STOREY)
                for x in xs:
                    kit.balustrade(part, (x-wide/n/2.+.3, .12), (x+wide/n/2.-.3, .12), y, "steel", .85)
            else:
                front(part, "bianco", wide, y, [(x, y+.04 if f else 0., 1.05, 2.25) for x in xs], "bluepaint", rng,
                      balconies=[(0., wide-.6, True)] if f else [], lit=.4)
        if k < 2:
            y = top+.08
            part.quad("cotto", [(-wide/2., y, 4.4), (wide/2., y, 4.4), (wide/2., y, 0.), (-wide/2., y, 0.)])
            kit.balustrade(part, (-wide/2.+.1, .1), (wide/2.-.1, .1), y, "turned", .92)
            for x in np.linspace(-wide*.38, wide*.38, 4):
                parasol(part, x, y, 1.9, "white" if k else "lemoncloth", 1.15)
                table(part, x, y, 1.9, rng)
        else:
            terrace(part, wide, 6.5, top+.08, "bianco", rng, "pergola")
        m.extend(part, (0., 0., z))
    for s in (-1, 1):
        creeper(m, [(s*7.9, 0., -.1), (s*7.8, 2.5, -.2), (s*7., 5.2, -.25), (s*5.6, 6.6, -.3)], rng, 2200, .6)


def dome(m, centre, r, squash=1.12):
    """A dome of glazed majolica: green, yellow and blue scales in zigzag bands, on ribs, under a lantern."""
    c = np.asarray(centre, float)
    cols, rows = (16, 6) if m.lod else (72, 26)
    v = np.linspace(0., pi/2.*.97, rows+1)
    u = np.linspace(0., tau, cols+1)
    grid = np.array([[c+(r*cos(b)*cos(a), squash*r*sin(b), r*cos(b)*sin(a)) for a in u] for b in v])
    palette = ("majgreen", "lemon", "majgreen", "majblue", "majgreen", "lemon")
    for j in range(rows):
        for i in range(cols):
            zig = abs((i % 12)-6)
            key = palette[((j+zig//(1 if not m.lod else 2))//2) % 6]
            q = [grid[j, i], grid[j+1, i], grid[j+1, i+1], grid[j, i+1]]
            m.face(key, q, [(0., 0.), (0., .3), (.3, .3), (.3, 0.)], True)
    for k in range(8):
        a = k*tau/8.
        kit.tube(m, "lemon", [c+((r+.03)*cos(b)*cos(a), squash*r*sin(b)+.02, (r+.03)*cos(b)*sin(a)) for b in np.linspace(0., pi/2.*.94, 4 if m.lod else 14)], .09, 6)
    top = c+(0., squash*r*.985, 0.)
    kit.lathe(m, "white", top, [(.62, 0.), (.62, .2), (.5, .25), (.5, 1.5), (.7, 1.55), (.7, 1.7)], 12)
    kit.lathe(m, "majgreen", top, [(.68, 1.7), (.55, 2.1), (.2, 2.45), (0., 2.6)], 14)
    kit.tube(m, "dark", [top+(0., 2.5, 0.), top+(0., 3.7, 0.)], .035, 5)
    m.box("dark", top+(0., 3.3, 0.), (.55, .06, .06))


def church(m):
    """The parish church over the beach: a pale facade with pilasters and a round window, a tiled dome, a bell tower."""
    rng = _rng("church")
    w, d, high = 13., 20., 11.
    shell(m, "crema", w, d, high-1.8, low=.6)
    kit.wall(m, "crema", -w/2., w/2., 0., high-1.8, 0., [(0., 0., 2.2, 4.), (-4.1, 0., 1.4, 2.8), (4.1, 0., 1.4, 2.8)], .4)
    for x, a, h in ((0., 2.2, 4.), (-4.1, 1.4, 2.8), (4.1, 1.4, 2.8)):
        m.box("greenpaint", (x, h/2., .33), (a, h, .08), grain=1)
        m.box("white", (x, h+.16, -.12), (a+.7, .28, .34))
        kit.tube(m, "white", [(x+a*.62*cos(t), h+.3+a*.30*sin(t), -.10) for t in np.linspace(0., pi, 11)], .10, 7)
        for s in (-1, 1):
            m.box("white", (x+s*(a/2.+.16), h/2., -.06), (.26, h, .16), grain=1)
        for k in range(0 if m.lod else 4):
            for s in (-1, 1):
                m.box("greenpaint", (x+s*a*.25, .45+k*(h-.4)/4.+.1, .28), (a*.36, (h-.8)/4.*.7, .04))
    # The curved gable between two scrolls.
    n = 6 if m.lod else 26
    xs = np.linspace(-w/2., w/2., n)
    crest = high-1.8+np.where(abs(xs) < 3.6, 3.4+.9*np.cos(xs/3.6*pi/2.), 3.4*np.exp(-(abs(xs)-3.6)/1.2))
    for z, order in ((0., 1), (.6, -1)):
        for a, b, p, q in zip(xs, xs[1:], crest, crest[1:]):
            f = [(b, high-1.8, z), (a, high-1.8, z), (a, p, z), (b, q, z)]
            m.face("crema", f[::order], [(-v[0], v[1]) for v in f][::order])
    kit.sheet(m, "white", np.array([[(x, y+.02, z) for x, y in zip(xs, crest)] for z in (-.16, .7)]), two=True)
    kit.tube(m, "white", np.column_stack((xs, crest, np.full(n, -.12))), .13, 6)
    for x in (-6.1, -2.6, 2.6, 6.1):
        m.box("white", (x, (high-1.8)/2., -.07), (.62, high-1.8, .22), grain=1)
        m.box("white", (x, high-2.05, -.12), (.86, .34, .34))
    m.box("white", (0., high-1.75, -.12), (w+.4, .30, .46))
    ring = [(1.05*cos(t), high+.1+1.05*sin(t), -.05) for t in np.linspace(0., tau, 10 if m.lod else 29)]
    kit.tube(m, "white", ring, .16, 8, False)
    m.face("window", [(p[0], p[1], -.03) for p in ring[:-1]], [(p[0], p[1]) for p in ring[:-1]])
    m.face("window", [(p[0], p[1], -.03) for p in ring[:-1]][::-1], [(p[0], p[1]) for p in ring[:-1]][::-1])
    # Nave and transept roofs, drum and dome.
    vault(m, -w/2.+.3, w/2.-.3, .6, d-.2, high-1.8, 2.3)
    centre = (0., high+.2, d*.60)
    kit.lathe(m, "crema", centre, [(4.3, -1.6), (4.3, 2.4)], 24, True)
    kit.lathe(m, "white", centre, [(4.3, 2.3), (4.62, 2.42), (4.62, 2.72), (4.3, 2.85)], 24)
    for k in range(8):
        a = k*tau/8.+.2
        out = np.array([cos(a), 0., sin(a)])
        axes = np.stack((np.cross((0., 1., 0.), out), (0., 1., 0.), out))
        m.box("white", np.array(centre)+4.30*out+(0., 1.1, 0.), (1.05, 1.9, .10), axes)
        m.box("window", np.array(centre)+4.34*out+(0., 1.1, 0.), (.74, 1.55, .10), axes)
    dome(m, np.array(centre)+(0., 2.8, 0.), 4.25)
    # Bell tower: three storeys with open arches, a clock and a small tiled cap.
    part = kit.Part(m.lod)
    b, y0 = 3.9, 0.
    for k in range(4):
        h = 5.6 if k == 0 else 4.4
        for turn in range(4):
            f = kit.Part(m.lod)
            if k == 0:
                kit.wall(f, "stone", -b/2., b/2., -FOOT, h, 0.)
            else:
                arcade(f, "giallo", -b/2., b/2., y0, y0+h, 0., [(0., y0+.9, 1.5, 2.7)], .45, "white")
                for s in (-1, 1):
                    f.box("white", (s*(b/2.-.2), y0+h/2., -.04), (.36, h, .12), grain=1)
            f.box("white", (0., y0+h, -.12), (b+.4, .28, .34))
            part.turned(f, turn*pi/2., (-b/2.*sin(turn*pi/2.), 0., -b/2.*cos(turn*pi/2.)))
        if k:
            kit.lathe(part, "brass", (0., y0+1.75, 0.), [(.62, 0.), (.50, .25), (.40, .7), (.22, 1.), (0., 1.08)], 14)
            part.quad("dark", [(-b/2., y0+.05, b/2.), (b/2., y0+.05, b/2.), (b/2., y0+.05, -b/2.), (-b/2., y0+.05, -b/2.)])
        y0 += h
    part.quad("cotto", [(-b/2., y0+.1, b/2.), (b/2., y0+.1, b/2.), (b/2., y0+.1, -b/2.), (-b/2., y0+.1, -b/2.)])
    dome(part, (0., y0+.1, 0.), b*.42, 1.25)
    plate(part, (0., 5.6+3.95, -b/2.-.02), .55, ("dark", "white", "white"))
    m.extend(part, (w/2.+b/2.+.4, 0., 3.4))
    # Steps down to the square.
    for k in range(6):
        m.box("stone", (0., -.08-.17*k, -.9-.36*k), (9.-.0*k, .17, 1.8), rng=own(rng))


def tower(m, name="tower1", r=4.6, high=13., square=False):
    """A Saracen watchtower of grey rubble with a battered foot, corbels, a few loopholes and a tamarisk on top."""
    rng = _rng(name)
    sides = 4 if square else 30
    turn = pi/4. if square else 0.
    scale = 2.**.5 if square else 1.
    n = sides+1
    t = np.linspace(0., tau, n)+turn
    outline = [(r*1.34, -FOOT-3.), (r*1.16, 2.), (r, 5.), (r, high-1.7), (r+.42, high-1.3), (r+.42, high+.7), (r+.02, high+.7), (r+.02, high)]
    run = np.r_[0., np.cumsum([np.hypot(b[0]-a[0], b[1]-a[1]) for a, b in zip(outline, outline[1:])])]
    for j, ((ra, ya), (rb, yb)) in enumerate(zip(outline, outline[1:])):
        for i in range(sides):
            q = [(ra*scale*cos(t[i]), ya, ra*scale*sin(t[i])), (rb*scale*cos(t[i]), yb, rb*scale*sin(t[i])),
                 (rb*scale*cos(t[i+1]), yb, rb*scale*sin(t[i+1])), (ra*scale*cos(t[i+1]), ya, ra*scale*sin(t[i+1]))]
            u = r*(t[i+1]-t[i])
            m.face("tower", q, [(i*u, run[j]), (i*u, run[j+1]), ((i+1)*u, run[j+1]), ((i+1)*u, run[j])], not square)
    m.face("cotto", [(r*scale*cos(a), high, r*scale*sin(a)) for a in t[:-1]][::-1], [(r*cos(a), r*sin(a)) for a in t[:-1]][::-1])
    if not m.lod:
        for k in range(28):
            a = k*tau/28.
            if square:
                f = (k % 7-3)/3.4
                out = [np.array([0., 0., -1.]), np.array([1., 0., 0.]), np.array([0., 0., 1.]), np.array([-1., 0., 0.])][k//7]
                p = out*r+np.cross((0., 1., 0.), out)*r*f
            else:
                out = np.array([cos(a), 0., sin(a)])
                p = out*r
            m.box("stone", p+out*.2+(0., high-1.55, 0.), (.3, .55, .5), np.stack((np.cross((0., 1., 0.), out), (0., 1., 0.), out)))
    for y, a in ((6.4, -pi/2.), (8.9, -pi/2.+.7), (9.2, -pi/2.-.9), (6.8, pi*.1), (7.2, pi*.9)):
        if square:
            a = round(a/(pi/2.))*pi/2.
        out = np.array([cos(a), 0., sin(a)])
        axes = np.stack((np.cross((0., 1., 0.), out), (0., 1., 0.), out))
        m.box("white", out*(r+.01)+(0., y, 0.), (1.0, 1.55, .12), axes)
        m.box("glass", out*(r+.05)+(0., y, 0.), (.66, 1.2, .12), axes)
    parasol(m, -1.2, high, .6, "white", 1.4)
    table(m, -1.2, high, .6, rng)
    for k in range(5):
        a = k*1.2
        pot(m, (r-.6)*cos(a)*.9, high, (r-.6)*sin(a)*.9, rng, "lemon" if k % 2 else "geranium", .22)


def garage(m, name, paint="crema", crown="vault"):
    """One 9.6 m working bay: a vaulted boathouse open in one wide arch, with tools, tyres and a hanging lamp."""
    rng = _rng(name)
    w, d, high = 9.6, 7.2, 4.7
    n = 5 if m.lod else 21
    t = np.linspace(pi, 0., n)
    half, spring, rise = 4.2, 2.65, 1.45
    ring = np.concatenate(([[-half, 0.]], np.column_stack((half*np.cos(t), spring+rise*np.sin(t))), [[half, 0.]]))
    for p, q in zip(ring, ring[1:]):
        if abs(p[0]-q[0]) > 1e-6:
            m.face(paint, [(q[0], q[1], 0.), (p[0], p[1], 0.), (p[0], high, 0.), (q[0], high, 0.)], [(-q[0], q[1]), (-p[0], p[1]), (-p[0], high), (-q[0], high)])
        # The vault runs through to the back wall.
        f = [(p[0], p[1], 0.), (p[0], p[1], d-.1), (q[0], q[1], d-.1), (q[0], q[1], 0.)]
        m.face("lime", f, [(0., p[1]), (d, p[1]), (d, q[1]), (0., q[1])], True)
    for s in (-1, 1):
        a, b = sorted((s*half, s*w/2.))
        kit.wall(m, paint, a, b, 0., high, 0.)
        m.box("stone", (s*(w/2.-.30), .5, -.04), (.66, 1.0, .16))
    kit.tube(m, "stone", np.column_stack((ring, np.full(len(ring), -.03))), .13, 7)
    shell(m, paint, w, d, high, low=.3)
    kit.pane(m, "crema", 0., 0., d-.12, w-.6, 4.1)
    m.quad("basalt", [(-w/2., .015, d), (w/2., .015, d), (w/2., .015, 0.), (-w/2., .015, 0.)])
    m.box("white", (0., high+.05, -.06), (w+.1, .2, .3))
    if crown == "vault":
        vault(m, -w/2.+.2, w/2.-.2, .2, d-.1, high+.1, 1.15)
    else:
        hip_roof(m, w, d, high+.2, 1.45, .4, d/2.)
    # Majolica name board, work bench, tool wall, tyres.
    m.box("white", (0., 4.38, -.08), (3.2, .42, .06))
    if not m.lod:
        for k in range(16):
            m.box(("majblue", "lemon")[k % 2], (-1.5+.2*k, 4.55, -.115), (.16, .05, .02))
            m.box(("lemon", "majblue")[k % 2], (-1.5+.2*k, 4.21, -.115), (.16, .05, .02))
    m.box("wood", (-2., .45, d-.55), (3.2, .9, .7), rng=own(rng))
    m.box("steel", (-2., .92, d-.55), (3.3, .05, .75))
    m.box("bluepaint", (2.2, .95, d-.45), (1.3, 1.9, .5), rng=own(rng))
    if not m.lod:
        for k in range(4):
            m.box("dark", (2.2, .33+.42*k, d-.71), (1.2, .02, .02))
            kit.tube(m, "rubber", [(3.4, .13+.24*k, d-.8), (3.4, .33+.24*k, d-.8)], .33, 20)
        for k in range(8):
            m.box("steel", (-3.2+.33*k, 1.7+.1*(k % 3), d-.15), (.04, .34, .03), grain=1)
    for x in (-3.95, 3.95):
        pot(m, x*1.09, 0., -.42, rng, "lemon", .26)
    lampion(m, 0., 3.75, .02)
    creeper(m, [(w/2.-.2, 0., -.1), (w/2.-.15, 2.4, -.14), (w/2.-.7, 4.2, -.18), (w/2.-2.2, 4.75, -.2)], rng, 1100, .4)


def _casa(name, **spec):
    return partial(casa, name=name, **spec)


MODELS = {
    "casa1": _casa("casa1", paint="pesca", ground="lemons", crown="pergola", blooms=2),
    "casa2": _casa("casa2", w=5.4, floors=4, paint="bianco", shutters="bluepaint", ground="ceramic", crown="vault", loggia=3, blooms=1),
    "casa3": _casa("casa3", w=7.6, d=9., floors=3, paint="rosa", ground="cafe", crown="rail", loggia=2, blooms=2),
    "casa4": _casa("casa4", w=5.0, d=7.6, floors=3, paint="giallo", shutters="greenpaint", ground="door", crown="laundry", blooms=0),
    "casa5": _casa("casa5", w=8.2, d=9.5, floors=2, paint="terra", shutters="greenpaint", ground="ceramic", crown="parasol", blooms=1),
    "casa6": _casa("casa6", w=6.0, floors=4, paint="salmone", shutters="whitepaint", ground="lemons", crown="parapet", loggia=2, balconied=0),
    "casa7": _casa("casa7", w=6.8, d=8., floors=3, paint="crema", shutters="bluepaint", ground="cafe", crown="tiles", blooms=2),
    "casa8": _casa("casa8", w=4.6, d=7.2, floors=4, paint="terra", shutters="greenpaint", ground="door", crown="vault", blooms=1, balconied=0),
    "casa9": _casa("casa9", w=9.4, d=8.8, floors=3, paint="bianco", shutters="greenpaint", ground="cafe", crown="pergola", loggia=1, blooms=2),
    "casa10": _casa("casa10", w=5.8, d=8., floors=2, paint="celeste", shutters="whitepaint", ground="lemons", crown="vault", blooms=1),
    "casa11": _casa("casa11", w=7., d=8.6, floors=4, paint="giallo", shutters="greenpaint", ground="ceramic", crown="parasol", loggia=3, blooms=1),
    "casa12": _casa("casa12", w=6.2, d=7.8, floors=2, paint="rosa", shutters="greenpaint", ground="door", crown="tiles", blooms=2),
    "hotel": hotel, "church": church,
    "tower1": partial(tower, name="tower1"), "tower2": partial(tower, name="tower2", r=4.2, high=11.5, square=True),
    "garage1": partial(garage, name="garage1"), "garage2": partial(garage, name="garage2", paint="pesca", crown="tiles"),
}
