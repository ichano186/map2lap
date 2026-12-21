"""Sculpt the Alien gateway in Blender. The snout faces local -Y, the jaw sits above the racing line."""

from math import cos, sin

import bpy
import numpy as np

# About three samples across the narrowest septum. Keep the whole cut surface inside this box.
STEP = .24
START = np.array([-16., -16., 9.])


def _blend(a, b, width):
    """Round the junction of two bone masses over width metres. Pure."""
    return np.minimum(a, b)-np.maximum(width-abs(a-b), 0.)**2*(.25/width)


def _skull():
    """Signed sculpt field of the fossil. Negative values are bone. Pure."""
    x, y, z = [a[:, None, None] if i == 0 else a[None, :, None] if i == 1 else a[None, None, :]
               for i, a in enumerate(np.arange(low, high, STEP, dtype="f") for low, high in zip(START, (16., 16., 40.)))]
    # One side has settled into the ground. Keep the bone plate and the eroded crest asymmetric.
    lateral = abs(x+.24*np.sin(y*.6+z*.37))
    up = z+.38*np.sin(.36*x+.11*y)+.16*np.cos(.29*y-.28*x)

    def form(cx, cy, cz, rx, ry, rz, tilt=0., pitch=0.):
        """A tilted ellipsoid, mirrored where its centre is off axis."""
        i, j, k = lateral-cx, y-cy, up-cz
        if tilt:
            i, k = i*cos(tilt)+k*sin(tilt), k*cos(tilt)-i*sin(tilt)
        if pitch:
            j, k = j*cos(pitch)+k*sin(pitch), k*cos(pitch)-j*sin(pitch)
        return (np.sqrt((i/rx)**2+(j/ry)**2+(k/rz)**2)-1.)*min(rx, ry, rz)

    # Long vault, occipital crest, orbital rims and the two temporal arches.
    bone = form(0, 1.7, 24.7, 10.1, 8.6, 7.7)
    for shape in (
        (0, 4.5, 28.7, 6.4, 7.7, 4.65, 0, .35),
        (0, 1.2, 31.7, 1.3, 10.1, 1.69, 0, .32),
        (5.8, .2, 28.1, 2.45, 10.4, 2.24, .12, .37),
        (9.1, .2, 22.85, 2.45, 6.55, 4.01, -.20, .31),
        (8.5, -2.4, 19.65, 4.41, 3.66, 1.81, .38, .28),
        (0, -6.5, 21.25, 2.03, 3.8, 6.21, 0, -.54),
        (0, -7.5, 17.68, 5.65, 4.81, 3.23, 0, .14),
        (4.8, -4.5, 17.24, 2.42, 4.76, 2.7, -.21, .29),
        (0, -1.6, 16.9, 5.4, 7.25, 2.32, 0, .34),
    ):
        bone = _blend(bone, form(*shape), 1.13)
    # Cavities go through the orbital rim. Leave a low, thin bridge between the nasal and jaw openings.
    for shape in (
        (5.7, -5.0, 23.45, 3.8, 8.35, 3.33, .29, .10),
        (8.4, 3.8, 22.5, 5.4, 2.96, 3.21, .43, .22),
        (0, -11.9, 19.18, 1.52, 5.1, 2.68, 0, .26),
        (4.19, -9.61, 19.35, 1.37, 3.61, 1.37, .49, .22),
        (6.2, -4.56, 17.2, 1.14, 3.1, 1.07, .27),
        (0, 9.84, 23., 3.13, 6.43, 3.92),
        (3.28, 1.8, 32.5, 1.17, 7.52, 3.25, .14, .29),
    ):
        bone = -_blend(-bone, form(*shape), .36)
    # Small irregularities survive simplification along the jaw, openings and worn ridge tips.
    bone += .11*np.sin(1.7*up+.65*x)*np.sin(2.2*y-.51*x)+.07*np.cos(2.34*x+1.9*y-1.42*z)
    return bone


def _separate(field):
    """Erode the thinnest bone where two surfaces would touch at a single edge or vertex.

    The dual surface shares a quad corner for each cell. Diagonal-only contacts
    in a square yield four faces at one edge, and across a cube they pinch at one
    vertex. Always remove bone so adjacent corrections converge.
    """
    def erode(corners):
        pairs = len(corners)//2
        # The corners are in Cartesian order, so the opposite one is at the mirrored index.
        count = np.zeros_like(corners[0], dtype="i1")
        diagonal = np.ones_like(count, dtype=bool)
        for k in range(pairs):
            inside = corners[k] < 0
            count += inside
            diagonal &= inside == (corners[-1-k] < 0)
        hits = np.nonzero(diagonal & ((count == 1) | (count == pairs-1)))
        if not len(hits[0]):
            return False
        samples = np.stack([c[hits] for c in corners])
        shallow = np.where(samples < 0, samples, -np.inf).argmax(axis=0)
        for k, view in enumerate(corners):
            index = tuple(i[shallow == k] for i in hits)
            view[index] = abs(view[index])
        return True

    ends = (slice(None, -1), slice(1, None))
    while True:
        changed = False
        for axis in range(3):
            values = np.moveaxis(field, axis, 0)
            changed |= erode([values[:, a, b] for a in ends for b in ends])
        changed |= erode([field[a, b, c] for a in ends for b in ends for c in ends])
        if not changed:
            return


def _surface(field):
    """A quad across each sign change. Its corners average the edge hits of their incident cells. Pure."""
    cube = np.arange(field.size).reshape(field.shape)
    strides = np.array(cube.strides)//cube.itemsize
    quads, hits = [], []
    for i, step in enumerate(strides):
        begin = cube.swapaxes(0, i)[:-1]
        a = begin[(field.ravel()[begin] < 0) != (field.ravel()[begin+step] < 0)]
        p = np.column_stack(np.unravel_index(a, field.shape)).astype(float)
        u, v = field.ravel()[a], field.ravel()[a+step]
        p[:, i] += u/(u-v)
        j, k = np.roll(strides, -i)[1:]
        face = a[:, None]+[-j-k, -k, 0, -j]
        face[u > 0] = face[u > 0, ::-1]
        quads.append(face)
        hits.append(p)
    _, indices = np.unique(np.concatenate(quads).ravel(), return_inverse=True)
    count = np.bincount(indices)
    points = np.column_stack([np.bincount(indices, w.repeat(4))/count for w in np.concatenate(hits).T])
    return START+STEP*points, indices.reshape(-1, 4)


def _exposure(field, xyz):
    """Sky visibility sampled around each vertex plus fossil striations. Pure."""
    cells = (xyz-START)/STEP
    exposure = np.zeros(len(xyz))
    for i in range(48):
        h = (i+.5)/24.-1.
        r = (1.-h*h)**.5
        direction = np.array([cos(i*2.4)*r, sin(i*2.4)*r, h])
        for radius in (.84, 3.4):
            q = np.rint(cells+radius/STEP*direction).astype(int).clip(0, np.array(field.shape)-1)
            exposure += (field[tuple(q.T)] > 0)*(1.+.66*h-.28*direction[1])
    x, y, z = xyz.T
    pores = .05*np.sin(3.2*z+.73*x)*np.sin(2.5*y-x)+.03*np.sin(1.91*x+y+z)
    return np.clip(.57+1.36*(exposure/96-.5)+pores, 0, 1)


def sculpt(material, tile):
    """Create one editable carved cranium and assign the occlusion ramp after Blender decimation."""
    field = _skull()
    _separate(field)
    points, quads = _surface(field)
    mesh = bpy.data.meshes.new("Cranium")
    mesh.from_pydata(points.tolist(), [], quads.tolist())
    mesh.update()
    obj = bpy.data.objects.new("Cranium", mesh)
    obj["module"] = True
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    # Leave room in the 25k gate budget for the supporting arches, jaw and teeth.
    simplify = obj.modifiers.new("Preserve ridges and openings", "DECIMATE")
    simplify.ratio = 13200/(2*len(quads))
    simplify.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=simplify.name)
    mesh = obj.data
    xyz = np.array([v.co[:] for v in mesh.vertices])
    exposure = _exposure(field, xyz)
    # Follow the sagittal ridges. V carries the exposure, so the sockets stay dark in emissive night lighting.
    u = .5+.38*np.sin(.32*xyz[:, 0]+.16*xyz[:, 1]+.067*xyz[:, 2])
    uv = (np.column_stack((u, exposure))*.96+.02+[tile % 4, tile//4])/4
    indices = np.empty(len(mesh.loops), dtype="i")
    mesh.loops.foreach_get("vertex_index", indices)
    mesh.uv_layers.new().data.foreach_set("uv", uv[indices].astype("f").ravel())
    mesh.polygons.foreach_set("use_smooth", np.ones(len(mesh.polygons), dtype=bool))
    mesh.materials.append(material)
