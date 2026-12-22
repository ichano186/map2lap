"""Sculpt the limestone towers of the Ha Long song design. Run with the project Python: build_halong_karst.py [--preview DIR]

Each tower is one closed shell over a profile curve: u runs around it, v along the profile from below the water to the
summit. The rock is a displacement along the shell's normal, so walls overhang, the sea undercuts the foot and alcoves
open under the beds. The same function at texture resolution gives the colour and the normal map, so every rib that the
mesh cannot hold is still lit in the right place. Colours come from Poly Haven's cliff scans, projected from three sides.

Blender assembles assets/music/halong_karst.glb with three levels per tower (<name>, <name>lod, <name>far), the maps of
each embedded, and saves the editable gallery beside this script. Heights are metres above the water line, +Y up.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import subprocess
import sys
import tempfile
import zlib

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
TARGET = ROOT/"assets/music/halong_karst.glb"
# Metres of rock under the water line: a tower also stands on a slope that falls this far under its footprint.
FOOT = 14.
# The shell is evaluated at twice the size of the 2K maps, so their finest cracks are averaged rather than skipped.
WIDE, HIGH = 4096, 2048
# (columns, rows) of each level. The finest puts a vertex about every 90 cm on a tower 25 m in radius.
LEVELS = {"": (176, 132), "lod": (72, 48), "far": (28, 18)}
MOUNTAIN_LEVELS = {"": (300, 200), "lod": (120, 76), "far": (48, 30)}
# half axes in metres, height, exponent of the shoulder (a high one stays sheer up to a flat crown), metres the summit
# leans, taper of the walls, and how deep the sea has cut the notch
TOWERS = {
    "needle": dict(a=15., b=12., h=74., p=3.1, lean=(5., -2.), taper=.24, notch=2.4),
    "dome": dict(a=37., b=31., h=58., p=3.6, lean=(-3., 2.), taper=.10, notch=3.0),
    "wall": dict(a=61., b=22., h=80., p=4.6, lean=(4., 5.), taper=.16, notch=2.8),
    "stack": dict(a=23., b=20., h=97., p=5.2, lean=(-7., 4.), taper=.18, notch=2.6),
    "table": dict(a=46., b=38., h=44., p=6.5, lean=(0., 0.), taper=.07, notch=3.2),
    "fin": dict(a=33., b=12., h=62., p=3.0, lean=(9., 0.), taper=.28, notch=2.2),
    "islet": dict(a=9., b=7.5, h=12., p=4.0, lean=(1., .5), taper=-.10, notch=2.1),
}
# The gate the road runs through: half span and height of its centre line, and its thickness at the feet and the crown.
ARCH = dict(span=31., rise=31., foot=13.5, crown=8.5)
# The mountain with a road tunnel along Z: its half length and half width at the foot, its height, and half the width and
# the height of the bore. songhalongbay bends it along the road and widens the bore for more lanes.
FACE = 9.
TUNNEL = dict(length=95., width=60., height=68., bore=14.5, clear=11.5)
# Shares of the columns round the cross section: over the mountain, under its left foot, round the bore, under the right.
BORE_FROM, BORE_TO = .76, .98


def hashed(i, j, k, salt):
    """A repeatable random number in 0..1 per integer cell. Pure."""
    with np.errstate(over="ignore"):
        h = (i.astype(np.int32).astype(np.uint32)*np.uint32(374761393)) ^ (j.astype(np.int32).astype(np.uint32)*np.uint32(668265263)) \
            ^ (k.astype(np.int32).astype(np.uint32)*np.uint32(2147483647-58)) ^ np.uint32(salt)
        h = (h ^ (h >> np.uint32(13)))*np.uint32(1274126177)
        h = (h ^ (h >> np.uint32(16)))*np.uint32(2246822519)
        h ^= h >> np.uint32(13)
    return h.astype("f")/np.float32(2**32)


def noise(p, size, salt, sharp=0.):
    """Value noise in -1..1 at points p[..., 3] with cells of size metres. sharp flattens each cell into a block. Pure."""
    q = p/np.asarray(size, "f")
    cell = np.floor(q)
    f = np.clip((q-cell-sharp/2.)/(1.-sharp), 0., 1.)
    f = f*f*f*(f*(6.*f-15.)+10.)
    x, y, z = (cell[..., k] for k in range(3))
    def corner(dx, dy, dz):
        return hashed(x+dx, y+dy, z+dz, salt)
    a, b, c = (f[..., k] for k in range(3))
    low = (corner(0, 0, 0)*(1-a)+corner(1, 0, 0)*a)*(1-b)+(corner(0, 1, 0)*(1-a)+corner(1, 1, 0)*a)*b
    high = (corner(0, 0, 1)*(1-a)+corner(1, 0, 1)*a)*(1-b)+(corner(0, 1, 1)*(1-a)+corner(1, 1, 1)*a)*b
    return 2.*(low*(1-c)+high*c)-1.


def smooth(t):
    """Smoothstep of t clipped to 0..1. Pure."""
    t = np.clip(t, 0., 1.)
    return t*t*(3.-2.*t)


def rock(p, salt, size=1.):
    """Metres of rock in front of the shell at p. Pure. Returns (displacement, how much of an alcove it is)."""
    warp = p+np.stack([2.6*noise(p, (17., 23., 17.), salt+k) for k in range(3)], axis=-1)*size
    # Buttresses, then the sharp-edged solution runnels that rain cuts down bare limestone.
    d = 3.9*noise(warp, (23., 95., 23.), salt+10)
    rib = np.abs(noise(warp, (8.5, 46., 8.5), salt+11))
    d += 2.1*(np.sqrt(rib+.03)-.55)
    runnel = np.abs(noise(warp, (2.7, 21., 2.7), salt+12))
    d += .75*(np.sqrt(runnel+.02)-.55)
    # Beds a few metres thick, each weathered back by its own amount, and the blocks that broke out of them.
    level = warp[..., 1]+2.2*noise(p, (39., 60., 39.), salt+13)
    bed = np.floor(level/4.7)
    share = level/4.7-bed
    stand = hashed(bed, 0*bed, 0*bed, salt+14)*2.-1.
    after = hashed(bed+1, 0*bed, 0*bed, salt+14)*2.-1.
    # A bed stands out on one side of a tower and disappears into the wall on another.
    traced = smooth((noise(p, (19., 12., 19.), salt+20)+.25)/.5)
    d += 1.25*traced*(stand+(after-stand)*smooth((share-.72)/.28))
    d += 1.25*noise(warp, (9., 6.5, 9.), salt+15, .55)+.55*noise(warp, (3.9, 3.1, 3.9), salt+16, .5)
    # Alcoves open under an overhanging lip.
    hollow = smooth((noise(warp, (21., 13., 21.), salt+17)-.34)/.30)
    d -= 5.2*hollow
    d += .30*noise(p, (1.5, 1.9, 1.5), salt+18)+.15*noise(p, (.62, .8, .62), salt+19)
    return d*size, hollow


def profile(spec, count):
    """count points (radius share, height) of a tower's outline, evenly spaced along the curve from foot to summit. Pure."""
    t = np.linspace(0., 1., 4001)
    radius = (1.-t**spec["p"])**(1./2.1)*(1.-spec["taper"]*t)
    curve = np.column_stack((radius, t*spec["h"]))
    curve = np.vstack(([[1.03, -FOOT]], curve))
    metres = np.r_[0., np.cumsum(np.hypot(np.diff(curve[:, 0])*spec["a"], np.diff(curve[:, 1])))]
    at = np.linspace(0., metres[-1], count)
    return np.column_stack([np.interp(at, metres, c) for c in curve.T])


def _arch_line(s):
    """Points of the arch's centre curve at shares s of its angle. Both feet go straight down under the ground. Pure."""
    turn = np.pi*s
    centre = np.stack((-ARCH["span"]*np.cos(turn), ARCH["rise"]*np.sin(turn)**.72, 3.*np.sin(3.*turn)), axis=-1)
    centre[..., 1] -= FOOT*np.maximum(smooth((.07-s)/.07), smooth((s-.93)/.07))
    return centre


def mountain(columns, rows):
    """The mountain of the road tunnel at (rows, columns) with the seam repeated: (points, alcove). Pure.

    Columns run over the mountain from its right foot to the left one and back round the bore. Rows run through it.
    Towards both ends the mountain closes in on the bore, so the road enters a cave mouth in a rounded cliff."""
    t = TUNNEL
    # Dense at both ends, where the cliff rises from the bore's rim within centimetres of road.
    fine = np.sin(np.linspace(-.5*np.pi, .5*np.pi, 8001))
    def swell(z):
        return (1.-np.abs(z)**3.4)**(1./2.2)
    metres = np.r_[0., np.cumsum(np.hypot(np.diff(fine)*t["length"], np.diff(swell(fine))*.8*t["height"]))]
    # The first and last FACE metres of rows spread the flat rock around the mouth.
    at = np.linspace(-FACE, metres[-1]+FACE, rows)
    z = np.interp(at, metres, fine)[:, None]
    face = np.clip(1.+np.minimum(at, metres[-1]-at)/FACE, 0., 1.)[:, None]
    full = swell(z)
    c = np.linspace(0., 1., columns+1)[None, :]
    over = np.clip(c/BORE_FROM, 0., 1.)*np.pi
    inside = np.pi-np.clip((c-BORE_FROM-.01)/(BORE_TO-BORE_FROM-.01), 0., 1.)*np.pi
    def bow(a, power):
        return np.sign(np.cos(a))*np.abs(np.cos(a))**power, np.sin(a).clip(0.)**power
    x, y = bow(inside, .72)
    bore = np.stack(np.broadcast_arrays(t["bore"]*x, -4.+(t["clear"]+4.)*y), axis=-1)
    x, y = bow(over, .66)
    # Two summits with a saddle, the lower one leaning over the entrance.
    high = t["height"]*(1.+.16*np.sin(3.1*z+.7)+.07*np.sin(7.*z))
    wide = t["width"]*(1.+.10*np.sin(2.3*z+2.))
    lip = np.stack(np.broadcast_arrays((t["bore"]+3.2)*x, -4.-10.*full+(t["clear"]+7.5+10.*full)*y), axis=-1)
    hill = np.stack(np.broadcast_arrays(wide*x*(1.-.10*y), -FOOT+(high+FOOT)*y), axis=-1)
    outer = lip+full[..., None]*(hill-lip)
    mouth = np.stack(np.broadcast_arrays(t["bore"]*x, -4.+(t["clear"]+4.)*bow(over, .72)[1]), axis=-1)
    mouth[..., 0] = t["bore"]*bow(over, .72)[0]
    outer = mouth+face[..., None]*(outer-mouth)
    within = (c > BORE_FROM+.005) & (c < BORE_TO+.005)
    section = np.where(within[..., None], bore, outer)
    # The bore keeps its own even rows, or those of the flat face would coincide in it. A shallow funnel rounds the face.
    even = np.linspace(-1., 1., rows)[:, None]
    ahead = z*t["length"]+np.sign(z)*1.6*(1.-face)**2
    ends = ahead[-1, 0]
    base = np.stack((section[..., 0], section[..., 1], np.where(within, even*ends, ahead)), axis=-1)
    base[:, -1] = base[:, 0]
    n = normals(base)
    if n[rows//2, int(.38*columns), 1] < 0.:
        n = -n
    p = base.astype("f")
    salt = zlib.crc32(b"halong/tunnel") & 0xffffff
    d, hollow = rock(p, salt, 1.)
    # The bore was cut: rough, without alcoves, and never narrower than a metre less than drawn.
    ease = smooth((c-BORE_FROM+.02)/.025)*smooth((BORE_TO+.03-c)/.025)
    d = np.where(within, np.minimum(.30*d, .9), d*(1.-.75*(1.-full))*(.12+.88*smooth(face)))
    hollow = np.where(within, 0., hollow*(1.-ease))
    points = p+n.astype("f")*d[..., None]
    points[:, -1] = points[:, 0]
    # Both rims of a mouth meet in one edge.
    for row in (0, -1):
        k = np.flatnonzero(within[0])
        rim = points[row, k]
        share = np.interp(np.linspace(0., np.pi, 200), np.linspace(0., np.pi, len(k)), np.arange(len(k)))
        outside = np.flatnonzero(~within[0] & (c[0] <= BORE_FROM))
        at = np.interp(np.pi-over[0, outside], np.linspace(0., np.pi, 200), share)
        for axis in range(3):
            points[row, outside, axis] = np.interp(at, np.arange(len(k)), rim[:, axis])
        points[row, -1] = points[row, 0]
    return points, hollow


def shell(name, columns, rows):
    """The displaced surface of a tower or the arch at (rows, columns) with the seam repeated: (points, alcove). Pure."""
    if name == "tunnel":
        points, hollow = mountain(columns, rows)
        if normals(points)[rows//2, int(.38*columns), 1] < 0.:
            points, hollow = points[:, ::-1], hollow[:, ::-1]
        return points, hollow
    salt = zlib.crc32(("halong/"+name).encode()) & 0xffffff
    angle = np.linspace(0., 2.*np.pi, columns+1)
    angle[-1] = 0.
    if name == "arch":
        # Rows evenly along the curve. By angle the steep feet would get a tenth of the pixels the crown gets.
        fine = np.linspace(0., 1., 4001)
        metres = np.r_[0., np.cumsum(np.linalg.norm(np.diff(_arch_line(fine), axis=0), axis=1))]
        s = np.interp(np.linspace(0., metres[-1], rows), metres, fine)[:, None]
        turn, centre = np.pi*s, _arch_line(s)
        along = np.gradient(centre, axis=0)
        along /= np.linalg.norm(along, axis=-1, keepdims=True)
        side = np.array([0., 0., 1.])
        out = np.cross(side, along)
        out /= np.linalg.norm(out, axis=-1, keepdims=True)
        side = np.cross(along, out)
        thick = ARCH["crown"]+(ARCH["foot"]-ARCH["crown"])*np.abs(np.cos(turn))**1.6
        normal = np.cos(angle)[None, :, None]*out+np.sin(angle)[None, :, None]*side
        # Deeper along the road than it is thick, like a wall with a door in it.
        base = centre+thick[..., None]*(np.cos(angle)[None, :, None]*out+1.35*np.sin(angle)[None, :, None]*side)
        scale = .62
    else:
        spec = TOWERS[name]
        line = profile(spec, rows)
        r, h = line[:, :1], line[:, 1:]
        lobes = 1.+.10*np.sin(2.*angle+salt % 7)+.07*np.sin(3.*angle+salt % 5)+.045*np.sin(5.*angle+salt % 3)
        lift = np.clip(h/spec["h"], 0., 1.)**1.6
        base = np.stack(np.broadcast_arrays(spec["a"]*r*lobes*np.cos(angle)+spec["lean"][0]*lift, h,
                                            spec["b"]*r*lobes*np.sin(angle)+spec["lean"][1]*lift), axis=-1)
        slope = np.gradient(line, axis=0)
        up = np.clip(-slope[:, 0]*spec["a"], 0., None)[:, None]
        wall = np.maximum(slope[:, 1:], 1e-4)
        size = np.hypot(up, wall)
        flat = np.stack((np.cos(angle)/spec["a"], np.sin(angle)/spec["b"]))
        flat /= np.linalg.norm(flat, axis=0)
        normal = np.stack(np.broadcast_arrays(wall/size*flat[0], up/size, wall/size*flat[1]), axis=-1)
        scale = .34 if name == "islet" else 1.
    p = base.astype("f")
    d, hollow = rock(p, salt, scale)
    h = p[..., 1]
    if name != "arch":
        # Tides and boring shells dissolve the foot. The rock above stands out over the water.
        d -= spec["notch"]*np.exp(-((h-.75)/1.15)**2)*(.75+.35*noise(p, (13., 40., 13.), salt+30))
        # The summit is rounded by its own soil.
        crown = smooth((h/spec["h"]-.80)/.16)
        d *= 1.-.62*crown
        hollow = hollow*(1.-crown)
    points = p+normal.astype("f")*d[..., None]
    if name != "arch":
        points[-1] = points[-1].mean(axis=0)
    points[:, -1] = points[:, 0]
    if name == "arch":
        # Wind around the arch the way the towers do, or it would be lit from inside.
        points, hollow = points[:, ::-1], hollow[:, ::-1]
    return points, hollow


def normals(points):
    """Outward unit normals of a grid whose last column repeats its first. Pure."""
    p = points[:, :-1]
    du = np.roll(p, -1, axis=1)-np.roll(p, 1, axis=1)
    dv = np.gradient(p, axis=0)
    n = np.cross(dv, du)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    return np.concatenate((n, n[:, :1]), axis=1)


def scan(name, size=2048):
    """The colour of a Poly Haven scan as light and dark around 1, with its low frequencies kept. Pure."""
    from PIL import Image
    path = ROOT/"assets/textures"/name/f"{name}_2K-JPG_Color.jpg"
    image = np.asarray(Image.open(path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS), "f")
    return image/image.mean(axis=(0, 1))


def sampled(image, u, v, metres):
    """Bilinear samples of a tiling image, one repeat per metres. Pure."""
    n = image.shape[0]
    x, y = (u/metres*n) % n, (v/metres*n) % n
    i, j = x.astype(int), y.astype(int)
    a, b = (x-i)[..., None], (y-j)[..., None]
    i, j, i1, j1 = i % n, j % n, (i+1) % n, (j+1) % n
    return (image[j, i]*(1-a)+image[j, i1]*a)*(1-b)+(image[j1, i]*(1-a)+image[j1, i1]*a)*b


def cast(image, p, n, metres):
    """image projected onto p along the three axes, blended by the normal, its rows running down the wall. Pure."""
    w = np.abs(n)**5
    w /= np.maximum(w.sum(axis=-1, keepdims=True), 1e-9)
    return (w[..., :1]*sampled(image, p[..., 2], -p[..., 1], metres)+w[..., 1:2]*sampled(image, p[..., 0], p[..., 2], metres)
            + w[..., 2:]*sampled(image, p[..., 0], -p[..., 1], metres))


def blur(field, rows, columns):
    """Gaussian blur of a map that wraps along its columns, by (rows, columns) pixels. Pure."""
    high = field.shape[0]
    f = np.concatenate((field[::-1], field, field[::-1]))
    v, u = np.fft.fftfreq(f.shape[0])[:, None]*rows, np.fft.rfftfreq(f.shape[1])[None, :]*columns
    return np.fft.irfft2(np.fft.rfft2(f)*np.exp(-2.*np.pi**2*(u*u+v*v)), f.shape)[high:2*high].astype("f")


def paint(name, folder):
    """Write the colour and normal map of one tower and its three meshes into folder."""
    from PIL import Image
    salt = zlib.crc32(("halong/"+name).encode()) & 0xffffff
    HIGH = WIDE if name == "tunnel" else globals()["HIGH"]
    points, hollow = shell(name, WIDE, HIGH)
    n = normals(points)
    p, n, hollow = points[:, :-1], n[:, :-1], hollow[:, :-1]
    h = p[..., 1]
    summit = h.max()
    # How far each place lies behind its surroundings, at three ranges in metres.
    ring = 2.*np.pi*np.hypot(p[HIGH//2, :, 0]-p[HIGH//2, :, 0].mean(), p[HIGH//2, :, 2]-p[HIGH//2, :, 2].mean()).mean()
    px_u, px_v = WIDE/max(ring, 40.), HIGH/(summit+FOOT)
    if name == "tunnel":
        px_u, px_v = WIDE/275., HIGH/250.
    middle = np.stack([blur(p[..., k], 9.*px_v, 9.*px_u) for k in range(3)], axis=-1)
    depth = ((p-middle)*n).sum(axis=-1)
    shade = np.ones_like(h)
    for reach, metres, weight in ((.45, .22, .30), (1.6, .8, .36), (5., 2.4, .36)):
        shade *= 1.-weight*np.clip((blur(depth, reach*px_v, reach*px_u)-depth)/metres, -.35, 1.)
    # Pale grey limestone, warm where a slab has just come off.
    cliff, crack = scan("marble_cliff_05"), scan("marble_cliff_02")
    stone = cast(cliff, p, n, 21.)*cast(crack, p, n, 7.3)**.5
    grey = stone.mean(axis=-1, keepdims=True)
    stone = grey+.45*(stone-grey)
    fresh = smooth((noise(p, (15., 19., 15.), salt+40)-.12)/.4)[..., None]
    colour = stone*(np.array([150., 147., 137.])*(1.-fresh)+np.array([176., 160., 134.])*fresh)
    # Rust and pale lime below the alcoves.
    ochre = smooth((hollow*1.2+.5*noise(p, (6., 26., 6.), salt+41)-.42)/.5)[..., None]
    colour = colour*(1.-.62*ochre)+.62*ochre*stone*np.array([184., 148., 104.])
    # Black algae streaks follow the water down the walls.
    wall = smooth((.55-n[..., 1])/.5)
    ink = smooth((noise(p, (1.7, 34., 1.7), salt+42)+.55*noise(p, (.55, 17., .55), salt+43)+.45*noise(p, (14., 24., 14.), salt+44)-.18)/.55)
    ink = (ink*wall*(1.-.7*hollow))[..., None]
    colour *= 1.-.63*ink
    # Moss and small plants hold on every ledge, creep down damp joints and close over the summit.
    moss = scan("mossy_rock")
    green = cast(moss, p, n, 3.1)
    green = green.mean(axis=-1, keepdims=True)**1.25
    ledge = n[..., 1]+.34*noise(p, (4.6, 3.4, 4.6), salt+45)+.20*noise(p, (1.2, 1.1, 1.2), salt+46)
    damp = .22*np.clip((blur(depth, 1.2*px_v, 1.2*px_u)-depth)/.8, -1., 1.)
    soil = smooth((ledge+damp-.30)/.30)*smooth((h-3.2)/3.)
    leaf = noise(p, (7., 7., 7.), salt+47)[..., None]*.5+.5
    growth = green*(np.array([58., 72., 36.])*(1.-leaf)+np.array([88., 96., 48.])*leaf)
    colour += soil[..., None]*(growth-colour)
    # Oysters whiten the high water mark. Below it the rock is wet and brown with weed.
    tide = h+.35*noise(p, (5., 50., 5.), salt+48)
    band = np.exp(-((tide-1.55)/.30)**2)[..., None]*(.6+.4*noise(p, (.5, .4, .5), salt+49)[..., None])
    wet = smooth((1.35-tide)/.5)[..., None]
    if name in ("arch", "tunnel"):
        # Both stand on dry land over the road.
        band, wet = 0.*band, 0.*wet
    colour += np.clip(band, 0., 1.)*.55*(np.array([196., 189., 168.])-colour)
    colour += wet*(stone*np.array([66., 62., 45.])-colour)*.86
    colour *= shade[..., None]
    if name in TOWERS:
        # Every column meets at the summit: one tone there instead of a star.
        cap = smooth((np.linspace(0., 1., HIGH)-.985)/.012)[:, None, None]
        colour += cap*(colour[int(.985*HIGH)].mean(axis=0)-colour)
    picture = Image.fromarray(np.clip(colour[::-1], 0., 255.).astype("uint8"))
    picture.resize((WIDE//2, HIGH//2), Image.Resampling.BOX).save(folder/f"{name}.jpg", quality=92)

    # The finest mesh's own normals and tangents, read back at every pixel. What the full shell adds goes into the map.
    levels = MOUNTAIN_LEVELS if name == "tunnel" else LEVELS
    columns, rows = levels[""]
    coarse, _ = shell(name, columns, rows)
    base = normals(coarse)
    u, v = np.arange(WIDE)*columns/WIDE, np.arange(HIGH)*(rows-1)/(HIGH-1)
    i, j = np.minimum(u.astype(int), columns-1), np.minimum(v.astype(int), rows-2)
    a, b = (u-i)[None, :, None], (v-j)[:, None, None]
    def spread(grid):
        return ((grid[j][:, i]*(1-a)+grid[j][:, i+1]*a)*(1-b)+(grid[j+1][:, i]*(1-a)+grid[j+1][:, i+1]*a)*b)
    low = spread(base)
    low /= np.maximum(np.linalg.norm(low, axis=-1, keepdims=True), 1e-9)
    side = spread(np.concatenate([(coarse[:, 1:]-coarse[:, :-1])]+[(coarse[:, 1:2]-coarse[:, :1])], axis=1))
    side -= (side*low).sum(axis=-1, keepdims=True)*low
    side /= np.maximum(np.linalg.norm(side, axis=-1, keepdims=True), 1e-9)
    # Up the wall, for a map whose rows run down.
    climb = np.cross(low, side)
    climb *= np.sign((climb*np.gradient(spread(coarse), axis=0)).sum(axis=-1, keepdims=True))
    local = np.stack(((n*side).sum(axis=-1), -(n*climb).sum(axis=-1), np.maximum((n*low).sum(axis=-1), .15)), axis=-1)
    grain = scan("marble_cliff_02").mean(axis=-1, keepdims=True)
    relief = cast(np.repeat(grain, 3, axis=-1), p, n, 5.)[..., 0]
    relief -= blur(relief, 6., 6.)
    local[..., 0] -= .9*(np.roll(relief, -1, axis=1)-np.roll(relief, 1, axis=1))
    local[..., 1] += .9*np.gradient(relief, axis=0)
    local /= np.linalg.norm(local, axis=-1, keepdims=True)
    # The summit is a single point without a tangent.
    local = np.where(np.isfinite(local), local, [0., 0., 1.])
    picture = Image.fromarray(np.clip((local[::-1]+1.)*127.5, 0., 255.).astype("uint8"))
    picture.resize((WIDE//2, HIGH//2), Image.Resampling.BOX).save(folder/f"{name}_nm.jpg", quality=92)
    for level, (columns, rows) in levels.items():
        grid, _ = shell(name, columns, rows)
        np.savez(folder/f"{name}{level}.npz", points=grid)
    print(name, "summit", round(float(summit), 1), "reach", np.abs(p[..., [0, 2]]).max(axis=(0, 1)).round(1), flush=True)


def gallery(folder, preview):
    """Assemble the towers in Blender, save the gallery and export the levels at their own feet."""
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    made, x = [], 0.
    for name in (*TOWERS, "arch", "tunnel"):
        images = []
        for suffix in ("", "_nm"):
            image = bpy.data.images.load(str(folder/f"{name}{suffix}.jpg"))
            image.pack()
            images.append(image)
        images[1].colorspace_settings.name = "Non-Color"
        reach = 0.
        for level in LEVELS:
            with np.load(folder/f"{name}{level}.npz") as data:
                grid = data["points"]
            rows, columns = grid.shape[:2]
            mesh = bpy.data.meshes.new(name+level)
            flat = grid.reshape(-1, 3)
            k = (np.arange(rows-1)[:, None]*columns+np.arange(columns-1)).ravel()
            faces = np.column_stack((k, k+1, k+columns+1, k+columns))
            blend = np.column_stack((flat[:, 0], -flat[:, 2], flat[:, 1]))
            # The grid runs clockwise seen from outside.
            faces = faces[:, ::-1]
            mesh.from_pydata(blend.tolist(), [], faces.tolist())
            layer = mesh.uv_layers.new(name="UVMap")
            loops = np.empty(len(mesh.loops), "i")
            mesh.loops.foreach_get("vertex_index", loops)
            uv = np.column_stack((loops % columns/(columns-1), loops//columns/(rows-1)))
            layer.data.foreach_set("uv", uv.astype("f").ravel())
            mesh.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in normals(grid).reshape(-1, 3)])
            mesh.shade_smooth()
            mat = bpy.data.materials.new(name+level)
            mat.use_nodes = True
            nodes, links = mat.node_tree.nodes, mat.node_tree.links
            shader = nodes["Principled BSDF"]
            shader.inputs["Roughness"].default_value = .9
            shader.inputs["Specular IOR Level"].default_value = .2
            tex = nodes.new("ShaderNodeTexImage")
            tex.image = images[0]
            links.new(tex.outputs["Color"], shader.inputs["Base Color"])
            if not level:
                bump, turn = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeNormalMap")
                bump.image = images[1]
                links.new(bump.outputs["Color"], turn.inputs["Color"])
                links.new(turn.outputs["Normal"], shader.inputs["Normal"])
            mesh.materials.append(mat)
            obj = bpy.data.objects.new(name+level, mesh)
            scene.collection.objects.link(obj)
            obj.hide_render = bool(level)
            made.append(obj)
            reach = max(reach, float(np.abs(flat[:, 0]).max()))
        x += reach
        for obj in made[-len(LEVELS):]:
            obj["home"] = x
        x += reach+12.
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=str(TARGET), use_selection=True, export_format="GLB", export_animations=False,
                              export_image_format="AUTO", export_yup=True)
    for obj in made:
        obj.location.x = obj["home"]
    bpy.context.preferences.filepaths.save_version = 0
    if preview:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 24
        scene.view_settings.view_transform = "AgX"
        scene.render.resolution_x, scene.render.resolution_y = 1900, 760
        world = scene.world = bpy.data.worlds.new("Sky")
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs[0].default_value = (.60, .74, .92, 1.)
        bpy.ops.object.light_add(type="SUN", rotation=(.85, .1, .6))
        bpy.context.object.data.energy = 4.
        bpy.ops.mesh.primitive_plane_add(size=4000.)
        sea = bpy.data.materials.new("Sea")
        sea.use_nodes = True
        sea.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.02, .13, .12, 1.)
        sea.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .12
        bpy.context.object.data.materials.append(sea)
        bpy.ops.object.camera_add()
        camera = scene.camera = bpy.context.object
        homes = {o.name: o["home"] for o in made if not o.name.endswith(("lod", "far"))}
        shots = [("row", (x/2., -430., 60.), (x/2., 0., 40.), 30.), ("dome", (homes["dome"]+20., -95., 12.), (homes["dome"], 0., 26.), 26.),
                 ("stack", (homes["stack"]-25., -80., 8.), (homes["stack"], 0., 45.), 22.), ("foot", (homes["wall"]+10., -48., 3.), (homes["wall"]+4., 0., 9.), 30.),
                 ("tunnel", (homes["tunnel"]+45., -230., 22.), (homes["tunnel"], 0., 22.), 26.),
                 ("bore", (homes["tunnel"]+3., -118., 2.), (homes["tunnel"], 0., 4.), 22.),
                 ("arch", (homes["arch"]+6., -95., 5.), (homes["arch"], 0., 18.), 28.)]
        for label, eye, aim, lens in shots:
            camera.location, camera.data.lens, camera.data.clip_end = eye, lens, 5000.
            camera.rotation_euler = (Vector(aim)-Vector(eye)).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = str(Path(preview)/f"karst_{label}.png")
            bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"song-halong-karst.blend"), compress=True)


if __name__ == "__main__":
    preview = sys.argv[sys.argv.index("--preview")+1] if "--preview" in sys.argv else None
    if "bpy" in sys.modules:
        gallery(Path(sys.argv[sys.argv.index("--")+1]), preview)
    else:
        with tempfile.TemporaryDirectory() as temp:
            with ProcessPoolExecutor(4) as pool:
                list(pool.map(paint, (*TOWERS, "arch", "tunnel"), [Path(temp)]*(len(TOWERS)+2)))
            subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--", temp,
                            *(("--preview", preview) if preview else ())], check=True)
        print(TARGET, TARGET.stat().st_size//1000, "kB")
