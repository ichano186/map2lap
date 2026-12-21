"""Broken asphalt and granite courses on the Favelas song deck. All dimensions in metres."""

from functools import lru_cache
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from track import obj_to_kn5, songalpine, songbuild, songline, songorbit, songpit

# Two normal song tiles per image leave room for long cracks and patched service trenches.
TILE = 32.
DRAIN = .36  # The width of one concrete channel along the kerb.
DRAIN_LENGTH = 9.  # A single iron inlet for this length of channel.
DAMPNESS = .19  # A thin film in joints and low spots, relative to City's full wet pass.
STONE = 2
NAMES = ("song_road", "favelas_repair", "favelas_setts")


def _streets(centre, zones, seed, circuit):
    """One finish per interval of the deck. Prefer old stone on steep streets between forest and pit. Pure."""
    rng = songorbit._random(seed, "favelas/pavement")
    step = np.linalg.norm(np.diff(centre, axis=0), axis=1)
    d = np.r_[0., step.cumsum()]
    mid = d[:-1] + .5*step
    low = (0. if circuit else songpit.APPROACH) + songpit.ACCESS_END + 12.
    high = d[-1] - (songpit.ACCESS_END if circuit else songpit.RUNOUT) - 25.
    course = np.zeros(len(mid), dtype=int)
    # Patching ends at the transverse joint between two neighbouring stretches of road.
    edges = np.cumsum(rng.uniform(30., 96., int(d[-1]/30.)+1))
    course[(np.searchsorted(edges, mid) % 2 == 1) & (mid > low) & (mid < high)] = 1
    if high <= low:
        return course
    # Roughly one block of cobbles per kilometre. Use a sliding average over an entire block
    # so a single steep triangle or a short turn cannot determine the paving of a district.
    grade = abs(np.diff(centre[:, 1])) / step
    cumulative = np.r_[0., (grade*step).cumsum()]
    limits = np.linspace(low, high, 1+max(1, round((high-low)/1050.)))
    for a, b in zip(limits[:-1], limits[1:]):
        length = min(.40*(b-a), rng.uniform(125., 217.))
        candidates = np.arange(a, b-length, 8.)
        for lo, hi in zones:
            candidates = candidates[(candidates > hi+8.) | (candidates+length < lo-8.)]
        if len(candidates):
            climb = np.interp(candidates+length, d, cumulative)-np.interp(candidates, d, cumulative)
            start = candidates[np.argmax(climb/length + rng.uniform(0., .012, len(candidates)))]
            course[(mid >= start) & (mid <= start+length)] = STONE
    return course


def deck(surface, zones, seed, circuit):
    """Split only at material changes, preserving the original face order and normals for songline._deck. Pure."""
    points, uv, faces = surface
    strips = songline.DECK_STRIPS
    centres = points[strips//2::strips+1]
    materials = _streets(centres, zones, seed, circuit)
    cuts = np.r_[0, np.flatnonzero(np.diff(materials))+1, len(materials)]
    # The normal on each material seam needs contributions from both surfaces through a bank change.
    normals = np.zeros_like(points)
    per_face = obj_to_kn5.face_normals(points, faces)
    for k in range(3):
        np.add.at(normals, faces[:, k], per_face)
    result = []
    for a, b in zip(cuts[:-1], cuts[1:]):
        first, stop = a*(strips+1), (b+1)*(strips+1)
        batch = obj_to_kn5.mesh_nodes("1ROAD_deck_music", int(materials[a]), True,
                                      points[first:stop], uv[first:stop],
                                      faces[2*strips*a:2*strips*b]-first, normals=normals[first:stop])
        for node in batch:
            if result:
                node.name = f"1ROAD_deck_music_{len(result)}"
            result.append(node)
    return result


def _noise(shape, scale, rng):
    """Smooth repeating noise on the raster shape with grid spacing scale pixels. Pure given rng."""
    n, m = np.maximum(2, np.rint(np.array(shape) / scale).astype(int))
    lattice = np.pad(rng.standard_normal((n, m), dtype="f"), 2, mode="wrap")
    return np.asarray(Image.fromarray(lattice).resize(shape[::-1], Image.Resampling.BICUBIC,
                                                     box=(2, 2, m+2, n+2)))


def _fracture(pen, a, b, weight, rng):
    """Subdivide a fracture, adding shorter lateral cracks where the pavement gives way."""
    line = np.stack((a, b)).astype(float)
    while len(line) < 90:
        delta = np.diff(line, axis=0)
        if np.max(abs(delta)) < 3.:
            break
        normal = delta[:, ::-1]*[-1, 1]
        between = line[:-1]+delta*.5+normal*rng.normal(0., .165, (len(delta), 1))
        split = np.empty((2*len(line)-1, 2))
        split[::2], split[1::2] = line, between
        line = split
    pen.line(list(map(tuple, line)), fill=245, width=weight)
    if weight > 1:
        for i in rng.integers(1, len(line), 2):
            end = line[i] + (b-a)[::-1]*[1., -1.]*rng.uniform(-.45, .45)
            _fracture(pen, line[i], end, weight-1, rng)


def _pothole(holes, cracks, origin, scale, rng):
    """Trace a chipped lip and adjoining plates still held in place by the underlying course."""
    radius = scale*rng.uniform(.09, .43)
    t = np.linspace(0., 2.*np.pi, 48, endpoint=False)
    ring = radius*np.stack((rng.uniform(.61, 1.)*np.cos(t), np.sin(t)), axis=1)
    lip = origin + ring*rng.uniform(.68, 1.18, (len(t), 1))
    holes.polygon(list(map(tuple, lip)), fill=255)
    # Radial cracks and a broken arc of loose asphalt around one side of the hole.
    idx = (rng.integers(len(t)) + np.arange(0, 32, 6)) % len(t)
    plates = origin + ring[idx]*rng.uniform(1.34, 1.92, (len(idx), 1))
    for a, b, c in zip(lip[idx], plates, plates[1:]):
        _fracture(cracks, a, b, 1, rng)
        _fracture(cracks, b, c, 1, rng)


def _damage(shape, scale, repair, rng):
    """Ragged service cuts, potholes and fatigue cracks in the wheel paths. Pure given rng."""
    rows, cols = shape
    trench, pits, splits = (Image.new("L", (cols, rows)) for _ in range(3))
    cuts, holes, cracks = (ImageDraw.Draw(im) for im in (trench, pits, splits))
    # Square-cut utility patches and one longer scar along the buried line.
    for i in range(round(cols/scale*(1.55 if repair else .6))):
        origin = rng.uniform(.03, .97, 2)*[cols, rows]
        dx, dz = rng.uniform([.44, .7], [2.4, 5.4])*scale
        if not i and repair:
            dx, dz = .68*scale, .57*rows
            origin[1] = rows*.47
        if origin[1] < dz/2+6 or origin[1] > rows-dz/2-6:
            continue
        corners = np.array([[-1,-1], [1,-1], [1,1], [-1,1]])*[dx/2, dz/2]
        cut = origin + corners + rng.normal(0., .035*scale, (4, 2))
        patch = []
        for start, end in zip(cut, np.roll(cut, -1, axis=0)):
            count = max(3, round(np.linalg.norm(end-start)/(.11*scale)))
            edge = np.linspace(start, end, count, endpoint=False)
            edge += rng.normal(0., rng.uniform(.009, .054)*scale, edge.shape)
            patch.extend(map(tuple, edge))
        # Narrow beads of dark sealant follow the ragged saw cut.
        fill = int(rng.integers(79, 181))
        cuts.polygon(patch, fill=fill, outline=min(255, fill+98), width=max(1, round(.033*scale)))
        for corner in cut:
            if rng.random() < .4:
                _fracture(cracks, corner, corner+rng.uniform(-.54, .54, 2)*scale, 1, rng)
    # Longitudinal fractures where the unsupported edge pulls away from the rest of the mat.
    for side in (-1, 1):
        for z in rng.uniform(.03, .84, 5):
            x = rng.uniform(.12, .55)*scale
            start = np.array([x if side == 1 else cols-x, z*rows])
            end = start + np.array([side*rng.uniform(-.24, .24), rng.uniform(1.1, 4.)])*scale
            _fracture(cracks, start, end, 2, rng)
    for _ in range(round(cols/scale)*(3 if repair else 5)):
        origin = rng.uniform(.03, .97, 2)*[cols, rows]
        if rng.random() < (.15 if repair else .31):
            _pothole(holes, cracks, origin, scale, rng)
        length = rng.uniform(.39, 3.18)*scale
        offset = np.array([rng.normal(0., .36), 1.])*length
        _fracture(cracks, origin, origin+offset, int(rng.integers(1, 4)), rng)
    def mask(im, blur):
        return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)), dtype="f") / 255.
    # Feather only the seam of the tile. The damage inside retains a hard, broken lip.
    border = np.clip(np.minimum(np.arange(rows), np.arange(rows)[::-1])/12., 0., 1.).astype("f")[:, None]
    return (mask(trench, .63)*border, mask(pits, .82)*border, mask(splits, .46)*border,
            mask(splits, 2.4)*border)


def _granite(shape, width, scale, rng):
    """Staggered courses of hand-set granite with worn crowns, uneven joints and dipped edges. Pure given rng."""
    # Approximately 24 by 15 cm setts, in courses transverse to the traffic on straights and bends.
    count = max(4, round(TILE/.15/2)*2)
    across = round(width/.24)
    z = (np.arange(shape[0], dtype="f")[:, None]+.5)*count/shape[0]
    x = (np.arange(shape[1], dtype="f")[None, :]+.5)*across/shape[1]
    z = z + .079*_noise(shape, scale*.36, rng) + .043*_noise(shape, 2., rng)
    j = np.floor(z).astype(int)
    x = x+.5*(j % 2).astype("f")+.086*_noise(shape, scale*.23, rng)+.022*_noise(shape, 1.6, rng)
    i = np.floor(x).astype(int)
    per_stone = rng.standard_normal((count, across), dtype="f")[j % count, i % across]
    # Rounded corners deviate from a rectangular grid. Strongest shading is in the recesses.
    u, v = abs(x-i.astype("f")-.5), abs(z-j.astype("f")-.5)
    edge = 1.-2.*np.power(u**5+v**5, .2)
    crown = np.clip(4.4*edge, 0., 1.)**.64
    bright = 48. + crown*(65.+21.*per_stone+11.*edge)
    relief = .017*crown + .005*edge + .0021*per_stone*crown
    return bright, relief


def _grain(shape):
    """Tile the fine grain of the asphalt scan to fill shape, cropping the last repeat. Pure."""
    tile = songalpine._photo_tile("Asphalt031", "Color", 256)[:, :, 0]
    copies = tuple((n+255)//256 for n in shape)
    return np.tile(tile-tile.mean(), copies)[:shape[0], :shape[1]]


def _asphalt(shape, kind, scale, rng):
    """Weather the asphalt on a square-pixel grid at scale pixels per metre. Pure given rng."""
    variation = _noise(shape, scale*1.1, rng)
    dust = _noise(shape, scale*.21, rng)
    cuts, holes, cracks, halo = _damage(shape, scale, bool(kind), rng)
    bright = 91.+8.*variation+4.*dust - cuts*38. + 5.*kind
    h = .0016*dust - .005*cuts
    # A thin, recessed band along the patch seam, with small losses of material into the crack.
    bead = np.clip((cuts-.7)*4., 0., 1.)
    bright += (7.*dust-6.)*bead
    h -= .004*bead
    # Erosion exposes coarse aggregate. The rim catches light on one side and darkens on the other.
    rim = np.clip(4.*holes*(1.-holes), 0., 1.)
    rough = _noise(shape, max(1., .038*scale), rng)
    # Older bitumen weathers in islands where the aggregate crumbles away from the top coat.
    broken = np.clip((dust*.64+.33*variation+.26*rough+.86*halo+.6*bead-1.11)*3., 0., 1.)
    bright += holes*(17.*rough-16.)-rim*31.-cracks*(38.-8.*rough)-halo*17.+broken*(17.*rough-14.)
    h += holes*(.006*rough-.026)-cracks*.012-halo*.004
    h += (.003*rough-.007)*broken
    grain = _grain(shape)
    return bright+.71*grain, h+(.007/scale)*grain


def _surface(shape, width, kind, scale, rng):
    """Mean grey and relief in metres before road paint. Pure given rng."""
    if kind == STONE:
        variation = _noise(shape, scale*1.1, rng)
        dust = _noise(shape, scale*.21, rng)
        bright, h = _granite(shape, width, scale, rng)
        return bright+7.*variation+6.*dust, h
    # A 32 m repeat on an 8 m road still occupies a square texture. Draw all the asphalt
    # features in metres first, then fit only the transverse axis to the panel atlas.
    grid = shape[0], round(width*scale)
    bright, h = _asphalt(grid, kind, scale, rng)
    if grid == shape:
        return bright, h
    return tuple(np.array(Image.fromarray(a).resize(shape[::-1], Image.Resampling.BICUBIC)) for a in (bright, h))


def _hatch(grey, relief, panels, pitch):
    """Recess a cast-iron cover between two dashes in one repair tile."""
    if panels < 3:
        return
    # The outer dashed divider has a gap from 18.8 to 24 m. The outer 12% of each lane
    # beside it stays clear of the DEVAGAR and distance lettering in map2lap_roadwear.lua.
    rows, cols = grey.shape
    x = (np.arange(cols)+.5)*panels*pitch/cols - (panels-1)*pitch
    z = (np.arange(rows)+.5)*TILE/rows - 21.3
    area = np.ix_(abs(z) < .41, abs(x) < .41)
    u, v = x[area[1]], z[area[0]]
    r = np.hypot(u, v)
    # A retaining collar, nested grooves, two lifting slots and a raised diamond tread.
    groove = np.minimum(abs(r-.305), abs(r-.25)) < .015
    slot = (abs(u) < .05) & (abs(abs(v)-.208) < .022)
    tread = (r < .235) & (np.minimum(abs((u+v) % .085-.0425), abs((u-v) % .085-.0425)) < .014)
    shade = 58.+23.*tread+17.*(r > .32)+16.*(abs(r-.218) < .012)-32.*groove-40.*slot
    depth = -.006+.003*tread-.006*groove-.008*slot
    # A ragged rim of sealant between iron and tarmac. Retain a little of the grain in the casting.
    cover = np.clip((.353-r)*85., 0., 1.)
    bedding = np.clip((.382-r)*55.+.012*(grey[area]-88.), 0., 1.)
    grey[area] += cover*(shade-.86*grey[area]) - 23.*(bedding-cover)
    relief[area] += cover*(depth-.83*relief[area])-.005*(bedding-cover)


def _markings(x, shape, panels, pitch, rng):
    """Ghosts of worn yellow centre paint and white lane dashes. Pure given rng."""
    z = np.arange(shape[0], dtype="f")[:, None]*TILE/shape[0]
    middle = pitch*(panels//2)
    centre = np.abs(abs(x-middle)-.115) < .053
    dashes = (abs((x+.5*pitch) % pitch-.5*pitch) < .055) & (abs(x-middle) > 1.)
    other = dashes & (x > 1.) & (x < panels*pitch-1.) & (z % 8. < 2.8)
    flakes = np.clip(.59+.33*_noise(shape, 9., rng)+.27*_noise(shape, 1.5, rng), 0., 1.)
    shade = np.where(centre[..., None], np.array([211., 161., 55.], "f"), np.array([196., 191., 171.], "f"))
    return (centre | other)*flakes, shade


def surface(kind, panels, pitch, resolution=2048):
    """Colour and DirectX normal arrays for one 32 m repeat across all possible lanes. Pure."""
    width = panels*pitch
    # Keep joints legible across wider circuits. Both dimensions are powers of two for the mip chain.
    shape = resolution, (2*resolution if width > 28. else resolution)
    rng = np.random.default_rng(746+kind)
    scale = resolution/TILE
    grey, relief = _surface(shape, width, kind, scale, rng)
    songbuild.checkpoint()
    x = (np.arange(shape[1], dtype="f")[None, :]+.5)*width/shape[1]
    wheels = np.exp(-.5*((abs(x % pitch-pitch/2)-.82)/.32)**2)
    if kind == STONE:
        grain = _grain(shape)
        grey += .71*grain-6.*wheels
        relief += (.007/scale)*grain
    else:
        grey -= 6.*wheels
        if kind == 1:
            _hatch(grey, relief, panels, pitch)
    colour = grey[..., None]*np.array([1.06, 1., .91] if kind == STONE else [1., .99, .976], "f")
    if kind != STONE:
        paint, pigment = _markings(x, shape, panels, pitch, rng)
        colour += (pigment-colour)*paint[..., None]*.77
    v, u = np.gradient(relief, 1./scale, width/shape[1])
    normal = np.stack((-u, -v, np.ones_like(u)), axis=-1)
    normal *= (127.5/np.linalg.norm(normal, axis=-1))[..., None]
    return np.clip(colour, 0, 255).astype("uint8"), (127.5+normal).astype("uint8")


def _encode(name, values, calm=.92):
    """DDS with quieter distant normal levels, to keep narrow joints stable at speed."""
    stream = io.BytesIO()
    Image.fromarray(values).save(stream, "PNG", compress_level=1)
    return name+".dds", songalpine.mipped(stream.getvalue(), bc7=True, calm=calm)


@lru_cache(maxsize=9)
def material(kind, panels, pitch):
    """A daylight surface with low gloss and a second map for asphalt scars or recessed mortar. Pure."""
    name = NAMES[kind]
    colour, relief = surface(kind, panels, pitch)
    diffuse = _encode(name, colour)
    normal = _encode(name+"_nm", relief, .72)
    paint = songalpine._material(name, diffuse[0])
    paint.shader = "ksPerPixelNM"
    paint.maps.append(("txNormal", 1, normal[0]))
    gloss = {"ksSpecular": .115 if kind == STONE else .083, "ksSpecularEXP": 32.}
    paint.props = [(key, gloss.get(key, value), *rest) for key, value, *rest in paint.props]
    return paint, [diffuse, normal]


def _slabs(shape, rows, columns, rng):
    """Concrete courses with moss at joints and chipped edges. Pure given rng."""
    stone = songalpine._photo_tile("Concrete034", "Color", shape)
    grain = _noise(shape, 2.5, rng)
    patina = _noise(shape, 45., rng)
    u = np.arange(shape[1], dtype="f")[None, :]*columns/shape[1]
    v = np.arange(shape[0], dtype="f")[:, None]*rows/shape[0]
    seam = np.minimum(abs((u+.5) % 1.-.5), abs(v % 1.-.5)) + .005*grain
    dark = np.clip((.025-seam)*70., 0., 1.)
    moss = np.clip(.41*patina+.15*grain + .85*np.exp(-12.*np.maximum(0., seam))-.63, 0., 1.)
    levels = 133.+9.*patina+7.*grain-70.*dark
    colour = (stone-stone.mean())*.87+levels[..., None]*[1.03, .987, .91]
    return colour * (1.-moss[..., None]*[.63, .42, .69])


def _strip(name, colour):
    image = _encode("favelas_"+name, np.clip(colour, 0., 255.).astype("uint8"))
    return songalpine._material("favelas_"+name, image[0]), image


@lru_cache(maxsize=1)
def walkway():
    """A four-metre repeat of rough, unevenly weathered paving slabs. Pure."""
    return _strip("walk", _slabs((1024, 1024), 5, 6, np.random.default_rng(430)))


@lru_cache(maxsize=1)
def divider():
    """Flaking teal concrete and diagonal yellow warnings on the solid pit divider. Pure."""
    rng = np.random.default_rng(246)
    shape = 512, 512
    stone = _slabs(shape, 3, 1, rng)
    # UV height wraps over the top of the divider. Paint the same warning band on both sides.
    x = np.arange(shape[1])[None, :]/shape[1]
    h = np.arange(shape[0])[:, None]/shape[0]*4.
    y = np.minimum(h, 2.72-h)
    stripe = ((y > .29) & (y < .62) & ((x*4.+y) % 1. < .54))
    pigment = np.where(stripe[..., None], [231., 182., 51.], [22., 82., 79.])
    area = np.clip(.85+.14*_noise(shape, 1.6, rng)+.08*_noise(shape, 13., rng), 0., 1.)
    return _strip("divider", stone+(pigment-stone)*area[..., None])


@lru_cache(maxsize=1)
def drain():
    """Damp silt along both lips of a paved gutter, with a cast-iron grate. Pure."""
    rng = np.random.default_rng(431)
    shape = 2048, 128
    grey = _slabs(shape, 9, 1, rng)
    x = np.arange(shape[1])[None, :]
    y = np.arange(shape[0])[:, None]
    lip = np.minimum(x, shape[1]-x)
    grey *= (.52+.43*np.clip(lip/26., 0., 1.))[..., None]
    frame = (lip > 12) & (abs(y-521) <= 68)
    bars = (lip > 18) & (abs(y-521) <= 61)
    grey[frame] = grey[frame]*.46+[11., 6., 3.]
    grey[bars & (y % 12 < 7)] *= .18
    grey[bars & (y % 12 == 7)] += 42.
    return _strip("drain", grey)


@lru_cache(maxsize=1)
def shoulder():
    """Loose aggregate and remnants of old bitumen over the shared 1.8 by 3.6 m shoulder. Pure."""
    shape = 1024, 512
    rng = np.random.default_rng(432)
    dust = _noise(shape, 64., rng)
    grain = _noise(shape, 6., rng)
    x = np.linspace(0., 1., shape[1])[None, :]
    texture = songalpine._photo_tile("Asphalt031", "Color", shape)
    broken = np.clip((grain*.51 + dust*.9 + 1.4*x - 1.8)*1.6, 0., 1.)
    grey = 91.+9.*dust + grain*6.-broken*(24.-rng.normal(0., 20., shape))
    return _strip("shoulder", .88*(texture-texture.mean())+grey[..., None]*[1., .987, .95])
