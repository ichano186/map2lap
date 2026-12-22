"""The fine racing surface between the song's guide rows. All lengths are in metres."""
import numpy as np

from track import kn5, obj_to_kn5, songbuild


# A wheel crossing a twisted 10 m deck sees diagonals only 62.5 cm wide.
# The two long edges stay on the original chords shared with the shoulders.
STRIPS = 16
PITCH = .25
FINE_PITCH = .10
# A percentage point of grade or cross slope per 10 m. Grade alone leaves the
# surface planar. This catches vertical radii below 1 km and quick bank reversals.
SLOPE_RATE = .001


def _spans(rows, step, closed):
    """Subdivision count of each source span, including the grid and braking area. Pure."""
    centre, side = rows[:, 1], rows[:, 2]-rows[:, 1]
    cross = side[:, 1]/np.linalg.norm(side[:, [0, 2]], axis=1)
    dh = np.diff(centre[:, 1])
    grade = dh/step
    fine = abs(np.diff(cross)) >= SLOPE_RATE*step
    bend = abs(np.diff(grade)) >= SLOPE_RATE*.5*(step[1:]+step[:-1])
    # Subdivide both approaches to a crest or dip, including very gentle summits.
    bend |= grade[1:]*grade[:-1] < 0
    fine[1:] |= bend
    fine[:-1] |= bend
    if closed and (abs(grade[0]-grade[-1]) >= SLOPE_RATE*.5*(step[0]+step[-1]) or grade[0]*grade[-1] < 0):
        fine[0] = fine[-1] = True
    # A two-metre chord can be a few ulps longer after rotating it onto the plan.
    return np.maximum(1, np.ceil(np.hypot(step, dh)/np.where(fine, FINE_PITCH, PITCH)-1e-8).astype(int))


def _tangents(rows, step, closed):
    """Derivatives in horizontal metres through non-uniform guide rows. Pure."""
    slope = np.diff(rows, axis=0)/step[:, None, None]
    result = np.empty_like(rows)
    result[0], result[-1] = slope[0], slope[-1]
    left = step[:-1, None, None]
    right = step[1:, None, None]
    result[1:-1] = (slope[:-1]*right+slope[1:]*left)/(left+right)
    if closed:
        result[0] = result[-1] = (slope[-1]*step[0]+slope[0]*step[-1])/(step[0]+step[-1])
    return result


def _across(rows, strips):
    """Interpolate the two halves of each row, keeping the centre exactly. Pure."""
    t = np.linspace(0., 1., strips+1)[None, :, None]
    values = rows[:, :1]*(1-t)+rows[:, 2:]*t
    values[:, strips//2] = rows[:, 1]
    return values


def _grid(rows, atlas, strips):
    """Banked rows and texture coordinates with consistently upward triangles. Pure."""
    width = strips+1
    starts = np.arange(len(rows)-1, dtype=np.int32)[:, None]*width+np.arange(strips, dtype=np.int32)
    faces = starts[..., None]+np.array([0, 1, width, 1, width+1, width], dtype=np.int32)
    return rows.reshape(-1, 3), atlas.reshape(-1, 2), faces.reshape(-1, 3)


def live_grid(vertices, uv):
    """The fixed launch pad matches the eight strips and two-metre pitch in map2lap_live.lua. Pure."""
    return _grid(_across(vertices.reshape(-1, 3, 3), 8), _across(uv.reshape(-1, 3, 2), 8), 8)


class Deck:
    """Sparse song rows with a separate physical mesh, sampled one KN5 patch at a time."""

    def __init__(self, vertices, uv, *, atlas_width=None, inset=None):
        self.rows = np.asarray(vertices, float).reshape(-1, 3, 3)
        self.atlas = uv.reshape(-1, 3, 2)
        self.atlas_width = atlas_width
        self.inset = inset
        centre = self.rows[:, 1]
        self.step = np.linalg.norm(np.diff(centre[:, [0, 2]], axis=0), axis=1)
        self.closed = np.array_equal(self.rows[0], self.rows[-1])
        self.tangent = _tangents(self.rows, self.step, self.closed)
        self.guide = np.r_[0, _spans(self.rows, self.step, self.closed).cumsum()]

    def _points(self, i, t):
        """Hermite interpolation through the original rows, with fixed shoulder chords. Pure."""
        a, b = self.rows[i], self.rows[i+1]
        chord = a*(1-t)+b*t
        # Splitting a straight chord alone would leave the full vertical kink at every guide.
        length = self.step[i, None, None]
        delta = b-a
        lift = (1-t)*(length*self.tangent[i]-delta)+t*(delta-length*self.tangent[i+1])
        points = _across(chord+t*(1-t)*lift, STRIPS)
        points[:, 0], points[:, -1] = chord[:, 0], chord[:, 2]
        return points

    def _texture(self, i, t, points):
        """Carry the lane divider along the bank, including direct two-lane merges. Pure."""
        tex = _across(self.atlas[i]*(1-t)+self.atlas[i+1]*t, STRIPS)
        if self.atlas_width:
            # Rim chords shorten a wide deck slightly mid-bend. Project the U distance
            # about the authored divider to keep the lane pitch in metres on both sides.
            span = points[:, -1]-points[:, 0]
            unit = span/np.linalg.norm(span, axis=1, keepdims=True)
            metres = np.einsum("ijk,ik->ij", points-points[:, STRIPS//2, None], unit)
            tex[:, :, 0] = tex[:, STRIPS//2, 0, None]+metres/self.atlas_width
        uv = tex.reshape(-1, 2)
        return self.inset(uv) if self.inset else uv

    def sample(self, first=0, last=None):
        """Sample an inclusive range of physical rows, including the final guide once. Pure."""
        row = np.arange(first, (self.guide[-1] if last is None else last)+1)
        i = np.searchsorted(self.guide[1:], row)
        t = ((row-self.guide[i])/(self.guide[i+1]-self.guide[i]))[:, None, None]
        points = self._points(i, t)
        return _grid(points, self._texture(i, t, points), STRIPS)


def _vertices(points, uv, faces):
    """Area-weighted normals and the lane atlas tangent of a rectangular road patch. Pure."""
    normals = np.zeros_like(points)
    weights = obj_to_kn5.face_normals(points, faces)
    for k in range(3):
        np.add.at(normals, faces[:, k], weights)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    v = np.empty(len(points), kn5.VERTEX)
    v["pos"], v["normal"] = points, normals
    v["uv"] = uv*[1., -1.]
    v["tangent"] = obj_to_kn5.tangents(points, uv, faces, normals)
    return v


def _lap_seam(deck):
    """Lighting from both sides of the lap joint, leaving the V wrap intact. Pure."""
    width = STRIPS+1
    end = deck.guide[-1]
    p, uv, _ = deck.sample(end-1, end)
    q, tex, _ = deck.sample(0, 1)
    uv[:width, 1] += tex[:width, 1]-uv[width:, 1]
    points = np.vstack((p[:width], q)).reshape(3, width, 3)
    atlas = np.vstack((uv[:width], tex))
    return _vertices(*_grid(points, atlas, STRIPS))[width:2*width]


def _node(deck, a, b, name, material, seam):
    """Pack complete physical rows a to b, sampling one neighbouring span for lighting. Pure."""
    width = STRIPS+1
    last = deck.guide[-1]
    lo, hi = max(0, a-1), min(last, b+1)
    points, uv, faces = deck.sample(lo, hi)
    offset = (a-lo)*width
    v = _vertices(points, uv, faces)[offset:(b+1-lo)*width]
    if seam is not None:
        for field in ("normal", "tangent"):
            if a == 0:
                v[field][:width] = seam[field]
            if b == last:
                v[field][-width:] = seam[field]
    indices = (faces[2*STRIPS*(a-lo):2*STRIPS*(b-lo)]-offset).astype(np.uint16).ravel()
    p = v["pos"]
    centre = (p.min(axis=0)+p.max(axis=0))*.5
    return kn5.Node(2, name, 1, cast_shadows=1, visible=1, transparent=0, vertices=v,
                    indices=indices, material=material, layer=0, lod_in=0., lod_out=0.,
                    bs_center=tuple(centre), bs_radius=float(np.linalg.norm(p-centre, axis=1).max()),
                    renderable=1)


def mesh_nodes(deck, materials=None):
    """Pack the dense road, with an optional material per original guide interval."""
    changes = [] if materials is None else np.flatnonzero(np.diff(materials))+1
    cuts = [0, *changes, len(deck.guide)-1]
    # Shared vertices let the triangle count outgrow AC's collision budget.
    # Each span has two faces per strip and shares one row with the next mesh.
    span = min(obj_to_kn5.MAX_VERTS//(STRIPS+1)-1, kn5.MAX_COLLISION_FACES//(2*STRIPS))
    result = []
    seam = _lap_seam(deck) if deck.closed else None
    for start, end in zip(cuts, cuts[1:]):
        mat = 0 if materials is None else int(materials[start])
        for a in range(deck.guide[start], deck.guide[end], span):
            songbuild.checkpoint()
            b = min(a+span, deck.guide[end])
            name = "1ROAD_deck_music" + (f"_{len(result)}" if result else "")
            result.append(_node(deck, a, b, name, mat, seam))
    return result
