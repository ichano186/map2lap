"""What stands along the road of the Ha Long song design: stalls, lanterns, poles, shrines, field huts and a buffalo.

Metres, +Y up, fronts towards -Z, on ground at y = 0.
"""
from functools import partial
from math import cos, pi, sin, tau

import numpy as np

import halong_parts as kit
from halong_boats import person


def _rng(name):
    return np.random.default_rng([ord(c) for c in name])


def heap(m, key, x, y, z, rx, rz, size, rng):
    """A tray's worth of round fruit."""
    rng = kit.own(rng)
    count = 8 if m.lod else 46
    for k in range(count):
        a, r = k*2.4, (k/count)**.5
        m.blob(key, (x+rx*r*cos(a), y+size*.6+size*1.7*(1.-r), z+rz*r*sin(a)), size*(1.7 if m.lod else 1.), rng=rng, jitter=.04)


def parasol(m, x, z, key, radius=1.45, height=2.5):
    """A cloth umbrella with a scalloped edge."""
    n = 8 if m.lod else 24
    t = np.linspace(0., tau, n+1)
    rows = [[(x+r*(1.-.035*(k % 3 == 0))*cos(a), height-.62*(r/radius)**1.5, z+r*(1.-.035*(k % 3 == 0))*sin(a)) for k, a in enumerate(t)] for r in (1e-4, radius*.5, radius)]
    rows.append([(p[0], p[1]-.17-.03*(k % 3 == 0), p[2]) for k, p in enumerate(rows[-1])])
    kit.sheet(m, key, np.array(rows), two=True)
    m.log("bamboo", (x, 0., z), (x, height+.1, z), .028, 7)
    if not m.lod:
        for a in t[:-1:3]:
            kit.tube(m, "bamboo", [(x, height-.05, z), (x+radius*cos(a), height-.66, z+radius*sin(a))], .01, 4, False)


def stool(m, x, z, key):
    """The low plastic stool of every street kitchen."""
    m.box(key, (x, .29, z), (.27, .035, .27))
    for s in (-1, 1):
        for t in (-1, 1):
            m.beam(key, (x+s*.11, .28, z+t*.11), (x+s*.145, 0., z+t*.145), .045, .02)


def stall(m, name, cloth="cloth", kind="fruit"):
    """A roadside stall 3.4 m wide: fruit on slanting trays, or a noodle kitchen with its stools."""
    rng = _rng(name)
    for x in (-1.6, 1.6):
        for z in (0., 1.7):
            m.log("bamboo", (x, -.8, z), (x, 2.35 if z else 2.05, z), .04, 8)
    roof = np.array([[(x*1.95, 2.55-.5*v-.10*(1.-x*x)+.02*sin(20.*x), 2.0-2.75*v) for x in np.linspace(-1., 1., 5 if m.lod else 21)] for v in (0., .5, 1.)])
    kit.sheet(m, cloth, roof, two=True)
    kit.sheet(m, cloth, np.stack((roof[-1], roof[-1]-(0., .22, 0.))), two=True)
    if kind == "fruit":
        colours = ("dragon", "orange", "lemon", "melon", "orange", "leaf", "dragon", "lemon")
        for row in range(2):
            y, z = .55+.34*row, .35+.62*row
            for k in range(4):
                x = -1.2+.8*k
                m.box("plank", (x, y, z), (.76, .05, .56), rng=rng)
                for s in (-1, 1):
                    m.box("plank", (x+s*.37, y+.07, z), (.03, .14, .56), rng=rng)
                    m.box("plank", (x, y+.07, z+s*.27), (.76, .14, .03), rng=rng)
                key = colours[row*4+k]
                heap(m, key, x, y+.03, z, .29, .20, .105 if key == "melon" else .062, rng)
            m.box("plank", (0., y/2., z), (3.2, y, .05), rng=rng)
        for k in range(5):
            # Bunches of bananas hang from the front pole.
            for j in range(3 if m.lod else 9):
                a = j*.7
                c = np.array([-1.3+.65*k, 1.72-.05*j, .05])
                kit.tube(m, "lemon", [c, c+(.09*cos(a), -.05, .09*sin(a)), c+(.14*cos(a), -.16, .14*sin(a))], [.012, .022, .01], 6)
    else:
        m.box("steel", (0., .45, .55), (2.6, .9, .65))
        m.box("whitepaint", (0., .92, .55), (2.7, .05, .75))
        for x in (-.7, .1):
            kit.lathe(m, "steel", (x, .94, .55), [(0., 0.), (.24, 0.), (.25, .34), (.27, .36), (.24, .36), (.23, .30), (0., .30)], 18)
        m.box("glass", (.95, 1.18, .55), (.7, .45, .5))
        for k in range(6):
            kit.lathe(m, "white", (-1.15+.12*(k % 3), .95+.05*(k//3), .4), [(.04, 0.), (.09, .06), (.085, .06), (.035, .01)], 10)
        for x, z in ((-1.1, -1.0), (.9, -1.2)):
            m.box("redpaint", (x, .46, z), (.62, .04, .62))
            for s in (-1, 1):
                for t in (-1, 1):
                    m.box("steel", (x+s*.26, .22, z+t*.26), (.03, .46, .03), grain=1)
            for s in (-1, 1):
                stool(m, x+s*.55, z, rng.choice(("flag", "drum", "greencloth")))
                stool(m, x, z+s*.55, rng.choice(("flag", "drum")))
    person(m, 1.25, .40, 1.25, -pi/2., "greencloth" if kind == "fruit" else "rose")
    m.box("plank", (1.25, .2, 1.25), (.4, .4, .4), rng=rng)
    for x in (-1.2, 0., 1.2):
        kit.lantern(m, (x, 1.75, -.55), .13, rng.choice(("lantern_red", "lantern_gold")), .15)


def market(m):
    """Three parasols over mats of produce, as a morning market spreads along a road."""
    rng = _rng("market")
    for k, key in enumerate(("cloth", "bluecloth", "greencloth")):
        x = -3.0+3.0*k
        parasol(m, x, .5, key)
        m.box("mat", (x, .02, .1), (2.3, .03, 1.7))
        for j in range(5):
            u, v = x-.85+.42*j, -.35+.32*(j % 2)
            kit.lathe(m, "mat", (u, .03, v), [(0., 0.), (.15, 0.), (.23, .16), (.21, .16), (.14, .03)], 14)
            heap(m, ("orange", "leaf", "lemon", "dragon", "melon")[(j+k) % 5], u, .10, v, .15, .15, .05, rng)
        person(m, x+.35, .18, .75, -pi/2., ("rose", "bluecloth", "lime")[k])
        m.box("drum", (x+.35, .09, .75), (.3, .18, .3))


def lamp(m):
    """A timber post with a carved arm and three silk lanterns, 3.6 m tall."""
    kit.lathe(m, "stone", (0., -.4, 0.), [(.22, 0.), (.22, .55), (.13, .66)], 14)
    m.log("teak", (0., .2, 0.), (0., 3.5, 0.), .075, 12)
    kit.lathe(m, "gold", (0., 3.48, 0.), [(.09, 0.), (.11, .04), (.05, .10), (.07, .17), (0., .28)], 12)
    kit.tube(m, "teak", [(0., 2.7, 0.), (0., 3.0, -.35), (0., 3.22, -.8), (0., 3.32, -1.3)], [.05, .05, .045, .03], 8)
    m.beam("teak", (0., 3.28, .55), (0., 3.28, -1.35), .06, .09)
    for z, key, y in ((-1.25, "lantern_red", 2.62), (-.68, "lantern_gold", 2.36), (.48, "lantern_blue", 2.62)):
        kit.lantern(m, (0., y, z), .23, key, 3.24-y-.18)


def pole(m):
    """A concrete power pole with its tangle of cables, meter boxes and street light, 8.5 m tall."""
    m.box("concrete", (0., 3.2, 0.), (.24, 10.6, .19), grain=1)
    for y in (7.9, 7.2):
        m.box("steel", (0., y, 0.), (1.7, .08, .08))
        for x in (-.75, -.35, .35, .75):
            kit.lathe(m, "white", (x, y+.04, 0.), [(.03, 0.), (.055, .03), (.03, .06), (.055, .09), (.02, .14)], 9)
    for k in range(3):
        m.box("steel", (0., 3.0+.55*k, -.19), (.36, .48, .18))
    if not m.lod:
        for k in range(5):
            r = .22+.03*k
            kit.tube(m, "black", [(r*cos(t)*1.05, 5.9+r*1.4*sin(t)-.05*k, -.14-.02*k) for t in np.linspace(0., tau, 25)], .014, 5, False)
    kit.tube(m, "steel", [(0., 6.7, -.1), (0., 7.2, -.8), (0., 7.3, -1.6)], .03, 7)
    m.box("white", (0., 7.27, -1.85), (.22, .09, .6))


def garland(m):
    """A string of silk lanterns across a street, 18 m between its ends at y = 6.6, sagging a metre."""
    hang = [(x, 6.6-1.*(1.-(x/9.)**2), 0.) for x in np.linspace(-9., 9., 7 if m.lod else 25)]
    kit.tube(m, "black", hang, .012, 4, False)
    colours = ("lantern_red", "lantern_gold", "lantern_blue", "lantern_red", "lantern_green")
    for k, x in enumerate(np.linspace(-7.6, 7.6, 11)):
        cord = .22+.16*(k % 3)
        kit.lantern(m, (x, 6.6-1.*(1.-(x/9.)**2)-cord-.42, 0.), .20+.045*(k % 3), colours[k % 5], cord)


def mast(m):
    """A bamboo mast for one end of a garland, which is tied on at y = 0. Its foot goes 10.4 m down, into the ground."""
    kit.tube(m, "bamboo", [(0., -10.4, 0.), (0., -5., 0.), (0., .75, 0.)], [.085, .07, .045], 10)
    for y in (0., -.12):
        kit.tube(m, "rope", [(.07*cos(t), y, .07*sin(t)) for t in np.linspace(0., tau, 9)], .022, 5, False)
    kit.lathe(m, "gold", (0., .72, 0.), [(0., 0.), (.09, .06), (.10, .14), (0., .26)], 10)
    # A long festival pennant below the finial.
    u, v = np.linspace(0., 1., 3 if m.lod else 9), (0., 1.)
    cloth = [[(.05+.95*a, .62-.10*a-(.42-.34*a)*b, .07*sin(7.*a)) for a in u] for b in v]
    kit.sheet(m, "flag", np.array(cloth), two=True)
    if not m.lod:
        for y in np.arange(-8.6, .5, .62):
            kit.tube(m, "bamboo", [(0., y-.02, 0.), (0., y+.02, 0.)], .063-.0035*y, 10)


def tunnellamp(m):
    """A floodlight for the rock tunnels on two rods from the roof. Its lens, .84 x .26 m at y = 0, is the track's."""
    m.box("steel", (0., .015, 0.), (.96, .17, .38))
    m.box("dark", (0., -.004, 0.), (.90, .02, .32))
    if not m.lod:
        for x in np.linspace(-.36, .36, 7):
            m.box("steel", (x, .185, 0.), (.02, .07, .34))
        kit.tube(m, "black", [(.40, .16, .10), (.52, .5, .12), (.44, 1.2, .05), (.40, 4., 0.)], .014, 5, False)
    for x in (-.34, .34):
        m.log("steel", (x, .17, 0.), (x, 4., 0.), .018, 6)


def shrine(m):
    """A spirit house on its pillar with incense and offerings."""
    m.box("stone", (0., -.2, 0.), (1.1, 1.0, 1.1))
    kit.lathe(m, "damp", (0., .3, 0.), [(.32, 0.), (.32, .10), (.20, .22), (.18, .95), (.30, 1.10), (.42, 1.14)], 8, False)
    m.box("redpaint", (0., 1.48, 0.), (1.0, .10, .85))
    for x in (-.42, .42):
        for z in (-.34, .34):
            m.log("lacquer", (x, 1.5, z), (x, 2.15, z), .035, 9)
    m.box("ochre", (0., 1.85, .30), (.9, .66, .05))
    m.box("gold", (0., 1.80, .15), (.34, .42, .10))
    kit.swept_roof(m, .95, .8, 2.15, .48, "tiles", .16, .25, .20, "lacquer", rib=.38)
    kit.lathe(m, "gold", (0., 1.53, -.22), [(.05, 0.), (.09, .06), (.07, .10)], 12)
    for k in range(5):
        kit.tube(m, "redpaint", [(.02*(k-2), 1.6, -.22), (.03*(k-2), 1.86, -.22)], .004, 4, False)
    heap(m, "orange", .26, 1.53, -.24, .09, .07, .032, _rng("s"))


def milestone(m):
    """The Vietnamese kilometre stone: white with a red rounded head, 0.8 m tall."""
    n = 8 if m.lod else 20
    head = [(.2*cos(t), .60+.2*sin(t)) for t in np.linspace(0., pi, n)]
    for key, ring in (("redpaint", head), ("whitepaint", [(-.2, -.3), (.2, -.3), (.2, .60), (-.2, .60)][::1])):
        front = np.array([(-x, y, -.11) for x, y in ring])
        m.face(key, front, front[:, :2])
        m.face(key, front[::-1]*[1., 1., -1.], front[::-1][:, :2])
        for a, b in zip(ring, ring[1:]+([ring[0]] if key == "whitepaint" else [])):
            if key == "whitepaint" and a[1] == b[1]:
                continue
            m.quad(key, [(b[0], b[1], -.11), (b[0], b[1], .11), (a[0], a[1], .11), (a[0], a[1], -.11)])
    m.box("dark", (0., .38, -.113), (.2, .12, .004))


def fence(m):
    """Three metres of split bamboo fence, x along it."""
    rng = _rng("fence")
    for x in (-1.5, 0., 1.5):
        m.log("bamboo", (x, -.7, 0.), (x, 1.15, 0.), .045, 8)
    for y in (.32, .88):
        m.log("bamboo", (-1.55, y, -.05), (1.55, y+.02, -.05), .030, 7)
    for k in range(24):
        x = -1.45+2.9*k/23
        m.box("bamboo", (x, .54+rng.uniform(-.03, .04), .01), (.055, 1.08, .015), grain=1, rng=rng)


def fieldhut(m):
    """An open thatched shelter among the rice, 3 m square, with a sleeping platform."""
    rng = _rng("fieldhut")
    for x in (-1.4, 1.4):
        for z in (0., 2.6):
            m.log("bamboo", (x, -2., z), (x, 2.3, z), .055, 9)
    for z in np.linspace(.3, 2.5, 19):
        m.box("bamboo", (0., .55, z), (2.7, .035, .10), grain=0, rng=rng)
    kit.gable_roof(m, 3.0, 2.8, 2.25, 1.15, "thatch", .75, "bamboo", z=1.3, thick=.20)
    kit.lathe(m, "mat", (.8, .57, 1.2), [(0., 0.), (.2, .02), (.28, .22), (.25, .22), (.18, .04)], 14)
    kit.lathe(m, "bamboo", (-.6, .60, 1.5), [(.24, 0.), (.12, .09), (0., .18)], 14)


def scarecrow(m):
    """Bamboo cross in an old shirt under a conical hat."""
    m.log("bamboo", (0., -.6, 0.), (0., 1.6, 0.), .025, 7)
    m.log("bamboo", (-.7, 1.25, 0.), (.7, 1.25, 0.), .02, 7)
    kit.tube(m, "bluecloth", [(0., .62, 0.), (0., .9, 0.), (0., 1.2, 0.), (0., 1.36, 0.)], [.24, .20, .20, .07], 12)
    for s in (-1, 1):
        kit.tube(m, "bluecloth", [(s*.12, 1.27, 0.), (s*.4, 1.24, 0.), (s*.62, 1.18, 0.)], [.08, .075, .09], 9)
    kit.lathe(m, "mat", (0., 1.36, 0.), [(0., 0.), (.10, .05), (.11, .16), (0., .25)], 12)
    kit.lathe(m, "bamboo", (0., 1.52, 0.), [(.30, 0.), (.15, .10), (0., .21)], 18)
    kit.lathe(m, "bamboo", (0., 1.515, 0.), [(0., .20), (.15, .09), (.30, -.005)], 18)


def haystack(m):
    """Rice straw stacked around a pole, 2.6 m tall."""
    outline = [(1.18, -.3), (1.26, .25), (1.30, .7), (1.16, 1.25), (.90, 1.7), (.55, 2.15), (.20, 2.5), (.05, 2.62)]
    kit.lathe(m, "thatch", (0., 0., 0.), outline, 26)
    m.log("bamboo", (0., 2.3, 0.), (0., 3.1, 0.), .04, 7)
    rng = _rng("hay")
    for k in range(0 if m.lod else 260):
        a, y = rng.uniform(0., tau), rng.uniform(0., 2.2)
        r = np.interp(y, [p[1] for p in outline], [p[0] for p in outline])
        p = np.array([r*cos(a), y, r*sin(a)])
        q = p+np.array([.08*cos(a), -rng.uniform(.18, .42), .08*sin(a)])
        side = np.array([-sin(a), 0., cos(a)])*.018
        m.quad("thatch", [p-side, p+side, q+side, q-side][::-1])


def pier(m):
    """A plank jetty, 3 m wide and 9 m long towards -Z from the shore, its deck at y = 0.6 on bamboo piles."""
    rng = _rng("pier")
    for z in np.linspace(-8.7, -.3, 5):
        for x in (-1.3, 1.3):
            m.log("plank", (x, -5., z), (x, 1.25 if rng.random() < .4 else .55, z), .08, 9)
        m.beam("plank", (-1.45, .46, z), (1.45, .46, z), .12, .14, rng=rng)
    for z in np.arange(-8.9, .2, .5 if m.lod else .21):
        m.box("plank", (rng.uniform(-.04, .04), .585, z), (3.0, .05, .48 if m.lod else .19), grain=0, rng=rng)
    for k in range(3):
        kit.tube(m, "rubber", [(-1.62+.0*k, .25+.30*cos(t), -2.-2.8*k+.30*sin(t)) for t in np.linspace(0., tau, 17)], .08, 7, False)


def timing(m):
    """The timing gate, its feet 20 m apart: lacquered twin posts, a carved beam and a swept roof above the board."""
    for s in (-1, 1):
        for z in (-.45, .45):
            kit.lathe(m, "stone", (s*10., -1., z), [(.33, 0.), (.33, 1.35), (.22, 1.5)], 16)
            m.log("lacquer", (s*10., .4, z), (s*10., 8.6, z), .20, 18)
            for y in (1.3, 5.4, 6.3):
                kit.tube(m, "gold", [(s*10., y, z), (s*10., y+.12, z)], .215, 18, False)
        for y in (2.2, 5.6):
            m.box("lacquer", (s*10., y, 0.), (.16, .24, 1.0))
    for y, h in ((5.85, .42), (8.45, .30)):
        m.box("lacquer", (0., y, 0.), (21.2, h, .42))
        m.box("gold", (0., y-h/2.-.03, 0.), (20.4, .06, .46))
    m.box("teak", (0., 7.25, 0.), (19.6, 2.1, .20))
    if not m.lod:
        for k in range(39):
            x = -9.5+k*.5
            m.box("gold", (x, 6.18, -.22), (.30, .10, .05))
            m.box("gold", (x, 8.22, -.22), (.12, .14, .05))
        for s in (-1, 1):
            path = [(s*9.75, 4.6, 0.), (s*9.4, 5.1, 0.), (s*8.7, 5.42, 0.), (s*7.8, 5.60, 0.)]
            kit.tube(m, "gold", path, [.05, .10, .10, .05], 8)
    kit.swept_roof(m, 21., 1.4, 8.62, 1.35, "tiles", .75, 9.6, .75, "damp")
    for x in (-8.6, -6.9, 6.9, 8.6):
        kit.lantern(m, (x, 4.95, 0.), .34, "lantern_red", .45)


MODELS = {
    "stall1": partial(stall, name="stall1"), "stall2": partial(stall, name="stall2", cloth="bluecloth", kind="noodle"),
    "stall3": partial(stall, name="stall3", cloth="greencloth"), "stall4": partial(stall, name="stall4", cloth="lemon", kind="noodle"),
    "market": market, "lamp": lamp, "pole": pole, "garland": garland, "mast": mast, "tunnellamp": tunnellamp, "shrine": shrine, "milestone": milestone, "fence": fence,
    "fieldhut": fieldhut, "scarecrow": scarecrow, "haystack": haystack, "pier": pier, "timing": timing,
}
