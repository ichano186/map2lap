"""The models that a song design places along its road, and their simple copies for the distance.

A design builds its models as meshes nocol_<world>_<role>_* and its places as rows [role, foot XYZ, axes ...]. write()
stores them; map2lap_places.lua shows them around the camera. No design names a copy or its distance itself: the bundled
simplifier (native/modelconvert) makes the copy, and how far its surface lies from the model's says from where on nobody can
tell the two apart.
"""
from dataclasses import replace
import json
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np

from app import modelimport, modelmesh
from track import kn5, songbuild

LOADER = "map2lap_places.lua"
COPY = "lod"
# The simplifier moves a surface by up to ERROR of its mesh's longest side in each of PASSES. The first pass takes three
# quarters of the triangles at most, the second half of what is left; a third gained 1 % more.
ERROR, PASSES = .01, 2
# Of a mesh's longest side, what a bent normal or a shifted photo counts for at most. Much more, and a round trunk keeps
# all its triangles for its shading; none, and photos slide across the walls.
SHADING = .3
# Radians the eye forgives: two pixels at 1440 lines and 56 degrees of view. NEAREST: metres within which a model is
# always full, since the driver stops beside it. FURTHEST: a copy that would show only beyond this is not kept.
SIGHT, NEAREST, FURTHEST = .0014, 60., 1000.
# A copy has to save this share of the triangles and this many, or it only costs memory and a change on the road.
SHARE, SAVING = .35, 300
# Corners of a mesh whose way to the copy is measured, and how many at once.
SAMPLES, LOT = 400, 25


def install(ext):
    """Put the loader into the track's extension folder ext, where the design's own script reads it."""
    (ext/LOADER).write_bytes(Path(__file__).with_name(LOADER).read_bytes())


def _reduce(meshes):
    """One pass of the simplifier over [(vertices, triangles)]: the triangles that stay, each list in its mesh's vertices."""
    request = []
    for vertices, faces in meshes:
        uv = vertices["uv"]-vertices["uv"].min(axis=0)
        shading = np.hstack((vertices["normal"], uv/max(uv.max(), 1e-6)))*SHADING
        request.append({"positions": vertices["pos"].tolist(), "indices": faces.ravel().tolist(),
                        "attributes": shading.ravel().tolist(), "locks": [False]*len(vertices)})
    with tempfile.TemporaryDirectory(prefix="map2lap_levels_") as folder:
        source, target = Path(folder, "in.json"), Path(folder, "out.json")
        source.write_text(json.dumps({"level": 25, "error": ERROR, "primitives": request}, allow_nan=False), encoding="utf-8")
        done = subprocess.run([str(modelimport.PROGRAM), "--simplify", str(source), str(target)], capture_output=True, timeout=120,
                              creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        if done.returncode:
            raise ValueError("Could not simplify the design's models: "+done.stderr.decode(errors="replace")[:300])
        return [np.asarray(faces, np.int64).reshape(-1, 3) for faces in json.loads(target.read_bytes())]


def pieces(points, faces):
    """For each of points the longest side of the connected piece of the mesh (points, faces) it belongs to. Pure."""
    _, place = np.unique(points, axis=0, return_inverse=True)
    corners = place.ravel()[np.asarray(faces, np.int64).reshape(-1, 3)]
    label = np.arange(place.max()+1)
    while True:
        lower = label.copy()
        np.minimum.at(lower, corners.ravel(), np.repeat(label[corners].min(axis=1), 3))
        lower = lower[lower]
        if (lower == label).all():
            break
        label = lower
    owner = label[place.ravel()]
    low, high = np.full((len(label), 3), np.inf), np.full((len(label), 3), -np.inf)
    np.minimum.at(low, owner, points)
    np.maximum.at(high, owner, points)
    return (high-low)[owner].max(axis=1)


def deviation(points, corners, faces, sizes=None):
    """Metres from the furthest of points to the surface (corners, faces). sizes: metres that a point counts for at most,
    for the small pieces a copy leaves out (a lantern before a wall far behind it). Pure."""
    if len(points) > SAMPLES:
        chosen = np.linspace(0, len(points)-1, SAMPLES).astype(int)
        points, sizes = points[chosen], None if sizes is None else sizes[chosen]
    # In small lots: every point meets every triangle, 29,000 of them in Alpine's inn.
    away = np.concatenate([_ways(points[k:k+LOT], corners, faces) for k in range(0, len(points), LOT)])
    return float((away if sizes is None else np.minimum(away, sizes)).max())


def _ways(points, corners, faces):
    """Metres from each of points to the surface (corners, faces). Pure."""
    a, b, c = (corners[faces[:, k]].astype(float) for k in range(3))
    nearest = np.full(len(points), np.inf)

    def closer(offset):
        np.minimum(nearest, np.einsum("pfk,pfk->pf", offset, offset).min(axis=1), out=nearest)
    # Either the foot of the perpendicular lies in the triangle, or an edge is nearest.
    p = points[:, None].astype(float)
    n = np.cross(b-a, c-a)
    size = np.maximum(np.einsum("fk,fk->f", n, n), 1e-20)
    height = np.einsum("pfk,fk->pf", p-a, n)
    foot = p-(height/size)[..., None]*n
    inside = np.ones(height.shape, bool)
    for u, v in ((a, b), (b, c), (c, a)):
        inside &= np.einsum("pfk,fk->pf", np.cross(v-u, foot-u), n) >= 0
        edge = v-u
        along = np.einsum("pfk,fk->pf", p-u, edge)/np.maximum(np.einsum("fk,fk->f", edge, edge), 1e-20)
        closer(p-u-np.clip(along, 0., 1.)[..., None]*edge)
    np.minimum(nearest, np.where(inside, height**2/size, np.inf).min(axis=1), out=nearest)
    return np.sqrt(nearest)


def simplified(meshes):
    """[(vertices, triangles)] with fewer triangles of the same shape; vertices as in kn5.VERTEX."""
    result = []
    for vertices, faces in meshes:
        # Corners that differ by rounding only would each count as a hard edge.
        kept, number = modelmesh.weld(vertices["pos"], vertices["uv"], vertices["normal"])
        result.append((np.asarray(vertices)[kept], number[np.asarray(faces, np.int64).reshape(-1, 3)]))
    for _ in range(PASSES):
        songbuild.checkpoint()
        for k, faces in enumerate(_reduce(result)):
            kept, number = np.unique(faces, return_inverse=True)
            result[k] = result[k][0][kept], number.reshape(-1, 3)
    return result


def simplify(nodes):
    """Give the KN5 meshes nodes fewer triangles, in place."""
    for node, (vertices, faces) in zip(nodes, simplified([(n.vertices, n.indices) for n in nodes]) if nodes else ()):
        node.vertices, node.indices = vertices, faces.ravel().astype("<u2")


def _copies(root, world, roles):
    """Add the simple copies nocol_<world>_<role>lod_* to root: {role: metres beyond which its copy shows}.

    A role that brings a copy of its own keeps it."""
    start, models = f"nocol_{world}_", {}
    drawn = {node.name[len(start):].split("_")[0] for node in root.children}
    roles = {role for role in roles if role+COPY not in drawn}
    for node in root.children:
        role = node.name[len(start):].split("_")[0]
        if node.cls == 2 and node.name.startswith(start) and role in roles:
            models.setdefault(role, []).append(node)
    full = [node for nodes in models.values() for node in nodes]
    if not full:
        return {}
    simple = dict(zip(map(id, full), simplified([(n.vertices, n.indices) for n in full])))
    distances = {}
    for role, nodes in models.items():
        before, after = sum(len(n.indices)//3 for n in nodes), sum(len(simple[id(n)][1]) for n in nodes)
        if before-after < max(SAVING, SHARE*before):
            continue
        away = max(deviation(n.vertices["pos"], simple[id(n)][0]["pos"], simple[id(n)][1],
                             pieces(n.vertices["pos"], n.indices)) for n in nodes)
        if away > FURTHEST*SIGHT:
            continue
        distances[role] = round(max(NEAREST, away/SIGHT), 1)
        for node in nodes:
            vertices, faces = simple[id(node)]
            root.children.append(replace(node, name=f"{start}{role}{COPY}{node.name[len(start)+len(role):]}", children=[],
                                         vertices=vertices, indices=faces.ravel().astype("<u2")))
    return distances


def write(ext, world, images, materials, root, rows):
    """Write a design's models with their simple copies, its places and the loader into the extension folder ext.

    root: node with the meshes nocol_<world>_<role>_*. rows: [role, foot XYZ, axes ...]; the metres to which a full model
    shows go to the end of its rows, in the file only."""
    distances = _copies(root, world, {row[0] for row in rows})
    kn5.write(ext/f"map2lap_{world}.kn5", images, materials, root)
    placed = [[*row, distances[row[0]]] if row[0] in distances else row for row in rows]
    (ext/f"map2lap_{world}.json").write_text(json.dumps(placed, allow_nan=False, separators=(",", ":")))
    install(ext)
