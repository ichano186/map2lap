"""Build the places along Redwood's road: blender -b -P tools/data/music/build_redwood_life.py [-- [--preview DIR] [models ...]]

All go into assets/music/redwood_life.glb as objects named "<model> <material>", in glTF axes and metres. songredwoodlife
places them; songredwoodside maps the material names to photos and colours.

- Bridges, x along the road and z to its right, y = 0 on the asphalt, 10 m from the middle to the collision line: span and
  spanstone (8 m of deck), cover and portal (the roofed bridge), bent0 to bent6 (a trestle's storeys of 6 m from the top
  down), rib and column (concrete, one metre along x, stretched between two points).
- Rest stops and clearings: fronts face the road at -z, the foot is at y = 0.

Without --preview every model is written. With it, only the named models are rendered: a face that AC would leave out
shines magenta."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402
import build_alpine_pit as alpine  # noqa: E402
import build_redwood as wood  # noqa: E402
import build_redwood_pit as pit  # noqa: E402
from alpine_kit import Mesh, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
X, Y, Z = np.eye(3)
EDGE, BAY, STOREY = 10., 8., 6.
FOOT = -1.6     # how far the walls of the diner, the shop and the station go below their floor
log, roof, ellipsoid, frustum, plank = pit.log, pit.roof, pit.ellipsoid, pit.frustum, pit.plank


def loft(mesh, material, rings, caps=True, smooth=True):
    """Cover rows of closed rings (rows, corners, 3) whichever way they turn, with flat ends."""
    rings = np.asarray(rings, float)
    middle = rings.mean(axis=1)
    a, b, c = rings[0, 0], rings[0, 1], rings[1, 1]
    turn = np.cross(b-a, c-a) @ (a-middle[0]) < 0
    around = np.r_[0., np.linalg.norm(np.diff(np.concatenate((rings[0], rings[0, :1])), axis=0), axis=1).cumsum()]
    along = np.r_[0., np.linalg.norm(np.diff(middle, axis=0), axis=1).cumsum()]
    n = rings.shape[1]
    for j in range(len(rings)-1):
        for i in range(n):
            k = (i+1) % n
            q = [rings[j, i], rings[j, k], rings[j+1, k], rings[j+1, i]]
            w = [(around[i], along[j]), (around[i+1], along[j]), (around[i+1], along[j+1]), (around[i], along[j+1])]
            mesh.face(material, q[::-1] if turn else q, w[::-1] if turn else w, smooth)
    if caps:
        for ring, out in ((rings[0], middle[0]-middle[1]), (rings[-1], middle[-1]-middle[-2])):
            normal = np.cross(ring[1]-ring[0], ring[2]-ring[1])
            mesh.quad(material, ring if normal @ out > 0 else ring[::-1])


def profile(mesh, material, outline, z0, z1):
    """A side view (x, y), convex, drawn out from z0 to z1."""
    p = np.asarray(outline, float)
    loft(mesh, material, [np.column_stack((p, np.full(len(p), z))) for z in (z0, z1)], smooth=False)


def sheet(mesh, material, points, uv=None):
    """Cloth, a leaf or a flame: one polygon seen from both sides, which stand a few millimetres apart."""
    p = np.asarray(points, float)
    normal = unit(np.cross(p[1]-p[0], p[2]-p[0]))
    uv = [(q[0]+q[2], q[1]) for q in p] if uv is None else uv
    mesh.face(material, p+.002*normal, uv)
    mesh.face(material, (p-.002*normal)[::-1], uv[::-1])


def wheel(mesh, x, z, radius=.36, width=.22):
    """A tyre with a bright cap on both sides."""
    mesh.log("rubber", (x, radius, z-width/2), (x, radius, z+width/2), radius, 18)
    for s in (-1, 1):
        mesh.log("chrome", (x, radius, z+s*width*.4), (x, radius, z+s*(width/2+.02)), radius*.55, 14)


# ---------------------------------------------------------------- bridges

def span():
    """Eight metres of timber deck: planks over the verge, squared beams on the edge and stringers below."""
    rng, m, h = np.random.default_rng(201), Mesh(), BAY/2
    for s in (-1, 1):
        for x in np.arange(-h+.125, h, .25):
            m.box("timber", (x, .0, s*(EDGE+.18)), (.235, .09, 1.45), grain=2, rng=rng, skip=((1, -1),))
        m.box("timber", (0., -.50, s*(EDGE+.95)), (BAY, .98, .26), grain=0, rng=rng)
        m.box("timber", (0., .13, s*(EDGE+.84)), (BAY, .24, .24), grain=0, rng=rng)
    m.quad("timber", [(-h, -.42, EDGE+.8), (-h, -.42, -EDGE-.8), (h, -.42, -EDGE-.8), (h, -.42, EDGE+.8)], grain=Z)
    for z in np.linspace(-EDGE+1.4, EDGE-1.4, 6):
        m.box("timber", (0., -.72, z), (BAY, .6, .34), grain=0, rng=rng, skip=((1, 1),))
    return m


def spanstone():
    """Eight metres of concrete deck of the 1930s: a kerb and a cornice on brackets."""
    rng, m = np.random.default_rng(202), Mesh()
    for s in (-1, 1):
        m.box("concrete", (0., -.02, s*(EDGE+.10)), (BAY, .16, 1.30), grain=0, rng=rng)
        m.box("concrete", (0., -.30, s*(EDGE+.86)), (BAY, .72, .34), grain=0, rng=rng)
        m.box("concrete", (0., -.86, s*(EDGE-3.4)), (BAY, .9, .7), grain=0, rng=rng)
        for x in (-2., 2.):
            m.box("concrete", (x, -.82, s*(EDGE+.35)), (.4, .5, 1.1), rng=rng)
    m.quad("concrete", [(-4., -.5, EDGE+.8), (-4., -.5, -EDGE-.8), (4., -.5, -EDGE-.8), (4., -.5, EDGE+.8)], grain=X)
    return m


def bent(storey):
    """One storey of a trestle bent, six posts that spread by one in eight, and the girts to the next bent."""
    rng, m = np.random.default_rng(210+storey), Mesh()
    top, low = 0., -STOREY

    def at(k, y):
        """Post k of six, 0 to 5, at height y of this storey."""
        share = (k-2.5)/2.5
        return np.array((0., y, share*(EDGE-.6+(storey*STOREY-y)/7.)))
    for k in range(6):
        m.beam("timber", at(k, low-.05), at(k, top), .36, .36, up=X, rng=rng)
    for x in (-.24, .24):
        m.beam("timber", at(0, low+.2)+x*X-Z*.5, at(5, low+.2)+x*X+Z*.5, .14, .34, rng=rng)
        a, b = (0, 5) if x < 0 else (5, 0)
        m.beam("timber", at(a, low+.35)+1.35*x*X, at(b, top-.35)+1.35*x*X, .12, .28, rng=rng)
    if storey == 0:
        m.beam("timber", at(0, top)-Z*.9, at(5, top)+Z*.9, .46, .44, rng=rng)
    for k in (0, 5):
        side = (-1 if k == 0 else 1)*.27*Z
        m.beam("timber", at(k, low+.2)+side, at(k, low+.2)+side+BAY*X, .14, .30, rng=rng)
        m.beam("timber", at(k, low+.35)+side, at(k, top-.35)+side+BAY*X, .12, .24, rng=rng)
    return m


def cover():
    """Eight metres of the roofed bridge: lattice walls open to the air and a shake roof on tie beams."""
    rng, m, h = np.random.default_rng(220), Mesh(), BAY/2
    eave, wall = 6.5, EDGE+.62
    for s in (-1, 1):
        z = s*wall
        for x in (-h+.2, 0.):
            m.beam("timber", (x, -.3, z), (x, eave, z), .30, .30, up=X, rng=rng)
        for y, high in ((.95, .24), (3.3, .22), (eave-.1, .36)):
            m.box("timber", (0., y, z), (BAY, high, .22), grain=0, rng=rng)
        for k in range(4):
            a, b = -h+2.*k, -h+2.*(k+1)
            for one, two, dz in ((1., eave-.3, .13), (eave-.3, 1., -.13)):
                m.beam("timber", (a, one, z+dz), (b, two, z+dz), .06, .24, rng=rng)
        # Weathered boards close the wall below the rail and under the eave.
        for x in np.arange(-h+.16, h, .32):
            m.box("timber", (x, .32, z+s*.16), (.30, 1.3, .05), grain=1, rng=rng)
            m.box("timber", (x, eave-.75, z+s*.16), (.30, 1.5, .05), grain=1, rng=rng)
    ridge, over = eave+4.4, wall+1.2
    slope = (ridge-eave)/wall
    for s in (-1, 1):
        # The bays overlap: in the tightest bend for a bridge, 210 m, they part by 45 cm at the eave.
        e = h+.23
        roof(m, [(-e, ridge, 0.), (e, ridge, 0.), (e, ridge-slope*over, s*over), (-e, ridge-slope*over, s*over)], rng, X)
        m.beam("timber", (-h+.2, eave, s*wall), (-h+.2, ridge-.3, 0.), .2, .3, rng=rng)
        m.beam("timber", (0., eave, s*wall), (0., ridge-.3, 0.), .2, .3, rng=rng)
    for x in (-h+.2, 0.):
        m.beam("timber", (x, eave+.05, -wall), (x, eave+.05, wall), .28, .38, rng=rng)
        m.beam("timber", (x, eave+.2, -3.), (x, ridge-1.2, 0.), .16, .2, rng=rng)
        m.beam("timber", (x, eave+.2, 3.), (x, ridge-1.2, 0.), .16, .2, rng=rng)
    pit.moss(m, -h-.6, h+.6, ridge-.12, 0., slope, rng, 5)
    return m


def portal():
    """The boarded gable at a roofed bridge's end, looking to -x, with its name on it."""
    rng, m = np.random.default_rng(222), Mesh()
    eave, wall, ridge = 6.5, EDGE+.62, 10.9
    slope = (ridge-eave)/wall
    for z in np.arange(-wall+.2, wall, .4):
        top, low = ridge-abs(z)*slope-.02, eave-.55-.9*(1.-(z/wall)**2)+1.0
        m.box("timber", (-.30, (top+low)/2, z), (.08, top-low, .385), grain=1, rng=rng)
    for s in (-1, 1):
        for k in range(4):
            m.box("timber", (-.30, eave/2-.3, s*(wall+.1+.36*k)), (.1, eave+.9-.5*k, .34), grain=1, rng=rng)
        m.beam("timber", (-.42, ridge+.05, 0.), (-.42, ridge+.05-slope*(wall+1.25), s*(wall+1.25)), .16, .34, rng=rng)
        m.beam("timber", (-.40, eave-1.5, s*wall), (-.40, eave+.5, s*(wall-2.4)), .16, .24, rng=rng)
    board = Mesh()
    plank(board, "REDWOOD CREEK", (0., 0., 0.), (6.6, .95), .52, rng)
    plank(board, "1926", (0., 1.35, 0.), (1.7, .6), .34, rng)
    # Its front from -z to -x.
    m.extend(board, (-.42, eave+1.25, 0.), np.stack((-Z, Y, X)))
    return m


def rib():
    """A metre of the arch's concrete rib."""
    m = Mesh()
    m.box("concrete", (.5, 0., 0.), (1.03, 1.25, 1.7), grain=0, skip=((0, 1), (0, -1)))
    return m


def column():
    """A metre of the slender columns between arch and deck."""
    m = Mesh()
    m.box("concrete", (.5, 0., 0.), (1., .7, 1.3), grain=0, skip=((0, 1), (0, -1)))
    return m


# ---------------------------------------------------------------- rest stops

def glyphs(mesh, material, text, centre, high, depth=.05, back="char"):
    """Neon letters facing -z before their dark shadow."""
    x, y, z = centre
    kit.text(mesh, back, text, (x-.06*high, y-.07*high, z), -X, Y, high, depth)
    kit.text(mesh, material, text, (x, y, z-.05), -X, Y, high, depth)


def footing(mesh, x, z):
    """The fieldstone walls below a building's floor, x and z from and to: Track Studio sets it into a slope, where its low side shows 1.5 m of them.
    On the level plots of the song tracks they are underground."""
    mesh.box("stone", (sum(x)/2, FOOT/2+.06, sum(z)/2), (x[1]-x[0], .12-FOOT, z[1]-z[0]), skip=((1, 1), (1, -1)))


def diner():
    """A stainless steel diner of the fifties with rounded ends, red stripes and its name in neon on the roof."""
    m, rng = Mesh(), np.random.default_rng(301)
    long, deep = 15., 6.4

    def ring(y, grow=0., n=8):
        """The plan with rounded corners at height y."""
        r, a, b, p = 1.5+grow, long/2-1.5, deep/2-1.5, []
        for cx, cz, start in ((a, b, 0.), (-a, b, pi/2), (-a, -b, pi), (a, -b, 1.5*pi)):
            p += [(cx+r*cos(start+pi/2*k/n), y, cz+r*sin(start+pi/2*k/n)) for k in range(n+1)]
        return np.array(p)
    m.box("concrete", (0., .12, 0.), (long+.6, .30, deep+.6), rng=rng)
    footing(m, (-long/2-.25, long/2+.25), (-deep/2-.25, deep/2+.25))
    footing(m, (-1.15, 1.15), (-deep/2-1.9, -deep/2-.25))       # (the steps)
    for low, high, key, grow in ((.25, .75, "chrome", 0.), (.75, .90, "red", .03), (.90, 1.12, "chrome", 0.), (1.12, 1.27, "red", .03),
                                 (1.27, 1.42, "chrome", 0.), (1.42, 2.75, "glass", -.06), (2.75, 3.05, "chrome", .02), (3.05, 3.2, "red", .06),
                                 (3.2, 3.45, "white", .02)):
        loft(m, key, [ring(low, grow), ring(high, grow)], caps=False)
    loft(m, "chrome", [ring(3.45, .35), ring(3.58, .35)])
    loft(m, "white", [ring(3.58, .1), ring(3.86, -.7), ring(3.95, -1.4)])
    # Pillars between the windows and the lit counter behind them.
    for x in np.arange(-long/2+1.5, long/2-1., 1.5):
        for s in (-1, 1):
            m.box("chrome", (x, 2.08, s*(deep/2-.02)), (.14, 1.34, .1), grain=1)
    m.box("lamp", (0., 2.55, 0.), (long-3., .1, .5))
    # Entrance with steps and an awning.
    m.box("chrome", (0., 1.75, -deep/2-.35), (2., 3., .9), grain=1)
    m.box("glass", (0., 1.55, -deep/2-.82), (1.1, 2.3, .06), grain=1)
    m.box("red", (0., 3.3, -deep/2-.75), (2.9, .16, 1.9))
    for k in range(3):
        m.box("concrete", (0., .1+.1*k, -deep/2-1.75+.3*k), (2.4, .2, .34), rng=rng)
    m.box("red", (0., 4.42, -1.1), (6.6, .1, .5))
    glyphs(m, "neonred", "DINER", (0., 4.55, -1.35), 1.35)
    for s in (-1, 1):
        m.box("neonteal", (0., 3.52, s*(deep/2+.38)), (long-2.8, .06, .06))
        m.box("steel", (s*2.6, 4.1, -1.1), (.08, .9, .08), grain=1)
    glyphs(m, "neonteal", "EAT", (-5.4, 2.0, -deep/2-.10), .42)
    glyphs(m, "neonred", "PIE", (5.4, 2.0, -deep/2-.10), .42)
    # Kitchen annex at the back.
    m.box("white", (3.4, 1.6, deep/2+1.3), (5., 3.1, 3.))
    m.box("steel", (3.4, 3.7, deep/2+1.3), (.5, 1.2, .5), grain=1)
    return m


def neon():
    """The diner's sign on two poles, an arrow of bulbs that points to the door."""
    m = Mesh()
    for x in (-1.6, 1.6):
        m.box("steel", (x, 3.6, .1), (.22, 7.4, .22), grain=1)
    m.box("teal", (0., 6.6, 0.), (5.2, 2.5, .5))
    m.box("cream", (0., 4.75, 0.), (3.8, .95, .4))
    for y in (5.42, 7.78):
        m.box("neonteal", (0., y, -.29), (5., .07, .07))
    glyphs(m, "neonred", "REDWOOD", (0., 6.75, -.28), .74)
    glyphs(m, "neonteal", "DINER", (0., 5.72, -.28), .62)
    kit.text(m, "red", "OPEN 24 HRS", (0., 4.62, -.21), -X, Y, .36)
    a = np.array([(3.2, 8.5), (-2.4, 8.5), (-3.5, 7.9), (-3.5, 5.3)])
    for p, q in zip(a, a[1:]):
        m.beam("yellow", (*p, 0.), (*q, 0.), .3, .3, up=Z)
        for t in np.linspace(.1, .9, 7):
            ellipsoid(m, "lamp", (*(p+t*(q-p)), -.2), (.08, .08, .08), rows=3, sides=6)
    profile(m, "yellow", [(-3.5, 4.5), (-2.9, 5.4), (-4.1, 5.4)], -.15, .15)
    return m


def pickup():
    """A pickup truck of the fifties, parked, its nose to +x."""
    m = Mesh()
    w = .84
    for z0, z1, outline in ((-w, w, [(-2.3, .5), (.75, .5), (.75, 1.02), (-2.3, 1.02)]), (-.72, .72, [(.7, .55), (2.25, .55), (2.3, .95), (2.1, 1.12), (.7, 1.2)]),
                            (-.78, .78, [(-.62, 1.), (.82, 1.), (.55, 1.62), (.4, 1.72), (-.42, 1.72), (-.55, 1.62)])):
        profile(m, "teal", outline, z0, z1)
    m.quad("char", [(-2.2, 1.03, w-.08), (-.7, 1.03, w-.08), (-.7, 1.03, -w+.08), (-2.2, 1.03, -w+.08)])
    for s in (-1, 1):
        m.box("teal", (-1.46, 1.12, s*(w-.04)), (1.7, .24, .08))
        profile(m, "teal", [(1.0, .42), (2.05, .42), (1.95, .78), (1.72, .95), (1.32, .95), (1.08, .78)], s*.68, s*.94)
        profile(m, "teal", [(-2.0, .45), (-.95, .45), (-1.08, .8), (-1.3, .92), (-1.65, .92), (-1.9, .8)], s*.72, s*.95)
        profile(m, "glass", [(-.32, 1.16), (.58, 1.16), (.42, 1.58), (-.32, 1.58)], s*.775, s*.79)
        wheel(m, 1.53, s*.84)
        wheel(m, -1.47, s*.84)
        ellipsoid(m, "white", (2.2, .84, s*.6), (.09, .13, .13), rows=5, sides=10)
    profile(m, "glass", [(.86, 1.12), (.60, 1.62), (.585, 1.62), (.84, 1.12)][::-1], -.62, .62)
    m.box("chrome", (2.3, .76, 0.), (.06, .34, .9), grain=2)
    m.box("chrome", (2.42, .5, 0.), (.1, .16, 1.8), grain=2)
    m.box("chrome", (-2.42, .5, 0.), (.1, .14, 1.7), grain=2)
    rng = np.random.default_rng(311)
    for k in range(5):
        log(m, (-2.1, 1.18+.2*(k > 2), -.5+.36*(k % 3)+.18*(k > 2)), (-.8, 1.18+.2*(k > 2), -.5+.36*(k % 3)+.18*(k > 2)), .12, rng, 8)
    return m


def camper():
    """A riveted aluminium travel trailer, its door towards -z."""
    m, n, rings = Mesh(), 22, []
    for x in np.linspace(-1., 1., 17):
        bulge = (1.-abs(x)**3.2)**.45 if abs(x) < 1. else 0.
        r = .28+.72*bulge
        a = tau*np.arange(n)/n
        c, s = np.sign(np.cos(a))*abs(np.cos(a))**.62, np.sign(np.sin(a))*abs(np.sin(a))**.62
        rings.append(np.column_stack((np.full(n, 3.05*x), 1.55+1.06*r*s, 1.14*r*c)))
    loft(m, "chrome", rings)
    for x, w in ((-1.75, 1.), (1.5, 1.15)):
        for s in (-1, 1):
            m.box("glass", (x, 1.72, s*1.13), (w, .56, .05))
    m.box("steel", (-.15, 1.42, -1.14), (.74, 1.72, .06), grain=1)
    m.box("glass", (-.15, 1.86, -1.18), (.42, .42, .03))
    for s in (-1, 1):
        m.box("red", (0., .98, s*1.145), (5., .09, .03))
        for x in (-.42, .42):
            wheel(m, x+.3, s*.98, .33, .2)
    # Striped awning, drawbar with the gas bottle and two folding chairs.
    for k in range(8):
        x = -1.5+.4*k
        q = [(x, 2.32, -1.1), (x+.4, 2.32, -1.1), (x+.4, 1.98, -3.2), (x, 1.98, -3.2)]
        key = "canvas" if k % 2 else "orange"
        sheet(m, key, q)
    for x in (-1.45, 1.65):
        m.box("steel", (x, .99, -3.15), (.05, 1.98, .05), grain=1)
        m.box("orange", (x*.55, .42, -2.5), (.5, .05, .48))
        m.box("orange", (x*.55, .72, -2.26), (.5, .5, .05))
        m.box("steel", (x*.55, .2, -2.5), (.44, .4, .42))
    m.beam("steel", (3., .52, 0.), (4.2, .48, 0.), .1, .1)
    m.log("white", (3.5, .56, 0.), (3.5, 1.1, 0.), .15, 12)
    return m


def table():
    """A picnic table of heavy planks."""
    rng, m = np.random.default_rng(320), Mesh()
    for z in np.linspace(-.36, .36, 5):
        m.box("timber", (0., .76, z), (2.1, .05, .165), grain=0, rng=rng)
    for s in (-1, 1):
        for dz in (-.09, .09):
            m.box("timber", (0., .45, s*.78+dz), (2.1, .05, .165), grain=0, rng=rng)
        m.beam("timber", (s*.75, 0., -.72), (s*.75, .74, .26), .05, .12, rng=rng)
        m.beam("timber", (s*.8, 0., .72), (s*.8, .74, -.26), .05, .12, rng=rng)
        m.beam("timber", (s*.75, .4, -.88), (s*.75, .4, .88), .05, .12, rng=rng)
    return m


def bin_():
    """A bear-proof litter bin."""
    m = Mesh()
    m.box("forest", (0., .6, 0.), (.8, 1.1, .7), grain=1)
    profile(m, "forest", [(-.4, 1.15), (.4, 1.15), (.4, 1.2), (.2, 1.42), (-.2, 1.42), (-.4, 1.2)], -.35, .35)
    m.box("steel", (0., 1.02, -.37), (.5, .2, .04))
    return m


def ridge_tent(key, long, half, high):
    """A tent of canvas over a ridge pole along z, half open towards -z."""
    m, h = Mesh(), long/2
    for s in (-1, 1):
        q = [(0., high, -h), (0., high, h), (s*half, .06, h), (s*half, .06, -h)]
        sheet(m, key, q)
        m.beam("pine", (0., high+.06, s*h), (0., 0., s*(h+.02)), .05, .05, up=X)
        m.beam("cream", (0., high, s*h), (0., .02, s*(h+1.5)), .02, .02)
        # The front flap hangs folded back.
        flap = [(s*half, .05, -h), (s*half*.45, .05, -h-.12), (0., high-.02, -h)]
        sheet(m, key, flap)
        for z in (-h, 0., h):
            m.beam("cream", (s*half*.6, high*.42, z), (s*(half+.75), .02, z), .015, .015)
    back = [(-half, .05, h), (half, .05, h), (0., high, h)]
    sheet(m, key, back)
    m.box("char", (0., .05, 0.), (2*half-.1, .06, long-.1))
    return m


def dome_tent():
    """A round tent of two colours with a dark entrance."""
    m, n = Mesh(), 12
    v = np.linspace(0., pi/2, 6)
    rings = np.array([[(1.6*cos(b)*cos(tau*k/n), 1.45*sin(b)**.85, 1.6*cos(b)*sin(tau*k/n)) for k in range(n)] for b in v])
    for j in range(5):
        for i in range(n):
            k = (i+1) % n
            q = [rings[j, i], rings[j+1, i], rings[j+1, k], rings[j, k]] if j < 4 else [rings[4, i], rings[5, 0], rings[4, k]]
            m.face("tentblue" if (i//2) % 2 else "yellow", q, [(p[0]+p[2], p[1]) for p in q], True)
    sheet(m, "char", [(-.42, .02, -1.68), (0., 1.02, -1.55), (.42, .02, -1.68)])
    return m


def fire():
    """A camp fire in a ring of river stones, with logs to sit on."""
    rng, m = np.random.default_rng(330), Mesh()
    for k in range(11):
        a = tau*k/11
        m.blob("stone", (.72*cos(a), .10, .72*sin(a)), .19, (1., .8, 1.), rng)
    m.box("ember", (0., .05, 0.), (.8, .06, .8))
    for k in range(6):
        a = tau*k/6+.2
        log(m, (.42*cos(a), .06, .42*sin(a)), (-.05*cos(a), .52, -.05*sin(a)), .055, rng, 7, "char")
    for k in range(7):
        a, r, high = tau*k/7, .16*rng.random(), rng.uniform(.55, 1.05)
        p, side = np.array((r*cos(a), .1, r*sin(a))), .15*np.array((cos(2.1*a), 0., sin(2.1*a)))
        q = [p-side, p+side, p+.45*high*Y+.8*side, p+high*Y, p+.5*high*Y-side]
        sheet(m, "flame", q)
    for a in (.4, 2.4, 4.5):
        c, t = 2.2*np.array((cos(a), 0., sin(a))), np.array((-sin(a), 0., cos(a)))
        log(m, c-.95*t+Y*.26, c+.95*t+Y*.26, .26, rng, 12)
    return m


def woodpile():
    """Split firewood between stakes under a strip of bark."""
    rng, m = np.random.default_rng(331), Mesh()
    for x in (-.75, .75):
        pit.firewood(m, x, 0., rng)
    for x in (-1.45, 1.45):
        m.box("timber", (x, .6, 0.), (.09, 1.4, .09), grain=1, rng=rng)
    return m


def cabin(m, long, deep, wall, rng, pitch=.62, over=.9):
    """A log cabin with a shake roof whose ridge runs along x, z from -deep/2 to deep/2. Returns the ridge's height."""
    for k, y in enumerate(np.arange(.32, wall, .30)):
        for s in (-1, 1):
            log(m, (-long/2-.35, y, s*deep/2), (long/2+.35, y, s*deep/2), .165, rng, 9)
            log(m, (s*long/2, y+.15, -deep/2-.35), (s*long/2, y+.15, deep/2+.35), .165, rng, 9)
    m.box("stone", (0., .1, 0.), (long+.3, .5, deep+.3), rng=rng)
    ridge = wall+pitch*deep/2
    for s in (-1, 1):
        roof(m, [(-long/2-over, ridge+.1, 0.), (long/2+over, ridge+.1, 0.), (long/2+over, wall+.1-pitch*over, s*(deep/2+over)),
                 (-long/2-over, wall+.1-pitch*over, s*(deep/2+over))], rng, X)
        gable = [(s*long/2, wall-.1, -deep/2), (s*long/2, wall-.1, deep/2), (s*long/2, ridge, 0.)]
        gable = gable[::-1] if s > 0 else gable
        m.face("timber", gable, [(p[1], p[2]) for p in gable])
        for x in np.arange(-long/2-over+.3, long/2+over, 1.1):
            log(m, (x, ridge-.12, s*.05), (x, wall-.13-pitch*over, s*(deep/2+over+.1)), .075, rng, 7)
    pit.moss(m, -long/2, long/2, ridge-.03, 0., pitch, rng, 9)
    return ridge


def opening(m, x, y, z, wide, high, key="glass"):
    """A window or door in a frame, facing -z."""
    m.box(key, (x, y, z), (wide, high, .08))
    for s in (-1, 1):
        m.box("pine", (x+s*(wide/2+.06), y, z-.03), (.14, high+.26, .16), grain=1)
        m.box("pine", (x, y+s*(high/2+.06), z-.03), (wide, .14, .16), grain=0)
    if wide > 1.2:
        m.box("pine", (x, y, z-.05), (.07, high, .08), grain=1)


def shop():
    """The gift shop: a log cabin with a porch, crates of carvings and its sign on the roof."""
    m, rng = Mesh(), np.random.default_rng(340)
    long, deep, wall = 13., 7., 3.2
    ridge = cabin(m, long, deep, wall, rng)
    front = -deep/2-.17
    for x in (-4.4, -2.2, 2.4, 4.7):
        opening(m, x, 1.75, front, 1.6, 1.3)
    opening(m, .1, 1.35, front, 1.15, 2.2, "red")
    roof(m, [(-long/2-.6, wall-.12, front+.2), (long/2+.6, wall-.12, front+.2), (long/2+.6, wall-.85, front-2.6), (-long/2-.6, wall-.85, front-2.6)], rng, X, .1)
    for x in np.linspace(-long/2, long/2, 6):
        log(m, (x, .1, front-2.3), (x, wall-.9, front-2.3), .13, rng, 10)
    m.box("timber", (0., .18, front-1.2), (long+.6, .16, 2.6), grain=0, rng=rng)
    footing(m, (-long/2-.12, long/2+.12), (front-2.42, deep/2+.12))
    plank(m, "BIG TREE GIFTS", (0., ridge+.2, -1.2), (8.6, 1.35), .82, rng)
    for s in (-1, 1):
        m.beam("timber", (s*3.4, ridge-1.6, -1.), (s*3.4, ridge+.9, -1.15), .14, .14, up=X, rng=rng)
    plank(m, "CARVED BEARS", (-4., wall-1.02, front-2.42), (3.4, .5), .28, rng)
    plank(m, "FUDGE  MAPS  ICE", (3.6, wall-1.02, front-2.42), (3.8, .5), .26, rng)
    for x, size in ((-5.6, .55), (-3.2, .42), (5.9, .5)):
        m.extend(pit.bear(size), (x, .24, front-1.4))
    frustum(m, "stone", (long/2-1.2, 1.4), wall, ridge+1., (.6, .55), (.45, .4), rng)
    return m


def giant():
    """A roadside lumberjack nine metres tall with his axe."""
    m, rng = Mesh(), np.random.default_rng(350)
    log(m, (0., -.4, 0.), (0., .7, 0.), 2.2, rng, 22)
    for s in (-1, 1):
        ellipsoid(m, "leather", (s*.62, 1.02, -.25), (.48, .42, .86))
        loft(m, "denim", [[(s*.60+r*cos(a), y, .05+r*sin(a)) for a in tau*np.arange(12)/12] for y, r in ((1.1, .44), (2.4, .47), (3.9, .62))])
        # Arms: the left on the hip, the right on the axe.
        elbow, hand = (np.array((1.75, 4.9, .2)), np.array((1.1, 4.0, -.35))) if s > 0 else (np.array((-1.85, 5.2, -.25)), np.array((-1.75, 4.2, -1.1)))
        shoulder = np.array((s*1.05, 6.35, 0.))
        for a, b, r in ((shoulder, elbow, .40), (elbow, hand, .32)):
            axis = unit(b-a)
            side = unit(np.cross(axis, Z))
            ellipsoid(m, "plaid", (a+b)/2, (r, np.linalg.norm(b-a)/2+.22, r), np.stack((side, axis, np.cross(side, axis))), sides=12)
        ellipsoid(m, "skin", hand, (.27, .27, .27))
    loft(m, "plaid", [[(w*cos(a), y, d*sin(a)) for a in tau*np.arange(18)/18] for y, w, d in ((3.7, 1.08, .72), (4.6, 1.12, .78), (5.8, 1.28, .82), (6.6, 1.1, .7), (6.95, .5, .45))])
    m.box("leather", (0., 3.95, 0.), (2.3, .26, 1.56))
    m.box("chrome", (0., 3.95, -.80), (.42, .32, .06))
    for s in (-1, 1):
        m.beam("char", (s*.55, 4.05, -.80), (s*.6, 6.7, -.62), .05, .2, up=X)
    ellipsoid(m, "skin", (0., 7.65, -.02), (.62, .78, .62))
    ellipsoid(m, "char", (0., 7.28, -.24), (.60, .60, .52))
    ellipsoid(m, "skin", (0., 7.72, -.66), (.11, .15, .14))
    for s in (-1, 1):
        ellipsoid(m, "white", (s*.23, 7.9, -.55), (.11, .08, .07))
        ellipsoid(m, "char", (s*.23, 7.9, -.61), (.045, .05, .03))
        ellipsoid(m, "char", (s*.24, 8.05, -.57), (.17, .045, .06))
        ellipsoid(m, "skin", (s*.63, 7.7, 0.), (.09, .17, .12))
    ellipsoid(m, "red", (0., 8.25, .06), (.68, .55, .68))
    ellipsoid(m, "white", (0., 8.85, .06), (.17, .17, .17))
    m.beam("pine", (-1.75, .8, -1.1), (-1.75, 5.6, -1.1), .16, .2, up=X)
    profile(m, "steel", [(-2.65, 4.75), (-1.55, 5.0), (-1.55, 5.45), (-2.65, 5.75)], -1.2, -1.0)
    return m


def eagle():
    """A carved eagle about to leave its stump."""
    m, rng = Mesh(), np.random.default_rng(351)
    log(m, (0., -.3, 0.), (0., 1.7, 0.), .34, rng, 14)
    lean = unit((0., .8, -.6))
    ellipsoid(m, "carved", (0., 2.12, 0.), (.24, .46, .24), np.stack((X, lean, np.cross(X, lean))))
    ellipsoid(m, "cream", (0., 2.52, -.28), (.15, .16, .18))
    ellipsoid(m, "yellow", (0., 2.47, -.47), (.05, .06, .10))
    for s in (-1, 1):
        for k in range(6):
            a = np.array((s*.18, 2.3, .02))
            b = a+np.array((s*(.55+.22*k), 1.05-.24*k, .12+.05*k))
            m.beam("carved", a, b, .05, .24-.01*k, up=Z, rng=rng)
        ellipsoid(m, "char", (s*.09, 2.57, -.40), (.025, .025, .02))
    m.beam("cream", (0., 1.95, .15), (0., 1.45, .75), .3, .05, rng=rng)
    return m


def station():
    """The filling station's store of white boards under a green roof."""
    m, rng = Mesh(), np.random.default_rng(360)
    long, deep, wall = 10., 6., 3.1
    m.box("concrete", (0., .1, 0.), (long+.5, .4, deep+.5), rng=rng)
    m.box("concrete", (0., .1, -deep/2-.72), (long+.5, .26, 1.), grain=0, rng=rng)       # (what stands before the store stands on it)
    footing(m, (-long/2-.2, long/2+.2), (-deep/2-1.17, deep/2+.2))
    for k, y in enumerate(np.arange(.42, wall+.1, .24)):
        m.box("white", (0., y, 0.), (long-.02*(k % 2), .235, deep-.02*(k % 2)), grain=0)
    for s in (-1, 1):
        roof(m, [(-long/2-.7, wall+1.85, 0.), (long/2+.7, wall+1.85, 0.), (long/2+.7, wall-.1, s*(deep/2+.8)), (-long/2-.7, wall-.1, s*(deep/2+.8))], rng, X)
        gable = [(s*long/2, wall, -deep/2), (s*long/2, wall, deep/2), (s*long/2, wall+1.7, 0.)]
        gable = gable[::-1] if s > 0 else gable
        m.face("white", gable, [(p[1], p[2]) for p in gable])
    front = -deep/2-.02
    for x, w in ((-3.2, 2.2), (2.9, 2.6)):
        opening(m, x, 1.75, front, w, 1.35)
    opening(m, 0., 1.4, front, 1.05, 2.2, "forest")
    plank(m, "LAST GAS FOR 60 MILES", (0., wall+.55, front-.72), (7.4, .85), .48, rng)
    m.box("red", (-4.55, 1.1, front-.45), (.75, 1.6, .7), grain=1)
    m.box("white", (-4.55, 1.45, front-.82), (.55, .3, .04))
    for x in (3.6, 4.1, 4.6):
        for y in (.35, .62, .89):
            m.log("rubber", (x, y-.11, front-.8), (x, y+.11, front-.8), .3, 14)
    return m


def canopy():
    """The roof over the two pumps on four posts."""
    m, rng = Mesh(), np.random.default_rng(361)
    for x in (-5., 5.):
        for z in (-1.7, 1.7):
            frustum(m, "stone", (x, z), 0., 1.2, (.42, .42), (.32, .32), rng)
            log(m, (x, 1.2, z), (x, 4.6, z), .17, rng, 12)
    for z in (-1.7, 1.7):
        log(m, (-6., 4.65, z), (6., 4.65, z), .17, rng, 12)
    for s in (-1, 1):
        roof(m, [(-6.4, 6.05, 0.), (6.4, 6.05, 0.), (6.4, 4.72, s*2.7), (-6.4, 4.72, s*2.7)], rng, X)
        gable = [(s*6., 4.7, -2.4), (s*6., 4.7, 2.4), (s*6., 5.95, 0.)]
        gable = gable[::-1] if s > 0 else gable
        m.face("timber", gable, [(p[1], p[2]) for p in gable])
    m.quad("timber", [(-6., 4.8, -2.4), (6., 4.8, -2.4), (6., 4.8, 2.4), (-6., 4.8, 2.4)])
    m.box("concrete", (0., .1, 0.), (9.4, .22, 1.3), rng=rng)
    for x in (-3.4, 3.4):
        m.box("lamp", (x, 4.74, 0.), (1.6, .08, .25))
    return m


def pump():
    """A petrol pump of the fifties with a lit globe."""
    m = Mesh()
    m.box("red", (0., 1.0, 0.), (.62, 1.6, .46), grain=1)
    for s in (-1, 1):
        m.box("white", (0., 1.42, s*.235), (.48, .46, .03))
        m.box("char", (0., 1.50, s*.255), (.38, .16, .02))
    m.box("chrome", (0., 1.83, 0.), (.68, .08, .52))
    ellipsoid(m, "lamp", (0., 2.10, 0.), (.24, .24, .13))
    m.box("chrome", (.36, 1.2, 0.), (.10, .32, .12), grain=1)
    arc = [np.array((.40+.12*sin(t*pi), 1.3-.85*sin(t*pi), -.1+.2*t)) for t in np.linspace(0., 1., 9)]
    for a, b in zip(arc, arc[1:]):
        m.log("rubber", a, b, .022, 6)
    return m


def pole():
    """The filling station's round sign on a tall pole."""
    m = Mesh()
    m.box("steel", (0., 3.7, .1), (.24, 7.6, .24), grain=1)
    for r, key, z in ((1.55, "red", .16), (1.36, "white", .19)):
        ring = [(r*cos(a), 7.4+r*sin(a)) for a in tau*np.arange(32)/32]
        profile(m, key, ring, -z, z)
    kit.text(m, "red", "BIG", (0., 7.62, -.20), -X, Y, .56)
    kit.text(m, "red", "TREE", (0., 6.92, -.20), -X, Y, .50)
    kit.text(m, "red", "BIG", (0., 7.62, .20), X, Y, .56)
    kit.text(m, "red", "TREE", (0., 6.92, .20), X, Y, .50)
    m.box("white", (0., 5.35, 0.), (2.2, .8, .2))
    kit.text(m, "char", "GAS  1.09 9", (0., 5.2, -.11), -X, Y, .34)
    return m


def board(lines, wide):
    """A park sign on two posts: routed cream letters on a brown board."""
    def build():
        rng, m = np.random.default_rng(len(lines[0])), Mesh()
        high = .62*len(lines)+.3
        for s in (-1, 1):
            m.box("timber", (s*(wide/2+.12), .75+high/2, .02), (.2, 2.1+high, .2), grain=1, rng=rng)
        m.box("brown", (0., 1.15+high/2, 0.), (wide, high, .09), grain=0, rng=rng)
        m.box("timber", (0., 1.2+high, 0.), (wide+.7, .12, .3), grain=0, rng=rng)
        for k, line in enumerate(lines):
            size = .40 if k == 0 else .27
            kit.text(m, "cream", line, (0., 1.15+high-.55-.6*k, -.046), -X, Y, size)
        frustum(m, "stone", (-wide/2-.12, .02), -.3, .5, (.42, .42), (.3, .3), rng)
        frustum(m, "stone", (wide/2+.12, .02), -.3, .5, (.42, .42), (.3, .3), rng)
        return m
    return build


# ---------------------------------------------------------------- clearings

def snag(seed, high, girth):
    """A trunk that the fire left standing, black and broken off."""
    rng, m, n = np.random.default_rng(seed), Mesh(), 18
    angle, lobes = tau*np.arange(n)/n, wood.waves(np.random.default_rng(seed), 4, 2, 7)
    lean, rings = rng.uniform(-.05, .05, 2), []
    for y in np.r_[-.6, 0., .5, 1.4, np.linspace(3., high, 6)]:
        r = girth*(1.-.62*max(y, 0.)/high+.45*np.exp(-max(y, 0.)/.8))*(1.+.09*lobes(angle+.12*y))
        rings.append(np.column_stack((r*np.cos(angle)+lean[0]*y, np.full(n, y), -r*np.sin(angle)+lean[1]*y)))
    # The break runs up into splinters.
    top = rings[-1].copy()
    top[:, 1] += rng.uniform(.1, 1.6, n)*(np.arange(n) % 2)
    rings[-1] = top
    wood.skin(m, "char", rings)
    middle = top.mean(axis=0)-Y*.9
    for k in range(n):
        q = [top[k], top[(k+1) % n], middle]
        m.face("carved", q, [(p[0], p[2]) for p in q])
    for k in range(int(high/2.2)):
        y, a = rng.uniform(.35, .92)*high, rng.uniform(0., tau)
        a0, out = np.array((lean[0]*y, y, lean[1]*y)), np.array((cos(a), rng.uniform(-.1, .35), sin(a)))
        m.log("char", a0, a0+out*(girth+rng.uniform(.6, 2.2)), .07, 6)
    return m


def reeds():
    """A clump of reeds two metres across with brown heads."""
    rng, m = np.random.default_rng(380), Mesh()
    for k in range(70):
        a, r = rng.uniform(0., tau), 1.05*rng.random()**.6
        foot, bend = np.array((r*cos(a), -.5, r*sin(a))), rng.normal(0., .22, 2)
        high, side = rng.uniform(1.3, 2.3), .028*np.array((cos(3*a), 0., sin(3*a)))
        tip = foot+(high+.5)*Y+np.array((bend[0], 0., bend[1]))
        middle = foot+(.5*high+.5)*Y+.3*np.array((bend[0], 0., bend[1]))
        sheet(m, "reed", [foot-side, foot+side, middle+side, middle-side])
        sheet(m, "reed", [middle-side, middle+side, tip])
        if k % 6 == 0:
            m.log("leather", tip-.32*Y, tip, .032, 6)
    return m


MODELS = {"span": span, "spanstone": spanstone, "cover": cover, "portal": portal, "rib": rib, "column": column,
          **{f"bent{k}": (lambda k=k: bent(k)) for k in range(7)},
          "diner": diner, "neon": neon, "pickup": pickup, "camper": camper, "table": table, "bin": bin_,
          "tenta": lambda: ridge_tent("canvas", 3.6, 1.45, 2.0), "tentb": dome_tent,
          "tentc": lambda: ridge_tent("orange", 2.7, 1.1, 1.45), "fire": fire, "woodpile": woodpile,
          "signcamp": board(("GIANTS CAMP", "TENTS & TRAILERS"), 4.4), "shop": shop, "giant": giant, "bear": lambda: pit.bear(1.15),
          "eagle": eagle, "signgifts": board(("CHAINSAW ART", "OPEN DAILY"), 4.3), "station": station, "canopy": canopy,
          "pump": pump, "pole": pole, "signelk": board(("ELK MEADOW", "STAY IN YOUR CAR"), 4.3),
          "signpond": board(("MIRROR POND",), 3.8), "signburn": board(("FIRE OF 1974", "THE GIANTS SURVIVED"), 4.7),
          "snaga": lambda: snag(41, 13., .62), "snagb": lambda: snag(42, 7.5, .8), "snagc": lambda: snag(43, 3.4, .95), "reeds": reeds}


def dress():
    """Photos or rough colours on the preview's materials, magenta on back faces."""
    import bpy
    colours = {"red": (.45, .03, .02), "chrome": (.62, .64, .66), "white": (.8, .78, .72), "teal": (.08, .36, .36), "glass": (.05, .07, .08),
               "neonred": (1., .08, .05), "neonteal": (.1, .9, .85), "lamp": (1., .8, .5), "yellow": (.8, .5, .05), "steel": (.35, .36, .37),
               "orange": (.75, .25, .04), "canvas": (.55, .48, .34), "tentblue": (.05, .18, .4), "ember": (1., .25, .02), "flame": (1., .5, .05),
               "rubber": (.02, .02, .02), "denim": (.07, .12, .25), "plaid": (.42, .04, .03), "skin": (.7, .42, .28), "leather": (.12, .06, .03),
               "reed": (.22, .28, .08), "concrete": (.5, .48, .43)}
    pit.dress_names()
    for material in bpy.data.materials:
        if material.name in colours:
            wood.PHOTOS[material.name], wood.TINT[material.name] = None, colours[material.name]
    wood.dress()


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        folder.mkdir(parents=True, exist_ok=True)
        for name in args[args.index("--preview")+2:] or MODELS:
            alpine.reset()
            mesh = MODELS[name]()
            p = np.concatenate([f[0] for faces in mesh.parts.values() for f in faces])
            low, high = p.min(axis=0), p.max(axis=0)
            size, middle = max(1.2, np.linalg.norm(high-low)), .5*(low+high)
            objs = kit.objects(mesh, name)
            dress()
            look = np.array((-1., .16, .32) if name == "portal" else (-.55, .22, -1.))
            alpine.preview(objs, folder/(name+".png"), middle+look*size*.95, middle)
            print(f"{name}: {mesh.count()} corners", flush=True)
        return
    alpine.reset()
    objs = []
    for name, build in MODELS.items():
        mesh = build()
        objs += kit.objects(mesh, name)
        print(f"{name}: {mesh.count()} corners", flush=True)
    kit.export(ROOT/"assets/music/redwood_life.glb", objs)


if __name__ == "__main__":
    main()
