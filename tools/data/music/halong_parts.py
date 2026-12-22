"""Building parts of the Ha Long song design: walls with real reveals, swept tile roofs, shutters, balconies, lanterns.

Everything is geometry in metres for alpine_kit.Mesh, +Y up, fronts towards -Z. Material names are
the keys of track.songhalongpaint, which gives each its photo and colour for the game and for the previews here.
A part draws less when the mesh it is given has lod set.
"""
from math import cos, pi, sin, tau

import numpy as np

from alpine_kit import Mesh, unit

# Scans whose boards, canes or straw run up the picture.
GRAIN = {"teak", "plank", "bluepaint", "greenpaint", "redpaint", "whitepaint", "bamboo", "thatch", "iron", "blueiron", "rediron"}


def own(rng):
    """A generator of its own for one thing. Whatever it draws in full or skips in the distant copy, the next thing
    gets the same colours and places in both."""
    return np.random.default_rng(int(rng.integers(1 << 31)))


class Part(Mesh):
    """A Mesh that knows whether it is the distant copy."""

    def __init__(self, lod=False):
        super().__init__()
        self.lod = lod

    def face(self, material, points, uv, smooth=False):
        """Add a polygon. A numpy string from a random choice names the same material as a plain one."""
        super().face(str(material), points, uv, smooth)

    def _along(self, material, draw):
        """Run draw on a fresh mesh and add it with the length of the bar along the grain, which is v in GRAIN's scans."""
        bar = Mesh()
        draw(bar)
        for faces in bar.parts.values():
            for points, uv, smooth in faces:
                self.face(material, points, uv[:, ::-1] if material in GRAIN else uv, smooth)

    def box(self, material, *args, **more):
        """Mesh.box with its texture's grain along the longer side."""
        if more.get("rng") is not None:
            more["rng"] = own(more["rng"])
        self._along(material, lambda bar: bar.box(material, *args, **more))

    def log(self, material, *args, **more):
        """Mesh.log with its texture's grain along the log."""
        self._along(material, lambda bar: bar.log(material, *args, **more))

    def turned(self, other, angle, offset=(0., 0., 0.)):
        """Add other, turned about the vertical by angle and moved. Fronts at -Z turn towards +X at a quarter turn."""
        c, s = cos(angle), sin(angle)
        self.extend(other, offset, np.array([[c, 0., s], [0., 1., 0.], [-s, 0., c]]))


def two_sided(m, key, front, back, uv, smooth=True):
    """Emit the same triangles on both sides. Opposite diagonals make a bent quad cut through its reverse."""
    for i in range(1, len(front)-1):
        a, b = [0, i, i+1], [0, i+1, i]
        m.face(key, front[a], uv[a], smooth)
        m.face(key, back[b], uv[b], smooth)


def sheet(m, key, points, uv=None, two=False, smooth=True, down=False):
    """A grid of points[rows, columns, 3] as quads that face up (down: the other way); two adds the reverse.

    The reverse lies 2 mm behind: Blender drops a face that shares all its corners with another one."""
    p = np.asarray(points, float)
    if uv is None:
        across = np.r_[0., np.cumsum(np.linalg.norm(np.diff(p[len(p)//2], axis=0), axis=1))]
        along = np.r_[0., np.cumsum(np.linalg.norm(np.diff(p[:, p.shape[1]//2], axis=0), axis=1))]
        uv = np.stack(np.meshgrid(across, along), axis=-1)
    middle = p[1:, 1:]-p[:-1, :-1], p[1:, :-1]-p[:-1, 1:]
    flip = (np.cross(*middle)[..., 1].sum() < 0.) != down
    if two:
        out = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))*(-1. if flip else 1.)
        behind = p-.002*out/np.maximum(np.linalg.norm(out, axis=-1, keepdims=True), 1e-9)
    for j in range(p.shape[0]-1):
        for i in range(p.shape[1]-1):
            index = [(j, i), (j, i+1), (j+1, i+1), (j+1, i)]
            if np.linalg.norm(p[index[0]]-p[index[1]]) < 1e-6:
                index = index[1:]
            elif np.linalg.norm(p[index[2]]-p[index[3]]) < 1e-6:
                index = index[:3]
            # Row by column runs counter-clockwise seen from above. AC draws only that side.
            if flip:
                index.reverse()
            rows, cols = zip(*index)
            if two:
                two_sided(m, key, p[rows, cols], behind[rows, cols], uv[rows, cols], smooth)
            else:
                m.face(key, p[rows, cols], uv[rows, cols], smooth)


def tube(m, key, path, radius, sides=8, caps=True):
    """A round bar along a bent path, radius a number or one per point."""
    p = np.asarray(path, float)
    r = np.broadcast_to(radius, len(p))
    w = np.gradient(p, axis=0)
    w /= np.linalg.norm(w, axis=1, keepdims=True)
    # The path's own plane carries the ring around: a tyre never meets a direction along which its frame would flip.
    _, spread, axes = np.linalg.svd(p-p.mean(axis=0), full_matrices=True)
    ref = axes[2] if len(spread) > 1 and spread[1] > 1e-4 else (0., 1., 0.) if abs(w[0, 1]) < .9 else (1., 0., 0.)
    a = np.cross(w, ref)
    a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-6)
    b = np.cross(w, a)
    if m.lod:
        sides = min(sides, 4)
    t = np.linspace(0., tau, sides+1)
    rings = p[:, None]+r[:, None, None]*(np.cos(t)[None, :, None]*a[:, None]+np.sin(t)[None, :, None]*b[:, None])
    run = np.r_[0., np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    for j in range(len(p)-1):
        for i in range(sides):
            # Ring tangent crossed with the path points away from the core. AC culls the reverse.
            q = [(j, i), (j, i+1), (j+1, i+1), (j+1, i)]
            m.face(key, [rings[k] for k in q], [(t[k[1]]*r[j], run[k[0]])[::1 if key in GRAIN else -1] for k in q], True)
    if caps:
        for ring, order in ((rings[0], -1), (rings[-1], 1)):
            m.face(key, ring[:-1][::order], np.column_stack((np.cos(t[:-1]), np.sin(t[:-1])))[::order]*r[0])


def lathe(m, key, centre, outline, sides=16, smooth=True, squash=1.):
    """Turn (radius, height) points about the vertical through centre."""
    if m.lod:
        sides, outline = max(6, sides//2), outline[::2]+([outline[-1]] if len(outline) % 2 == 0 else [])
    t = np.linspace(0., tau, sides+1)
    c = np.asarray(centre, float)
    rings = [c+np.column_stack((r*np.cos(t), np.full(sides+1, y), squash*r*np.sin(t))) for r, y in outline]
    run = np.r_[0., np.cumsum([np.hypot(b[0]-a[0], b[1]-a[1]) for a, b in zip(outline, outline[1:])])]
    for j in range(len(rings)-1):
        wide = max(outline[j][0], outline[j+1][0])
        for i in range(sides):
            q = [rings[j][i], rings[j+1][i], rings[j+1][i+1], rings[j][i+1]]
            uv = [(t[i]*wide, run[j]), (t[i]*wide, run[j+1]), (t[i+1]*wide, run[j+1]), (t[i+1]*wide, run[j])]
            if outline[j][0] < 1e-6:
                q, uv = q[1:], uv[1:]
            elif outline[j+1][0] < 1e-6:
                q, uv = [q[0], q[1], q[3]], [uv[0], uv[1], uv[3]]
            m.face(key, q, uv, smooth)


def wall(m, key, x0, x1, y0, y1, z, holes=(), depth=.2, base=None):
    """The front wall at z with openings (x, sill, width, height). The reveal goes depth into the house.

    base: (height, key) of a painted or damp plinth, a course of the same wall."""
    xs = sorted({x0, x1, *(x+s*w/2. for x, _, w, _ in holes for s in (-1, 1))})
    ys = sorted({y0, y1, *(y for _, sill, _, h in holes for y in (sill, sill+h)), *((y0+base[0],) if base else ())})
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(ys, ys[1:]):
            if b-a < 1e-5 or d-c < 1e-5:
                continue
            u, v = (a+b)/2., (c+d)/2.
            if any(abs(u-x) < w/2. and sill < v < sill+h for x, sill, w, h in holes):
                continue
            paint = base[1] if base and v < y0+base[0] else key
            m.face(paint, [(b, c, z), (a, c, z), (a, d, z), (b, d, z)], [(-b, c), (-a, c), (-a, d), (-b, d)])
    for x, sill, w, h in holes:
        a, b, c, d, e = x-w/2., x+w/2., sill, sill+h, z+depth
        for q in ([(a, c, z), (a, c, e), (a, d, e), (a, d, z)], [(b, c, e), (b, c, z), (b, d, z), (b, d, e)],
                  [(a, d, z), (a, d, e), (b, d, e), (b, d, z)], [(a, c, e), (a, c, z), (b, c, z), (b, c, e)]):
            # The observer sees the inside of a reveal through the opening.
            m.quad(key, q[::-1])


def pane(m, key, x, y, z, w, h):
    """An upright panel facing the street."""
    m.face(key, [(x+w/2., y, z), (x-w/2., y, z), (x-w/2., y+h, z), (x+w/2., y+h, z)], [(0., 0.), (w, 0.), (w, h), (0., h)])


def strips(m, key, x, y, z, w, h, bars):
    """The casing, the middle post and the sash bars at heights bars of a distant window, flat."""
    for a, b in ((x-w/2.+.03, .06), (x, .05), (x+w/2.-.03, .06)):
        pane(m, key, a, y, z, b, h)
    for b in (.03, *bars, h-.03):
        pane(m, key, x, y+b-.03, z-.005, w, .06)


def leaf(m, key, x, y, z, w, h, swing, side):
    """A louvred shutter hinged at (x, z), opened by swing radians, reaching to side (-1 or 1)."""
    along = np.array([side*cos(swing), 0., -sin(swing)])
    out = np.cross(along, (0., 1., 0.))
    if out[2] > 0.:
        out = -out
    axes = np.stack((along, (0., 1., 0.), np.cross(along, (0., 1., 0.))))
    centre = np.array([x, y+h/2., z])+along*w/2.
    if m.lod:
        m.box(key, centre, (w, h, .04), axes)
        return
    for s in (-1, 1):
        m.box(key, centre+s*along*(w/2.-.035), (.07, h, .045), axes, grain=1)
        m.box(key, centre+(0., s*(h/2.-.04), 0.), (w, .08, .045), axes)
    m.box(key, centre, (w, .07, .045), axes)
    tilt = np.stack((axes[0], cos(.6)*axes[1]+sin(.6)*axes[2], cos(.6)*axes[2]-sin(.6)*axes[1]))
    count = int((h-.16)/.075)
    for k in range(count):
        m.box(key, centre+(0., -h/2.+.12+k*(h-.2)/count, 0.), (w-.12, .062, .010), tilt, skip=((0, 1), (0, -1)))


def window(m, x, y, z, w, h, frame="teak", shutters=None, lit=False, bars=False, rng=None):
    """Fill an opening of the front wall: casing, mullions, glass behind, optional louvred shutters and a grille."""
    rng = own(rng) if rng is not None else None
    swings = [float(rng.choice((.06, .12, .5, .9))) if rng is not None else .1 for _ in range(2)]
    pane(m, "window" if lit else "glass", x, y, z+.17, w, h)
    m.box(frame, (x, y-.04, z-.03), (w+.2, .08, .26), rng=rng)
    if shutters:
        for s, swing in zip((-1, 1), swings):
            leaf(m, shutters, x+s*w/2., y, z-.03, w/2., h, swing, s)
    if m.lod:
        # The white cross of a window is what one sees of it from afar. Flat strips stand in for the sash bars.
        strips(m, frame, x, y, z+.11, w, h, (h/3., h*2./3.))
        return
    for s in (-1, 1):
        m.box(frame, (x+s*(w/2.-.03), y+h/2., z+.10), (.06, h, .1), grain=1, rng=rng)
        m.box(frame, (x, y+h/2.+s*(h/2.-.03), z+.10), (w, .06, .1), rng=rng)
    m.box(frame, (x, y+h/2., z+.12), (.05, h, .05), grain=1, rng=rng)
    for k in range(1, 3):
        m.box(frame, (x, y+h*k/3., z+.13), (w, .035, .035), rng=rng)
    if bars:
        for k in range(1, int(w/.13)):
            tube(m, "dark", [(x-w/2.+k*.13, y, z+.02), (x-w/2.+k*.13, y+h, z+.02)], .008, 5, False)


def panels(m, x, z, w, h, y=0., key="teak", open_=0, rng=None):
    """The folding plank doors of an old trading house, some of them taken out to open the shop."""
    count = max(4, 2*round(w/1.05))
    pitch = w/count
    pane(m, "dark", x, y, z+.55, w, h)
    for k in range(count):
        u = x-w/2.+(k+.5)*pitch
        if abs(k-(count-1)/2.) < open_/2.:
            continue
        m.box(key, (u, y+h/2., z+.10), (pitch-.015, h, .05), grain=1, rng=rng)
        if m.lod:
            continue
        for low, tall in ((.12, .62), (.86, h-1.72), (h-.72, .56)):
            for s in (-1, 1):
                m.box(key, (u+s*(pitch/2.-.05), y+low+tall/2., z+.065), (.03, tall, .03), grain=1, rng=rng)
                m.box(key, (u, y+low+tall/2.+s*tall/2., z+.065), (pitch-.09, .03, .03), rng=rng)
        for i in range(4):
            m.box(key, (u, y+h-.66+.12*i, z+.06), (pitch-.12, .02, .02), rng=rng)
    m.box(key, (x, y+h+.07, z+.04), (w+.22, .16, .24), rng=rng)
    for s in (-1, 1):
        m.box(key, (x+s*(w/2.+.07), y+h/2., z+.04), (.15, h, .22), grain=1, rng=rng)
    m.box(key, (x, y+.05, z+.02), (w+.1, .1, .22), rng=rng)


def balustrade(m, a, b, y, style, height=.95):
    """A railing from a to b (x, z) at floor y: turned balusters, wrought iron or a masonry pattern."""
    a, b = np.array([a[0], y, a[1]]), np.array([b[0], y, b[1]])
    run = np.linalg.norm(b-a)
    axis = (b-a)/run
    up = np.array([0., 1., 0.])
    axes = np.stack((axis, up, np.cross(axis, up)))
    rail = {"iron": "dark", "turned": "lime", "breeze": "concrete", "steel": "steel", "wood": "teak"}[style]
    m.box(rail, (a+b)/2.+up*height, (run, .05 if style in ("iron", "steel") else .09, .05 if style in ("iron", "steel") else .16), axes)
    if m.lod:
        m.box(rail, (a+b)/2.+up*height*.5, (run, height*.55, .02), axes)
        return
    if style in ("iron", "steel"):
        m.box(rail, (a+b)/2.+up*.1, (run, .035, .035), axes)
        count = max(2, int(run/.13))
        for k in range(count+1):
            p = a+axis*run*k/count
            tube(m, rail, [p+up*.02, p+up*height], .009 if style == "iron" else .014, 5, False)
            if style == "iron" and k < count and k % 2 == 0:
                q = p+axis*run/count
                circle = [q+up*(.52+.115*sin(t))+axis*.115*cos(t) for t in np.linspace(0., tau, 13)]
                tube(m, rail, circle, .007, 4, False)
    elif style in ("turned", "wood"):
        count = max(2, int(run/.24))
        for k in range(count):
            p = a+axis*run*(k+.5)/count
            outline = [(.045, 0.), (.045, .10), (.022, .14), (.052, .30), (.058, .42), (.026, .62), (.022, .72), (.045, .76), (.045, height-.03)]
            lathe(m, rail, p, outline, 8)
    else:
        count = max(1, int(run/.40))
        size = run/count
        for k in range(count):
            p = a+axis*size*(k+.5)
            for s in (-1, 1):
                m.box(rail, p+up*height/2.+axis*s*(size/2.-.03), (.06, height, .10), axes, grain=1)
                d = unit(axis*size*s+up*height)
                m.box(rail, p+up*height/2., (np.hypot(size, height)*.92, .045, .08), np.stack((d, np.cross(axes[2], d), axes[2])))


def swept_roof(m, w, d, y, rise, key="tiles", lift=.55, ridge=None, over=.9, trim="lime", x=0., z=0., ends=True, rib=1.):
    """A hipped roof whose slopes sag and whose corners sweep up, with eaves tiles, hip ribs and a ridge.

    w, d: the walls it covers. rib: how thick the hip ribs and the ridge are compared with a hall's. ridge: half length of the ridge line (None: from the plan). lift: metres the corners rise."""
    hw, hd = w/2.+over, d/2.+over
    ridge = max(.25, hw-hd*.82) if ridge is None else ridge
    n, rows = (6, 3) if m.lod else (26, 9)
    u = np.linspace(-1., 1., n+1)
    t = np.linspace(0., 1., rows+1)[:, None]
    curl = np.abs(u)**4.5
    origin = np.array([x, y, z])

    def slope(half, reach, top):
        # Along the eave, then the depth towards the ridge. Corners also push outwards.
        edge = half+.30*lift*curl
        across = u*(edge*(1.-t)+top*t)
        out = (reach+.30*lift*curl)*(1.-t)
        high = lift*curl*(1.-t)**2.4+rise*(.42*t+.58*t**1.9)
        return across, high, out
    for side in range(4):
        half, reach, top = (hw, hd, ridge) if side % 2 == 0 else (hd, hw-ridge, 1e-7)
        across, high, out = slope(half, reach, top)
        if side % 2 == 0:
            s = -1. if side == 0 else 1.
            grid = np.stack((across, high, s*out), axis=-1)
        else:
            s = 1. if side == 1 else -1.
            grid = np.stack((s*(out+ridge), high, across), axis=-1)
        run = np.r_[0., np.cumsum(np.linalg.norm(np.diff(grid[:, n//2], axis=0), axis=1))]
        uv = np.stack((across, np.broadcast_to(run[:, None], across.shape)), axis=-1)
        sheet(m, key, grid+origin, uv)
        sheet(m, "plank", grid[:4]+origin-(0., .13, 0.), down=True)
        edge = grid[0]+origin
        sheet(m, trim, np.stack((edge-(0., .13, 0.), edge+(0., .01, 0.))), two=True)
        if m.lod:
            continue
        # The round tile at the foot of every course.
        length = np.linalg.norm(np.diff(edge, axis=0), axis=1).sum()
        at = np.linspace(0., 1., int(length/.29)+1)[1:-1]
        knots = np.linspace(0., 1., len(edge))
        inwards = unit((grid[1, n//2]-grid[0, n//2])*[1., .6, 1.])
        for f in at:
            p = np.array([np.interp(f, knots, c) for c in edge.T])
            m.log(key, p-inwards*.07+(0., .035, 0.), p+inwards*.25+(0., .06, 0.), .062, 7)
    # Hips from the ridge out to the raised corners, ending in a curl.
    for sx in (-1, 1):
        for sz in (-1, 1):
            f = np.linspace(1., 0., 4 if m.lod else 12)
            corner = np.stack((sx*(ridge*f+(hw+.30*lift)*(1.-f)), lift*(1.-f)**2.4+rise*(.42*f+.58*f**1.9)+.07, sz*(hd+.30*lift)*(1.-f)), axis=-1)
            path = list(corner+origin)
            if not m.lod:
                a = unit((path[-1]-path[-2])*[1., 0., 1.])
                path += [path[-1]+rib*(a*.16+(0., .12, 0.)), path[-1]+rib*(a*.24+(0., .32, 0.)), path[-1]+rib*(a*.17+(0., .46, 0.))]
            tube(m, trim, path, rib*np.array([.10]*(len(path)-3)+[.085, .06, .03]) if not m.lod else .1*rib, 7)
    m.box(trim, origin+(0., rise+.12*rib, 0.), (2.*ridge+.3*rib, .34*rib, .22*rib))
    if ends and not m.lod:
        for s in (-1, 1):
            tail = np.array([(.05, .22, 0.), (.30, .42, 0.), (.34, .72, 0.), (.14, .90, 0.), (-.03, .78, 0.)])*rib
            tube(m, trim, tail*[s, 1., 1.]+(s*ridge, rise, 0.)+origin, np.array([.13, .12, .10, .07, .04])*rib, 8)


def gable_roof(m, w, d, y, rise, key="tiles", over=.55, trim="lime", x=0., z=0., sag=.12, thick=.12, under="plank"):
    """A pitched roof with the ridge along X. The slopes sag a little, as old rafters do."""
    hw, hd = w/2.+over*.6, d/2.+over
    n, rows = (2, 2) if m.lod else (14, 6)
    u, t = np.linspace(-hw, hw, n+1), np.linspace(0., 1., rows+1)[:, None]
    origin = np.array([x, y, z])
    wave = sag*(1.-(u/hw)**2)
    drop = rise*over/hd
    for s in (-1., 1.):
        grid = np.stack(np.broadcast_arrays(u, -drop+(rise+drop)*t-sag*np.sin(pi*t)-wave*t, s*hd*(1.-t)), axis=-1)+origin
        sheet(m, key, grid)
        sheet(m, under, grid-(0., thick, 0.), down=True)
        sheet(m, trim, np.stack((grid[0]-(0., thick, 0.), grid[0]+(0., .01, 0.))), two=True)
        for end in (0, -1):
            sheet(m, trim, np.stack((grid[:, end]-(0., thick, 0.), grid[:, end]+(0., .02, 0.))), two=True)
        if key in ("tiles", "redtiles") and not m.lod:
            for f in np.linspace(-hw+.15, hw-.15, int(2*hw/.29)):
                p = np.array([f, -drop-.02, s*hd])+origin
                slope = unit(np.array([0., rise+drop, -s*hd]))
                m.log(key, p-slope*.06+(0., .04, 0.), p+slope*.24+(0., .05, 0.), .062, 7)
    m.box(trim if key in ("tiles", "redtiles") else key, origin+(0., rise+.03-sag*.7, 0.), (2.*hw, .20, .24))


def gable(m, key, w, y, rise, z, face=-1):
    """The triangle of wall under a pitched roof whose ridge runs along X, at x = z facing outwards."""
    corners = [(z, y, -w/2.), (z, y+rise, 0.), (z, y, w/2.)]
    if face < 0:
        corners = corners[::-1]
    p = np.array(corners)
    m.face(key, p, np.column_stack((p[:, 2], p[:, 1])))


def lantern(m, centre, size=.30, key="lantern_red", drop=.35):
    """A silk lantern with ribs, two caps and a tassel, hanging from drop metres above it."""
    c = np.asarray(centre, float)
    t = np.linspace(-1., 1., 5 if m.lod else 9)
    outline = [(size*(1.-.72*abs(v)**2.6), .78*size*v) for v in t]
    lathe(m, key, c, outline, 10 if m.lod else 14)
    if m.lod:
        m.box("gold", c-(0., 1.12*size, 0.), (.2*size, .8*size, .2*size))
        m.box("rope", c+(0., .8*size+drop/2., 0.), (.012, drop, .012))
        return
    for s in (-1, 1):
        lathe(m, "gold", c+(0., s*.80*size, 0.), [(0., -.04), (.32*size, -.035), (.32*size, .035), (0., .04)], 10)
    tube(m, "rope", [c+(0., .8*size, 0.), c+(0., .8*size+drop, 0.)], .006, 4, False)
    tube(m, "gold", [c-(0., .8*size, 0.), c-(0., 1.5*size, 0.)], [.022, .045], 6)


def awning(m, x, y, z, w, reach, key, drop=.35):
    """A corrugated or cloth canopy on two brackets, falling drop metres over reach."""
    grid = np.array([[(x+a*w/2., y-b*drop-.02*sin(9.*a), z-b*reach) for a in np.linspace(-1., 1., 9)] for b in (0., .5, 1.)])
    sheet(m, key, grid, two=True, smooth=False)
    if m.lod:
        return
    for s in (-1, 1):
        tube(m, "dark", [(x+s*(w/2.-.1), y-.75, z-.02), (x+s*(w/2.-.1), y-drop-.04, z-reach+.06)], .016, 5)
        tube(m, "dark", [(x+s*(w/2.-.1), y-.03, z-.02), (x+s*(w/2.-.1), y-drop-.03, z-reach+.06)], .016, 5)


def drum(m, centre, radius=.29, length=.88, key="drum", axis=(1., 0., 0.)):
    """A plastic float barrel with its two rolling hoops."""
    c, a = np.asarray(centre, float), unit(axis)
    f = np.array([-.5, -.46, -.18, -.17, -.13, -.12, .12, .13, .17, .18, .46, .5])
    r = radius*np.array([.86, 1., 1., 1.05, 1.05, 1., 1., 1.05, 1.05, 1., 1., .86])
    if m.lod:
        f, r = f[[0, -1]], np.array([radius, radius])
    tube(m, key, c+f[:, None]*length*a, r, 14)
