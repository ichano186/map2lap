"""Driver chevrons and AC's race spline on the banked rows of a song track."""
import hashlib
import json
import re

import numpy as np

from app import mytracks
from track import airacing, fastlane, songdeck, songscenery

DECK_STRIPS = songdeck.STRIPS


def _straight(a, b):
    """Interpolate the long approach or runout between two deck rows. Pure."""
    length = np.linalg.norm(b[1] - a[1])
    return np.linspace(a, b, int(np.ceil(length / fastlane.SPACING)) + 1)


def _fit(rows, circuit, fixed=None):
    """Minimum-curvature positions on sampled deck rows, centred at fixed stations. Pure."""
    centre = rows[:, 1]
    side = rows[:, 2] - centre
    half = np.linalg.norm(side, axis=1)
    right = side / half[:, None]
    # AC measures side clearances horizontally, even across a steep bank.
    room = half - fastlane.RACING_CLEARANCE
    if fixed is not None:
        # Float32 edge vertices can round asymmetrically far from the origin.
        spans = np.linalg.norm((rows[:, [0, 2]] - centre[:, None])[:, :, fastlane.XZ], axis=2)
        room = (spans.min(axis=1) - fastlane.RACING_CLEARANCE) / np.linalg.norm(right[:, fastlane.XZ], axis=1)
    # One steering knot per four deck rows (about 8 m) resolves the 35 m
    # circuit bends while keeping a long A–B stage affordable to optimise.
    end = len(rows) if circuit else len(rows)-1
    knots = np.linspace(0, end, int(np.ceil(len(rows)/4)) + 1).round().astype(int)
    if circuit:
        knots = knots[:-1]
    else:
        room[[0, -1]] = 0
    limit = room[knots]
    if fixed is not None:
        # Centre the knots that contribute to a pinned row. Clamping only the
        # row itself would put a kink at the grid edge, especially on short grids.
        reach = 4 + 2  # One interpolation interval plus the smoothing kernel's half-width.
        padded = np.pad(fixed, reach, mode="wrap" if circuit else "edge")
        limit[np.convolve(padded, np.ones(2*reach+1), mode="valid")[knots] > 0] = 0
    move = airacing.offsets(centre[knots][:, [0, 2]], right[knots][:, [0, 2]],
                            -limit, limit, circuit)
    # Interpolate a fraction of the available road so a closing lane always retains
    # the same edge clearance. Smooth the knot joins over one steering interval.
    fraction = np.divide(move, room[knots], out=np.zeros_like(move), where=room[knots] > 0)
    fraction = np.interp(np.arange(len(rows)), knots, fraction, period=len(rows) if circuit else None)
    fraction = np.convolve(np.pad(fraction, 2, mode="wrap" if circuit else "edge"),
                           np.array([1, 2, 3, 2, 1])/9, mode="valid")
    offset = room * fraction
    return centre + offset[:, None] * right, right


def _original(model):
    """Check that the generator still owns both the collision geometry and saved route."""
    try:
        files = json.loads((model.parent / mytracks.MUSIC_FILE).read_bytes())["files"]
        for key, path in (("model", model), (fastlane.ROUTE.as_posix(), model.parent / fastlane.ROUTE)):
            with path.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != files[key]:
                    return False
        return True
    except (OSError, ValueError, KeyError, TypeError):
        return False


def _strip_count(parts):
    """Count the connected transverse edges of the first row, even across a mesh split. Pure."""
    # The first triangle of each cell starts on the last cell's right vertex.
    # After the outer edge, the next pair of faces starts a new row on the left.
    head = []
    remaining = 2*DECK_STRIPS
    for pos, indices in parts:
        head.append(pos[indices[:remaining, :2]])
        remaining -= len(head[-1])
        if not remaining:
            break
    edges = np.concatenate(head)[::2]
    breaks = np.flatnonzero(np.any(edges[:-1, 1] != edges[1:, 0], axis=1))
    return int(breaks[0]+1) if len(breaks) else len(edges)


def _deck(meshes):
    """Recover the three reference points of each physical row in face order. Pure."""
    parts = [(pos, indices) for name, (_, pos, _, indices) in meshes.items()
             if re.fullmatch(r"1ROAD_deck_music(?:_\d+)?/\d+", name)]
    total = sum(len(indices) for _, indices in parts)
    if not total:
        return None
    strips = _strip_count(parts)
    pitch = 2*strips
    if strips not in (DECK_STRIPS, 8, 2) or total % pitch:
        return None
    # Gather just six corners per span without expanding millions of faces.
    pos = parts[0][0]
    rows = np.empty((total//pitch+1, 3, pos.shape[1]), pos.dtype)
    ends = np.empty_like(rows[:-1])
    offset = 0
    for pos, indices in parts:
        for dest, col, face, vertex in ((rows, 0, 0, 0), (rows, 1, strips, 0), (rows, 2, pitch-2, 1),
                                        (ends, 0, 0, 2), (ends, 1, strips, 2), (ends, 2, pitch-1, 1)):
            first = (face-offset) % pitch
            start = (offset+first)//pitch
            take = indices[first::pitch, vertex]
            dest[start:start+len(take), col] = pos[take]
        offset += len(indices)
    if np.array_equal(rows[1:-1], ends[:-1]):
        rows[-1] = ends[-1]
        return rows


def _guide_indices(deck, path, circuit):
    """Match saved route positions to ordered physical rows including the two Route extensions. Pure."""
    if len(deck) == len(path)+(0 if circuit else 2):
        return np.arange(len(deck))
    # The shoulders follow the exact source chords. KN5 float rounding adds
    # distance across many short intervals, so restart at each matched guide
    # instead of accumulating centimetres of error over a long song.
    axis = (deck[:, 0, fastlane.XZ].astype(float)+deck[:, 2, fastlane.XZ])*.5
    d = fastlane._distances(axis)
    mid = (d[1:]+d[:-1])*.5
    spans = np.linalg.norm(np.diff(path, axis=0, prepend=axis[:1]), axis=1)
    idx = np.empty(len(path), dtype=np.intp)
    prev = 0
    for j, span in enumerate(spans):
        prev = idx[j] = mid.searchsorted(d[prev]+span)
    if (np.any(np.diff(idx)<=0) or
            np.max(np.linalg.norm(deck[idx, 1][:, fastlane.XZ]-path, axis=1)) > fastlane.GRID_XZ_TOL):
        return None
    return idx if circuit else np.r_[0, idx, len(deck)-1]


def _race_rows(deck, path, grid, circuit):
    """Fit rows, route metres through the finish and pinned grid samples. Pure."""
    metres = fastlane._distances(path)
    if circuit:
        if not np.array_equal(deck[0], deck[-1]):
            return None
        rear, _ = fastlane._project(path, metres, grid[0, [12, 14]])
        return deck[:-1], metres, (metres[:-1] >= rear) | (metres[:-1] == 0)

    # The approach and braking area are each a single guide span. Begin a car
    # length behind the rear grid guide and keep a car length off the end wall.
    start = np.linalg.norm(grid[0, [12, 14]] - path[0]) + fastlane.GRID_RUN_IN
    approach = np.linalg.norm(deck[1, 1] - deck[0, 1])
    runout = np.linalg.norm(deck[-1, 1] - deck[-2, 1])
    if approach < start or runout <= fastlane.GRID_RUN_IN:
        return None
    before = _straight(deck[1] + (deck[0]-deck[1]) * (start/approach), deck[1])
    after = _straight(deck[-2], deck[-1] + (deck[-2]-deck[-1]) * (fastlane.GRID_RUN_IN/runout))
    rows = np.concatenate((before[:-1], deck[1:-1], after[1:]))
    stations = np.r_[np.linspace(-start, 0., len(before))[:-1], metres,
                     metres[-1] + fastlane._distances(after[:, 1][:, fastlane.XZ])[1:]]
    return rows, stations, (stations <= 0.) | (stations >= metres[-1])


def _between_rows(values, circuit):
    """Sample each span including the last, omitting a repeated lap finish. Pure."""
    middle = (values[:-1] + values[1:]) / 2
    if circuit:
        return np.concatenate((values[:1], middle))
    return np.concatenate((values[:1], middle, values[-1:]))


def _inside_panels(deck, guide, path, rows, xyz, metres, circuit):
    """Transfer the fitted offsets to the interior of actual collision panels. Pure."""
    source = fastlane._distances(path)
    if not circuit:
        approach = np.linalg.norm(deck[guide[1], 1]-deck[0, 1])
        runout = np.linalg.norm(deck[-1, 1]-deck[guide[-2], 1])
        source = np.r_[-approach, source, source[-1]+runout]
    stations = np.interp(np.arange(len(deck)), guide, source)
    target = _between_rows(metres, circuit)
    # Even subdivision puts the old midpoint precisely on a new seam. Always
    # take the following cell at a tie so straight grids keep a uniform pitch.
    index = np.searchsorted(stations, target, side="right").clip(1, len(deck)-1)
    middle = slice(1, None if circuit else -1)
    target[middle] = (stations[index[middle]-1]+stations[index[middle]])*.5
    t = ((target-stations[index-1])/(stations[index]-stations[index-1]))[:, None, None]
    sections = deck[index-1]*(1-t)+deck[index]*t
    centre, side = sections[:, 1], (sections[:, 2]-sections[:, 0])*.5
    right = fastlane._unit(side)
    offset = np.sum((xyz-rows[:, 1])*fastlane._unit(rows[:, 2]-rows[:, 0]), axis=1)
    if circuit:
        offset = np.r_[offset, offset[0]]
    lateral = np.interp(target, metres, offset)
    # Allow for a narrowing panel and asymmetry at a curved shoulder.
    spans = np.linalg.norm((sections[:, [0, 2]]-centre[:, None])[:, :, fastlane.XZ], axis=2)
    room = (spans-fastlane.RACING_CLEARANCE)/np.linalg.norm(right[:, fastlane.XZ], axis=1)[:, None]
    lateral = np.clip(lateral, -room[:, 0], room[:, 1])
    placed = centre+right*lateral[:, None]
    widths = np.linalg.norm((sections[:, [0, 2]]-placed[:, None])[:, :, fastlane.XZ], axis=2)
    return placed, right, widths, target


def race_line(model, inputs, circuit):
    """Fit the verified song deck. Fall back to the full collision search on other geometry."""
    path, markers, meshes, mapped, rings, origin, _ = inputs
    grid = fastlane._grid(markers)
    if mapped or rings or origin or not len(grid) or not _original(model):
        return None
    deck = _deck(meshes)
    if deck is None:
        return None
    guide = _guide_indices(deck, path, circuit)
    if guide is None:
        return None
    sampled = _race_rows(deck[guide], path, grid, circuit)
    if sampled is None:
        return None
    rows, metres, fixed = sampled
    xyz, right = _fit(rows, circuit, fixed)
    if airacing.folded(xyz[:, fastlane.XZ], rows[:, 1][:, fastlane.XZ], circuit).any():
        return None
    # AC probes the ground at the spline and 60 cm either side. On a straight
    # grid all three can hit the same triangle seam and crash calculateNormals.
    # Sample inside each span, retaining the timing origin or the two open ends.
    # Interpolate the asphalt clearances with the line, excluding pit mouths.
    if len(guide) != len(deck):
        xyz, right, widths, metres = _inside_panels(deck, guide, path, rows, xyz, metres, circuit)
    else:
        widths = np.linalg.norm((rows[:, [0, 2]] - xyz[:, None])[:, :, fastlane.XZ], axis=2)
        if circuit:
            # Route metres already include the full lap. Close the fitted geometry too.
            xyz, right, widths = (np.concatenate((v, v[:1])) for v in (xyz, right, widths))
        xyz, right, widths, metres = (_between_rows(v, circuit) for v in (xyz, right, widths, metres))
    _, _, forward, left = fastlane._frame(xyz, circuit)
    normal = np.cross(right, forward)
    slope = -np.sum(normal * left, axis=1) / normal[:, 1]
    sections = np.column_stack((widths, slope))
    points, detail = fastlane._records(xyz, metres, None, circuit, checked_sections=sections)
    gates = ("AC_TIME_0", "AC_TIME_1", "AC_TIME_2") if circuit else ("AC_AB_START", "AC_AB_FINISH")
    lap = np.vstack((points["pos"], points["pos"][0])) if circuit else points["pos"]
    for gate in gates:
        if (gate + "_L" not in markers or gate + "_R" not in markers
                or not len(fastlane._gate_crossings(lap[:, fastlane.XZ], markers, gate)[0])):
            return None
    return points, detail, metres


def arrows(deck, circuit, first_material):
    """Visual chevrons grouped by target speed on the fitted song deck. Pure."""
    rows = deck[:-1] if circuit else np.concatenate((_straight(deck[0], deck[1])[:-1], deck[1:-1],
                                                     _straight(deck[-2], deck[-1])[1:]))
    xyz, right = _fit(rows, circuit)
    ds, metres, forward, _ = fastlane._frame(xyz, circuit)
    speed, _, _ = fastlane._speed(fastlane._bend(xyz[:, [0, 2]], circuit), ds, circuit)
    # A four-metre pitch reads as a continuous guide at speed. Leave the first
    # and last half arrow inside the deck, including the implicit circuit seam.
    index = np.searchsorted(metres, np.arange(2., metres[-1]-1., 4.))
    up = fastlane._unit(np.cross(right[index], forward[index]))
    side = fastlane._unit(np.cross(forward[index], up))
    p = xyz[index] + .04 * up
    front = .75 * forward[index]
    # The notch and tip share the centre edge of the two triangles.
    corners = np.stack((p+front, p-front-.58*side, p-.28*forward[index], p-front+.58*side), axis=1)
    # Use one material per 10 km/h so a change of car speed recolours the whole
    # line with a bounded number of CSP calls, even on a long stage.
    targets = np.rint(speed[index]*3.6/10).astype(int)*10
    materials, nodes = [], []
    for target in np.unique(targets):
        name = f"music_ideal_{target}"
        material = first_material + len(materials)
        materials.append(songscenery._light_material(name, (1.6, 1.6, 1.6), lit=True))
        nodes.extend(songscenery._quads("nocol_" + name, material, corners[targets == target]))
    return materials, nodes
