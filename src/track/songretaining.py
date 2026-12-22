"""Visible retaining faces under the outer edge of song roads. The drivable rim stays untouched."""

import numpy as np

from track import obj_to_kn5


def _foot(top, grid):
    """Lowest corner of every terrain triangle crossed by each span of top. Pure.

    Values at the endpoints alone miss a dip midway along a diagonal. Let both ends of each span
    reach below every cell it traverses. The last half metre buries the joint on a rough bank.
    """
    x, z, y = grid[:3]
    i, j = (np.clip(np.searchsorted(axis, points), 1, len(axis)-1) for axis, points in ((x, top[:, 0]), (z, top[:, 2])))
    a, b = np.minimum(i[:-1], i[1:])-1, np.minimum(j[:-1], j[1:])-1
    u, v = np.maximum(i[:-1], i[1:])-a, np.maximum(j[:-1], j[1:])-b
    low = np.full(len(a), np.inf)
    for dz in range(v.max()+1):
        for dx in range(u.max()+1):
            at = (u >= dx) & (v >= dz)
            low[at] = np.minimum(low[at], y[b[at]+dz, a[at]+dx])
    return np.minimum(np.r_[low[0], low], np.r_[low, low[-1]])-.5


def _pilasters(name, top, base, along, drop, sign, slot, repeat):
    """Tapered supporting ribs on exposed walls over a storey high. Keep the lower footpath clear. Pure."""
    # A rib every two bays of masonry. The narrow end projects 14 cm, the foot at most 35 cm.
    stations = np.arange(6., along[-1]-1., 12.)
    stations = stations[np.interp(stations, along, drop) > 3.]
    if not len(stations):
        return []
    p = np.column_stack([np.interp(stations, along, c) for c in top.T])
    i = np.clip(np.searchsorted(along, stations), 1, len(top)-1)
    tangent = sign*(top[i]-top[i-1])
    tangent[:, 1] = 0.
    tangent /= np.maximum(1e-8, np.linalg.norm(tangent, axis=1))[:, None]
    out = np.cross([0., 1., 0.], -tangent)
    # End the cap below the lip even on a grade. Each cheek returns into the wall.
    levels = np.stack((p[:, 1]-.28, np.minimum(base[i], base[i-1])), axis=1)
    corners = np.array([[-.38, -.12], [-.38, .14], [.38, .14], [.38, -.12]])
    lower = np.array([[-.55, -.12], [-.55, .35], [.55, .35], [.55, -.12]])
    offset = np.stack((corners, lower), axis=1)
    pos = (p[:, None, None] + offset[None, :, :, :1]*tangent[:, None, None]
           + offset[None, :, :, 1:]*out[:, None, None])
    pos[:, :, :, 1] = levels[:, None, :]
    # Three upright cheeks, then the small exposed cap. A separate UV chart on the cap.
    posts = pos.reshape(-1, 8, 3)
    points = np.concatenate((posts, posts[:, ::2]), axis=1)
    uv = np.empty((*points.shape[:2], 2))
    uv[:, :8, 0] = np.repeat([0., .35, 1.28, 1.63], 2)
    uv[:, :8, 1] = -posts[:, :, 1]
    uv[:, 8:] = corners
    triangles = np.array([[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6], [5, 7, 6],
                          [8, 9, 10], [10, 11, 8]])
    tri = (12*np.arange(len(points))[:, None, None]+triangles).reshape(-1, 3)
    return obj_to_kn5.mesh_nodes(name+"_buttress", slot, False, points.reshape(-1, 3), uv.reshape(-1, 2)/repeat, tri)


def wall(name, top, sign, grid, slot, repeat, spans=None):
    """Join top to the finished terrain on side sign. UVs follow horizontal metres and world height. Pure.

    spans: rows of top that a bridge carries, where the wall leaves a gap."""
    along = np.r_[0., np.linalg.norm(np.diff(top[:, ::2], axis=0), axis=1).cumsum()]
    base = np.minimum(top[:, 1]-.35, _foot(top, grid))
    points = np.repeat(top, 2, axis=0)
    points[1::2, 1] = base
    uv = np.column_stack((along.repeat(2), -points[:, 1]))/repeat
    faces = (2*np.arange(len(top)-1)[:, None, None]+[[0, 1, 2], [1, 3, 2]])
    if spans is not None:
        faces = faces[~(spans[:-1] & spans[1:])]
        base = np.where(spans, top[:, 1]-.35, base)
    faces = faces.reshape(-1, 3)
    nodes = obj_to_kn5.mesh_nodes(name, slot, True, points, uv, faces if sign > 0 else faces[:, ::-1])
    if (top[:, 1]-base).max() > 3.:
        from track import songalpinefarm
        drop = top[:, 1]-songalpinefarm.height(*grid[:3], top[:, 0], top[:, 2])
        if spans is not None:
            drop = np.where(spans, 0., drop)
        nodes += _pilasters(name, top, base, along, drop, sign, slot, repeat)
    return nodes


def _courses(size, t):
    """Triangles along the section rows. Collapse a straight row to a single edge on both sides. Pure."""
    row = np.arange(len(size)*len(t)).reshape(len(size), len(t))
    straight = size == 0.
    row[straight] = row[straight, :1]+(t > .5)*(len(t)-1)
    a, b = row[:-1], row[1:]
    first = np.stack((a[:, :-1], a[:, 1:], b[:, :-1]), axis=-1)
    second = np.stack((a[:, 1:], b[:, 1:], b[:, :-1]), axis=-1)
    triangles = np.stack((first, second), axis=2).reshape(-1, 3)
    a, b, c = triangles.T
    return triangles[(a != b) & (b != c)]


def rock(name, top, out, room, sign, grid, slot, rng):
    """Close a bench down to the ground with fluted, vertically textured rock. Return its meshes and cross sections.

    top is the exact outer lip. room is the remaining width on this side of the bisector between roads.
    """
    base = np.minimum(top[:, 1]-.35, _foot(top, grid))
    along = np.r_[0., np.linalg.norm(np.diff(top[:, ::2], axis=0), axis=1).cumsum()]
    # The start and finish of a lap share a row, including the two adjacent ground cells.
    closed = np.array_equal(top[0], top[-1])
    if closed:
        base[[0, -1]] = min(base[0], base[-1])
    drop = top[:, 1]-base
    # Erode high faces into broad flutes with smaller joint lines. Keep their toes directly under
    # the lip so the buried seam still follows exactly the cells measured by _foot.
    a, b, c = rng.uniform(0., 2.*np.pi, 3)
    t = np.array([0., .05, .18, .34, .53, .59, .83, 1.])
    height = top[:, 1:2]-drop[:, None]*t
    vein = along[:, None]+.38*np.sin(.4*height+b)
    ribs = .5+.26*np.cos(1.05*vein+a)+.15*np.sin(.44*vein+.3*height+c)+.09*np.cos(2.4*vein)
    # A two-metre buttress on open slopes shrinks to the available gap at a return.
    size = np.minimum(np.clip((drop-1.6)*.32, 0., 2.3), room)
    if closed:
        size[[0, -1]] = min(size[0], size[-1])
        ribs[-1] = ribs[0]
    bulge = (ribs*size[:, None])*[0., .41, .83, .67, .93, .61, .85, 0.]
    section = top[:, None]+out[:, None]*bulge[:, :, None]
    section[:, :, 1] = height

    faces = _courses(size, t)
    points = section.reshape(-1, 3)
    # One repeat per 16 m in both directions. A single road-width ledge still reads from the lower road.
    u = along/16.
    if closed:
        u *= max(1, round(u[-1]))/u[-1]
    uv = np.column_stack((u.repeat(len(t)), points[:, 1]/16.))
    nodes = obj_to_kn5.mesh_nodes(name, slot, True, points, uv, faces if sign > 0 else faces[:, ::-1])
    return nodes, section
