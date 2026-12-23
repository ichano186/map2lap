"""What stands along the Grand Prix track: guardrails, catch fences, concrete blocks and tyre stacks, metre boards, corner
numbers, hoardings, marshals' cabins and grandstands.

tools/data/music/build_grandprix.py models all of it. Each model lies once in map2lap_grandprix.kn5, and
map2lap_grandprix.lua places it near the camera, with a plain copy ("far") further away. The collision line is the front
of every barrier. Behind it things face the road with their local -Z. All dimensions in metres."""
import json

import numpy as np

from track import kn5, songbuild, songgpkit, songgprunoff, songorbit, songpit, songplaces, songscenery, songstructures, songtougesites, songtown

UP = songtown.UP
SHORT, LONG = 4., 8.
# A long piece may leave a bent line by this much. A bumper follows the collision line, not the model.
BOW = .05
# The shortest run of one kind of barrier: every change needs an end piece in reality.
RUN = 24.
RAIL, FENCE, TYRES, WALL = "rail", "fence", "tyres", "wall"
# A barrier this near a fast road gets a fence, for the marshals and the cars on the other side.
NEAR = 7.
# Tyre stacks stand where a car arrives with too much speed left: behind this much gravel, before corners that cost this much.
BED, HARD = 12., 80/3.6
# Along the pit straight concrete stands instead of steel, from the last garage to well past the line.
STRAIGHT = (-150., 230.)
# The garages' building closes the right side. No barrier stands inside it.
BUILDING = songpit.GARAGE_END+6.
# Metres before the turn-in. The first board needs a longer view down the road.
BOARDS, FIRST, VIEW = (150, 100, 50), 200, 300.
BOARD_OUT, LONGEST = 2.6, 16        # Beside the shoulder, clear of a wheel on the grass; numbers painted on the sheet.
STANDS = {"grandstand": (25., 18.5), "bleachers": (17., 11.), "marshal": (3.4, 4.2)}     # Half the front, depth.
ALONG = 52.                         # From one stand on the pit straight to the next.
CRESTS = 4                          # Corners that get an open stand.
BANK_LIMIT = 9.                     # Highest cut or fill for a stand.


def hard(corner):
    """Whether drivers brake hard for this corner. Pure."""
    return corner.approach-corner.slowest > HARD


def _within(pit, stations, start, end):
    """Whether stations lie between two deck metres, across a lap's seam. Pure."""
    if not pit.circuit:
        return (stations >= start) & (stations <= end)
    length = pit.deck.distance[-1]
    return (stations-start) % length <= end-start


# ---------------------------------------------------------------- barriers

def _merged(distance, kind):
    """kind with every run shorter than RUN joined to the one before it. Pure."""
    kind = kind.copy()
    start = 0
    for stop in [*np.flatnonzero(np.diff(kind))+1, len(kind)]:
        if start and distance[min(stop, len(kind)-1)]-distance[start] < RUN:
            kind[start:stop] = kind[start-1]
        start = stop
    return kind


KINDS = (RAIL, FENCE, TYRES, WALL)


def kinds(pit, runoff, sites, sign):
    """Index into KINDS per deck row on side sign. Pure."""
    d, side = pit.deck.distance, int(sign > 0)
    width, depth = runoff.width[:, side], np.ptp(runoff.trap[:, side], axis=1)
    fast = songgprunoff.speeds(d, songtougesites.bends(pit)) > 50.
    kind = np.where((width <= NEAR) & fast, 1, 0)
    for site in sites:
        if site.sign == sign and site.role != "marshal":
            kind[_within(pit, d, site.station-site.half-14., site.station+site.half+14.)] = 1
    for corner in runoff.corners:
        if hard(corner) and corner.inside != sign:
            kind[_within(pit, d, corner.start, corner.end+90.) & (depth > BED)] = 2
    offset = pit.offset(d)
    if sign < 0:
        kind[(offset > STRAIGHT[0]) & (offset < STRAIGHT[1])] = 3
    return _merged(d, kind)


def _piece(role, a, b, sign, right):
    """A straight model between two points of the collision line, its front to the road. Pure."""
    side = songstructures._unit(b-a)
    out = sign*right*[1., 0., 1.]
    out = songstructures._unit(out-(out @ side)*side)
    if np.cross(UP, out) @ side < 0:
        side = -side
    rows = []
    songtown.put(rows, role, .5*(a+b), np.stack((side, np.cross(out, side), out)))
    return rows[0]


def edges(pit, left, right, runoff, sites):
    """The barriers of both sides, end to end on the collision lines. Pure."""
    deck, rows = pit.deck, []
    for sign, line in ((-1, left), (1, right)):
        kind = kinds(pit, runoff, sites, sign)
        free = np.ones(len(line), bool) if sign < 0 else abs(pit.offset(deck.distance)) > BUILDING
        along = np.r_[0., np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]
        # Where the barrier turns back sharply its points can coincide.
        keep = np.r_[True, np.diff(along) > 1e-6]
        along, course = along[keep], line[keep]
        source = np.flatnonzero(keep)

        def at(s):
            return np.stack([np.interp(s, along, c) for c in course.T], axis=-1)
        s, count = 0., 0
        while s < along[-1]-.5:
            i, j = source[np.searchsorted(along, [s, min(s+LONG, along[-1]-1e-6)])]
            if not free[i]:
                s += 1.
                continue
            a, b = at(s), at(min(s+LONG, along[-1]))
            t = np.linspace(0., 1., 9)[:, None]
            straight = np.linalg.norm(at(s+t[:, 0]*LONG)-(a+t*(b-a)), axis=1).max() < BOW
            span = slice(max(0, i-1), j+1)
            long = s+LONG <= along[-1]+1e-6 and free[span].all() and np.ptp(kind[span]) == 0 and straight
            role, step = KINDS[kind[i]], LONG if long else SHORT
            if long and role == WALL and count % 3:
                # Every third block stays bare, as walls do between two contracts.
                role += f"ad{(count*5+int(sign > 0)) % 8}"
            elif long:
                role += "long"
            count += 1
            # The last piece of a line overlaps the one before it.
            s = min(s, along[-1]-step)
            rows.append(_piece(role, at(s), at(s+step), sign, deck.right[i]))
            s += step
    return rows


# ---------------------------------------------------------------- stands

def _site(pit, sides, sign, station, role):
    """A level place for role behind the barrier, moved out until its whole front is clear of a bent line. Pure."""
    half, depth = STANDS[role]
    foot, frame, grade = songtougesites.pose(pit, sides, sign, station)
    line = sides[int(sign > 0)]
    near = line[_within(pit, pit.deck.distance, station-2.5*half, station+2.5*half)]-foot
    u, v = near @ frame[0], near @ frame[2]
    bow = max(0., v[abs(u) < half+1.].max(initial=0.))
    return songtougesites.Site(role, float(station), sign, foot+bow*frame[2], frame, grade, half, depth), bow


def choose(pit, sides, runoff, ground, behind, seed):
    """Places of all stands and marshals' cabins on the raw ground. Pure.

    ground(px, pz): its height. behind(px, pz): metres to the nearest barrier, negative on the track's side, so that no
    stand lies on another leg of the road."""
    deck = pit.deck
    length = deck.distance[-1]
    result = []

    def fits(site, bow):
        if any(s.sign == site.sign and abs((s.station-site.station+length/2) % length-length/2) < s.half+site.half+3. for s in result):
            return False
        u, v = (g.ravel() for g in np.meshgrid(np.linspace(-site.half, site.half, 9), np.linspace(2.5, site.depth+2., 5)))
        points = site.foot+u[:, None]*site.frame[0]+v[:, None]*site.frame[2]
        if bow > 4. or behind(points[:, 0], points[:, 2]).min() < 1.:
            return False
        step = ground(points[:, 0], points[:, 2])-site.foot[1]-u*site.grade
        return abs(step).max() < (BANK_LIMIT if site.role != "marshal" else 3.)

    def attempt(role, sign, stations):
        for station in stations:
            if pit.circuit:
                station %= length
            half = STANDS[role][0]
            if half+4. < station < length-half-4.:
                found = _site(pit, sides, sign, station, role)
                if fits(*found):
                    result.append(found[0])
                    return True
        return False
    # The main stand faces the garages. A lap's seam lies in the middle of them.
    for k in (0, 1, -1, 2):
        attempt("grandstand", -1, [pit.origin+(k+.5)*ALONG+s for s in (0., -4., 4.)])
    order = sorted((c for c in runoff.corners if hard(c)), key=lambda c: c.slowest-c.approach)
    taken = 0
    for corner in order:
        if taken == CRESTS:
            break
        # Spectators sit outside the corner, where cars brake and turn in, or on its exit.
        taken += attempt("bleachers", -corner.inside, [corner.start+s for s in (-20., -45., 5., -70., 25.)]+[corner.end+s for s in (30., 60.)])
    for corner in runoff.corners:
        attempt("marshal", corner.inside, [.5*(corner.start+corner.end)+s for s in (0., 12., -12.)]) or \
            attempt("marshal", -corner.inside, [corner.start-s for s in (60., 80., 110.)])
    return result


def _stand_rows(sites):
    rows = []
    for site in sites:
        songtown.put(rows, site.role, site.foot, site.frame)
    return rows


# ---------------------------------------------------------------- boards

def boards(pit, sides, runoff):
    """The braking boards before every hard corner, on its outside, turned to the driver. Pure."""
    deck, rows = pit.deck, []
    length = deck.distance[-1]
    corners = runoff.corners
    for k, corner in enumerate(corners):
        if not hard(corner):
            continue
        before = corners[k-1].end-(length if pit.circuit and k == 0 else 0.) if k or pit.circuit else -np.inf
        sign = -corner.inside
        for metres in BOARDS+((FIRST,) if corner.start-before > VIEW else ()):
            station = corner.start-metres
            # None inside the corner before, where nobody can read it yet.
            if station < before+10.:
                continue
            if pit.circuit:
                station %= length
            elif station < 5.:
                continue
            # The pit's access roads leave no room beside the road.
            at = -1 if sign > 0 and pit.width(station) > 0. else sign
            row = int(np.clip(np.searchsorted(deck.distance, station), 0, len(deck.distance)-1))
            out = min(BOARD_OUT, runoff.width[row, int(at > 0)]-.9)
            centre, right, _ = deck.frame(np.asarray(float(station)))
            edge = np.array([np.interp(station, deck.distance, c) for c in songscenery.runoff_edge(pit, at).T])
            forward = songstructures._unit(np.cross(UP, right))
            across = songstructures._unit(at*right*[1., 0., 1.])
            # Its face looks back down the road and a little towards its middle.
            look = songstructures._unit(forward+.12*across)
            songtown.put(rows, f"b{metres}", edge+out*across, np.stack((np.cross(UP, look), UP, look)))
    return rows


def roadside(pit, sides, runoff, sites, seed):
    """Corner numbers and hoardings behind the barriers. Pure."""
    rows, d = [], pit.deck.distance
    length = d[-1]
    rng = songorbit._random(seed, "grandprix/roadside")
    kind = {sign: kinds(pit, runoff, sites, sign) for sign in (-1, 1)}

    def free(sign, station, half):
        if not half < station < length-half or sign > 0 and pit.width(station) > 0.:
            return False
        return not any(s.sign == sign and abs(s.station-station) < s.half+half+1. for s in sites)

    def place(role, sign, station, out):
        foot, frame, _ = songtougesites.pose(pit, sides, sign, station)
        songtown.put(rows, role, foot+out*frame[2], frame)
    for k, corner in enumerate(runoff.corners[:LONGEST]):
        station = corner.start % length if pit.circuit else corner.start
        row = min(len(d)-1, int(np.searchsorted(d, station)))
        for sign in (-corner.inside, corner.inside):
            if free(sign, station, 1.):
                place(f"c{k+1}", sign, station, 1.2 if KINDS[kind[sign][row]] == TYRES else 0.)
                break
    # Groups of hoardings, one contract each, where the guardrail runs straight.
    curve = abs(songtougesites.bends(pit))
    for sign in (-1, 1):
        station = 60.
        while station < length-60.:
            advert, count = int(rng.integers(8)), int(rng.integers(2, 5))
            for _ in range(count):
                rows_ = (d > station-6.) & (d < station+6.)
                if free(sign, station, 5.) and (kind[sign][rows_] == 0).all() and curve[rows_].max() < 1/400.:
                    place(f"ad{advert}", sign, station, 0.)
                station += 8.6
            station += rng.uniform(70., 190.)
    return rows


# ---------------------------------------------------------------- files

def library(ext, rows):
    """Write every placed model once, with its plain copy, and the rows (model, foot, side, up, look)."""
    kit, root = songgpkit.pieces("grandprix"), kn5.Node(1, "grandprix", 1, matrix=tuple(np.eye(4).ravel()))
    shop = songgpkit.Shop("grandprix", 0)
    for role in sorted({row[0] for row in rows}):
        songbuild.checkpoint()
        for name in (role, role+"far"):
            for key, (points, normals, uv, faces) in kit[name].items():
                root.children += songgpkit.mesh(f"nocol_gp_{name}_{key}", shop.get(key), key, points, uv, faces, normals)
    kn5.write(ext/"map2lap_grandprix.kn5", list(shop.images.items()), shop.materials, root)
    (ext/"map2lap_grandprix.json").write_text(json.dumps(rows, allow_nan=False, separators=(",", ":")))
    songplaces.install(ext)


def build(ext, pit, left, right, plan, seed):
    """Write the library with everything beside the road. Return a line for the build log."""
    runoff, sites = plan["runoff"], plan.get("sites", ())
    barriers = edges(pit, left, right, runoff, sites)
    songbuild.checkpoint()
    signs = boards(pit, (left, right), runoff)
    rows = barriers+signs+_stand_rows(sites)+roadside(pit, (left, right), runoff, sites, seed)
    library(ext, rows)
    count = {role: sum(s.role == role for s in sites) for role in STANDS}
    return (f"Roadside: {len(barriers)} barriers, {len(signs)} metre boards, {count['grandstand']} grandstands, "
            f"{count['bleachers']} open stands, {count['marshal']} marshal posts")
