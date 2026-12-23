"""Build the Grand Prix design's models: blender -b -P tools/data/music/build_grandprix.py [-- [--preview DIR] [names ...]]

Everything is in glTF axes and metres, objects are named "<model> <finish>". songgpkit maps the finishes to surfaces, plain
colours and the painted sheet of grandprix_signs.py; V of a plain finish is the baked shade (grandprix_kit.bake).

- grandprix.glb: what stands along the road. x runs along it, y up, and every front looks at the road from z = 0, the
  collision line. Barriers come 4 m long and as "...long" of 8 m. "...far" is the same model without bolts and seams.
- grandprix_pitlane.glb: twenty garages of ten teams, the lounge with its podium and race control. x along the lane, z
  metres right of the race edge, as for every other pit (songalpinepit).
- grandprix_pitwall.glb: 8 m of pit wall in four variants, z across from its middle, the lane at +z.
- grandprix_pitstand.glb: the ten teams' stands on it.
- grandprix_gate.glb: x left, y up, z forward. Legs, beams of 20 m between them, signs, lamp pods with their lenses.

With --preview the named models are only rendered."""
from math import cos, pi, sin
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import grandprix_kit as kit  # noqa: E402
import grandprix_signs as signs  # noqa: E402
from grandprix_kit import Body, X, Y, Z, unit  # noqa: E402
from track.songgpcolours import PLAIN as COLOURS  # noqa: E402  (grandprix_signs adds src to the path)

ROOT = Path(__file__).resolve().parents[3]
MUSIC = ROOT/"assets/music"
BAY, FRONT, BACK = 9.6, 14.4, 22.5
CEILING, LOUNGE, ROOF = 3.95, 4.9, 8.7
NOMINAL = 20.
SHORT, LONG = 4., 8.
UPRIGHT = np.stack((Y, -X, Z))


def bolt(body, at, axis=-Z, size=.016, finish="steel"):
    """A domed bolt head on its washer."""
    s = size
    body.lathe(finish, at, [(1.7*s, 0.), (1.7*s, .15*s), (s, .2*s), (.95*s, .6*s), (.6*s, .95*s), (0., 1.05*s)], axis, sides=10)


def channel(body, finish, x, z, low, high, wide=.10, deep=.12, wall=.006, r=0.):
    """An upright C-shaped steel post, open to the back."""
    a, b, w = wide/2, deep, wall
    outline = [(-a, 0.), (a, 0.), (a, b), (a-w, b), (a-w, w), (-a+w, w), (-a+w, b), (-a, b)]
    post = Body()
    post.sweep(finish, [(p, q) for p, q in outline[::-1]], low, high, closed=True)
    body.put(post, (x, 0., z), UPRIGHT)


# ---------------------------------------------------------------- barriers

HALF = [(.156, .066), (.150, .078), (.136, .076), (.122, .052), (.108, .014), (.096, .001), (.080, .0), (.062, .001), (.050, .014),
        (.034, .056), (.020, .078), (.0, .082)]
WAVE = HALF+[(-y, z) for y, z in HALF[-2::-1]]


def beams(body, length, z=0., fine=True):
    """Three W-beams on steel posts every two metres, 1.07 m high, their faces at z."""
    h = length/2
    for middle in (.25, .58, .91):
        wave = [(middle+y, z+q) for y, q in (WAVE if fine else WAVE[1::3])]
        body.sweep("rail", wave, -h, h, crease=60.)
        body.sweep("rail", [(y, q+.004) for y, q in wave[::-1]], -h, h, crease=60.)
        if fine:
            # The next beam laps over this one and is held by eight bolts.
            for end in np.arange(-h+4., h+.1, 4.):
                body.sweep("rail", [(middle+(y-middle)*1.01, q-.004) for y, q in wave], end-.31, end, crease=60.)
                for dx in (-.26, -.18, -.12, -.05):
                    for dy in (-.107, .107):
                        bolt(body, (end+dx, middle+dy, z+.008), size=.012)
    for x in np.arange(-h+1., h, 2.):
        if not fine:
            body.box("steel", (x, .25, z+.21), (.10, 1.7, .12), r=0.)
            continue
        channel(body, "steel", x, z+.16, -.6, 1.10)
        for y in (.25, .58, .91):
            body.box("steel", (x, y, z+.122), (.09, .20, .076), r=.006)
            bolt(body, (x, y, z+.080), size=.014)


def catch(body, length, z, low, high=3.7, fine=True):
    """A catch fence from height low upwards that leans over the road at the top. Tubular posts every four metres."""
    h, bend = length/2, np.linspace(0., .9, 6)
    arc = [(high-.95+.75*sin(t), z-.75*(1-cos(t))) for t in bend]
    line = [(low, z), *arc, (arc[-1][0]+.28*cos(.9), arc[-1][1]-.28*sin(.9))]
    along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]
    for (a, b), u0, u1 in zip(zip(line, line[1:]), along, along[1:]):
        q = np.array([(h, *a), (-h, *a), (-h, *b), (h, *b)])
        n = unit(np.cross(q[1]-q[0], q[3]-q[0]))
        uv = [(h, u0), (-h, u0), (-h, u1), (h, u1)]
        for sign, order in ((1, [0, 1, 2, 3]), (-1, [3, 2, 1, 0])):
            body.add("wire", q+.004*sign*n, np.tile(sign*n, (4, 1)), uv, [order])
    path = [(0., z+.05) if k < 0 else (y, q+.05) for k, (y, q) in enumerate(line)]
    for x in np.arange(-h+2., h, 4.):
        body.tube("steel", [(x, -.5 if low < 1. else low, z+.05), *((x, *p) for p in path[1:])], .038, sides=14 if fine else 6)
        if fine and low >= 1.:
            body.box("steel", (x, low+.01, z+.05), (.2, .02, .2), r=.004)
            for dx in (-.07, .07):
                for dz in (-.07, .07):
                    bolt(body, (x+dx, low+.02, z+.05+dz), Y, .012)
    # Wire ropes hold the net between the posts.
    for t in np.linspace(.02, .985, 5):
        y, q = (np.interp(t*along[-1], along, [p[k] for p in line]) for k in (0, 1))
        body.tube("steel", [(-h, y, q+.012), (h, y, q+.012)], .007, sides=6 if fine else 3, caps=False, cell=9.)
        if fine:
            for x in np.arange(-h+2., h, 4.):
                body.box("iron", (x, y, q+.02), (.05, .035, .05), r=.004)


def rail(length, fine=True):
    body = Body()
    beams(body, length, fine=fine)
    return body


def fence(length, fine=True):
    """The guardrail with a catch fence behind it."""
    body = rail(length, fine)
    catch(body, length, .34, .95, fine=fine)
    return body


def blocks(body, length, z0, z1, top, fine=True, both=False):
    """Concrete blocks four metres long with chamfered edges, seen from z0. V of their surface is metres down the front."""
    h = length/2
    edge = .03
    outline = [(top, z0+edge), (top-edge, z0), (-.45, z0), (-.45, z1), (top-edge, z1), (top, z1-edge)]
    for x in np.arange(-h+2., h, 4.):
        body.sweep("block", outline, x-1.985, x+1.985, closed=True, caps=True)
        if fine:
            for dx in (-1.2, 1.2):
                body.box("dark", (x+dx, top+.001, .5*(z0+z1)), (.17, .008, .07), r=.003)
                body.tube("iron", [(x+dx-.05, top-.01, .5*(z0+z1)), (x+dx-.045, top+.02, .5*(z0+z1)), (x+dx+.045, top+.02, .5*(z0+z1)), (x+dx+.05, top-.01, .5*(z0+z1))], .008, 8)
            # A plate bolts each block to its neighbour.
            body.box("steel", (x+2., top+.006, .5*(z0+z1)), (.34, .012, .12), r=.003)
            for dx in (-.12, .12):
                bolt(body, (x+2.+dx, top+.012, .5*(z0+z1)), Y, .015)


def wall(length, advert=None, fine=True):
    """Concrete blocks with a catch fence on top, along the start straight."""
    body = Body()
    blocks(body, length, 0., .5, 1.05, fine)
    catch(body, length, .25, 1.05, 4.1, fine)
    if advert is not None:
        body.box("pearl", (0., .55, -.004), (7.94, .96, .012), r=.004)
        body.picture(f"ad{advert}", (0., .55, -.0112), 7.9, .92)
    return body


def tyre(finish, r, width, hollow=True, sides=16):
    """A tyre lying flat, its foot at y = 0. hollow: with the dark inside that one sees from above."""
    body, w, b, s = Body(), width, r*.60, r/.33
    body.lathe(finish, (0., 0., 0.), [(b, .012), (r-.06*s, .002), (r-.018*s, .022), (r, .055), (r, w-.055), (r-.018*s, w-.022), (r-.06*s, w-.002),
                                      (b+.02*s, w), (b, w-.016)], sides=sides, crease=60.)
    if hollow:
        body.lathe("black", (0., 0., 0.), [(b, w-.016), (r-.05*s, w*.6), (b, .012)], sides=sides, crease=70.)
    return body


def tyres(length, fine=True):
    """Strapped stacks of painted tyres with the guardrail behind them."""
    body, h, count = Body(), length/2, round(length*1.5)
    pitch = length/count
    r, w = pitch/2-.004, .21
    rng = np.random.default_rng(4)
    kinds = {(c, top): tyre(c, r, w, top) for c in ("white", "red", "rubber") for top in (True, False)}
    bumps = [(q, w*level+y) for level in range(5) for q, y in ((.88*r, .01), (r, .06), (r, w-.06))]+[(.88*r, 5*w), (.55*r, 5*w-.02), (0., 4.6*w)]
    for row, z in enumerate((r+.012, 3*r+.02)):
        for k in range(count):
            colour = ("white", "red")[(k//2) % 2] if row == 0 else "rubber"
            x = -h+(k+.5)*pitch
            if not fine:
                body.lathe(colour, (x, 0., z), bumps, sides=8, crease=80.)
                continue
            for level in range(5):
                turn = rng.uniform(0., 2*pi)
                axes = np.array([[cos(turn), 0., sin(turn)], [0., 1., 0.], [-sin(turn), 0., cos(turn)]])
                drift = rng.normal(0., .004, 2)
                body.put(kinds[colour, level == 4], (x+drift[0], w*level, z+max(drift[1], -.01)), axes)
    for y in (.30, .74):
        body.box("black", (0., y, .002), (length, .06, .008), r=.002 if fine else 0.)
        if fine:
            for x in np.arange(-h+1., h, 2.):
                body.box("steel", (x, y, -.006), (.09, .08, .012), r=.004)
    beams(body, length, 4*r+.10, fine)
    return body


def hoarding(k, fine=True):
    """A sponsor's board 8 m long on a braced frame behind the guardrail."""
    body = Body()
    r = .006 if fine else 0.
    body.box("pearl", (0., 1.72, .75), (7.92, 1.02, .03), r=r)
    body.picture(f"ad{k}", (0., 1.72, .734), 7.86, .98)
    for y in (1.30, 2.12):
        body.box("steel", (0., y, .79), (7.9, .05, .05), r=r)
    for x in (-3.4, -1.1, 1.1, 3.4):
        body.box("steel", (x, .9, .84), (.06, 2.8, .06), r=r)
        body.beam("steel", (x, 1.95, .86), (x, -.3, 1.7), .05, .05, r=r)
        if fine:
            for y in (1.30, 2.12):
                bolt(body, (x, y, .765), size=.012)
    return body


# ---------------------------------------------------------------- boards and posts

def metre(distance, fine=True):
    """A braking board of light foam on two slim posts, which break off when a car hits them."""
    body, r = Body(), .02 if fine else 0.
    body.box("white", (0., 1.42, .04), (.98, 1.30, .07), r=r)
    body.picture(f"b{distance}", (0., 1.42, .003), .93, 1.25)
    for x in (-.32, .32):
        body.box("pearl", (x, .4, .05), (.045, 1.7, .03), r=r/4)
        if fine:
            body.lathe("black", (x, -.02, .05), [(.07, 0.), (.07, .03), (.045, .05), (.04, .09), (0., .09)], sides=16)
            body.box("steel", (x, 1.42, .08), (.05, 1.2, .012), r=.003)
            for y in (.95, 1.89):
                bolt(body, (x, y, .003), size=.01)
    return body


def number(k, fine=True):
    """A corner's number on a post behind the barrier."""
    body, r = Body(), .012 if fine else 0.
    body.tube("steel", [(0., -.6, .64), (0., 2.62, .64)], .034, 14 if fine else 6)
    body.box("white", (0., 2.15, .58), (.88, .88, .03), r=r)
    body.picture(f"c{k}", (0., 2.15, .5635), .84, .84)
    if fine:
        for y in (1.9, 2.4):
            body.box("steel", (0., y, .625), (.12, .04, .06), r=.004)
        body.lathe("black", (0., 2.62, .64), [(.036, 0.), (.036, .02), (.02, .034), (0., .036)], sides=14)
    return body


def extinguisher(body, x, y, z):
    """A red fire extinguisher with its hose."""
    body.lathe("red", (x, y, z), [(.0, 0.), (.075, 0.), (.082, .012), (.082, .42), (.07, .47), (.035, .505), (.03, .53)], sides=20, crease=50.)
    body.lathe("black", (x, y+.53, z), [(.03, 0.), (.03, .03), (.0, .035)], sides=12)
    body.box("black", (x, y+.58, z-.03), (.022, .02, .13), r=.006)
    body.box("chrome", (x, y+.555, z-.02), (.03, .03, .08), r=.006)
    body.tube("black", [(x+.02, y+.55, z), (x+.09, y+.53, z), (x+.11, y+.44, z), (x+.105, y+.2, z), (x+.10, y+.1, z)], .012, 8)
    body.box("white", (x, y+.27, z-.082), (.09, .13, .004), r=.001)


def marshal(fine=True):
    """A marshals' cabin on a concrete slab: clad walls, a window front, fire extinguishers, flags in their holder, a light panel."""
    body, r = Body(), .012 if fine else 0.
    y0 = .42
    body.box("concrete", (0., y0/2-.3, 2.1), (3.6, y0+.6, 2.4), r=.03 if fine else 0.)
    ribbed(body, "orange", 3.0, 2.25, (0., y0+1.125, 3.16), np.stack((X, Y, Z)), fine)
    for s in (-1, 1):
        ribbed(body, "orange", 2.0, 2.25, (s*1.5, y0+1.125, 2.16), np.stack((-s*Z, Y, s*X)), fine)
        body.box("cream", (s*1.47, y0+1.12, 2.16), (.03, 2.36, 1.94), r=0.)
        body.box("white", (s*1.5, y0+1.13, 1.16), (.10, 2.3, .10), r=r)
        body.box("white", (s*1.5, y0+1.13, 3.16), (.12, 2.3, .12), r=r)
    body.box("cream", (0., y0+1.12, 3.13), (2.9, 2.36, .03), r=0.)
    ribbed(body, "orange", 2.9, .95, (0., y0+.475, 1.14), np.stack((-X, Y, -Z)), fine)
    body.box("cream", (0., y0+.475, 1.19), (2.9, .95, .03), r=0.)
    body.box("white", (0., y0+.99, 1.14), (3.0, .07, .16), r=r)
    body.box("white", (0., y0+2.24, 1.14), (3.0, .10, .10), r=r)
    # Roof with a drip edge and a gutter.
    body.box("white", (0., y0+2.38, 2.06), (3.7, .14, 2.9), r=.02 if fine else 0.)
    body.box("grey", (0., y0+2.47, 2.06), (3.5, .05, 2.7), r=r)
    body.box("white", (1.02, y0+.50, 1.10), (.60, .60, .02), r=.004 if fine else 0.)
    body.picture("marshal", (1.02, y0+.50, 1.085), .56, .56)
    if fine:
        for k in range(3):
            extinguisher(body, -1.2+.24*k, y0+.02, .98)
        # Furled flags in a tube holder beside the window.
        for k, colour in enumerate(("yellow", "blue", "green", "red", "white")):
            foot, top = np.array((1.66+.02*k, y0+.5, 1.3+.13*k)), np.array((1.72+.05*k, y0+1.95, 1.26+.15*k))
            body.tube("cream", [foot, top], .012, 8)
            axis = unit(top-foot)
            body.lathe(colour, foot+.75*axis, [(.014, 0.), (.03, .05), (.045, .3), (.035, .55), (.014, .62)], axis, sides=12, crease=60.)
        body.box("dark", (1.68, y0+.5, 1.56), (.12, .12, .8), r=.01)
        body.box("wood", (0., y0+.95, 1.45), (2.8, .04, .5), r=.008)
        body.lathe("dark", (.6, y0+.97, 1.45), [(.03, 0.), (.032, .16), (.026, .17), (.02, .23), (0., .24)], sides=12)
    # The light panel that repeats the flags.
    body.tube("steel", [(-2.2, -.5, .75), (-2.2, 2.55, .75)], .045, 16 if fine else 6)
    body.box("black", (-2.2, 2.3, .66), (.82, .82, .12), r=r)
    if fine:
        for i in range(8):
            for j in range(8):
                body.lathe("dark", (-2.2+(i-3.5)*.095, 2.3+(j-3.5)*.095, .60), [(.036, 0.), (.036, .014), (.028, .014), (.018, .004), (0., .002)], -Z, sides=8)
    return body


def ribbed(body, finish, width, height, centre, axes, fine=True, pitch=.25, depth=.035):
    """A wall of trapezoidal sheet metal, its ribs upright. axes: rows across, up and out of the wall."""
    a = np.array(axes, float)
    piece = Body()
    if not fine:
        piece.quad(finish, [(-width/2, -height/2, 0.), (width/2, -height/2, 0.), (width/2, height/2, 0.), (-width/2, height/2, 0.)])
    else:
        x, line = -width/2, []
        while x < width/2-1e-6:
            line += [(p, q) for p, q in ((x, 0.), (x+.10, 0.), (x+.125, depth), (x+.225, depth)) if p < width/2]
            x += pitch
        line.append((width/2, 0.))
        # Along the height, with its outside at +z.
        strip = Body()
        strip.sweep(finish, line, -height/2, height/2)
        piece.put(strip, (0., 0., 0.), np.stack((Y, X, Z)))
    if np.linalg.det(a) < 0:
        a[0] = -a[0]
    body.put(piece, centre, a)


# ---------------------------------------------------------------- grandstands

def seat(finish, fine=True):
    """A folding plastic seat, its front edge at z = 0 and its pan at y = 0."""
    body = Body()
    shell = [(.46, .44), (.30, .395), (.12, .355), (.04, .32), (.0, .24), (.0, .14), (.012, .04), (-.02, -.008)]
    if not fine:
        body.sweep(finish, [shell[0], shell[2], shell[4], shell[6]], -.215, .215, crease=60.)
        return body
    # The shell is 15 mm thick and closed all around: from the road one sees fronts, from the stairs backs.
    inner = [(y-.012, z+.012) for y, z in shell]
    body.sweep(finish, shell+inner[::-1], -.215, .215, crease=60., closed=True)
    for x in (-.215, .215):
        for (p, q), (u, v) in zip(zip(shell, inner), zip(shell[1:], inner[1:])):
            corners = [(x, *p), (x, *q), (x, *v), (x, *u)]
            body.quad(finish, corners if x > 0 else corners[::-1])
    body.box("dark", (0., -.05, .30), (.06, .09, .16), r=0.)
    return body


def terraces(body, length, rows, first, colours, fine=True, rise=.42, tread=.82, start=1.2):
    """Concrete steps with rows of seats, aisles every 12 m. Returns height and depth of the last row's back edge."""
    h = length/2
    aisles = np.arange(-h+6., h, 12.)
    kinds = {c: seat(c, fine) for c in colours}
    edges = np.r_[-h, np.repeat(aisles, 2)+np.tile([-.62, .62], len(aisles)), h].reshape(-1, 2)
    for r in range(rows):
        y, z = first+rise*r, start+tread*r
        body.box("concrete", (0., y-.21, z+.44), (length, .42, .88), r=.02 if fine else 0., cell=4.)
        for k, (a, b) in enumerate(edges):
            count = int((b-a-.1)/.5)
            for i in range(count):
                body.put(kinds[colours[(k+(r+i)//9) % len(colours)] if len(colours) > 1 else colours[0]],
                         (.5*(a+b)+(i-(count-1)/2)*.5, y+.43, z+.30))
            if fine:
                body.box("steel", (.5*(a+b), y+.34, z+.66), (b-a-.2, .05, .05), r=.006)
                for x in np.linspace(a+.3, b-.3, max(2, round((b-a)/2.))):
                    body.box("steel", (x, y+.17, z+.70), (.05, .34, .05), r=0.)
        for x in aisles:
            body.box("concrete", (x, y-rise+.31, z-.20), (1.14, .20, .42), r=.012 if fine else 0.)
            body.box("yellow", (x, y+.004, z+.05), (1.14, .012, .06), r=0.)
            body.box("yellow", (x, y-rise+.414, z-.38), (1.14, .012, .05), r=0.)
    return first+rise*(rows-1), start+tread*rows


def railing(body, x0, x1, y, z, fine=True, posts=2., along=X, height=1.05):
    """A tubular handrail from x0 to x1 along an axis through (y, z)."""
    def at(s, dy):
        return np.array((s, y+dy, z)) if along is X else np.array((z, y+dy, s))
    for dy in (height, .55*height):
        body.tube("steel", [at(x0, dy), at(x1, dy)], .021 if dy == height else .014, 10 if fine else 5, cell=9. if not fine else 1.1)
    for s in np.linspace(x0, x1, max(2, round(abs(x1-x0)/posts)+1)):
        body.tube("steel", [at(s, -.05), at(s, height)], .021, 10 if fine else 5)


def grandstand(fine=True):
    """The covered main stand, 48 m long: sixteen rows under a cantilevered roof on tubular girders."""
    body, length, h = Body(), 48., 24.
    first, rows = 2.2, 16
    r = .015 if fine else 0.
    top, back = terraces(body, length, rows, first, ("blue", "white"), fine)
    body.box("concrete", (0., first/2-1.9, 1.0), (length, first+4.2, .3), r=r, cell=4.)
    # Parapet with sponsors in front of the first row.
    for x in np.arange(-h+4., h, 8.):
        body.box("white", (x, first+.40, .80), (7.97, 1.02, .06), r=r)
    for k, x in enumerate((-20., -12., -4., 4., 12., 20.)):
        body.picture("stand" if k in (2, 3) else f"ad{(k*3+1) % 8}", (x, first+.42, .768), 7.4, .90)
    railing(body, -h, h, first+.2, .86, fine)
    # Raking side walls, the walkway behind the last row and the clad rear.
    for s in (-1, 1):
        n = 9
        line = [(z, first+.95+(z-1.2)/(back-1.2)*(top-first)) for z in np.linspace(1.0, back, n)]
        for (za, ya), (zb, yb) in zip(line, line[1:]):
            for side in (-1, 1):
                x = s*h+side*.10
                q = [(x, -4., za), (x, -4., zb), (x, yb, zb), (x, ya, za)]
                body.quad("concrete", q if side < 0 else q[::-1], cell=5.)
            body.quad("concrete", [(s*h+.1, ya, za), (s*h-.1, ya, za), (s*h-.1, yb, zb), (s*h+.1, yb, zb)], cell=5.)
        body.quad("concrete", [(s*h+.1, -4., 1.), (s*h-.1, -4., 1.), (s*h-.1, first+.79, 1.), (s*h+.1, first+.79, 1.)], cell=5.)
        railing(body, back, back+2.8, top, s*h, fine, along=Z)
    body.box("concrete", (0., top-.15, back+1.5), (length, .3, 3.), r=r, cell=4.)
    ribbed(body, "pearl", length, top+4.3+4., (0., .5*(top+4.3-4.), back+3.02), np.stack((-X, Y, Z)), fine, pitch=.5, depth=.05)
    ribbed(body, "pearl", length, 4.3, (0., top+2.15, back+2.96), np.stack((X, Y, -Z)), fine, pitch=.5, depth=.05)
    # Roof: ribbed sheet on girders, open to the road, lamps under its front edge.
    front, low, high = 1.0, top+4.6, top+6.7
    slope = unit(np.array((0., low-high, back+3.4-front)))
    middle, deep = np.array((0., .5*(low+high), .5*(front+back+3.4))), np.hypot(low-high, back+3.4-front)
    up = np.cross(slope, X)
    up *= np.sign(up[1])
    ribbed(body, "white", length+1.2, deep, middle, np.stack((X, slope, -up)), fine, pitch=.5, depth=.05)
    ribbed(body, "pearl", length+1.2, deep, middle+.16*up, np.stack((X, slope, up)), fine, pitch=.5, depth=.05)
    body.box("red", (0., high+.05, front-.02), (length+1.3, .52, .08), r=r)
    body.box("white", (0., low+.08, back+3.42), (length+1.3, .36, .08), r=r)
    for x in np.arange(-h, h+.1, 8.):
        girder(body, (x, low-.35, back+2.8), (x, high-.30, front+.3), 1.1, fine)
        body.box("steel", (x, .5*(top+low)-.2, back+2.72), (.26, low-top-.2, .34), r=r)
        body.tube("steel", [(x, top+.1, back+2.5), (x, high-1.4, back-4.2)], .09, 14 if fine else 6)
        if fine:
            body.box("steel", (x, top+.02, back+2.72), (.5, .04, .5), r=.006)
            for dx in (-.18, .18):
                for dz in (-.18, .18):
                    bolt(body, (x+dx, top+.04, back+2.72+dz), Y, .025)
    for z in np.linspace(front+1., back+2.6, 6):
        y = np.interp(z, [front, back+3.4], [high, low])-.10
        body.box("steel", (0., y, z), (length+.8, .14, .07), r=r/2, cell=4.)
    for x in np.arange(-h+4., h, 8.):
        body.box("dark", (x, high-.42, front+.9), (1.5, .12, .26), r=r)
        body.box("cold", (x, high-.487, front+.9), (1.4, .012, .2), r=0.)
        body.box("dark", (x+2.2, high-.55, front+1.4), (.5, .34, .30), r=r)
    return body


def girder(body, a, b, depth, fine=True):
    """A triangular girder of tubes tapering from a (deep) to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    down = np.array((0., -depth, 0.))
    count = max(3, round(np.linalg.norm(b-a)/1.6))
    body.tube("steel", [a, b], .07, 12 if fine else 5)
    low = [a+(b-a)*t+down*(1-t)**.8 for t in np.linspace(0., 1., count+1)]
    body.tube("steel", low, .06, 12 if fine else 5)
    for k in range(count):
        p, q = a+(b-a)*k/count, a+(b-a)*(k+1)/count
        body.tube("steel", [p, low[k+1]] if k % 2 else [low[k], q], .035, 8 if fine else 4, caps=False)
        if fine:
            body.tube("steel", [q, low[k+1]], .03, 8, caps=False)


def bleachers(fine=True):
    """An open stand of ten rows on steel scaffolding, 32 m long, for the outside of a corner."""
    body, length, h = Body(), 32., 16.
    first, rows = 1.6, 10
    r = .01 if fine else 0.
    aisles = np.arange(-h+4., h, 8.)
    kinds = {c: seat(c, fine) for c in ("red", "pearl")}
    for k in range(rows):
        y, z = first+.42*k, 1.2+.82*k
        for x in np.arange(-h+1., h, 2.):
            body.box("steel", (x, y-.03, z+.41), (1.985, .06, .80), r=r)
        body.box("steel", (0., y-.24, z+.02), (length, .30, .03), r=0., cell=4.)
        for i, x in enumerate(np.arange(-h+.3, h-.1, .5)):
            if abs(x-aisles).min() > .62:
                body.put(kinds["red" if (i//16) % 2 else "pearl"], (x, y+.43, z+.30))
        for x in aisles:
            body.box("yellow", (x, y+.004, z+.05), (1.1, .012, .06), r=0.)
        if fine:
            body.box("steel", (0., y+.34, z+.66), (length-.2, .05, .05), r=.006, cell=4.)
    top, back = first+.42*(rows-1), 1.2+.82*rows
    for k, x in enumerate((-12., -4., 4., 12.)):
        body.box("white", (x, first+.35, .95), (7.96, .98, .05), r=r)
        body.picture(f"ad{(k*5+2) % 8}", (x, first+.35, .923), 7.4, .88)
    # Scaffolding: standards, ledgers and braces with their couplers and base plates.
    s = 10 if fine else 5
    for x in np.arange(-h, h+.1, 2.):
        for z in np.arange(1.3, back+.1, 2.02):
            y = first+(z-1.2)/.82*.42-.32
            body.tube("steel", [(x, -3., z), (x, y, z)], .024, s, caps=False, cell=9. if not fine else 1.1)
        body.tube("steel", [(x, first-.35, 1.3), (x, top-.1, back-.4)], .024, s, caps=False)
        if (x/2) % 2 == 0:
            body.tube("steel", [(x, .1, 1.3), (x, top-.4, back-.3)], .024, s, caps=False)
    for z in np.arange(1.3, back+.1, 2.02):
        for y in np.arange(.3, first+(z-1.2)/.82*.42-.5, 1.4):
            body.tube("steel", [(-h, y, z), (h, y, z)], .024, s, cell=9. if not fine else 2.)
    for x in np.arange(-h, h-.1, 8.):
        body.tube("steel", [(x, .2, back-.1), (x+4., top-.4, back-.1)], .024, s, caps=False)
        body.tube("steel", [(x+8., .2, back-.1), (x+4., top-.4, back-.1)], .024, s, caps=False)
    railing(body, -h, h, top, back-.05, fine, height=1.5)
    for s in (-1, 1):
        for dy in (.55, 1.05):
            body.tube("steel", [(s*h, first+dy, 1.3), (s*h, top+dy, back-.05)], .02, 10 if fine else 5)
        for k in range(rows):
            body.tube("steel", [(s*h, first+.42*k, 1.4+.82*k), (s*h, first+.42*k+1.05, 1.4+.82*k)], .018, 8 if fine else 4)
    return body


# ---------------------------------------------------------------- furniture of the pits

def wheel(stripe, plain=False):
    """A slick on its rim lying on its side, the outer face up: tyre with the compound's coloured band, ten spokes, one nut.

    plain: the tyre alone, for a stack's lower wheels."""
    body = tyre("rubber", .335, .32, hollow=False, sides=20)
    if plain:
        return body
    body.lathe(stripe, (0., .3185, 0.), [(.292, 0.), (.292, .003), (.268, .003), (.268, 0.)], sides=20)
    body.lathe("dark", (0., 0., 0.), [(.224, .318), (.212, .322), (.205, .315), (.205, .05), (0., .05)], sides=20, crease=60.)
    for k in range(10):
        t = 2*pi*k/10
        d = np.array((cos(t), 0., sin(t)))
        body.beam("iron", .045*d+.255*Y, .21*d+.295*Y, .028, .03, r=0.)
    body.lathe("iron", (0., .2, 0.), [(.06, 0.), (.06, .075), (.045, .09), (0., .09)], sides=12)
    body.lathe("red", (0., .285, 0.), [(.03, 0.), (.028, .035), (.014, .04), (0., .015)], sides=6, crease=20.)
    return body


def cabinet(colour, width=1.12, drawers=6):
    """A tool cabinet with its drawers to -z, on castors."""
    body = Body()
    body.box(colour, (0., .52, 0.), (width, .82, .60), r=.02)
    body.box("dark", (0., .955, 0.), (width+.03, .05, .64), r=.015)
    for k in range(drawers):
        high = .09 if k > 1 else .15
        y = .19+.15*k if k < 2 else .46+.105*(k-2)
        body.box(colour, (0., y, -.305), (width-.10, high, .022), r=.006, skip=((2, 1),))
        body.box("chrome", (0., y+high/2-.018, -.322), (width-.22, .014, .02), r=0.)
    for x in (-width/2+.12, width/2-.12):
        for z in (-.2, .2):
            body.tube("black", [(x-.02, .055, z), (x+.02, .055, z)], .055, 10)
    return body


def monitor(name, width=1.1):
    """A flat screen facing -z, hung at its middle."""
    body, high = Body(), width*.59
    body.box("black", (0., 0., .02), (width+.04, high+.04, .045), r=.012)
    body.box("dark", (0., 0., .055), (width*.5, high*.5, .04), r=.012)
    body.picture(name, (0., 0., -.0035), width, high, finish="signlit")
    return body


def stool():
    """A bar stool on a round foot."""
    body = Body()
    body.lathe("chrome", (0., 0., 0.), [(.215, 0.), (.22, .008), (.20, .018), (.05, .035), (.026, .06), (.026, .60)], sides=16, crease=50.)
    body.tube("chrome", [(.15*cos(t), .27, .15*sin(t)) for t in np.linspace(0., 2*pi, 15)], .009, 5, caps=False)
    body.tube("chrome", [(-.15, .27, 0.), (.15, .27, 0.)], .008, 5, caps=False)
    body.lathe("black", (0., .60, 0.), [(.0, 0.), (.16, .0), (.20, .05), (.18, .088), (0., .092)], sides=16, crease=70.)
    return body


def table():
    """A bar table with two glasses."""
    body = Body()
    body.lathe("dark", (0., 0., 0.), [(.27, 0.), (.275, .01), (.25, .022), (.05, .04), (.032, .07), (.032, 1.04)], sides=18, crease=50.)
    body.lathe("white", (0., 1.04, 0.), [(0., 0.), (.35, 0.), (.36, .01), (.36, .028), (.35, .038), (0., .038)], sides=24)
    for x, z in ((.15, .06), (-.13, -.10)):
        body.lathe("glass", (x, 1.08, z), [(.032, 0.), (.005, .012), (.005, .09), (.034, .14), (.032, .21)], sides=10, crease=60.)
    return body


def sofa(colour):
    """A lounge sofa for three, its front to -z."""
    body = Body()
    body.box(colour, (0., .26, 0.), (2.1, .24, .82), r=.05)
    for x in (-.62, 0., .62):
        body.box(colour, (x, .43, -.05), (.61, .16, .66), r=.055)
        body.box(colour, (x, .66, .28), (.61, .44, .20), np.stack((X, unit(Y+.18*Z), unit(Z-.18*Y))), r=.07)
    for s in (-1, 1):
        body.box(colour, (s*1.05, .40, 0.), (.20, .46, .84), r=.06)
        for z in (-.32, .32):
            body.tube("chrome", [(s*.95, 0., z), (s*.95, .15, z)], .018, 10)
    return body


def bottle(finish="bottle"):
    body = Body()
    body.lathe(finish, (0., 0., 0.), [(.038, 0.), (.038, .19), (.030, .225), (.015, .25), (.015, .325), (0., .326)], sides=9, crease=50.)
    body.lathe("cream", (0., .06, 0.), [(.0385, 0.), (.0385, .09)], sides=9)
    return body


def cup(finish="chrome"):
    """A winner's cup with two handles."""
    body = Body()
    body.box("black", (0., .04, 0.), (.17, .08, .17), r=.012)
    body.lathe(finish, (0., .08, 0.), [(.06, 0.), (.06, .015), (.02, .04), (.016, .10), (.03, .13), (.085, .20), (.115, .32), (.125, .40), (.118, .40), (.08, .22), (0., .16)], sides=30, crease=55.)
    for s in (-1, 1):
        body.tube(finish, [(s*.11, .44, 0.), (s*.17, .45, 0.), (s*.20, .40, 0.), (s*.17, .32, 0.), (s*.09, .28, 0.)], .009, 8)
    return body


def flag(colour, second):
    """A flag 1.9 m wide on a pole of 5 m, blowing along +x."""
    body = Body()
    body.lathe("white", (0., 0., 0.), [(.045, 0.), (.028, 5.), (.05, 5.02), (.05, 5.08), (0., 5.1)], sides=14)
    s, t = np.linspace(0., 1., 25), np.linspace(0., 1., 8)
    ss, tt = np.meshgrid(s, t)
    z = .16*ss**.7*np.sin(9.*ss+1.2*tt)
    p = np.stack((.03+1.85*ss, 3.75+1.2*tt-.12*ss**1.5, z), axis=2)
    n = unit(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))
    quads = kit._lattice(8, 25)
    band = np.repeat(np.arange(7) == 3, 24)
    for sign in (1, -1):
        for finish, part in ((colour, ~band), (second, band)):
            q = quads[part]
            body.add(finish, (p+sign*.003*n).reshape(-1, 3), sign*n.reshape(-1, 3), np.zeros((200, 2)), q if sign > 0 else q[:, ::-1])
    return body


# ---------------------------------------------------------------- the pit building

def panels(body, finish, a, b, low, high, normal, count, r=.008, thick=.03):
    """Wall panels with open joints between the points a and b (x, z), from low to high, facing normal."""
    a, b = np.array((a[0], 0., a[1])), np.array((b[0], 0., b[1]))
    along = unit(b-a)
    step = np.linalg.norm(b-a)/count
    n = np.asarray(normal, float)
    axes = np.stack((along, Y, np.cross(along, Y)))
    front = 1 if np.dot(axes[2], n) > 0 else -1
    hidden = [(k, sign) for k in range(3) for sign in (-1, 1) if (k, sign) != (2, front)]
    for k in range(count):
        body.box(finish, a+(k+.5)*step*along+Y*.5*(low+high)-thick/2*n, (step-.012, high-low-.012, thick), axes, r=r, skip=hidden)
    # A dark sheet closes the joints.
    q = [p+y*Y-(r+.002)*n for p, y in ((a, low), (b, low), (b, high), (a, high))]
    body.quad("dark", q if front > 0 else q[::-1], cell=9.)


def garage(body, inside, x, k, rng, kinds):
    """One garage around x, open to the lane: panelled walls in the team's colours in body, its lamps, tools and wheels in inside."""
    team = k//2
    half, back = BAY/2-.3, BACK-.3
    colour, second = f"team{team}", f"second{team}"
    # Walls and a ceiling of tiles.
    for low, high, paint in ((0., .18, "dark"), (.18, 1.15, "white"), (1.15, 1.55, colour), (1.55, CEILING, "white")):
        for s in (-1, 1):
            panels(body, paint, (x+s*half, FRONT+.1), (x+s*half, back), low, high, -s*X, 4)
        panels(body, paint, (x-half, back), (x+half, back), low, high, -Z, 4)
    for i in range(6):
        for j in range(5):
            body.box("white", (x-half+(i+.5)*1.5, CEILING-.01, FRONT+.1+(j+.5)*(back-FRONT-.1)/5), (1.488, .03, (back-FRONT-.1)/5-.012), r=.006,
                     skip=((0, -1), (0, 1), (1, 1), (2, -1), (2, 1)))
    body.quad("dark", [(x-half, CEILING-.015, FRONT+.1), (x+half, CEILING-.015, FRONT+.1), (x+half, CEILING-.015, back), (x-half, CEILING-.015, back)], cell=9.)
    # The roller door is up in its casing.
    body.box("dark", (x, CEILING-.17, FRONT+.32), (BAY-.62, .34, .40), r=.03)
    body.box("steel", (x, CEILING-.36, FRONT+.24), (BAY-.7, .07, .05), r=.01)
    for s in (-1, 1):
        body.box("steel", (x+s*(half-.04), (CEILING-.3)/2, FRONT+.22), (.08, CEILING-.3, .12), r=.01)
    # The partition before the engineers' room, with the team's sign and screens.
    wall = back-1.7
    for dx in (-2.4, 0., 2.4):
        body.box(colour, (x+dx, 1.5, wall), (2.38, 3.0, .10), r=.03)
    body.box(second, (x, 3.03, wall), (7.2, .06, .14), r=.015)
    body.picture(f"team{team}", (x, 2.55, wall-.053), 5.6, .70)
    for dx, name in ((-1.75, "timing"), (0., "map"), (1.75, "timing")):
        body.put(kinds[name], (x+dx, 1.55, wall-.09))
    # A lighting rig hangs over the car's place.
    rig = CEILING-.55
    for dx in (-2.1, 2.1):
        inside.box("black", (x+dx, rig, FRONT+3.4), (.14, .10, 5.0), r=.015)
        inside.box("cold", (x+dx, rig-.052, FRONT+3.4), (.10, .008, 4.9), r=0.)
        for z in (FRONT+1.2, FRONT+5.6):
            inside.tube("steel", [(x+dx, rig+.05, z), (x+dx, CEILING-.02, z)], .008, 8)
    for z in (FRONT+1.0, FRONT+5.8):
        inside.box("black", (x, rig, z), (4.2, .10, .14), r=.015)
        inside.box("cold", (x, rig-.052, z), (4.0, .008, .10), r=0.)
    for dx in (-1.1, 0., 1.1):
        # Air hoses hang down in coils.
        path = [(x+dx+.05*cos(t), rig-.05-.018*t, FRONT+3.4+.05*sin(t)) for t in np.linspace(0., 12*pi, 61)]
        inside.tube(("red", "blue", "yellow")[int(round(dx/1.1))+1], path, .007, 4)
    inside.quad("lamp", [(x-.4, rig+.02, FRONT+3.1), (x+.4, rig+.02, FRONT+3.1), (x+.4, rig+.02, FRONT+3.7), (x-.4, rig+.02, FRONT+3.7)])
    # Tool cabinets along one wall with a bench on them, wheels along the other.
    side = np.stack((-Z, Y, X))
    for j in range(4):
        inside.put(kinds[f"cabinet{team}"], (x+half-.36, 0., FRONT+1.45+1.16*j), side)
    inside.box("steel", (x+half-.07, 1.75, FRONT+3.2), (.04, 1.0, 4.4), r=.01)
    for j in range(16):
        high = rng.uniform(.16, .42)
        inside.box("chrome" if j % 3 else "red", (x+half-.11, 2.15-high/2, FRONT+1.25+.26*j), (.02, high, .035), r=0.)
    for j in range(3):
        z = FRONT+1.35+.80*j
        for level in range(4 if j < 2 else 3):
            top = level == (3 if j < 2 else 2)
            inside.put(kinds[("red", "yellow", "white")[j] if top else "tyre"], (x-half+.44, .06+.325*level, z))
        inside.box("black", (x-half+.44, .03, z), (.62, .05, .62), r=.015)
    # Wheels in warming blankets on a trolley.
    for j in range(2):
        z = FRONT+4.2+.78*j
        for level in range(2):
            inside.lathe("black", (x-half+.44, .20+.40*level, z), [(.0, 0.), (.34, 0.), (.365, .02), (.365, .36), (.34, .38), (.12, .38), (.11, .36), (0., .36)], sides=18, crease=50.)
            inside.lathe(colour, (x-half+.44, .31+.40*level, z), [(.366, 0.), (.369, .01), (.369, .14), (.366, .15)], sides=18)
    inside.box("steel", (x-half+.44, .14, FRONT+4.6), (.74, .05, 1.6), r=.012)
    # The quick jack, a wheel gun and its bottle wait at the door.
    jx, jz = x+1.4, FRONT+.9
    for s in (-1, 1):
        inside.tube(second, [(jx+s*.18, .09, jz-.5), (jx+s*.18, .09, jz+.35), (jx+s*.10, .30, jz+.55), (jx+s*.10, 1.0, jz+.95)], .018, 10)
        inside.tube("black", [(jx+s*.23, .08, jz+.3), (jx+s*.28, .08, jz+.3)], .08, 20)
    inside.tube(second, [(jx-.10, 1.0, jz+.95), (jx+.10, 1.0, jz+.95)], .02, 10)
    inside.box(second, (jx, .11, jz-.45), (.44, .05, .14), r=.012)
    for y in (.16, .22):
        inside.tube(second, [(jx-.18, y-.06, jz-.1), (jx+.18, y-.06, jz-.1)], .014, 8)
    gx, gz = x-1.6, FRONT+.75
    inside.lathe("yellow", (gx, .06, gz), [(0., 0.), (.10, 0.), (.115, .015), (.115, .80), (.09, .88), (.04, .92), (.035, .98), (0., .98)], sides=22, crease=50.)
    inside.tube("black", [(gx, 1.02, gz), (gx+.15, 1.06, gz-.05), (gx+.3, .8, gz-.1), (gx+.35, .3, gz-.15), (gx+.42, .06, gz-.2), (gx+.6, .03, gz-.25)], .012, 8)
    inside.tube("dark", [(gx+.6, .07, gz-.25), (gx+.88, .07, gz-.30)], .045, 16)
    inside.box("red", (gx+.74, .14, gz-.27), (.05, .16, .05), r=.012)
    extinguisher(inside, x-half+.16, .55, FRONT+.62)


def furniture(rng):
    """The pieces that garages and lounge repeat."""
    kinds = {"timing": monitor("timing"), "map": monitor("map"), "stool": stool(), "table": table(), "bottle": bottle(), "sofa": sofa("leather"),
             "cup": cup(), "gold": cup("yellow")}
    kinds |= {c: wheel(c) for c in ("red", "yellow", "white")} | {"tyre": wheel("red", True)}
    return kinds | {f"cabinet{k}": cabinet(f"team{k}") for k in range(10)}


def salon(body, inside, x, k, rng, kinds):
    """What the lounge's glass shows: wooden floor, a bar or sofas and tables, lamps over them."""
    a, b, glass, back = x-BAY/2, x+BAY/2, FRONT+1.7, BACK-1.2
    body.quad("timber", [(b, LOUNGE+.01, glass), (a, LOUNGE+.01, glass), (a, LOUNGE+.01, back), (b, LOUNGE+.01, back)])
    panels(body, "cream", (a, back), (b, back), LOUNGE, ROOF-.3, -Z, 4)
    body.quad("white", [(a, ROOF-.3, glass), (b, ROOF-.3, glass), (b, ROOF-.3, back), (a, ROOF-.3, back)])
    if k % 3 == 0:
        inside.box("wood", (x, LOUNGE+.54, back-1.7), (5.6, 1.08, .55), r=.015)
        for dx in np.arange(-2.6, 2.7, .4):
            inside.box("wood", (x+dx, LOUNGE+.54, back-1.985), (.36, .92, .03), r=.008)
        inside.box("dark", (x, LOUNGE+1.10, back-1.72), (5.8, .05, .78), r=.015)
        inside.box("dark", (x, LOUNGE+1.75, back-.10), (5.6, 1.8, .06), r=.012)
        for shelf in (1.15, 1.65, 2.15):
            inside.box("wood", (x, LOUNGE+shelf, back-.22), (5.4, .03, .22), r=.006)
            inside.box("warm", (x, LOUNGE+shelf-.022, back-.32), (5.3, .01, .02), r=0.)
            for dx in np.arange(-2.55, 2.6, .23):
                if rng.random() < .8:
                    inside.put(kinds["bottle"], (x+dx+rng.uniform(-.03, .03), LOUNGE+shelf+.015, back-.22+rng.uniform(-.03, .03)),
                             swap={"bottle": ("bottle", "leather", "cream", "team3", "red")[rng.integers(5)]})
        for dx in np.arange(-2.2, 2.3, .73):
            inside.put(kinds["stool"], (x+dx+rng.uniform(-.05, .05), LOUNGE, back-2.45))
    else:
        inside.put(kinds[("timing", "map")[k % 2]], (x, LOUNGE+2.0, back-.10), np.eye(3)*1.7)
        inside.put(kinds["sofa"], (x-1.4, LOUNGE, back-.75))
        inside.put(kinds["sofa"], (x+1.4, LOUNGE, back-.75))
        inside.box("wood", (x, LOUNGE+.36, back-1.9), (1.5, .05, .7), r=.02)
        for s in (-1, 1):
            inside.box("dark", (x+s*.6, LOUNGE+.17, back-1.9), (.05, .34, .5), r=.01)
        for dx in (-3.6, 3.6):
            seats(inside, x+dx, glass+1.6, rng, kinds)
    for dx in (-3.2, 0., 3.2):
        inside.tube("black", [(x+dx, ROOF-.3, back-2.6), (x+dx, ROOF-1.0, back-2.6)], .006, 6)
        inside.lathe("dark", (x+dx, ROOF-1.26, back-2.6), [(.19, 0.), (.17, .10), (.08, .20), (.03, .26), (0., .26)], sides=26, crease=60.)
        inside.lathe("warm", (x+dx, ROOF-1.257, back-2.6), [(0., 0.), (.187, 0.)], sides=26)


def seats(body, x, z, rng, kinds):
    """A bar table with three stools around it."""
    body.put(kinds["table"], (x, LOUNGE, z))
    start = rng.uniform(0., 2*pi)
    for k in range(3):
        t = start+2*pi*k/3
        body.put(kinds["stool"], (x+.62*cos(t), LOUNGE, z+.62*sin(t)))


def balcony(body, inside, x, k, rng, kinds):
    """The lounge's balcony: sponsors on its front, a glass balustrade, tables and stools."""
    front = FRONT-1.18
    body.box("white", (x, LOUNGE+.18, front), (BAY-.012, .90, .07), r=.015)
    body.picture("lounge" if k in (3, 15) else f"ad{(k*3) % 8}", (x, LOUNGE+.18, front-.037), 6.8, .85)
    for j in range(4):
        dx = -BAY/2+(j+.5)*BAY/4
        q = [(x+dx+1.17, LOUNGE+.62, front), (x+dx-1.17, LOUNGE+.62, front), (x+dx-1.17, LOUNGE+1.10, front), (x+dx+1.17, LOUNGE+1.10, front)]
        body.quad("glass", q)
        body.box("steel", (x+dx-1.2, LOUNGE+.85, front), (.05, .55, .05), r=.008)
    body.tube("chrome", [(x-BAY/2, LOUNGE+1.13, front), (x+BAY/2, LOUNGE+1.13, front)], .025, 14, caps=False)
    for dx in (-3., .2, 3.1):
        if rng.random() < .7:
            seats(inside, x+dx+rng.uniform(-.3, .3), front+1.35, rng, kinds)


def podium(body, kinds):
    """The winners' balcony over the start line: a stage with three steps before a wall of sponsors, cups and bottles ready."""
    front, back = FRONT-2.6, FRONT+.9
    body.box("white", (0., LOUNGE-.12, .5*(front+back)), (13., .24, back-front), r=.03)
    body.box("red", (0., LOUNGE+.015, .5*(front+back)), (12.8, .03, back-front-.2), r=.01)
    body.box("white", (0., LOUNGE+.36, front), (13., .84, .07), r=.015)
    for x, k in ((-4.25, 0), (4.25, 1)):
        body.picture(f"ad{k}", (x, LOUNGE+.36, front-.037), 4.2, .74)
    body.picture("chequer", (0., LOUNGE+.36, front-.037), 3.6, .74)
    for s in (-1, 1):
        body.box("white", (s*6.47, LOUNGE+.36, .5*(front+back)), (.07, .84, back-front), r=.015)
        body.tube("white", [(s*4.4, CEILING+.1, FRONT-.02), (s*4.4, LOUNGE-.2, front+.5)], .09, 18)
        body.tube("chrome", [(s*6.47, LOUNGE+1.05, front), (s*6.47, LOUNGE+1.05, back)], .025, 14)
        for z in (front, back-.1):
            body.tube("chrome", [(s*6.47, LOUNGE+.7, z), (s*6.47, LOUNGE+1.05, z)], .02, 12)
    body.tube("chrome", [(-6.47, LOUNGE+1.05, front), (6.47, LOUNGE+1.05, front)], .025, 14)
    for x in np.linspace(-6.47, 6.47, 8):
        body.tube("chrome", [(x, LOUNGE+.7, front), (x, LOUNGE+1.05, front)], .02, 12)
    # The backdrop hides the lounge behind the stage.
    body.box("dark", (0., LOUNGE+1.75, back+.06), (11., 3.5, .12), r=.02)
    for row in range(5):
        for column in range(4):
            body.picture(f"ad{(row*3+column*5) % 8}", (-3.9+2.6*column, LOUNGE+.55+.62*row, back-.004), 2.4, .30)
    for s in (-1, 1):
        body.box("steel", (s*5.55, LOUNGE+1.75, back-.1), (.12, 3.5, .12), r=.015)
    z = back-1.25
    for x, high, place in ((0., .75, 1), (1.76, .5, 2), (-1.76, .3, 3)):
        body.box("white", (x, LOUNGE+high/2, z), (1.74, high, 1.2), r=.025)
        body.box("dark", (x, LOUNGE+high+.006, z), (1.6, .016, 1.06), r=.005)
        size = min(.5, high-.07)
        body.picture(f"c{place}", (x, LOUNGE+high/2, z-.603), size, size)
    body.box("dark", (4.2, LOUNGE+.45, z), (1.5, .9, .6), r=.03)
    for dx, kind in ((-.45, "cup"), (0., "gold"), (.45, "cup")):
        body.put(kinds[kind], (4.2+dx, LOUNGE+.9, z))
    for dx in (-.2, 0., .2):
        body.put(kinds["bottle"], (-4.2+dx, LOUNGE+.9, z), np.eye(3)*1.3)
    body.box("dark", (-4.2, LOUNGE+.45, z), (1.0, .9, .6), r=.03)


def lounge(body, inside, x, k, rng, kinds):
    """One bay of the glazed upper floor with its balcony and the roof above. The podium takes the two middle bays."""
    a, b, glass = x-BAY/2, x+BAY/2, FRONT+1.7
    # Floor slab and the fascia over the garages, of aluminium panels.
    body.box("white", (x, LOUNGE-.15, (FRONT-1.2+BACK)/2), (BAY, .28, BACK-FRONT+1.2), r=0.)
    for j in range(4):
        body.box("dark", (a+(j+.5)*BAY/4, (CEILING+LOUNGE-.3)/2, FRONT+.03), (BAY/4-.014, LOUNGE-.32-CEILING+.06, .1), r=.012)
    for dx in (-3.2, 0., 3.2):
        # Downlights under the balcony.
        body.lathe("chrome", (x+dx, LOUNGE-.29, FRONT-.65), [(.10, 0.), (.10, .012), (.08, .012), (.075, .002)], -Y, sides=22)
        body.lathe("cold", (x+dx, LOUNGE-.292, FRONT-.65), [(.075, 0.), (0., 0.001)], -Y, sides=18)
    # Glass between slim posts.
    for j in range(6):
        dx = a+(j+.5)*BAY/6
        body.quad("glass", [(dx+.76, LOUNGE+.06, glass), (dx-.76, LOUNGE+.06, glass), (dx-.76, ROOF-.36, glass), (dx+.76, ROOF-.36, glass)])
        body.box("dark", (a+j*BAY/6, (LOUNGE+ROOF-.3)/2, glass), (.07, ROOF-.3-LOUNGE, .15), r=.01)
    for y in (LOUNGE+.04, LOUNGE+2.65, ROOF-.32):
        body.box("dark", (x, y, glass), (BAY, .07, .12), r=.01)
    body.box("white", (x, ROOF-.14, glass), (BAY, .34, .34), r=0.)
    salon(body, inside, x, k, rng, kinds)
    if k not in (9, 10):
        balcony(body, inside, x, k, rng, kinds)
    # The rear and a roof like a wing, rising towards the track.
    panels(body, "pearl", (b, BACK), (a, BACK), 0., ROOF, Z, 4)
    under = [(ROOF+.52, FRONT-3.30), (ROOF+.50, FRONT-3.0), (ROOF+.30, FRONT-1.6), (ROOF+.10, FRONT-.2), (ROOF-.02, FRONT+1.2), (ROOF-.12, BACK+.3)]
    body.sweep("white", under, a, b, crease=50.)
    body.sweep("grey", [(y+.34, z) for y, z in under[::-1]], a, b, crease=50.)
    nose = [(ROOF+.52+.17+.17*sin(t), FRONT-3.30-.17*cos(t)) for t in np.linspace(pi/2, -pi/2, 9)]
    body.sweep("red", nose, a, b, crease=60.)
    body.quad("white", [(a, ROOF-.12, BACK+.3), (b, ROOF-.12, BACK+.3), (b, ROOF+.22, BACK+.3), (a, ROOF+.22, BACK+.3)])
    for j in range(1, 5):
        body.box("pearl", (a+j*BAY/5, ROOF+.37, FRONT-1.9), (.05, .10, 2.4), np.stack((X, unit((0., 1., .14)), unit((0., -.14, 1.)))), r=.01)
    if k != 10:
        body.tube("white", [(a, LOUNGE+.05, FRONT-1.0), (a, ROOF+.38, FRONT-2.4)], .075, 18)
        body.lathe("dark", (a, LOUNGE+.0, FRONT-1.0), [(.13, 0.), (.13, .03), (.09, .05), (0., .05)], sides=18)
    for dx in (-2.4, 2.4):
        body.box("dark", (x+dx, ROOF+.27, FRONT-1.9), (1.5, .07, .16), np.stack((X, unit((0., 1., .14)), unit((0., -.14, 1.)))), r=.015)
        body.box("cold", (x+dx, ROOF+.232, FRONT-1.9), (1.4, .01, .10), np.stack((X, unit((0., 1., .14)), unit((0., -.14, 1.)))), r=0.)
    if k % 3 == 1 and k < 17:
        cooler(body, x, ROOF+.25, BACK-2.2)
    if k % 2 == 0 and k < 17:
        body.put(flag(f"team{k//2}", f"second{k//2}"), (x+BAY/2, ROOF+.6, FRONT-1.6))


def cooler(body, x, y, z):
    """An air handling unit with two fans on the roof."""
    body.box("pearl", (x, y+.62, z), (2.6, 1.1, 1.5), r=.03)
    for dx in (-.65, .65):
        body.lathe("dark", (x+dx, y+1.17, z), [(.52, 0.), (.52, .10), (.48, .10), (.46, .01), (0., .01)], sides=26)
        for j in range(5):
            t = 2*pi*j/5
            body.box("grey", (x+dx+.24*cos(t), y+1.21, z+.24*sin(t)), (.42, .015, .13), kit.frame((cos(t), 0., sin(t))), r=.004)
    for j in range(8):
        body.box("grey", (x, y+.25+.10*j, z-.76), (2.3, .07, .02), np.stack((X, unit((0., 1., .5)), unit((0., -.5, 1.)))), r=.004)


def pier(body, x):
    """The wall between two garages and its padded front."""
    body.box("white", (x, CEILING/2, (FRONT+BACK)/2+.15), (.54, CEILING, BACK-FRONT-.4), r=0., cell=2.)
    body.box("white", (x, (LOUNGE-.3)/2, FRONT-.02), (.72, LOUNGE-.3, .3), r=.03)
    body.box("black", (x, .85, FRONT-.19), (.44, 1.6, .06), r=.028)
    for y in (.45, 1.25):
        body.box("yellow", (x, y, FRONT-.222), (.44, .12, .006), r=.002)
    # A junction box with its conduit.
    body.box("grey", (x+.22, 2.35, FRONT-.2), (.18, .26, .10), r=.012)
    body.tube("grey", [(x+.22, 2.48, FRONT-.2), (x+.22, CEILING+.3, FRONT-.2)], .014, 8)


def control(body, kinds):
    """Race control above the last garages: three glazed floors, the top one leaning out over the lane."""
    a, b, z0, z1 = 80.2, 95.6, FRONT-1.0, BACK-.2
    level, width = ROOF+.15, b-a
    middle = .5*(a+b)
    for floor in range(3):
        high, out = 3.5, .9 if floor == 2 else 0.
        y0, y1 = level+.35, level+high
        lean = unit((0., y1-y0, -out))
        for j in range(8):
            xa, xb = a+j*width/8+.04, a+(j+1)*width/8-.04
            body.quad("glass", [(xb, y0, z0), (xa, y0, z0), (xa, y1, z0-out), (xb, y1, z0-out)])
        for j in range(9):
            x = a+j*width/8
            body.box("white", (x, .5*(y0+y1), z0-out/2), (.09, np.hypot(y1-y0, out), .16), np.stack((X, lean, np.cross(X, lean))), r=.012)
        for s, x in ((-1, a), (1, b)):
            for j in range(4):
                za, zb = z0+j*(z1-z0)/4+.04, z0+(j+1)*(z1-z0)/4-.04
                q = [(x, y0, zb), (x, y0, za), (x, y1, za-(out if j == 0 else 0.)), (x, y1, zb)]
                body.quad("glass", q[::-1] if s < 0 else q)
                body.box("white", (x, .5*(y0+y1), zb+.04), (.16, y1-y0, .09), r=.012)
        panels(body, "pearl", (b, z1), (a, z1), y0, y1, Z, 6)
        body.quad("cream", [(b, y0, z1-.04), (a, y0, z1-.04), (a, y1, z1-.04), (b, y1, z1-.04)])
        body.box("dark", (middle, y0+1.4, z1-1.2), (width-.4, 3.2, .1), r=.01)
        body.box("white", (middle, level+.17, .5*(z0+z1)), (width+.5, .36, z1-z0+.5), r=.04)
        body.box("grey", (middle, y0+.36, z0+1.5), (width-1.5, .72, .8), r=.03)
        for j in range(8):
            body.put(kinds[("timing", "map")[j % 2]], (a+1.6+j*1.72, y0+1.12, z0+1.6), np.diag((-1., 1., -1.)))
        body.box("cold", (middle, y1-.12, z0+2.6), (width-2., .04, .3), r=0.)
        level += high
    body.box("white", (middle, level+.2, .5*(z0+z1)-.6), (width+1.4, .42, z1-z0+2.4), r=.08)
    body.box("red", (middle, level+.2, z0-1.80), (width+1.2, .22, .06), r=.02)
    body.box("dark", (middle, ROOF+2.05, z0-.14), (12.4, 1.5, .16), r=.03)
    body.picture("control", (middle, ROOF+2.05, z0-.223), 11.6, 1.42)
    # The tower's face towards the grid shows the timing screen.
    body.box("black", (a-.16, ROOF+5.62, .5*(z0+z1)), (.2, 2.95, 4.9), r=.04)
    body.picture("timing", (a-.262, ROOF+5.62, .5*(z0+z1)), 4.6, 2.7, normal=-X, finish="signlit")
    for x, z, h in ((84., 18., 5.), (91., 17., 7.)):
        body.tube("steel", [(x, level+.4, z), (x, level+h, z)], .045, 14)
        for j in range(3):
            body.tube("steel", [(x-.4+.1*j, level+h-.5-.5*j, z), (x+.4-.1*j, level+h-.5-.5*j, z)], .012, 8)
    dish = [(.0, .0), (.35, .05), (.7, .20), (.95, .42), (.94, .44), (.68, .23), (.34, .08), (0., .03)]
    body.lathe("white", (88., level+1.1, 19.), dish, unit((-.4, .8, -.4)), sides=36, crease=60.)
    body.tube("steel", [(88., level+.4, 19.), (88., level+1.15, 19.)], .07, 14)
    railing(body, a+.2, b-.2, level+.42, z1-.3)


def pitlane():
    """The building as "Pit" and what stands in each bay as "Bay0" to "Bay19", which songgppit draws only near the camera."""
    body, rng, bays = Body(), np.random.default_rng(1950), [Body() for _ in range(20)]
    kinds = furniture(rng)
    for k in range(20):
        x, team = BAY*(k-9.5), k//2
        garage(body, bays[k], x, k, rng, kinds)
        lounge(body, bays[k], x, k, rng, kinds)
        if k % 2 == 0:
            # Both garages of a team share the sign between them.
            body.box("dark", (x+BAY/2, LOUNGE-.62, FRONT-.26), (9.2, 1.16, .12), r=.025)
            body.picture(f"team{team}", (x+BAY/2, LOUNGE-.62, FRONT-.3215), 9., 1.10)
    for k in range(21):
        pier(body, BAY*(k-10))
    for s in (-1, 1):
        x = s*(10*BAY+.3)
        panels(body, "pearl", (x, FRONT-.1), (x, BACK), 0., LOUNGE, s*X, 4)
        panels(body, "pearl", (x, FRONT+1.7), (x, BACK), LOUNGE, ROOF, s*X, 3)
        body.box("white", (s*(10*BAY+.15), .5*(LOUNGE+ROOF), FRONT+1.7), (.34, ROOF-LOUNGE, .15), r=.01)
        panels(body, "cream", (s*(10*BAY-.02), FRONT+1.7), (s*(10*BAY-.02), BACK-1.2), LOUNGE, ROOF-.3, -s*X, 3)
    podium(body, kinds)
    control(body, kinds)
    # The speed limit where the lane begins.
    body.tube("steel", [(-95.8, 0., FRONT-.7), (-95.8, 3.1, FRONT-.7)], .035, 14)
    body.box("white", (-95.86, 2.55, FRONT-.7), (.03, .95, .95), r=.012)
    body.picture("limit", (-95.877, 2.55, FRONT-.7), .88, .88, normal=-X)
    return {"Pit": body} | {f"Bay{k}": bay for k, bay in enumerate(bays)}


# ---------------------------------------------------------------- pit wall

def pitwall():
    """Four variants of the wall: concrete blocks with sponsors towards the track, a debris fence with an opening on top."""
    result = {}
    for k in range(4):
        body = Body()
        blocks(body, 8., -.3, .3, .96, fine=False)
        body.box("pearl", (0., .50, -.306), (7.5, .88, .012), r=.004)
        body.picture(f"ad{2*k}", (0., .50, -.3132), 7.4, .84)
        # The top is padded where the crew leans on it.
        body.box("black", (0., .985, .02), (7.96, .06, .50), r=.028)
        body.box(("red", "blue", "red", "blue")[k], (0., .80, .304), (7.98, .16, .01), r=.003)
        for x in (-3.96, -2., 0., 2.):
            body.box("steel", (x, 1.02, -.16), (.18, .02, .18), r=.004)
            body.tube("steel", [(x, 1., -.16), (x, 3.05, -.16)], .03, 14)
            for dx in (-.06, .06):
                bolt(body, (x+dx, 1.03, -.22), Y, .01)
        # The third two metres stay open: from here the crew holds out its board.
        for a, b in ((-3.96, 0.), (2., 4.04)):
            q = [(b, 1.03, -.19), (a, 1.03, -.19), (a, 3.02, -.19), (b, 3.02, -.19)]
            body.net(q)
            for y in (1.08, 2.):
                body.tube("steel", [(a, y, -.16), (b, y, -.16)], .012, 8)
        body.tube("steel", [(-4., 3.05, -.16), (4., 3.05, -.16)], .03, 14, caps=False)
        result[f"Wall{k}"] = body
    return result


def pitstand():
    """The ten teams' stands on the pit wall: a row of screens and stools under a roof in the team's colour."""
    result, seat_ = {}, stool()
    screens = monitor("timing", .96), monitor("map", .96)
    for team in range(10):
        body = Body()
        colour, second = f"team{team}", f"second{team}"
        # Platform on the lane's side with a tread plate, desk on the wall's crown.
        body.box("dark", (0., .19, .86), (6., .38, 1.1), r=.02)
        body.box("steel", (0., .388, .86), (5.9, .016, 1.0), r=.006)
        body.box("yellow", (0., .36, 1.40), (6., .05, .04), r=.01)
        body.box("dark", (0., 1.10, .18), (5.8, .05, .80), r=.02)
        for x in np.arange(-2.4, 2.5, 1.2):
            body.box(colour, (x, 1.60, -.34), (1.19, 1.10, .05), r=.02)
        for x in (-2.92, 0., 2.92):
            body.box("dark", (x, 2.05, -.29), (.09, 2.1, .09), r=.015)
        for x in (-2.92, 2.92):
            body.box("dark", (x, 1.55, 1.32), (.09, 3.1, .09), r=.015)
            body.tube("dark", [(x, 2.9, -.29), (x, 3.08, .5), (x, 2.95, 1.32)], .03, 12)
        # The roof arches from the track to the lane.
        t = np.linspace(-1., 1., 13)
        arch = [(3.20-.28*q*q, .35+1.22*q) for q in t]
        body.sweep(colour, [(y+.10, z) for y, z in arch[::-1]], -3.2, 3.2, crease=50.)
        body.sweep("white", arch, -3.2, 3.2, crease=50.)
        for s in (-1, 1):
            for (ya, za), (yb, zb) in zip(arch, arch[1:]):
                q = [(s*3.2, ya, za), (s*3.2, yb, zb), (s*3.2, yb+.10, zb), (s*3.2, ya+.10, za)]
                body.quad(colour, q if s < 0 else q[::-1])
        for z, n in ((-.87, -Z), (1.57, Z)):
            body.box(second, (0., 2.92, z), (6.42, .62, .06), r=.025)
            body.picture(f"team{team}", (0., 2.92, z+.0315*n[2]), 4.8, .58, normal=n)
        body.box("dark", (0., 3.10, .35), (5.2, .05, .16), r=.015)
        body.box("cold", (0., 3.07, .35), (5.1, .01, .11), r=0.)
        tilt = np.stack((-X, unit(Y-.18*Z), -unit(Z+.18*Y)))
        for k in range(5):
            x = -2.3+1.15*k
            body.put(screens[k % 2], (x, 1.66, -.14), tilt)
            body.put(screens[(k+1) % 2], (x, 2.36, -.16), tilt) if k in (1, 2, 3) else None
            body.box("black", (x, 1.137, .33), (.46, .022, .16), r=.006)
            for i in range(10):
                for j in range(3):
                    body.box("grey", (x-.19+.042*i, 1.151, .28+.045*j), (.034, .008, .034), r=0.)
            body.lathe("black", (x+.32, 1.125, .33), [(0., 0.), (.03, 0.), (.032, .012), (.02, .028), (0., .03)], sides=14)
            body.put(seat_, (x, .39, .95))
            # A headset on its hook under the roof.
            hook = np.array((x+.45, 2.06, -.10))
            ring = [hook+(.09*cos(q), .09*sin(q), 0.) for q in np.linspace(-.15, pi+.15, 13)]
            body.tube("black", ring, .009, 8)
            for s in (-1, 1):
                body.lathe("black", hook+(s*.09-.02*s, -.02, 0.), [(0., 0.), (.04, 0.), (.042, .012), (.036, .034), (0., .036)], s*X, sides=16, crease=50.)
        # The board for the driver, leaning beside the opening.
        body.box("black", (3.45, 1.52, -.10), (.80, 1.05, .05), r=.015)
        body.picture("pitboard", (3.45, 1.52, -.1262), .72, .96)
        result[f"Stand{team}"] = body
    return result


# ---------------------------------------------------------------- gantries

def truss(body, half, low, high, z=.55):
    """A box girder of welded tubes along x."""
    for y in (low, high):
        for q in (-z, z):
            body.tube("steel", [(-half, y, q), (half, y, q)], .055, 16)
    count = round(half)
    step = 2*half/count
    for k in range(count+1):
        x = -half+k*step
        for y in (low, high):
            body.tube("steel", [(x, y, -z), (x, y, z)], .03, 10, caps=False)
        for q in (-z, z):
            body.tube("steel", [(x, low, q), (x, high, q)], .03, 10, caps=False)
        if k < count:
            up = k % 2
            for q in (-z, z):
                body.tube("steel", [(x, high if up else low, q), (x+step, low if up else high, q)], .03, 10, caps=False)
            for y in (low, high):
                body.tube("steel", [(x, y, -z), (x+step, y, z)], .022, 8, caps=False)


def leg(colour):
    """A gantry's leg on a concrete foot, padded where a car could reach it."""
    body = Body()
    body.box("concrete", (0., -.65, 0.), (1.2, 1.8, 1.8), r=.04)
    body.box("steel", (0., .265, 0.), (.95, .03, 1.45), r=.008)
    for x in (-.28, .28):
        for z in (-.5, .5):
            body.tube("steel", [(x, .25, z), (x, 7.85, z)], .055, 16)
            for dx in (-.09, .09):
                bolt(body, (x+dx, .28, z+.09*np.sign(z)), Y, .02)
    for k in range(6):
        y = .5+1.2*k
        for z in (-.5, .5):
            body.tube("steel", [(-.28, y, z), (.28, y+1.2, z)], .028, 10, caps=False)
            body.tube("steel", [(-.28, y, z), (.28, y, z)], .028, 10, caps=False)
        for x in (-.28, .28):
            body.tube("steel", [(x, y, -.5), (x, y+1.2, .5)], .028, 10, caps=False)
            body.tube("steel", [(x, y, -.5), (x, y, .5)], .028, 10, caps=False)
    for y in (.72, 1.38):
        body.box(colour, (0., y, 0.), (.82, .64, 1.28), r=.07)
    body.box("white", (0., 1.05, 0.), (.80, .10, 1.26), r=.04)
    return body


def gate():
    """Start gantry with six lamp pods and the finish gantry of an open stage."""
    parts = {"Start Leg": leg("red"), "Finish Leg": leg("dark")}
    beam = Body()
    truss(beam, NOMINAL/2+.4, 6.1, 7.75)
    for k in range(10):
        beam.box("dark", (-9.36+2.08*k, 6.92, -.66), (2.065, 1.75, .05), r=.015)
    for x, k in ((-7.2, 1), (7.2, 5)):
        beam.picture(f"ad{k}", (x, 6.95, -.688), 5.2, .95)
    beam.box("red", (0., 5.99, -.66), (NOMINAL+.8, .10, .10), r=.03)
    beam.box("red", (0., 7.85, -.66), (NOMINAL+.8, .10, .10), r=.03)
    for x in np.arange(-9., 9.1, 3.):
        # Lamps shine down the front of the signs.
        beam.tube("steel", [(x, 7.8, -.6), (x, 8.05, -.9), (x, 8.05, -1.25)], .018, 10)
        beam.box("dark", (x, 8.02, -1.32), (.34, .10, .16), r=.02)
        beam.box("cold", (x, 7.967, -1.32), (.28, .008, .10), r=0.)
    parts["Start Beam"] = beam
    board = Body()
    board.box("dark", (0., 6.92, -.75), (8.1, 1.66, .10), r=.03)
    corners = [(3.9, 6.14), (-3.9, 6.14), (-3.9, 7.70), (3.9, 7.70)]
    square = [(0., 0.), (1., 0.), (1., 1.), (0., 1.)]
    board.add("sign_start", [(x, y, -.802) for x, y in corners], np.tile(-Z, (4, 1)), square, [[0, 1, 2, 3]])
    parts["Start Sign"] = board
    pods, lenses = Body(), []
    pods.box("dark", (0., 5.80, -.5), (5.7, .10, .16), r=.02)
    for x in (-2.4, -.8, .8, 2.4):
        pods.tube("steel", [(x, 5.85, -.5), (x, 6.1, -.5)], .03, 12)
    for k in range(6):
        x = (k-2.5)*.94
        pods.box("black", (x, 5.06, -.5), (.66, 1.40, .26), r=.05)
        lens = Body()
        for y in (5.39, 4.73):
            c = np.array((x, y, -.63))
            lens.lathe("lens", c-Z*.006, [(.215, 0.), (.17, .018), (.09, .03), (0., .034)], -Z, sides=28, crease=70.)
            pods.lathe("black", c, [(.255, -.02), (.255, .02), (.235, .02), (.222, 0.)], -Z, sides=28)
            # The visor over the lens, from nine o'clock to three.
            t = np.linspace(0., pi, 15)
            for r, sign in ((.245, 1), (.232, -1)):
                ring = np.stack((np.cos(t), np.sin(t), 0*t), axis=1)
                p = np.concatenate((c+r*ring, c+r*ring-Z*.24))
                q = kit._lattice(2, 15)
                pods.add("black", p, np.tile(sign*ring, (2, 1)), np.zeros((30, 2)), q if sign < 0 else q[:, ::-1])
            ring = np.stack((np.cos(t), np.sin(t), 0*t), axis=1)
            edge = np.concatenate((c+.232*ring, c+.245*ring))-Z*.24
            pods.add("black", edge, np.tile(-Z, (30, 1)), np.zeros((30, 2)), kit._lattice(2, 15))
            for side in (-1, 1):
                q = [c+side*radius*X-deep*Z for radius, deep in ((.232, 0.), (.245, 0.), (.245, .24), (.232, .24))]
                pods.quad("black", q if side < 0 else q[::-1])
        lenses.append(lens)
    parts["Lamps"] = pods
    beam = Body()
    truss(beam, NOMINAL/2+.4, 6.1, 7.75)
    for s in (-1, 1):
        beam.box("dark", (0., 6.92, s*.66), (NOMINAL+.6, 1.78, .05), r=.015)
        for x in np.arange(-8.5, 8.6, 3.4):
            beam.picture("chequer", (x, 6.92, s*.6865), 3.4, 1.7, normal=s*Z)
        beam.box("red", (0., 5.99, s*.66), (NOMINAL+.8, .10, .10), r=.03)
        beam.box("red", (0., 7.85, s*.66), (NOMINAL+.8, .10, .10), r=.03)
    parts["Finish Beam"] = beam
    board = Body()
    board.box("dark", (0., 6.92, -.75), (8.1, 1.66, .10), r=.03)
    board.add("sign_finish", [(x, y, -.802) for x, y in corners], np.tile(-Z, (4, 1)), square, [[0, 1, 2, 3]])
    parts["Finish Sign"] = board
    return parts | {f"Lens{k}": lens for k, lens in enumerate(lenses)}


# ---------------------------------------------------------------- files

def roadside():
    """Every model along the road by name, each with its plain "...far" copy."""
    builders = {}
    for name, build in (("rail", rail), ("fence", fence), ("tyres", tyres), ("wall", wall)):
        builders[name], builders[name+"long"] = (lambda f, b=build: b(SHORT, fine=f)), (lambda f, b=build: b(LONG, fine=f))
    builders |= {f"wallad{k}": lambda f, k=k: wall(LONG, k, f) for k in range(8)}
    builders |= {f"ad{k}": lambda f, k=k: hoarding(k, f) for k in range(8)}
    builders |= {f"b{metres}": lambda f, m=metres: metre(m, f) for metres in signs.BOARDS}
    builders |= {f"c{k+1}": lambda f, k=k: number(k+1, f) for k in range(signs.CORNERS)}
    builders |= {"marshal": marshal, "grandstand": grandstand, "bleachers": bleachers}
    return {name+end: build(fine) for name, build in builders.items() for end, fine in (("", True), ("far", False))}


FILES = {"grandprix": roadside, "grandprix_pitlane": pitlane, "grandprix_pitwall": pitwall,
         "grandprix_pitstand": pitstand, "grandprix_gate": gate}
VIEWS = {"grandprix_pitlane": (((-30., 3., -8.), (4., 5., 18.)), ((-44., 1.8, 7.), (-36., 2.4, 18.)), ((-9., 3., -1.), (0., 6., 16.)),
                               ((-38., 6.6, 8.), (-28., 6.2, 18.)), ((58., 9., -22.), (84., 10., 18.)), ((-25., 1.7, 13.4), (-23., 1.3, 18.))),
         "grandprix_pitwall": (((-4., 2.4, -7.), (0., 1.4, 0.)),), "grandprix_pitstand": (((-4., 2.4, 5.), (0., 1.6, 0.)), ((-4., 2.0, -6.), (0., 1.8, 0.))),
         "grandprix_gate": (((-4., 2., -24.), (0., 4.6, 0.)), ((-1., 4., -7.), (0., 5.6, 0.)), ((-4., 2., 20.), (0., 4.6, 40.)))}


def dress():
    """The finishes' look for a preview: colour times baked shade, steel, glass, scans and the painted sheet."""
    import bpy
    sheet = bpy.data.images.load(str(MUSIC/"grandprix_signs.jpg"))
    concrete = bpy.data.images.load(str(ROOT/"assets/textures/Concrete034/Concrete034_2K-JPG_Color.jpg"))
    for material in bpy.data.materials:
        material.use_nodes = True
        name, tree = material.name, material.node_tree
        nodes, link, shader = tree.nodes, tree.links.new, tree.nodes["Principled BSDF"]
        uv = nodes.new("ShaderNodeUVMap")
        shader.inputs["Roughness"].default_value = .45
        if name in COLOURS:
            split, mix = nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            link(uv.outputs[0], split.inputs[0])
            link(split.outputs["Y"], mix.inputs["Factor"])
            c = [(v/255)**2.2 for v in COLOURS[name]]
            mix.inputs["A"].default_value, mix.inputs["B"].default_value = (*[.25*v for v in c], 1.), (*c, 1.)
            link(mix.outputs["Result"], shader.inputs["Base Color"])
            if name in ("steel", "chrome", "iron"):
                shader.inputs["Metallic"].default_value = .8
                shader.inputs["Roughness"].default_value = .15 if name == "chrome" else .45
        elif name in ("sign", "signlit", "concrete", "block"):
            image = nodes.new("ShaderNodeTexImage")
            image.image = sheet if name.startswith("sign") else concrete
            if not name.startswith("sign"):
                scale = nodes.new("ShaderNodeVectorMath")
                scale.operation = "SCALE"
                scale.inputs["Scale"].default_value = .4
                link(uv.outputs[0], scale.inputs[0])
                link(scale.outputs[0], image.inputs[0])
                shader.inputs["Roughness"].default_value = .85
            link(image.outputs["Color"], shader.inputs["Base Color"])
        elif name in ("cold", "warm", "lamp"):
            shader.inputs["Emission Color"].default_value = (1., .8, .5, 1.) if name == "warm" else (.9, .96, 1., 1.)
            shader.inputs["Emission Strength"].default_value = 2.
        elif name in ("glass", "wire"):
            clear, mix = nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeMixShader")
            mix.inputs[0].default_value = .75
            shader.inputs["Base Color"].default_value = (.05, .06, .07, 1.) if name == "glass" else (.4, .4, .4, 1.)
            shader.inputs["Roughness"].default_value = .03 if name == "glass" else .6
            link(shader.outputs[0], mix.inputs[1])
            link(clear.outputs[0], mix.inputs[2])
            link(mix.outputs[0], next(n for n in nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])
        else:
            c = {"rail": (.42, .43, .44), "timber": (.25, .14, .07), "lens": (.35, .01, .01)}.get(name, (.03, .035, .045))
            shader.inputs["Base Color"].default_value = (*c, 1.)
            shader.inputs["Metallic"].default_value = .8 if name == "rail" else 0.
            shader.inputs["Roughness"].default_value = {"lens": .15}.get(name, .45)


def show_backs():
    """Paint back faces magenta: Assetto Corsa leaves them out, so each one seen is a hole."""
    import bpy
    for material in bpy.data.materials:
        if material.name in ("glass", "wire") or not material.use_nodes:
            continue
        nodes, link = material.node_tree.nodes, material.node_tree.links.new
        out = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
        front = out.inputs["Surface"].links[0].from_socket
        side, path, both, back, mix = (nodes.new(f"ShaderNode{kind}") for kind in ("NewGeometry", "LightPath", "Math", "Emission", "MixShader"))
        back.inputs["Color"].default_value = (1., 0., 1., 1.)
        both.operation = "MULTIPLY"         # Only the camera sees it, so no magenta light falls on the rest.
        link(side.outputs["Backfacing"], both.inputs[0])
        link(path.outputs["Is Camera Ray"], both.inputs[1])
        link(both.outputs[0], mix.inputs[0])
        link(front, mix.inputs[1])
        link(back.outputs[0], mix.inputs[2])
        link(mix.outputs[0], out.inputs["Surface"])


def assembled(name, parts):
    """The models of a file as they stand together, for its preview."""
    whole = Body()
    if name == "grandprix_gate":
        for part, x, z in (("Start Leg", -10., 0.), ("Start Leg", 10., 0.), ("Start Beam", 0., 0.), ("Start Sign", 0., 0.), ("Lamps", 0., 0.),
                           *((f"Lens{k}", 0., 0.) for k in range(6)), ("Finish Leg", -10., 40.), ("Finish Leg", 10., 40.),
                           ("Finish Beam", 0., 40.), ("Finish Sign", 0., 40.)):
            whole.put(parts[part], (x, 0., z))
    else:
        for k, body in enumerate(parts.values()):
            whole.put(body, (0. if name == "grandprix_pitlane" else 8.*(k-1), 0., 0.))
    return whole


def show(name, body, folder, views, ground):
    """Render a model from each of views, (camera, target)."""
    from build_alpine_pit import preview, reset
    reset()
    merged = kit.bake({name: body}, COLOURS, ground=ground, samples=24)[name]
    objs = kit.objects(name, merged)
    import bpy
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=600., location=(0., 0., 0.))
        soil = bpy.data.materials.new("soil")
        soil.use_nodes = True
        soil.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.12, .12, .12, 1.)
        bpy.context.object.data.materials.append(soil)
    dress()
    show_backs()
    for k, (location, target) in enumerate(views):
        preview(objs, folder/f"{name}{k}.png", location, target)


def main():
    from build_alpine_pit import reset
    import alpine_kit
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        folder.mkdir(parents=True, exist_ok=True)
        models = None
        for name in args[args.index("--preview")+2:] or FILES:
            if name in FILES and name != "grandprix":
                parts = FILES[name]()
                show(name, next(iter(parts.values())) if len(parts) == 1 else assembled(name, parts), folder, VIEWS[name], True)
                continue
            models = models or roadside()
            for key in ([k for k in models if not k.endswith("far")] if name == "grandprix" else [name]):
                p = np.concatenate([c[0] for chunks in models[key].chunks.values() for c in chunks])
                low, high = p.min(axis=0), p.max(axis=0)
                low[1] = max(low[1], 0.)
                middle, size = .5*(low+high), max(1.4, np.linalg.norm(high-low))
                show(key, models[key], folder, [(middle+np.array((-.42, .16, -.9))*size, middle)], True)
        return
    for name in args or FILES:
        reset()
        parts = kit.bake(FILES[name](), COLOURS, together=name == "grandprix_pitlane")
        objs = [o for key, merged in parts.items() for o in kit.objects(key, merged)]
        alpine_kit.export(MUSIC/(name+".glb"), objs)
        print(f"{name}: "+", ".join(f"{key} {sum(len(m[3]) for m in merged.values())}" for key, merged in parts.items()), flush=True)


if __name__ == "__main__":
    main()
