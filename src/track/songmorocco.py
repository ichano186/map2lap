"""Morocco song tracks. The old town follows the wide passages in the tunnel plan.

The light, collision and the gate geometry live in the main KN5. CSP streams the houses and souk from one
library, in AC axes with the fronts facing -Z. The hill villages and TreeFX share the final carved terrain.
"""

import io
from dataclasses import dataclass
import zlib

import numpy as np
from PIL import Image

from scenery import lamps
from track import (
    kn5,
    obj_to_kn5,
    songalpine,
    songalpinefarm,
    songalpinepit,
    songatlas,
    songbuild,
    songdesign,
    songjet,
    songlamps,
    songlandscape,
    songmasonry,
    songorbit,
    songpit,
    songpresets,
    songrails,
    songretaining,
    songrooms,
    songscenery,
    songstructures,
    songtown,
    songwear,
)

CONFIG = (
    songatlas.CONFIG
    + lamps.config(["morocco_lantern"], colour="1, 0.53, 0.19", range_m=19, spot=146)
    + songlamps.GATES + songlamps.workshop_config("morocco")
    + """
[INCLUDE: common/materials_track.ini]

[Material_Water]
Materials = morocco_water
Type = SEA
UseRecommendedTextures = 1
"""
)
UP = songtown.UP
_TOWN = songdesign.WORLDS["morocco"]["song"]
WARM, COOL = tuple(_TOWN["warm"]), tuple(_TOWN["cool"])
HOUSES = tuple(dict.fromkeys(WARM + COOL))
STALLS = tuple(_TOWN["stalls"])
# The plaster and the zellij are neighbouring cells in the packed Blender sheet.
SHEET = "morocco_medina.jpg"
GLASS = "morocco_lantern"

# Index counts and checksums of the generated KN5 geometry with panes over continuous walls.
# Each track includes a different subset of the kit. Identify each original mesh separately so
# upgrading one window on Play never replaces a hand-edited neighbour or regenerates the town.
OLD_WINDOWS = {
    "adobe0": (7656, 0x1cf2b71d), "adobe1": (7836, 0x0969c054), "adobe2": (6798, 0xb0b69f4c),
    "adobe3": (7446, 0x381cc606), "almond": (3354, 0x37369367), "azure": (8088, 0xa3f8e3d2),
    "blue": (5082, 0x54cfa0a4), "citrus": (11538, 0x596b8cf9), "dar": (8088, 0x3af2de5f),
    "fondouk": (12624, 0x411bbd52), "indigo": (7434, 0xbcf85d6e), "kasbah": (4734, 0xc112e3b9),
    "mint": (7638, 0xdebf559f), "ochre": (3672, 0x3457b53a), "peach": (7020, 0x6e98c6d8),
    "riad": (7908, 0x5739dec2), "rif": (12144, 0x248e52c4), "rose": (7842, 0x32a303b4),
    "saffron": (4284, 0x973be4f1),
}


def refresh_windows(path):
    """Rebuild only the original overlapping windows in a Morocco scenery library. Return new bytes or None."""
    known = {f"nocol_morocco_{role}_model": (role, n, checksum) for role, (n, checksum) in OLD_WINDOWS.items()}
    # Current builds need only a header scan, skipping the large meshes and both textures.
    meshes = kn5.scan(path)["meshes"]
    if not any(m["name"] in known and m["indices"] == known[m["name"]][1] for m in meshes):
        return None
    scene = kn5.read(path)
    if scene["root"].name != "morocco" or scene["end"] != scene["size"] or scene["extra"] != 0:
        return None
    images = [(key, data) for key, active, data in scene["textures"] if active]
    if len(images) != len(scene["textures"]) or songstructures.diffuse_texture("medina", "rose", SHEET) not in images:
        return None
    changed = False
    for node in scene["root"].children:
        if node.name not in known or node.cls != 2 or scene["materials"][node.material].name != "morocco_medina":
            continue
        role, count, checksum = known[node.name]
        if len(node.indices) != count or zlib.crc32(node.indices, zlib.crc32(node.vertices)) != checksum:
            continue
        v, f = songstructures._parts("medina")[role]
        new, = songalpinepit._mesh(node.name, node.material, v["pos"], v["uv"] * [1, -1], f, v["normal"])
        node.vertices, node.indices = new.vertices, new.indices
        node.bs_center, node.bs_radius = new.bs_center, new.bs_radius
        changed = True
    if changed:
        return b"".join(kn5.header_bytes(images, scene["materials"]) + kn5.node_bytes(scene["root"]))
    return None


def quarters(pit, layout):
    """Metres on the deck covered by medinas. Grow out from a portal pair, leaving a stretch of open sky. Pure."""
    stations, spans = layout
    # Keep one arch and the shoulder transition beyond the pit or runout. The extra 800 m of Route
    # is the traffic approach, behind the grid, and must not consume the first town.
    low = pit.origin + pit.access_end + 65.0
    high = pit.deck.distance[-1] - (pit.access_end + 65.0 if pit.circuit else songpit.RUNOUT + 55.0)
    if high - low < 100.0:
        return []
    # About 20 seconds at 115 km/h inside a normal town. On very short songs leave a view of the valley.
    length = min(720.0, max(230.0, 0.39 * (high - low)), high - low)
    zones = []
    for a, b in spans:
        if stations[b] <= low or stations[a] >= high:
            continue
        start = np.clip((stations[a] + stations[b] - length) / 2, low, high - length)
        if not zones or start >= zones[-1][1] + 720.0:
            zones.append((float(start), float(start + length)))
    if not zones:
        zones.append((low, low + length))
    # Tight roads can have no long straight for a tunnel. Houses can still line the outer bends.
    if high - zones[-1][1] > 1700.0:
        zones.append((high - length, high))
    return zones


def runoff(pit, field, zones):
    """Narrow the gravel to a two-metre verge in town, easing into the existing limits over 55 m. Pure."""
    d = pit.deck.distance
    cap = np.full_like(d, songscenery.FIELD)
    for a, b in zones:
        gap = np.maximum(a - d, d - b)
        cap = np.minimum(cap, 2.0 + 10.0 * songalpine._smooth(gap / 55.0))
    result = np.minimum(cap[:, None], np.broadcast_to(field, (len(d), 2)))
    # Bring the collision line just inside the timing piers. Keep the pit apron at full width.
    gate = abs(pit.offset(d) - songalpinepit.START_AHEAD)
    result[:, 0] = np.minimum(result[:, 0], 2.0 + 10.0 * songalpine._smooth((gate - 6.0) / 60.0))
    if not pit.circuit:
        finish = abs(d - (d[-1] - songpit.RUNOUT))
        result = np.minimum(result, 2.0 + 10.0 * songalpine._smooth((finish[:, None] - 6.0) / 60.0))
    return result


@dataclass
class Bay:
    """A sheltered inlet with a sandy lip between the headlands. Centre and axes are horizontal XZ."""

    centre: np.ndarray
    along: np.ndarray
    out: np.ndarray
    level: float
    open_sea: bool = False

    def radius(self, x, z):
        """Elliptical radius of a world point about the moorings. Pure."""
        dx, dz = x - self.centre[0], z - self.centre[1]
        along = dx * self.along[0] + dz * self.along[1]
        offshore = dx * self.out[0] + dz * self.out[1]
        if self.open_sea:
            # Beyond the mouth the headlands diverge to the horizon.
            return np.hypot(
                along / (345.0 + np.maximum(offshore, 0.0) * 0.65), np.minimum(offshore, 0.0) / 215.0
            )
        return np.hypot(along / 345.0, offshore / 215.0)

    def wet(self, x, z):
        """Footprints inside the beach at high tide. Pure."""
        return self.radius(x, z) < 1.0

    def __call__(self, x, z, y, clearance):
        """Cut the cove before cliff baking. The water mesh ends below a dry ring even on a downhill route."""
        r = self.radius(x, z[:, None])
        shore = r + 0.033 * np.sin(x / 47.0) + 0.025 * np.cos(z[:, None] / 28.0)
        bed = self.level + np.clip((shore - 0.88) * 43.0, -12.0, 6.0)
        mix = songalpine._smooth((1.76 - r) / 0.73) * songalpine._smooth((clearance - 40.0) / 12.0)
        y += (bed - y) * mix

    def water(self, material):
        """Fan terminating under the beach at radius one. Pure."""
        t = np.linspace(-np.pi, 0.0 if self.open_sea else np.pi, 97)[:, None]
        p = self.centre + 345.0 * np.cos(t) * self.along + 215.0 * np.sin(t) * self.out
        if self.open_sea:
            # Keep the far edge several kilometres away even when the terrain ends close to the camera.
            horizon = self.centre + 4500.0 * self.out
            p = np.vstack((p, horizon + 3270.0 * self.along, horizon - 3270.0 * self.along, p[0]))
        x, z = np.vstack((self.centre, p)).T
        points = np.column_stack((x, np.full_like(x, self.level), z))
        i = np.arange(1, len(x) - 1)
        # Keep the wave front parallel to the beach however the road turns. mesh_nodes negates V.
        uv = (points[:, [0, 2]] - self.centre) @ np.stack((self.along, -self.out)).T / 12.0
        name = "nocol_morocco_bay_open" if self.open_sea else "nocol_morocco_bay"
        return obj_to_kn5.mesh_nodes(name, material, True, points, uv, np.column_stack((0 * i, i + 1, i)))


def harbour(pit, zones):
    """Fit the bay into an open outside bend, favouring the approach to a town. Pure."""
    deck = pit.deck
    # The 600 m apron must contain the entire inlet. Its dry rim and blend clear every road, including returns.
    candidates = np.arange(pit.origin + 290.0, deck.distance[-1] - 290.0, 55.0)
    if not len(candidates):
        return None
    gap = np.full_like(candidates, 500.0)
    for a, b in zones:
        gap = np.minimum(gap, abs(candidates - (a - 220.0)))
        gap[(candidates > a) & (candidates < b)] += 500.0
    road = deck.centre[::3][:, [0, 2]]
    sheltered = None
    for s in candidates[np.argsort(gap, kind="stable")]:
        c, right, _ = deck.frame(s)
        for sign in (1, -1):
            out = sign * songstructures._unit(right[[0, 2]])
            bay = Bay(c[[0, 2]] + 288.0 * out, np.array([out[1], -out[0]]), out, c[1] - 10.0)
            if bay.radius(*road.T).min() <= 1.30:
                continue
            if sheltered is None:
                sheltered = bay
            bay.open_sea = True
            if bay.radius(*road.T).min() > 1.30:
                return bay
            bay.open_sea = False
    return sheltered


def _static(role, poses, material):
    """Batched arch, garage and lamp geometry at (origin, frame) pairs."""
    if not poses:
        return []
    v, f = songstructures._parts("medina")[role]
    p = np.stack([origin + v["pos"] @ frame for origin, frame in poses])
    nodes = songlandscape.instances("morocco_" + role, material, p, v["uv"], f)
    for n in nodes:
        n.cast_shadows = 1
    return nodes


def _ribbon(name, material, a, b, sign, uv):
    """Follow both seams of the pavement or parapet, with the supplied per-row UV pair. Pure."""
    i = 2 * np.arange(len(a) - 1)[:, None, None]
    faces = (i + [[0, 1, 2], [1, 3, 2]]).reshape(-1, 3)
    if name == "paving":
        # Where the taper closes on the coping only one triangle has width. Match KN5 precision.
        open_at = (a.astype(np.float32) != b.astype(np.float32)).any(axis=1)
        faces = faces[np.column_stack((open_at[:-1], open_at[1:])).ravel()]
    p = np.stack((a, b), axis=1).reshape(-1, 3)
    return obj_to_kn5.mesh_nodes(
        "nocol_morocco_" + name, material, True, p, uv.reshape(-1, 2), faces if sign > 0 else faces[:, ::-1]
    )


def pavement(d, zones, room):
    """Market depth from the parapet out to the safe edge of the bench on each side. Pure."""
    width = np.full_like(d, .34)
    for a, b in zones:
        width = np.maximum(width, .34 + 6. * songalpine._smooth((9. - np.maximum(a-d, d-b))/8.))
    # Always keep the narrow coping. A return can take away the rest of the market.
    return np.minimum(width[:, None], np.maximum(.34, np.broadcast_to(room, (len(d), 2))))


def _walk(pit, rim, sign, zones, material, plan, height=.64):
    """A low masonry parapet on the collision line and a raised market pavement behind it. height: of the parapet in
    metres, one number or one per deck row. Pure."""
    d = pit.deck.distance
    out = _horizontal(pit.deck.right * sign)
    top = rim + np.broadcast_to(height, d.shape)[:, None] * UP
    # Plinth under the shopfronts. Between towns there is only a coping on the wall.
    width = pavement(d, zones, plan.get("room", songscenery.FIELD))[:, int(sign > 0)]
    outer = rim + width[:, None] * out + 0.26 * UP
    inner = rim + 0.34 * out + 0.26 * UP

    def strip(name, a, b, u, v, direction):
        uv = np.stack((np.column_stack((d / 3.0, u)), np.column_stack((d / 3.0, v))), axis=1)
        return _ribbon(name, material, a, b, direction, uv)

    ones = np.ones_like(d)
    nodes = strip("parapet", rim - 0.35 * UP, top, 0 * ones, 0.33 * ones, sign)
    nodes += strip("cap", top, top + 0.34 * out, 0 * ones, 0.12 * ones, sign)
    nodes += strip("back", top + 0.34 * out, inner, 0 * ones, 0.13 * ones, sign)
    # Include the first and last coping stations, otherwise the tapered pavement leaves a notch.
    for lo, hi in zones:
        s = slice(max(0, d.searchsorted(lo-9.)-1), d.searchsorted(hi+9.)+1)
        uv = np.stack((np.column_stack((d[s]/3., 0*ones[s])), np.column_stack((d[s]/3., width[s]/3.))), axis=1)
        nodes += _ribbon("paving", material, inner[s], outer[s], sign, uv)
    label = "left" if sign < 0 else "right"
    nodes += songretaining.wall("nocol_morocco_foundation_"+label, outer, sign, plan["terrain"],
                                 plan.get("masonry", material), songmasonry.REPEAT)
    return nodes


def _horizontal(v):
    """Unit vectors with the road bank removed. Pure."""
    return songstructures._unit(v * [1.0, 0.0, 1.0])


def _lamps(poses, material):
    """A separate diffuser under each brass hood, for CSP's night lighting. Pure."""
    if not poses:
        return []
    p = np.array([[-0.23, 3.46, -1.17], [0.23, 3.46, -1.17], [0.23, 3.46, -0.71], [-0.23, 3.46, -0.71]])
    points = np.array([np.vstack((p, p + 0.66 * UP)) @ frame + o for o, frame in poses])
    faces = [[0, 1, 2], [0, 2, 3]]
    for j in range(4):
        k = (j + 1) % 4
        faces.extend([[j, j + 4, k], [k, j + 4, k + 4]])
    return songlandscape.instances("lantern_glass", material, points, np.zeros((8, 2)), np.array(faces))


def fittings(pit, first_material, line_material):
    """Twenty porticos at the far edge of the service lane, sharing Alpine's painted work bays."""
    plain = songpresets.Preset("morocco", "Morocco", False, False, None, None, False)
    _, _, nodes = songpit.fittings(
        pit, first_material, plain, base_material=first_material, line_material=line_material
    )
    nodes += songpit._mouth_lines(pit, line_material)
    wall = next(node for node in nodes if node.name == "1WALL_music_lane_divider")
    wall.renderable = wall.cast_shadows = 0
    nodes += _static("garage", list(songlamps.bays(pit)), first_material)
    lights, heads = songlamps.workshop(pit, "morocco", first_material+1)
    nodes += songrails.divider(pit, first_material+1)
    return [songalpine._material("morocco_garage", SHEET), *lights], [], nodes+heads


class Plots:
    """Road, pit and building clearances in horizontal metres. Nearby returns may be on another level."""

    def __init__(self, pit, sides, plan):
        self.bay = plan.get("coast")
        self.grid = plan["terrain"][:3]
        self.walks = plan.get("room")
        self.rows, self.plots = [], []
        self.occupied = {}
        self.road = {}
        # A two-metre sample pitch along the deck. Check the actual width on each side including pit access.
        for c, l, r in zip(pit.deck.centre, *sides):
            self.road.setdefault(self.cell(c), []).append(
                (c[0], c[2], max(np.linalg.norm(c - l), np.linalg.norm(c - r)))
            )
        self.road = {k: np.asarray(v).T for k, v in self.road.items()}
        # A model looks for its neighbours in the cell of its foot, so the grandstand is in every cell that it touches.
        for x, z, r in plan["stand"].circles() if plan.get("stand") else ():
            for i in range(int((x - r) // 64), int((x + r) // 64) + 1):
                for j in range(int((z - r) // 64), int((z + r) // 64) + 1):
                    self.occupied.setdefault((i, j), []).append((x, z, r))

    @staticmethod
    def cell(p):
        return int(p[0] // 64), int(p[2] // 64)

    def room(self, p, radius):
        """One adjacent bucket reaches past the largest plot and a full-width pit apron. Pure."""
        if self.bay and self.bay.radius(p[0], p[2]) < 1.0 + radius / 215.0:
            return False
        i, j = self.cell(p)
        for u in range(i - 1, i + 2):
            for v in range(j - 1, j + 2):
                k = u, v
                if k in self.road:
                    x, z, r = self.road[k]
                    if np.any((x - p[0]) ** 2 + (z - p[2]) ** 2 < (r + radius + 0.35) ** 2):
                        return False
                for x, z, r in self.occupied.get(k, ()):
                    if (x - p[0]) ** 2 + (z - p[2]) ** 2 < (r + radius) ** 2:
                        return False
        return True

    def house(self, role, p, basis, radius, depth=4.0, scale=1.0, paved=False):
        """Fit a foot below every downhill corner. Reject sites that bury the roof or leave a corner in air."""
        if not self.room(p, radius):
            return False
        offsets = np.array([[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]]) * radius * 0.78
        corners = p + offsets @ basis[[0, 2]]
        h = songalpinefarm.height(*self.grid, corners[:, 0], corners[:, 2])
        if np.ptp(h) > depth * scale + 1.5:
            return False
        q = p.copy()
        # In town the door opens onto the raised pavement, above the ungraded ground behind it.
        q[1] = min(h.min() + depth * scale - 0.45, p[1] if paved else h[4] + 0.16)
        songtown.put(self.rows, role, q, basis, scale)
        plot = q[0], q[2], radius
        self.plots.append(plot)
        self.occupied.setdefault(self.cell(q), []).append(plot)
        return True


def _hill_village(plots, c, frame, rng):
    """Select a visible sandstone bench above the road, then cascade the terraces down from its keep."""
    side, _, out = frame
    x, z, y = plots.grid
    # Prefer the highest buildable bench within sight of the road. Fronts look downhill.
    offsets = np.array([(s, t) for t in range(92, 256, 14) for s in range(-65, 66, 26)])
    sites = c + offsets @ frame[[0, 2]]
    h = songalpinefarm.height(x, z, y, sites[:, 0], sites[:, 2])
    for k in np.argsort(-h):
        p = sites[k]
        if plots.house("kasbah", p, frame, 15.8, depth=9.0):
            break
    else:
        return
    for j in range(-6, 3):
        for i in range(-4, 5):
            if rng.random() < 0.13 + 0.07 * abs(i):
                continue
            q = p + out * (j * 12.0 + rng.uniform(-1.0, 1.0)) + side * (i * 13.0 + 6.0 * (j % 2))
            scale = rng.uniform(0.78, 1.08)
            plots.house("adobe" + str(rng.integers(4)), q, frame, 6.0 * scale, depth=7.95, scale=scale)


def frontages(blue, rng):
    """Keep distinct silhouettes in the nearest 60 m of a market street, about five shop widths."""
    palette = COOL if blue else WARM
    recent = []
    while True:
        candidates = [role for role in palette if role not in recent]
        role = candidates[rng.integers(len(candidates))]
        recent = recent[-4:] + [role]
        yield role


def _market(plots, pit, rim, sign, zone, blue, rng, lamps_out, plants):
    """Fit the street wall, market and small gardens to the outside of the actual banked verge."""
    a, b = zone
    d = pit.deck.distance
    # One place per 11 m frontage, measured along each wall so shops don't bunch up inside bends.
    indices = np.flatnonzero((d > a + 12.0) & (d < b - 12.0))
    if len(indices) < 2:
        return
    walk = rim[indices]
    length = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(walk, axis=0), axis=1))]
    places = np.arange(6.0, length[-1] - 5.0, 11.6)
    styles = frontages(blue, rng)
    style = next(styles)
    for k, s in enumerate(places):
        songbuild.checkpoint()
        i = indices[np.searchsorted(length, s)]
        basis = songtown.basis(sign * pit.deck.right[i])
        side, _, out = basis
        origin = rim[i] + 0.26 * UP
        # A level shop floor meets the pavement at the door. The stands and planters follow its grade.
        tangent = rim[i + 1] - rim[i - 1]
        grade = tangent[1] / max(0.1, abs(tangent @ side)) * np.sign(tangent @ side)
        street = np.stack((side + grade * UP, UP, out))
        if abs(grade) > 0.25:
            continue
        # A stall spans half the frontage. Its back, the canopy and the planters must fit
        # on the raised deck across the plot, including its narrower end on a bend.
        if plots.walks is not None:
            span = indices[length.searchsorted(s-5.7):length.searchsorted(s+5.7)+1]
            free = plots.walks[span, int(sign > 0)].min()
            if free < 6.:
                if free > 1.65 and k % 3 == 0:
                    lamps_out.append((origin + out * 0.8, basis))
                if free > 3.6 and k % 2:
                    songtown.put(plots.rows, "flowers", origin + out * 2.3, street)
                continue
        garden = k % 13 in (6, 7)
        if not garden and plots.house(style, origin + out * 10.4, basis, 5.55, paved=True):
            style = next(styles)
        if k % 3 == 0:
            lamps_out.append((origin + out * 0.8 - 4.1 * street[0], basis))
        if garden:
            if k % 13 == 6 and abs(grade) < 0.045:
                songtown.put(plots.rows, "fountain", origin + out * 3.35, basis, 0.88)
            else:
                plants.append(
                    songatlas.tree(
                        "palm", origin + out * 3.8 - 0.12 * UP, rng.uniform(0.0, 360.0), rng.uniform(10.0, 17.0)
                    )
                )
        elif k % 11 in (2, 3, 4, 5, 6, 9):
            for u in (-2.64, 2.64):
                songtown.put(plots.rows, str(rng.choice(STALLS)), origin + out * 3.77 + u * street[0], street)
        else:
            songtown.put(plots.rows, str(rng.choice(("agave", "flowers"))), origin + out * 2.7, street)
        if k % 9 == 0:
            plots.house("riad", origin + out * 27.0, basis, 6.0)
        else:
            plots.house(str(rng.choice(HOUSES)), origin + out * rng.uniform(23.0, 31.0), basis, 6.0)


def _groves(plots, pit, sides, zones, rng, plants):
    """Alternate dense date and olive groves with exposed sand, leaving views towards the hills and the sea."""
    d = pit.deck.distance
    for sign, rim in zip((-1, 1), sides):
        for i in range(0, len(d), 3):
            s = d[i]
            if s < pit.origin - 145.0 or abs(pit.offset(s)) < pit.access_end and sign == 1:
                continue
            if any(a - 15.0 < s < b + 15.0 for a, b in zones):
                continue
            if (
                plots.bay
                and plots.bay.radius(*rim[i, ::2]) < 1.55
                and (rim[i] - pit.deck.centre[i])[[0, 2]] @ plots.bay.out > 0.0
            ):
                # A line of palms across the near shore would hide every boat at driver height.
                continue
            # One grove several hundred metres long per valley, denser at the entrance to a town.
            grove = (s + sign * 115.0) % 1620.0 < 320.0 or any(15.0 < a - s < 170.0 for a, _ in zones)
            frame = songtown.basis(sign * pit.deck.right[i])
            for t in (4.0, 11.0, 18.0, 26.0, 34.0) if grove else (7.0,):
                if rng.random() > (0.79 if grove else 0.24):
                    continue
                p = rim[i] + frame[2] * (t + rng.uniform(-1.5, 1.5)) + frame[0] * rng.uniform(-2.2, 2.2)
                if not plots.room(p, 2.0):
                    continue
                p[1] = songalpinefarm.height(*plots.grid, p[0], p[2]) - 0.12
                if grove:
                    kind, lo, hi = (
                        ("palm", 12, 18),
                        ("alpine_maple", 6, 10),
                        ("palm_b", 8, 13),
                        ("shrub_flowers", 1, 2),
                    )[rng.integers(4)]
                else:
                    kind, lo, hi = ("alpine_ash", 5, 8) if rng.random() < 0.14 else ("dry_shrub", 0.5, 1.5)
                plants.append(songatlas.tree(kind, p, rng.uniform(0.0, 360.0), rng.uniform(lo, hi)))


def _coast(plots, plan, rng):
    """Anchor brightly coloured fishing boats inside the inlet and plant the whitewashed headlands."""
    bay = plots.bay
    plan["trees"] = [t for t in plan["trees"] if bay.radius(*t["pos"][::2]) > 1.14]
    for i in range(11):
        x, z = bay.centre + bay.along * rng.uniform(-128.0, 128.0) - bay.out * rng.uniform(62.0, 147.0)
        angle = rng.uniform(-np.pi, np.pi)
        songtown.put(
            plots.rows,
            "boat",
            [x, bay.level, z],
            songtown.basis(np.array([np.sin(angle), 0.0, np.cos(angle)])),
            rng.uniform(0.82, 1.3),
        )
    for sign in (-1, 1):
        for j in range(6):
            for i in range(8):
                x, z = bay.centre + bay.along * sign * (272.0 + i * 13.0) - bay.out * (131.0 + j * 14.0)
                if rng.random() < 0.8:
                    role = str(rng.choice(("indigo", "blue", "rif", "azure", "mint", "peach")))
                    plots.house(
                        role,
                        np.array([x, 0.0, z]),
                        songtown.basis(np.array([x - bay.centre[0], 0.0, z - bay.centre[1]])),
                        6.0,
                    )


def _thickets(rows, deck, edge, rim, along, clear, rng):
    """Scatter fans around a few windward pockets, with bare sand between them."""
    width = np.linalg.norm(rim - edge, axis=1)
    # A pocket occupies about one to four car lengths. Offset both the
    # centre and each satellite across the strip to avoid a second lane line.
    centre = rng.uniform(12., 65.)
    while centre < along[-1]:
        songbuild.checkpoint()
        radius = rng.uniform(3., 11.)
        across = rng.uniform(.53, .97)
        woody = rng.random() < .46
        near = []
        for j in range(rng.integers(3, 10)):
            at = centre + (rng.uniform(-radius, radius) if j else 0.)
            i = np.searchsorted(along, at)
            if not 0 < i < len(along)-1 or not clear[i]:
                continue
            if woody and not j:
                role = str(rng.choice(("oleander", "broom")))
                scale = rng.uniform(.68, 1.08)
                # Allow the full 1.21 m crown and room for the bank to change.
                space = 1.3 * scale + .2
            else:
                role = "aloe" if rng.random() < .36 else "shingle"
                scale = rng.uniform(.54, 1.22)
                space = .77 * scale + .1
            small = min(width[i-1:i+2])
            if small < 4.5 or small < 4 * space:
                continue
            # Keep the inner half clear and fit even a narrowing verge at the
            # end of a bend. Interpolate within the usable band, never clamp to a row.
            fraction = rng.uniform(.5 + space/small, 1. - space/small)
            fraction += .38 * (across - fraction) if .5 + space/small < across < 1. - space/small else 0.
            local = (1. - fraction) * edge[i-1:i+2] + fraction * rim[i-1:i+2]
            if any(np.linalg.norm(local[1]-p) < .8*(space+r) for p, r in near):
                continue
            near.append((local[1], space))
            up = songstructures._unit(np.cross(deck.right[i], local[2] - local[0]))
            theta = rng.uniform(0., 2.*np.pi)
            side = np.cos(theta) * deck.right[i] + np.sin(theta) * np.cross(up, deck.right[i])
            frame = np.stack((side, up, np.cross(side, up)))
            songtown.put(rows, role, local[1], frame, scale)
        centre += 2 * radius + rng.uniform(19., 86.)


def roadside(pit, sides, zones, seed):
    """Poses for wall markers and loose stone fans, on the actual bank and grade. Pure."""
    deck = pit.deck
    d = deck.distance
    # Keep both pit mouths, timing gates, raised pavements and town entrances clear.
    clear = abs(pit.offset(d)) > pit.access_end + 12.
    if not pit.circuit:
        clear &= abs(d - (d[-1] - songpit.RUNOUT)) > 12.
    for a, b in zones:
        clear &= (d < a - 12.) | (d > b + 12.)
    bend = songwear.curvature(d, deck.centre, deck.right)
    rows = []
    for sign, rim in zip((-1, 1), sides):
        rng = songorbit._random(seed, "morocco/verge/" + str(sign))
        edge = songscenery.runoff_edge(pit, sign)
        along = np.r_[0., np.cumsum(np.linalg.norm(np.diff(rim, axis=0), axis=1))]
        # Follow the outer wall more closely through a tight bend (under
        # 160 m radius). Break the rhythm on straights independently per side.
        last = -40.
        interval = rng.uniform(38., 74.)
        for i in np.flatnonzero(clear & (along > 3.) & (along < along[-1] - 3.)):
            if not 0 < i < len(d) - 1:
                continue
            turn = sign * bend[i] < -1. / 160.
            if along[i] - last < (20. if turn else interval):
                continue
            last = along[i]
            out = sign * _horizontal(deck.right[i])
            foot = rim[i] + .17 * out + .64 * UP
            if turn:
                forward = _horizontal(deck.centre[i+1] - deck.centre[i-1])
                songtown.put(rows, "turnleft" if sign > 0 else "turnright", foot, songtown.basis(forward + .55 * out))
            else:
                songtown.put(rows, "waystone", foot, songtown.basis(out))
                interval = rng.uniform(38., 74.)

        _thickets(rows, deck, edge, rim, along, clear, rng)
    return rows


def _crossings(pit, sides, zones, material, paint):
    """Stretch the clear span to fit both rims, never putting a pier onto the verge."""
    portals, shades = [], []
    deck = pit.deck
    for a, b in zones:
        for s in (a, b, *np.arange(a + 85.0, b - 45.0, 153.0)):
            i = np.searchsorted(deck.distance, s)
            # Omit roofs wrapping a blind bend. The walls and market continue around it.
            if np.linalg.norm(deck.right[i + 4] - deck.right[i - 4]) > 0.28:
                continue
            across = _horizontal(deck.right[i])
            axis = songtown.basis(np.cross(across, UP))
            opening = max(np.linalg.norm(r[i] - deck.centre[i]) for r in sides)
            gate = s in (a, b)
            axis[0] *= (opening + 1.1) / (8.8 if gate else 9.5)
            (portals if gate else shades).append((deck.centre[i], axis))
    mounts = [(centre, songstructures._unit(axis), 10.83*np.linalg.norm(axis[0])) for centre, axis in portals]
    return (_static("bab", portals, material) + _static("pergola", shades, material)
            + songlamps.gates(mounts, paint, material))


def build(ext, pit, left, right, zones, plan, seed, first_material):
    """Build the permanent streets and write the shared CSP scenery. Retain the completed TreeFX list in plan."""
    sides = left, right
    plots = Plots(pit, sides, plan)
    rng = songorbit._random(seed, "morocco/towns")
    lights, plants = [], []
    if plots.bay:
        _coast(plots, plan, rng)
    for n, zone in enumerate(zones):
        songbuild.checkpoint()
        a, b = zone
        mid = (a + b) / 2.0
        for sign, rim in zip((-1, 1), sides):
            c, rightward, _ = pit.deck.frame(mid)
            frame = songtown.basis(sign * rightward)
            if sign == (-1) ** n:
                for s in (mid, a + 70.0, b - 90.0):
                    point, axis, _ = pit.deck.frame(s)
                    basis = songtown.basis(sign * axis)
                    if plots.house("mosque", point + basis[2] * 52.0, basis, 16.0, depth=6.0):
                        break
            _market(plots, pit, rim, sign, zone, (n + sign) % 3 == 0 or n % 3 == 1, rng, lights, plants)
            _hill_village(plots, c, frame, rng)
    # Isolated hill settlements punctuate the longer desert stretches without lining the road with houses.
    for n, s in enumerate(np.arange(pit.origin + 330.0, pit.deck.distance[-1] - 180.0, 930.0)):
        if any(a - 150.0 < s < b + 150.0 for a, b in zones):
            continue
        c, axis, _ = pit.deck.frame(s)
        _hill_village(plots, c, songtown.basis(axis * (-1) ** (n + 1)), rng)
    _groves(plots, pit, sides, zones, rng, plants)
    songatlas.clear(plan, plots.plots)
    plan["trees"] += plants
    plots.rows.extend(roadside(pit, sides, zones, seed))
    songtown.library(ext, "morocco", plots.rows, [("medina", SHEET), ("souk", "morocco_souk.png")])
    songrooms.write(ext, plots.rows, "morocco")
    masonry = "morocco_masonry.jpg"
    swatch = songalpine.photo("Bricks096", "morocco_stone")[0][1]
    image = np.asarray(Image.open(io.BytesIO(swatch)).convert("RGB"), float)
    stream = io.BytesIO()
    Image.fromarray((image * [1.26, 0.98, 0.79]).clip(0, 255).astype("uint8")).save(stream, "JPEG", quality=92)
    images = [songstructures.diffuse_texture("medina", "bab", SHEET), (masonry, stream.getvalue())]
    paint = [
        songalpine._material("morocco_medina", SHEET),
        songalpine._material("morocco_bricks", masonry),
        songscenery._light_material(GLASS, (1.2, 0.64, 0.19)),
    ]
    nodes = _crossings(pit, sides, zones, first_material, paint)
    for sign, rim in zip((-1, 1), sides):
        nodes += _walk(pit, rim, sign, zones, first_material + 1, plan)
    nodes += _static("lantern", lights, first_material) + _lamps(lights, first_material + 2)
    if plots.bay:
        nodes += plots.bay.water(first_material + len(paint))
        ocean = io.BytesIO()
        Image.new("RGB", (4, 4), (30, 124, 153)).save(ocean, "PNG")
        images.append(("morocco_water.png", ocean.getvalue()))
        paint.append(songalpine._material("morocco_water", "morocco_water.png"))
    return paint, images, nodes


def timing(pit, title, data, materials, textures):
    """Fit the Blender timing arch to the pit divider and suspend the independent AC lamps underneath."""
    songjet.enable_start_lights(data)
    mat = len(materials)
    materials.append(songalpine._material("morocco_timing", SHEET))
    nodes = []
    mounts = []
    gate = songdesign.gate("morocco")
    starts = [("start", gate["start"], pit.station(songalpinepit.START_AHEAD))]
    if not pit.circuit:
        starts.append(("finish", gate["finish"], pit.deck.distance[-1] - songpit.RUNOUT))
    for role, caption, station in starts:
        centre, right, _ = pit.deck.frame(station)
        across = _horizontal(right)
        forward = np.cross(UP, across)
        # Centre the span between the actual supports. The outer plinth stands behind the collision
        # line. On the pit side only the lower shaft narrows to the width of the existing divider.
        half = np.interp(station, pit.deck.distance, pit.deck.width)
        left = half + songscenery.SHOULDER_WIDTH + 2.0 + 1.23
        right = left if role == "finish" else half + songalpinepit.PIT_WALL
        centre = centre + across * ((right - left) * 0.5)
        span = (right + left) * 0.5
        frame = np.stack((-across, UP, forward))
        mounts.append((centre, frame, span))
        v, faces = songstructures._parts("medina")["racegate"]
        p = v["pos"].astype(float)
        # Stretch the central masonry, preserving both tower widths on two- and six-lane layouts.
        p[:, 0] += (span - 10.0) * np.clip(p[:, 0] / 8.6, -1.0, 1.0)
        if role == "start":
            # The divider is 60 cm wide. Keep a metre beyond the edge line free up to
            # the capital at 4.55 m, then flare the cap out to support the gallery.
            pier = (p[:, 0] < 0.0) & (p[:, 1] < 4.7)
            narrow = 0.25 + 0.35 * songalpine._smooth((p[pier, 1] - 2.2) / 2.35)
            p[pier, 0] = -span + (p[pier, 0] + span) * narrow
        nodes += songalpinepit._mesh(
            "nocol_morocco_racegate", mat, centre + p @ frame, v["uv"] * [1, -1], faces, v["normal"] @ frame
        )
        axes = np.stack((across, UP, -forward))
        width = 5.15 * (span - 1.4) / 8.6
        nodes += songtown.sign("morocco", role, caption, title, centre, axes, width, (11, 66, 74), materials, textures)
        if role == "start":
            nodes += songtown.signals("morocco", centre, axes, (span - 1.4) * 10.0 / 8.6, materials, textures)
    return nodes + songlamps.gates(mounts, materials, timing=True)
