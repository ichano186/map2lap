"""Shapes with rounded edges and baked shade for the Grand Prix design's models (build_grandprix.py).

A Body gathers vertices with exact normals by finish: a box's edges are rounded and catch the light, tubes and turned parts
are smooth. bake() measures with Cycles how much sky every vertex of a plain finish sees. It becomes the V of the vertex's UV,
and songgpkit shades the colour with it, so corners, gaps and undersides are darker without a picture of their own.
Coordinates are glTF's: x along the road, y up, metres. All shapes are pure numpy; only the last section uses Blender."""
from math import pi

import numpy as np

X, Y, Z = np.eye(3)
# Shade changes over a hand's width near a corner and over metres on a wall.
CELL = 1.1


def unit(v):
    """v scaled to length 1 along its last axis. Pure."""
    v = np.asarray(v, float)
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(along, up=Y):
    """Rows (along, up, across), right-handed, the second as near to up as possible. Pure."""
    a = unit(along)
    up = np.asarray(up, float) if abs(np.dot(a, unit(up))) < .99 else X
    c = unit(np.cross(a, up))
    return np.stack((a, np.cross(c, a), c))


def _steps(low, high, cell):
    """Points from low to high no further apart than cell. Pure."""
    return np.linspace(low, high, max(1, int(np.ceil((high-low)/cell-1e-6)))+1)


def _lattice(rows, columns):
    """Quads of a grid of rows by columns points. Pure."""
    i, j = np.meshgrid(np.arange(rows-1), np.arange(columns-1), indexing="ij")
    a = (i*columns+j).ravel()
    return np.stack((a, a+1, a+columns+1, a+columns), axis=1)


def _outline(points, crease, closed):
    """A profile with its corners sharper than crease (degrees) doubled: (points, tangents, metres, cuts). Pure.

    cuts: whether a face runs from each point to the next."""
    p = np.asarray(points, float)
    if closed:
        p = np.vstack((p, p[:1]))
    edge = unit(np.diff(p, axis=0))
    along = np.r_[0., np.linalg.norm(np.diff(p, axis=0), axis=1).cumsum()]
    out, tangent, metres, faces = [], [], [], []
    limit = np.cos(np.radians(crease))
    for k in range(len(p)):
        before = edge[k-1] if k else (edge[-1] if closed else edge[0])
        after = edge[k] if k < len(edge) else (edge[0] if closed else edge[-1])
        if np.dot(before, after) > limit:
            pairs = [(unit(before+after), k < len(edge))]
        else:
            pairs = [(before, False), (after, k < len(edge))]
            if k == 0:
                pairs = pairs[1:]
            elif k == len(edge):
                pairs = pairs[:1]
        for t, face in pairs:
            out.append(p[k])
            tangent.append(t)
            metres.append(along[k])
            faces.append(face)
    return np.array(out), np.array(tangent), np.array(metres), np.array(faces[:-1], bool)


class Body:
    """Vertices, normals, UVs in metres and quads by finish. A triangle is a quad whose last corner repeats."""

    def __init__(self):
        self.chunks = {}

    def add(self, finish, points, normals, uv, quads):
        self.chunks.setdefault(finish, []).append(tuple(np.asarray(a) for a in (points, normals, uv, quads)))

    def put(self, other, at=(0., 0., 0.), axes=np.eye(3), swap=None):
        """Add other, turned by axes (rows: where its x, y and z go) and moved to at. swap: finishes to exchange."""
        a = np.asarray(axes, float)
        flip = np.linalg.det(a) < 0
        for finish, chunks in other.chunks.items():
            for p, n, uv, q in chunks:
                self.add((swap or {}).get(finish, finish), p @ a+at, unit(n @ np.linalg.inv(a).T), uv, q[:, [1, 0, 3, 2]] if flip else q)
        return self

    def merged(self):
        """{finish: (points, normals, uv, quads)}. Pure."""
        result = {}
        for finish, chunks in self.chunks.items():
            first = np.cumsum([0]+[len(c[0]) for c in chunks[:-1]])
            result[finish] = (*(np.concatenate([c[k] for c in chunks]) for k in range(3)),
                              np.concatenate([c[3]+a for c, a in zip(chunks, first)]))
        return result

    def count(self):
        return sum(len(c[0]) for chunks in self.chunks.values() for c in chunks)

    def quad(self, finish, corners, cell=CELL, offset=(0., 0.), grain=None):
        """A four-cornered face, counter-clockwise from its front, divided for the shade. U runs along its first edge or grain."""
        p = np.asarray(corners, float)
        s = _steps(0., 1., cell/max(np.linalg.norm(p[1]-p[0]), np.linalg.norm(p[2]-p[3]), 1e-6))
        t = _steps(0., 1., cell/max(np.linalg.norm(p[3]-p[0]), np.linalg.norm(p[2]-p[1]), 1e-6))
        s, t = s[None, :, None], t[:, None, None]
        points = ((1-t)*((1-s)*p[0]+s*p[1])+t*((1-s)*p[3]+s*p[2])).reshape(-1, 3)
        n = unit(np.cross(p[2]-p[0], p[3]-p[1]))
        u = unit(p[1]-p[0] if grain is None else grain)
        v = np.cross(n, u)
        uv = np.stack(((points-p[0]) @ u, (points-p[0]) @ v), axis=1)+offset
        self.add(finish, points, np.broadcast_to(n, points.shape), uv, _lattice(t.size, s.size))

    def fan(self, finish, corners):
        """A flat convex polygon, counter-clockwise from its front."""
        p = np.asarray(corners, float)
        n = unit(sum(np.cross(p[k]-p[0], p[k+1]-p[0]) for k in range(1, len(p)-1)))
        axes = frame(p[1]-p[0], np.cross(n, p[1]-p[0]))
        uv = np.stack(((p-p[0]) @ axes[0], (p-p[0]) @ axes[1]), axis=1)
        self.add(finish, p, np.broadcast_to(n, p.shape), uv, [[0, k, k+1, k+1] for k in range(1, len(p)-1)])

    def box(self, finish, centre, size, axes=np.eye(3), r=.012, grain=None, offset=(0., 0.), skip=(), cell=CELL):
        """A box of full size with edges rounded to radius r, or sharp with r=0. skip: faces left out as (axis, sign).

        U runs along each face's longer side, or along axis grain where the face holds it."""
        s, a, c = np.asarray(size, float)/2, np.asarray(axes, float), np.asarray(centre, float)
        r = min(r, .45*s.min())
        if np.sort(s)[1] < .08:
            cell = max(cell, 3.)        # The shade hardly changes along a thin bar.
        core = s-r
        for k in range(3):
            for sign in (-1, 1):
                if (k, sign) in skip:
                    continue
                i, j = (k+1) % 3, (k+2) % 3
                if sign < 0:
                    i, j = j, i
                rim = [] if r <= 0 else [1.]
                u, v = (np.r_[[-s[m]]*len(rim), _steps(-core[m], core[m], cell), [s[m]]*len(rim)] for m in (i, j))
                q = np.zeros((len(v), len(u), 3))
                q[..., i], q[..., j], q[..., k] = u[None], v[:, None], sign*s[k]
                q = q.reshape(-1, 3)
                inner = np.clip(q, -core, core)
                n = np.eye(3)[k][None]*sign+0*q if r <= 0 else unit(q-inner)
                p = q if r <= 0 else inner+r*n
                m = grain if grain in (i, j) else (i if s[i] >= s[j] else j)
                w = j if m == i else i
                uv = np.stack((q[:, m], q[:, w]*(1 if m == i else -1)), axis=1)+offset
                self.add(finish, p @ a+c, n @ a, uv, _lattice(len(v), len(u)))

    def beam(self, finish, a, b, width, height, up=Y, r=.008):
        """A squared bar from a to b, width across and height up."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        self.box(finish, (a+b)/2, (np.linalg.norm(b-a), height, width), frame(b-a, up), r=r)

    def tube(self, finish, path, radius, sides=12, caps=True, cell=CELL):
        """A round bar along path, a polyline whose bends stay smooth."""
        p = np.asarray(path, float)
        if len(p) == 2:
            p = p[0]+_steps(0., 1., cell/max(np.linalg.norm(p[1]-p[0]), 1e-6))[:, None]*(p[1]-p[0])
        tangent = unit(np.gradient(p, axis=0))
        side = frame(tangent[0])[2]
        angle = np.linspace(0., 2*pi, sides+1)
        points, normals = [], []
        for q, t in zip(p, tangent):
            side = unit(side-np.dot(side, t)*t)
            n = np.cos(angle)[:, None]*side+np.sin(angle)[:, None]*np.cross(t, side)
            points.append(q+radius*n)
            normals.append(n)
        along = np.r_[0., np.linalg.norm(np.diff(p, axis=0), axis=1).cumsum()]
        uv = np.stack((np.repeat(along, sides+1), np.tile(angle*radius, len(p))), axis=1)
        self.add(finish, np.concatenate(points), np.concatenate(normals), uv, _lattice(len(p), sides+1))
        if caps:
            self.fan(finish, points[0][:-1][::-1])
            self.fan(finish, points[-1][:-1])

    def lathe(self, finish, centre, profile, axis=Y, sides=24, crease=40.):
        """Turn (radius, height) points about axis through centre. A profile that rises along the axis faces outwards."""
        p, t, along, faces = _outline(profile, crease, False)
        axes = frame(axis)
        angle = np.linspace(0., 2*pi, sides+1)
        ring = np.cos(angle)[:, None]*axes[1]+np.sin(angle)[:, None]*axes[2]
        points = np.asarray(centre, float)+p[:, None, :1]*ring+p[:, None, 1:]*axes[0]
        normals = t[:, None, 1:]*ring-t[:, None, :1]*axes[0]
        uv = np.stack(np.broadcast_arrays(angle*max(p[:, 0].max(), .01), along[:, None]), axis=2)
        quads = _lattice(len(p), sides+1)[np.repeat(faces, sides)]
        points = points.reshape(-1, 3)
        # On the axis a quad shrinks to a triangle: put its two equal corners last.
        near = np.linalg.norm(points[quads[:, 0]]-points[quads[:, 1]], axis=1) < 1e-9
        quads[near] = quads[near][:, [2, 3, 0, 0]]
        far = np.linalg.norm(points[quads[:, 2]]-points[quads[:, 3]], axis=1) < 1e-9
        quads[far] = quads[far][:, [0, 1, 2, 2]]
        self.add(finish, points, normals.reshape(-1, 3), uv.reshape(-1, 2), quads)

    def sweep(self, finish, profile, x0, x1, crease=40., closed=False, caps=False, cell=CELL):
        """Draw a profile of (y, z) points along x. Its outside lies towards (-dz, dy) of its direction (dy, dz)."""
        p, t, along, faces = _outline(profile, crease, closed)
        x = _steps(x0, x1, cell)
        points = np.stack(np.broadcast_arrays(x[None], p[:, None, 0], p[:, None, 1]), axis=2)
        normals = np.stack(np.broadcast_arrays(0.*x[None], -t[:, None, 1], t[:, None, 0]), axis=2)
        uv = np.stack(np.broadcast_arrays(x[None], along[:, None]), axis=2)
        self.add(finish, points.reshape(-1, 3), normals.reshape(-1, 3), uv.reshape(-1, 2),
                 _lattice(len(p), len(x))[np.repeat(faces, len(x)-1)])
        if caps:
            for x, order in ((x0, 1), (x1, -1)):
                self.fan(finish, [(x, *q) for q in np.asarray(profile)[::order]])

    def picture(self, name, centre, width, height, normal=-Z, finish="sign", up=Y):
        """One sign of the painted sheet, readable from the side normal points to."""
        import grandprix_signs as signs
        n, c = unit(normal), np.asarray(centre, float)
        right = unit(np.cross(up, n))
        up = np.cross(n, right)
        corners = [c+a*width/2*right+b*height/2*up for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        uv = [signs.uv(name, u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))]
        self.add(finish, corners, np.tile(n, (4, 1)), uv, [[0, 1, 2, 3]])

    def net(self, corners, finish="wire"):
        """A piece of netting, seen from both sides. U along its first edge, both in metres."""
        p = np.asarray(corners, float)
        n = unit(np.cross(p[1]-p[0], p[3]-p[0]))
        u = unit(p[1]-p[0])
        uv = np.stack((p @ u, (p-p[0]) @ np.cross(n, u)), axis=1)
        for sign, order in ((1, [0, 1, 2, 3]), (-1, [3, 2, 1, 0])):
            self.add(finish, p+.004*sign*n, np.tile(sign*n, (4, 1)), uv, [order])


# ---------------------------------------------------------------- Blender

def _mesh(name, points, normals, uv, quads):
    """A Blender mesh with its own normals, glTF axes turned into Blender's."""
    import bpy
    mesh = bpy.data.meshes.new(name)
    turn = np.column_stack((points[:, 0], -points[:, 2], points[:, 1])), np.column_stack((normals[:, 0], -normals[:, 2], normals[:, 1]))
    tri = quads[:, 2] == quads[:, 3]
    size = np.where(tri, 3, 4)
    keep = np.ones(quads.shape, bool)
    keep[tri, 3] = False
    loops = quads[keep]
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", turn[0].astype("f").ravel())
    mesh.loops.add(len(loops))
    mesh.loops.foreach_set("vertex_index", loops.astype("i"))
    mesh.polygons.add(len(quads))
    mesh.polygons.foreach_set("loop_start", np.r_[0, size.cumsum()[:-1]].astype("i"))
    mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", uv[loops].astype("f").ravel())
    mesh.update(calc_edges=True)
    mesh.polygons.foreach_set("use_smooth", np.ones(len(quads), bool))
    mesh.normals_split_custom_set_from_vertices(turn[1].astype("f"))
    return mesh


def bake(parts, plain, clear=("wire", "glass"), ground=True, reach=2.5, samples=48, together=False):
    """Put the share of open sky at each vertex into V of every finish in plain. parts: {name: Body}. Returns {name: merged}.

    together: the parts stand in one place and shade each other. Otherwise each stands alone."""
    result = {name: {k: list(v) for k, v in body.merged().items()} for name, body in parts.items()}
    for names in ([list(result)] if together else [[name] for name in result]):
        solid = [(result[name], k) for name in names for k in result[name] if k not in clear]
        if any(k in plain for _, k in solid):
            light = _sky([merged[k] for merged, k in solid], ground, reach, samples)
            for (merged, k), share in zip(solid, light):
                if k in plain:
                    merged[k][2] = np.column_stack((np.full(len(share), .5), share.clip(.02, .98)))
    return result


def _sky(pieces, ground, reach, samples):
    """The share of open sky, up to reach metres away, at every vertex of each piece (points, normals, uv, quads)."""
    import bpy
    scene = bpy.context.scene
    first = np.cumsum([0]+[len(p[0]) for p in pieces])
    mesh = _mesh("bake", *(np.concatenate([p[k] for p in pieces]) for k in range(3)), np.concatenate([p[3]+a for p, a in zip(pieces, first)]))
    mesh.color_attributes.active_color = mesh.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    mesh.materials.append(bpy.data.materials.new("bake"))
    mesh.materials[0].use_nodes = True
    obj = bpy.data.objects.new("bake", mesh)
    scene.collection.objects.link(obj)
    spare = [obj]
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=400., location=(0., 0., 0.))
        spare.append(bpy.context.object)
    scene.world = scene.world or bpy.data.worlds.new("bake")
    scene.world.light_settings.distance = reach
    scene.render.engine, scene.cycles.samples = "CYCLES", samples
    scene.render.bake.target = "VERTEX_COLORS"
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type="AO")
    values = np.empty(4*len(mesh.vertices), "f")
    mesh.color_attributes["shade"].data.foreach_get("color", values)
    for o in spare:
        bpy.data.objects.remove(o)
    return np.split(values.reshape(-1, 4)[:, 0], first[1:-1])


def objects(name, merged):
    """One Blender object per finish, named '<name> <finish>'."""
    import bpy
    result = []
    for finish, (points, normals, uv, quads) in merged.items():
        mesh = _mesh(f"{name} {finish}", points, normals, uv, quads)
        material = bpy.data.materials.get(finish) or bpy.data.materials.new(finish)
        mesh.materials.append(material)
        obj = bpy.data.objects.new(f"{name} {finish}", mesh)
        bpy.context.scene.collection.objects.link(obj)
        result.append(obj)
    return result
