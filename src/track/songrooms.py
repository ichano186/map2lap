"""Reusable window geometry for the CSP night pass. Only one template per occupied house type."""

import json
from pathlib import Path

import numpy as np

from track import kn5, obj_to_kn5, songalpine, songstructures


def _panes(role, vertices, faces, rio):
    """Select glass triangles from the Blender atlas. Exclude doors, balconies and shutters. Pure."""
    uv = vertices["uv"][faces[:, 0]]
    if rio:
        # The four 256 px glass cells start at (3072, 3072) on the 4096 px sheet.
        return faces[(uv[:, 0] > .75) & (uv[:, 1] > .75) & (uv[:, 1] < .8125)]
    x, y = (uv*[8, 4]).astype(int).T
    key = x + 8*y
    if role == "kasbah":
        # Only the two rows of tall arrow slits on each corner tower.
        return faces[(key == 28) & (np.ptp(vertices["pos"][faces, 1], axis=1) > .9)]
    return faces[key == (11 if role.startswith("adobe") else 18)]


def _components(points):
    """Triangles sharing corners make one room, including a split UV seam at an arch spring. Pure."""
    by_corner = {}
    groups = {}
    for i, face in enumerate(np.round(points, 4)):
        keys = [tuple(p) for p in face]
        touching = {by_corner[p] for p in keys if p in by_corner}
        index = min(touching, default=i)
        group = groups.setdefault(index, [])
        for other in touching-{index}:
            for j in groups.pop(other):
                group.append(j)
                for corner in points[j]:
                    by_corner[tuple(np.round(corner, 4))] = index
        group.append(i)
        for p in keys:
            by_corner[p] = index
    return [points[faces].reshape(-1, 3) for faces in groups.values()]


def _windows(role, points, reference=None):
    """Pane centres, outward normals and a single luminous skin per module, ordered like its near model. Pure.

    points: the corners of its glass triangles, (n, 3, 3)."""
    groups = _components(points)
    centres = np.array([.5*(p.min(axis=0)+p.max(axis=0)) for p in groups])
    if reference is not None:
        # A distant Rio wall closes the reveal up to 18 cm in front of the glass.
        # Match by position as Blender can export the flat windows in a different order.
        near = np.asarray(reference)[:, :3]
        order = np.linalg.norm(near[:, None]-centres, axis=-1).argmin(axis=1)
        if len(set(order)) != len(near) or len(near) != len(centres):
            raise ValueError(f"{role}: unmatched window openings")
        centres = centres[order]
        groups = [groups[i] for i in order]
    data, points, uv = [], [], []
    for tag, (centre, p) in enumerate(zip(centres, groups)):
        a, b, c = p[:3]
        normal = songstructures._unit(np.cross(b-a, c-a))
        data.append(np.r_[centre, normal].round(5).tolist())
        # Keep the projection inside the reveal. With read-only depth the additive
        # pass cannot fight the glass, even when both depths round to one value.
        points.append(p+.006*normal)
        xy = p[:, [0 if abs(normal[2]) > abs(normal[0]) else 2, 1]]
        # One integer U tile per room with a gutter against interpolation roundoff.
        uv.append([tag+.02, -.02]+.96*(xy-xy.min(axis=0))/np.ptp(xy, axis=0)*[1., -1.])
    # Deduplicate the centre of each fan before exporting the small shared template.
    vertices, indices = np.unique(np.column_stack((np.concatenate(points), np.concatenate(uv))),
                                  axis=0, return_inverse=True)
    mesh, = obj_to_kn5.mesh_nodes("nocol_rooms_"+role, 0, True, vertices[:, :3], vertices[:, 3:],
                                  indices.reshape(-1, 3))
    mesh.cast_shadows = 0
    return data, mesh


def _templates(rows, world):
    """The glass triangles of the house roles used by these placements, with those of the matching distant walls."""
    from track import songamalfi, songbairros, songhalongkit, songmorocco

    if world in ("halong", "amalfi"):
        kit = songhalongkit.KIT if world == "halong" else songamalfi.KIT
        models = {k: v for k, v in kit.models().items() if k.startswith(kit.homes) and "glass" in v}
        for role in sorted({r[0] for r in rows}.intersection(models)):
            for name in (role, role+"lod"):
                p, _, _, faces = models[name]["glass"]
                yield name, p[faces].astype(float)
        return
    if world == "favelas":
        models = songstructures._parts("favelas") | songbairros.groups()
    else:
        medina = songstructures._parts("medina")
        models = {k: v for k, v in medina.items() if k in songmorocco.HOUSES or k.startswith("adobe") or k == "kasbah"}
    for role in sorted({r[0] for r in rows}.intersection(models)):
        for name in (role, role+"lod"):
            if name in models:
                v, f = models[name]
                yield name, v["pos"][_panes(name, v, f, world == "favelas")].astype(float)


def _files(rows, world):
    """Night pass metadata and KN5 bytes for a town, independent of the number of placements."""
    root = kn5.Node(1, "rooms", 1, matrix=tuple(np.eye(4).ravel()))
    rooms = {}
    for role, part in _templates(rows, world):
        ref = rooms.get(role.removesuffix("lod"))
        rooms[role], node = _windows(role, part, ref)
        root.children.append(node)
    if not rooms:
        return {}
    # Hidden source meshes are drawn only by render.mesh. No second photo atlas.
    material = songalpine._material("window_pass", "")
    material.maps = []
    return {"map2lap_rooms.json": json.dumps(rooms, allow_nan=False, separators=(",", ":")).encode(),
            "map2lap_rooms.kn5": b"".join(kn5.header_bytes([], [material])+kn5.node_bytes(root))}


def write(ext, rows, world="morocco"):
    """Install the window templates and their shared Lua module next to the building library."""
    files = _files(rows, world)
    if files:
        files["map2lap_rooms.lua"] = Path(__file__).with_name("map2lap_rooms.lua").read_bytes()
    for name, data in files.items():
        (ext/name).write_bytes(data)


def refresh(ext, changed):
    """Refresh the shared script on Play and rebuild missing night assets. The module is required by the existing town script."""
    for world in ("morocco", "favelas", "halong", "amalfi"):
        path = ext/f"map2lap_{world}.json"
        if not path.is_file() or not (ext/f"map2lap_{world}.kn5").is_file():
            continue
        if not all((ext/("map2lap_rooms."+suffix)).is_file() for suffix in ("kn5", "json")):
            data = json.loads(path.read_bytes() or b"[]")
            # The coast keeps its sea level, bounds and other scene settings beside the placements.
            rows = data.get("rows") if isinstance(data, dict) else data
            if not rows or len(rows[0]) < 13:
                return
            for name, data in _files(rows, world).items():
                changed[ext/name] = data
            if ext/"map2lap_rooms.json" not in changed:
                return
        module = ext/"map2lap_rooms.lua"
        data = Path(__file__).with_name(module.name).read_bytes()
        if not module.is_file() or module.read_bytes() != data:
            changed[module] = data
        return
