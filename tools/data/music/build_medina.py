"""Build the packed medina Blender gallery and its song library. Run with the project Python."""

import subprocess
import sys
import tempfile
from itertools import pairwise
from math import cos, dist, pi, sin
from pathlib import Path

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / "assets"
# The gallery shares one sheet. Each square has a gutter so the smaller mip levels keep a clean edge.
PALETTE = {
    "clay": "bc6845",
    "rose": "e6936b",
    "earth": "964630",
    "ochre": "dda05c",
    "lime": "f7e6cb",
    "blue": "418bd6",
    "cobalt": "14458b",
    "brass": "eaad49",
    "walnut": "673827",
    "cedar": "a65836",
    "green": "157269",
    "shadow": "251c24",
    "stone": "b87356",
    "cream": "ffda9d",
    "wine": "ad2444",
    "slate": "41455a",
    "zellij": "184d62",
    "diamonds": "d89157",
    "lattice": "422c29",
    "door": "18466a",
    "silk": "e4ac51",
    "carpet": "aa2e36",
    "sebka": "9b5031",
    "tile": "196254",
    "indigo": "285abe",
    "pale": "abcde1",
    "ivory": "d5a77f",
    "red": "be3b21",
    "dark": "442b2b",
    "sand": "e0bd88",
    "plaster": "f5c99c",
    "mint": "388c80",
}
N = 512


def atlas(path):
    """Paint the friezes, rugs, carved doors and lattices over the project's plaster, masonry and wood grain."""
    import numpy as np
    from PIL import Image, ImageDraw

    rng = np.random.default_rng(2026)
    result = Image.new("RGB", (8 * N, 4 * N))
    for k, (key, colour) in enumerate(PALETTE.items()):
        source = (
            "Planks023A"
            if key in ("walnut", "cedar", "door")
            else "Bricks096"
            if key == "stone"
            else "Plaster001"
        )
        image = Image.new("RGB", (N, N), "#" + colour)
        pen = ImageDraw.Draw(image)
        if key in ("zellij", "diamonds", "carpet", "silk", "sebka", "lattice"):
            for y in range(-1, 10):
                for i in range(-1, 10):
                    x, v = 64 * i + 32 * (y % 2), 64 * y
                    if key == "zellij":
                        pen.polygon(
                            [
                                (
                                    x + (18 if j % 2 else 31) * cos(j * pi / 8),
                                    v + (18 if j % 2 else 31) * sin(j * pi / 8),
                                )
                                for j in range(16)
                            ],
                            "#1c998e" if (i + y) % 2 else "#194794",
                            "#f7e8ba",
                            width=4,
                        )
                        pen.ellipse((x - 7, v - 7, x + 7, v + 7), "#ebb455")
                    elif key == "sebka":
                        pen.polygon(
                            [(x - 34, v), (x, v - 56), (x + 34, v), (x, v + 56)], "#884227", "#eda975", width=6
                        )
                        pen.line([(x - 15, v), (x, v - 32), (x + 15, v)], "#d27045", width=5)
                    else:
                        for r, c in ((32, "#5e3829"), (24, "#eeb770"), (18, "#842831"), (8, "#fae7b0")):
                            pen.polygon(
                                [(x - r, v), (x, v - r), (x + r, v), (x, v + r)],
                                "#170f15" if key == "lattice" else c,
                            )
                            if key == "lattice":
                                pen.line([(x - r, v), (x, v - r), (x + r, v)], "#ab6537", width=6)
                                break
            if key in ("silk", "carpet"):
                for j in (0, 40, 448, 488):
                    pen.rectangle((0, j, 512, j + 19), "#e89937")
                    pen.line((0, j + 10, 512, j + 10), "#53233d", width=6)
        elif key == "door":
            for x in (8, 262):
                for y, h in ((12, 144), (166, 214), (390, 105)):
                    pen.rectangle((x, y, x + 242, y + h), "#0e3556", "#33759b", width=11)
                    pen.rectangle((x + 22, y + 20, x + 220, y + h - 20), "#27597d", "#0c243a", width=6)
                    for i in range(21, 240, 24):
                        pen.ellipse((x + i, y + 7, x + i + 8, y + 15), "#efb653")
                pen.ellipse((x + 95, 236, x + 139, 280), outline="#edb34a", width=9)
        elif key == "tile":
            for i in range(0, N, 25):
                pen.line((i, 0, i, N), "#12383c", width=7)
                pen.line((i + 7, 0, i + 7, N), "#519176", width=5)
            for i in range(0, N, 64):
                pen.line((0, i, N, i), "#143c33", width=5)
        grain = (
            Image.open(ASSETS / "textures" / source / (source + "_2K-JPG_Color.jpg"))
            .convert("L")
            .resize((N, N))
        )
        g = np.asarray(grain, float)
        v = (g - g.mean()) / g.std()
        # Streaked limewash, darker along the foot of the wall.
        mottling = Image.fromarray(rng.normal(size=(8, 23)).astype("f")).resize(
            (N, N), Image.Resampling.BICUBIC
        )
        wash = 1.0 + 0.065 * v + 0.045 * np.asarray(mottling) - 0.16 * (np.arange(N)[:, None] / N) ** 6
        pixels = np.asarray(image) * wash[..., None]
        if key in ("clay", "rose", "earth", "ochre", "ivory", "sand"):
            # Exposed rammed earth courses with shallow putlog holes and crumbling edges.
            for j in range(16, 512, 38):
                pixels[j : j + 2] *= 0.83
                pixels[j + 2 : j + 3] *= 1.1
                for i in range(17, 500, 48):
                    v = i + rng.integers(-5, 6)
                    pixels[j - 7 : j - 3, v : v + 5] *= 0.46
                    pixels[j - 3 : j - 2, v : v + 5] *= 1.25
            pixels *= 1.0 + rng.normal(0, 0.057, (N, N, 1))
        result.paste(Image.fromarray(pixels.clip(0, 255).astype("uint8")), (k % 8 * N, k // 8 * N))
    result.save(path, quality=92)


class Builder:
    """Right handed, metres, +Y up, the front looks towards -Z. Pieces share the module's origin."""

    def __init__(self, role, image, offset):
        import bpy

        self.mat = bpy.data.materials.new(role)
        self.mat.use_nodes = True
        nodes = self.mat.node_tree
        tex = nodes.nodes.new("ShaderNodeTexImage")
        tex.image = image
        shader = nodes.nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = 0.88
        nodes.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
        self.collection = bpy.data.collections.new(role)
        bpy.context.scene.collection.children.link(self.collection)
        self.offset = offset
        self.turn = 0
        self.faces = []
        self.window_trim = False

    def part(self, name):
        import bpy

        if not self.faces:
            return
        mesh = bpy.data.meshes.new(name)
        points, indices, uv = [], [], []
        for face, key, crop in self.faces:
            indices.append(list(range(len(points), len(points) + len(face))))
            points.extend((x, -z, y) for x, y, z in face)
            k = list(PALETTE).index(key)
            if crop is None:
                crop = [(0, 1), (0, 0), (1, 0), (1, 1)][: len(face)]
                if self.window_trim and key in ("walnut", "cedar", "shadow", "dark", "lattice"):
                    # Sampling a whole 512 px tile on a 10 cm timber picks mips shared
                    # with its bright neighbours. Crop the grain to the piece's size.
                    scale = 0.42 if key == "lattice" else 0.22
                    w = min(0.83, dist(face[1], face[2]) * scale)
                    h = min(0.83, dist(face[0], face[1]) * scale)
                    crop = [(0.5 + w * (u - 0.5), 0.5 + h * (v - 0.5)) for u, v in crop]
            uv.extend(((k % 8 + 0.025 + 0.95 * u) / 8, 1 - (k // 8 + 0.025 + 0.95 * v) / 4) for u, v in crop)
        mesh.from_pydata(points, [], indices)
        mesh.uv_layers.new().data.foreach_set("uv", [v for pair in uv for v in pair])
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(name, mesh)
        self.collection.objects.link(obj)
        obj.location = self.offset
        self.faces.clear()

    def face(self, key, *points, uv=None):
        a, b = round(cos(self.turn * pi / 2)), round(sin(self.turn * pi / 2))
        self.faces.append(([(a * x - b * z, y, b * x + a * z) for x, y, z in points], key, uv))

    def panel(self, key, x, y, z, w, h):
        self.face(key, (x - w / 2, y, z), (x - w / 2, y + h, z), (x + w / 2, y + h, z), (x + w / 2, y, z))

    def wall(self, key, side, windows, a, b, c, d):
        """Tile one course around the openings, in the coordinates of the elevation facing the street.

        Each insert is (side, centre, sill, width, height, paint). A pre-modelled frame supplies
        its own infill. The untouched plaster keeps its original continuous atlas projection.
        """
        holes = [
            (x - w / 2, x + w / 2, y, y + h, fill)
            for turn, x, y, w, h, fill in windows
            if turn == side and a[1] < y + h and y < b[1]
        ]
        if not holes:
            self.face(key, a, b, c, d)
            return

        def lateral(p):
            return (p[0], p[2], -p[0], -p[2])[side]

        def point(x, y, edge=None):
            t = (y - a[1]) / (b[1] - a[1])
            left = tuple(v + t * (w - v) for v, w in zip(a, b))
            right = tuple(v + t * (w - v) for v, w in zip(d, c))
            # The corner towers narrow with height. Solve U on the horizontal line at this sill.
            u = edge if x is None else (x - lateral(left)) / (lateral(right) - lateral(left))
            assert -1e-6 <= u <= 1 + 1e-6
            return tuple(v + u * (w - v) for v, w in zip(left, right)), (u, 1 - t)

        def plaster(left, right, y0, y1):
            p, uv = zip(point(left, y0, 0), point(left, y1, 0), point(right, y1, 1), point(right, y0, 1))
            # Adjacent inserts, e.g. four zellij panels, have no plaster between them.
            if max(uv[3][0] - uv[0][0], uv[2][0] - uv[1][0]) < 1e-6:
                return
            self.face(key, *p, uv=uv)

        levels = {a[1], b[1]}
        for left, right, sill, head, fill in holes:
            assert a[1] <= sill < head <= b[1], (sill, head, a, b)
            levels.update((sill, head))
            if fill:
                self.face(
                    fill,
                    *(point(u, v)[0] for u, v in ((left, sill), (left, head), (right, head), (right, sill))),
                )
        holes.sort()
        for low, high in pairwise(sorted(levels)):
            last = None
            for left, right, sill, head, _ in holes:
                if sill <= low and high <= head:
                    assert last is None or left >= last - 1e-6
                    plaster(last, left, low, high)
                    last = right
            plaster(last, None, low, high)

    def adobe(self, key, x, y, z, w, h, d, radius=0.13, *, courses=(), windows=()):
        """Sun-rounded hand plaster over earth. Keep a continuous course around each soft corner."""
        ring = []
        for j, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(6):
                a = pi / 2 * (j + i / 5)
                ring.append(
                    (sx * (w / 2 - radius) + radius * cos(a), sz * (d / 2 - radius) + radius * sin(a))
                )
        foot = []
        # Each painted course ends at its absolute height. Shared rings keep the
        # paint in the wall itself, so no second skin can flicker at a distance.
        rings = [(y, 0, key), *((level, 0, paint) for level, paint in courses)]
        rings.extend(
            ((y + h - radius, 0, key), (y + h - radius * 0.23, radius * 0.25, key), (y + h, radius, key))
        )
        for k, (level, r, paint) in enumerate(rings):
            top = [(x + u * (1 - 2 * r / w), level, z + v * (1 - 2 * r / d)) for u, v in ring]
            if k:
                for j in range(len(top)):
                    # Every sixth edge is the straight wall between two rounded corners.
                    self.wall(
                        paint,
                        (j // 6 + 1) % 4,
                        windows if j % 6 == 0 else (),
                        foot[j - 1],
                        top[j - 1],
                        top[j],
                        foot[j],
                    )
            foot = top
        for j in range(len(top)):
            self.face(key, top[j], top[j - 1], (x, y + h, z))

    def box(self, key, x, y, z, w, h, d, taper=1, *, windows=()):
        a, b = w / 2, d / 2
        foot = [(x + i * a, y, z + j * b) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
        top = [(x + (u - x) * taper, y + h, z + (v - z) * taper) for u, _, v in foot]
        for j in range(4):
            self.wall(key, (j - 1) % 4, windows, foot[j - 1], top[j - 1], top[j], foot[j])
        self.face(key, *foot)
        self.face(key, *top[::-1])

    def arch(self, x, y, z, r, trim, fill="shadow", *, windows=None, wall=None):
        """Recess with a flared horseshoe head, a projecting surround and a deep reveal."""
        a = 1.91
        path = [(sin(t), cos(t)) for t in [-a + 2 * a * i / 28 for i in range(29)]]
        h = 2.25 * r

        def border(radius, depth):
            return [(x + u * radius, y + h + v * radius, z - depth) for u, v in path]

        inside, outer, back = border(r, 0.24), border(r * 1.23, 0.24), border(r, 0.035)
        for i in range(len(path) - 1):
            self.face(trim, inside[i], outer[i], outer[i + 1], inside[i + 1])
            self.face("dark", back[i], inside[i], inside[i + 1], back[i + 1])
            if windows is None:
                self.face(fill, back[i], back[i + 1], (x, y + h - 0.34 * r, z - 0.035))
        if windows is None:
            self.panel(fill, x, y, z - 0.036, 1.89 * r, h - 0.33 * r)
        else:
            # Keep one lattice projection across the curved crown and the rectangular body.
            windows.append((self.turn, x, y, 2 * r, h + r, None))

            def screen(*p):
                self.face(
                    fill, *p, uv=[(0.5 + 0.39 * (u - x), 0.5 + 0.39 * (y + (h + r) / 2 - v)) for u, v, _ in p]
                )

            screen((x - r, y, z), (x - r, y + h, z), (x + r, y + h, z), (x + r, y, z))
            arc = [(x - r * cos(i * pi / 24), y + h + r * sin(i * pi / 24), z) for i in range(25)]
            for i in range(24):
                screen(arc[i], arc[i + 1], (x, y + h, z))
                corner = (x - r if i < 12 else x + r, y + h + r, z)
                self.face(
                    wall,
                    arc[i + 1],
                    arc[i],
                    corner,
                    uv=[
                        (0.5 + 0.09 * (u - x), 0.5 + 0.09 * (y + h - v))
                        for u, v, _ in (arc[i + 1], arc[i], corner)
                    ],
                )
        self.box(trim, x, y - 0.095, z - 0.1, 2.58 * r, 0.11, 0.44)
        for s in (-1, 1):
            self.box(trim, x + s * r * 1.05, y, z - 0.13, 0.22 * r, h - 0.32 * r, 0.24)
            self.box(trim, x + s * r * 1.05, y + h - 0.48 * r, z - 0.18, 0.38 * r, 0.2 * r, 0.32)


def house(b, index):
    b.window_trim = True
    wall, base, trim, floors = [
        ("rose", "clay", "plaster", 3),
        ("ochre", "earth", "cream", 2),
        ("lime", "blue", "cobalt", 3),
        ("clay", "earth", "sand", 4),
        ("pale", "indigo", "lime", 2),
        ("plaster", "rose", "green", 3),
    ][index]
    w, d, h = 10.4, 8.0, 3.18 * floors + 0.55
    windows = []
    b.box(trim, 0, h - 0.19, 0, w + 0.34, 0.23, d + 0.36)
    b.adobe(wall, 0, h, 0, w, 0.68, d)
    b.box(trim, 0, h + 0.66, 0, w + 0.08, 0.11, d + 0.08)
    b.part("Limewash and parapets")
    for s in range(4):
        b.turn = s
        z = -(d if s % 2 == 0 else w) / 2
        if not s:
            b.arch(
                (-2.9, 0, 2.9)[index % 3], 0.1, z - 0.065, 0.88, trim, "door" if index % 2 == 0 else "walnut"
            )
        for floor in range(1, floors):
            y = floor * 3.18 + 0.45
            for j in range(3 if s % 2 else 4):
                x = (j - (1 if s % 2 else 1.5)) * 2.36
                if (index + j + floor + s) % 7 == 0:
                    continue
                if not s and (index + floor) % 2:
                    b.arch(x, y, z, 0.49, trim, "lattice", windows=windows, wall=wall)
                else:
                    windows.append((s, x, y, 0.88, 1.45, None))
                    b.panel("shadow", x, y, z, 0.88, 0.16)
                    b.panel("shadow", x, y + 1.34, z, 0.88, 0.11)
                    for side in (-1, 1):
                        b.panel("shadow", x + side * 0.4125, y + 0.16, z, 0.055, 1.18)
                    b.panel("lattice", x, y + 0.16, z, 0.77, 1.18)
                    b.box(trim, x, y + 1.43, z - 0.12, 1.1, 0.13, 0.29)
                    if not s:
                        for a in (-1, 1):
                            b.box(
                                ("cedar", "green", "cobalt")[index % 3],
                                x + a * 0.67,
                                y,
                                z - 0.09,
                                0.4,
                                1.41,
                                0.15,
                            )
                b.box(trim, x, y - 0.1, z - 0.12, 1.12, 0.13, 0.3)
        if s:
            for j in (-1, 0, 1):
                windows.append((s, j * 2.35, 0.96, 0.42, 0.86, "walnut"))
    b.turn = 0
    b.part("Carved doors, lattices and shutters")
    # End the inlay at the rounded corners, so its outer edges meet the wall.
    pitch = (w - 0.26) / 4
    windows.extend(
        (0, (i - 1.5) * pitch, h - 0.83, pitch, 0.51, "zellij" if index % 3 == 2 else "diamonds")
        for i in range(4)
    )
    b.adobe(wall, 0, -4, 0, w, h + 4, d, courses=((2.75, base),), windows=windows)
    b.part("Cut window walls")
    if index in (0, 2, 3, 5):
        x, y = (-1.9 if index % 2 else 1.9), h - 3.52
        b.box("cedar", x, y, -4.58, 5.25, 0.25, 1.28)
        for j in range(-5, 6):
            b.box("walnut", x + j * 0.48, y + 0.19, -5.13, 0.09, 1, 0.09)
        b.box("walnut", x, y + 1.13, -5.13, 5.2, 0.11, 0.14)
        for s in (-1, 1):
            b.box("cedar", x + s * 2.46, y - 0.33, -4.5, 0.25, 0.38, 1.0)
            b.box("walnut", x + s * 2.46, y + 0.2, -5.1, 0.14, 2.57, 0.14)
        b.panel("carpet" if index % 2 else "silk", x - 0.72, y - 0.61, -5.23, 1.52, 1.83)
        b.box("tile" if index == 2 else "cedar", x, y + 2.7, -4.6, 5.5, 0.18, 1.6)
    b.part("Loggia and hanging rug")
    b.box(wall, (-1) ** index * 2, h + 0.68, 1.4, 4.6, 2.3 + index * 0.17, 4.0)
    b.box(trim, (-1) ** index * 2, h + 2.93 + index * 0.17, 1.4, 4.8, 0.22, 4.2)
    if index % 2 == 0:
        for i in (-1, 1):
            for j in (-1, 1):
                b.box("walnut", -2 + i * 2, h + 0.65, -1.2 + j * 1.65, 0.14, 2.5, 0.14)
        for i in range(10):
            b.box("cedar", -4 + i * 0.45, h + 3.12, -1.2, 0.31, 0.14, 4.5)
    else:
        for i in range(-5, 6):
            b.box("walnut", i * 0.98, h - 0.43, -4.14, 0.19, 0.18, 0.52)
    b.part("Roof terrace")


# The two wings share one plot. Each has its own eaves, floor count and street setback.
COURTS = {
    "rif": ("lime", "cobalt", "blue", 6.1, 2, 3, "gable"),
    "fondouk": ("ochre", "earth", "cream", 6.9, 3, 2, "arcade"),
    "mint": ("lime", "mint", "green", 3.3, 4, 2, "screen"),
    "dar": ("plaster", "wine", "walnut", 4.1, 2, 3, "screen"),
    "saffron": ("clay", "sand", "cream", 3.75, 4, 3, "fort"),
    "azure": ("pale", "indigo", "lime", 7.3, 2, 1, "arcade"),
    "citrus": ("cream", "green", "cedar", 4.8, 3, 2, "gable"),
    "almond": ("rose", "earth", "plaster", 5.4, 2, 1, "fort"),
}


def pitched(b, x, y, width, wall, tile):
    """Two sloping tiled planes with a ridge cap, overhanging bargeboards and rounded tile courses."""
    peak = y + width * 0.29
    for z in (-4.0, 4.0):
        a, bottom, c = (x - width / 2, y - 0.14, z), (x, peak, z), (x + width / 2, y - 0.14, z)
        b.face(wall, *((a, bottom, c) if z < 0 else (c, bottom, a)))
    for s in (-1, 1):
        for i in range(10):
            a, c = i * 0.1, (i + 1) * 0.1

            def point(t, z, r=0, s=s):
                return x + s * t * (width * 0.5 + 0.28), peak + 0.15 - t * (width * 0.29 + 0.28) + r, z

            course = (point(a, -4.38), point(a, 4.38), point(c, 4.38), point(c, -4.38))
            b.face(tile, *(course if s > 0 else course[::-1]))
            for z in (-4.38, 4.38):
                trim = (point(a, z), point(c, z), point(c, z, -0.19), point(a, z, -0.19))
                b.face("cedar", *(trim if s * z < 0 else trim[::-1]))
            for k in range(34):
                z = k * 0.255 - 4.25
                strip = (
                    point(a, z - 0.075),
                    point(a, z + 0.075),
                    point(c, z + 0.075, 0.044),
                    point(c, z - 0.075, 0.044),
                )
                b.face(tile, *(strip if s > 0 else strip[::-1]))
        b.box("cedar", x + s * (width * 0.5 + 0.22), y - 0.26, 0, 0.14, 0.18, 8.76)
    b.box(tile, x, peak + 0.08, 0, 0.22, 0.2, 8.94, 0.77)


def oriel(b, x, y, z, width, trim):
    """Projecting cedar window with side returns, pierced screens, corbels and a weather cap."""
    for u in (-0.37, 0, 0.37):
        b.box("walnut", x + width * u, y - 0.4, z - 0.37, 0.15, 0.46, 0.91, 0.68)
    b.box("cedar", x, y, z - 0.39, width, 0.18, 1.0)
    windows = []
    for k in range(3):
        cx = x + (k - 1) * width * 0.295
        windows.append((0, cx, y + 0.45, width * 0.26, 1.45, "lattice"))
        for j in range(6):
            b.box("cedar", cx, y + 0.52 + j * 0.25, z - 0.78, width * 0.26, 0.037, 0.062)
    b.box("walnut", x, y + 0.16, z - 0.35, width - 0.2, 1.97, 0.78, windows=windows)
    for j in range(4):
        b.box(trim, x + (j - 1.5) * width * 0.295, y + 0.19, z - 0.79, 0.085, 1.93, 0.085)
    b.box(trim, x, y + 2.06, z - 0.48, width + 0.31, 0.28, 1.23, 0.9)


def court(b, spec):
    """A stepped street frontage with a separate side wing, street door and inhabited terrace."""
    b.window_trim = True
    wall, base, trim, w, n, m, style = spec
    for wing, (x, width, count, z) in enumerate(((w * 0.5 - 5.2, w, n, -4.0), (w * 0.5, 10.4 - w, m, -3.3))):
        h = count * 3.23 + 0.46
        courses = ((1.46 + wing * 0.44, base), (3.17, wall), (3.255, trim))
        if style == "fort" and count == 1:
            # The carved frieze of a one-storey wing occupies the trim course.
            courses = (courses[0], (h - 0.94, wall), (h - 0.29, "sebka"))
        windows = []
        b.box(trim, x, h - 0.24, (4.0 + z) * 0.5, width + 0.22, 0.19, 4.31 - z)
        b.part("Stepped limewashed walls")
        if not wing:
            bays = 3 if style == "arcade" else 1
            for j in range(bays):
                b.arch(
                    x + (j - (bays - 1) / 2) * 2.18,
                    0.06,
                    z - 0.06,
                    0.88,
                    trim,
                    "door" if j == 0 else "walnut",
                )
        else:
            windows.append((0, x, 0.82, 1.12, 0.87, "lattice"))
            b.box(trim, x, 1.69, z - 0.16, 1.37, 0.14, 0.45)
        for storey in range(1, count):
            level = storey * 3.23 + 0.43
            if style == "screen" and storey == count - 1 and not wing:
                oriel(b, x, level, z, width * 0.81, trim)
            else:
                number = max(1, int(width / 1.94))
                for k in range(number):
                    cx = x + width * ((k + 0.5) / number - 0.5)
                    if style == "fort":
                        windows.append((0, cx, level + 0.34, 0.46, 1.16, "shadow"))
                        b.box(base, cx, level + 1.5, z - 0.11, 0.8, 0.18, 0.3)
                        windows.append((0, cx, level + 1.72, 0.77, 0.48, "diamonds"))
                    else:
                        b.arch(cx, level, z, 0.53, trim, "lattice", windows=windows, wall=wall)
                if style == "arcade" and not wing:
                    gallery(b, x, level, z, width - 0.2)
            # Side alleys and the back of a returned bend see the other elevations.
            for k in (-1, 1):
                windows.append((2, -x - k * width * 0.24, level + 0.18, 0.82, 1.52, "lattice"))
                b.box(trim, x + k * width * 0.24, level, 4.07, 1.16, 0.19, 0.32)
                windows.append((1 if wing else 3, k * 1.94, level + 0.31, 0.69, 1.31, "walnut"))
        b.part("Street entrance and cedar screens")
        if style == "fort" and count > 1:
            windows.append((0, x, h - 0.94, width - 0.26, 0.65, "sebka"))
        elif not wing and style not in ("gable", "fort"):
            windows.append((0, x, h - 0.7, width - 0.26, 0.41, "zellij"))
        b.adobe(wall, x, -4.0, (4.0 + z) * 0.5, width, h + 4, 4.0 - z, courses=courses, windows=windows)
        b.part("Cut window walls")
        if not wing and style == "gable":
            pitched(b, x, h, width, wall, "red" if base == "cobalt" else "tile")
        else:
            b.box(wall, x, h - 0.11, (4.0 + z) * 0.5, width, 0.72, 4.0 - z)
            b.box(trim, x, h + 0.58, (4.0 + z) * 0.5, width + 0.09, 0.12, 4.12 - z)
            if style == "fort":
                for j in range(int(width)):
                    b.box(
                        wall,
                        x + width * ((j + 0.5) / int(width) - 0.5),
                        h + 0.69,
                        z + 0.22,
                        0.52,
                        0.67,
                        0.45,
                        0.56,
                    )
            elif wing:
                for j in range(3):
                    b.box("clay", x + (j - 1) * 0.53, h + 0.69, z + 0.34, 0.4, 0.45, 0.4, 0.7)
                    b.box("green", x + (j - 1) * 0.53, h + 1.1, z + 0.34, 0.38, 0.41, 0.35, 0.55)
        b.part("Ridge, roof terrace and parapets")


def merlons(b, width, y, key, count, cx=0, cz=0):
    for i in range(count):
        x = width * ((i + 0.5) / count - 0.5)
        for u, v in ((x, -width / 2), (x, width / 2), (-width / 2, x), (width / 2, x)):
            b.box(key, cx + u, y, cz + v, 0.53, 0.76, 0.53, 0.64)


def kasbah(b):
    b.window_trim = True
    b.box("earth", 0, -9, 0, 22, 18, 16, 0.91)
    b.box("clay", 0, 8, 2, 15, 5, 10, 0.94)
    b.box("ochre", 0, 12, 2, 15, 0.47, 10)
    b.box("rose", 0, 12.3, 3, 8, 4, 6, 0.96)
    b.arch(0, -0.2, -8.0, 1.43, "sand")
    b.part("Keep")
    for x, z, h in ((-9, -6, 16), (9, -6, 20), (-9, 6, 22), (9, 6, 15)):
        windows = []
        b.box("earth", x, h - 0.6, z, 5.64, 0.52, 5.64)
        b.box("rose", x, h - 0.2, z, 5.74, 0.35, 5.74)
        merlons(b, 5.0, h, "rose", 5, x, z)
        for a, u in enumerate((x, z, -x, -z)):
            windows.append((a, u, h - 3.38, 4.5, 2.8, "sebka"))
            for i in (-1, 0, 1):
                windows.append((a, u + 1.2 * i, h - 5.3, 0.36, 1.16, "dark"))
                windows.append((a, u + 1.2 * i, h - 9, 0.28, 1.0, "dark"))
        b.box("clay", x, -9, z, 7, h + 9, 7, 0.72, windows=windows)
        b.part("Battered corner tower")


def mosque(b):
    b.box("plaster", 0, -6, 0, 24, 14, 18)
    for j in range(4):
        b.box("tile", j * 6 - 9, 8, 0, 6.1, 2.25, 18, 0.3)
    for x in range(-10, 11, 4):
        b.arch(x, 0.15, -9, 1.6, "cream", "walnut")
    b.part("Prayer hall")
    for w, h, y in ((7.6, 32, 0), (3.8, 8, 32)):
        b.box("rose", 0, y, 0, w, h, w)
        for a in range(4):
            b.turn = a
            b.panel("sebka", 0, y + h * 0.63, -w / 2 - 0.025, w * 0.83, h * 0.26)
            b.panel("zellij", 0, y + h * 0.91, -w / 2 - 0.03, w, h * 0.047)
            if not y:
                for i in range(3):
                    b.arch((i - 1) * 2.1, 20.5, -w / 2 - 0.05, 0.78, "cream", "lattice")
                for i in (-1, 1):
                    b.arch(i * 0.92, 13, -w / 2, 0.67, "plaster")
            else:
                b.arch(0, 33, -w / 2, 0.72, "cream")
        b.turn = 0
        b.box("cream", 0, y + h - 0.45, 0, w + 0.51, 0.45, w + 0.51)
        merlons(b, w, y + h, "plaster", 7 if not y else 4)
        b.part("Minaret")
    b.box("tile", 0, 40, 0, 3.6, 2.2, 3.6, 0.18)
    b.box("brass", 0, 42, 0, 0.1, 3.8, 0.1)
    for j, r in enumerate((0.66, 0.47, 0.29)):
        y = 42.8 + 1.1 * j
        for i in range(12):

            def ring(a, t, y=y, r=r):
                return r * sin(a) * cos(t), y + r * cos(a), r * sin(a) * sin(t)

            a = i * pi / 6
            for k in range(6):
                u, v = 0.04 + k * 0.51, 0.04 + (k + 1) * 0.51
                b.face("brass", ring(u, a), ring(u, a + pi / 6), ring(v, a + pi / 6), ring(v, a))
    b.part("Gilded finial")


def gallery(b, x, y, z, width):
    """Cedar beams carry the tiled balcony slab, with a low turned railing at its outer edge."""
    for i in (-1, 0, 1):
        b.box("walnut", x + i * width * 0.34, y - 0.42, z - 0.35, 0.16, 0.25, 1.25)
        b.box("cedar", x + i * width * 0.34, y - 0.63, z - 0.18, 0.13, 0.34, 0.63, 0.74)
    b.box("sand", x, y - 0.31, z - 0.37, width, 0.32, 1.18)
    b.box("zellij", x, y - 0.23, z - 0.4, width + 0.035, 0.17, 1.19)
    b.box("cream", x, y - 0.06, z - 0.4, width + 0.14, 0.12, 1.28)
    count = round(width / 0.18)
    for i in range(count + 1):
        b.box("cedar", x + width * (i / count - 0.5), y, z - 0.86, 0.072, 0.53, 0.072)
    b.box("walnut", x, y + 0.51, z - 0.86, width + 0.17, 0.084, 0.14)
    for s in (-1, 1):
        b.box("walnut", x + s * width * 0.5, y + 0.51, z - 0.37, 0.12, 0.084, 1.0)
        b.box("walnut", x + s * width * 0.5, y, z - 0.86, 0.12, 0.7, 0.12)


def bab(b):
    """The central horseshoe is open through both faces. Springing at six metres clears even a banked boulevard."""
    for side in (-1, 1):
        b.box("clay", side * 13, -5, 0, 6, 24, 5, 0.96)
        b.box("sand", side * 13, 18.3, 0, 6.45, 0.43, 5.6)
        merlons(b, 5.0, 19, "rose", 5, side * 13)
        for t in (0, 2):
            b.turn = t
            b.panel("sebka", side * 13, 11, -2.62, 4.71, 6.67)
            gallery(b, side * 13, 7, -2.62, 5.25)
            for i in (-1, 0, 1):
                b.arch(side * 13 + i * 1.52, 7, -2.65, 0.53, "sand", "walnut")
        b.turn = 0
    b.part("Gatehouse bastions")
    for t in (0, 2):
        b.turn = t
        for sign in (-1, 1):
            b.box("plaster", sign * 9.72, -4, 0, 1.26, 7.86, 3.8)
            b.box("cream", sign * 9.73, 3.23, 0, 1.84, 0.56, 4.25)
        for i in range(72):
            a, c = (1.84 * (k / 36 - 1) for k in (i, i + 1))
            for r, s, key, depth in (
                (9.4, 9.95, "cream" if i % 2 else "rose", 2.05),
                (9.95, 10.6, "zellij", 2.0),
                (10.6, 10.96, "cream", 1.94),
                (10.96, 12.1, "clay", 1.87),
            ):

                def point(u, d, depth=depth):
                    return d * sin(u), 6 + d * cos(u), -depth

                b.face(key, point(a, r), point(a, s), point(c, s), point(c, r))
                if s == 12.1 and abs(a + c) < 2.13:
                    p, q = point(a, s), point(c, s)
                    b.face("clay", p, (p[0], 18.2, -depth), (q[0], 18.2, -depth), q)
                if r == 9.4:
                    p, q = point(a, r), point(c, r)
                    b.face("sand", p, q, (*q[:2], 0), (*p[:2], 0))
    b.turn = 0
    b.box("clay", 0, 17.87, 0, 21, 0.78, 3.8)
    for i in range(-10, 11):
        b.box("plaster", i, 18.6, 0, 0.68, 0.74, 3.8, 0.73)
    b.part("Zellij horseshoe")


def pergola(b):
    for x in (-9.8, 9.8):
        b.box("walnut", x, -2, 0, 0.32, 10.4, 0.34)
        b.box("rose", x, -2, 0, 0.64, 4, 0.67)
    b.box("walnut", 0, 8.2, 0, 20.4, 0.32, 0.38)
    for i in range(12):

        def hem(k):
            return k * 1.6 - 9.6, 6.15 + 0.043 * (k * 1.6 - 9.6) ** 2 * 0.48

        a, y = hem(i)
        c, h = hem(i + 1)
        key = ("wine", "cream", "green", "ochre")[i % 4]
        b.face(key, (a, y, 0), (c, h, 0), (c, h, 3.6), (a, y, 3.6))
        b.face(key, (a, y, 3.6), (c, h, 3.6), (c, h, 0), (a, y, 0))
        b.face(key, (a, y, 0), ((a + c) / 2, (y + h) / 2 - 0.55, 0), (c, h, 0))
        b.face(key, (c, h, 0), ((a + c) / 2, (y + h) / 2 - 0.55, 0), (a, y, 0))
    b.part("Dyed shade cloth")


def garage(b):
    b.box("clay", 0, -2, 3.38, 9.6, 8, 0.35)
    b.box("rose", -4.6, -2, 0, 0.4, 8, 7.0)
    b.box("cream", 0, 4.54, 0, 9.6, 0.68, 7.0)
    b.box("clay", 0, 5.18, 0, 9.6, 0.8, 7.0)
    b.panel("zellij", 0, 4.66, -3.56, 9.6, 0.48)
    b.box("tile", 0, 5.82, 0, 9.61, 0.62, 7.4, 0.91)
    for i in (-3, 0, 3):
        b.box("cedar", i, 4.16, 0, 0.24, 0.46, 7.75)
        b.box("dark", i, 1, 3.11, 2.4, 1.3, 0.28)
        b.box("cedar", i, 0.1, 2.9, 2.6, 0.93, 0.75)
    for j in range(6):
        b.box("cream", j * 1.6 - 4.0, 5.42, -3.59, 0.18, 0.38, 0.28)
    b.part("Pit portico")


def boat(b):
    for i in range(10):

        def point(j, key):
            x = j * 0.64 - 3.2
            s = 1.0 - (x / 3.2) ** 2
            return [
                (x, 0.92 - 0.26 * s, -1.13 * s),
                (x, -0.31, -0.62 * s),
                (x, -0.31, 0.62 * s),
                (x, 0.92 - 0.26 * s, 1.13 * s),
            ][key]

        for k in range(4):
            p, q, r, s = point(i, k - 1), point(i, k), point(i + 1, k), point(i + 1, k - 1)
            b.face("blue" if k else "walnut", s, r, q, p)
            b.face("cobalt", p, q, r, s)
    for j in (-1, 1):
        b.box("lime", j, 0.69, 0, 0.46, 0.085, 2.0)
    b.box("cedar", 0, 0.43, 0, 0.11, 4.6, 0.11)
    b.face("red", (0, 5, 0), (0, 4.5, 0), (0.82, 4.55, 0))
    b.face("red", (0.82, 4.55, 0), (0, 4.5, 0), (0, 5, 0))
    b.part("Fishing boat")


def hamlet(b, index):
    """Individual stepped houses in the ksar. Extend the foot down the hillside under the exposed terrace."""
    from random import Random

    rng = Random(index)
    b.window_trim = True
    wall, parapet = [("clay", "rose"), ("earth", "clay"), ("rose", "ivory"), ("ochre", "clay")][index]
    floors = [2, 3, 1, 2][index]
    h = floors * 2.9
    windows = []
    b.adobe("stone", 0, -7.95, 0, 10.17, 8.48, 8.14)
    b.adobe(parapet, 0, h - 0.2, 0, 10.2, 0.35, 8.2)
    for t in range(4):
        b.turn = t
        w, d = (10, 4) if not t % 2 else (8, 5)
        b.adobe(wall, 0, h, -d + 0.22, w - 0.26, 0.83, 0.44)
        for level in range(floors):
            for j in (-1, 0, 1):
                u = j * w * 0.29 + rng.uniform(-0.45, 0.45)
                v = 2.9 * level + rng.uniform(0.8, 1.3)
                if not level and not j and not t:
                    b.box("walnut", 0, 0.1, -d - 0.05, 1.25, 2.1, 0.16)
                    b.box("dark", 0, 2.16, -d - 0.17, 1.84, 0.17, 0.47)
                elif rng.random() > 0.23:
                    width = rng.uniform(0.38, 0.87)
                    windows.append((t, u, v, width, 0.85, "shadow"))
                    b.box("cedar", u, v + 0.82, -d - 0.1, width + 0.34, 0.15, 0.23)
                    b.box(parapet, u, v - 0.08, -d - 0.1, width + 0.15, 0.1, 0.23)
        if not t % 2:
            for j in range(-5, 6):
                b.box("walnut", j * 0.85, h - 0.4, -d - 0.12, 0.13, 0.14, rng.uniform(0.39, 0.75))
    b.turn = 0
    b.adobe(wall, 0, -8, 0, 10, h + 8, 8, 0.23, windows=windows)
    b.part("Rammed earth, lintels and roof timbers")
    x = 1.88 * (-1) ** index
    b.adobe(
        wall,
        x,
        h,
        1,
        5.5,
        2.78,
        4.7,
        windows=[(0, x - 0.78, h + 0.1, 1.2, 2.1, "walnut"), (0, x + 1.15, h + 1.33, 0.51, 0.51, "dark")],
    )
    b.adobe(parapet, x, h + 2.65, 1, 5.8, 0.24, 4.9)
    if index % 2:
        for i in range(11):
            b.box("stone", -x - 1.6 + i * 0.29, h, -1.22, 0.32, 0.25 * (i + 1), 1.2)
    else:
        for i in (-1, 1):
            b.box("walnut", -x + 1.7 * i, h, -2.62, 0.12, 2.47, 0.12)
        for i in range(17):
            b.box("cedar", -x - 1.78 + i * 0.23, h + 2.4, -1.12, 0.17, 0.12, 3.8)
    b.part("Terrace, stairs and shade")


def lantern(b):
    b.box("dark", 0, -0.2, 0, 0.115, 4.84, 0.115)
    b.box("walnut", 0, 0.03, 0, 0.32, 0.5, 0.32, 0.6)
    b.box("dark", 0, 4.45, -0.49, 0.12, 0.12, 1.15)
    b.box("brass", 0, 4.15, -0.94, 0.69, 0.34, 0.69, 0.16)
    for i in (-0.24, 0.24):
        for j in (-0.24, 0.24):
            b.box("dark", i, 3.44, j - 0.94, 0.046, 0.73, 0.046)
    b.box("brass", 0, 3.25, -0.94, 0.21, 0.23, 0.21, 2.7)
    b.part("Copper street lantern")


def racegate(b):
    """Paired glazed bastions with cedar galleries and projecting masonry under the arches."""
    for x in (-10, 10):
        b.box("stone", x, -1.3, 0, 2.32, 2.37, 2.84, 0.93)
        b.box("cream", x, 0.97, 0, 2.28, 0.22, 2.74)
        b.box("clay", x, 1.18, 0, 2.09, 3.18, 2.46, 0.94)
        b.box("zellij", x, 3.94, 0, 2.07, 0.42, 2.51)
        b.box("cream", x, 4.32, 0, 2.12, 0.23, 2.56, 1.09)
        b.box("sand", x, 4.55, 0, 2.38, 0.18, 2.86)
        b.box("clay", x, 4.71, 0, 2.1, 4.63, 2.41, 0.96)
        for t in (0, 2):
            b.turn = t
            b.panel("zellij", x, 1.34, -1.25, 1.52, 2.44)
            for u in (-0.87, 0.87):
                b.box("plaster", x + u, 1.18, -1.23, 0.145, 2.77, 0.16)
        b.turn = 0
        for t in (0, 2):
            b.turn = t
            b.panel("sebka", x, 4.93, -1.23, 1.74, 2.19)
            gallery(b, x, 7.46, -1.27, 2.26)
            b.arch(x, 7.46, -1.23, 0.44, "cream")
        b.turn = 0
        b.box("zellij", x, 9.12, 0, 2.19, 0.46, 2.63)
        b.box("tile", x, 9.54, 0, 2.49, 1.13, 2.79, 0.15)
        b.box("brass", x, 10.62, 0, 0.11, 0.73, 0.11)
    b.part("Glazed piers and green tile roofs")
    for t in (0, 2):
        b.turn = t
        for i in range(72):
            a, c = (1.84 * (k / 36 - 1) for k in (i, i + 1))
            for r, s, key, depth in (
                (0, 0.17, "cream", 0.82),
                (0.17, 0.55, "cobalt" if i % 2 else "lime", 0.79),
                (0.55, 0.81, "zellij", 0.75),
                (0.81, 0.98, "cream", 0.71),
            ):

                def point(u, d, depth=depth):
                    return (9.67 + d) * sin(u), 5.08 + (1.84 + d) * cos(u), -depth

                p, q = point(a, r), point(c, r)
                b.face(key, p, point(a, s), point(c, s), q)
                if r == 0:
                    b.face("sand", p, q, (*q[:2], 0), (*p[:2], 0))
                if s == 0.98 and abs(a + c) < 2.16:
                    p, q = point(a, s), point(c, s)
                    b.face("rose", p, (p[0], 8.3, -depth), (q[0], 8.3, -depth), q)
    b.turn = 0
    b.box("tile", 0, 8.19, 0, 18.85, 0.49, 2.05, 0.94)
    b.box("brass", 0, 6.45, 0, 10.7, 2.01, 2.03)
    b.box("green", 0, 6.53, 0, 10.55, 1.84, 2.09)
    b.box("dark", 0, 5.72, 0, 4.74, 0.81, 1.43)
    b.part("Mosaic arch and signal housing")


def waystone(b):
    """Red-capped limewashed road marker with a glazed band on the parapet."""
    b.adobe("red", 0, -0.07, 0, 0.29, 0.68, 0.25, 0.065,
            courses=((0.06, "stone"), (0.32, "pale"), (0.41, "zellij"), (0.47, "lime")))
    b.part("Painted marker")


def chevron(b, direction):
    """An enamel turn panel on a ribbed post. The front faces -Z, so a driver's right is -X."""
    b.adobe("slate", 0, -0.08, 0, 0.23, 0.25, 0.23, 0.035)
    b.box("slate", 0, 0, 0, 0.09, 1.18, 0.09)
    b.box("cream", 0, 0.46, -0.08, 1.01, 0.94, 0.08)
    for s in (-1, 1):
        b.box("slate", s * 0.51, 0.44, -0.08, 0.035, 0.98, 0.105)
        b.box("slate", 0, 0.93 + s * 0.47, -0.08, 1.02, 0.04, 0.105)
        line = [(-direction * x, 0.93 + s * y, -0.151)
                for x, y in ((-0.42, 0.44), (0.06, 0.44), (0.45, 0), (-0.02, 0))]
        b.face("red", *(line if direction * s < 0 else line[::-1]))
    b.part("Enamel and post")


def gravel(b, plant):
    """Wind-sorted stone fan, optionally sheltered by a rosette of curled, ridged leaves."""
    from random import Random

    rng = Random(29 if plant else 68)
    for i in range(13):
        a = i * 2.4
        distance = 0.64 * (i / 13) ** 0.6
        x, z = cos(a) * distance, sin(a) * distance * 0.64
        r = (0.19 if not plant else 0.115) * rng.uniform(0.65, 1.3) / (1 + i * 0.17)
        key = rng.choice(("ivory", "stone", "sand", "ochre"))
        # Non-circular rings bury the underside in the sand and break up the crown.
        foot = []
        for y, size in ((-0.35, 0.92), (0.22, 1.0), (0.57, 0.67), (0.73, 0.29)):
            ring = []
            for j in range(10):
                t = j * pi / 5
                q = size * r * rng.uniform(0.8, 1.15)
                ring.append((x + q * cos(t), (y + rng.uniform(-0.06, 0.06)) * r, z + q * sin(t) * 0.75))
            if foot:
                for j in range(10):
                    b.face(key, foot[j - 1], ring[j - 1], ring[j], foot[j])
            foot = ring
        for j in range(10):
            b.face(key, ring[j], ring[j - 1], (x, 0.76 * r, z))
    b.part("Sandstone and flint")
    if not plant:
        return
    for i in range(21):
        a = 2.4 * i
        spread = 0.09 + i * 0.018
        height = rng.uniform(0.39, 0.57) - i * 0.014
        key = ("mint", "green", "green", "brass")[i % 4]
        prev = None
        for j in range(7):
            t = j / 6
            w = (0.07 - 0.068 * t**2) * (1 + 0.24 * sin(t * pi))
            d = t * spread
            h = height * (1.45 * t - 0.45 * t**3) - 0.025
            line = [(cos(a) * d + sin(a) * k * w, h + abs(k) * w * 0.44, sin(a) * d - cos(a) * k * w)
                    for k in (-1, 0, 1)]
            if prev is not None:
                for k in range(2):
                    quad = (prev[k], line[k], line[k + 1], prev[k + 1])
                    b.face(key, *quad)
                    b.face(key, *quad[::-1])
            prev = line
    b.part("Wild aloe")


def build(sheet):
    import bpy
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    image = bpy.data.images.load(sheet)
    image.pack()
    image.filepath = "//medina.jpg"
    image.packed_files[0].filepath = image.filepath
    for i, role in enumerate(("rose", "ochre", "indigo", "riad", "blue", "peach")):
        house(Builder(role, image, ((i - 2.5) * 12, 0, 0)), i)
    for i, (role, spec) in enumerate(COURTS.items()):
        court(Builder(role, image, ((i - 3.5) * 12, -72, 0)), spec)
    for role, fn, x, y in (
        ("bab", bab, 0, -28),
        ("mosque", mosque, 36, -32),
        ("kasbah", kasbah, -36, -32),
        ("garage", garage, -24, 18),
        ("pergola", pergola, 0, 18),
        ("boat", boat, 23, 18),
    ):
        fn(Builder(role, image, (x, y, 0)))
    for i in range(4):
        hamlet(Builder(f"adobe{i}", image, ((i - 1.5) * 12, -55, 0)), i)
    racegate(Builder("racegate", image, (-12, 33, 0)))
    lantern(Builder("lantern", image, (11, 8, 0)))
    waystone(Builder("waystone", image, (-6, 12, 0)))
    for i, role in enumerate(("turnleft", "turnright")):
        chevron(Builder(role, image, (-3 + 3 * i, 12, 0)), 2 * i - 1)
    for i, role in enumerate(("aloe", "shingle")):
        gravel(Builder(role, image, (3 + 3 * i, 12, 0)), i == 0)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.type = "SOLID"
            view.shading.color_type = "TEXTURE"
            view.shading.show_cavity = True
            view.overlay.show_overlays = False
            view.region_3d.view_rotation = Vector((0.45, -1, -0.38)).to_track_quat("-Z", "Y")
            view.region_3d.view_location = (0, -21, 9)
            view.region_3d.view_distance = 108.0
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "song-medina.blend"), compress=True, relative_remap=False)
    for obj in bpy.context.scene.objects:
        obj.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(
        filepath=str(ASSETS / "music/medina.glb"),
        export_format="GLB",
        export_animations=False,
        export_image_format="AUTO",
    )


if __name__ == "__main__":
    if "--" in sys.argv:
        build(sys.argv[-1])
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "medina.jpg"
            atlas(path)
            subprocess.run(
                ["blender", "-b", "--python-exit-code", "1", "-P", __file__, "--", str(path)], check=True
            )
