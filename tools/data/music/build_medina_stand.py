"""Build Morocco's grandstand: assets/music/medina_grandstand.glb. Run with the project Python; it calls Blender.

    .venv/bin/python tools/data/music/build_medina_stand.py

A festival stand of rammed earth and limewash: eight rows of cedar benches with cushions under dyed sun sails, an open
arcade of horseshoe arches behind them, a tiled pavilion with the song's title in the middle and a tower at each end.
Metres, +Y up, the front looks towards -Z like the medina kit. The front of the plinth is z = 0. Materials:

- grandstand: everything painted from the medina kit's sheet (build_medina.atlas). The file carries no copy of the sheet.
- lamp: the lamp glass. It throws light on the rows by night, as in build_stands.py.
- banner: the title board, mapped once from corner to corner.
"""

import subprocess
import sys
import tempfile
from math import cos, pi, sin
from pathlib import Path
from random import Random

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_medina as medina  # noqa: E402

FOOT = -7.0  # The start of a Morocco circuit lies up to 3.6 m above the ground behind its wall.
FLOOR = 1.55  # The front walk: eyes of a seated spectator clear the collision wall.
ROWS, RISER, TREAD = 8, 0.43, 0.86
FIRST = 2.1  # Front of the first row.
TOP = FLOOR + ROWS * RISER
BEHIND = FIRST + ROWS * TREAD  # Front of the gallery behind the last row.
BACK = 10.6
LOGE, TOWER = 6.3, 30.8  # Half the pavilion, inner face of the towers.
BAYS = 6  # On each side of the pavilion.
BAY = (TOWER - LOGE) / BAYS
CROWN = TOP + 4.1  # Top of the arcade wall.
SAILS = ("wine", "cream", "green", "brass", "cream", "wine")
CUSHIONS = ("carpet", "silk", "wine", "cobalt", "ochre", "green")


def flat(b, key, points, across, up, origin, size):
    """A polygon mapped flat on one paint: `across` and `up` name the axes, origin and size (metres) the painted cell."""
    b.face(key, *points, uv=[((p[across] - origin[0]) / size[0], 1 - (p[up] - origin[1]) / size[1]) for p in points])


def shelf(b, key, x0, x1, y, z0, z1):
    """A level surface, cut into cells of about three metres so that its grain keeps the scale of the walls."""
    n = max(1, round((x1 - x0) / 3))
    for i in range(n):
        a, c = (x0 + (x1 - x0) * k / n for k in (i, i + 1))
        b.face(key, (a, y, z0), (a, y, z1), (c, y, z1), (c, y, z0))


def upright(b, key, x0, x1, y0, y1, z):
    """A wall facing the road, in cells like shelf()."""
    n = max(1, round((x1 - x0) / 3))
    for i in range(n):
        b.panel(key, x0 + (x1 - x0) * (i + 0.5) / n, y0, z, (x1 - x0) / n, y1 - y0)


def frieze(b, key, x0, x1, y0, y1, z):
    """A band of glazed stars or lozenges at their true proportions: the sheet's cell shows eight stars, 21 cm each."""
    n = max(1, round((x1 - x0) / 1.68))
    height = min(1, (y1 - y0) / 1.68)
    for i in range(n):
        a, c = (x0 + (x1 - x0) * k / n for k in (i, i + 1))
        b.face(key, (a, y0, z), (a, y1, z), (c, y1, z), (c, y0, z), uv=[(0, height), (0, 0), (1, 0), (1, height)])


def ring(b, x, foot, r, z, wall, low, high, crown):
    """One face of an open horseshoe arch in a bay from low to high: striped voussoirs, and wall up to the crown."""
    centre, outer = foot + 2.15 * r, 1.24 * r
    angles = [1.91 * (i / 11 - 1) for i in range(23)]
    cell = (low, foot), (high - low, crown - foot)

    def at(t, radius, depth=0.0):
        return x + radius * sin(t), centre + radius * cos(t), z - depth

    def plaster(*points):
        flat(b, wall, points, 0, 1, *cell)

    for i in range(22):
        t, u = angles[i], angles[i + 1]
        b.face("cream" if i % 2 else "clay", at(t, r, 0.07), at(t, outer, 0.07), at(u, outer, 0.07), at(u, r, 0.07))
        b.face("cream", at(t, outer, 0.07), at(t, outer), at(u, outer), at(u, outer, 0.07))
        p, q = at(t, outer), at(u, outer)
        side = x - outer if t + u < 0 else x + outer
        if abs(t + u) > pi:
            # Beneath the widest point the ring turns in again: fill sideways.
            plaster(*((p, (side, p[1], z), (side, q[1], z), q) if t < 0 else (q, (side, q[1], z), (side, p[1], z), p))[::-1])
        else:
            plaster(p, (p[0], crown, z), (q[0], crown, z), q)
    for a, c in ((low, x - outer), (x + outer, high)):
        plaster((a, foot, z), (a, crown, z), (c, crown, z), (c, foot, z))
    # Slim columns stand in the jambs and close the wall beside them.
    spring = centre + r * cos(1.91)
    for s in (-1, 1):
        at_x, width = x + s * (r * 0.943 + outer) / 2, outer - r * 0.943 + 0.04
        b.box("plaster", at_x, foot, z + 0.05, width, spring - foot - 0.1, 0.27)
        b.box("cream", at_x, spring - 0.22, z + 0.04, width + 0.02, 0.24, 0.32, 1.2)
        b.box("cream", at_x, foot, z + 0.03, width + 0.08, 0.16, 0.38)


def arcade(b, x, foot, low, high, crown, front, back, r=1.24):
    """An arch open on both sides, so that the sky shows through behind the last row."""
    ring(b, x, foot, r, front, "rose", low, high, crown)
    b.turn = 2
    ring(b, -x, foot, r, -back, "clay", -high, -low, crown)
    b.turn = 0
    centre = foot + 2.15 * r
    path = [(x + r * sin(t), centre + r * cos(t)) for t in (1.91 * (i / 11 - 1) for i in range(23))]
    path = [(path[0][0], foot), *path, (path[-1][0], foot)]
    for (a, y), (c, h) in zip(path, path[1:]):
        b.face("sand", (a, y, back), (a, y, front - 0.07), (c, h, front - 0.07), (c, h, back))
    b.box("lattice", x, foot, (front + back) / 2, 2 * r, 0.82, 0.09)
    b.box("cedar", x, foot + 0.82, (front + back) / 2, 2 * r, 0.1, 0.17)


def sail(b, key, x, width, front, back):
    """Dyed cloth from a front beam (y, z) up to the arcade, sagging both ways, with a scalloped hem. Seen from both sides."""
    across, along = 4, 8

    def at(i, j):
        u, v = i / across, j / along
        sag = 0.62 * 4 * v * (1 - v) + 0.16 * 4 * u * (1 - u)
        return (
            x + width * (u - 0.5) * (1 - 0.05 * 4 * v * (1 - v)),
            front[0] + (back[0] - front[0]) * v - sag,
            front[1] + (back[1] - front[1]) * v,
        )

    for i in range(across):
        for j in range(along):
            cell = at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)
            uv = [((i + k) / across, (j + m) / along) for k, m in ((0, 0), (0, 1), (1, 1), (1, 0))]
            b.face(key, *cell, uv=uv)
            b.face(key, *cell[::-1], uv=uv[::-1])
        a, c = at(i, 0), at(i + 1, 0)
        tip = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 0.42, a[2])
        b.face(key, a, c, tip)
        b.face(key, tip, c, a)


def hipped(b, y, z, width, depth, height, taper):
    """A tiled pyramid roof in rows of pans about three metres wide, with a cedar soffit and a gilded finial."""
    for turn, w, d, at in ((0, width, depth, z), (1, depth, width, 0), (2, width, depth, -z), (3, depth, width, 0)):
        b.turn = turn
        # A quarter turn swaps the axes: the roof's centre lies beside the origin there.
        shift = {1: z, 3: -z}.get(turn, 0)
        n = max(1, round(w / 3))
        for i in range(n):
            for j in range(3):
                def point(k, m):
                    f, h = m / 3, height * (0.62 * (m / 3) + 0.38 * (m / 3) ** 2)
                    s = 1 - (1 - taper) * f
                    return shift + w * (k / n - 0.5) * s, y + h, at - d / 2 * s

                b.face("tile", point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j))
        for i in range(int(w / 0.9)):
            b.box("cedar", shift + w * ((i + 0.5) / int(w / 0.9) - 0.5), y - 0.34, at - d / 2 + 0.42, 0.16, 0.24, 0.84)
    b.turn = 0
    b.box("cream", 0, y - 0.11, z, width + 0.08, 0.13, depth + 0.08)
    b.box("tile", 0, y + height - 0.05, z, width * taper + 0.1, 0.3, depth * taper + 0.1, 0.3)
    b.box("brass", 0, y + height + 0.1, z, 0.13, 1.5, 0.13)
    for level, size in ((0.45, 0.52), (0.95, 0.36)):
        b.box("brass", 0, y + height + level, z, size * 0.5, size * 0.5, size * 0.5, 2.0)
        b.box("brass", 0, y + height + level + size * 0.5, z, size, size * 0.5, size, 0.5)


def tower(b, x):
    """A stepped kasbah bastion that closes the rows at one end."""
    s = 1 if x > 0 else -1
    b.box("stone", x, FOOT, 5.3, 5.4, 3.7, 10.7, 0.99)
    b.box("clay", x, 0.7, 5.3, 5.2, 3.3, 10.4, 0.985)
    b.box("zellij", x, 4.0, 5.3, 5.18, 0.46, 10.36)
    b.box("cream", x, 4.46, 5.3, 5.36, 0.16, 10.54)
    b.box("rose", x, 4.62, 5.3, 5.08, 1.9, 10.2, 0.985)
    b.box("cream", x, 6.52, 5.3, 5.24, 0.18, 10.4)
    b.arch(x, 0.1, 0.1, 1.12, "cream", "door")
    for u in (-1.86, 1.86):
        b.panel("sebka", x + u, 1.1, 0.085, 0.96, 2.6)
    for u in (-1.2, 0, 1.2):
        b.arch(x + u, 4.86, 0.26, 0.36, "cream", "lattice")
    for i in range(5):
        b.box("rose", x + 5.0 * ((i + 0.5) / 5 - 0.5), 6.7, 0.42, 0.53, 0.7, 0.53, 0.64)
    for i in range(4):
        b.box("rose", x + s * 2.32, 6.7, 1.45 + i * 1.02, 0.53, 0.7, 0.53, 0.64)
    centre = 7.9
    windows = []
    for side, u in enumerate((x, centre, -x, -centre)):
        windows.append((side, u, 9.35, 3.3, 2.0, "sebka"))
        windows.extend((side, u + 1.05 * i, 7.35, 0.38, 1.25, "dark") for i in (-1, 0, 1))
    b.box("clay", x, 6.6, centre, 4.9, 5.4, 4.9, 0.9, windows=windows)
    b.box("cream", x, 12.0, centre, 4.7, 0.2, 4.7)
    b.box("zellij", x, 12.2, centre, 4.5, 0.4, 4.5)
    b.box("rose", x, 12.6, centre, 4.72, 0.3, 4.72)
    medina.merlons(b, 4.2, 12.9, "rose", 4, x, centre)
    b.part(f"Bastion {'left' if x > 0 else 'right'}")


def pavilion(b):
    """The guests' loge: carved doors below, a cedar balcony, glazed piers and a green tiled roof."""
    floor = 3.55
    upright(b, "stone", -LOGE, LOGE, FOOT, 0.6, -0.42)
    for s in (-1, 1):
        # Returns beside the plinth and the raised floor.
        for key, y, h, z in (("stone", FOOT, 3.6, 4.0), ("clay", 0.6, floor - 0.6, 4.0)):
            b.box(key, s * (LOGE - 0.2), y, z, 0.4, h, 8.84)
    upright(b, "clay", -LOGE, LOGE, 0.6, floor - 0.55, -0.42)
    b.box("clay", 0, floor - 0.55, 4.0, 2 * LOGE, 0.4, 8.84)
    frieze(b, "zellij", -LOGE, LOGE, floor - 0.55, floor - 0.13, -0.43)
    b.box("cream", 0, floor - 0.15, 3.96, 2 * LOGE + 0.24, 0.17, 9.1)
    for i, x in enumerate((-3.9, 0, 3.9)):
        b.arch(x, 0.08, -0.46, 0.8 if i != 1 else 0.84, "cream", "door" if i == 1 else "walnut")
    for x in (-5.75, -1.95, 1.95, 5.75):
        frieze(b, "zellij", x - 0.42, x + 0.42, 0.75, 2.43, -0.44)
    shelf(b, "carpet", -LOGE, LOGE, floor + 0.03, -0.4, 8.6)
    # Cedar balcony front with rugs over the rail.
    for i in range(6):
        b.box("lattice", LOGE * (i + 0.5) / 3 - LOGE, floor, -0.36, LOGE / 3 - 0.1, 0.92, 0.07)
    b.box("cedar", 0, floor + 0.92, -0.36, 2 * LOGE, 0.12, 0.24)
    for x, key in ((-3.1, "silk"), (0, "carpet"), (3.1, "silk")):
        b.panel(key, x, floor - 0.3, -0.5, 1.7, 1.36)
        b.box(key, x, floor + 1.03, -0.36, 1.7, 0.04, 0.34)
    for z in (-0.12, 4.2):
        for s in (-1, 1):
            x = s * (LOGE - 0.42)
            b.box("zellij", x, floor, z, 0.62, 1.5, 0.62)
            b.box("cream", x, floor + 1.5, z, 0.74, 0.14, 0.74)
            b.box("plaster", x, floor + 1.64, z, 0.5, 2.6, 0.5, 0.94)
            b.box("cream", x, floor + 4.0, z, 0.52, 0.4, 0.52, 1.5)
    # Three seats of honour on a dais, and the carved back wall.
    b.box("cedar", 0, floor, 5.4, 8.4, 0.35, 3.4)
    for x in (-2.4, 0, 2.4):
        b.box("walnut", x, floor + 0.35, 5.6, 1.5, 0.45, 0.9)
        b.box("wine", x, floor + 0.8, 5.6, 1.44, 0.14, 0.86)
        b.box("silk", x, floor + 0.8, 6.0, 1.5, 1.1, 0.16)
    upright(b, "sebka", -LOGE, LOGE, floor, 8.2, 8.6)
    frieze(b, "zellij", -LOGE, LOGE, floor, floor + 1.1, 8.56)
    for x in (-3.6, 0, 3.6):
        b.arch(x, floor + 0.35, 8.55, 0.95, "cream", "lattice")
    b.box("clay", 0, FOOT, 9.65, 2 * LOGE, 8.3 - FOOT, 1.9)
    b.turn = 2
    for x in (-3.9, 0, 3.9):
        b.arch(x, 0.1, -BACK, 1.05, "cream", "walnut")
        b.arch(x, 4.6, -BACK, 0.8, "cream", "lattice")
    frieze(b, "zellij", -LOGE, LOGE, 3.72, 4.14, -BACK - 0.02)
    b.turn = 0
    b.box("cedar", 0, 8.0, -0.12, 2 * LOGE, 0.36, 0.5)
    for s in (-1, 1):
        b.box("cedar", s * (LOGE - 0.42), 8.0, 4.5, 0.4, 0.36, 9.0)
    hipped(b, 8.62, 4.9, 14.0, 12.0, 3.5, 0.12)
    # Frame of the title board, whose face is the separate banner material.
    b.box("brass", 0, 6.72, -0.52, 8.7, 1.42, 0.2)
    b.box("cedar", 0, 6.6, -0.5, 8.9, 0.13, 0.3)
    b.box("cedar", 0, 8.13, -0.5, 8.9, 0.13, 0.3)
    b.part("Pavilion")


def side(b, s, rng, lamps):
    """Benches, front wall, arcade and sails between the pavilion and one tower."""
    edges = [LOGE + i * BAY for i in range(BAYS + 1)]
    aisles = (edges[2], edges[4])

    def span(a, c):
        return (a, c) if s > 0 else (-c, -a)

    for i, (a, c) in enumerate(zip(edges, edges[1:])):
        a, c = span(a, c)
        x = (a + c) / 2
        b.panel("stone", x, FOOT, 0, BAY, 0.6 - FOOT)
        b.face("stone", (a, 0.6, 0), (a, 0.6, 0.12), (c, 0.6, 0.12), (c, 0.6, 0))
        b.panel("rose", x, 0.6, 0.12, BAY, 1.05)
        frieze(b, "zellij", a, c, 1.65, 2.07, 0.12)
        b.box("cream", x, 2.07, 0.3, BAY, 0.17, 0.5)
        b.face("rose", (c, FLOOR, 0.5), (c, 2.07, 0.5), (a, 2.07, 0.5), (a, FLOOR, 0.5))
        # A rug airs over the parapet in every bay.
        key = ("carpet", "silk")[i % 2]
        b.panel(key, x, 0.72, 0.03, 1.75, 1.52)
        b.box(key, x, 2.24, 0.3, 1.75, 0.035, 0.56)
        arcade(b, x, TOP, a, c, CROWN, 9.3, 9.95)
        b.box("cream", x, CROWN, 9.62, BAY, 0.16, 0.92)
        for k in range(4):
            b.box("rose", x + BAY * ((k + 0.5) / 4 - 0.5), CROWN + 0.16, 9.62, 0.53, 0.72, 0.53, 0.64)
        sail(b, SAILS[i], x, BAY - 0.3, (6.95, 0.75), (CROWN - 0.5, 9.22))
        b.box("walnut", x, 6.92, 0.75, BAY, 0.09, 0.09)
        b.turn = 2
        b.panel("earth", -x, FOOT, -BACK, BAY, TOP - FOOT - 0.5)
        frieze(b, "zellij", -c, -a, TOP - 0.5, TOP - 0.08, -BACK)
        if i % 2 == 0:
            b.arch(-x, 0.1, -BACK - 0.01, 1.05, "cream", "walnut" if i else "door")
        else:
            b.arch(-x, 1.1, -BACK - 0.01, 0.62, "cream", "lattice")
        b.turn = 0
        b.box("cream", x, TOP - 0.1, BACK, BAY, 0.12, 0.24)
        b.box("cedar", x, TOP + 0.9, BACK - 0.05, BAY, 0.1, 0.12)
        for k in range(6):
            b.box("walnut", x + BAY * ((k + 0.5) / 6 - 0.5), TOP, BACK - 0.05, 0.07, 0.9, 0.07)
    low, high = span(LOGE, TOWER)
    shelf(b, "sand", low, high, FLOOR, 0.5, FIRST)
    shelf(b, "sand", low, high, TOP, BEHIND, BACK)
    b.part(f"Arcade, sails and front wall {'left' if s > 0 else 'right'}")
    for k in range(ROWS):
        z, y = FIRST + k * TREAD, FLOOR + (k + 1) * RISER
        if k % 2:
            frieze(b, "zellij", low, high, y - RISER, y, z)
        else:
            upright(b, "lime", low, high, y - RISER, y, z)
        shelf(b, "ivory", low, high, y, z, z + TREAD)
        stops = [LOGE + 0.15, *(v for a in aisles for v in (a - 0.6, a + 0.6)), TOWER - 0.1]
        for a, c in zip(stops[::2], stops[1::2]):
            a, c = span(a, c)
            n = round((c - a) / 2.6)
            for i in range(n):
                w = (c - a) / n
                b.box("cedar", a + w * (i + 0.5), y, z + 0.24, w - 0.04, 0.08, 0.46)
                if rng.random() < 0.7:
                    size = rng.uniform(0.7, w - 0.5)
                    at = a + w * (i + 0.5) + rng.uniform(-1, 1) * (w - size - 0.1) / 2
                    b.box(rng.choice(CUSHIONS), at, y + 0.08, z + 0.24, size, 0.13, 0.52)
        for a in aisles:
            b.box("stone", s * a, y - RISER, z - 0.2, 1.05, RISER / 2, 0.42)
    b.part(f"Benches and cushions {'left' if s > 0 else 'right'}")
    for a in edges[1:-1]:
        x = s * a
        b.box("zellij", x, FLOOR, 0.75, 0.36, 0.95, 0.36)
        b.box("cream", x, FLOOR + 0.95, 0.75, 0.44, 0.1, 0.44)
        b.box("walnut", x, FLOOR + 1.05, 0.75, 0.17, 6.15 - FLOOR, 0.17)
        b.box("brass", x, 7.2, 0.75, 0.3, 0.42, 0.3, 0.12)
        # A lantern on an arm towards the road.
        b.box("dark", x, 5.72, 0.4, 0.07, 0.07, 0.75)
        b.box("dark", x, 5.42, 0.08, 0.03, 0.32, 0.03)
        b.box("brass", x, 5.18, 0.08, 0.44, 0.27, 0.44, 0.14)
        b.box("brass", x, 4.62, 0.08, 0.16, 0.12, 0.16, 2.3)
        for u in (-0.15, 0.15):
            for v in (-0.15, 0.15):
                b.box("dark", x + u, 4.74, 0.08 + v, 0.035, 0.45, 0.035)
        lamps.box("cream", x, 4.75, 0.08, 0.25, 0.43, 0.25)
    for i in (0, 2, 3, 5):
        # Brass bowls under the sails light the upper rows.
        x = s * (LOGE + (i + 0.5) * BAY)
        b.box("dark", x, 6.55, 5.2, 0.03, 1.6, 0.03)
        b.box("brass", x, 6.32, 5.2, 0.5, 0.24, 0.5, 0.3)
        lamps.box("cream", x, 6.1, 5.2, 0.24, 0.24, 0.24)
    b.part(f"Sail masts and lanterns {'left' if s > 0 else 'right'}")


def build(sheet):
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    image = bpy.data.images.load(sheet)
    stand, lamps = (medina.Builder(role, image, (0, 0, 0)) for role in ("grandstand", "lamp"))
    rng = Random(2026)
    for s in (-1, 1):
        side(stand, s, rng, lamps)
        tower(stand, s * (TOWER + 2.6))
    pavilion(stand)
    for x in (-2.9, 2.9):
        stand.box("dark", x, 7.0, 3.2, 0.03, 1.4, 0.03)
        stand.box("brass", x, 6.8, 3.2, 0.5, 0.24, 0.5, 0.3)
        lamps.box("cream", x, 6.58, 3.2, 0.24, 0.24, 0.24)
    stand.part("Pavilion lamps")
    lamps.part("Lantern glass")
    board = medina.Builder("banner", image, (0, 0, 0))
    board.face("cobalt", (-4.2, 6.83, -0.63), (-4.2, 8.03, -0.63), (4.2, 8.03, -0.63), (4.2, 6.83, -0.63))
    board.part("Title board")
    uv = bpy.data.objects["Title board"].data.uv_layers[0].data
    for corner, at in zip(uv, ((1, 0), (1, 1), (0, 1), (0, 0))):
        corner.uv = at
    if len(sys.argv[sys.argv.index("--") :]) > 2:  # A preview with the sheet inside.
        image.pack()
        bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format="GLB", export_animations=False)
    for material in bpy.data.materials:
        for node in [n for n in material.node_tree.nodes if n.type == "TEX_IMAGE"]:
            material.node_tree.nodes.remove(node)
    bpy.ops.export_scene.gltf(
        filepath=str(medina.ASSETS / "music/medina_grandstand.glb"), export_format="GLB", export_animations=False
    )
    print("medina_grandstand:", sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons), "triangles")


if __name__ == "__main__":
    if "--" in sys.argv:
        build(sys.argv[sys.argv.index("--") + 1])
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "medina.jpg"
            medina.atlas(path)
            subprocess.run(
                ["blender", "-b", "--python-exit-code", "1", "-P", __file__, "--", str(path), *sys.argv[1:]], check=True
            )
