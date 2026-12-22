"""The buildings of the Ha Long song design: town houses, old merchants' houses, fishing houses, temple, pagoda, garage.

Each function draws one model onto a halong_parts.Part, footprint centred on x = 0, its front at z = 0 and the house
behind it (+Z). Walls run FOOT metres into the ground, for a plot that falls away.
"""
from functools import partial
from math import cos, pi, sin, tau

import numpy as np

import halong_parts as kit

FOOT = 2.4
STOREY = 3.35


def _rng(name):
    return np.random.default_rng([ord(c) for c in name])


def facing(m, key, points, out, grain=None):
    """A flat polygon seen from the side that out points to, mapped level and upright. AC draws no back of a face."""
    p = np.asarray(points, float)
    if np.cross(p[1]-p[0], p[2]-p[0]) @ np.asarray(out, float) < 0.:
        p = p[::-1]
    across = 2 if abs(out[0]) > abs(out[2]) else 0
    uv = p[:, [across, 1]]
    m.face(key, p, uv if grain is None else uv[:, ::-1])


def flank(s, x, y0, y1, z0, z1):
    """Corners of the upright rectangle at s*x between two heights and two depths. Pure."""
    return [(s*x, y0, z0), (s*x, y0, z1), (s*x, y1, z1), (s*x, y1, z0)]


def casement(m, x, y, w, h, frame, bars):
    """A plain window that stays within its reveal: neighbours stand a hand's breadth away. bars: an iron grille."""
    kit.pane(m, "glass", x, y, .15, w, h)
    m.box("concrete", (x, y-.04, .04), (w+.16, .08, .22))
    if m.lod:
        kit.strips(m, frame, x, y, .09, w, h, ())
        return
    for s in (-1, 1):
        m.box(frame, (x+s*(w/2.-.03), y+h/2., .11), (.06, h, .06), grain=1)
        m.box(frame, (x, y+h/2.+s*(h/2.-.03), .11), (w, .06, .06))
    m.box(frame, (x, y+h/2., .11), (.05, h, .05), grain=1)
    if bars:
        for k in range(1, round(w/.16)):
            m.box("dark", (x-w/2.+k*w/round(w/.16), y+h/2., .03), (.016, h, .016), grain=1)
        m.box("dark", (x, y+h/2., .03), (w, .02, .02))


def downpipe(m, x, low, top, z=-.055):
    """A rain pipe with its hopper and brackets."""
    m.log("concrete", (x, low, z), (x, top-.2, z), .045, 4 if m.lod else 8)
    m.box("concrete", (x, top-.14, z), (.2, .22, .10))
    if not m.lod:
        for y in np.arange(low+1., top-.5, 1.7):
            m.box("steel", (x, y, z), (.13, .05, .09))


def washing(m, x0, x1, y, z, rng):
    """Clothes on a line between x0 and x1."""
    kit.tube(m, "steel", [(x0, y, z), (x1, y, z)], .010, 4, False)
    for x in np.arange(x0+.12, x1-.3, .36):
        key, long = rng.choice(("white", "bluecloth", "cloth", "greencloth", "lemon")), rng.uniform(.42, .68)
        grid = [[(x+.28*u, y-v*long, z+.03*sin(9.*u+x)) for u in ((0., 1.) if m.lod else (0., .33, .66, 1.))] for v in (0., 1.)]
        kit.sheet(m, key, np.array(grid), two=True)


def side_face(m, paint, d, top, floors, storey, frame, rng):
    """A blind side of a house, its middle at x = 0: stair windows on every floor, plaster bands and a rain pipe."""
    holes = []
    for floor in range(floors):
        y = floor*storey+(1.35 if floor else 1.55)
        for x in (-d*.24, d*.20) if d > 9. else (0.,):
            wide = .9 if rng.random() < .6 else .6
            holes.append((x, y, wide, 1.15 if wide > .7 else .7))
    kit.wall(m, paint, -d/2., d/2., -FOOT, top, 0., holes, .18, (FOOT+.7, "damp"))
    for hole in holes:
        casement(m, *hole, frame, hole[1] < storey)
    for floor in range(1, floors):
        m.box("damp", (0., floor*storey+.05, -.02), (d, .14, .05))
    downpipe(m, d*.40, -.4, top)


def back_face(m, paint, w, top, floors, storey, frame, shutters, trim, rng):
    """The yard side of a house, its middle at x = 0: kitchen door under a tin canopy, windows with shutters and
    grilles, a balcony with the washing, cooling units and pipes."""
    door = (-w*.24, 0., .95, 2.1)
    holes = [door, (w*.20, 1.05, min(1.3, w*.28), 1.1)]
    large = max(1, round((w-2.)/2.6))
    for floor in range(1, floors):
        y = floor*storey+.25
        for k in range(large):
            x = -w*.20 if large == 1 else (k-(large-1)/2.)*(w-1.6)/large-.35
            tall = floor == 1 and k == 0
            holes.append((x, y if tall else y+.8, 1.05, 2.15 if tall else 1.4))
        holes.append((w/2.-.75, y+1.35, .5, .6))
    kit.wall(m, paint, -w/2., w/2., -FOOT, top, 0., holes, .2, (FOOT+.7, "damp"))
    m.box("teak", (door[0], 1.05, .12), (door[2], 2.1, .06), grain=1, rng=rng)
    m.box("concrete", (door[0], -.10, -.30), (1.5, .2, .6))
    kit.awning(m, door[0], 2.62, 0., 1.7, .95, "rediron", .25)
    casement(m, *holes[1], frame, True)
    for x, y, wide, high in holes[2:]:
        if wide < .6:
            casement(m, x, y, wide, high, frame, False)
        else:
            kit.window(m, x, y, 0., wide, high, frame, shutters, bars=y > 2.*storey, rng=rng)
    for floor in range(1, floors):
        y = floor*storey
        m.box(trim, (0., y+.05, -.03), (w, .16, .08))
        aircon(m, w/2.-.72, y+.62, 0.)
    if floors > 1:
        # A narrow iron balcony before the first floor's door.
        x, y, out = holes[2][0], storey+.25, .85
        a, b = max(-w/2.+.1, x-1.15), min(w/2.-1.3, x+1.15)
        m.box("concrete", ((a+b)/2., y-.08, -out/2.), (b-a, .14, out))
        kit.balustrade(m, (a+.05, -out+.05), (b-.05, -out+.05), y-.01, "iron", .9)
        for u in (a+.05, b-.05):
            kit.balustrade(m, (u, -out+.05), (u, 0.), y-.01, "iron", .9)
        washing(m, a+.1, b-.1, y+1.85, -out+.12, rng)
    downpipe(m, -w/2.+.16, -.4, top)
    # A soil pipe from the bathrooms, and the gas bottles and pots of the kitchen.
    m.log("concrete", (w/2.-.30, -.4, -.07), (w/2.-.30, top-.9, -.07), .06, 4 if m.lod else 8)
    for k in range(2):
        kit.lathe(m, "bluecloth", (w*.06+.36*k, 0., -.24), [(0., 0.), (.15, .02), (.15, .52), (.08, .62), (.08, .7), (0., .72)], 12)
    pots(m, [(w*.36, 0., -.32), (w*.27, 0., -.36)], rng)


def body(m, name, key, w, d, top, floors, storey, side="damp", frame="whitepaint", shutters="greenpaint", trim="lime"):
    """The sides and the back of a house whose front is drawn by hand, down to its footing."""
    for s in (-1, 1):
        part = kit.Part(m.lod)
        side_face(part, side, d, top, floors, storey, frame, _rng(f"{name}/side{s}"))
        m.turned(part, s*pi/2., (s*w/2., 0., d/2.))
    part = kit.Part(m.lod)
    back_face(part, key, w, top, floors, storey, frame, shutters, trim, _rng(name+"/back"))
    m.turned(part, pi, (0., 0., d))


def aircon(m, x, y, z):
    """An outdoor unit on brackets: fan grille, slats and pipe."""
    m.box("white", (x, y, z-.18), (.82, .56, .30))
    if m.lod:
        return
    m.box("dark", (x-.10, y, z-.335), (.50, .48, .012))
    for r in (.08, .14, .20):
        ring = [(x-.10+r*cos(t), y+r*sin(t), z-.35) for t in np.linspace(0., tau, 15)]
        kit.tube(m, "white", ring, .006, 4, False)
    for k in range(6):
        t = k*tau/6
        m.beam("white", (x-.10, y, z-.35), (x-.10+.23*cos(t), y+.23*sin(t), z-.35), .008, .008)
    for s in (-1, 1):
        m.beam("steel", (x+s*.3, y-.30, z), (x+s*.3, y-.30, z-.36), .03, .03)
    kit.tube(m, "white", [(x+.41, y-.1, z-.2), (x+.52, y-.12, z-.16), (x+.52, y-1.2, z-.03)], .025, 6)


def flag(m, x, y, z, out=1.5):
    """The red flag with the yellow star, on a slanting pole, hanging slightly folded."""
    tip = np.array([x, y+out*.75, z-out])
    kit.tube(m, "steel", [(x, y, z), tip], .018, 6)
    # Cut the star into the cloth. A flat badge intersects the folds and vanishes on one side in AC.
    # Each point and notch runs out to the hem, clockwise from the middle of the top edge.
    angle = np.arange(10)*pi/5.
    radius = np.tile([.20, .08], 5)
    star = .5+np.column_stack((radius*np.sin(angle)/.92, -radius*np.cos(angle)/.66))
    hem = [(.5, 0.), (1., 0.), (1., .28), (1., 1.), (.77, 1.),
           (.5, 1.), (.23, 1.), (0., 1.), (0., .28), (0., 0.)]
    rings = np.linspace(star, hem, 2 if m.lod else 4)

    def cloth(key, corners):
        uv = np.asarray(corners)
        u, v = uv.T
        p = tip+np.column_stack((.92*u, -.66*v-.22*u, .10*np.sin((7.+2.*v)*u)))
        # As in kit.sheet, keep two millimetres between the faces so Blender retains both sides.
        kit.two_sided(m, key, p, p+(0., 0., .002), uv)

    for i in range(len(star)):
        cloth("star", [(.5, .5), star[i-1], star[i]])
        for a, b in zip(rings, rings[1:]):
            cloth("flag", [a[i-1], b[i-1], b[i], a[i]])


def tank(m, x, y, z):
    """A stainless water tank lying in its rack, on nearly every roof in Vietnam."""
    for s in (-1, 1):
        for t in (-1, 1):
            m.box("steel", (x+s*.55, y+.35, z+t*.35), (.05, .7, .05), grain=1)
    f = np.array([-.86, -.82, -.7, -.3, -.26, .26, .3, .7, .82, .86])
    r = np.array([.2, .44, .52, .52, .55, .55, .52, .52, .44, .2])
    kit.tube(m, "steel", np.column_stack((x+f, np.full(10, y+1.1), np.full(10, z))), r, 18)


def pots(m, places, rng):
    """Glazed pots with leafy plants. places are (x, y, z)."""
    for x, y, z in places:
        pot = kit.own(rng)
        r = pot.uniform(.13, .20)
        kit.lathe(m, pot.choice(("redtiles", "bluecloth", "damp")), (x, y, z), [(0., .01), (.72*r, 0.), (r, .7*r), (1.02*r, 1.5*r), (1.14*r, 1.6*r), (.9*r, 1.55*r)], 12)
        for k in range(5 if m.lod else 26):
            t, tall = pot.uniform(0., tau), pot.uniform(.35, .85)
            base = np.array([x, y+1.5*r, z])
            out = np.array([cos(t), 0., sin(t)])
            across = np.array([-sin(t), 0., cos(t)])*pot.uniform(.03, .06)*(2. if m.lod else 1.)
            spine = [base+out*tall*.55*f**1.5+(0., tall*(f-.55*f**3), 0.) for f in (0., .35, .7, 1.)]
            wide = (.35, 1., .8, .02)
            kit.sheet(m, "leaf", np.array([[p-across*w, p+across*w] for p, w in zip(spine, wide)]), two=True)


def cornice(m, key, w, y, z, steps=((.10, .10), (.18, .08), (.27, .12))):
    """Stepped moulding along the front at height y."""
    for out, high in steps:
        m.box(key, (0., y+high/2., z-out/2.+.02), (w+2.*out*.4, high, out+.04))
        y += high
    return y


def shopfront(m, w, z, rng, style, paint):
    """The open or shuttered ground floor of a town house, within a frame of height STOREY."""
    rng = kit.own(rng)
    wide, high = w-.7, 2.75
    if style == "panels":
        kit.panels(m, 0., z+.05, wide, high, rng=rng, open_=2)
        return
    kit.pane(m, "dark", 0., 0., z+2.6, wide, high)
    m.box("paving", (0., .04, z+1.3), (wide, .08, 2.6))
    for s in (-1, 1):
        facing(m, paint, flank(s, wide/2., 0., high, z+.2, z+2.6), (-s, 0., 0.))
    if style == "shutter":
        kit.pane(m, "blueshutter", -wide/4., 0., z+.12, wide/2.-.06, high)
        m.box("shutter", (wide/4., high-.22, z+.16), (wide/2., .44, .30))
    else:
        m.box("shutter", (0., high-.20, z+.16), (wide, .40, .30))
    if m.lod:
        return
    m.box("steel", (0., high/2., z+.1), (.08, high, .08), grain=1)
    # Goods inside: shelves, crates and a counter, seen past the open half.
    for y in (.55, 1.05, 1.55, 2.05):
        m.box("plank", (wide/4., y, z+2.35), (wide/2.-.2, .035, .4))
        for k in range(int(wide/.34)):
            m.box(rng.choice(("orange", "lemon", "bluecloth", "greencloth", "white", "cloth", "redpaint")), (.18+k*.17, y+.13, z+2.33), (.13, rng.uniform(.14, .26), .2))
    m.box("teak", (wide/4.+.1, .48, z+1.1), (1.2, .96, .5), rng=rng)
    for k in range(3):
        m.box("plank", (.35+k*.42, .17+.02*k, z+.42), (.38, .28, .30), rng=rng)
        for j in range(5):
            m.blob(rng.choice(("orange", "lemon", "dragon", "melon")), (.25+k*.42+.05*j, .36, z+.38+.05*(j % 2)), .062, rng=rng, jitter=.05)


def tubehouse(m, name, w=4.6, d=14., floors=3, paint="mint", trim="lime", shutters="greenpaint", style="open", top="terrace", rail="iron",
              canopy="blueiron", sign="redpaint", side="damp"):
    """A narrow Vietnamese town house: shop below, balconies above, damp blind sides, a tiled gable or a roof terrace."""
    rng = _rng(name)
    height = STOREY*floors+.25
    body(m, name, paint, w, d, height, floors, STOREY, side, "whitepaint", shutters, trim)
    pier = .35
    kit.wall(m, paint, -w/2., w/2., 0., STOREY, 0., [(0., 0., w-2.*pier, 2.75)], .22, (.5, "damp"))
    m.quad("concrete", [(w/2., -FOOT, 0.), (-w/2., -FOOT, 0.), (-w/2., 0., 0.), (w/2., 0., 0.)])
    m.box("paving", (0., -.35, -.45), (w-.1, .8, .9))
    shopfront(m, w, .0, rng, style, paint)
    if style != "panels":
        kit.awning(m, 0., 3.02, 0., w-.2, 1.7, canopy)
    # A painted board above the shop.
    m.box(sign, (0., 3.32, -.07), (w-.5, .55, .08), rng=rng)
    m.box("gold", (0., 3.32, -.118), (w-1.5, .16, .012))
    for floor in range(1, floors):
        y = STOREY*floor+.25
        recess = floor % 2 == 1 or style == "panels"
        door, small = (0., w*.40, 2.45) if w < 4.4 else (-w*.17, 1.15, 2.4), None
        holes = [(door[0], y, door[1], door[2])]
        if w >= 4.4:
            small = (w*.24, y+.85, 1.05, 1.5)
            holes.append(small)
        kit.wall(m, paint, -w/2., w/2., y-.25, y+STOREY-(0. if floor == floors-1 else .25), 0., holes, .2)
        kit.window(m, door[0], y, 0., door[1], door[2], "whitepaint", shutters, rng=rng)
        if small:
            kit.window(m, small[0], small[1], 0., small[2], small[3], "whitepaint", shutters, bars=not recess, rng=rng)
        # Balcony slab with a moulded edge and a railing on three sides.
        out = 1.05 if recess else .55
        m.box(trim, (0., y-.10, -out/2.), (w-.08, .16, out))
        m.box(trim, (0., y-.20, -out/2.+.04), (w-.22, .08, out-.08))
        x = w/2.-.09
        kit.balustrade(m, (-x, -out+.05), (x, -out+.05), y-.02, rail)
        for s in (-1, 1):
            kit.balustrade(m, (s*x, -out+.05), (s*x, 0.), y-.02, rail)
        for s in (-1, 1):
            m.box(trim, (s*(w/2.-.11), y+STOREY/2.-.25, -.04), (.22, STOREY, .08), grain=1)
        pots(m, [(rng.uniform(-w*.42, w*.42), y, -out+.28) for _ in range(3)], rng)
        aircon(m, w*.27, y+2.75, -.02)
        dry = kit.own(rng)
        if floor == 1:
            # Washing on a line below the slab.
            for k in range(5):
                a = -w*.36+k*.33
                grid = np.array([[(a+u*.27, y+1.95-v*dry.uniform(.5, .6), -out+.16+.03*sin(9.*u+k)) for u in (0., .33, .66, 1.)] for v in (0., 1.)])
                kit.sheet(m, dry.choice(("white", "bluecloth", "cloth", "greencloth", "lemon")), grid, two=True)
            kit.tube(m, "steel", [(-w*.42, y+1.97, -out+.16), (w*.30, y+1.97, -out+.16)], .008, 4, False)
    y = cornice(m, trim, w, height, 0.)
    if top == "gable":
        kit.gable_roof(m, d*.0+w+.1, d*.62, height, 2.1, "redtiles", .5, trim, z=d*.31)
        for s in (-1, 1):
            corners = [(s*w/2., height, 0.), (s*w/2., height+2.1, d*.31), (s*w/2., height, d*.62)]
            facing(m, "damp", corners, (s, 0., 0.))
        m.quad("concrete", [(-w/2., height, d), (w/2., height, d), (w/2., height, d*.6), (-w/2., height, d*.6)])
    else:
        m.quad("concrete", [(-w/2., height, d), (w/2., height, d), (w/2., height, 0.), (-w/2., height, 0.)])
        kit.balustrade(m, (-w/2.+.1, -.05), (w/2.-.1, -.05), y, "breeze", .8)
        for s in (-1, 1):
            m.box(paint, (s*(w/2.-.08), height+.45, d/2.), (.16, .9, d))
        # A stair house with an iron canopy, then the tank.
        m.box(paint, (-w*.18, height+1.25, d*.62), (w*.56, 2.5, 3.2))
        m.box("blueshutter", (-w*.18, height+1.05, d*.62-1.62), (.9, 2.1, .06))
        lid = np.array([[(-w*.18+a*(w*.34), height+2.75-.25*b, d*.62-2.6+b*4.6) for a in (-1., 0., 1.)] for b in (0., 1.)])
        kit.sheet(m, "iron", lid, two=True, smooth=False)
        tank(m, w*.18, height, d*.36)
        pots(m, [(x, height, .55) for x in np.linspace(-w*.36, w*.36, 4)], rng)
    if top == "pediment":
        n = 5 if m.lod else 15
        ring = [(w*.40*cos(t), y+.8+1.0*sin(t), .02) for t in np.linspace(0., pi, n)]
        facing(m, paint, ring, (0., 0., -1.))
        facing(m, paint, [(p[0], p[1], .3) for p in ring], (0., 0., 1.))
        for a, b in zip(ring, ring[1:]):
            facing(m, paint, [a, b, (b[0], b[1], .3), (a[0], a[1], .3)], (0., 1., 0.))
        kit.tube(m, trim, ring, .10, 8)
        kit.lathe(m, trim, (0., y+1.72, .06), [(.02, 0.), (.16, .06), (.10, .16), (.20, .34), (.14, .55), (0., .72)], 12)
    flag(m, -w/2.+.25, STOREY+1.6, -.05)


def merchant(m, name, w=8.4, d=13., paint="ochre", gallery=True, lanterns=7, upper=3.0):
    """An old trading house: ochre lime wash, dark timber doors, a gallery with louvred shutters and mossy barrel tiles."""
    rng = _rng(name)
    ground, eave = 3.3, 3.3+upper
    body(m, name, paint, w, d, eave, 2, ground, paint, "teak", "greenpaint", "damp")
    door = w-1.6
    kit.wall(m, paint, -w/2., w/2., 0., ground, 0., [(0., 0., door, 2.55)], .2, (.6, "damp"))
    m.box("stone", (0., -FOOT/2.+.06, -.75), (w+.2, FOOT+.12, 1.5), rng=rng)
    m.box("stone", (0., -.16, -1.65), (w*.5, .3, .4), rng=rng)
    kit.panels(m, 0., .0, door, 2.55, rng=rng, open_=2 if rng.random() < .7 else 4)
    count = max(3, round(w/2.3))
    xs = (np.arange(count)-(count-1)/2.)*(w/count)
    y = ground+.25
    holes = [(x, y+.02 if gallery else y+.75, 1.25, 2.15 if gallery else 1.45) for x in xs]
    kit.wall(m, paint, -w/2., w/2., ground, eave, 0., holes, .2)
    for x, sill, a, b in holes:
        kit.window(m, x, sill, 0., a, b, "teak", rng.choice(("greenpaint", "teak", "bluepaint")), rng=rng)
    if gallery:
        # The gallery stands on turned posts over the pavement and carries the eave.
        for x in np.linspace(-w/2.+.12, w/2.-.12, count+1):
            kit.lathe(m, "stone", (x, .12, -1.32), [(.20, 0.), (.21, .10), (.15, .20)], 12)
            m.log("teak", (x, .32, -1.32), (x, eave-.10, -1.32), .085, 12)
            m.beam("teak", (x, y-.12, -1.42), (x, y-.12, .2), .10, .16, rng=rng)
        m.box("plank", (0., y-.02, -.70), (w, .05, 1.42), rng=rng)
        m.box("teak", (0., y-.12, -1.38), (w+.1, .22, .08), rng=rng)
        kit.balustrade(m, (-w/2.+.1, -1.34), (w/2.-.1, -1.34), y, "wood", .92)
        for s in (-1, 1):
            kit.balustrade(m, (s*(w/2.-.1), -1.34), (s*(w/2.-.1), 0.), y, "wood", .92)
        kit.gable_roof(m, w, d+1.5, eave+.02, 3.0, "tiles", .75, "damp", z=d/2.-.75)
        front, back = -1.5, d
    else:
        kit.awning(m, 0., ground+.1, 0., w+.2, 1.5, "tiles", .55)
        kit.gable_roof(m, w, d, eave, 2.7, "tiles", .8, "damp", z=d/2.)
        front, back = 0., d
    for s in (-1, 1):
        corners = np.array([(s*w/2., eave, front), (s*w/2., eave+2.8, (front+back)/2.), (s*w/2., eave, back)])
        facing(m, paint, corners, (s, 0., 0.))
        # Stepped fire wall above the verge.
        for k in range(5):
            f = k/5.
            for z0, z1 in ((front, (front+back)/2.), (back, (front+back)/2.)):
                a, b = z0+(z1-z0)*f, z0+(z1-z0)*(f+.2)
                m.box("damp", (s*(w/2.-.05), eave+2.8*(f+.1)+.12, (a+b)/2.), (.28, .62, abs(b-a)+.02))
    colours = ("lantern_red", "lantern_gold", "lantern_red", "lantern_blue", "lantern_green")
    reach = -1.2 if gallery else -.75
    for k, x in enumerate(np.linspace(-w/2.+.7, w/2.-.7, lanterns)):
        kit.lantern(m, (x, 2.35+.14*(k % 2), reach), .17+.05*(k % 3), colours[k % 5], .45)
    pots(m, [(s*(w/2.-.45), .06, -1.0) for s in (-1, 1)]+[(x, y, -1.05) for x in xs[::2]] if gallery else [(s*(w/2.-.45), .06, -.8) for s in (-1, 1)], rng)
    flag(m, w/2.-.35, 2.5, -.1 if not gallery else -1.4, 1.2)


def raft(m, w, d, rng):
    """A plank deck on float barrels whose top lies .55 m above the water line y = 0. Centred on the origin."""
    rng = kit.own(rng)
    for z in np.linspace(-d/2.+.5, d/2.-.5, max(2, round(d/1.7))):
        for x in np.linspace(-w/2.+.6, w/2.-.6, max(2, round(w/1.25))):
            kit.drum(m, (x, .12, z), key="drum" if rng.random() < .8 else "greencloth")
    for x in np.linspace(-w/2.+.1, w/2.-.1, max(3, round(w/1.8))):
        m.beam("plank", (x, .44, -d/2.), (x, .44, d/2.), .10, .12, rng=rng)
    if m.lod:
        m.box("plank", (0., .53, 0.), (w, .05, d))
        return
    for z in np.arange(-d/2.+.1, d/2., .205):
        m.box("plank", (rng.uniform(-.03, .03), .53+rng.uniform(-.006, .006), z), (w, .045, .19), grain=0, rng=rng, skip=((1, -1),))


def floating(m, name, w=6.2, d=5.0, paint="bluepaint", roof="iron", porch=1.8, nets=True):
    """A fishing family's floating house on its raft: plank walls, tin roof, porch with hammock, nets, plants and washing."""
    rng = _rng(name)
    deck, z0 = .56, -d/2.+porch
    raft(m, w+2.6, d+2.6, rng)
    part = kit.Part(m.lod)
    holes = [(-w*.22, 0., .95, 2.05), (w*.20, .85, 1.3, 1.05)]
    kit.wall(part, paint, -w/2., w/2., 0., 2.5, 0., holes, .10)
    kit.pane(part, "dark", -w*.22, 0., .45, .95, 2.05)
    kit.window(part, w*.20, .85, 0., 1.3, 1.05, "whitepaint", "greenpaint" if paint != "greenpaint" else "bluepaint", rng=rng)
    deep = d-porch
    for s in (-1, 1):
        face = kit.Part(m.lod)
        kit.wall(face, paint, -deep/2., deep/2., 0., 2.5, 0., [(0., .9, .9, .95)], .10)
        casement(face, 0., .9, .9, .95, "whitepaint", False)
        part.turned(face, s*pi/2., (s*w/2., 0., deep/2.))
        tri = np.array([(s*w/2., 2.5, 0.), (s*w/2., 2.5+.95, deep/2.), (s*w/2., 2.5, deep)])
        facing(part, "mat", tri, (s, 0., 0.))
    rear = kit.Part(m.lod)
    kit.wall(rear, paint, -w/2., w/2., 0., 2.5, 0., [(-w*.24, 0., .9, 2.), (w*.22, .9, 1.1, .95)], .10)
    rear.box("plank", (-w*.24, 1., .06), (.9, 2., .05), grain=1, rng=rng)
    kit.window(rear, w*.22, .9, 0., 1.1, .95, "whitepaint", "greenpaint" if paint != "greenpaint" else "bluepaint")
    part.turned(rear, pi, (0., 0., deep))
    if not m.lod:
        for x in np.linspace(-w/2., w/2., 5):
            part.box("whitepaint", (x, 1.25, -.02), (.09, 2.5, .05), grain=1, rng=rng)
        part.box("whitepaint", (0., 2.44, -.03), (w, .12, .06), rng=rng)
    kit.gable_roof(part, w, deep, 2.5, .95, roof, .5, "plank", z=deep/2., sag=.05, thick=.04)
    kit.awning(part, 0., 2.62, -.35, w+.4, porch-.2, "blueiron" if roof != "blueiron" else "iron", .35)
    for x in np.linspace(-w/2., w/2., 4):
        part.log("plank", (x, 0., -porch+.15), (x, 2.20, -porch+.15), .045, 7)
    m.extend(part, (0., deck, z0))
    # A rail around the working side of the raft.
    if not m.lod:
        grid = [(-w/2.+.4+2.0*u, deck+1.35-.75*sin(pi*u)-.10*abs(v), z0-porch*.55+.42*v*(sin(pi*u)**.5 if 0 < u < 1 else 0.)) for v in (-1., -.4, 0., .4, 1.) for u in np.linspace(0., 1., 13)]
        kit.sheet(m, "cloth", np.array(grid).reshape(5, 13, 3), two=True)
    if nets:
        x = w/2.+.75
        for z in np.linspace(-d/2.+.4, d/2.-.4, 4):
            m.log("bamboo", (x, deck, z), (x, deck+1.9, z), .035, 6)
        m.log("bamboo", (x, deck+1.9, -d/2.), (x, deck+1.9, d/2.), .035, 6)
        cols = 5 if m.lod else 25
        grid = np.array([[(x+.10*sin(5.*u+3.*v)*v, deck+1.9-v*(1.25+.30*sin(9.*u)**2), -d/2.+.2+u*(d-.4)) for u in np.linspace(0., 1., cols)] for v in (0., .3, .6, 1.)])
        kit.sheet(m, "net", grid, two=True)
    pots(m, [(-w/2.-.8, deck, z) for z in np.linspace(-d/2., d/2., 5)], rng)
    for k in range(3):
        m.box("plank", (-w/2.-.7+.5*k, deck+.17, -d/2.-.6), (.44, .32, .36), rng=rng)
    kit.drum(m, (w/2.-.2, deck+.44, -d/2.-.6), axis=(0., 1., 0.))
    for k in range(3):
        ring = [(w/2.+.75+(.24-.03*k)*cos(t), deck+.05+.05*k, d/2.+.65+(.24-.03*k)*sin(t)) for t in np.linspace(0., tau, 17)]
        kit.tube(m, "rope", ring, .025, 5, False)
    flag(m, -w/2.-1.1, deck+1.5, -d/2.-.9, .5)
    m.log("bamboo", (-w/2.-1.1, deck, -d/2.-.9), (-w/2.-1.1, deck+1.6, -d/2.-.9), .03, 6)


def stilt(m, name, w=5.6, d=6.0, paint="greenpaint", roof="thatch"):
    """A house on bamboo and concrete stilts at the shore, floor at y = 1.2, with a landing stage in front."""
    rng = _rng(name)
    for x in np.linspace(-w/2.+.2, w/2.-.2, 4):
        for z in np.linspace(-1.6, d-.2, 5):
            m.log("concrete" if z > 0. else "bamboo", (x, -5., z), (x, 1.12, z), .10 if z > 0. else .07, 8)
    for z in np.linspace(-1.6, d-.2, 5):
        m.beam("plank", (-w/2., 1.05, z), (w/2., 1.05, z), .10, .14, rng=rng)
    boards = kit.own(rng)
    for z in np.arange(-1.8, d, .40 if m.lod else .20):
        m.box("plank", (0., 1.16, z), (w+.2, .05, .38 if m.lod else .185), rng=boards)
    part = kit.Part(m.lod)
    kit.wall(part, "mat", -w/2., w/2., 0., 2.6, 0., [(0., 0., 1.0, 2.05), (-w*.32, .8, 1.1, 1.1), (w*.32, .8, 1.1, 1.1)], .08)
    kit.pane(part, "dark", 0., 0., .5, 1.0, 2.05)
    for s in (-1, 1):
        kit.window(part, s*w*.32, .8, 0., 1.1, 1.1, paint, paint, rng=rng)
        face = kit.Part(m.lod)
        kit.wall(face, "mat", -(d-.4)/2., (d-.4)/2., 0., 2.6, 0., [(0., .85, 1., 1.)], .08)
        kit.window(face, 0., .85, 0., 1., 1., paint, paint)
        for x in (-(d-.4)/4., (d-.4)/4.):
            face.log("bamboo", (x, 0., -.03), (x, 2.6, -.03), .045, 6)
        part.turned(face, s*pi/2., (s*w/2., 0., (d-.4)/2.))
        tri = np.array([(s*w/2., 2.6, 0.), (s*w/2., 2.6+1.9, (d-.4)/2.), (s*w/2., 2.6, d-.4)])
        facing(part, "mat", tri, (s, 0., 0.))
        for z in (0., d-.4):
            part.log("bamboo", (s*w/2., 0., z), (s*w/2., 2.6, z), .06, 8)
    rear = kit.Part(m.lod)
    kit.wall(rear, "mat", -w/2., w/2., 0., 2.6, 0., [(-w*.25, 0., .9, 2.), (w*.22, .85, 1.1, 1.)], .08)
    rear.box("plank", (-w*.25, 1., .06), (.9, 2., .05), grain=1, rng=rng)
    kit.window(rear, w*.22, .85, 0., 1.1, 1., paint, paint)
    for x in np.linspace(-w/2., w/2., 5)[1:-1]:
        rear.log("bamboo", (x, 0., -.03), (x, 2.6, -.03), .045, 6)
    part.turned(rear, pi, (0., 0., d-.4))
    kit.gable_roof(part, w, d-.4, 2.6, 1.9, roof, .9, "bamboo", z=(d-.4)/2., thick=.22 if roof == "thatch" else .05)
    m.extend(part, (0., 1.19, 0.))
    kit.balustrade(m, (-w/2., -1.75), (w/2.-1.2, -1.75), 1.18, "wood", .85)
    pots(m, [(-w/2.+.3, 1.19, -1.3), (w/2.-.3, 1.19, -.4)], rng)
    if not m.lod:
        for k in range(6):
            m.beam("bamboo", (w/2.-.9, .85-.32*k, -1.85-.10*k), (w/2.-.2, .85-.32*k, -1.85-.10*k), .05, .05)
        for x in (w/2.-.9, w/2.-.2):
            m.log("bamboo", (x, 1.2, -1.75), (x, -1.4, -2.6), .035, 6)


def temple(m):
    """The communal house of a village: an open timber hall on a stone terrace under one great swept roof, 15 m wide."""
    rng = _rng("temple")
    w, d = 15., 9.
    m.box("stone", (0., .35-FOOT/2., d/2.), (w+3., .7+FOOT, d+3.), rng=rng)
    for k in range(4):
        m.box("stone", (0., .08+.16*k-.3, -1.9+.34*k), (4.6, .76, .36), rng=rng)
    for s in (-1, 1):
        # Stone dragons flow down both sides of the steps.
        path = [(s*2.55, .95+.10*sin(3.2*t)-.75*t, -1.0-1.15*t) for t in np.linspace(0., 1., 8)]
        kit.tube(m, "stone", path, np.linspace(.24, .15, 8), 10)
        kit.lathe(m, "stone", (s*2.55, .10, -2.2), [(.02, 0.), (.24, .10), (.28, .24), (.18, .42), (.06, .50), (0., .52)], 12)
    y = .70
    columns = np.linspace(-w/2.+.4, w/2.-.4, 7)
    for x in columns:
        for z in (.3, 2.5, d-2.5, d-.3):
            kit.lathe(m, "stone", (x, y, z), [(.34, 0.), (.36, .12), (.25, .24)], 14)
            m.log("lacquer", (x, y+.24, z), (x, y+4.1+(1.2 if 1. < z < d-1. and abs(x) < w/2.-1. else 0.), z), .19, 16)
            if not m.lod and z == .3:
                for k in (1.1, 3.4):
                    kit.tube(m, "gold", [(x, y+k, z), (x, y+k+.10, z)], .205, 16, False)
    for z in (.3, d-.3):
        m.box("lacquer", (0., y+3.95, z), (w-.3, .30, .18), rng=rng)
        m.box("gold", (0., y+3.70, z), (w-.5, .05, .14))
        m.box("lacquer", (0., y+3.45, z), (w-.5, .16, .12), rng=rng)
    if not m.lod:
        for a, b in zip(columns, columns[1:]):
            # Carved brackets and a pierced frieze between the columns.
            for s, x in ((1, a), (-1, b)):
                path = [(x+s*.18, y+2.85, .3), (x+s*.30, y+3.12, .3), (x+s*.60, y+3.28, .3), (x+s*.95, y+3.38, .3)]
                kit.tube(m, "gold", path, [.03, .06, .06, .03], 6)
            for k in range(9):
                x = a+.25+(b-a-.5)*k/8.
                m.box("gold", (x, y+3.58, .3), (.05, .22, .05), grain=1)
    # The sanctuary at the back, between folding doors, with an altar in red and gold.
    m.quad("teak", [(w/2.-.4, y, d-2.4), (-w/2.+.4, y, d-2.4), (-w/2.+.4, y+4., d-2.4), (w/2.-.4, y+4., d-2.4)], grain=(0., 1., 0.))
    facing(m, "teak", [(-w/2.+.4, y, d-2.38), (w/2.-.4, y, d-2.38), (w/2.-.4, y+4., d-2.38), (-w/2.+.4, y+4., d-2.38)], (0., 0., 1.), 1)
    kit.panels(m, 0., d-2.75, 5., 2.9, y, "teak", 4, rng)
    m.box("lacquer", (0., y+.55, d-3.6), (2.6, 1.1, .8))
    m.box("gold", (0., y+1.13, d-3.6), (2.8, .06, .95))
    for x in (-.9, 0., .9):
        kit.lathe(m, "gold", (x, y+1.16, d-3.6), [(.05, 0.), (.14, .08), (.09, .2), (.17, .34), (.12, .44)], 12)
    for s in (-1, 1):
        for z0 in (d-2.4,):
            for out in (-1., 1.):
                facing(m, "damp", flank(s, w/2.-.4+.01*s*out, y, y+4., z0, z0+2.2), (out, 0., 0.))
    kit.swept_roof(m, w, d, y+4.05, 4.3, "tiles", 1.05, None, 1.35, z=d/2.)
    # Two dragons face the pearl on the ridge.
    if not m.lod:
        top = y+4.05+4.3+.30
        for s in (-1, 1):
            t = np.linspace(0., 1., 18)
            path = np.column_stack((s*(.55+2.6*t), top+.30+.20*np.sin(9.*t)+.12*(1.-t), 0.*t+d/2.))
            kit.tube(m, "mint", path, .06+.10*np.sin(pi*np.clip(t*.9+.1, 0., 1.)), 8)
            for k in range(1, 16):
                m.beam("gold", path[k]+(0., .10, 0.), path[k]+(s*.10, .30, 0.), .02, .07)
        kit.lathe(m, "gold", (0., top+.10, d/2.), [(0., 0.), (.16, .08), (.22, .25), (.16, .42), (.05, .5), (0., .72)], 12)
    for x in columns[1:-1]:
        kit.lantern(m, (x+(columns[1]-columns[0])/2. if x < columns[-2] else 0., y+2.75, -.15), .30, "lantern_red", .7)


def pagoda(m):
    """A seven-storey octagonal brick pagoda, 25 m to its finial, on a balustraded stone base."""
    m.box("stone", (0., .4-FOOT/2., 4.2), (9.6, .8+FOOT, 9.6))
    for k in range(4):
        m.box("stone", (0., .1+.17*k-.3, -1.4+.34*k), (2.6, .74, .36))
    for a, b in (((-4.7, -.5), (-1.4, -.5)), ((1.4, -.5), (4.7, -.5)), ((-4.7, -.5), (-4.7, 8.9)), ((4.7, -.5), (4.7, 8.9)), ((-4.7, 8.9), (4.7, 8.9))):
        kit.balustrade(m, a, b, .8, "turned", .85)
    y, centre = .8, np.array([0., 0., 4.2])
    for level in range(7):
        r, high = 3.0*(1.-.082*level), 2.75-.17*level
        ring = [np.array([r*cos(pi/8.+k*pi/4.), 0., r*sin(pi/8.+k*pi/4.)]) for k in range(9)]
        eave = [p*(1.+.95/r) for p in ring]
        for a, b, ea, eb in zip(ring, ring[1:], eave, eave[1:]):
            out = (a+b)/np.linalg.norm(a+b)
            along = (b-a)/np.linalg.norm(b-a)
            wide = np.linalg.norm(b-a)
            place = np.stack((along, (0., 1., 0.), -out))
            face = kit.Part(m.lod)
            half = wide/2.
            gap = min(.72, wide*.42)
            kit.wall(face, "rose" if level % 2 else "ochre", -half, half, 0., high, 0., [(0., .35, gap, high-1.0)], .22)
            kit.pane(face, "dark", 0., .35, .2, gap, high-1.)
            for s in (-1, 1):
                face.box("lime", (s*(half-.07), high/2., -.03), (.16, high, .08), grain=1)
                face.box("lime", (s*(gap/2.+.05), .35+(high-1.)/2., -.03), (.08, high-1., .07), grain=1)
            face.box("lime", (0., high-.55, -.04), (gap+.3, .10, .12))
            face.box("lime", (0., .28, -.04), (gap+.3, .10, .14))
            m.extend(face, centre+(a+b)/2.+(0., y, 0.), place)
            # A tiled skirt roof with upturned corners.
            n = 2 if m.lod else 12
            u = np.linspace(0., 1., n+1)
            curl = .34*np.abs(2.*u-1.)**4
            rows = []
            for t in (0., .33, .66, 1.):
                p0, p1 = ea*(1.-t)+a*.97*t, eb*(1.-t)+b*.97*t
                rows.append([p0*(1.-f)+p1*f+(0., curl[i]*(1.-t)**2+.62*(.55*t+.45*t*t), 0.) for i, f in enumerate(u)])
            grid = np.array(rows)+centre+(0., y+high-.05, 0.)
            kit.sheet(m, "tiles", grid)
            kit.sheet(m, "lime", grid[:2]-(0., .10, 0.), down=True)
            if not m.lod:
                kit.sheet(m, "lime", np.stack((grid[0]-(0., .10, 0.), grid[0]+(0., .01, 0.))), two=True)
                kit.tube(m, "lime", np.array([r_[0] for r_ in rows])+centre+(0., y+high+.02, 0.), .055, 6)
                kit.lantern(m, grid[0, 0]-(0., .5, 0.), .10, "lantern_red", .25)
        y += high+.50
    top = [(1.35, 0.), (1.0, .30), (.52, .75), (.30, 1.10), (.42, 1.20), (.30, 1.35), (.36, 1.55), (.20, 1.72), (.27, 1.95), (.13, 2.15), (.18, 2.35), (.05, 2.6), (0., 3.4)]
    kit.lathe(m, "tiles", centre+(0., y-.15, 0.), top[:4], 8, False)
    kit.lathe(m, "gold", centre+(0., y-.15, 0.), top[3:], 14)


def gate(m):
    """The three-arched gate at the head of a village lane: 11 m wide, moss on old plaster, three small swept roofs."""
    def post(x, w, high, z=.0):
        m.box("damp", (x, high/2.-FOOT/2., z), (w, high+FOOT, 1.1))
        m.box("ochre", (x, high/2.+.3, z-.565), (w-.24, high-1.2, .03))
        m.box("ochre", (x, high/2.+.3, z+.565), (w-.24, high-1.2, .03))
        m.box("damp", (x, .35, z), (w+.2, .7, 1.3))
        m.box("damp", (x, high-.08, z), (w+.24, .22, 1.34))

    def arch(x, w, spring, top):
        n = 6 if m.lod else 20
        t = np.linspace(0., pi, n+1)
        r = w/2.
        for face in (-1, 1):
            z = face*.5
            for a, b in zip(t, t[1:]):
                q = [(x+r*cos(a), spring+r*sin(a), z), (x+r*cos(b), spring+r*sin(b), z), (x+r*cos(b), top, z), (x+r*cos(a), top, z)]
                facing(m, "damp", q, (0., 0., face))
            kit.tube(m, "lime", [(x+(r+.10)*cos(a), spring+(r+.10)*sin(a), z*1.04) for a in t], .07, 6)
        inner = np.array([[(x+r*cos(a), spring+r*sin(a), z) for a in t] for z in (-.5, .5)])
        kit.sheet(m, "damp", inner, down=True)
    for x, w, high in ((-2.75, 1.1, 5.3), (2.75, 1.1, 5.3), (-5.35, .8, 3.9), (5.35, .8, 3.9)):
        post(x, w, high)
    arch(0., 4.4, 2.9, 5.5)
    for s in (-1, 1):
        arch(s*4.12, 1.66, 2.2, 3.55)
        kit.swept_roof(m, 2.7, 1.0, 3.6, .85, "tiles", .32, .8, .38, "damp", x=s*4.15, rib=.7)
    m.box("damp", (0., 5.75, 0.), (6.4, .7, 1.05))
    m.box("lacquer", (0., 5.75, -.55), (3.2, .52, .05))
    m.box("gold", (0., 5.75, -.585), (2.4, .20, .02))
    kit.swept_roof(m, 6.2, 1.5, 6.1, 1.35, "tiles", .55, 2.3, .6, "damp")
    for s in (-1, 1):
        kit.lathe(m, "damp", (s*2.75, 5.35, -.5), [(.2, 0.), (.1, .1), (.24, .32), (.1, .56), (0., .7)], 12)
        # Stone lions guard the way in.
        x, z = s*2.75, -1.25
        m.box("stone", (x, .25-FOOT/2., z), (.8, .7+FOOT, 1.1))
        for c, r in (((0., 1.0, .12), .34), ((0., 1.32, -.10), .27), ((0., 1.62, -.22), .24), ((-.14, .82, -.26), .12), ((.14, .82, -.26), .12), ((0., 1.52, -.42), .14)):
            ball = [(r*sin(a), -r*cos(a)) for a in np.linspace(0., pi, 5 if m.lod else 11)]
            kit.lathe(m, "stone", (x+c[0], c[1], z+c[2]), ball, 14)


def garage(m, name, paint="ochre", roof="tiles"):
    """One 9.6 m working bay: a plastered pillar each side, a timber truss, tool wall and a tiled roof over the car."""
    rng = _rng(name)
    w, d, high = 9.6, 7.2, 4.0
    for s in (-1, 1):
        m.box(paint, (s*(w/2.-.33), high/2.-FOOT/2., .3), (.6, high+FOOT, .6))
        m.box("damp", (s*(w/2.-.3), .35, .3), (.72, .7, .72))
        m.box("lime", (s*(w/2.-.3), high-.14, .3), (.76, .24, .76))
        facing(m, paint, flank(s, w/2., -FOOT, high, 0., d), (s, 0., 0.))
        facing(m, "damp", flank(s, w/2.-.02, 0., high, 0., d), (-s, 0., 0.))
        facing(m, paint, [(s*w/2., high, 0.), (s*w/2., high+2.4, d/2.), (s*w/2., high, d)], (s, 0., 0.))
    m.quad("lime", [(w/2., 0., d-.02), (-w/2., 0., d-.02), (-w/2., high, d-.02), (w/2., high, d-.02)])
    rear = kit.Part(m.lod)
    kit.wall(rear, paint, -w/2., w/2., -FOOT, high, 0., (), 0., (FOOT+.7, "damp"))
    for x in (-w/2.+.2, -w/6., w/6., w/2.-.2):
        rear.box("damp", (x, high/2.-FOOT/2., -.09), (.4, high+FOOT, .18), grain=1)
    for x in (-w/3., 0., w/3.):
        # Louvred vents under the eave.
        rear.box("dark", (x, 2.75, -.01), (1.5, .7, .03))
        rear.box("concrete", (x, 2.35, -.06), (1.7, .1, .16))
        for k in range(3 if rear.lod else 7):
            rear.box("teak", (x, 2.48+(.27 if rear.lod else .09)*k, -.05), (1.5, .05, .05))
    for s in (-1, 1):
        downpipe(rear, s*(w/6.+.35), -.4, high)
    m.turned(rear, pi, (0., 0., d))
    m.quad("concrete", [(-w/2., .015, d), (w/2., .015, d), (w/2., .015, .0), (-w/2., .015, .0)])
    m.box("teak", (0., high-.05, .3), (w, .34, .28), rng=rng)
    for x in (-3.2, 0., 3.2):
        m.beam("teak", (x, high+.05, 0.), (x, high+.05, d), .16, .24, rng=rng)
        if not m.lod:
            m.box("teak", (x, high+1.1, d/2.), (.14, 2., .14), grain=1, rng=rng)
            for s in (-1, 1):
                m.beam("teak", (x, high+.2, d/2.+s*1.6), (x, high+1.35, d/2.+.1*s), .10, .12, rng=rng)
    kit.gable_roof(m, w, d, high+.15, 2.35, roof, .95, "damp", z=d/2., sag=0.)
    m.box("redpaint", (0., high-.42, -.02), (4.2, .56, .07), rng=rng)
    m.box("gold", (0., high-.42, -.062), (3.0, .20, .015))
    # The tool wall.
    m.box("teak", (-1.9, .45, d-.45), (3.4, .9, .7), rng=rng)
    m.box("steel", (-1.9, .92, d-.45), (3.5, .05, .75))
    m.box("bluepaint", (2.6, 1.0, d-.35), (1.3, 2.0, .5), rng=rng)
    if not m.lod:
        for k in range(4):
            m.box("dark", (2.6, .35+.44*k, d-.61), (1.2, .02, .02))
        for k in range(4):
            kit.tube(m, "rubber", [(3.9, .13+.24*k, d-.9), (3.9, .33+.24*k, d-.9)], .33, 20)
        for k in range(9):
            x = -3.3+.33*k
            m.box("steel", (x, 1.75+.12*(k % 3), d-.05), (.04, .34+.10*(k % 2), .03), grain=1)
            m.box("rediron" if k % 2 else "bluepaint", (x, 1.52+.10*(k % 3), d-.06), (.05, .15, .04), grain=1)
    for x in (-3.6, -2.6, 2.6, 3.6):
        kit.lantern(m, (x, high-.72, .1), .22, rng.choice(("lantern_red", "lantern_gold", "lantern_blue")), .35)
    flag(m, w/2.-.3, 3.1, -.02, 1.1)


def _town(name, **spec):
    return partial(tubehouse, name=name, **spec)


MODELS = {
    "tube1": _town("tube1", paint="mint", floors=3, rail="iron", side="mint"),
    "tube2": _town("tube2", w=4.2, floors=4, paint="cream", shutters="bluepaint", rail="turned", top="pediment", canopy="rediron", sign="bluepaint", style="shutter"),
    "tube3": _town("tube3", w=5.2, d=12., floors=2, paint="rose", side="concrete", shutters="whitepaint", rail="turned", top="gable", canopy="iron", sign="greenpaint"),
    "tube4": _town("tube4", w=4.0, floors=3, paint="sky", side="lime", shutters="whitepaint", rail="steel", top="terrace", canopy="rediron", sign="redpaint", style="shutter"),
    "tube5": _town("tube5", w=4.8, d=13., floors=3, paint="ochre", shutters="greenpaint", rail="breeze", top="gable", style="panels", sign="teak"),
    "tube6": _town("tube6", w=5.0, floors=2, side="cream", paint="lime", shutters="redpaint", rail="iron", top="pediment", canopy="blueiron", sign="redpaint"),
    "merchant1": partial(merchant, name="merchant1"),
    "merchant2": partial(merchant, name="merchant2", w=6.4, d=12., gallery=False, lanterns=5),
    "merchant3": partial(merchant, name="merchant3", w=10.6, d=14., paint="cream", lanterns=9),
    "merchant4": partial(merchant, name="merchant4", w=7.2, d=11., gallery=False, lanterns=6, paint="ochre", upper=2.6),
    "float1": partial(floating, name="float1"),
    "float2": partial(floating, name="float2", w=5.2, paint="greenpaint", roof="blueiron"),
    "float3": partial(floating, name="float3", w=7.6, d=5.6, paint="whitepaint", roof="rediron", nets=False),
    "float4": partial(floating, name="float4", w=4.6, d=4.6, paint="mat", roof="thatch"),
    "stilt1": partial(stilt, name="stilt1"),
    "stilt2": partial(stilt, name="stilt2", w=6.6, paint="bluepaint", roof="iron"),
    "temple": temple, "pagoda": pagoda, "gate": gate,
    "garage1": partial(garage, name="garage1"),
    "garage2": partial(garage, name="garage2", paint="mint", roof="redtiles"),
}
