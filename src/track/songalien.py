"""Alien colonies and open passages over the full banked racing apron."""
import io

import numpy as np
from PIL import Image

from track import songlandscape, songorbit, songscenery, songstructures

# Entry, repeating assembly, optional socket. The Blender wall lines are at ±20 m.
PASSAGES = (("reef", "medusa", "tendrils"), ("skull", "ribs", "horns"), ("relic", "obelisk", "halo"))
FOSSIL = PASSAGES[1]
# Light trapped in porous fossil bone. The gills and spores on the same atlas emit much more.
BONE_LIGHT = (.94, 1., 1.15)
RADIUS = 20.
# The outer bell reaches 15 m. Allow another quarter for the trailing filaments.
SHOAL_RADIUS = 19.


def passages(runs, seed):
    """Blender roles, stations, height factors and yaw for the clear intervals in metres. Pure."""
    rng = songorbit._random(seed, "passages")
    drift = songorbit._random(seed, "shoals")
    previous = None
    bag = []
    for start, end in runs:
        if not bag:
            bag = list(rng.permutation(len(PASSAGES)))
            if bag[-1] == previous:
                bag.reverse()
        previous = bag.pop()
        gate, body, extra = PASSAGES[previous]
        # Room for a dozen metres of sculpted depth and a clear view of the next silhouette.
        count = max(2, round((end-start)/rng.uniform(34., 52.)))
        pitch = (end-start)/count
        for i in range(count+1):
            at = start+i*pitch
            if 0 < i < count:
                at += pitch*rng.uniform(-.17, .17)
            height = rng.uniform(.91, 1.24)
            role = gate if i == 0 else body
            # Turn loose shoals within the gap between arches. The fixed fittings
            # keep their sockets aligned with the two edges of the road.
            yaw = drift.uniform(-.48, .48)+(i%2)*np.pi if role == "medusa" else 0.
            yield role, at, height, yaw
            # Horns and tendrils attach only to the head and the flowering arch.
            # The floating rings fit the gaps between obelisks as well.
            if (i == 0 or extra == "halo") and rng.random() < .68:
                yield extra, at, height, 0.


def sites(runs, seed, length):
    """Passage modules and free shoals with side, metres beyond the wall and lift. Pure."""
    rng = songorbit._random(seed, "drift")
    side = rng.choice([-1, 1])

    def bank(at, yaw, side):
        size = rng.uniform(.72, 1.32)
        # Keep a full bell span between the wall and the group centre. Scatter
        # farther up the bank as well, so successive groups do not trace the rail.
        offset = rng.uniform(SHOAL_RADIUS*size+4., 78.)
        lift = rng.uniform(4., 30.)
        return "medusa", at, size, yaw, side, offset, lift

    ends = dict(runs)
    overhead = None
    for role, at, height, yaw in passages(runs, seed):
        if role == "reef":
            # At most one close flyover in a reef, leaving the view ahead open.
            end = ends[at]
            overhead = rng.uniform(at, end) if end-at > 180. else None
        if role == "medusa":
            if overhead is None or at < overhead:
                yield bank(at, yaw, side)
                if rng.random() < .72:
                    side = -side
                continue
            overhead = None
        yield role, at, height, yaw, 0, 0., 0.

    # Looser groups between passages. Leave the start and finish approaches
    # free and bound the extra geometry on long tracks.
    blocks = min(24, int(length/480.))
    for block in range(blocks):
        at = (block+rng.uniform(.22, .78))*length/blocks
        if 200. < at < length-200. and not any(a-80. < at < b+80. for a, b in runs):
            yield bank(at, rng.uniform(-np.pi, np.pi), rng.choice([-1, 1]))


def _above_bank(deck, edges, terrain, station, side, offset, lift, local):
    """Stand the shoal upright above the highest bank cell or neighbouring road under its reach. Pure."""
    mid, right, _ = deck.frame(np.asarray(station))
    rim = np.interp(station, deck.distance, edges[:, int(side > 0)])
    across = songstructures._unit(right*[1., 0., 1.])
    origin = mid+side*(right*rim+across*offset)
    # Allow for bell contraction and the sweep of the longest filaments.
    radius = np.hypot(local[:, 0], local[:, 2]).max()*1.2
    if terrain is not None:
        x, z, y = terrain
        a, b = np.searchsorted(x, origin[0]+np.array([-radius, radius]))
        c, d = np.searchsorted(z, origin[2]+np.array([-radius, radius]))
        origin[1] = max(origin[1], y[c-1:d+1, a-1:b+1].max())
    delta = deck.centre-origin
    near = delta[:, 0]**2+delta[:, 2]**2 < (radius+edges.max())**2
    if near.any():
        crest = deck.centre[near, 1]+abs(deck.right[near, 1])*edges[near].max(axis=1)
        origin[1] = max(origin[1], crest.max())
    origin[1] += lift
    up = np.array([0., 1., 0.])
    return origin+local @ np.stack((across, up, np.cross(across, up)))


def crossings(deck, layout, edges, seed, material, *, bone=None, terrain=None, pit=None):
    """Fit sockets to both actual wall lines and float loose shoals above the surrounding hills."""
    stations, spans = layout
    runs = [(stations[a], stations[b]) for a, b in spans]
    nodes = []
    for i, (role, station, height, yaw, side, offset, lift) in enumerate(sites(runs, seed, deck.distance[-1])):
        if side and pit is not None and abs(pit.offset(station)) < pit.access_end+35.:
            continue
        verts, faces = songstructures._parts("mycelium")[role]
        x, y, z = verts["pos"].astype(float).T
        if yaw:
            c, s = np.cos(yaw), np.sin(yaw)
            x, z = c*x+s*z, c*z-s*x
        if side:
            points = _above_bank(deck, edges, terrain, station, side, offset, lift,
                                 np.column_stack((x, y, z))*height)
        else:
            at = station-z
            mid, right, up = deck.frame(at)
            left, outer = (np.interp(at, deck.distance, edge) for edge in edges.T)
            # Keep the skull and its eye sockets centred between asymmetric banks.
            across = (outer-left)*.5+x*(outer+left)/(2*RADIUS)
            points = mid+right*across[:, None]+up*(height*y[:, None])
        slot = bone if role in FOSSIL and bone is not None else material
        nodes += songlandscape.instances(f"alien_{role}_{i}", slot, points[None], verts["uv"], faces)
    return nodes


def _mycelium(x, z, y, clearance, seed):
    """Raise violet hummocks in y and trace luminous hyphae over the basin and both banks."""
    rng = songorbit._random(seed, "mycelium")
    shape = (2048, 2048)

    def noise(size):
        return songlandscape.resize(rng.standard_normal((size, size), dtype="f"), shape)

    # Smooth growth mounds taper to zero behind the pit and outside its adjoining grid cells.
    margin = max(60., 45.+np.hypot(x[1]-x[0], z[1]-z[0]))
    weight = np.clip((clearance-margin)/145., 0., 1.)
    clumps = noise(26)+.45*noise(49)
    y += weight**2*(3.-2.*weight)*21.*np.exp(-songlandscape.resize(clumps, y.shape)**2)
    dz, dx = np.gradient(y, z, x)
    shade = songlandscape.resize(.51+songlandscape.sidelight(dx, dz, .23, -.29), shape)
    grain = noise(364)+.48*rng.standard_normal(shape, dtype="f")
    streak = noise(98)+.24*grain
    shade = shade+.13*clumps+.065*streak+.04*grain
    # Fine threads gather into brighter strands. Keep these out of the racing runoff.
    strands = abs(clumps+.17*streak)
    growth = songlandscape.resize(np.clip((clearance-35.)/46., 0., 1.), shape)
    light = (.93*np.exp(-29.*strands)+.38*np.exp(-5.*strands))*growth
    # Broad patches of turquoise and amber follow the finer filaments.
    warm = np.clip(.5+noise(13)+.18*streak, 0., 1.)
    shade += .07*np.sin(21*clumps+streak)*growth
    palette = np.array([[14, 8, 33], [34, 18, 60], [65, 31, 99], [111, 53, 141], [174, 84, 175]])
    pixels = np.empty((*shape, 3), dtype="uint8")
    for channel, ramp in enumerate(palette.T):
        base = np.interp(shade, np.linspace(0., 1., len(ramp)), ramp)
        cool, hot = (25, 173, 180)[channel], (226, 95, 14)[channel]
        pixels[:, :, channel] = np.clip(base+light*(cool+(hot-cool)*warm), 0., 255.)
    stream = io.BytesIO()
    Image.fromarray(pixels).save(stream, "JPEG", quality=92)
    return stream.getvalue()


def landscape(x, z, y, clearance, seed, material):
    """Sculpt y and return the violet ground, luminous Blender assemblies and two textures."""
    materials = [songscenery._light_material("music_alien_soil", (.58, .54, .71), "music_hyphae.jpg", lit=True),
                 songscenery._light_material("music_alien_gills", (1.3, 1.4, 1.5), "music_gills.png", lit=True),
                 songscenery._light_material("music_alien_fossil", BONE_LIGHT, "music_gills.png", lit=True)]
    images = [("music_hyphae.jpg", _mycelium(x, z, y, clearance, seed)),
              songstructures.diffuse_texture("mycelium", "canopy", "music_gills.png")]
    rng = songorbit._random(seed, "groves")
    nodes = []
    # Reserve most of the triangle budget for the understory. Long sight lines
    # through breaks in the tallest colonies reveal the skyline across the lap.
    for role, count, low, high, size in (("canopy", 38, 125., 385., 2.65), ("bell", 39, 81., 185., 2.04),
                                         ("crook", 31, 94., 198., 2.13), ("chalice", 38, 74., 130., 1.46),
                                         ("frond", 62, 55., 93., 1.46), ("lantern", 142, 55., 82., 1.72),
                                         ("nursery", 140, 55., 105., 1.86), ("spire", 84, 76., 164., 1.93)):
        nodes += songlandscape.scatter(x, z, y, clearance, rng, "mycelium", role, material+1,
                                       count, low, high, size, world="alien")
    return materials, images, nodes


def shelves(section, out, room, grid, label, material, rng):
    """Grow small colonies from exposed rock, rooted part way down an actual wall section."""
    from track import songtijuca

    top = section[:, 0]
    drop = top[:, 1]-songtijuca.height(grid, top[:, 0], top[:, 2])
    # Stay a lamp's length clear of both the lip and the foot. The buried skirt is not a habitat.
    usable = np.flatnonzero((drop > 2.6) & (room > .48))
    if not len(usable):
        return []
    parts = songstructures._parts("mycelium")
    groups = {"shelf": [], "veil": []}
    # Clusters leave the main rock face visible. Bound the total on a very long mountain pass.
    for i in rng.choice(usable, min(64, (len(usable)+3)//4), replace=False):
        curtain = drop[i] > 5.6 and rng.random() < .47
        root = rng.uniform(1., drop[i]-(4.4 if curtain else 1.4))
        for j in range(1+int(rng.random() < .58)):
            d = root-j*rng.uniform(.8, 1.4)
            if d < .66:
                continue
            y = top[i, 1]-d
            p = np.array([np.interp(-y, -section[i, :, 1], coord) for coord in section[i].T])
            # The back is inside the face and the outer rim stays on this road's side.
            across = np.cross([0., 1., 0.], out[i])
            space = room[i]-np.dot(p-top[i], out[i])
            role = "veil" if curtain and not j else "shelf"
            local = parts[role][0]["pos"]
            scale = min(rng.uniform(.72, 1.57)*(.68 if j else 1.), space/.9, d/.66)
            if scale < .48:
                continue
            height = min(rng.uniform(.85, 1.2)*scale, (drop[i]-d-.45)/-local[:, 1].min())
            basis = np.stack((across, [0., 1., 0.], out[i]))
            groups[role].append(p+(local*[scale, height, scale]+[j*.57, 0., -.08]) @ basis)
    nodes = []
    for role, rows in groups.items():
        if rows:
            verts, faces = parts[role]
            nodes += songlandscape.instances(f"alien_{role}_{label}", material, np.asarray(rows), verts["uv"], faces)
    return nodes


def verge(pit, rim, out, room, grid, label, material, rng):
    """Plant short runs between the rail and distant groves, away from the pits and neighbouring road."""
    from track import songtijuca

    parts = songstructures._parts("mycelium")
    roles = ("nursery", "spire", "frond", "lantern")
    groups = {role: [] for role in roles}
    d = pit.deck.distance
    # Leave view corridors between clumps. On a long pass cap the number of clumps per side.
    spacing = max(83., d[-1]/66.)
    for start in np.arange(22., d[-1]-26., spacing):
        at = start+rng.uniform(0., .52*spacing)
        for j in range(rng.integers(2, 5)):
            i = np.searchsorted(d, at)
            at += rng.uniform(4.5, 10.5)
            if i >= len(d)-1 or abs(pit.offset(d[i])) < pit.access_end+16.:
                continue
            role = str(rng.choice(roles, p=(.44, .14, .2, .22)))
            v = parts[role][0]
            a, b, c = v["pos"].T
            size = rng.uniform(.58, 1.16)
            radius = np.hypot(a, c).max()*size
            lo, hi = np.searchsorted(d, d[i]+np.array([-radius-2., radius+2.]))
            # A full footprint with a narrow strip clear for barrier fittings.
            offset = radius+rng.uniform(1.7, 9.5)
            if room[lo:hi].min() < offset+radius+1.:
                continue
            p = rim[i]+offset*out[i]
            p[1] = songtijuca.height(grid, p[0], p[2])
            angle = rng.uniform(0., 2.*np.pi)
            u, w = size*np.cos(angle), size*np.sin(angle)
            local = np.stack((a*u-c*w, b*size*rng.uniform(.85, 1.28), a*w+c*u), axis=1)
            groups[role].append(p+local)
    nodes = []
    for role, plants in groups.items():
        if plants:
            v, f = parts[role]
            points = np.asarray(plants, dtype="f")
            songlandscape.embed(points, v["uv"][:, 1] > .99, *grid)
            nodes += songlandscape.instances(f"alien_verge_{label}_{role}", material, points, v["uv"], f)
    return nodes
