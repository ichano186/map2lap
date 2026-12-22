"""Build Norway's pit and gates: blender -b -P tools/data/music/build_norway_pit.py [-- [--preview DIR] [parts ...]]

Each part goes to assets/music/<name>.glb in glTF axes and metres. songnorwaypit places them.

- norway_pitlane: twenty harbour warehouses, one box each, gable to gable along the lane: x along it (bays every 9.6 m
  around x = 0, songpit.BAY), z metres right of the race edge (fronts at 14.4 m, back walls at 22.6 m).
- norway_pitwall: 8 m of a timber bulwark under snow, centred on the physical divider.
- norway_pitstand: a crew's hut on the pit wall.
- norway_gate: the start and finish gates, x to the left, y up, z forward along the road. "Start Leg" and "Finish Leg"
  stand at the road's sides, the beams are modelled for 20 m between the legs (songnorwaypit.NOMINAL). "Lens 0" to
  "Lens 5" are AC's start lights.

Materials are songnorwaykit's and, inside the boxes, songalpinepit's."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_boxes as boxes  # noqa: E402
import alpine_kit as kit  # noqa: E402
import build_norway as norway  # noqa: E402
from alpine_kit import Mesh  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
X, Y, Z = np.eye(3)
BAY, FRONT, BACK, GROUND, STALL = 9.6, 14.4, 22.6, 4.4, 12.
PIER = 1.3
COLOURS = ("red", "ochre", "clapboard", "red", "teal", "tarred", "red", "clapboard", "ochre", "red")


def bulkhead(mesh, x):
    """The lamp of a ship's deck on the wall between two boxes."""
    c = np.array((x, 3.15, FRONT-.06))
    mesh.box("iron", c, (.34, .34, .06))
    mesh.box("lamp", c-Z*.12, (.20, .20, .16))
    for dx in (-.11, .11):
        mesh.box("iron", c-Z*.13+X*dx, (.025, .26, .20))
    mesh.box("iron", c-Z*.12+Y*.14, (.30, .04, .26))


def warehouse(mesh, k, rng):
    """The warehouse over box k: an open ground floor, boarded storeys and a snowy gable to the lane."""
    x = BAY*(k-9.5)
    colour = COLOURS[k % len(COLOURS)]
    trim = "white" if colour != "clapboard" else "grey"
    upper, rise = (2.7, 3.5, 3.1, 4.0)[(k*3+k//4) % 4], (3.6, 4.2, 3.9)[k*2 % 3]
    a, top, ridge = BAY/2, GROUND+upper, GROUND+upper+rise
    middle = .5*(FRONT+BACK)
    for z, n in ((FRONT, -1.), (BACK, 1.)):
        low = GROUND-.75 if n < 0 else 0.
        face = np.array([(x-a, low, z), (x-a, top, z), (x, ridge, z), (x+a, top, z), (x+a, low, z)])
        out = np.cross(face[1]-face[0], face[2]-face[0])[2]
        mesh.quad(colour, face if out*n > 0 else face[::-1], offset=rng.uniform(0., 9., 2), grain=X)
        for s in (-1, 1):
            mesh.box(trim, (x+s*(a-.08), .5*(GROUND+top), z+.03*n), (.15, top-GROUND, .09), grain=1)
            mesh.beam(trim, (x-s*.08, ridge+.06, z+.34*n), (x+s*(a+.03), top-.03, z+.34*n), .05, .26)
    for s in (-1, 1):
        wall = np.array([(x+s*a, GROUND-.75, FRONT), (x+s*a, GROUND-.75, BACK), (x+s*a, top, BACK), (x+s*a, top, FRONT)])
        out = np.cross(wall[1]-wall[0], wall[2]-wall[0])[0]
        mesh.quad(colour, wall if out*s > 0 else wall[::-1], grain=Z)
        slope = np.array([(x, ridge, FRONT-.35), (x, ridge, BACK+.35), (x+s*a, top, BACK+.35), (x+s*a, top, FRONT-.35)])
        up = np.cross(slope[1]-slope[0], slope[2]-slope[0])[1] > 0
        mesh.quad("timber", (slope[::-1] if up else slope)-.01*Y, grain=Z)
    norway.blanket(mesh, [(x-a, top+.05), (x, ridge+.05), (x+a, top+.05)], FRONT-.42, BACK+.42, rng, .30, 7)
    # A storey of windows, the hatch and the hoist under the ridge.
    for dx in ((-2.9, 0., 2.9) if k % 3 else (-2.6, 2.6)):
        norway.window(mesh, (x+dx, GROUND+1.35, FRONT), -Z, 1.0, 1.3, trim)
        norway.window(mesh, (x+dx, GROUND+1.35, BACK), Z, 1.0, 1.3, trim)
    if upper > 3.3:
        for dx in (-1.5, 1.5):
            norway.window(mesh, (x+dx, top+.35, FRONT), -Z, .8, 1.0, trim)
    if k % 3 == 0:
        mesh.box("timber", (x, GROUND+1.5, FRONT-.03), (1.7, 2.3, .06), grain=1, rng=rng)
        mesh.beam("timber", (x, ridge-.75, FRONT+.4), (x, ridge-.75, FRONT-1.5), .20, .26, rng=rng)
        norway.rod(mesh, "steel", (x, ridge-.85, FRONT-1.3), (x, GROUND+2.9, FRONT-1.3), .02, 5)
        mesh.box("orange", (x, GROUND+2.8, FRONT-1.3), (.24, .28, .18))
    else:
        norway.window(mesh, (x, top+.42*rise+.2, FRONT), -Z, .75, .9, trim)
    # The open box below, with a workshop of its own.
    opening = BAY-PIER
    mesh.box("timber", (x, GROUND-.55, FRONT-.02), (opening+.7, .46, .36), grain=0, rng=rng)
    norway.cushion(mesh, (x, GROUND-.32, FRONT-.10), (opening+.6, .24), rng, .12)
    mesh.box("white", (x, GROUND-.55, FRONT-.215), (1.1, .42, .03))
    kit.text(mesh, "sign_blue", str(k+1), (x, GROUND-.69, FRONT-.232), -X, Y, .28, .02)
    mesh.box("timber", (x, GROUND+.02, middle), (BAY-.1, .1, BACK-FRONT-.1), rng=rng, skip=((1, 1),))
    boxes.walls(mesh, x, BAY/2-.25, GROUND, FRONT+.7, BACK-.35, rng)
    boxes.furnish(mesh, x, k+1, BACK-.35, rng)
    boxes.lamps(mesh, x, GROUND, FRONT+1.6, BACK-1.95)
    # The sliding doors stand open before the wall.
    for s in (-1, 1):
        c = np.array((x+s*(opening/2-.55), 1.95, FRONT+.32))
        mesh.box(colour if colour != "clapboard" else "teal", c, (1.1, 3.6, .07), grain=1, rng=rng)
        mesh.beam(trim, c-Y*1.6-X*.45-Z*.05, c+Y*1.6+X*.45-Z*.05, .04, .13)
        for y in (-1.7, 1.7):
            mesh.box(trim, c+Y*y-Z*.05, (1.1, .13, .04))


def pitlane():
    """The row of warehouses with the walls between their boxes, floats, crates and the marks on the ground."""
    rng, mesh = np.random.default_rng(1898), Mesh()
    for k in range(20):
        warehouse(mesh, k, rng)
    for k in range(21):
        x = BAY*(k-10)
        mesh.box("stone", (x, GROUND/2, .5*(FRONT+BACK)+.2), (.5, GROUND, BACK-FRONT-.5), rng=rng)
        mesh.box("stone", (x, (GROUND-.75)/2, FRONT+.12), (PIER, GROUND-.75, .5), rng=rng)
        bulkhead(mesh, x)
        # Within 85 cm of the front, so that nobody drives into it.
        if k % 3 == 0:
            for j in range(3):
                norway.crate(mesh, (x-.02, .02, FRONT-.45), rng) if j == 0 else None
        elif k % 3 == 1:
            for j in range(3):
                norway.ball(mesh, ("orange", "white", "orange")[j], (x-.32+.32*j, .20, FRONT-.36), (.2, .2, .2), 6, 10)
        else:
            norway.cushion(mesh, (x, .0, FRONT-.42), (1.2, .75), rng, .42)
    boxes.markings(mesh, 20, BAY, STALL, FRONT)
    print(f"norway_pitlane: {mesh.count()} corners", flush=True)
    return mesh


def pitwall():
    """Eight metres of bulwark: tarred beams between posts, the plough's snow on top."""
    rng, mesh = np.random.default_rng(1899), Mesh()
    mesh.box("concrete", (0., .12, 0.), (8., .5, .64), rng=rng, skip=((1, -1),))
    for y in (.50, .76):
        mesh.box("timber", (0., y, 0.), (8., .25, .46), grain=0, rng=rng)
    mesh.box("tarred", (0., .94, 0.), (8., .12, .62), grain=0, rng=rng)
    for x in (-3., -1., 1., 3.):
        mesh.box("tarred", (x, .50, 0.), (.26, .9, .58), grain=1, rng=rng)
    # The snow runs on into the next module at full height.
    ends = np.linspace(-4., 4., 15)
    rings = []
    for k, x in enumerate(ends):
        h = .16+(.05*rng.normal() if 0 < k < 14 else 0.)
        rings.append([(x, 1.0, -.29), (x, 1.0+.75*h, -.25), (x, 1.0+h, 0.), (x, 1.0+.75*h, .25), (x, 1.0, .29)])
    norway.loft(mesh, "snow", rings, caps=False)
    return mesh


def pitstand():
    """A crew's hut on the pit wall: x along it, z across from the wall's middle towards the pit lane."""
    rng, mesh = np.random.default_rng(1900), Mesh()
    for x in (-1.4, 1.4):
        mesh.box("timber", (x, 2.05, -.22), (.12, 2.0, .12), grain=1, rng=rng)
        mesh.box("timber", (x, 1.4, 1.02), (.12, 2.8, .12), grain=1, rng=rng)
        side = np.array([(x, 1.08, -.22), (x, 1.08, 1.02), (x, 2.8, 1.02), (x, 3.05, -.22)])
        for q in (side, side[::-1]):
            mesh.quad("red", q+.02*kit.unit(np.cross(q[1]-q[0], q[2]-q[0])), grain=Z)
    mesh.box("red", (0., 1.42, -.27), (2.9, .72, .05), grain=0, rng=rng)
    mesh.box("white", (0., 1.80, -.27), (2.96, .07, .12))
    kit.text(mesh, "white", "HAVN", (0., 1.32, -.30), -X, Y, .26, .02)
    roof = np.array([(-1.75, 3.16, -.62), (-1.75, 2.76, 1.4), (1.75, 2.76, 1.4), (1.75, 3.16, -.62)])
    mesh.quad("timber", roof if np.cross(roof[1]-roof[0], roof[2]-roof[0])[1] < 0 else roof[::-1], grain=X)
    for z, y in ((-.63, 3.10), (1.41, 2.70)):
        mesh.box("white", (0., y, z), (3.52, .16, .04))
    # Snow on the shed roof, as a tilted pillow.
    rings = []
    for x in np.linspace(-1.74, 1.74, 8):
        rings.append([(x, 3.17, -.63), (x, 3.32+.03*rng.normal(), -.52), (x, 3.13+.03*rng.normal(), .45), (x, 2.93, 1.3), (x, 2.77, 1.42)])
    norway.loft(mesh, "snow", rings)
    mesh.box("timber", (0., 1.1, .12), (2.7, .06, .72), grain=0, rng=rng)
    tilt = np.stack((X, kit.unit(Y-.22*Z), kit.unit(Z+.22*Y)))
    for x in (-.85, 0., .85):
        mesh.box("iron", (x, 1.46, .02), (.66, .42, .05), tilt)
        mesh.box("screen", np.array((x, 1.46, .02))+tilt[2]*.028, (.6, .36, .006), tilt)
        mesh.box("iron", (x, 1.2, -.02), (.06, .16, .06), grain=1)
    for x in (-.6, .6):
        mesh.box("orange", (x, .72, .82), (.40, .07, .36))
        norway.rod(mesh, "steel", (x, .02, .82), (x, .7, .82), .035)
    norway.rod(mesh, "white", (1.4, 2.7, 1.02), (1.4, 4.5, 1.02), .025)
    boxes.cloth(mesh, (1.4, 4.45, 1.02), X, -Y, 1.0, .7, ("red_flag", "white", "sign_blue", "white", "red_flag"), rng, .06)
    return mesh


# ---------------------------------------------------------------- the gates

LOW, HIGH = 6.5, 9.3    # The start's gallery: floor over the road and eaves.


def start_leg():
    """A tarred crib of four posts that carries the gallery, stone at its foot."""
    rng, m = np.random.default_rng(1), Mesh()
    m.box("stone", (0., .35, 0.), (1.9, 1.5, 2.9), rng=rng, skip=((1, -1),))
    for x in (-.68, .68):
        for z in (-1.15, 1.15):
            m.box("tarred", (x, LOW/2+.5, z), (.30, LOW-1., .30), grain=1, rng=rng)
        for y in (1.2, 3.8):
            for s in (-1, 1):
                m.beam("tarred", (x, y, -1.1*s), (x, y+2.5, 1.1*s), .10, .18, rng=rng)
    for y in (1.25, 3.8, LOW-.15):
        for z in (-1.15, 1.15):
            m.box("tarred", (0., y, z), (1.7, .24, .24), grain=0, rng=rng)
    norway.cushion(m, (0., 1.1, 0.), (1.8, 2.8), rng, .16)
    m.box("iron", (0., 3.0, -1.36), (.26, .34, .10))
    m.box("lamp", (0., 3.0, -1.46), (.18, .24, .12))
    return m


def start_beam():
    """The red boathouse over the road, twenty metres long with lit windows and a deep roof of snow."""
    rng, m = np.random.default_rng(2), Mesh()
    a, h = 11., 1.5
    for s in (-1, 1):
        wall = np.array([(-a, LOW, s*h), (a, LOW, s*h), (a, HIGH, s*h), (-a, HIGH, s*h)])
        m.quad("red", wall if s > 0 else wall[::-1], grain=X)
        end = np.array([(s*a, LOW, h), (s*a, LOW, -h), (s*a, HIGH, -h), (s*a, HIGH+1.25, 0.), (s*a, HIGH, h)])
        m.quad("red", end if s > 0 else end[::-1], grain=Z)
        for x in np.r_[np.arange(-9.6, -4.5, 2.4), np.arange(4.9, 9.8, 2.4)]:
            norway.window(m, (x, .5*(LOW+HIGH)+.1, s*h), s*Z, 1.0, 1.25)
        for z in (-h, h):
            m.box("white", (s*a, .5*(LOW+HIGH), z), (.18, HIGH-LOW, .18), grain=1)
        slope = np.array([(-a-.4, HIGH+1.33, 0.), (a+.4, HIGH+1.33, 0.), (a+.4, HIGH-.32, s*(h+.42)), (-a-.4, HIGH-.32, s*(h+.42))])
        up = np.cross(slope[1]-slope[0], slope[2]-slope[0])[1] > 0
        m.quad("slate", slope if up else slope[::-1], grain=X)
        m.quad("timber", (slope[::-1] if up else slope)-.05*Y, grain=X)
        m.box("white", (0., HIGH-.36, s*(h+.44)), (2*a+.8, .16, .05))
        for t in (-1, 1):
            m.beam("white", (t*(a+.42), HIGH+1.34, 0.), (t*(a+.42), HIGH-.34, s*(h+.44)), .05, .24)
    m.box("tarred", (0., LOW-.12, 0.), (2*a+.3, .24, 2*h+.3), grain=0, rng=rng)
    # The snow lies along x here: blanket runs along z, so turn it.
    snow = Mesh()
    norway.blanket(snow, [(-h-.44, HIGH-.25), (0., HIGH+1.38), (h+.44, HIGH-.25)], -a-.42, a+.42, rng, .34, 13)
    m.extend(snow, axes=np.array([[0., 0., 1.], [0., 1., 0.], [-1., 0., 0.]]))
    return m


def start_sign():
    """The board with the start's name before the gallery, facing the grid."""
    m = Mesh()
    board(m, 7.6, 2.0, .5*(LOW+HIGH)+.12, -1.62)
    return m


def board(m, wide, high, y, z):
    """A framed board whose picture (material sign) reads from -z, and a plain back."""
    q = [(wide/2, y-high/2, z), (wide/2, y+high/2, z), (-wide/2, y+high/2, z), (-wide/2, y-high/2, z)]
    uv = [(0., 0.), (0., 1.), (1., 1.), (1., 0.)]
    p = np.array(q)
    front = np.cross(p[1]-p[0], p[2]-p[0])[2] < 0
    m.face("sign", p if front else p[::-1], uv if front else uv[::-1])
    m.box("white", (0., y, z+.05), (wide+.2, high+.2, .08))


def finish_leg():
    """A small harbour light: red over white on a stone foot, its lamp under a cap of snow."""
    rng, m, n = np.random.default_rng(3), Mesh(), 14
    a = np.linspace(0., tau, n+1)[:-1]

    def ring(r, y):
        return np.column_stack((r*np.cos(a), np.full(n, y), -r*np.sin(a)))
    norway.loft(m, "stone", [ring(1.0, -.4), ring(.98, .9)])
    for low, high, key in ((.9, 3.1, "iron_white"), (3.1, 5.3, "iron_red"), (5.3, 7.4, "iron_white")):
        norway.loft(m, key, [ring(.88-.04*low, low), ring(.88-.04*high, high)], caps=False)
    norway.loft(m, "iron_red", [ring(.62, 7.3), ring(.95, 7.5), ring(.95, 7.62)])
    norway.loft(m, "lamp", [ring(.42, 7.62), ring(.42, 8.5)])
    for k in range(0, n, 2):
        p = ring(.46, 7.62)[k]
        norway.rod(m, "iron_red", p, p+.9*Y, .03, 5)
    norway.loft(m, "iron_red", [ring(.62, 8.5), ring(.40, 8.85), ring(.05, 9.3)])
    norway.loft(m, "snow", [ring(.64, 8.55), ring(.46, 8.88), ring(.14, 9.25)])
    norway.cushion(m, (0., .85, 0.), (2.0, 2.0), rng, .15)
    return m


def finish_beam():
    """A timber truss between the two lights with snow and glass floats along it."""
    rng, m = np.random.default_rng(4), Mesh()
    a = 10.
    for y, z in ((6.45, -.3), (6.45, .3), (7.45, 0.)):
        m.box("timber", (0., y, z), (2*a, .24, .24), grain=0, rng=rng)
    for k, x in enumerate(np.arange(-a+1., a, 1.)):
        up = k % 2
        for z in (-.3, .3):
            m.beam("timber", (x-.5, 6.5 if up else 7.4, z if up else 0.), (x+.5, 7.4 if up else 6.5, 0. if up else z), .09, .12, rng=rng)
    norway.cushion(m, (0., 7.56, 0.), (2*a-.2, .3), rng, .16)
    for x in np.arange(-8.4, 8.5, 1.4):
        if abs(x) > 3.6:
            norway.rod(m, "iron", (x, 6.35, -.3), (x, 5.95, -.3), .012, 4)
            norway.ball(m, "orange" if int(x*10) % 4 else "lamp", (x, 5.75, -.3), (.2, .2, .2), 6, 10)
    return m


def finish_sign():
    """The finish's name on the truss."""
    m = Mesh()
    board(m, 6.4, 1.7, 7.05, -.55)
    return m


def lamps():
    """The housing of the start lights below the gallery and its six lenses."""
    m, lenses = Mesh(), []
    y = LOW-.62
    m.box("iron", (0., y, -1.1), (4.5, .72, .24))
    m.box("iron", (0., y+.40, -1.22), (4.6, .05, .5))
    for x in (-1.9, 1.9):
        m.box("iron", (x, LOW-.24, -1.1), (.1, .26, .1))
    for k in range(6):
        lens = Mesh()
        # AC lights them from the left as the grid sees it: +x is left.
        boxes.lathe(lens, "glass", (1.8-.72*k, y, -1.225), -Z, [(.26, 0.), (.20, .05), (0., .07)], 16)
        lenses.append(lens)
    return m, lenses


def gate():
    """The objects of both gates."""
    housing, lenses = lamps()
    objs = kit.objects(housing, "Lamps")
    for name, make in (("Start Leg", start_leg), ("Start Beam", start_beam), ("Start Sign", start_sign), ("Finish Leg", finish_leg),
                       ("Finish Beam", finish_beam), ("Finish Sign", finish_sign)):
        objs += kit.objects(make(), name)
    for k, lens in enumerate(lenses):
        objs += kit.objects(lens, f"Lens {k}")
    return objs


VIEWS = {"norway_pitlane": ((-16., 6., -8.), (6., 5., 18.)), "norway_pitwall": ((-3., 2., -4.), (0., .5, 0.)),
         "norway_pitstand": ((-3., 2.4, 5.), (0., 1.8, 0.)), "norway_gate": ((-6., 2.5, -24.), (0., 6., 0.))}


def main():
    from build_alpine_pit import preview, reset
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    folder = None
    if "--preview" in args:
        k = args.index("--preview")
        folder = Path(args[k+1])
        del args[k:k+2]
        folder.mkdir(parents=True, exist_ok=True)
    makers = {"norway_pitlane": pitlane, "norway_pitwall": pitwall, "norway_pitstand": pitstand}
    for name in args or VIEWS:
        reset()
        objs = gate() if name == "norway_gate" else kit.objects(makers[name](), name)
        kit.export(ROOT/"assets/music"/(name+".glb"), objs)
        if folder:
            norway.dress()
            if name == "norway_gate":
                import bpy
                for role in ("Start", "Finish"):
                    shown = []
                    for o in objs:
                        kind = o.name.split()[0]
                        o.hide_render = kind != role and not (role == "Start" and kind in ("Lamps", "Lens"))
                        if o.name.startswith(role+" Leg"):
                            o.location.x = 10.
                            other = o.copy()
                            other.location.x = -10.
                            bpy.context.scene.collection.objects.link(other)
                            shown.append(other)
                    preview(objs, folder/f"{name}_{role.lower()}.png", *VIEWS[name])
                    for o in shown:
                        bpy.data.objects.remove(o)
            else:
                preview(objs, folder/(name+".png"), *VIEWS[name])


if __name__ == "__main__":
    main()
