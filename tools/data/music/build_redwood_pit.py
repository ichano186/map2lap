"""Build Redwood's ranger station, pit wall, crews' stand and gates:
blender -b -P tools/data/music/build_redwood_pit.py [-- [--preview DIR] [parts ...]]

Each part goes to assets/music/<name>.glb in glTF axes and metres, on the same frames as build_alpine_pit.py:

- redwood_pitlane: four log lodges of five boxes on river stone, x along the lane, z right of the race edge. A fire
  lookout stands over the start line. The workshops inside are alpine_boxes'.
- redwood_pitwall: 8 m of a fallen trunk on a stone footing, centred on the physical divider.
- redwood_pitstand: the crews' stand on it.
- redwood_gate: x to the left, y up, z forward. Start Leg, Start Beam (20 m between its legs), Sign and Lamps with their
  lenses: two living trunks and one laid across. Finish Leg and Finish Beam: a park entrance on stone pylons.

songredwoodpit maps the material names. Without --preview every part is written; with it the parts are only rendered, and
faces that AC would leave out shine magenta."""
from math import cos, pi, sin, tan, tau
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_boxes as boxes  # noqa: E402
import alpine_kit as kit  # noqa: E402
import build_alpine_pit as alpine  # noqa: E402
import build_redwood as wood  # noqa: E402
from alpine_kit import Mesh, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
X, Y, Z = np.eye(3)
BAY, FRONT, BACK, GROUND = alpine.BAY, alpine.FRONT, alpine.BACK, alpine.GROUND
PITCH, STALL, PARTY = alpine.PITCH, alpine.STALL, alpine.PARTY
EAVE, WALL = 2.5, 5.05
# The Alpine workshops' finishes and what they are made of here.
FINISH = {"larch": "timber", "greywood": "timber", "shingle": "shake", "rubble": "stone", "ashlar": "stone", "plaster": "pine",
          "green": "forest"}
NOMINAL = 20.           # Metres between the legs for which a beam is modelled.


def refinish(mesh):
    """The mesh with every Alpine finish replaced. Pure."""
    result = Mesh()
    for material, faces in mesh.parts.items():
        result.parts.setdefault(FINISH.get(material, material), []).extend(faces)
    return result


def log(mesh, a, b, radius, rng, sides=12, material="bark"):
    """A round log with year rings on both ends."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    mesh.log(material, a, b, radius, sides, rng=rng, ends=False)
    axis = unit(b-a)
    side = unit(np.cross(axis, Y if abs(axis[1]) < .9 else X))
    other = np.cross(axis, side)
    angle = tau*np.arange(sides)/sides
    ring = np.outer(np.cos(angle), side)+np.outer(np.sin(angle), other)
    uv = np.column_stack((.5+.47*np.cos(angle), .5+.47*np.sin(angle)))
    mesh.face("rings", (a+radius*ring)[::-1], uv[::-1])
    mesh.face("rings", b+radius*ring, uv)


def frustum(mesh, material, centre, low, high, foot, top, rng):
    """A battered block between heights low and high. foot, top: half sizes (x, z)."""
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    a = [np.array((centre[0]+i*foot[0], low, centre[1]+j*foot[1])) for i, j in corners]
    b = [np.array((centre[0]+i*top[0], high, centre[1]+j*top[1])) for i, j in corners]
    for k in range(4):
        n = (k+1) % 4
        mesh.quad(material, [a[n], a[k], b[k], b[n]], offset=rng.uniform(0., 30., 2))
    mesh.quad(material, b[::-1], offset=rng.uniform(0., 30., 2))


def roof(mesh, corners, rng, grain, thick=.13):
    """A slab of shakes on boards with closed edges. corners: its upper face, in either order."""
    q = [np.array(p, float) for p in corners]
    if np.cross(q[1]-q[0], q[2]-q[0])[1] < 0:
        q = q[::-1]
    low = [p-Y*thick for p in q]
    mesh.quad("shake", q, offset=rng.uniform(0., 30., 2), grain=grain)
    mesh.quad("timber", low[::-1], grain=grain)
    for k in range(len(q)):
        n = (k+1) % len(q)
        mesh.quad("timber", [low[k], low[n], q[n], q[k]])


def ellipsoid(mesh, material, centre, radii, axes=np.eye(3), rows=8, sides=14):
    """A smooth ellipsoid."""
    c, r = np.asarray(centre, float), np.asarray(radii, float)
    v, u = np.linspace(-.5*pi, .5*pi, rows+1), np.linspace(0., tau, sides+1)
    p = np.stack([np.outer(np.cos(v), np.cos(u)), np.repeat(np.sin(v)[:, None], sides+1, axis=1), -np.outer(np.cos(v), np.sin(u))], axis=2)
    q = c+(p*r) @ np.asarray(axes, float)
    for j in range(rows):
        for i in range(sides):
            face, uv = [], []
            for a, b in ((j, i), (j, i+1), (j+1, i+1), (j+1, i)):
                if face and np.allclose(q[a, b], face[-1]):
                    continue
                face.append(q[a, b])
                uv.append((u[b]*r[0], v[a]*r[1]))
            if np.allclose(face[0], face[-1]):
                face, uv = face[:-1], uv[:-1]
            mesh.face(material, face, uv, True)


def bear(size=1.):
    """A black bear carved with a chainsaw from a stump, upright and waving, looking to -z. The foot is at y = 0."""
    rng, m = np.random.default_rng(3), Mesh()
    log(m, (0., -.3, 0.), (0., .34, 0.), .46, rng, 16)
    for s in (-1, 1):
        ellipsoid(m, "carved", (s*.19, .50, -.06), (.17, .22, .24))
        ellipsoid(m, "carved", (s*.20, 1.60+.02, .02), (.085, .10, .055))
    ellipsoid(m, "carved", (0., .92, .02), (.36, .50, .31))
    ellipsoid(m, "pine", (0., .90, -.10), (.24, .36, .23))
    ellipsoid(m, "carved", (0., 1.45, -.03), (.235, .22, .22))
    ellipsoid(m, "pine", (0., 1.40, -.23), (.105, .085, .13))
    ellipsoid(m, "char", (0., 1.44, -.35), (.045, .035, .03))
    for s in (-1, 1):
        ellipsoid(m, "char", (s*.085, 1.51, -.225), (.022, .026, .02))
    down = unit((-.55, -.8, -.25))
    side = unit(np.cross(down, Z))
    ellipsoid(m, "carved", (-.38, .98, -.06), (.10, .30, .10), np.stack((side, -down, np.cross(side, -down))))
    up = unit((.5, .85, -.1))
    side = unit(np.cross(Z, up))
    ellipsoid(m, "carved", (.46, 1.32, -.05), (.10, .32, .10), np.stack((side, up, np.cross(side, up))))
    result = Mesh()
    result.extend(m, axes=np.eye(3)*size)
    return result


def moss(mesh, x0, x1, ridge, middle, slope, rng, count):
    """Cushions of moss on both slopes of a roof whose ridge runs along x at height ridge. slope: its tangent."""
    for _ in range(count):
        x, down, side = rng.uniform(x0+1., x1-1.), rng.uniform(.3, 6.)**.95, 1 if rng.random() < .5 else -1
        size = rng.uniform(.35, 1.25)
        ring = []
        for k in range(11):
            a = tau*k/11
            r = size*rng.uniform(.65, 1.1)
            ring.append((x+1.5*r*cos(a), max(0.05, down+.8*r*sin(a))))
        centre = np.mean(ring, axis=0)

        def at(p, lift):
            return np.array((p[0], ridge+.14-p[1]*slope+lift, middle+side*p[1]))
        for k in range(11):
            q = [at(centre, .07), at(ring[k], .012), at(ring[(k+1) % 11], .012)]
            if np.cross(q[1]-q[0], q[2]-q[0])[1] < 0:
                q = [q[0], q[2], q[1]]
            mesh.face("moss", q, [(p[0], p[2]) for p in q], True)


def plank(mesh, text, centre, size, high, rng, chains=0.):
    """A routed park sign facing -z: brown board, cream letters. chains: metres of chain above it."""
    x, y, z = centre
    mesh.box("brown", (x, y, z), (*size, .07), grain=0, rng=rng)
    for dy in (-1, 1):
        mesh.box("timber", (x, y+dy*size[1]/2, z), (size[0]+.12, .07, .11), grain=0, rng=rng)
    if chains:
        for dx in (-1, 1):
            mesh.box("iron", (x+dx*size[0]*.4, y+size[1]/2+chains/2, z), (.03, chains, .03), grain=1)
    kit.text(mesh, "cream", text, (x, y-.36*high, z-.036), -X, Y, high)


def pier(mesh, px, rng):
    """The wall between two boxes: river stone, spread at the foot, and the trunk on it that carries the header."""
    mesh.box("stone", (px, GROUND/2, (FRONT+.7+BACK)/2), (PARTY, GROUND, BACK-FRONT-.7), rng=rng)
    frustum(mesh, "stone", (px, FRONT+.38), 0., 1.55, (.86, .62), (.62, .46), rng)
    mesh.box("stone", (px, 1.62, FRONT+.38), (1.4, .14, 1.06), rng=rng)
    log(mesh, (px, 1.66, FRONT+.38), (px, GROUND-.1, FRONT+.38), .40, rng, 16)
    # Struts of round wood carry the eave.
    log(mesh, (px, 2.75, FRONT+.05), (px, 4.22, FRONT-1.75), .13, rng, 10)
    alpine.lantern(mesh, (px, 2.5, FRONT-.02), -Z, rng)


def firewood(mesh, x, z, rng):
    """A stack of split logs between two stakes."""
    for row in range(5):
        for k in range(6-row % 2):
            c = np.array((x-.52+.2*k+.1*(row % 2), .1+.17*row, z))
            log(mesh, c-Z*.24, c+Z*.24, rng.uniform(.08, .1), rng, 7)


def bay(mesh, x, number, rng):
    """One box around x: ceiling, workshop, lamp and its number on a hanging sign."""
    half, back = BAY/2-PARTY/2, BACK-.35
    mesh.box("timber", (x, GROUND+.06, (FRONT+BACK)/2), (BAY, .12, BACK-FRONT), rng=rng, skip=((1, 1),))
    for jx in np.arange(x-BAY/2+.8, x+BAY/2-.3, 1.6):
        log(mesh, (jx, GROUND-.12, FRONT+.3), (jx, GROUND-.12, BACK-.1), .13, rng, 8)
    boxes.walls(mesh, x, half, GROUND, FRONT+.7, back, rng)
    boxes.furnish(mesh, x, number, back, rng)
    boxes.lamps(mesh, x, GROUND, FRONT+1.6, back-1.6)
    plank(mesh, f"{number:02d}", (x, GROUND-1.02, FRONT-.05), (1.35, .72), .44, rng, .30)


def porch(mesh, x, rng):
    """The gable over the middle box of a lodge: a truss of round logs under its own shake roof."""
    top, half, slope, front = WALL+1.95, 5.2, .56, FRONT-3.3
    back = (FRONT+BACK)/2
    for s in (-1, 1):
        # The slope ends where it meets the lodge's own.
        q = [(x, top+.12, front), (x+s*half, top+.12-half*slope, front), (x+s*half, top+.12-half*slope, FRONT+.4), (x, top+.12, back)]
        roof(mesh, q, rng, Z)
        a, b = np.array((x, top-.12, front+.25)), np.array((x+s*(half-.1), top-.12-(half-.1)*slope, front+.25))
        log(mesh, a, b, .19, rng, 12)
        log(mesh, (x+s*3.9, 4.35, front+.3), (x+s*3.9, 4.35, FRONT+.3), .2, rng, 12)
        log(mesh, (x+s*.25, 4.62, front+.25), (x+s*2.2, top-.12-2.2*slope, front+.25), .12, rng, 10)
    log(mesh, (x-4.7, 4.42, front+.25), (x+4.7, 4.42, front+.25), .21, rng, 14)
    log(mesh, (x, 4.5, front+.25), (x, top-.2, front+.25), .16, rng, 12)
    log(mesh, (x, top-.1, front-.35), (x, top-.1, back), .17, rng, 12)


def lodge(mesh, first, count, rng, raised, name):
    """Boxes first+1 to first+count under one shake roof, its header one long trunk. name: on the gable's sign."""
    x0 = BAY*(first-10)
    x1 = x0+BAY*count
    wall = WALL+raised
    for k in range(count):
        bay(mesh, x0+BAY*(k+.5), first+k+1, rng)
    log(mesh, (x0-.55, GROUND+.12, FRONT+.38), (x1+.55, GROUND+.12, FRONT+.38), .40, rng, 18)
    alpine.boards(mesh, "timber", (x1, GROUND+.4, FRONT+.3), (x0, GROUND+.4, FRONT+.3), wall-GROUND-.4+.1, -Z, rng)
    alpine.boards(mesh, "timber", (x0, 0., BACK), (x1, 0., BACK), wall, Z, rng, pitch=.5)
    rise, depth = (BACK-FRONT)/2*tan(PITCH), BACK-FRONT

    def gable(s):
        return wall-GROUND+rise*(1.-abs(s-depth/2)/(depth/2))
    alpine.boards(mesh, "timber", (x0, GROUND, FRONT), (x0, GROUND, BACK), 0., -X, rng, top=gable)
    alpine.boards(mesh, "timber", (x1, GROUND, BACK), (x1, GROUND, FRONT), 0., X, rng, top=lambda s: gable(depth-s))
    # The two raised lodges in the middle share one roof line.
    gables = (0. if first == 10 else .9, 0. if first == 5 else .9)
    ridge = alpine.gable_roof(mesh, x0, x1, FRONT, BACK, wall, rng, eave=EAVE, gables=gables, guards=False)
    moss(mesh, x0, x1, ridge, (FRONT+BACK)/2, tan(PITCH), rng, 26)
    # The rafters' round heads look out from under the eave.
    low = wall-EAVE*tan(PITCH)
    for x in np.arange(x0+.6, x1, 1.2):
        log(mesh, (x, low+.42, FRONT-.6), (x, low-.49, FRONT-EAVE-.35), .10, rng, 8)
    middle = x0+BAY*count/2
    porch(mesh, middle, rng)
    plank(mesh, name, (middle, 3.62, FRONT-3.02), (6.6, .74), .42, rng, .16)
    # A chimney of river stone at the end.
    cx, cz = x0+BAY*.5, BACK-1.7
    frustum(mesh, "stone", (cx, cz), wall-.6, ridge+1.3, (.95, .75), (.62, .55), rng)
    mesh.box("stone", (cx, ridge+1.37, cz), (1.5, .16, 1.35), rng=rng)
    return ridge


def lookout(mesh, ridge, rng):
    """The fire lookout over the start line: a log shaft, a gallery and a glazed cab under a pyramid of shakes."""
    c, base, deck = np.array((0., 0., (FRONT+BACK)/2)), ridge-1.6, ridge+2.2
    for k, y in enumerate(np.arange(base, deck, .30)):
        for s in (-1, 1):
            a, b = (X, Z) if k % 2 else (Z, X)
            log(mesh, c+Y*y+s*1.7*b-a*2.05, c+Y*y+s*1.7*b+a*2.05, .165, rng, 9)
    mesh.box("timber", c+Y*(deck+.06), (6., .14, 6.), rng=rng)
    for s in (-1, 1):
        for along, out in ((X, Z), (Z, X)):
            for h, r in ((.55, .05), (1.02, .07)):
                log(mesh, c+Y*(deck+h)+s*2.85*out-along*2.95, c+Y*(deck+h)+s*2.85*out+along*2.95, r, rng, 8)
            for t in np.linspace(-2.85, 2.85, 6):
                log(mesh, c+Y*(deck+.1)+s*2.85*out+t*along, c+Y*(deck+1.12)+s*2.85*out+t*along, .06, rng, 8)
            # Diagonal struts under the gallery.
            for t in (-1.4, 1.4):
                log(mesh, c+Y*(deck-1.5)+s*1.8*out+t*along, c+Y*deck+s*2.75*out+t*along, .09, rng, 8)
            n = s*out
            mesh.box("timber", c+Y*(deck+.55)+n*1.95, np.abs(along)*3.9+Y*.9+np.abs(out)*.1, grain=1, rng=rng)
            mesh.box("glass", c+Y*(deck+1.62)+n*1.93, np.abs(along)*3.8+Y*1.3+np.abs(out)*.04)
            for t in np.linspace(-1.95, 1.95, 5):
                mesh.box("timber", c+Y*(deck+1.62)+n*1.95+t*along, (.11, 1.4, .11), grain=1, rng=rng)
            mesh.box("timber", c+Y*(deck+2.35)+n*1.95, np.abs(along)*4.1+Y*.18+np.abs(out)*.14, rng=rng)
    top, high = deck+2.4, deck+4.1
    corner = [c+Y*top+i*3.0*X+j*3.0*Z for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for k in range(4):
        a, b = corner[(k+1) % 4], corner[k]
        mesh.face("shake", [a, b, c+Y*high], [(0., 0.), (6., 0.), (3., 3.45)])
        mesh.quad("timber", [a-Y*.02, b-Y*.02, b+Y*.10, a+Y*.10])
    mesh.quad("timber", [p-Y*.02 for p in corner], grain=X)
    log(mesh, c+Y*(high-.3), c+Y*(high+2.4), .045, rng, 8)
    plank(mesh, "RACE CONTROL", (0., deck+.62, c[2]-2.98), (4.6, .74), .44, rng)


def pitlane():
    """The ranger station: four lodges and the fire lookout."""
    rng, mesh = np.random.default_rng(1968), Mesh()
    # The crews' cloths show the Alpine pass's national colours.
    boxes.cloth = lambda *_, **__: None
    names = ("CAMPFIRE LODGE", "RANGER STATION", "VISITOR CENTER", "TRAILHEAD")
    ridges = [lodge(mesh, 5*k, 5, rng, (0., .45, .45, 0.)[k], names[k]) for k in range(4)]
    for k in range(21):
        px = BAY*(k-10)
        pier(mesh, px, rng)
        z = FRONT-.55
        if k % 5 == 2:
            mesh.extend(bear(.95), (px-.1, 0., z-.15))
        elif k % 2:
            firewood(mesh, px-.05, z, rng)
        else:
            boxes.tyre_stack(mesh, px-.1, z, 3+k % 3, rng, cover=k % 4 == 0)
    boxes.markings(mesh, 20, BAY, STALL, FRONT)
    lookout(mesh, max(ridges), rng)
    return refinish(mesh)


def pitwall():
    """8 m of a fallen trunk on its stone footing."""
    rng, mesh = np.random.default_rng(1969), Mesh()
    mesh.box("stone", (0., .20, 0.), (8., .56, .6), rng=rng, skip=((1, -1),))
    angle, n = np.linspace(0., tau, 28, endpoint=False), 9
    lobes = wood.waves(rng, 4, 2, 5)
    rows = [np.stack((np.full(28, x), .72+(.355+.012*lobes(angle+.8*sin(pi*(x+4.)/4.)))*np.sin(angle), .355*np.cos(angle)), axis=1)
            for x in np.linspace(-4., 4., n)]
    for j in range(n-1):
        for i in range(28):
            k = (i+1) % 28
            q = [rows[j][i], rows[j][k], rows[j+1][k], rows[j+1][i]]
            u = tau*.355*np.array((i, i+1, i+1, i))/28
            mesh.face("bark", q[::-1], np.column_stack((u, [p[0]+4. for p in q]))[::-1], True)
    # Moss lies along its back in long cushions.
    for x in (-3., -.7, 1.9):
        size = rng.uniform(.7, 1.1)
        ring = [(x+size*cos(a)*rng.uniform(.8, 1.1), .24*sin(a)*rng.uniform(.7, 1.1)) for a in np.linspace(0., tau, 13)[:-1]]
        for k in range(12):
            (a, b), (c, d) = ring[k], ring[(k+1) % 12]
            q = [np.array((x, 1.10, 0.)), np.array((c, .72+(.362**2-d*d)**.5, d)), np.array((a, .72+(.362**2-b*b)**.5, b))]
            mesh.face("moss", q, [(p[0], p[2]) for p in q], True)
    return mesh


def pitstand():
    """The crews' stand of the Alpine pass in this design's wood, without its flag."""
    boxes.cloth = lambda *_, **__: None
    return refinish(boxes.stand())


# ---------------------------------------------------------------- the gates

def start_leg(rng):
    """A living trunk with its roots, cut off where the crossing trunk lies on it."""
    mesh, n = Mesh(), 84
    angle = np.linspace(0., tau, n, endpoint=False)
    cut, lobes = wood.furrows(rng, n), wood.waves(rng, 4, 3, 6)
    rings = []
    for h in (-1.5, -.4, 0., .3, .7, 1.3, 2.2, 3.4, 4.8, 6.2, 7.6, 8.4):
        r = .80-.012*max(h, 0.)+np.exp(-max(h, 0.)/.8)*(.20+.16*lobes(angle))+.05-.11*cut(h*2.5)
        rings.append(np.stack((r*np.cos(angle), np.full(n, h), -r*np.sin(angle)), axis=1))
    wood.skin(mesh, "bark", rings)
    wood.face_of(mesh, rings[-1], 1, (0, 2))
    return mesh


def start_beam(rng):
    """The trunk across the road, NOMINAL metres between its legs, moss and ferns of the crown on its back."""
    mesh, n = Mesh(), 64
    angle = np.linspace(0., tau, n, endpoint=False)
    cut, lobes = wood.furrows(rng, n), wood.waves(rng, 4, 2, 5)
    rings = []
    for x in np.linspace(-12.4, 12.4, 26):
        r = .86-.012*(x+12.4)+.04*lobes(angle+.05*x)-.10*cut(x*1.7)
        rings.append(np.stack((r*np.cos(angle), r*np.sin(angle), np.full(n, x)), axis=1))
    laid = Mesh()
    wood.lying(laid, rings, rng)
    wood.face_of(laid, rings[0], -1)
    wood.face_of(laid, rings[-1], 1)
    # From along z to along x, resting in the legs' tops.
    mesh.extend(laid, (0., 7.55, 0.), np.array([[0., 0., -1.], [0., 1., 0.], [1., 0., 0.]]))
    return mesh


def slab(rng):
    """The board on chains under the crossing trunk: a slab with its natural edges. Its face is the material sign."""
    mesh = Mesh()
    x = np.linspace(-4.3, 4.3, 25)
    upper = 6.02+.05*np.sin(x*1.9+.4)+.035*np.sin(x*5.1)-.10*(abs(x)/4.3)**6
    lower = 4.52+.06*np.sin(x*1.4+2.)+.035*np.sin(x*4.3+1.)+.12*(abs(x)/4.3)**6
    for z, material, flip in ((-.09, "sign", True), (.09, "timber", False)):
        for k in range(len(x)-1):
            q = [(x[k], lower[k], z), (x[k+1], lower[k+1], z), (x[k+1], upper[k+1], z), (x[k], upper[k], z)]
            # The face looks at the approaching cars; u runs to their right.
            uv = [(-p[0], p[1]) for p in q]
            mesh.face(material, q[::-1] if flip else q, uv[::-1] if flip else uv)
    rim = [*zip(x, lower), *zip(x[::-1], upper[::-1])]
    for k in range(len(rim)):
        (a, b), (c, d) = rim[k], rim[(k+1) % len(rim)]
        mesh.quad("bark", [(a, b, -.09), (c, d, -.09), (c, d, .09), (a, b, .09)])
    for at in (-3.5, 3.5):
        for y in np.arange(6.02, 6.85, .12):
            wide = round((y-6.02)/.12) % 2
            mesh.box("iron", (at, y, 0.), (.07 if wide else .025, .13, .025 if wide else .07), grain=1)
    return mesh


def finish_leg(rng):
    """A pylon of river stone with twin posts, and a carved bear in front that waves the cars through."""
    mesh = Mesh()
    frustum(mesh, "stone", (0., 0.), -1., 3.5, (1.25, 1.25), (.86, .86), rng)
    mesh.box("stone", (0., 3.60, 0.), (2.0, .22, 2.0), rng=rng)
    for x in (-.42, .42):
        for z in (-.42, .42):
            log(mesh, (x, 3.68, z), (x, 7.3, z), .20, rng, 14)
    for y in (4.4, 6.3):
        log(mesh, (-.95, y, 0.), (.95, y, 0.), .13, rng, 10)
        log(mesh, (0., y+.24, -.95), (0., y+.24, .95), .13, rng, 10)
    mesh.extend(bear(1.25), (0., 0., -2.0))
    return mesh


def finish_beam(rng):
    """The truss of round logs under a mossy shake roof, NOMINAL metres between the pylons."""
    mesh, half = Mesh(), NOMINAL/2
    for z in (-.42, .42):
        for y, r in ((5.35, .22), (7.0, .20)):
            log(mesh, (-half-1.5, y, z), (half+1.5, y, z), r, rng, 14)
        for k in range(8):
            a, b = -half+k*2.5, -half+(k+1)*2.5
            low, high = (5.4, 6.95) if k % 2 else (6.95, 5.4)
            log(mesh, (a, low, z), (b, high, z), .12, rng, 9)
    slope, reach = .62, 1.75
    ridge = 7.35+reach*slope
    for s in (-1, 1):
        q = [(-half-2., ridge+.12, 0.), (half+2., ridge+.12, 0.), (half+2., 7.35+.12, s*reach), (-half-2., 7.35+.12, s*reach)]
        roof(mesh, q, rng, X, .12)
    for x in np.arange(-half-1.4, half+1.5, 1.4):
        for s in (-1, 1):
            log(mesh, (x, ridge-.10, s*.05), (x, 7.25, s*(reach+.12)), .08, rng, 8)
    # The board on the truss: sign, as on the start.
    mesh.box("timber", (0., 6.18, -.70), (8.0, 1.62, .12), grain=0, rng=rng)
    mesh.quad("sign", [(-3.86, 6.92, -.77), (3.86, 6.92, -.77), (3.86, 5.44, -.77), (-3.86, 5.44, -.77)], grain=-X)
    return mesh


def gate():
    """The objects of both gates."""
    rng = np.random.default_rng(1970)
    housing, lenses = alpine.lamps()
    parts = {"Start Leg": start_leg(rng), "Start Beam": start_beam(rng), "Start Sign": slab(rng), "Lamps": refinish(housing),
             "Finish Leg": finish_leg(rng), "Finish Beam": finish_beam(rng)}
    return parts | {f"Lens {k}": lens for k, lens in enumerate(lenses)}


PARTS = {"redwood_pitlane": pitlane, "redwood_pitwall": pitwall, "redwood_pitstand": pitstand, "redwood_gate": gate}
VIEWS = {"redwood_pitlane": (((-26., 5., -14.), (2., 5., 18.)), ((-41., 1.9, 2.), (-28., 3., 18.))),
         "redwood_pitwall": (((-3., 2.2, -5.), (0., .5, 0.)),), "redwood_pitstand": (((-3., 2.4, 5.), (0., 1.5, 0.)),),
         "redwood_gate": (((-4., 2., -30.), (0., 4.6, 0.)), ((-4., 2., 14.), (0., 4.6, 40.)))}


def dress_names():
    """Rough colours or photos for the preview's materials."""
    import bpy
    photo = {"bark": ("metasequoia_bark", 3.2), "stone": ("mossy_stone_wall", 3.), "timber": ("Planks037A", 2.), "carved": ("Planks037A", 1.4),
             "pine": ("Planks037A", 2.), "shake": ("AlpineShingles", 2.), "moss": ("moss_wood", 2.4), "char": None, "rings": None}
    tint = {"carved": (.55, .36, .22), "pine": (1.6, 1.4, 1.1), "shake": (.62, .54, .46), "moss": (.45, .55, .4), "char": (.05, .04, .04),
            "rings": (.55, .33, .2), "forest": (.05, .11, .06), "brown": (.12, .055, .025), "cream": (.85, .78, .58), "sign": (.12, .055, .025),
            "iron": (.03, .03, .03), "glass": (.05, .07, .08), "lens": (.4, 0., 0.), "lamp": (1., .8, .5)}
    for material in bpy.data.materials:
        wood.PHOTOS[material.name] = photo.get(material.name)
        wood.TINT[material.name] = tint.get(material.name, (.4, .4, .4) if not photo.get(material.name) else (1., 1., 1.))


def dress():
    """Rough colours or photos on the preview's materials, magenta on back faces."""
    dress_names()
    wood.dress()


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    folder = None
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        args = args[args.index("--preview")+2:]
        folder.mkdir(parents=True, exist_ok=True)
    for name in args or PARTS:
        alpine.reset()
        built = PARTS[name]()
        if not isinstance(built, dict):
            built = {name: built}
        elif folder:
            # Assemble both gates at their modelled width, the finish 40 m behind the start.
            legs = [("Start Leg", -10., 0.), ("Start Leg", 10., 0.), ("Start Beam", 0., 0.), ("Start Sign", 0., 0.), ("Lamps", 0., 0.),
                    ("Finish Leg", -10., 40.), ("Finish Leg", 10., 40.), ("Finish Beam", 0., 40.)]
            whole = Mesh()
            for part, x, z in legs:
                whole.extend(built[part], (x, 0., z))
            built = {name: whole}
        objs = [o for key, mesh in built.items() for o in kit.objects(mesh, key)]
        print(f"{name}: {sum(m.count() for m in built.values())} corners", flush=True)
        if folder:
            dress()
            for k, (location, target) in enumerate(VIEWS[name]):
                alpine.preview(objs, folder/f"{name}{k}.png", location, target)
        else:
            kit.export(ROOT/"assets/music"/(name+".glb"), objs)


if __name__ == "__main__":
    main()
