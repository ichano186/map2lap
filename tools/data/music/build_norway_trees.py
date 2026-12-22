"""Build Norway's winter trees into assets/music: norway_spruce.bin, norway_spruceb.bin and norway_birch.bin.

    python tools/data/music/build_norway_trees.py

Run it with project Python. Everything is painted here: spruce boughs under snow, the bare crown of a downy birch with
hoar frost on its twigs, and both barks. Axes: y up, metres, the foot at the origin. build_norway_trees.Part joins cards
so that AC draws the side that their normals point to."""
import io
from math import cos, pi, sin, tau
from pathlib import Path
import sys
import zipfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
UP = np.array([0., 1., 0.])
SIDE = 1024
# Four pictures of 512 px (left, top): two boughs or twigs, a third one, and the bark.
CELLS = ((0, 0), (512, 0), (0, 512))
BARK = (.52, .98)


class Part:
    """Triangles with their own normals and atlas coordinates, rows from the top."""

    def __init__(self):
        self.p, self.n, self.uv, self.t = [], [], [], []

    def grid(self, points, normals, uv, view=None):
        """Join rows of points into quads that face view, else the side their normals point to."""
        rows, columns = points.shape[:2]
        base = len(self.p)
        self.p.extend(points.reshape(-1, 3))
        self.n.extend(np.broadcast_to(normals, points.shape).reshape(-1, 3))
        self.uv.extend(uv.reshape(-1, 2))
        for j in range(rows-1):
            for i in range(columns-1):
                k = base+j*columns+i
                for t in ((k, k+1, k+columns), (k+1, k+columns+1, k+columns)):
                    a, b, c = (np.asarray(self.p[m]) for m in t)
                    # AC draws the side from which the corners run clockwise.
                    to = view if view is not None else np.asarray(self.n[t[0]])+self.n[t[1]]+self.n[t[2]]
                    self.t.append(t if np.cross(b-a, c-a) @ to < 0 else t[::-1])


def tube(part, a, b, r0, r1, sides, repeat=3.):
    """A tapering limb from a to b with bark around it."""
    axis = (b-a)/np.linalg.norm(b-a)
    side = np.cross(axis, UP if abs(axis[1]) < .9 else [1., 0., 0.])
    side /= np.linalg.norm(side)
    turn = np.linspace(0., tau, sides+1)[:, None]
    ring = np.cos(turn)*side+np.sin(turn)*np.cross(axis, side)
    long = np.linalg.norm(b-a)
    v = np.clip(np.array([[.02], [.02+.94*min(1., long/repeat)]]), 0., 1.)
    uv = np.stack(np.broadcast_arrays(BARK[0]+(BARK[1]-BARK[0])*turn[:, 0]/tau, .5+.5*v), axis=2)
    part.grid(np.stack((a+r0*ring, b+r1*ring)), ring, uv)


def card(part, foot, along, across, size, wide, cell, sag, normal, view, mirror):
    """A picture on a bent leaf from foot: its butt at the left edge of the atlas cell."""
    s = np.array([0., .5, 1.])[:, None, None]
    w = np.array([-.5, .5])[None, :, None]
    points = foot+s*size*along+w*wide*across-s*s*size*sag*UP
    x, y = CELLS[cell]
    u = (x+6+500*s[..., 0])/SIDE
    v = (y+6+500*(.5+w[..., 0]*(-1. if mirror else 1.)))/SIDE
    part.grid(points, normal/np.linalg.norm(normal), np.stack(np.broadcast_arrays(u, v), axis=2), view)


def spruce(seed, lod, height, reach, whorls):
    """A slender northern spruce: short boughs that hang under their load of snow, bare for its first metre."""
    rng, part = np.random.default_rng(seed), Part()
    tube(part, np.array([0., -.5, 0.]), np.array([0., .97*height, 0.]), .017*height, .02, (8, 5)[lod])
    count = whorls if lod == 0 else (whorls+1)//2
    for t in np.linspace(0., 1., count):
        y = height*(.08+.88*t**.94)
        long = reach*(1.-t)**.86*rng.uniform(.88, 1.1)+.22
        boughs = max(4, round((8 if lod == 0 else 6)*(1.-.45*t)))
        turn = rng.uniform(0., tau)
        for k in range(boughs):
            a = turn+tau*k/boughs+rng.uniform(-.25, .25)
            out = np.array([cos(a), 0., sin(a)])
            along = out*cos(.35)+UP*(.30*t-.32)
            along /= np.linalg.norm(along)
            across = np.cross(along, UP)
            across /= np.linalg.norm(across)
            own = long*rng.uniform(.8, 1.12)
            foot = np.array([0., y+rng.uniform(-.1, .1), 0.])
            wide = own*(.78 if lod == 0 else 1.1)
            tilt = rng.uniform(-.35, .35)
            flat = across*cos(tilt)+np.cross(across, along)*sin(tilt)
            card(part, foot, along, flat, own, wide, int(rng.integers(2)), .22, .55*out+.75*UP, .45*out+.6*UP, rng.random() < .5)
            if lod == 0:
                # The hanging needles below the snow, seen from the side.
                card(part, foot-.04*own*UP, along, np.cross(across, along), own*.96, .42*own, 2, .22, .8*out+.35*UP, across*(1 if k % 2 else -1), False)
    for k in range(2):
        a = np.array([cos(k*pi/2), 0., sin(k*pi/2)])
        card(part, np.array([0., .90*height, 0.]), UP, a, .12*height, .05*height, 2, 0., UP+.3*np.cross(a, UP), np.cross(a, UP), False)
    return part


def birch(seed, lod, height):
    """A downy birch without leaves: two or three crooked stems, rising limbs and fans of frosted twigs."""
    rng, part = np.random.default_rng(seed), Part()
    for stem in range(3 if lod == 0 else 2):
        lean = np.array([rng.uniform(-.24, .24), 1., rng.uniform(-.24, .24)])
        tall = height*(1., .84, .7)[stem]*.80
        p, r = np.array([.10*stem*cos(2.*stem), -.4, .10*stem*sin(2.*stem)]), .017*height*(1.-.2*stem)
        knots = [p]
        pieces = 4 if lod == 0 else 2
        for k in range(pieces):
            bend = lean+np.array([rng.uniform(-.2, .2), 0., rng.uniform(-.2, .2)])
            q = p+bend/np.linalg.norm(bend)*tall/pieces
            tube(part, p, q, r*(1.-.21*k*4/pieces), r*(1.-.21*(k+1)*4/pieces)+.004, (7, 4)[lod])
            knots.append(q)
            p = q
        knots = np.array(knots)
        for k in range((11, 7)[lod]):
            t = .28+.72*(k+.5)/(11, 7)[lod]
            at = np.array([np.interp(t*pieces, np.arange(pieces+1), knots[:, i]) for i in range(3)])
            a = 2.4*k+2.*stem+rng.uniform(-.4, .4)
            out = np.array([cos(a), 0., sin(a)])
            along = out*rng.uniform(.65, .95)+UP*rng.uniform(.55, 1.0)
            along /= np.linalg.norm(along)
            long = height*(.40-.17*t)*rng.uniform(.8, 1.15)
            if lod == 0:
                tube(part, at, at+.45*long*along, .28*r, .008, 4)
            across = np.cross(along, UP)
            across /= np.linalg.norm(across)
            for j in range(2):
                roll = rng.uniform(-.4, .4)+j*pi/2
                flat = across*cos(roll)+np.cross(across, along)*sin(roll)
                view = np.cross(along, flat)
                view = view if view @ (out+.2*UP) > 0 else -view
                card(part, at, along, flat, long, .85*long, int(rng.integers(3)), -.06, .5*out+.8*UP, view, rng.random() < .5)
    return part


# ---------------------------------------------------------------- pictures

def bough(seed, hanging=False):
    """A spruce bough 512 px square from its butt at the left: dark needles in fans, snow lying on them."""
    rng, n = np.random.default_rng(seed), 1024
    image = Image.new("RGBA", (n, n), (52, 66, 52, 0))
    draw = ImageDraw.Draw(image)

    def twig(p, a, long, tone, thick):
        """Needles along one twig."""
        steps = max(4, int(long/13))
        for k in range(steps):
            t = k/steps
            q = p+np.array([cos(a), sin(a)])*long*t
            for s in (-1, 1):
                b = a+s*rng.uniform(.45, .9)
                e = q+np.array([cos(b), sin(b)])*thick*(1.2-.6*t)
                c = tuple(int(v*tone*rng.uniform(.8, 1.2)) for v in (50, 68, 50))
                draw.line([*q, *e], fill=(*c, 255), width=6)
    pads = Image.new("L", (n, n), 0)
    cover = ImageDraw.Draw(pads)
    for t in np.linspace(.02, .95, 30):
        root = np.array([.84*n*t, n*.5])
        for s in (-1, 1):
            if hanging:
                a = s*(1.25-.5*t)+rng.uniform(-.2, .2)
                long = n*(.40 if s > 0 else .10)*sin(pi*(.18+.72*t))*rng.uniform(.6, 1.1)
            else:
                a = s*(1.0-.45*t)+rng.uniform(-.15, .15)
                long = n*.46*sin(pi*(.15+.75*t))**.8*rng.uniform(.65, 1.05)
            twig(root, a, long, rng.uniform(.7, 1.1), 34)
            if hanging:
                cover.ellipse([root[0]-34, root[1]-rng.uniform(16, 34), root[0]+34, root[1]+rng.uniform(2, 16)], fill=255)
                continue
            # Snow lies towards the middle of the bough and leaves its green tips free.
            end = root+np.array([cos(a), sin(a)])*long*rng.uniform(.35, .80)
            cover.line([*root, *end], fill=255, width=int(rng.uniform(26, 50)))
    small = np.asarray(image.resize((512, 512), Image.Resampling.BOX), float).copy()
    depth = np.asarray(pads.filter(ImageFilter.GaussianBlur(9)).resize((512, 512), Image.Resampling.BOX), float)/255.
    grain = np.asarray(Image.fromarray((255*rng.random((128, 128))).astype("uint8")).resize((512, 512), Image.Resampling.BICUBIC), float)/255.
    lie = np.clip((depth+.55*(grain-.5)-.46)/.10, 0., 1.)[..., None]
    # Light from above gives the blanket its folds.
    fold = np.gradient(depth+.10*grain, axis=0)
    white = np.array((222, 229, 240))*np.clip(1.+2.6*fold, .74, 1.12)[..., None]
    small[..., :3] = small[..., :3]*(1.-lie)+white*lie
    small[..., 3:] = np.maximum(small[..., 3:], 255.*lie)
    small[[0, -1], :, 3] = small[:, -1, 3] = 0.
    return small


def twigs(seed):
    """Bare birch twigs 512 px square that fork from the left edge, a rim of frost on each."""
    rng, n = np.random.default_rng(seed), 1536
    image = Image.new("RGBA", (n, n), (118, 108, 112, 0))
    draw = ImageDraw.Draw(image)

    def grow(p, a, long, width, depth):
        """Draw one twig and its forks."""
        steps = 7
        for k in range(steps):
            q = p+np.array([cos(a), sin(a)])*long/steps
            tone = rng.uniform(.8, 1.15)
            colour = (74, 54, 54) if depth else (112, 98, 94)
            draw.line([*p, *q], fill=(*(int(c*tone) for c in colour), 255), width=max(4, int(width)))
            draw.line([p[0], p[1]-.42*width, q[0], q[1]-.42*width], fill=(208, 214, 226, 255), width=max(3, int(.5*width)))
            if depth < 3 and k > 0:
                for _ in range(2 if depth else 3):
                    s = 1 if rng.random() < .5 else -1
                    grow(q, a+s*rng.uniform(.3, .75), long*rng.uniform(.38, .58)*(1.-.4*k/steps), .55*width, depth+1)
            a += rng.uniform(-.09, .09)
            p = q
    grow(np.array([0., .5*n]), rng.uniform(-.06, .06), .74*n, 24., 0)
    small = np.asarray(image.resize((512, 512), Image.Resampling.BOX), float).copy()
    small[..., 3] = np.clip(small[..., 3]*1.7, 0., 255.)
    small[[0, -1], :, 3] = small[:, -1, 3] = 0.
    return small


def bark(white, seed):
    """Bark 512 px square, tileable around the trunk: papery and scarred for a birch, else brown scales with snow blown on."""
    rng, n = np.random.default_rng(seed), 512
    base = np.array((206, 202, 198) if white else (92, 80, 72), float)
    noise = rng.normal(size=(n, n))
    for _ in range(3):
        noise = (noise+np.roll(noise, 1, 0 if not white else 1)+np.roll(noise, -1, 0 if not white else 1))/3.
    image = Image.fromarray((base*(1.+.13*noise[..., None])).clip(0, 255).astype("uint8"))
    draw = ImageDraw.Draw(image)
    for _ in range(70 if white else 0):
        x, y, w = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(16, 80)
        draw.rectangle([x, y, x+w, y+rng.uniform(2, 7)], fill=(54, 48, 48))
    result = np.asarray(image, float)
    if not white:
        side = np.clip(1.5*np.cos(np.linspace(0., tau, n))-.6+.4*noise, 0., 1.)[..., None]
        result = result*(1.-side)+side*np.array((216, 222, 232))
    return result


def atlas(cells, trunk):
    """The pictures and the bark on one sheet as PNG bytes."""
    image = np.zeros((SIDE, SIDE, 4))
    for (x, y), cell in zip(CELLS, cells):
        image[y:y+512, x:x+512] = cell
    image[512:, 512:, :3], image[512:, 512:, 3] = trunk, 255.
    stream = io.BytesIO()
    Image.fromarray(image.clip(0, 255).astype("uint8")).save(stream, "PNG")
    return stream.getvalue()


def package(name, parts, picture, sheet, reach):
    """Write assets/music/<name>.bin from its detail levels, finest first. reach: metres to which each shows."""
    from scenery import treefx
    points = np.concatenate([np.asarray(p.p) for p in parts])
    h, w = points[:, 1].max(), 2.*abs(points[:, (0, 2)]).max()
    textures = [(sheet+"_d.png", picture), (sheet+"_n.png", treefx.png(Image.new("RGBA", (32, 32), (128, 128, 255, 255))))]
    meshes = []
    for k, part in enumerate(parts):
        mesh = treefx.Mesh()
        mesh.p, mesh.n, mesh.uv, mesh.t = part.p, part.n, part.uv, part.t
        meshes.append((f"{name}_{k}.mesh", treefx.mesh_bytes(mesh, textures, w/2., h)[0]))
    ini = treefx.tree_ini(name, h, w, [key for key, _ in meshes], lod_distances=reach)
    ini = ini.replace("SUBSCATTERING=0.0", "SUBSCATTERING=0.5").replace("AO_OPACITY=0.75", "AO_OPACITY=0.30")
    with zipfile.ZipFile(ROOT/"assets/music"/(name+".bin"), "w") as archive:
        for key, data in [*meshes, *textures, ("tree.ini", ini.encode())]:
            archive.writestr(zipfile.ZipInfo(key), data, zipfile.ZIP_DEFLATED)
    print(f"{name}: {h:.2f} x {w:.2f} m, triangles {[len(p.t) for p in parts]}", flush=True)


def main():
    sys.path.insert(0, str(ROOT/"src"))
    picture = atlas((bough(1), bough(2), bough(3, True)), bark(False, 4))
    package("norway_spruce", [spruce(5, 0, 11., 1.75, 21), spruce(5, 1, 11., 1.75, 21)], picture, "norway_spruce", (90, 260))
    package("norway_spruceb", [spruce(6, 0, 6., 1.35, 14), spruce(6, 1, 6., 1.35, 14)], picture, "norway_spruce", (80, 220))
    package("norway_birch", [birch(8, 0, 6.5), birch(8, 1, 6.5)], atlas([twigs(k) for k in (9, 10, 11)], bark(True, 12)), "norway_birch", (80, 220))


if __name__ == "__main__":
    main()
