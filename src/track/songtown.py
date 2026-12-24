"""Street scenery common to daylight songs. Model fronts face local -Z, heights are in metres."""

import io

import numpy as np
from PIL import Image

from track import kn5, obj_to_kn5, songalpine, songalpinepit, songplaces, songstructures

UP = np.array([0.0, 1.0, 0.0])


def basis(look):
    """Horizontal axes, columns expressed as AC vectors for a model whose front is -Z. Pure."""
    outside = songstructures._unit(look * [1.0, 0.0, 1.0])
    return np.stack((np.cross(UP, outside), UP, outside))


def put(rows, role, foot, frame, scale=1.0):
    """Append one rigid pose. The last three vectors include the scale in metres per model metre."""
    rows.append([role, *np.round(np.r_[foot, (frame * scale).ravel()], 5).tolist()])


def near(mask, distance, reach):
    """mask with every row that lies within reach metres of a set one. Pure."""
    at = distance[mask]
    if len(at) < 2:
        return abs(distance-at[0]) <= reach if len(at) else mask.copy()
    k = np.searchsorted(at, distance).clip(1, len(at)-1)
    return np.minimum(abs(at[k]-distance), abs(at[k-1]-distance)) <= reach


def piece(rows, role, a, b, sign, right, length=None):
    """Place a straight model facing the road. Fit its local X axis to the chord if given the model length."""
    side = songstructures._unit(b-a)
    out = sign*right*[1., 0., 1.]
    out = songstructures._unit(out-(out @ side)*side)
    if np.cross(UP, out) @ side < 0:
        side = -side
    across = side if length is None else side*(np.linalg.norm(b-a)/length)
    put(rows, role, .5*(a+b), np.stack((across, np.cross(out, side), out)))


SHORT, LONG = 4., 8.   # Metres of rail per model. The long one cuts about 9 cm off a bend of 90 m radius.


def panels(line, kinds, curve, circuit, *, long_only=None, short_only=None, join=False):
    """Yield start row, model length and endpoints along a collision line. Pure.

    Zero kinds are openings. Where adjacent kinds can join on one panel (Touge), a short panel may
    straddle that change. Never bridge a pit, a tunnel or an opening left for scenery.
    """
    along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]
    end = along[-1]

    def at(s):
        return np.array([np.interp(s, along, c) for c in line.T])

    s = 0.
    while s < end:
        i, k, j = np.searchsorted(along, [s, min(s+SHORT, end), min(s+LONG, end)])
        kind = kinds[i]
        start = max(0, i-1)
        short, full = kinds[start:k+1], slice(start, j+1)
        same = (kinds[full] == kind).all()
        if not kind or not (short.all() if join else (short == kind).all()) or kind == long_only and not same:
            s += 1.
            continue
        long = kind == long_only or (kind != short_only and s+LONG <= end and same and curve[full].max() < 1/90.)
        length = LONG if long else SHORT
        if not circuit and s+length > end:
            break
        stop = min(s+length, end)
        # On a lap, leave at least half a model for the final joint instead of a sliver at the start line.
        half = (LONG if kind == long_only else SHORT)/2
        if circuit and 0 < end-stop < half and (kinds[start:] == kind).all():
            stop = end-half
        yield i, length, at(s), at(stop)
        s = stop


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
    data = [r + [lod[r[0]]] if r[0] in lod else r for r in rows]
    songplaces.write(ext, world, images, paint, root, data)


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
