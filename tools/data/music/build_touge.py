"""Build the Touge design's models: blender -b -P tools/data/music/build_touge.py [-- [--preview DIR] [models ...]]

All go into assets/music/touge.glb as objects named "<model> <material>", in glTF axes and metres. x runs along the
road, y up, and every front looks towards the road at -z. The foot is at y = 0 on the collision line or the middle of the
building. songtougekit maps the material names to photos, plain colours and the painted sheet of touge_signs.py. The
materials light_* are lamp glass, which the build puts into the track's own KN5 so that CSP lights the road from it.
Without --preview every model is written. With it, only the named models are rendered, and no GLB is written."""
from math import cos, pi, sin, sqrt
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402
import touge_signs as signs  # noqa: E402
from alpine_kit import Mesh, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
X, Y, Z = np.eye(3)
DEEP = 1.5
COLOURS = {"concrete": (.42, .41, .38), "darkwood": (.09, .06, .045), "wood": (.36, .24, .15), "tiles": (.10, .11, .13),
           "plaster": (.72, .70, .64), "granite": (.38, .38, .36), "moss": (.10, .13, .05), "white": (.80, .80, .77),
           "steel": (.45, .47, .5), "iron": (.05, .05, .055), "vermilion": (.62, .09, .03), "orange": (.85, .22, .02),
           "mirror": (.55, .62, .68), "rubber": (.02, .02, .02), "pane": (.03, .04, .05), "reflector": (.95, .35, .04),
           "warm": (1., .72, .36), "cold": (.85, .95, 1.), "tail": (.6, .02, .02), "skin": (.62, .42, .30), "hair": (.02, .017, .015),
           "denim": (.08, .13, .27), "red": (.55, .04, .04), "cream": (.75, .70, .58), "black": (.03, .03, .035),
           "navy": (.03, .05, .16), "green": (.05, .20, .11), "rope": (.60, .50, .30), "paper": (1., .62, .28),
           "light_sodium": (1., .6, .2), "light_white": (.9, .96, 1.), "light_warm": (1., .75, .45)}


# ---------------------------------------------------------------- shapes

def picture(mesh, name, centre, width, height, normal=-Z, material="sign"):
    """One sign of the painted sheet, upright and readable from the side normal points to."""
    n, c = unit(normal), np.asarray(centre, float)
    right = unit(np.cross(Y, n))
    up = np.cross(n, right)
    corners = [c+a*width/2*right+b*height/2*up for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    mesh.face(material, corners, [signs.uv(name, u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])


def extrude(mesh, material, profile, x0, x1, smooth=False, closed=False, caps=False):
    """Sweep (y, z) points along x. The outside lies to the right of the profile's direction seen from +x."""
    p = np.asarray(profile, float)
    n = len(p)
    along = np.r_[0., np.linalg.norm(np.diff(np.vstack((p, p[:1])), axis=0), axis=1).cumsum()]
    for k in range(n if closed else n-1):
        a, b = p[k], p[(k+1) % n]
        mesh.face(material, [(x0, *a), (x1, *a), (x1, *b), (x0, *b)],
                  [(x0, along[k]), (x1, along[k]), (x1, along[k+1]), (x0, along[k+1])], smooth)
    if caps:
        mesh.face(material, [(x0, *q) for q in p], p[:, ::-1])
        mesh.face(material, [(x1, *q) for q in p[::-1]], p[::-1, ::-1])


def lathe(mesh, material, centre, profile, axis=Y, sides=14, smooth=True):
    """Turn (radius, height) points about axis through centre, from the foot up."""
    axis = unit(axis)
    side = unit(np.cross(axis, X if abs(axis[0]) < .9 else Z))
    other = np.cross(axis, side)
    ring = [cos(2*pi*k/sides)*side+sin(2*pi*k/sides)*other for k in range(sides+1)]
    c = np.asarray(centre, float)
    for (r0, h0), (r1, h1) in zip(profile[:-1], profile[1:]):
        for k in range(sides):
            corners = [c+r0*ring[k]+h0*axis, c+r0*ring[k+1]+h0*axis, c+r1*ring[k+1]+h1*axis, c+r1*ring[k]+h1*axis]
            keep = [i for i in range(4) if np.linalg.norm(corners[i]-corners[i-1]) > 1e-6]
            if len(keep) < 3:
                continue
            u0, u1 = 2*pi*k/sides*max(r0, r1), 2*pi*(k+1)/sides*max(r0, r1)
            uv = [(u0, h0), (u1, h0), (u1, h1), (u0, h1)]
            mesh.face(material, [corners[i] for i in keep], [uv[i] for i in keep], smooth)


def loft(mesh, material, rings, smooth=True, closed=False):
    """Skin equal rows of points: rows run along the hull, points from its right side over the top to the left."""
    r = np.asarray(rings, float)
    n = r.shape[1]
    for i in range(len(r)-1):
        for k in range(n if closed else n-1):
            q = [r[i, k], r[i+1, k], r[i+1, (k+1) % n], r[i, (k+1) % n]]
            if np.linalg.norm(np.cross(q[2]-q[0], q[3]-q[1])) > 1e-7:
                mesh.face(material, q, [(p[0], p[1]+p[2]) for p in q], smooth)


def tiled_roof(mesh, half_x, half_z, eave, rise, rng, over=.75, sides=.6):
    """A gabled kawara roof with its ridge along x: ribbed slopes, a thick ridge of stacked tiles, boarded eaves."""
    hx, hz = half_x+sides, half_z+over
    ridge = eave+rise
    low = ridge-rise*hz/half_z
    for s in (-1, 1):
        # A slight sweep up towards the eave.
        line = [(ridge, 0.), (.5*(ridge+low)-.07, s*hz*.5), (low, s*hz)]
        for (ya, za), (yb, zb) in zip(line[:-1], line[1:]):
            q = [(-hx, ya+.12, za), (hx, ya+.12, za), (hx, yb+.12, zb), (-hx, yb+.12, zb)]
            mesh.quad("tiles", q if s < 0 else [q[1], q[0], q[3], q[2]], offset=rng.uniform(0, 9, 2), grain=X)
            for x in np.arange(-hx+.15, hx, .30):
                a, b = np.array((x, ya+.13, za)), np.array((x, yb+.13, zb))
                mesh.log("tiles", a, b, .055, 5, ends=False)
        mesh.quad("darkwood", [(hx, low, s*hz), (-hx, low, s*hz), (-hx, ridge, 0.), (hx, ridge, 0.)][::-1 if s < 0 else 1])
        mesh.box("darkwood", (0., low+.05, s*hz), (2*hx, .16, .05), rng=rng)
        for x in (-hx, hx):
            mesh.beam("darkwood", (x, ridge+.04, 0.), (x, low+.04, s*hz), .05, .18, rng=rng)
    mesh.box("tiles", (0., ridge+.24, 0.), (2*hx+.1, .26, .26), rng=rng)
    mesh.log("tiles", (-hx-.08, ridge+.40, 0.), (hx+.08, ridge+.40, 0.), .10, 8)
    for x in (-hx-.08, hx+.08):
        mesh.box("tiles", (x, ridge+.30, 0.), (.10, .52, .44), rng=rng)
    # Gable ends.
    for s in (-1, 1):
        tri = [(s*half_x, eave-.02, -half_z), (s*half_x, eave-.02, half_z), (s*half_x, ridge, 0.)]
        mesh.quad("plaster", tri if s < 0 else tri[::-1], grain=Z)


def lattice(mesh, centre, width, height, glass="pane", bars=6, rails=3, wood="darkwood"):
    """A sliding window or door facing -z: pane, frame and thin bars."""
    x, y, z = centre
    mesh.box(glass, (x, y, z), (width, height, .03), skip=((2, 1),))
    for s in (-1, 1):
        mesh.box(wood, (x+s*width/2, y, z-.03), (.07, height+.07, .07), grain=1)
        mesh.box(wood, (x, y+s*height/2, z-.03), (width+.07, .07, .07), grain=0)
    for k in range(1, bars):
        mesh.box(wood, (x-width/2+k*width/bars, y, z-.03), (.022, height, .03), grain=1)
    for k in range(1, rails):
        mesh.box(wood, (x, y-height/2+k*height/rails, z-.03), (width, .022, .03), grain=0)


# ---------------------------------------------------------------- the road's edge

def rail(length):
    """A white W-beam guardrail on round posts every two metres. Its face stands on the collision line."""
    mesh = Mesh()
    h = length/2
    wave = [(.86, .035), (.845, .0), (.80, -.005), (.765, .05), (.715, .055), (.685, .055), (.635, .05), (.60, -.005),
            (.555, .0), (.54, .035)]
    extrude(mesh, "white", wave, -h, h, smooth=True)
    extrude(mesh, "steel", [(y, z+.006) for y, z in wave[::-1]], -h, h, smooth=True)
    for x in np.arange(-h+1., h, 2.):
        lathe(mesh, "white", (x, -.6, .14), [(.057, 0.), (.057, 1.50), (.045, 1.52), (0., 1.525)], sides=10)
        mesh.box("steel", (x, .70, .075), (.09, .20, .06))
        for y in (.655, .745):
            mesh.log("steel", (x, y, .05), (x, y, .028), .016, 6)
    # The beam laps over the next one, and a round reflector sits on the first post.
    mesh.box("steel", (h-.12, .70, .046), (.03, .30, .014))
    x = -h+1.
    mesh.box("white", (x, .99, .14), (.03, .16, .03))
    lathe(mesh, "white", (x, 1.07, .15), [(.0, 0.), (.052, 0.), (.052, .02), (0., .021)], axis=-Z, sides=12)
    lathe(mesh, "reflector", (x, 1.07, .128), [(.042, 0.), (.036, .008), (0., .010)], axis=-Z, sides=12)
    return mesh


def _back(mesh, length, top, front, low, reach, foot):
    """Forest floor on a wall's shoulder that runs back into the hillside, and the wall's closed ends from its foot at z."""
    h = length/2
    y1 = top+.22*reach
    mesh.quad("moss", [(-h, top, front), (-h, y1, front+reach), (h, y1, front+reach), (h, top, front)], grain=X)
    for s in (-1, 1):
        q = [(s*h, low, foot), (s*h, low, front+reach), (s*h, y1, front+reach), (s*h, top, front)]
        mesh.quad("concrete", q if s < 0 else q[::-1], grain=Z)


def wall(length):
    """A mossy retaining wall of pitched concrete blocks, 2.4 m high, leaning back three in ten, with weep pipes."""
    rng = np.random.default_rng(1604)
    mesh = Mesh()
    h, lean, course, block = length/2, .3, .30, .50

    def at(x, y, out=0.):
        return np.array((x, y, .04+lean*max(y, 0.)-out))
    low = -.5
    mesh.quad("concrete", [at(h, low), at(-h, low), at(-h, 2.42), at(h, 2.42)], grain=X)
    for row in range(8):
        y0 = row*course
        for k in range(int(round(length/block))+row % 2):
            x0 = -h+(k-.5*(row % 2))*block
            a, b = max(x0, -h)+.012, min(x0+block, h)-.012
            if b-a < .1:
                continue
            out, bevel = rng.uniform(.045, .07), .05
            base = [at(b, y0+.01), at(a, y0+.01), at(a, y0+course-.01), at(b, y0+course-.01)]
            face = [at(b-bevel, y0+.05, out), at(a+bevel, y0+.05, out), at(a+bevel, y0+course-.05, out), at(b-bevel, y0+course-.05, out)]
            shift = rng.uniform(0., 9., 2)
            mesh.quad("concrete", face, offset=shift)
            for i in range(4):
                j = (i+1) % 4
                mesh.quad("concrete", [base[i], base[j], face[j], face[i]], offset=shift)
    for x in np.arange(-h+1., h, 2.):
        mesh.log("iron", at(x, .72, -.02), at(x, .70, .10), .035, 8)
    front = .04+lean*2.42
    mesh.box("concrete", (0., 2.48, front+.13), (length, .16, .42), rng=rng)
    _back(mesh, length, 2.52, front+.30, low, 12.6, .04)
    return mesh


def frame(length):
    """A steep cut held by a grid of concrete beams, grass between them, 5 m high above a low toe wall."""
    rng = np.random.default_rng(1605)
    mesh = Mesh()
    h, toe, top, lean = length/2, .7, 5.1, .78
    along = unit((0., 1., lean))
    out = np.cross(X, along)                # away from the hill
    if out[2] > 0:
        out = -out
    extrude(mesh, "concrete", [(-.5, .0), (toe, .06), (toe, .36)], h, -h)
    start = np.array((0., toe, .24))
    reach = (top-toe)*sqrt(1+lean*lean)

    def at(x, s, up=0.):
        return start+x*X+s*along+up*out
    mesh.quad("moss", [at(h, -.2), at(-h, -.2), at(-h, reach), at(h, reach)], grain=X)
    axes = np.stack((X, along, out))
    for x in np.arange(-h, h+.01, 2.):
        half = .14 if abs(abs(x)-h) < .01 else .28
        mesh.box("concrete", at(x-np.sign(x)*(.07 if half < .2 else 0.), reach/2, .07), (half, reach, .24), axes, grain=1, rng=rng,
                 skip=((2, -1),))
    for s in np.linspace(0., reach, 4):
        mesh.box("concrete", at(0., s, .075), (length-.02, .28, .24), axes, grain=0, rng=rng, skip=((2, -1),))
        for x in np.arange(-h+2., h-.1, 2.):
            mesh.box("steel", at(x, s, .20), (.16, .16, .03), axes)
    _back(mesh, length, top, start[2]+(top-toe)*lean, -.5, 12.6, .05)
    return mesh


def mirror():
    """An orange post with two convex mirrors under their hoods, half turned to either approach."""
    mesh = Mesh()
    lathe(mesh, "orange", (0., -.5, 0.), [(.045, 0.), (.045, 3.45), (0., 3.47)], sides=10)
    for s in (-1, 1):
        look = unit((s*.62, -.10, -1.))
        c = np.array((s*.44, 2.45, -.10))
        mesh.beam("orange", (0., 2.45, 0.), c-look*.05, .04, .04)
        lathe(mesh, "orange", c-look*.07, [(0., 0.), (.20, .0), (.41, .055), (.43, .075), (.41, .09)], axis=look, sides=24)
        lathe(mesh, "mirror", c-look*.07, [(.41, .088), (.30, .112), (.16, .128), (0., .134)], axis=look, sides=24)
        side = unit(np.cross(Y, look))
        up = np.cross(look, side)
        ring = [c+.44*(cos(t)*side+sin(t)*up) for t in np.linspace(.12*pi, .88*pi, 9)]
        for a, b in zip(ring[:-1], ring[1:]):
            mesh.quad("orange", [a+look*.02, a+look*.24, b+look*.24, b+look*.02])
            mesh.quad("orange", [b+look*.02, b+look*.24, a+look*.24, a+look*.02])
    picture(mesh, "slow", (0., 1.62, -.055), .34, .34)
    mesh.box("steel", (0., 1.62, -.03), (.34, .34, .02))
    return mesh


def board(name, width=.62, height=.62, foot=1.05, posts=1):
    """A road sign on grey steel posts. Its lower edge is foot metres above the ground."""
    mesh = Mesh()
    for x in ([0.] if posts == 1 else [-.32*width, .32*width]):
        lathe(mesh, "steel", (x, -.5, 0.), [(.038, 0.), (.038, .5+foot+height*.93), (0., .5+foot+height*.94)], sides=8)
    mesh.box("steel", (0., foot+height/2, -.05), (width, height, .02))
    picture(mesh, name, (0., foot+height/2, -.0615), width, height)
    return mesh


def pole():
    """A tapered concrete utility pole with crossarms, a transformer and an old street lamp over the road."""
    mesh = Mesh()
    lathe(mesh, "concrete", (0., -1., 0.), [(.17, 0.), (.115, 10.6), (0., 10.62)], sides=12)
    for y, half in ((9.2, .9), (8.6, .75)):
        mesh.box("steel", (0., y, .12), (.08, .08, 2*half), grain=2)
        for z in (-half+.08, 0., half-.08):
            lathe(mesh, "cream", (0., y+.04, z+.12), [(.03, 0.), (.055, .03), (.035, .06), (.055, .09), (.03, .14), (0., .15)], sides=8)
    lathe(mesh, "steel", (.34, 7.1, 0.), [(0., 0.), (.22, .01), (.22, .74), (.19, .80), (0., .82)], sides=14)
    mesh.box("steel", (.12, 7.25, 0.), (.3, .08, .1))
    # Yellow and black guard at the foot, as beside most Japanese roads.
    for k in range(8):
        lathe(mesh, "reflector" if k % 2 else "black", (0., .35+k*.15, 0.), [(.178, 0.), (.177, .15)], sides=12)
    path = [np.array((0., 5.35, -.1)), np.array((0., 5.75, -.7)), np.array((0., 5.86, -1.35)), np.array((0., 5.84, -1.9))]
    for a, b in zip(path[:-1], path[1:]):
        mesh.log("steel", a, b, .03, 8, ends=False)
    mesh.box("steel", (0., 5.84, -2.12), (.26, .11, .66))
    mesh.box("light_sodium", (0., 5.775, -2.12), (.20, .02, .54), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    return mesh


# ---------------------------------------------------------------- rest area

def drinks():
    """Two lit drinks machines, a bin and a bench under a small tin roof."""
    rng = np.random.default_rng(120)
    mesh = Mesh()
    mesh.box("concrete", (0., -.17, .1), (4.4, .5, 1.6), rng=rng)
    for x, name, body in ((-.62, "drinksa", "red"), (.50, "drinksb", "white")):
        mesh.box(body, (x, 1.0, .25), (1.04, 1.84, .72), skip=((2, -1),))
        picture(mesh, name, (x, 1.0, -.112), 1.04, 1.84, material="signlit")
        mesh.box(body, (x, 1.93, .22), (1.06, .05, .80))
        mesh.box("light_white", (x, 1.06, -.60), (.84, .01, .42), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    mesh.box("navy", (1.42, .52, .25), (.46, .86, .5))
    for z in (-.012,):
        for dx in (-.11, .11):
            mesh.log("black", (1.42+dx, .74, z+.02), (1.42+dx, .74, z-.004), .07, 12)
    mesh.box("wood", (-1.75, .50, .25), (.9, .05, .42), rng=rng)
    for x in (-2.1, -1.4):
        mesh.box("iron", (x, .28, .25), (.05, .42, .36))
    for x in (-2.1, 2.1):
        mesh.log("steel", (x, .05, .65), (x, 2.55, .65), .035, 8)
        mesh.beam("steel", (x, 2.55, .7), (x, 2.35, -.75), .05, .06)
    mesh.quad("steel", [(-2.3, 2.62, .8), (2.3, 2.62, .8), (2.3, 2.40, -.85), (-2.3, 2.40, -.85)])
    mesh.quad("white", [(-2.3, 2.38, -.85), (2.3, 2.38, -.85), (2.3, 2.60, .8), (-2.3, 2.60, .8)])
    return mesh


def tyre(mesh, centre, axis, radius=.30, width=.19, rim="steel"):
    """A wheel lying along axis: rounded tyre, dished rim with spokes."""
    c, a = np.asarray(centre, float), unit(axis)
    w = width/2
    lathe(mesh, "rubber", c, [(radius*.68, -w), (radius*.93, -w), (radius, -w*.7), (radius, w*.7), (radius*.93, w), (radius*.68, w)],
          axis=a, sides=20)
    lathe(mesh, rim, c, [(radius*.68, w*.98), (radius*.62, w*.92), (radius*.56, w*.35), (radius*.2, w*.55), (0., w*.62)], axis=a, sides=20)
    lathe(mesh, "black", c, [(0., -w*.9), (radius*.68, -w*.98)], axis=a, sides=20)
    side = unit(np.cross(a, Y if abs(a[1]) < .9 else X))
    other = np.cross(a, side)
    for k in range(8):
        d = cos(2*pi*k/8)*side+sin(2*pi*k/8)*other
        mesh.beam(rim, c+a*w*.62+d*radius*.15, c+a*w*.86+d*radius*.62, .030, .03, up=a)


def garage():
    """One 9.6 m workshop bay of the rest area: open front, bench, tool wall, tyre rack, painted fascia, strip lights."""
    rng = np.random.default_rng(86)
    mesh = Mesh()
    h, front, back, top = 4.8, -3.55, 3.5, 4.3
    mesh.box("concrete", (0., -.24, 0.), (9.6, .5, back-front), rng=rng)
    mesh.quad("plaster", [(h, 0., back-.1), (-h, 0., back-.1), (-h, top, back-.1), (h, top, back-.1)], grain=X)
    mesh.quad("steel", [(-h, 0., back), (h, 0., back), (h, top, back), (-h, top, back)], grain=X)
    for s in (-1, 1):
        mesh.box("plaster", (s*(h-.06), top/2, .05), (.12, top, back-front-.2), rng=rng)
        mesh.box("iron", (s*(h-.10), top/2, front+.1), (.2, top, .2))
    mesh.box("iron", (0., 3.35, front+.1), (9.6, .22, .16))
    # Corrugated fascia with the painted name, a flat roof with a lip and the canopy over the apron.
    mesh.box("white", (0., 3.98, front), (9.6, 1.1, .10))
    picture(mesh, "works", (-1.9, 3.98, front-.056), 5.0, .95)
    picture(mesh, "tyres", (2.75, 3.98, front-.056), 3.9, .78)
    mesh.box("steel", (0., top+.16, .0), (9.7, .12, back-front+.4))
    mesh.quad("plaster", [(-h, top, front), (h, top, front), (h, top, back), (-h, top, back)], grain=X)
    mesh.box("steel", (0., 3.42, front-.85), (9.6, .06, 1.7))
    for x in (-h+.3, h-.3):
        mesh.beam("iron", (x, 3.38, front-1.55), (x, 3.92, front-.05), .04, .04)
    for x in (-2.4, 2.4):
        mesh.box("white", (x, 3.36, front-.95), (1.5, .05, .22))
        mesh.box("light_white", (x, 3.332, front-.95), (1.36, .01, .14), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
        mesh.box("cold", (x, top-.10, .4), (1.6, .04, .16))
    # Bench and drawers along the back, tools above, a rack of tyres, oil drums and a jack.
    mesh.box("wood", (-1.5, .92, back-.5), (5., .07, .74), rng=rng)
    for x in (-3.8, -2.2, -.4, .8):
        mesh.box("red" if x < -1. else "navy", (x, .46, back-.5), (.95, .84, .62))
        for y in (.24, .46, .68):
            mesh.box("steel", (x, y, back-.83), (.5, .025, .03))
    mesh.box("wood", (-1.5, 1.95, back-.13), (4.8, 1.3, .03), rng=rng)
    for k in range(22):
        x, y = -3.7+.2*k, 2.1+.32*(k % 2)
        mesh.box("steel" if k % 3 else "red", (x, y, back-.17), (.03+.02*(k % 4), .26+.05*(k % 3), .03))
    for row in range(3):
        for k in range(5):
            tyre(mesh, (2.5+.42*k, .45+.82*row, back-.55), X, radius=.31, rim="black" if (k+row) % 3 else "steel")
        for z in (back-.78, back-.32):
            mesh.log("iron", (2.2, .16+.82*row, z), (4.5, .16+.82*row, z), .022, 6)
    for x in (2.2, 4.5):
        for z in (back-.78, back-.32):
            mesh.log("iron", (x, 0., z), (x, 2.7, z), .022, 6)
    for x, colour in ((-4.35, "navy"), (-4.35, "red")):
        z = 1.6 if colour == "navy" else .9
        lathe(mesh, colour, (x, 0., z), [(.29, 0.), (.29, .29), (.305, .30), (.29, .31), (.29, .58), (.305, .59), (.29, .60), (.29, .88), (0., .88)], sides=18)
    picture(mesh, "poster", (3.4, 3.1, back-.105), .8, .8)
    return mesh


def station():
    """The filling station on the pass: canopy with its lit fascia, two pumps, a kiosk and the price mast."""
    rng = np.random.default_rng(118)
    mesh = Mesh()
    mesh.box("concrete", (0., -.42, 0.), (15., .9, 10.), rng=rng)
    top = 4.5
    mesh.box("white", (-1.5, top+.35, -1.2), (11., .7, 6.6), skip=((1, -1),))
    mesh.box("plaster", (-1.5, top, -1.2), (11., .03, 6.6))
    for x, z, n, w in ((-1.5, -4.51, -Z, 2.1), (4.01, -1.2, X, 2.1), (-7.01, -1.2, -X, 2.1)):
        picture(mesh, "oil", (x, top+.35, z), w*1.0, .68, normal=n, material="signlit")
    mesh.box("vermilion", (-1.5, top+.02, -4.52), (11.04, .10, .04))
    for x in (-4.6, 1.6):
        mesh.box("white", (x, top/2, -1.2), (.34, top, .34))
        mesh.box("concrete", (x, .13, -1.2), (2.6, .22, 1.0), rng=rng)
        for dx in (-.75, .75):
            mesh.box("white", (x+dx, .95, -1.2), (.62, 1.45, .46))
            mesh.box("vermilion", (x+dx, 1.72, -1.2), (.66, .16, .50))
            mesh.box("cold", (x+dx, 1.38, -1.438), (.42, .20, .012))
            mesh.box("cold", (x+dx, 1.38, -.962), (.42, .20, .012))
            mesh.box("black", (x+dx+.34, 1.05, -1.2), (.06, .26, .12))
            pts = [np.array((x+dx+.37, 1.0, -1.2)), np.array((x+dx+.52, .42, -1.2)), np.array((x+dx+.42, .30, -1.28)), np.array((x+dx+.34, .55, -1.3))]
            for a, b in zip(pts[:-1], pts[1:]):
                mesh.log("rubber", a, b, .02, 6, ends=False)
    for x in (-5., -1.5, 2.):
        for z in (-2.9, .5):
            mesh.box("light_white", (x, top-.03, z), (1.3, .01, .5), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    # The kiosk behind, its windows lit.
    mesh.box("plaster", (-1.5, 1.6, 4.0), (8.4, 3.2, 2.0), rng=rng)
    mesh.box("steel", (-1.5, 3.28, 3.8), (8.9, .16, 2.9))
    for x in (-4.2, -2.4, .9, 2.0):
        lattice(mesh, (x, 1.45, 2.97), 1.6 if x < 0 else .95, 1.7, glass="warm", bars=2, rails=1, wood="steel")
    lattice(mesh, (-.75, 1.15, 2.97), 1.2, 2.2, glass="warm", bars=2, rails=1, wood="steel")
    # Price mast at the roadside.
    lathe(mesh, "steel", (6.3, 0., -4.1), [(.09, 0.), (.07, 6.6), (0., 6.62)], sides=12)
    for s, n in ((-1, -X), (1, X)):
        picture(mesh, "oil", (6.3+s*.14, 6.0, -4.1), 1.9, .64, normal=n, material="signlit")
        picture(mesh, "price", (6.3+s*.14, 4.75, -4.1), 1.15, 1.72, normal=n, material="signlit")
    mesh.box("white", (6.3, 6.0, -4.1), (.26, .70, 1.96), skip=())
    mesh.box("black", (6.3, 4.75, -4.1), (.26, 1.78, 1.21))
    for x in (-6.6, 5.0):
        for z in (2.2,):
            tyre(mesh, (x, .12, z), Y, radius=.31, rim="black")
            tyre(mesh, (x, .32, z), Y, radius=.31, rim="black")
            tyre(mesh, (x, .52, z), Y, radius=.31, rim="black")
    return mesh


# ---------------------------------------------------------------- shrine and village

def torii():
    """A vermilion gate 4 m wide with its curved double lintel, black feet and the shrine's name."""
    mesh = Mesh()
    for s in (-1, 1):
        lathe(mesh, "vermilion", (s*2.0, 0., 0.), [(.19, -.8), (.19, .4), (.165, 4.3), (0., 4.3)], sides=16)
        lathe(mesh, "black", (s*2.0, -.8, 0.), [(.235, 0.), (.235, 1.35), (.20, 1.40)], sides=16)
    mesh.box("vermilion", (0., 3.45, 0.), (5.0, .30, .17))
    for s in (-1, 1):
        mesh.box("vermilion", (s*2.32, 3.45, 0.), (.10, .20, .26))
    xs = np.linspace(-3.05, 3.05, 15)

    def beam(material, base, tall, deep, spread):
        rings = [[(x*spread, base+.30*(abs(x)/3.05)**2.4+y, z) for y, z in
                  ((0., -deep), (tall, -deep*1.15), (tall, deep*1.15), (0., deep))] for x in xs]
        for a, b in zip(rings[:-1], rings[1:]):
            for i in range(4):
                j = (i+1) % 4
                mesh.quad(material, [b[i], a[i], a[j], b[j]], grain=X)
        mesh.quad(material, rings[0][::-1])
        mesh.quad(material, rings[-1])
    beam("vermilion", 4.18, .24, .13, .94)
    beam("black", 4.42, .20, .22, 1.02)
    mesh.box("vermilion", (0., 3.83, 0.), (.16, .72, .13))
    mesh.box("darkwood", (0., 3.90, -.12), (.46, .82, .05))
    picture(mesh, "shrine", (0., 3.90, -.147), .38, .74)
    # The straw rope with its paper strips.
    pts = [np.array((x, 3.18-.34*(1-(x/1.85)**2), -.10)) for x in np.linspace(-1.85, 1.85, 13)]
    for k, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
        mesh.log("rope", a, b, .05+.035*(1-abs(k-5.5)/6), 8, ends=False)
    for x in (-1.1, -.37, .37, 1.1):
        y = 3.12-.34*(1-(x/1.85)**2)
        for k in range(3):
            mesh.box("white", (x+.05*(k % 2), y-.10-k*.13, -.11), (.10, .14, .006))
    return mesh


def lantern():
    """A stone lantern 1.9 m high with a flame behind its windows."""
    mesh = Mesh()
    lathe(mesh, "granite", (0., -.3, 0.), [(.42, 0.), (.42, .42), (.34, .50), (.17, .56), (.15, 1.05), (.19, 1.10), (.15, 1.16),
                                         (.16, 1.42), (.33, 1.52), (.33, 1.60), (.20, 1.61)], sides=6, smooth=False)
    for s in range(4):
        t = pi/4+s*pi/2
        mesh.box("granite", (.18*cos(t), 1.47, .18*sin(t)), (.08, .34, .08))
    mesh.box("paper", (0., 1.47, 0.), (.21, .32, .21))
    mesh.box("light_warm", (0., 1.60, -.34), (.12, .01, .08), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    lathe(mesh, "granite", (0., 1.62, 0.), [(.30, 0.), (.47, .03), (.45, .10), (.17, .27), (.07, .30), (.11, .37), (.10, .45), (0., .54)],
          sides=6, smooth=False)
    return mesh


def shrine():
    """A small wayside shrine on a stone plinth: steps, a deep tiled roof, rope, offering box and lit lattice doors."""
    rng = np.random.default_rng(801)
    mesh = Mesh()
    mesh.box("granite", (0., -.30, .3), (5.0, 1.8, 5.0), rng=rng)
    for k in range(4):
        mesh.box("granite", (0., .60-.3*k-.45, -2.35-.32*k), (2.4, .9, .34), rng=rng)
    floor = .6
    hx, hz = 1.5, 1.4
    mesh.box("darkwood", (0., floor+.28, .4), (2*hx+.9, .12, 2*hz+1.1), grain=0, rng=rng)
    for x in (-hx, hx):
        for z in (-hz+.4, hz+.4):
            mesh.box("darkwood", (x, floor+1.35, z), (.17, 2.6, .17), grain=1, rng=rng)
    for s in (-1, 1):
        mesh.box("darkwood", (s*hx, floor+1.6, .4), (.06, 2.7, 2*hz), grain=1, rng=rng)
        lattice(mesh, (s*.72, floor+1.32, -hz+.42), 1.3, 1.9, glass="paper", bars=7, rails=6)
    mesh.box("darkwood", (0., floor+1.6, hz+.4), (2*hx, 2.7, .06), grain=1, rng=rng)
    roof = Mesh()
    tiled_roof(roof, hx, hz, floor+2.9, 1.0, rng, over=.8, sides=.75)
    mesh.extend(roof, offset=(0., 0., .4))
    mesh.box("wood", (0., floor+.55, -1.45), (.9, .5, .45), rng=rng)
    for k in range(6):
        mesh.box("wood", (-.36+.145*k, floor+.82, -1.45), (.05, .04, .45), rng=rng)
    pts = [np.array((x, floor+2.42-.22*(1-(x/1.5)**2), -1.12)) for x in np.linspace(-1.5, 1.5, 9)]
    for a, b in zip(pts[:-1], pts[1:]):
        mesh.log("rope", a, b, .055, 8, ends=False)
    mesh.log("rope", (0., floor+2.2, -1.35), (0., floor+1.0, -1.35), .03, 8)
    mesh.box("light_warm", (0., floor+2.45, -1.25), (.4, .01, .4), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    return mesh


def house(seed, half_x, half_z, lit, floors=2):
    """A village house: dark boards below, plaster above, sliding lattices, tiled pent roof and gable."""
    rng = np.random.default_rng(seed)
    mesh = Mesh()
    eave = 2.75*floors+.25
    mesh.box("granite", (0., -DEEP/2+.10, 0.), (2*half_x+.1, DEEP+.3, 2*half_z+.1), rng=rng)
    mesh.box("plaster", (0., eave/2+.1, 0.), (2*half_x, eave-.2, 2*half_z), rng=rng)
    for z, s in ((-half_z, -1), (half_z, 1)):
        mesh.box("darkwood", (0., .85, z+s*.02), (2*half_x+.06, 1.2, .05), grain=1, rng=rng)
    for x, s in ((-half_x, -1), (half_x, 1)):
        mesh.box("darkwood", (x+s*.02, .85, 0.), (.05, 1.2, 2*half_z+.06), grain=1, rng=rng)
        for z in (-half_z, 0., half_z):
            mesh.box("darkwood", (x+s*.03, eave/2+.1, z), (.10, eave-.2, .16), grain=1, rng=rng)
    count = int(half_x*2//1.9)
    for k in range(count):
        x = (k-(count-1)/2)*2*half_x/count
        mesh.box("darkwood", (x+half_x/count, eave/2+.1, -half_z-.03), (.14, eave-.2, .10), grain=1, rng=rng)
        lattice(mesh, (x, 1.25, -half_z-.05), 1.45, 1.95, glass="paper" if k in lit else "pane", bars=5, rails=5)
        if floors > 1:
            lattice(mesh, (x, 4.15, -half_z-.03), 1.35, 1.15, glass="paper" if k+10 in lit else "pane", bars=7, rails=2)
    mesh.box("darkwood", (-half_x, eave/2+.1, -half_z-.03), (.14, eave-.2, .10), grain=1, rng=rng)
    # The pent roof over the ground floor's front.
    if floors > 1:
        q = [(half_x+.4, 2.55, -half_z-1.1), (-half_x-.4, 2.55, -half_z-1.1), (-half_x-.4, 3.05, -half_z), (half_x+.4, 3.05, -half_z)]
        mesh.quad("tiles", q, grain=X)
        mesh.quad("darkwood", [(p[0], p[1]-.10, p[2]) for p in q[::-1]], grain=X)
        mesh.box("darkwood", (0., 2.52, -half_z-1.1), (2*half_x+.8, .12, .05), rng=rng)
        for x in np.arange(-half_x-.3, half_x+.35, .30):
            mesh.log("tiles", (x, 3.07, -half_z), (x, 2.57, -half_z-1.1), .05, 5, ends=False)
    tiled_roof(mesh, half_x, half_z, eave, half_z*.52, rng)
    if any(k < 10 for k in lit):
        mesh.box("light_warm", (0., 2.45, -half_z-.5), (1.4, .01, .4), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    return mesh


def tofu():
    """The tofu shop, the only lit front in the village: steam box, water basins, crates and a cloth over the door."""
    rng = np.random.default_rng(4)
    mesh = house(5, 3.8, 3.6, {11})
    front = -3.6
    # Cut open optically: a lit room's picture in front of the lattices, framed as a shop window.
    mesh.box("warm", (.55, 1.32, front-.10), (5.6, 2.15, .04), skip=((2, 1),))
    for x in (-2.25, -.85, .55, 1.95, 3.35):
        mesh.box("wood", (x, 1.32, front-.13), (.07, 2.2, .07), grain=1, rng=rng)
    mesh.box("wood", (.55, .72, front-.13), (5.6, .06, .07), rng=rng)
    # Dark shapes against the light: a counter with pressing boxes and the boiler.
    mesh.box("steel", (1.3, .50, front-.40), (3.6, .78, .52))
    for k in range(5):
        mesh.box("wood", (.0+.62*k, 1.0, front-.40), (.50, .20, .42), rng=rng)
        mesh.box("white", (.0+.62*k, 1.13, front-.40), (.42, .08, .34))
    lathe(mesh, "steel", (2.75, .0, front-.62), [(.26, 0.), (.28, .82), (.24, .88), (.05, .98), (0., .98)], sides=16)
    picture(mesh, "tofu", (.2, 3.42, front-1.12), 5.4, .95)
    mesh.box("wood", (.2, 3.42, front-1.06), (5.6, 1.05, .08), rng=rng)
    picture(mesh, "noren", (-.15, 2.18, front-.24), 2.7, .60)
    mesh.log("wood", (-1.6, 2.50, front-.22), (1.3, 2.50, front-.22), .02, 8)
    for k in range(4):
        mesh.box("cream", (-3.2, .16+.27*k, front-.55), (.62, .24, .44))
        mesh.box("black", (-3.2, .16+.27*k, front-.774), (.18, .06, .01))
    mesh.box("light_warm", (.55, 2.42, front-.75), (3.8, .01, .5), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    return mesh


def banner(name):
    """A tall cloth banner on a pole."""
    mesh = Mesh()
    lathe(mesh, "white", (0., -.2, 0.), [(.018, 0.), (.016, 3.0), (0., 3.02)], sides=6)
    mesh.log("white", (0., 2.72, 0.), (-.62, 2.72, 0.), .012, 6)
    picture(mesh, name, (-.32, 1.75, -.004), .58, 1.9)
    picture(mesh, name, (-.32, 1.75, .004), .58, 1.9, normal=Z)
    return mesh


# ---------------------------------------------------------------- people and cars

def person(mesh, x, z, turn, clothes, pose, rng):
    """One spectator about 1.7 m tall. pose: "stand", "cheer", "torch" or "phone"."""
    top, trousers = clothes
    size = rng.uniform(.94, 1.05)
    c, s = cos(turn), sin(turn)

    def at(px, py, pz):
        return np.array((x+size*(px*c+pz*s), size*py, z+size*(pz*c-px*s)))

    def limb(material, a, b, r0, r1):
        a, b = at(*a), at(*b)
        axis = b-a
        length = np.linalg.norm(axis)
        lathe(mesh, material, a, [(0., -r0*.5), (r0*.8, -r0*.2), (r0, .12*length), (r1, .9*length), (r1*.7, length+r1*.3), (0., length+r1*.5)],
              axis=axis, sides=8)
    spread = rng.uniform(.09, .14)
    for side in (-1, 1):
        limb(trousers, (side*spread, .09, rng.uniform(-.05, .05)), (side*.09, .88, 0.), .062, .085)
        mesh.box("black", at(side*spread, .045, -.05), (.10*size, .09*size, .26*size), np.stack(((c, 0, -s), Y, (s, 0, c))))
    body = [(.0, .82), (.155, .84), (.165, .95), (.175, 1.12), (.205, 1.32), (.17, 1.42), (.065, 1.47), (.055, 1.53), (0., 1.53)]
    lathe(mesh, top, at(0., 0., 0.), [(r*size, y*size) for r, y in body], sides=12)
    mesh.blob("skin", at(0., 1.62, -.01), .105*size, (.88, 1.12, .98), jitter=0.)
    mesh.blob("hair", at(0., 1.67, .025), .118*size, (.92, .95, .98), rng=rng, jitter=.06)
    hands = {"stand": ((-.25, .86, -.05), (.25, .86, -.05)), "cheer": ((-.36, 1.86, -.10), (.33, 1.92, -.06)),
             "torch": ((-.25, .88, -.06), (.17, 1.15, -.42)), "phone": ((-.07, 1.52, -.36), (.07, 1.52, -.36))}[pose]
    for side, hand in zip((-1, 1), hands):
        shoulder = np.array((side*.20, 1.38, 0.))
        middle = .5*(shoulder+np.array(hand))+np.array((side*.08, -.06, .05))
        limb(top, shoulder, middle, .055, .045)
        limb("skin" if rng.random() < .5 else top, middle, hand, .042, .034)
        mesh.blob("skin", at(*hand), .045*size, jitter=0.)
    if pose == "torch":
        a, b = at(.17, 1.15, -.44), at(.17, 1.13, -.62)
        mesh.log("black", a, b, .022, 8)
        lathe(mesh, "cold", b, [(.034, 0.), (.030, .012), (0., .014)], axis=b-a, sides=10)
    if pose == "phone":
        mesh.box("black", at(0., 1.55, -.39), (.16*size, .085*size, .012))
        mesh.box("cold", at(0., 1.55, -.382), (.14*size, .07*size, .006), np.stack(((c, 0, -s), Y, (s, 0, c))))


def crowd(seed, count):
    """A knot of spectators behind the rail, all facing the road."""
    rng = np.random.default_rng(seed)
    mesh = Mesh()
    colours = ("red", "cream", "navy", "white", "green", "black", "denim")
    for k in range(count):
        clothes = colours[rng.integers(len(colours))], ("denim", "black", "navy")[rng.integers(3)]
        person(mesh, (k-(count-1)/2)*.78+rng.uniform(-.14, .14), .55*(k % 2)+rng.uniform(-.08, .08), rng.uniform(-.45, .45), clothes,
               ("stand", "cheer", "torch", "phone", "cheer")[(k+seed) % 5], rng)
    return mesh


def coupe(paint, second="black"):
    """A light two-door hatchback of the eighties, our own shape: wedge nose, upright cabin, two-tone sills.

    4.2 m long along x with the nose at +x, the wheels on the ground."""
    mesh = Mesh()
    # x, half width at the sill, at the belt line, height of the sill, belt line and bonnet or boot, half width on top.
    hull = [(-2.10, .66, .70, .36, .70, .74, .58), (-2.04, .74, .78, .27, .80, .87, .66), (-1.70, .79, .815, .24, .83, .92, .70),
            (-1.25, .80, .825, .23, .84, .92, .72), (-.60, .80, .83, .22, .84, .90, .73), (.30, .80, .83, .22, .82, .87, .73),
            (.80, .80, .825, .22, .80, .86, .72), (1.40, .795, .815, .23, .74, .79, .70), (1.85, .77, .79, .25, .66, .70, .67),
            (2.06, .71, .74, .29, .58, .62, .62), (2.12, .64, .67, .36, .52, .54, .56)]
    rings, sills = [], []
    for x, sill, belt, low, line, top, upper in hull:
        mid = low+.42*(line-low)
        half = [(x, mid, belt), (x, line-.03, belt), (x, line, belt-.03), (x, top-.01, upper), (x, top+.015, upper*.5)]
        rings.append([(a, b, c) for a, b, c in half]+[(x, top+.02, 0.)]+[(a, b, -c) for a, b, c in half[::-1]])
        sills.append(((x, low, sill), (x, mid, belt)))
    loft(mesh, paint, rings)
    for side in (-1, 1):
        strip = [[(a, b, side*c) for a, b, c in pair] for pair in sills]
        loft(mesh, second, strip if side > 0 else [p[::-1] for p in strip])
    mesh.quad("black", [(-2.0, .24, .74), (-2.0, .24, -.74), (2.0, .27, -.70), (2.0, .27, .70)])
    for end, ring, low, material in ((-1, rings[0], sills[0], second), (1, rings[-1], sills[-1], second)):
        lower = [np.array(low[0]), np.array(low[0])*[1, 1, -1]]
        points = [*map(np.array, ring), lower[1], lower[0]]
        mesh.quad(material, points if end < 0 else points[::-1], grain=Z)
    # Glasshouse: dark panes under a painted roof on slim pillars.
    base = [(-1.80, .915, .66), (-1.05, .92, .72), (.10, .885, .725), (.82, .87, .69)]
    roof = [(-1.02, 1.315, .53), (-.72, 1.335, .555), (-.10, 1.335, .555), (.18, 1.305, .54)]
    for (a, b), (c, d) in (((0, 1), (0, 1)), ((1, 2), (1, 2)), ((2, 3), (2, 3))):
        for side in (-1, 1):
            q = [np.array(base[a])*[1, 1, side], np.array(base[b])*[1, 1, side], np.array(roof[d])*[1, 1, side], np.array(roof[c])*[1, 1, side]]
            mesh.quad("pane", q if side > 0 else q[::-1], grain=X)
    for i, front in ((0, False), (3, True)):
        b, r = np.array(base[i]), np.array(roof[i])
        m = np.array([1, 1, -1])
        q = [b*m, b, r, r*m]
        mesh.quad("pane", q[::-1] if front else q, grain=Z)
    m = np.array([1, 1, -1])
    lift = np.array((0., .018, 0.))
    rows = [[np.array(r), np.array(r)*[1, 1, .5]+lift, np.array(r)*[1, 1, -.5]+lift, np.array(r)*m] for r in roof]
    loft(mesh, paint, rows)
    for side in (-1, 1):
        s = np.array([1, 1, side])
        for i in range(4):
            mesh.beam(paint, np.array(base[i])*s, np.array(roof[i])*s, .055, .05, up=(0., 0., 1.))
        for a, b in zip(roof[:-1], roof[1:]):
            mesh.beam(paint, np.array(a)*s, np.array(b)*s, .05, .05)
        # Wheel arches, wheels, mirrors, side lamps, a rubbing strip and door cuts.
        for x in (-1.22, 1.28):
            tyre(mesh, (x, .295, side*.765), (0., 0., side), radius=.295, width=.19, rim="white" if paint != "white" else "black")
            arch = [np.array((x+.355*cos(t), .295+.355*sin(t), side*.838)) for t in np.linspace(-.10, pi+.10, 13)]
            disc = [np.array((x, .29, side*.836))]
            for a, b in zip(arch[:-1], arch[1:]):
                mesh.face("black", [disc[0], a, b] if side > 0 else [disc[0], b, a], [(0, 0), (1, 0), (1, 1)])
                mesh.beam(paint, a, b, .03, .035, up=(0., 0., 1.))
        mesh.box(paint, (.62, .98, side*.80), (.10, .11, .17))
        mesh.box("black", (.0, .60, side*.838), (2.1, .045, .02))
        for x in (-.62, .52):
            mesh.box("black", (x, .66, side*.832), (.012, .40, .012))
        mesh.box("steel", (-.45, .78, side*.838), (.16, .03, .02))
        # Lamps: covers of the pop-ups flush in the bonnet, indicators and tail lamps.
        mesh.box("reflector", (2.06, .45, side*.60), (.08, .07, .16))
        mesh.box("tail", (-2.075, .68, side*.52), (.05, .13, .30))
        mesh.box("cold", (2.075, .45, side*.40), (.06, .06, .16))
    mesh.box("black", (-2.09, .68, 0.), (.03, .13, .70))
    picture(mesh, "plate", (-2.145, .47, 0.), .33, .165, normal=-X)
    picture(mesh, "plate", (2.150, .38, 0.), .33, .165, normal=X)
    mesh.box(second, (-2.08, .43, 0.), (.12, .20, 1.40))
    mesh.box(second, (2.08, .36, 0.), (.12, .18, 1.32))
    mesh.box(paint, (-1.98, .985, 0.), (.22, .025, 1.30))
    for side in (-1, 1):
        mesh.box(paint, (-1.96, .935, side*.58), (.16, .10, .03))
    mesh.log("steel", (-2.02, .235, -.42), (-2.20, .235, -.42), .035, 10)
    return mesh


# ---------------------------------------------------------------- timing gates

def gatepost():
    """A steel sign mast 5.6 m high with its flange and concrete foot."""
    mesh = Mesh()
    mesh.box("concrete", (0., -.30, 0.), (.62, .80, .62))
    lathe(mesh, "white", (0., .1, 0.), [(.24, 0.), (.24, .03), (.13, .04), (.115, 5.9), (0., 5.93)], sides=16)
    for k in range(6):
        t = k*pi/3
        mesh.log("steel", (.19*cos(t), .10, .19*sin(t)), (.19*cos(t), .18, .19*sin(t)), .018, 6)
    for k in range(6):
        lathe(mesh, "reflector" if k % 2 else "black", (0., .55+.2*k, 0.), [(.135, 0.), (.134, .2)], sides=16)
    return mesh


def gatespan():
    """A lattice girder 20 m long at 5.6 m, carrying the board, the start lamps' housing and four downlights."""
    mesh = Mesh()
    for y in (5.55, 6.45):
        for z in (-.30, .30):
            mesh.log("white", (-10., y, z), (10., y, z), .055, 8)
    for k in range(20):
        x = -10.+k
        for z in (-.30, .30):
            a, b = ((x, 5.55, z), (x+1., 6.45, z)) if k % 2 else ((x, 6.45, z), (x+1., 5.55, z))
            mesh.log("white", a, b, .028, 6, ends=False)
        for y in (5.55, 6.45):
            mesh.log("white", (x, y, -.30), (x, y, .30), .028, 6, ends=False)
    for x in (-7., -2.4, 2.4, 7.):
        mesh.log("steel", (x, 6.45, -.3), (x, 6.35, -1.5), .025, 6)
        mesh.box("steel", (x, 6.33, -1.55), (.34, .10, .24))
        mesh.box("light_white", (x, 6.275, -1.55), (.28, .01, .18), skip=((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)))
    # songtown paints the caption 1.08 m in front of the middle and sets AC's six start lamps .75 m in front of it.
    mesh.box("white", (0., 7.45, -1.02), (10.5, 1.80, .10))
    for x in (-4., 0., 4.):
        for y in (6.45, 7.9):
            mesh.log("white", (x, 6.45, -.30), (x, y+.3, -.97), .03, 6)
    mesh.box("black", (0., 6.12, -.52), (4.7, .62, .40))
    return mesh


MODELS = {
    "rail": lambda: rail(4.), "raillong": lambda: rail(8.), "wall": lambda: wall(4.), "walllong": lambda: wall(8.),
    "frame": lambda: frame(4.), "framelong": lambda: frame(8.),
    "mirror": mirror, "right": lambda: board("right"), "left": lambda: board("left"),
    "bend": lambda: board("bend", .66, .66, 1.7), "limit": lambda: board("limit", .62, .62, 1.7),
    "pass": lambda: board("pass", 3.6, 1.48, 1.5, posts=2), "rest": lambda: board("rest", 1.0, 1.0, 1.6),
    "pole": pole, "drinks": drinks, "garage": garage, "station": station,
    "torii": torii, "lantern": lantern, "shrine": shrine,
    "housea": lambda: house(11, 5.0, 3.6, set()), "houseb": lambda: house(12, 4.0, 3.9, {12}),
    "housec": lambda: house(13, 4.6, 3.4, {1}, floors=1), "tofu": tofu,
    "oden": lambda: banner("oden"), "soba": lambda: banner("soba"),
    "crowda": lambda: crowd(1, 6), "crowdb": lambda: crowd(2, 5), "crowdc": lambda: crowd(3, 4),
    "coupea": lambda: coupe("white", "steel"), "coupeb": lambda: coupe("red"), "coupec": lambda: coupe("navy", "steel"),
    "couped": lambda: coupe("cream", "green"),
    "gatepost": gatepost, "gatespan": gatespan,
}


def dress():
    """Colour the preview's materials, with the painted sheet on the signs. AC draws a face from its front only, so every
    face seen from behind shines magenta here."""
    import bpy
    sheet = bpy.data.images.load(str(ROOT/"assets/music/touge_signs.jpg"))
    for material in bpy.data.materials:
        tree = material.node_tree
        shader = tree.nodes["Principled BSDF"]
        if material.name.startswith("sign"):
            image = tree.nodes.new("ShaderNodeTexImage")
            image.image = sheet
            tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])
        elif material.name in ("warm", "cold", "paper") or material.name.startswith("light_"):
            shader.inputs["Emission Color"].default_value = (*COLOURS[material.name], 1.)
            shader.inputs["Emission Strength"].default_value = 1.2
        nodes = tree.nodes
        side, alarm, mix = (nodes.new("ShaderNode"+kind) for kind in ("NewGeometry", "Emission", "MixShader"))
        alarm.inputs["Color"].default_value = (1., 0., 1., 1.)
        output = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
        tree.links.new(side.outputs["Backfacing"], mix.inputs[0])
        tree.links.new(shader.outputs[0], mix.inputs[1])
        tree.links.new(alarm.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], output.inputs["Surface"])


def main():
    from build_alpine_pit import preview, reset
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    palette = kit.colours()
    kit.colours = lambda: {**palette, **COLOURS}
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        folder.mkdir(parents=True, exist_ok=True)
        for name in args[args.index("--preview")+2:] or MODELS:
            reset()
            mesh = MODELS[name]()
            p = np.concatenate([f[0] for faces in mesh.parts.values() for f in faces])
            low, high = p.min(axis=0), p.max(axis=0)
            low[1] = max(low[1], 0.)
            size = max(1.2, np.linalg.norm(high-low))
            middle = .5*(low+high)
            objs = kit.objects(mesh, name)
            dress()
            preview(objs, folder/(name+".png"), middle+np.array((-.55, .30, -1.))*size*1.15, middle)
            print(name, mesh.count(), flush=True)
        return
    reset()
    objs = []
    for name, build in MODELS.items():
        mesh = build()
        objs += kit.objects(mesh, name)
        print(f"{name}: {mesh.count()} corners", flush=True)
    kit.export(ROOT/"assets/music/touge.glb", objs)


if __name__ == "__main__":
    main()
