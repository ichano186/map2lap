"""Build Norway's models: blender -b -P tools/data/music/build_norway.py [-- [--preview DIR] [models ...]]

All go into assets/music/norway.glb as objects named "<model> <material>", in glTF axes and metres. songnorwayside places
them, songnorwaykit maps the material names to photos and colours.

- Along the road, x along it: rail and raillong (4 and 8 m of steel guardrail), parapet (4 m on a bridge), bank (8 m of
  ploughed snow, its steep side to -z), stake, lamppost.
- Fishing village: fronts face -z, y = 0 is the ground or the quay. What stands over the water has piles below 0.
- Afloat: y = 0 is the waterline, x points to the bow.

Without --preview every model is written. With it, only the named models are rendered: a face that AC would leave out
shines magenta."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402
from alpine_kit import Mesh, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
X, Y, Z = np.eye(3)
LEAN = .42              # A wall steep enough for an icefall still leans back this much.


# ---------------------------------------------------------------- shapes

def loft(mesh, material, rings, caps=True, smooth=True, around=None):
    """Cover rows of closed rings (rows, corners, 3) whichever way they turn, with flat ends."""
    rings = np.asarray(rings, float)
    middle = rings.mean(axis=1)
    step = middle[-1]-middle[0]
    area = sum(np.cross(rings[0, i]-middle[0], rings[0, (i+1) % rings.shape[1]]-middle[0]) for i in range(rings.shape[1]))
    turn = area @ step < 0
    if around is None:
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
        for ring, last in ((rings[0], False), (rings[-1], True)):
            flat = ring if last != turn else ring[::-1]
            mesh.quad(material, flat, grain=unit(flat[1]-flat[0]))


def rod(mesh, material, a, b, radius, sides=8):
    """A thin round bar."""
    mesh.log(material, a, b, radius, sides)


def ball(mesh, material, centre, radii, rows=7, sides=12, rough=0., rng=None, cap=None, line=.35):
    """An ellipsoid, lumpy by rough. cap: the material of its faces that look up by more than line."""
    c, r = np.asarray(centre, float), np.asarray(radii, float)
    v, u = np.linspace(-.5*pi, .5*pi, rows+1), np.linspace(0., tau, sides+1)
    p = np.stack([np.outer(np.cos(v), np.cos(u)), np.repeat(np.sin(v)[:, None], sides+1, axis=1), -np.outer(np.cos(v), np.sin(u))], axis=2)
    if rough:
        bump = 1.+rough*rng.normal(size=(rows+1, sides+1))
        bump[:, -1], bump[0], bump[-1] = bump[:, 0], 1., 1.
        p = p*bump[..., None]
    q = c+p*r
    for j in range(rows):
        for i in range(sides):
            corners = [q[j, i], q[j, i+1], q[j+1, i+1], q[j+1, i]]
            if j == 0:
                corners = corners[1:] if np.allclose(corners[0], corners[1]) else corners
            elif j == rows-1:
                corners = corners[:3]
            n = unit(np.cross(corners[1]-corners[0], corners[2]-corners[0]))
            key = cap if cap and n[1] > line else material
            mesh.face(key, corners, [(a[0]+.3*a[2], a[1]+a[2]) if key == material else (a[0], a[2]) for a in corners], rough < .02)


def blanket(mesh, outline, z0, z1, rng, thick=.24, rows=7, rough=.05):
    """Snow over a roof. outline: the roof's upper side as (x, y) from eave to eave. It bulges over the edges."""
    p = np.asarray(outline, float)
    fine = [p[0]]
    for a, b in zip(p, p[1:]):
        fine += [a+(b-a)*t for t in np.linspace(0., 1., 6)[1:]]
    p = np.array(fine)
    slope = np.gradient(p, axis=0)
    out = np.column_stack((-slope[:, 1], slope[:, 0]))
    out /= np.linalg.norm(out, axis=1)[:, None]
    out *= np.sign(out[:, 1])[:, None]
    share = np.linspace(0., 1., len(p))
    body = np.minimum(1., 5.*np.minimum(share, 1.-share)+.35)[:, None]
    rings = []
    for k, z in enumerate(np.linspace(z0, z1, rows)):
        high = thick*body*(1.+rough*4.*rng.normal(size=(len(p), 1)))*(.55 if k in (0, rows-1) else 1.)
        upper, lower = p+out*high, p-out*.01
        ring = np.concatenate((upper, lower[::-1]))
        rings.append(np.column_stack((ring, np.full(len(ring), z))))
    loft(mesh, "snow", rings)


def cushion(mesh, centre, size, rng, high=.18):
    """Snow lying on something flat: a low lumpy pillow."""
    x, y, z = centre
    a = np.linspace(0., tau, 15)[:-1]
    grow = 1.+.06*rng.normal(size=14)
    def ring(share, up):
        # A rounded rectangle rather than an ellipse.
        c, s = np.cos(a), np.sin(a)
        k = share/np.maximum(abs(c), abs(s))**.75*grow
        return np.column_stack((x+.5*size[0]*k*c, np.full(14, y+up), z-.5*size[1]*k*s))
    loft(mesh, "snow", [ring(1., 0.), ring(1.02, .45*high), ring(.86, .9*high), ring(.5, high)])


def window(mesh, centre, normal, wide=.9, high=1.15, trim="white", glass="window"):
    """A lit window with its white frame and glazing bars."""
    n = unit(normal)
    axes = np.stack((np.cross(Y, n), Y, n))
    c = np.asarray(centre, float)
    mesh.box(glass, c+.015*n, (wide, high, .03), axes, skip=((2, -1),))
    for s in (-1, 1):
        mesh.box(trim, c+s*(wide/2+.05)*axes[0]+.04*n, (.11, high+.21, .08), axes)
        mesh.box(trim, c+s*(high/2+.05)*Y+.045*n, (wide+.24, .11, .09), axes)
    mesh.box(trim, c+.035*n, (.045, high, .05), axes, skip=((2, -1),))
    mesh.box(trim, c+.12*high*Y+.035*n, (wide, .04, .05), axes, skip=((2, -1),))


def door(mesh, foot, normal, colour="green", wide=1., high=2.05):
    """A boarded door in a white frame above a stone step."""
    n = unit(normal)
    axes = np.stack((np.cross(Y, n), Y, n))
    c = np.asarray(foot, float)
    mesh.box(colour, c+(high/2)*Y+.03*n, (wide, high, .06), axes, grain=1, skip=((2, -1),))
    for s in (-1, 1):
        mesh.box("white", c+s*(wide/2+.06)*axes[0]+(high/2+.05)*Y+.05*n, (.12, high+.1, .1), axes, skip=((2, -1),))
    mesh.box("white", c+(high+.1)*Y+.055*n, (wide+.28, .13, .11), axes)
    mesh.box("timber", c+.45*n-.08*Y, (wide+.5, .14, .9), axes)
    mesh.box("steel", c+.4*wide*axes[0]+1.02*Y+.08*n, (.03, .14, .05), axes)


def house(rng, wide, deep, wall, rise, colour, *, trim="white", stilts=0., chimney=True, front=2, side=2, entry=0.,
          loft_window=True, floor=0., foot="stone", panes="window", snow=.26):
    """A clapboard house whose gable looks to -z. stilts: metres of piles under it, else it stands on a low wall."""
    m = Mesh()
    a, b = wide/2, deep/2
    low, top, ridge = floor+.35, floor+.35+wall, floor+.35+wall+rise
    over, eave = .45, .42
    pitch = rise/a
    for s in (-1, 1):
        m.quad(colour, [(s*a, low, s*b), (s*a, low, -s*b), (s*a, top, -s*b), (s*a, top, s*b)], offset=rng.uniform(0., 9., 2), grain=Z)
        gable = [(s*a, low, s*b), (s*a, top, s*b), (0., ridge, s*b), (-s*a, top, s*b), (-s*a, low, s*b)]
        q = np.array(gable, float)
        n = np.cross(q[1]-q[0], q[3]-q[0])
        m.quad(colour, q if n[2]*s > 0 else q[::-1], offset=rng.uniform(0., 9., 2), grain=X)
        for t in (-1, 1):
            m.box(trim, (s*(a+.01), (low+top)/2, t*(b+.01)), (.15, top-low, .15), grain=1)
            # Barge boards along both verges.
            m.beam(trim, (-s*.10, ridge+.03+.10*pitch, t*(b+over-.03)), (s*(a+eave), top-eave*pitch+.03, t*(b+over-.03)), .05, .24)
    # The roof's boards, then its snow.
    for s in (-1, 1):
        q = [(0., ridge+.02, -b-over), (0., ridge+.02, b+over), (s*(a+eave), top-eave*pitch+.02, b+over), (s*(a+eave), top-eave*pitch+.02, -b-over)]
        q = np.array(q)
        up = np.cross(q[1]-q[0], q[2]-q[0])[1] > 0
        m.quad("slate", (q if up else q[::-1])+.09*Y, grain=Z)
        m.quad("timber", q[::-1] if up else q, grain=Z)
        m.box("timber", (s*(a+eave), top-eave*pitch+.05, 0.), (.05, .16, deep+2*over), grain=2)
    blanket(m, [(-a-eave-.04, top-eave*pitch+.12), (0., ridge+.12), (a+eave+.04, top-eave*pitch+.12)], -b-over-.03, b+over+.03, rng, snow)
    if chimney:
        c = np.array((.28*wide, 0., .18*deep))
        base = ridge-.28*wide*pitch
        m.box("stone", c+(base+.55)*Y, (.62, 1.7, .62), rng=rng)
        m.box("stone", c+(base+1.43)*Y, (.78, .12, .78), rng=rng)
        cushion(m, c+(base+1.5)*Y, (.7, .7), rng, .14)
    # Windows: the gable beside the door, both long walls, and one under the ridge.
    sill = low+.55*wall if wall < 3.4 else low+1.45
    for k in range(front):
        x = (k-(front-1)/2)*wide/(front+.35)
        if entry is None or abs(x-entry*wide) > .95:
            window(m, (x, sill, -b), -Z, glass=panes)
    if entry is not None:
        door(m, (entry*wide, low-.02, -b), -Z, "green" if colour != "green" else "red")
    for s in (-1, 1):
        for k in range(side):
            window(m, (s*a, sill, (k-(side-1)/2)*deep/(side+.2)), s*X, glass=panes)
        if wall > 4.6:
            for k in range(side):
                window(m, (s*a, low+wall-.95, (k-(side-1)/2)*deep/(side+.2)), s*X, glass=panes)
    if wall > 4.6:
        for k in range(front):
            window(m, ((k-(front-1)/2)*wide/(front+.35), low+wall-.95, -b), -Z, glass=panes)
    if loft_window and rise > 1.5:
        for s in (-1, 1):
            window(m, (0., top+.38*rise, s*b), s*Z, .7, .85, glass=panes)
    if stilts:
        m.box("timber", (0., low-.13, 0.), (wide+.1, .26, deep+.1), grain=0, rng=rng)
        for x in np.linspace(-a+.25, a-.25, 3 if wide > 5. else 2):
            for z in np.linspace(-b+.25, b-.25, 4 if deep > 8. else 3):
                rod(m, "timber", (x+.12*np.sign(x), low-.2-stilts, z), (x, low-.2, z), .13)
        for z in (-b+.25, b-.25):
            m.beam("timber", (-a+.2, low-.4-.5*stilts, z), (a-.2, low-.5, z), .1, .16, rng=rng)
    else:
        m.box(foot, (0., low-1.1, 0.), (wide-.05, 2.2, deep-.05), rng=rng, skip=((1, 1), (1, -1)))
    return m


# ---------------------------------------------------------------- along the road

def rail(length=4.):
    """Steel guardrail: a W-beam bolted to posts, the plough's snow on top. Its face looks to -z."""
    rng, m = np.random.default_rng(int(length)), Mesh()
    # The beam's section as (height, towards the road).
    section = [(.44, .0), (.49, .05), (.55, .055), (.60, .0), (.65, .0), (.70, .055), (.76, .05), (.81, .0)]
    h = length/2
    for (y0, d0), (y1, d1) in zip(section, section[1:]):
        for way in (1, -1):
            q = [(-h, y0, -d0-.05), (-h, y1, -d1-.05), (h, y1, -d1-.05), (h, y0, -d0-.05)]
            if way < 0:
                q = [(x, y, z+.006) for x, y, z in q[::-1]]
            m.quad("galvanised", q, grain=X, smooth=True)
    for x in np.arange(-h+1., h, 2.):
        m.box("galvanised", (x, .18, .06), (.07, 1.25, .11), grain=1)
        m.box("galvanised", (x, .625, -.02), (.1, .3, .07), grain=1)
        if rng.random() < .8:
            cushion(m, (x, .80, .06), (.2, .2), rng, .1)
    m.box("orange", (0., .86, -.02), (.05, .1, .02), skip=((1, -1),))
    m.box("reflector", (0., .86, -.035), (.045, .085, .012))
    # What the plough threw against the posts.
    rings = []
    for x in np.linspace(-h-.15, h+.15, int(3*length)):
        a, w = .22+.10*rng.random(), .42+.10*rng.random()
        t = np.linspace(0., pi, 6)
        rings.append(np.column_stack((np.full(8, x), np.r_[a*np.sin(t), -.35, -.35], np.r_[.12-w*np.cos(t)*np.r_[.45, .45, .5, .8, 1., 1.], .55, -.1])))
    loft(m, "snow", rings, caps=False)
    return m


def parapet():
    """Four metres of a bridge's edge: the concrete kerb, steel posts and four round rails."""
    rng, m = np.random.default_rng(12), Mesh()
    m.box("concrete", (0., -.05, .12), (4.04, .5, .5), grain=0, rng=rng)
    for x in (-1., 1.):
        m.box("steel", (x, .80, .12), (.09, 1.25, .16), grain=1)
    for y, r in ((.52, .035), (.78, .035), (1.04, .035), (1.36, .065)):
        rod(m, "steel", (-2.02, y, .06), (2.02, y, .06), r)
    cushion(m, (0., .20, .16), (3.9, .36), rng, .09)
    m.box("reflector", (1., 1.0, .03), (.06, .12, .015))
    return m


def bank(seed=0):
    """Eight metres of snow that the plough piled up: steep and torn towards the road, soft behind."""
    rng, m = np.random.default_rng(40+seed), Mesh()
    x = np.linspace(-4.35, 4.35, 23)
    tall = .72+.10*np.sin(1.3*x+seed)+.09*rng.normal(size=len(x))
    tall *= np.clip(1.15-abs(x)/12., 0., 1.)
    rings = []
    for k, at in enumerate(x):
        h, d = tall[k], .06*rng.normal(size=5)
        ring = [(-.30, -.55), (0., -.52), (.45*h, -.42+d[0]), (.82*h, -.26+d[1]), (h, .02+d[2]), (.80*h, .42+d[3]), (.36*h, .95+d[4]), (0., 1.6), (-.30, 1.7)]
        rings.append([(at, y, z) for y, z in ring])
    loft(m, "snow", rings, smooth=True)
    for _ in range(9):
        # Clods that rolled off the blade.
        s = rng.uniform(.06, .17)
        ball(m, "snow", (rng.uniform(-4., 4.), .3*s, rng.uniform(-.72, -.5)), (s, .8*s, s), 4, 7, .12, rng)
    return m


def stake():
    """The red pole that shows the plough where the road ends."""
    m = Mesh()
    rod(m, "red", (0., -.5, 0.), (0., 2.3, 0.), .022, 7)
    for y in (1.55, 1.95):
        rod(m, "reflector", (0., y, 0.), (0., y+.16, 0.), .026, 7)
    return m


def lamppost():
    """A tarred wooden pole with a lit lamp on its arm, which reaches to -z."""
    rng, m = np.random.default_rng(3), Mesh()
    rod(m, "timber", (0., -1., 0.), (0., 7.6, 0.), .12, 10)
    rod(m, "steel", (0., 7.1, 0.), (0., 7.55, -1.7), .035)
    m.box("steel", (0., 7.56, -1.95), (.26, .10, .66))
    m.box("lamp", (0., 7.495, -1.97), (.20, .04, .52))
    cushion(m, (0., 7.61, -1.95), (.28, .66), rng, .07)
    cushion(m, (0., 7.6, 0.), (.28, .28), rng, .1)
    return m


def boulder(seed):
    """A block of dark rock under its cap of snow."""
    rng, m = np.random.default_rng(60+seed), Mesh()
    size = ((1.5, 1.0, 1.2), (2.6, 1.5, 1.9), (1.1, .7, 1.0))[seed]
    ball(m, "rock", (0., .25*size[1], 0.), size, 7, 12, .09, rng, cap="snow", line=.66)
    if seed == 2:
        ball(m, "rock", (1.7, .1, .6), (.7, .5, .6), 6, 10, .10, rng, cap="snow", line=.66)
        ball(m, "rock", (-1.4, .05, -.4), (.5, .4, .5), 6, 9, .10, rng, cap="snow", line=.66)
    return m


def icefall():
    """A frozen waterfall 10 m wide and 15 m high that clings to a rock face leaning back by LEAN metres per metre. Its
    rim lies 1.5 m inside the rock, so that no edge of the sheet ever shows."""
    rng, m = np.random.default_rng(71), Mesh()
    x, t = np.linspace(-5., 5., 41), np.linspace(0., 1., 25)
    out = np.full((len(t), len(x)), -1.5)
    # Organ pipes of ice. Each starts at its own height, swells downwards and pours over the ledges of the rock.
    for k in range(34):
        at, begin = rng.normal(0., 1.7), rng.uniform(0., .16) if k < 14 else rng.uniform(.1, .7)
        end = 1.05 if rng.random() < .6 else begin+rng.uniform(.2, .45)
        size, swing, phase = rng.uniform(.35, .95), rng.uniform(.05, .3), rng.uniform(0., tau)
        for j, u in enumerate(t):
            if not begin <= u <= end:
                continue
            share = (u-begin)/(end-begin)
            grown = size*min(1., .35+3.*share)*(1. if end > 1. else (1.-share)**.6)*(1.+.7*u)
            middle = at*(1.+.3*u)+swing*sin(4.*u+phase)
            round_ = 1.-((x-middle)/(1.15*grown+.05))**2
            out[j] = np.maximum(out[j], np.where(round_ > 0., .15+1.25*grown*np.sqrt(np.maximum(round_, 0.))+.35*u, -1.5))
    out[1:] += .06*rng.normal(size=out[1:].shape)
    out[0], out[:, 0], out[:, -1] = -1.5, -1.5, -1.5
    y = 15.*(1.-t)-.8
    grid = np.stack((np.broadcast_to(x, out.shape), np.broadcast_to(y[:, None], out.shape), LEAN*np.maximum(y, 0.)[:, None]-out), axis=2)
    for j in range(len(t)-1):
        for i in range(len(x)-1):
            q = [grid[j, i], grid[j, i+1], grid[j+1, i+1], grid[j+1, i]]
            if max(out[j, i], out[j, i+1], out[j+1, i+1], out[j+1, i]) > -1.4:
                m.face("ice", q, [(c[0], c[1]) for c in q], True)
    # Snow lies in a heap at its foot.
    for at in np.linspace(-4.4, 4.4, 8):
        ball(m, "snow", (at+rng.normal(0., .3), -.5, -.9+.4*rng.normal()), (rng.uniform(1.1, 1.8), rng.uniform(.6, 1.1), 1.5), 5, 11, .06, rng)
    return m


# ---------------------------------------------------------------- the fishing village

def rorbu(rng, colour, wide=5.2, deep=8.2, wall=2.5, rise=2.3, trim="white"):
    """A fisherman's cabin on piles over the water, a landing at its door."""
    m = house(rng, wide, deep, wall, rise, colour, trim=trim, stilts=9.5, front=2, entry=-.24, floor=.1)
    b = deep/2
    # A gallery along the back, over the water.
    m.box("timber", (0., .32, b+.85), (wide+.2, .12, 1.7), grain=0, rng=rng)
    for x in np.linspace(-wide/2, wide/2, 4):
        rod(m, "timber", (x, -9., b+1.6), (x, 1.35, b+1.6), .08)
    for y in (.8, 1.3):
        m.box("timber", (0., y, b+1.6), (wide+.2, .09, .05), grain=0, rng=rng)
    cushion(m, (0., 1.34, b+1.6), (wide, .12), rng, .06)
    return m


def lean(rng, m, colour, wide, deep, side):
    """A lean-to shed against the long wall on side of a house of half width wide."""
    x0, x1 = side*wide, side*(wide+2.2)
    z = deep*.25
    for s in (-1, 1):
        q = np.array([(x0, .2, s*z), (x1, .2, s*z), (x1, 2.1, s*z), (x0, 2.9, s*z)])
        out = np.cross(q[1]-q[0], q[2]-q[0])[2]*s > 0
        m.quad(colour, q if out else q[::-1], grain=X)
    q = np.array([(x1, .2, -z), (x1, .2, z), (x1, 2.1, z), (x1, 2.1, -z)])
    m.quad(colour, q if np.cross(q[1]-q[0], q[2]-q[0])[0]*side > 0 else q[::-1], grain=Z)
    line = [(x0, 3.0), (x1+side*.35, 2.1)]
    blanket(m, line if side > 0 else line[::-1], -z-.3, z+.3, rng, .22)


def rorbua():
    """The usual red one."""
    return rorbu(np.random.default_rng(80), "red")


def rorbub():
    """A wider one with a shed for the nets."""
    rng = np.random.default_rng(81)
    m = rorbu(rng, "red", 6.4, 9.6, 2.7, 2.7)
    lean(rng, m, "red", 3.2, 9.6, 1)
    return m


def rorbuc():
    """One painted with ochre, the paint of whoever could not afford red's cod oil."""
    return rorbu(np.random.default_rng(82), "ochre", 5.6, 7.6, 2.5, 2.6)


def rorbud():
    """A tarred one with red trim."""
    return rorbu(np.random.default_rng(83), "tarred", 4.8, 7.2, 2.4, 2.1, "red")


def villa():
    """The skipper's white house, two storeys high."""
    rng = np.random.default_rng(84)
    m = house(rng, 7.4, 9.6, 5.2, 2.9, "clapboard", trim="grey", front=2, side=3, entry=0.)
    # A glazed porch over the door.
    m.box("clapboard", (0., 1.55, -5.75), (2.8, 2.5, 1.9), rng=rng, skip=((2, 1), (1, -1)))
    for x in (-.75, .75):
        window(m, (x, 1.75, -6.7), -Z, .75, 1.2)
    blanket(m, [(-1.75, 2.85), (0., 3.45), (1.75, 2.85)], -7.0, -4.8, rng, .2, 5)
    return m


def cottage(colour, seed, wide=6.6, deep=8.4, wall=2.8, rise=3.):
    """A small house on land."""
    rng = np.random.default_rng(seed)
    m = house(rng, wide, deep, wall, rise, colour, front=3, side=2, entry=0.)
    m.box("timber", (0., 2.86, -deep/2-.6), (2.1, .09, 1.2), rng=rng)
    cushion(m, (0., 2.91, -deep/2-.62), (2.1, 1.15), rng, .18)
    for s in (-1, 1):
        rod(m, "white", (s*.9, .2, -deep/2-1.1), (s*.9, 2.85, -deep/2-1.1), .05)
    return m


def barn():
    """A red barn with a ramp to its upper doors."""
    rng = np.random.default_rng(88)
    m = house(rng, 9.6, 15., 4.4, 3.6, "red", front=2, side=4, entry=None, chimney=False, panes="dark", loft_window=False)
    m.box("tarred", (0., 2.05, -7.55), (3.4, 3.2, .1), grain=1, rng=rng)
    for s in (-1, 1):
        m.beam("white", (-1.7*s, .5, -7.62), (1.7*s, 3.6, -7.62), .05, .16)
        m.box("white", (s*1.74, 2.05, -7.62), (.14, 3.3, .07))
    m.box("white", (0., 3.7, -7.62), (3.6, .14, .07))
    return m


def warehouse():
    """The fish landing: a long red shed on the quay with a loading dock and its name on the gable."""
    rng = np.random.default_rng(89)
    m = house(rng, 11.5, 21., 4.8, 4.2, "red", front=3, side=6, entry=None, chimney=False, snow=.3)
    for x in (-3.1, 3.1):
        m.box("white", (x, 1.95, -10.53), (2.9, 3.1, .08), grain=1, rng=rng)
        for y in (1.1, 1.9, 2.7):
            m.box("steel", (x, y, -10.59), (2.8, .06, .04))
    kit.text(m, "white", "FISKEMOTTAK", (0., 5.75, -10.55), -X, Y, .72, .06)
    # The hoist under the ridge.
    m.beam("timber", (0., 8.5, -10.), (0., 8.5, -12.6), .24, .3, rng=rng)
    rod(m, "steel", (0., 8.35, -12.4), (0., 5.6, -12.4), .02, 5)
    m.box("orange", (0., 5.5, -12.4), (.3, .35, .2))
    for x in (-4.6, -3.7, 4.3):
        crate(m, (x, .35, -11.6), rng)
    for x in (-5.2, 5.2):
        m.box("steel", (x, 4.0, -10.75), (.3, .16, .4))
        m.box("lamp", (x, 3.9, -10.78), (.24, .05, .3))
    return m


def crate(m, foot, rng, colour=None):
    """One of the plastic boxes for the catch."""
    c = np.asarray(foot, float)
    key = colour or str(rng.choice(("blue", "orange", "grey")))
    for k in range(int(rng.integers(1, 4))):
        turn = rng.uniform(-.12, .12)
        axes = np.array([[cos(turn), 0., sin(turn)], [0., 1., 0.], [-sin(turn), 0., cos(turn)]])
        m.box(key, c+(.21+.40*k)*Y, (.8, .36, .56), axes)
        m.box("grey", c+(.40+.40*k)*Y, (.86, .05, .62), axes)
    cushion(m, c+(.43+.40*k)*Y, (.82, .58), rng, .09)


def church():
    """A white wooden church with its spire over the door."""
    rng = np.random.default_rng(90)
    m = house(rng, 9., 17., 5., 5.2, "clapboard", trim="white", front=0, side=0, entry=None, chimney=False, loft_window=False, snow=.3)
    for s in (-1, 1):
        for k in range(4):
            z = -4.6+3.4*k
            window(m, (s*4.5, 3.4, z), s*X, 1.0, 2.6)
            m.box("white", (s*4.55, 4.95, z), (.1, .16, 1.5))
    # The tower.
    for s in (-1, 1):
        m.quad("clapboard", [(s*2., .2, -8.7+s*1.9), (s*2., .2, -8.7-s*1.9), (s*2., 13., -8.7-s*1.9), (s*2., 13., -8.7+s*1.9)], grain=Z)
        q = np.array([(-s*2., .2, -8.7+s*1.9), (s*2., .2, -8.7+s*1.9), (s*2., 13., -8.7+s*1.9), (-s*2., 13., -8.7+s*1.9)])
        m.quad("clapboard", q, grain=X)
        for t in (-1, 1):
            m.box("white", (s*2.02, 6.6, -8.7+t*1.92), (.18, 12.8, .18), grain=1)
        m.box("dark", (s*2.03, 11.2, -8.7), (.06, 1.7, 1.2))
    m.box("dark", (0., 11.2, -10.63), (1.2, 1.7, .06))
    m.box("white", (0., 13.05, -8.7), (4.6, .3, 4.4))
    base = [np.array((i*2.25, 13.2, -8.7+j*2.15)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    mid = [np.array((i*1.0, 15.2, -8.7+j*1.0)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    tip = [np.array((i*.06, 23.5, -8.7+j*.06)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for a, b, key in ((base, mid, "snow"), (mid, tip, "slate")):
        for k in range(4):
            n = (k+1) % 4
            m.quad(key, [a[n], a[k], b[k], b[n]], grain=unit(a[k]-a[n]))
    rod(m, "gold", (0., 23.4, -8.7), (0., 25.2, -8.7), .05)
    m.box("gold", (0., 24.6, -8.7), (.75, .09, .09))
    door(m, (0., .35, -10.6), -Z, "tarred", 1.7, 2.7)
    window(m, (0., 5.2, -10.6), -Z, .9, 1.7)
    for k in range(3):
        m.box("stone", (0., .28-.16*k, -11.2-.35*k), (2.8+.5*k, .18, 1.2), rng=rng)
    return m


def lighthouse():
    """A cast iron light: red with a white band, a gallery and a lamp that turns."""
    m, n = Mesh(), 20
    a = np.linspace(0., tau, n+1)[:-1]

    def ring(r, y):
        return np.column_stack((r*np.cos(a), np.full(n, y), -r*np.sin(a)))
    def radius(y):
        return 2.7-.085*y
    rng = np.random.default_rng(91)
    loft(m, "stone", [ring(3.6, -4.), ring(3.4, .9)])
    for low, high, key in ((.9, 6., "iron_red"), (6., 9.6, "iron_white"), (9.6, 15.4, "iron_red")):
        loft(m, key, [ring(radius(y), y) for y in np.linspace(low, high, 4)], caps=False)
        loft(m, key, [ring(radius(high)+.05, high-.08), ring(radius(high)+.05, high+.08)])
    loft(m, "iron_white", [ring(1.5, 15.2), ring(2.35, 15.6), ring(2.35, 15.8)])
    for k in range(n):
        p = ring(2.25, 15.8)[k]
        rod(m, "iron_white", p, p+1.05*Y, .025, 5)
    for y in (16.35, 16.85):
        r = ring(2.25, y)
        for k in range(n):
            rod(m, "iron_white", r[k], r[(k+1) % n], .025, 5)
    loft(m, "iron_red", [ring(1.3, 15.8), ring(1.3, 16.6)])
    loft(m, "glass", [ring(1.25, 16.6), ring(1.25, 18.5)])
    loft(m, "beacon", [ring(.45, 16.8), ring(.62, 17.5), ring(.45, 18.2)])
    for k in range(0, n, 2):
        p = ring(1.27, 16.6)[k]
        rod(m, "iron_red", p, p+1.9*Y, .035, 5)
    loft(m, "iron_red", [ring(1.55, 18.5), ring(1.2, 19.1), ring(.12, 20.), ring(.1, 20.9)])
    loft(m, "snow", [ring(1.57, 18.55), ring(1.30, 19.15), ring(.5, 19.85)])
    door(m, (0., .9, -radius(1.5)-.05), -Z, "white", .9, 1.9)
    for y in (4.6, 8., 12.):
        window(m, (0., y, -radius(y)-.02), -Z, .55, .8)
    cushion(m, (0., .9, 1.9), (5., 2.4), rng, .3)
    return m


def rack():
    """Eighteen metres of cod hung out to dry: crossed poles, a ridge and rows of fish by their tails."""
    rng, m = np.random.default_rng(92), Mesh()
    h = 9.
    for x in np.linspace(-h, h, 7):
        for s in (-1, 1):
            rod(m, "timber", (x+.1*rng.normal(), -.4, s*3.3), (x+.1*rng.normal(), 5.6, -s*.35), .085, 7)
    bars = [(0., 5.2)]
    for y in (2.0, 2.9, 3.8, 4.6):
        w = 3.3*(1.-(y+.4)/5.7)
        bars += [(-w, y), (w, y)]
    for z, y in bars:
        rod(m, "timber", (-h-.7, y, z), (h+.7, y, z), .06, 6)
    for z, y in bars:
        for x in np.arange(-h+.3, h, .24):
            if rng.random() < .22:
                continue
            long, turn = rng.uniform(.62, .85), rng.uniform(0., pi)
            u = np.array((cos(turn), 0., sin(turn)))
            top = np.array((x, y-.04, z))
            body = [top, top-.58*long*Y-.10*u, top-long*Y, top-.58*long*Y+.10*u]
            uv = [(p @ u, p[1]) for p in body]
            v = np.cross(u, Y)
            m.face("fish", np.array(body)+.002*v, uv)
            m.face("fish", (np.array(body)-.002*v)[::-1], uv[::-1])
        cushion(m, (0., y+.05, z), (2*h, .10), rng, .05)
    return m


def quay():
    """Eight metres of the quay's edge: a timber front on piles with rubbing strips, a bollard, a ladder and tyres.
    The water lies at +z."""
    rng, m = np.random.default_rng(93), Mesh()
    for z in np.arange(-3.3, .1, .3):
        m.box("timber", (0., .02, z), (8.02, .12, .27), grain=0, rng=rng)
    m.box("timber", (0., .22, .02), (8.02, .28, .30), grain=0, rng=rng)
    for x in np.arange(-3.6, 4., 1.2):
        rod(m, "timber", (x, -9., .25), (x, .3, .25), .17, 9)
    for y in (-.7, -1.9):
        m.box("timber", (0., y, .12), (8.02, .34, .16), grain=0, rng=rng)
    m.box("tarred", (0., -2.6, .02), (8.02, 5., .1), grain=1, rng=rng)
    for x in (-2.4, 1.9):
        tyre(m, (x, -1.3, .52), Z)
    for x in (-3., 3.):
        rod(m, "iron", (x, .05, -.7), (x, .42, -.7), .12, 10)
        rod(m, "iron", (x, .42, -.7), (x, .50, -.7), .18, 10)
    for s in (-.22, .22):
        rod(m, "steel", (.2+s, -5., .5), (.2+s, 1., .5), .03, 6)
    for y in np.arange(-4.8, .4, .35):
        rod(m, "steel", (-.02, y, .5), (.42, y, .5), .02, 5)
    for x, z, w in ((-2.6, -2.3, 1.6), (.5, -1.8, 1.9), (3.1, -2.6, 1.4)):
        cushion(m, (x, .07, z), (w, 1.), rng, .12)
    return m


def tyre(m, centre, axis, radius=.42, tube=.13):
    """A tyre hung out as a fender."""
    axis = unit(axis)
    side = unit(np.cross(axis, Y if abs(axis[1]) < .9 else X))
    up = np.cross(axis, side)
    n, k = 14, 7
    p = np.array([[np.asarray(centre)+(radius+tube*cos(b))*(cos(a)*side+sin(a)*up)+tube*sin(b)*axis for b in np.linspace(0., tau, k+1)]
                  for a in np.linspace(0., tau, n+1)])
    for i in range(n):
        for j in range(k):
            m.face("rubber", [p[i, j], p[i+1, j], p[i+1, j+1], p[i, j+1]], [(i, j), (i+1, j), (i+1, j+1), (i, j+1)], True)


def crane():
    """The quay's blue slewing crane, its hook over the water at +z."""
    rng, m = np.random.default_rng(94), Mesh()
    rod(m, "concrete", (0., -.3, 0.), (0., .5, 0.), .8, 14)
    rod(m, "blue", (0., .5, 0.), (0., 4.6, 0.), .28, 12)
    m.box("blue", (0., 4.5, -.4), (.8, .9, 1.4))
    m.beam("blue", (0., 4.7, .2), (0., 7.9, 5.6), .26, .34)
    m.beam("steel", (0., 3.2, .3), (0., 6., 2.5), .12, .12)
    rod(m, "steel", (0., 7.8, 5.5), (0., 3.2, 5.5), .018, 5)
    m.box("orange", (0., 3.1, 5.5), (.26, .36, .26))
    cushion(m, (0., 4.96, -.4), (.8, 1.4), rng, .16)
    m.box("lamp", (0., 4.0, .5), (.3, .12, .12))
    return m


def stack():
    """Boxes for the catch, floats and a coil of rope."""
    rng, m = np.random.default_rng(95), Mesh()
    for x, z in ((-1.4, 0.), (-.4, .2), (.6, -.1), (-1., .9)):
        crate(m, (x, 0., z), rng)
    for k in range(7):
        ball(m, "orange" if k % 3 else "white", (1.5+.35*rng.normal(), .22+.25*(k > 4), .3+.4*rng.normal()), (.2, .2, .2), 6, 10)
    for k in range(4):
        tyre(m, (.4, .06+.09*k, 1.25), Y, .36-.02*k, .05)
    return m


def flagpole():
    """The Norwegian flag at the top of a white pole, blowing to +x."""
    rng, m = np.random.default_rng(96), Mesh()
    rod(m, "white", (0., -.4, 0.), (0., 9.6, 0.), .06, 9)
    ball(m, "gold", (0., 9.68, 0.), (.1, .1, .1), 5, 8)
    # 22 by 16 units: red 6, white 1, blue 2, white 1, red 12 along it; red 6, white 1, blue 2, white 1, red 6 down it.
    across, down, unit_ = (0, 6, 7, 9, 10, 14, 18, 22), (0, 6, 7, 9, 10, 16), .125

    def at(u, v):
        t = u*unit_
        return np.array((.06+.97*t, 9.4-v*unit_-.10*t*t/2.75, .13*sin(2.6*t)*min(1., t)+.04*sin(5.1*t+v*.2)))
    for a, b in zip(across, across[1:]):
        for c, d in zip(down, down[1:]):
            colour = "blue_flag" if a == 7 or c == 7 else "white" if a in (6, 9) or c in (6, 9) else "red_flag"
            q = [at(a, d), at(b, d), at(b, c), at(a, c)]
            for tri in ((0, 1, 2), (0, 2, 3)):
                # Both sides share one diagonal. A twisted quad would show its back through its front.
                t = [q[k] for k in tri]
                for way in (1, -1):
                    m.face(colour, [p+.006*way*Z for p in t[::way]], [(p[0], p[1]) for p in t[::way]], True)
    cushion(m, (0., 0., 0.), (1.3, 1.3), rng, .3)
    return m


def snowman():
    """Somebody's children live here."""
    rng, m = np.random.default_rng(97), Mesh()
    for y, r in ((.45, .55), (1.18, .40), (1.72, .27)):
        ball(m, "snow", (0., y, 0.), (r, .92*r, r), 7, 12, .015, rng)
    for x in (-.09, .09):
        ball(m, "dark", (x, 1.79, -.24), (.03, .03, .03), 4, 6)
    rod(m, "orange", (0., 1.70, -.24), (0., 1.68, -.55), .03, 6)
    for s in (-1, 1):
        rod(m, "timber", (s*.35, 1.28, 0.), (s*.95, 1.62, -.1), .018, 5)
    for k in range(3):
        ball(m, "dark", (0., 1.05+.14*k, -.38+.01*k), (.03, .03, .03), 4, 6)
    m.log("red", (0., 1.42, 0.), (0., 1.52, 0.), .27, 12)
    rod(m, "dark", (0., 1.94, 0.), (0., 2.22, 0.), .17, 12)
    rod(m, "dark", (0., 1.93, 0.), (0., 1.96, 0.), .30, 12)
    return m


def car(colour, seed):
    """A parked estate car under a night's snow, its nose to -x."""
    rng, m = np.random.default_rng(seed), Mesh()

    def section(x, low, high, half):
        t = [(-1., low), (-1., low+.55*(high-low)), (-.92, high), (.92, high), (1., low+.55*(high-low)), (1., low)]
        return [(x, y, half*z) for z, y in t]
    loft(m, colour, [section(x, l, h, w) for x, l, h, w in ((-2.25, .42, .62, .70), (-2.15, .28, .78, .82), (-1.2, .24, .92, .88), (1.3, .24, .98, .88),
                                                          (2.15, .28, .98, .84), (2.25, .42, .90, .76))], smooth=False)
    loft(m, "glass", [section(x, .92, h, w) for x, h, w in ((-1.15, .95, .78), (-.35, 1.42, .68), (1.65, 1.44, .68), (2.12, 1.0, .76))], smooth=False)
    m.box(colour, (.65, 1.45, 0.), (2.1, .06, 1.34))
    for x in (-1.42, 1.38):
        for s in (-1, 1):
            m.log("rubber", (x, .32, s*.66), (x, .32, s*.90), .32, 14)
            m.log("steel", (x, .32, s*.88), (x, .32, s*.915), .19, 12)
    cushion(m, (.65, 1.47, 0.), (2.15, 1.36), rng, .22)
    cushion(m, (-1.7, .84, 0.), (.95, 1.5), rng, .13)
    for s in (-1, 1):
        m.box("white", (-2.23, .66, s*.58), (.06, .12, .26))
        m.box("red", (2.23, .74, s*.62), (.06, .2, .16))
    return m


# ---------------------------------------------------------------- afloat

def hull(m, long, beam, deck, draft, colour, band="white", rail_high=.55, sheer=.10, keel="iron_red"):
    """A round hull, its bow at +x. deck: height of the deck amidships over the waterline."""
    stations = np.linspace(-1., 1., 15)

    def outline(t, grow=1.):
        # Full aft, fine forward.
        return beam/2*grow*(1.-max(0., t)**2.6)*(1.-.22*max(0., -t)**4)

    def top(t):
        return deck+rail_high+sheer*long*max(0., t)**2.2+.03*long*max(0., -t)**2

    def ring(t, low, high, squeeze):
        y = np.linspace(low, high, 5)
        # The stem leans forward the same way below and above the waterline.
        rake = .06*long*max(0., t)**2*(y+draft)/(top(t)+draft)
        w = outline(t)*(squeeze+(1.-squeeze)*np.linspace(0., 1., 5)**.55)+.02
        x = t*long/2+rake
        return np.concatenate((np.column_stack((x, y, w)), np.column_stack((x, y, -w))[::-1]))
    for lo, hi, a, b, key in ((lambda t: -draft, lambda t: .24, .15, .86, keel), (lambda t: .16, top, .86, 1., colour)):
        rings = []
        for t in stations:
            y0, y1 = lo(t), hi(t)
            r = ring(t, y0, y1, a if key == keel else .93)
            if key == keel:
                r[:, 2] *= .955
            rings.append(r)
        loft(m, key, rings, caps=True)
    # The deck lies inside the rail.
    for t0, t1 in zip(stations, stations[1:]):
        q = [(t*long/2, deck+.02+.8*(top(t)-top(0.)), s*outline(t)*.97) for t, s in ((t0, 1), (t1, 1), (t1, -1), (t0, -1))]
        m.quad("timber", q, grain=X)
        for s in (-1, 1):
            a, b = (np.array((t*long/2+.06*long*max(0., t)**2, top(t), s*outline(t))) for t in (t0, t1))
            m.beam(band, a, b, .14, .10)
            # The rail's inner side.
            q = np.array([a-Z*s*.05, b-Z*s*.05, (b[0]-.1, deck+.8*(top(t1)-top(0.)), .86*b[2]-s*.05), (a[0]-.1, deck+.8*(top(t0)-top(0.)), .86*a[2]-s*.05)])
            m.quad(band, q if np.cross(q[1]-q[0], q[2]-q[0])[2]*s < 0 else q[::-1], grain=X)
    return outline, top


def sjark(colour="white", band="blue", seed=100):
    """The coastal fisherman's boat, eleven metres long: wheelhouse aft, net hauler, mast and deck lights."""
    rng, m = np.random.default_rng(seed), Mesh()
    hull(m, 11., 3.7, .75, 1.0, colour, band)
    m.box("white", (-2.5, 1.95, 0.), (3.1, 2.3, 2.3), rng=rng, skip=((1, -1),))
    for s in (-1, 1):
        for x in (-3.3, -2.4, -1.6):
            m.box("window", (x, 2.35, s*1.16), (.62, .62, .03))
    for z in (-.7, 0., .7):
        m.box("window", (-.94, 2.4, z), (.03, .66, .56))
    m.box(band, (-2.5, 3.15, 0.), (3.4, .12, 2.6))
    cushion(m, (-2.5, 3.21, 0.), (3.3, 2.5), rng, .16)
    rod(m, "white", (-2.1, 3.2, 0.), (-2.1, 7.2, 0.), .07)
    rod(m, "white", (-2.1, 6.2, 0.), (2.7, 4.1, 0.), .05)
    rod(m, "white", (3.4, 1.4, 0.), (3.4, 4.2, 0.), .05)
    for a, b in (((-2.1, 7.1, 0.), (5.6, 2.2, 0.)), ((-2.1, 7.1, 0.), (-5.3, 1.6, 0.)), ((3.4, 4.1, 0.), (5.6, 2.2, 0.))):
        rod(m, "steel", a, b, .014, 4)
    m.box("lamp", (-1.95, 5.2, 0.), (.12, .16, .3))
    m.box("greenlight", (-1.2, 3.35, -1.2), (.12, .14, .08))
    m.box("redlight", (-1.2, 3.35, 1.2), (.12, .14, .08))
    m.log("orange", (1.6, 1.3, -1.1), (1.6, 1.3, -1.5), .34, 12)
    for x, z in ((.6, .5), (1.6, .3), (.7, -.5)):
        crate(m, (x, .8, z), rng)
    for x in (-3., .4, 2.9):
        for s in (-1, 1):
            tyre(m, (x, .72, s*(1.86-.045*max(0., x)**2)), Z, .28, .09)
    return m


def sjarkb():
    """The same boat in blue."""
    return sjark("blue", "white", 101)


def sjarkc():
    """The same boat in red."""
    return sjark("iron_red", "white", 102)


def rowboat():
    """An open clinker boat."""
    rng, m = np.random.default_rng(103), Mesh()
    hull(m, 4.8, 1.5, .10, .22, "timber", "timber", .38, .09, "tarred")
    for x in (-1.1, .2, 1.3):
        m.box("timber", (x, .36, 0.), (.24, .05, 1.25), grain=2, rng=rng)
    for s in (-1, 1):
        m.beam("timber", (-1.4, .48, s*.3), (1.5, .52, s*.42), .06, .05)
    cushion(m, (-.4, .18, 0.), (2.2, .9), rng, .14)
    return m


def buoy():
    """A red lateral mark with a flashing light."""
    m = Mesh()
    a = np.linspace(0., tau, 15)[:-1]

    def ring(r, y):
        return np.column_stack((r*np.cos(a), np.full(14, y), -r*np.sin(a)))
    loft(m, "iron_red", [ring(.9, -1.), ring(1.05, .15), ring(1.0, .55), ring(.35, .75), ring(.22, 2.6)])
    m.box("steel", (0., 2.65, 0.), (.5, .05, .5))
    rod(m, "redlight", (0., 2.68, 0.), (0., 2.92, 0.), .1, 9)
    return m


def ship():
    """A coastal steamer, ninety metres of black hull and white decks with every cabin lit."""
    m = Mesh()
    hull(m, 90., 15., 6.2, 5., "dark", "white", 1.1, .035)
    rows = ((-6., 62., 13., 6.2, 9.0), (-7., 56., 12.4, 9.0, 11.7), (-7., 50., 11.4, 11.7, 14.4), (4., 22., 10.6, 14.4, 17.0))
    for x, long, wide, low, high in rows:
        m.box("white", (x, (low+high)/2, 0.), (long, high-low, wide), skip=((1, -1),))
        m.box("white", (x, high+.08, 0.), (long+1.2, .16, wide+1.4))
        for s in (-1, 1):
            m.box("window", (x, low+1.55, s*(wide/2+.02)), (long-3., .72, .03))
            # Posts between the panes turn the band into windows.
            for at in np.arange(x-long/2+2.6, x+long/2-1.5, 2.1):
                m.box("white", (at, low+1.55, s*(wide/2+.05)), (.75, .8, .05))
        m.box("window", (x+long/2+.02, low+1.6, 0.), (.03, .8, wide-1.6))
    m.box("iron_red", (-12., 16.9, 0.), (7., 5.2, 4.6))
    m.box("white", (-12., 18., 0.), (7.05, 1.0, 4.65))
    m.box("dark", (-12., 19.7, 0.), (7.1, .5, 4.7))
    rod(m, "white", (12., 17., 0.), (12., 26., 0.), .22)
    rod(m, "white", (36., 7., 0.), (36., 16., 0.), .18)
    for p in ((12., 25.6, 0.), (36., 15.8, 0.)):
        m.box("lamp", p, (.5, .4, .5))
    for s, key in ((-1, "greenlight"), (1, "redlight")):
        m.box(key, (14., 16., -s*5.6*-1), (.5, .5, .3))
    for x in (-22., -14., 6., 14.):
        for s in (-1, 1):
            m.box("orange", (x, 12.9, s*6.9), (5., 1.2, 1.5))
    return m


def cairn():
    """A stone man that marks the way."""
    rng, m = np.random.default_rng(110), Mesh()
    y = -.1
    for k in range(7):
        r = .62-.07*k
        ball(m, "rock", (.05*rng.normal(), y+.14, .05*rng.normal()), (r, .19, r*.9), 5, 9, .07, rng, cap="snow" if k in (0, 6) else None, line=.8)
        y += .25
    return m


def signboard(label):
    """A blue road sign with a white name, facing -z."""
    m = Mesh()
    wide = .34*len(label)+.8
    for s in (-1, 1):
        rod(m, "steel", (s*wide*.32, -.6, .06), (s*wide*.32, 3.0, .06), .045)
    m.box("sign_blue", (0., 2.45, 0.), (wide, .85, .05))
    m.box("white", (0., 2.45, .004), (wide+.08, .93, .04))
    kit.text(m, "white", label, (0., 2.26, -.028), -X, Y, .40, .02)
    return m


MODELS = {"rail": rail, "raillong": lambda: rail(8.), "parapet": parapet, "banka": bank, "bankb": lambda: bank(1), "bankc": lambda: bank(2),
          "stake": stake, "lamppost": lamppost, "boulders0": lambda: boulder(0), "boulders1": lambda: boulder(1),
          "boulders2": lambda: boulder(2), "icefall": icefall, "cairn": cairn,
          "rorbua": rorbua, "rorbub": rorbub, "rorbuc": rorbuc, "rorbud": rorbud, "villa": villa,
          "cottagea": lambda: cottage("clapboard", 85), "cottageb": lambda: cottage("ochre", 86, 6.2, 8.),
          "cottagec": lambda: cottage("red", 87, 7., 9., 3., 3.2), "cottaged": lambda: cottage("teal", 98, 6.4, 8.8),
          "barn": barn, "warehouse": warehouse, "church": church, "lighthouse": lighthouse, "rack": rack, "quay": quay,
          "crane": crane, "stack": stack, "flagpole": flagpole, "snowman": snowman,
          "cara": lambda: car("iron_red", 104), "carb": lambda: car("grey", 105), "carc": lambda: car("blue", 106),
          "sjarka": sjark, "sjarkb": sjarkb, "sjarkc": sjarkc, "rowboat": rowboat, "buoy": buoy, "ship": ship,
          "signnorth": lambda: signboard("NORDFJORD"), "signharbour": lambda: signboard("HAVN"), "signisland": lambda: signboard("STORØYA"),
          "signlight": lambda: signboard("FYRVIKA")}
PHOTOS = {"red": ("WoodSiding012", 2.4), "ochre": ("WoodSiding012", 2.4), "clapboard": ("WoodSiding012", 2.4), "tarred": ("Planks037A", 2.),
          "teal": ("WoodSiding012", 2.4), "timber": ("Planks023A", 1.5), "slate": ("AlpineShingles", 2.), "stone": ("Bricks113A", 2.5),
          "concrete": ("Concrete034", 4.), "snow": ("snow_02", 3.), "rock": ("seaside_rock", 3.)}
TINT = {"red": (.50, .06, .045), "ochre": (.72, .42, .10), "clapboard": (.95, .95, .93), "teal": (.10, .30, .33), "tarred": (.09, .07, .06),
        "timber": (.55, .52, .49), "slate": (.4, .42, .46), "snow": (1.3, 1.33, 1.4), "rock": (.5, .5, .55), "white": (.85, .85, .83), "grey": (.35, .37, .40),
        "window": (1., .72, .32), "lamp": (1., .85, .6), "steel": (.4, .42, .45), "galvanised": (.5, .52, .55), "iron": (.04, .04, .045),
        "iron_red": (.55, .04, .03), "iron_white": (.85, .85, .85), "glass": (.05, .07, .09), "beacon": (1., .9, .6), "ice": (.55, .75, .88),
        "orange": (.9, .25, .03), "blue": (.03, .12, .32), "rubber": (.02, .02, .02), "fish": (.55, .48, .36), "gold": (.7, .5, .15),
        "dark": (.03, .035, .05), "green": (.05, .16, .10), "reflector": (.9, .9, .85), "sign_blue": (.02, .10, .35), "red_flag": (.65, .02, .06),
        "blue_flag": (0., .05, .30), "greenlight": (.1, .9, .4), "redlight": (1., .1, .05)}


def dress():
    """Photos on the preview's materials and magenta on every back face."""
    import bpy
    for material in bpy.data.materials:
        tree = material.node_tree
        shader = tree.nodes["Principled BSDF"]
        shader.inputs["Roughness"].default_value = .8
        tint = (*TINT.get(material.name, (1., 1., 1.)), 1.)
        spec = PHOTOS.get(material.name)
        if spec:
            image, coords, mapping, mix = (tree.nodes.new("ShaderNode"+k) for k in ("TexImage", "TexCoord", "Mapping", "MixRGB"))
            image.image = bpy.data.images.load(str(ROOT/f"assets/textures/{spec[0]}/{spec[0]}_2K-JPG_Color.jpg"), check_existing=True)
            mapping.inputs["Scale"].default_value = (1/spec[1], 1/spec[1], 1.)
            mix.blend_type, mix.inputs[0].default_value, mix.inputs[2].default_value = "MULTIPLY", 1., tint
            tree.links.new(coords.outputs["UV"], mapping.inputs[0])
            tree.links.new(mapping.outputs[0], image.inputs[0])
            tree.links.new(image.outputs[0], mix.inputs[1])
            tree.links.new(mix.outputs[0], shader.inputs["Base Color"])
        else:
            shader.inputs["Base Color"].default_value = tint
        side, alarm, choose = (tree.nodes.new("ShaderNode"+k) for k in ("NewGeometry", "Emission", "MixShader"))
        alarm.inputs["Color"].default_value = (1., 0., 1., 1.)
        output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
        for a, b in ((side.outputs["Backfacing"], choose.inputs[0]), (shader.outputs[0], choose.inputs[1]),
                     (alarm.outputs[0], choose.inputs[2]), (choose.outputs[0], output.inputs["Surface"])):
            tree.links.new(a, b)


def main():
    from build_alpine_pit import preview, reset
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        folder.mkdir(parents=True, exist_ok=True)
        for name in args[args.index("--preview")+2:] or MODELS:
            reset()
            mesh = MODELS[name]()
            p = np.concatenate([f[0] for faces in mesh.parts.values() for f in faces])
            low, high = p.min(axis=0), p.max(axis=0)
            low[1] = max(low[1], -2.5)
            size, middle = max(1.2, np.linalg.norm(high-low)), .5*(low+high)
            objs = kit.objects(mesh, name)
            dress()
            preview(objs, folder/(name+".png"), middle+np.array((-.55, .30, -1.))*size*.95, middle)
            print(f"{name}: {mesh.count()} corners", flush=True)
        return
    reset()
    objs = []
    for name, model in MODELS.items():
        mesh = model()
        objs += kit.objects(mesh, name)
        print(f"{name}: {mesh.count()} corners", flush=True)
    kit.export(ROOT/"assets/music/norway.glb", objs)


if __name__ == "__main__":
    main()
