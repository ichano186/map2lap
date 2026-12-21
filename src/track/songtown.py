"""Street scenery common to daylight songs. Model fronts face local -Z, heights are in metres."""

import io
import json

import numpy as np
from PIL import Image

from track import kn5, obj_to_kn5, songalpine, songalpinepit, songstructures

UP = np.array([0.0, 1.0, 0.0])


def basis(look):
    """Horizontal axes, columns expressed as AC vectors for a model whose front is -Z. Pure."""
    outside = songstructures._unit(look * [1.0, 0.0, 1.0])
    return np.stack((np.cross(UP, outside), UP, outside))


def put(rows, role, foot, frame, scale=1.0):
    """Append one rigid pose. The last three vectors include the scale in metres per model metre."""
    rows.append([role, *np.round(np.r_[foot, (frame * scale).ravel()], 5).tolist()])


def library(ext, world, rows, sheets, *, groups=None, distances=None):
    """Write used Blender modules once, with optional grouped meshes and detail distances for street instances.

    sheets are (asset, atlas) pairs. The CSP script loads each unique role by mesh name, including any parts
    split by the KN5 vertex limit. Both levels share the original pose and atlas.
    """
    root = kn5.Node(1, world, 1, matrix=tuple(np.eye(4).ravel()))
    paint, images = [], []
    needed = {r[0] for r in rows}
    lod = {}
    for asset, texture in sheets:
        parts = songstructures._parts(asset)
        original = next(iter(parts))
        if groups and asset in groups:
            parts = parts | groups[asset]
        roles = needed.intersection(parts)
        if not roles:
            continue
        if distances:
            for role in sorted(roles):
                if role + "lod" in parts:
                    lod[role] = distances[asset]
                    roles.add(role + "lod")
        images.append(songstructures.diffuse_texture(asset, original, texture))
        paint.append(songalpine._material(world + "_" + asset, texture))
        for role in sorted(roles):
            v, f = parts[role]
            root.children += songalpinepit._mesh(
                f"nocol_{world}_{role}_model", len(paint) - 1, v["pos"], v["uv"] * [1, -1], f, v["normal"]
            )
        needed.difference_update(roles)
    if needed:
        raise ValueError(f"Unknown {world} models {sorted(needed)}")
    kn5.write(ext / f"map2lap_{world}.kn5", images, paint, root)
    data = [r + [lod[r[0]]] if r[0] in lod else r for r in rows]
    (ext / f"map2lap_{world}.json").write_text(json.dumps(data, allow_nan=False, separators=(",", ":")))


def sign(world, role, caption, title, centre, axes, width, ground, materials, textures):
    """Paint the two lines on the timing arch. Width is the half-width at the face of the frame."""
    label = f"{world}_{role}.jpg"
    board = songalpinepit._board_image([(caption, 0.46), (title, 0.23)], (1792, 332), ground)
    textures.append((label, board))
    paint = songalpine._material(world + "_" + role, label)
    paint.props.append(("ksEmissive", 0., (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)))
    materials.append(paint)
    corners = np.array([[-width, 6.6, 1.08], [width, 6.6, 1.08], [width, 8.3, 1.08], [-width, 8.3, 1.08]])
    return obj_to_kn5.mesh_nodes(
        f"nocol_{world}_sign_{role}",
        len(materials) - 1,
        True,
        centre + corners @ axes,
        np.array([[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]]),
        np.array([[0, 1, 2], [0, 2, 3]]),
    )


def signals(world, centre, axes, span, materials, textures):
    """The six lenses in the gantry housing, each driven separately by AC."""
    stream = io.BytesIO()
    Image.new("RGB", (4, 4), (73, 8, 7)).save(stream, "PNG")
    label = f"{world}_signal.png"
    textures.append((label, stream.getvalue()))
    nodes = []
    t = np.linspace(0.0, 2 * np.pi, 24, endpoint=False)
    radius = min(0.265, 0.031 * span)
    faces = np.array([[0, i, i + 1] for i in range(1, len(t) - 1)])
    for k in range(6):
        props = songalpinepit._props(ksEmissive=(0.0, 0.0, 0.0))
        materials.append(
            kn5.Material(f"{world}_lens_{k}", "ksPerPixel", 0, 0, 0, props, [("txDiffuse", 0, label)])
        )
        ring = np.column_stack(
            ((k - 2.5) * 0.078 * span + radius * np.cos(t), 6.12 + radius * np.sin(t), 0 * t + 0.75)
        )
        nodes += obj_to_kn5.mesh_nodes(
            f"KS_START_LIGHT_{k}", len(materials) - 1, True, centre + ring @ axes, ring[:, :2], faces
        )
    return nodes
