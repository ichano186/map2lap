"""Overhead distribution, service drops and the working street lights on Favelas song tracks."""

import numpy as np

from scenery import lamps
from track import obj_to_kn5, songalpinepit, songbuild, songlandscape, songorbit, songpit, songstructures, songtown


UP = songtown.UP
GLASS = "favelas_glass"
CONFIG = lamps.config([GLASS], colour="1, 0.69, 0.39", range_m=26, spot=153, intensity=5, specular=.6)
# Local height and depth at each of the insulators in beco.glb. The lowest three support the service bundles.
TIES = np.array([[0., y, z] for y, z in ((9.56, -.88), (9.56, -.35), (9.56, .86),
                                         (7., .22), (6.72, .22), (6.44, .22),
                                         (5.97, -.23), (5.74, -.23), (5.55, -.23))])


def _anchors(post):
    return post.foot + TIES@post.frame


def _safe(pit, a, b):
    """No run through the timing board. Cut at the lap seam and long gaps in the overhead grid. Pure."""
    if abs(b.station-a.station) > 39. or np.linalg.norm(a.foot-b.foot) > 40.:
        return False
    start = pit.station(songalpinepit.START_AHEAD)
    finish = None if pit.circuit else pit.deck.distance[-1]-songpit.RUNOUT
    low, high = sorted((a.station, b.station))
    return not (low-2. < start < high+2. or (finish and low-2. < finish < high+2.))


def _along(wires, pit, posts, houses, rng):
    """Link the three high phases and start smaller individual drops at the lower ties."""
    stations = np.array([site.station for site in houses])
    for i, post in enumerate(posts):
        a = _anchors(post)
        if i+1 < len(posts) and _safe(pit, post, posts[i+1]):
            b = _anchors(posts[i+1])
            gap = np.linalg.norm(b[0]-a[0])
            for k in range(len(TIES)):
                # The loose lower bundles carry noticeably more slack than the high bare conductors.
                if k < 3:
                    sag, radius = rng.uniform(.013, .023), .015
                elif k < 6:
                    sag, radius = rng.uniform(.022, .039), .021
                else:
                    sag, radius = rng.uniform(.026, .054), rng.uniform(.021, .036)
                wires.append((a[k], b[k], gap*sag, radius))
        j, k = np.searchsorted(stations, [post.station-14., post.station+14.])
        for site in houses[j:k]:
            if rng.random() < .32 or not _safe(pit, post, site):
                continue
            start = a[rng.integers(6, 9)]
            end = site.foot + UP*rng.uniform(3.12, 5.94) + site.frame[0]*rng.uniform(-1.6, 1.6)
            wires.append((start, end, rng.uniform(.27, .73), .015))


def cables(streets, pit, seed):
    """Cable sockets, centre sag and radius in metres. Only upper-level bundles cross traffic. Pure."""
    rng = songorbit._random(seed, "bairros/fios")
    wires = []
    for sign in (-1, 1):
        _along(wires, pit, streets.poles[sign], streets.houses[sign], rng)
    far = streets.poles[1]
    d = np.array([site.station for site in far])
    for post in streets.poles[-1]:
        if not len(far) or rng.random() < .36 or abs(pit.offset(post.station)) < pit.access_end+12.:
            continue
        mate = far[np.argmin(abs(d-post.station))]
        if abs(mate.station-post.station) > 18. or not _safe(pit, post, mate):
            continue
        a, b = _anchors(post), _anchors(mate)
        # With opposite banks a tie at the low edge can be well below the road centre + 7 m.
        # Put long spans on the high crossarm, leaving the full gantry clearance over the deck.
        span = np.linalg.norm(a[3]-b[3])
        first = 0 if span > 21. else 3
        for i in range(rng.integers(2, 4)):
            wires.append((a[first+i], b[first+i], rng.uniform(.43, .96), rng.uniform(.016, .031)))
    return wires


def _sweep(name, batch, material):
    """Sagging round bundles. Share rings along each run, with radial normals keeping the silhouettes dark. Pure."""
    start, stop, sag, radius = map(np.array, zip(*batch))
    # Eight segments keep even a metre of slack within 2 cm of the curve at the centre.
    t = np.linspace(0., 1., 9)[None, :, None]
    d = stop-start
    centre = start[:, None] + t*d[:, None] - (4.*t*(1.-t))*sag[:, None, None]*UP
    u = songstructures._unit(np.cross(d, UP))
    v = np.cross(songstructures._unit(d), u)
    angle = np.linspace(0., 2.*np.pi, 4, endpoint=False)
    ring = u[:, None]*np.cos(angle)[:, None]+v[:, None]*np.sin(angle)[:, None]
    normals = np.broadcast_to(ring[:, None], (len(batch), t.shape[1], 4, 3))
    points = centre[:, :, None]+normals*radius[:, None, None, None]
    j = np.arange(len(batch)*t.shape[1]*4).reshape(len(batch), -1, 4)[:, :-1]
    k = np.roll(j, -1, axis=2)
    faces = np.stack((j, k, j+4, k, k+4, j+4), axis=3).reshape(-1, 3)
    uv = np.zeros((points.size//3, 2))
    nodes = obj_to_kn5.mesh_nodes(name, material, True, points.reshape(-1, 3), uv, faces,
                                   normals=normals.reshape(-1, 3))
    for node in nodes:
        node.cast_shadows = 0
    return nodes


def bundles(wires, material):
    """Batch wires into local cells so the far reaches of a city can be culled. Pure."""
    cells = {}
    for wire in wires:
        x, _, z = wire[0]
        cells.setdefault((int(x//192), int(z//192)), []).append(wire)
    nodes = []
    for k, batch in enumerate(cells.values()):
        songbuild.checkpoint()
        nodes += _sweep(f"nocol_favelas_wire_{k}", batch, material)
    return nodes


def glass(streets, material):
    """Separate downward-facing lamp glass. Use the same centre for wet-road highlights. Pure."""
    posts = streets.poles[-1]+streets.poles[1]
    if not posts:
        return [], []
    # Sit just below the hood, above the grille. Leave a small border around the glass.
    lens = np.array([[-.125, 7.33, -2.91], [.125, 7.33, -2.91], [.125, 7.33, -2.33], [-.125, 7.33, -2.33]])
    p = np.array([post.foot+lens@post.frame for post in posts])
    nodes = songlandscape.instances("favelas_glass", material, p, np.zeros((4, 2)), np.array([[0, 1, 2], [0, 2, 3]]))
    return nodes, [(c, (1., .69, .39)) for c in p.mean(axis=1)]
