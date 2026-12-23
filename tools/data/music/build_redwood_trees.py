"""Build Redwood's TreeFX plants into assets/music: redwood_a.bin to redwood_d.bin, redwood_crown.bin and redwood_fern.bin,
and the year rings of its sawn trunks, redwood_rings.jpg.

    python tools/data/music/build_redwood_trees.py [--fern SCAN]

Run it with project Python. The crowns are short hanging limbs with crossed sprays of needles, which foliage paints; their
bark is Poly Haven's metasequoia_bark. redwood_crown has a far thicker trunk and none below 34 m, for the
giant that the road runs through. SCAN is the folder of Poly Haven's fern_02 (2K .blend with textures/): Blender thins it out
and three plants make a clump. All CC0. Axes: y up, metres, the foot at the origin."""
import io
from math import tau
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import redwood_shape as shape  # noqa: E402

SIDE = 2048
# The sprays' boxes in the atlas (left, top, right, bottom): the butt of each lies at its left edge.
SPRAYS = tuple((0, 512*k, 1024, 512*k+512) for k in range(4))
BARK = (.53, .97)
WRAP = 26.              # Metres of trunk per height of the bark picture.
GREEN = (70, 92, 46)
UP = np.array([0., 1., 0.])
# CSP sways every tree by its frame: at 20 km/h of wind the top of an 80 m trunk swings by metres, like a blade of grass.
# The sway of a trunk falls with the square of the frame's size, so the giants stand in a frame four times their own and
# only their sprays move. The far picture shows the whole frame and grows with it.
STILL = 4.


class Part:
    """Triangles with their own normals and atlas coordinates, rows from the top."""

    def __init__(self):
        self.p, self.n, self.uv, self.t = [], [], [], []

    def grid(self, points, normals, uv):
        """Join rows of points into quads, front faces on the side their normals point to."""
        rows, columns = points.shape[:2]
        base = len(self.p)
        self.p.extend(points.reshape(-1, 3))
        self.n.extend(normals.reshape(-1, 3))
        self.uv.extend(uv.reshape(-1, 2))
        for j in range(rows-1):
            for i in range(columns-1):
                k = base+j*columns+i
                for t in ((k, k+1, k+columns), (k+1, k+columns+1, k+columns)):
                    a, b, c = (np.asarray(self.p[m]) for m in t)
                    # AC draws the side from which the corners run clockwise.
                    out = np.cross(b-a, c-a) @ (np.asarray(self.n[t[0]])+self.n[t[1]]+self.n[t[2]])
                    self.t.append(t if out < 0 else t[::-1])


def sway(h, crooked):
    """The trunk's middle at height h. Straight up to the end of the sleeve, which knows nothing of its bends. Pure."""
    above = np.maximum(np.asarray(h, float)-shape.SLEEVE, 0.)
    return np.stack((crooked[0]*np.sin(above/15.), np.asarray(h, float), crooked[1]*np.sin(above/18.)), axis=-1)


def trunk(part, sides, rows, low, crooked, radius):
    """The tapering trunk from height low, its bark running on round and up. radius: a function of the height."""
    h = np.r_[low, shape.HEIGHT*np.linspace(low/shape.HEIGHT+.012, 1., rows)**1.15]
    # The bark picture is mirrored every WRAP metres, so its rows need a vertex at each turn.
    h = np.unique(np.r_[h, np.arange(WRAP, shape.HEIGHT, WRAP)])
    turn = np.linspace(0., tau, sides+1)
    ring = np.stack((np.cos(turn), 0*turn, np.sin(turn)), axis=1)
    centre = sway(h, crooked)-1.2*UP*((h == low)*(low == 0.))[:, None]
    points = centre[:, None]+radius(h)[:, None, None]*ring
    v = abs((h/WRAP+1.) % 2.-1.)
    uv = np.stack(np.broadcast_arrays(BARK[0]+(BARK[1]-BARK[0])*turn/tau, .02+.96*v[:, None]), axis=2)
    part.grid(points, np.broadcast_to(ring, points.shape), uv)


def spray(part, foot, along, size, rng, crossed, hang):
    """One hanging spray on one or two curved leaves from foot, size metres long. hang: how far its tip sinks, in lengths.
    Lit as part of the whole crown."""
    box = np.array(SPRAYS[rng.integers(4)])/SIDE
    side = np.cross(along, UP)
    side /= max(np.linalg.norm(side), 1e-6)
    up = np.cross(side, along)
    wide = size*(box[3]-box[1])/(box[2]-box[0])
    mirror = rng.random() < .5
    for k in range(1+crossed):
        roll = rng.uniform(-.55, .55)+k*rng.uniform(.9, 1.5)
        across = np.cos(roll)*side+np.sin(roll)*up
        a = np.array([0., .5, 1.])[:, None, None]
        b = np.array([-.5, .5])[None, :, None]
        points = foot+a*size*along+b*wide*across-(a*a*size*hang)*UP
        out = points*[1., 0., 1.]
        out = out/np.maximum(np.linalg.norm(out, axis=2, keepdims=True), 1e-6)
        normals = out*.55+UP*.8
        # A driver looks up from the road: the front of a leaf is the side seen from below and outside.
        v = b[..., 0]*(-1. if mirror else 1.)+.5
        uv = np.stack(np.broadcast_arrays(box[0]+(box[2]-box[0])*a[..., 0], box[1]+(box[3]-box[1])*v), axis=2)
        base = len(part.t)
        part.grid(points, normals/np.linalg.norm(normals, axis=2, keepdims=True), uv)
        view = out[1, 0]-.9*UP
        for n in range(base, len(part.t)):
            t = part.t[n]
            p, q, r = (np.asarray(part.p[m]) for m in t)
            if np.cross(q-p, r-p) @ view > 0:
                part.t[n] = t[::-1]


def limb(part, a, b, thick):
    """A bare three-sided branch from a to b."""
    along = b-a
    side = np.cross(along, UP)
    side /= np.linalg.norm(side)
    up = np.cross(side, along/np.linalg.norm(along))
    turn = np.linspace(0., tau, 4)[:, None]
    ring = np.cos(turn)*side+np.sin(turn)*up
    points = np.stack((a+thick*ring, b+.25*thick*ring))
    uv = np.stack(np.broadcast_arrays(.6+.05*turn[:, 0]/tau, np.array([[.1], [.3]])), axis=2)
    part.grid(points, np.broadcast_to(ring, points.shape), uv)


def bored(h):
    """redwood_crown's trunk in model metres: songredwood's placement scales it to shape.bored. Pure."""
    grown = shape.ARCH_TREE/shape.HEIGHT
    return np.maximum(shape.bored(np.asarray(h, float)*grown)/(grown*shape.ARCH_GIRTH), .04)


def tree(seed, lod, low=0., start=.38, reach=5.0, limbs=235, spike=0., radius=shape.radius):
    """A redwood of the model height: a bare trunk, then a narrow crown of short limbs that hang under their sprays.

    start: share of the height where the crown begins. reach: its longest limbs in metres. spike: share of the height at
    the top that died back to bare wood. radius: its trunk's, a function of the height."""
    rng, part = np.random.default_rng(seed), Part()
    crooked = rng.uniform(-.25, .25, 2)
    trunk(part, (18, 9)[lod], (12, 5)[lod], low, crooked, radius)
    span = .985-start-spike
    heights = shape.HEIGHT*(start+span*np.linspace(0., 1., limbs)**.95)+rng.uniform(-.9, .9, limbs)
    # Storms leave gaps: whole sides of the crown reach less far over ten metres or so.
    gap = rng.uniform(0., tau, 3)
    for k, h in enumerate(np.minimum(heights, .985*shape.HEIGHT)):
        t = np.clip((h/shape.HEIGHT-start)/span, 0., 1.)
        angle = 2.39996*k+rng.uniform(-.5, .5)
        # Widest a third of the way up, a slender round top.
        long = reach*(.30+.70*np.clip(t/.22, 0., 1.)**.7)*np.clip(1.-t, 0., 1.)**.55+.7
        long *= rng.uniform(.65, 1.2)*(1.-.38*(.5+.5*np.sin(angle+gap[0]+h/4.7)*np.sin(h/7.3+gap[1]))**2)
        long *= .4 if t < .12 and rng.random() < .5 else 1.
        fall = rng.uniform(.18, .55)*(1.-.9*t)-.25*t
        out = np.array([np.cos(angle), -fall, np.sin(angle)])
        out /= np.linalg.norm(out)
        foot = sway(h, crooked)+out*max(.6*radius(h), radius(h)-.9)
        # Every random draw above happens on both levels, so the far tree keeps the near one's outline.
        own = np.random.default_rng(seed*1000+k)
        if lod == 0:
            limb(part, foot, foot+out*long*.8, .04+.09*(1.-t))
        steps = (max(3, round(long/.95)), max(1, round(long/2.1)))[lod]
        for at in np.linspace(.25, .95, steps) if steps > 1 else (.55,):
            twist = own.uniform(-.95, .95)*(1.15-.5*at)
            c, s = np.cos(twist), np.sin(twist)
            along = np.array([out[0]*c-out[2]*s, out[1]-own.uniform(.0, .3), out[0]*s+out[2]*c])
            along /= np.linalg.norm(along)
            size = (own.uniform(2.1, 3.3), own.uniform(3.4, 4.6))[lod]*(1.-.35*t)
            spray(part, foot+out*long*at, along, size, own, lod == 0 or k % 2 == 0, own.uniform(.10, .45))
    if spike:
        for h in shape.HEIGHT*np.linspace(1.-spike, .97, 9):
            angle = rng.uniform(0., tau)
            foot = np.array([0., h, 0.])
            limb(part, foot, foot+rng.uniform(.8, 2.2)*np.array([np.cos(angle), .35, np.sin(angle)]), .06)
    return part


def twig(draw, rng, foot, angle, length, needle, tone):
    """A twig of flat needles in two ranks from foot, all in pixels. needle: their length."""
    count = max(3, int(length/(.42*needle)))
    bend = rng.uniform(-.3, .3)
    p = np.array(foot, float)
    colour = np.array(GREEN)*tone*rng.uniform(.82, 1.18)*np.array((rng.uniform(.88, 1.16), 1., 1.))
    for k in range(count):
        t = k/count
        a = angle+bend*t
        step = np.array([np.cos(a), np.sin(a)])*length/count
        reach = needle*np.sin(np.pi*min(1., .3+.68*t))**.6
        fill = tuple(int(v) for v in np.clip(colour*(.84+.40*t), 0, 255))+(255,)
        for side in (-1, 1):
            b = a+side*rng.uniform(.7, 1.1)
            tip = p+reach*np.array([np.cos(b), np.sin(b)])
            draw.line([*p, *tip], fill=fill, width=max(2, round(.34*needle)))
        p = p+step


def foliage(seed, width=1024, height=512):
    """The end of a limb about two and a half metres long as an RGBA array, its butt at the left edge: side branches in a
    flat, ragged fan, each with its own rows of twigs and the sky between them."""
    from PIL import Image, ImageDraw
    rng, fine = np.random.default_rng(seed), 2
    w, h = width*fine, height*fine
    image = Image.new("RGBA", (w, h), (*GREEN, 0))
    draw = ImageDraw.Draw(image)
    needle, bow = 8.5*fine, rng.uniform(-.10, .10)

    def stem(t):
        return np.array([w*(.01+.90*t), h*(.5+bow*np.sin(np.pi*t))])
    # Lower layers are darker, so that the spray has depth.
    for tone in (.55, .78, 1.02):
        t = rng.uniform(.03, .09)
        side = 1 if rng.random() < .5 else -1
        while t < .97:
            root = stem(t)
            long = .50*h*np.sin(np.pi*np.clip(.20+.74*t, 0., 1.))**.7*rng.uniform(.55, 1.05)
            angle = side*rng.uniform(.55, 1.1)*(1.-.5*t)
            bend = side*rng.uniform(-.5, .1)
            at = root
            pieces = max(3, int(long/(1.55*needle)))
            for k in range(pieces):
                u = k/pieces
                a = angle+bend*u
                step = np.array([np.cos(a), np.sin(a)])*long/pieces
                draw.line([*at, *(at+step)], fill=(70, 56, 36, 255), width=max(2, round(3*fine*(1.-.7*u))))
                for way in (-1, 1):
                    if rng.random() < .86:
                        twig(draw, rng, at, a+way*rng.uniform(.6, 1.), needle*rng.uniform(2.6, 4.8)*(1.15-.6*u), needle, tone)
                at = at+step
            twig(draw, rng, at, angle+bend, 3.6*needle, needle, tone)
            side = -side
            t += rng.uniform(.055, .115)
        twig(draw, rng, stem(.97), 0., 4.*needle, needle, tone)
    draw.line([tuple(stem(t)) for t in np.linspace(0., .97, 30)], fill=(66, 52, 34, 255), width=5*fine)
    small = np.asarray(image.resize((width, height), Image.Resampling.BOX), float).copy()
    small[[0, -1], :, 3] = small[:, -1, 3] = 0.
    return small


def atlas():
    """Four painted sprays beside dawn redwood bark: PNG bytes."""
    from PIL import Image
    image = np.zeros((SIDE, SIDE, 4))
    for k, (x0, y0, x1, y1) in enumerate(SPRAYS):
        image[y0:y1, x0:x1] = foliage(31+k, x1-x0, y1-y0)
    bark = Image.open(ROOT/"assets/textures/metasequoia_bark/metasequoia_bark_2K-JPG_Color.jpg").convert("RGB")
    # As large as on the sleeves (3.2 m a picture): four times round a trunk, eight times up in WRAP metres.
    strip = np.asarray(bark.resize((SIDE//8, SIDE//8), Image.Resampling.LANCZOS), float)
    strip = np.tile(strip, (8, 4, 1))*(1.18, 1.10, 1.04)
    image[:, SIDE//2:, :3], image[:, SIDE//2:, 3] = strip, 255.
    stream = io.BytesIO()
    Image.fromarray(image.clip(0, 255).astype("uint8")).save(stream, "PNG")
    return stream.getvalue()


def package(name, parts, picture, sheet, reach, frame=1.):
    """Write assets/music/<name>.bin from its detail levels, finest first. reach: metres to which each shows. frame: STILL."""
    from PIL import Image
    from scenery import treefx
    points = np.concatenate([np.asarray(p.p) for p in parts])
    h, w = frame*points[:, 1].max(), frame*2.*abs(points[:, (0, 2)]).max()
    textures = [(sheet+"_d.png", picture), (sheet+"_n.png", treefx.png(Image.new("RGBA", (32, 32), (128, 128, 255, 255))))]
    meshes = []
    for k, part in enumerate(parts):
        mesh = treefx.Mesh()
        mesh.p, mesh.n, mesh.uv, mesh.t = part.p, part.n, part.uv, part.t
        meshes.append((f"{name}_{k}.mesh", treefx.mesh_bytes(mesh, textures, w/2., h)[0]))
    ini = treefx.tree_ini(name, h, w, [key for key, _ in meshes], lod_distances=reach)
    ini = ini.replace("SUBSCATTERING=0.0", "SUBSCATTERING=0.6").replace("AO_OPACITY=0.75", "AO_OPACITY=0.35")
    # The far picture keeps the pixels that the tree itself has in a tight frame.
    ini = ini.replace("CACHE_RESOLUTION=256,512", f"CACHE_RESOLUTION={256*frame:.0f},{512*frame:.0f}")
    with zipfile.ZipFile(ROOT/"assets/music"/(name+".bin"), "w") as archive:
        for key, data in [*meshes, *textures, ("tree.ini", ini.encode())]:
            archive.writestr(zipfile.ZipInfo(key), data, zipfile.ZIP_DEFLATED)
    print(f"{name}: {h:.2f} x {w:.2f} m, triangles {[len(p.t) for p in parts]}", flush=True)


# ---------------------------------------------------------------- the fern

FERNS = (("fern_02_b", (0., 0.), 0., 1.55), ("fern_02_c", (.95, .55), 2.1, 1.45), ("fern_02_b", (-.7, .85), 4.0, 1.2))
FERN_SHARE = (.42, .12)


def thin(scan, folder):
    """In Blender: the scan's two large plants at each share of their triangles, as arrays."""
    import bpy
    bpy.ops.wm.open_mainfile(filepath=str(next(Path(scan).glob("*.blend"))), use_scripts=False)
    for name in {f[0] for f in FERNS}:
        for level, share in enumerate(FERN_SHARE):
            obj = bpy.data.objects[name]
            obj.modifiers.clear()
            obj.modifiers.new("thin", "DECIMATE").ratio = share
            mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            mesh.calc_loop_triangles()
            corner = [k for t in mesh.loop_triangles for k in t.loops]
            p = np.array([mesh.vertices[mesh.loops[k].vertex_index].co[:] for k in corner])
            uv = np.array([mesh.uv_layers[0].data[k].uv[:] for k in corner])
            np.savez(Path(folder)/f"{name}{level}.npz", p=np.column_stack((p[:, 0], p[:, 2], -p[:, 1])),
                     uv=np.column_stack((uv[:, 0], 1.-uv[:, 1])))


def fern(folder, level):
    """A clump of three sword ferns about 2.5 m wide."""
    part = Part()
    for name, (x, z), turn, size in FERNS:
        data = np.load(Path(folder)/f"{name}{level}.npz")
        c, s = np.cos(turn), np.sin(turn)
        q = data["p"]*size
        p = np.column_stack((c*q[:, 0]-s*q[:, 2]+x, q[:, 1], s*q[:, 0]+c*q[:, 2]+z))
        out = (p-[x, 0., z])*[1., 0., 1.]
        n = out/np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-6)*.5+UP*.85
        base = len(part.p)
        part.p.extend(p)
        part.n.extend(n/np.linalg.norm(n, axis=1, keepdims=True))
        part.uv.extend(data["uv"])
        for t in np.arange(len(p)).reshape(-1, 3):
            a, b, c3 = p[t]
            # Fronds are seen from above.
            part.t.append(tuple(t+base) if np.cross(b-a, c3-a)[1] < 0 else tuple(t[::-1]+base))
    return part


def fern_sheet(scan):
    """The scan's fronds with their cutout: PNG bytes."""
    from PIL import Image
    colour = np.asarray(Image.open(scan/"textures/fern_02_diff_2k.jpg").convert("RGB").resize((512, 512)), float)
    alpha = np.asarray(Image.open(scan/"textures/fern_02_alpha_2k.png").convert("L").resize((512, 512)), float)
    leaf = colour[alpha > 128]
    colour = colour*(np.array((74, 100, 38))/leaf.mean(axis=0))
    stream = io.BytesIO()
    Image.fromarray(np.dstack((colour, alpha)).clip(0, 255).astype("uint8")).save(stream, "PNG")
    return stream.getvalue()


def rings(size=1024):
    """The sawn face of a giant: pale sapwood, red heart, year rings, cracks and a dark rim. Writes redwood_rings.jpg."""
    from PIL import Image
    rng = np.random.default_rng(6)
    v, u = (np.mgrid[:size, :size]+.5)/size-.5
    angle, r = np.arctan2(v, u), np.hypot(u, v)/.48
    wobble = sum(rng.uniform(.004, .014)*np.sin(n*angle+rng.uniform(0, tau)) for n in range(2, 9))
    t = r*(1.+wobble*r)
    years = np.interp(t*150., np.arange(200.), rng.uniform(.72, 1.1, 200))
    red, pale = np.array((150., 82., 52.)), np.array((196., 154., 106.))
    colour = red+(pale-red)*np.clip((t-.84)/.05, 0., 1.)[..., None]
    crack = np.ones_like(r)
    for a in rng.uniform(-np.pi, np.pi, 26):
        off = np.abs((angle-a-.03*np.sin(9*t)+np.pi) % tau-np.pi)*r
        crack = np.minimum(crack, np.where((t > rng.uniform(.05, .6)) & (t < rng.uniform(.75, 1.)), np.clip(off/.006, .35, 1.), 1.))
    stain = 1.-.25*np.clip(sum(np.sin(n*u*7+n)*np.sin(n*v*9-n) for n in (1, 2, 3))/2., 0., 1.)
    colour = colour*(years*crack*stain)[..., None]*np.where(t > .97, .4, 1.)[..., None]
    Image.fromarray(colour.clip(0, 255).astype("uint8")).save(ROOT/"assets/music/redwood_rings.jpg", quality=90)


def main():
    sys.path.insert(0, str(ROOT/"src"))
    rings()
    sheet = atlas()
    forms = {"redwood_a": dict(seed=5), "redwood_b": dict(seed=8, start=.46, reach=5.8, limbs=205),
             # A slender young one with a deep crown and a veteran whose top died back.
             "redwood_c": dict(seed=21, start=.27, reach=4.0, limbs=265), "redwood_d": dict(seed=34, start=.42, reach=5.5, limbs=175, spike=.09),
             "redwood_crown": dict(seed=13, low=34., reach=6., limbs=430, radius=bored)}
    for name, form in forms.items():
        package(name, [tree(lod=lod, **form) for lod in range(2)], sheet, "redwood_v3", (170, 480), STILL)
    if "--fern" in sys.argv:
        scan = Path(sys.argv[sys.argv.index("--fern")+1]).resolve()
        with tempfile.TemporaryDirectory() as folder:
            subprocess.run(["blender", "-b", "--disable-autoexec", "--python-exit-code", "1", "-P", __file__, "--", str(scan),
                            folder], check=True)
            package("redwood_fern", [fern(folder, k) for k in range(2)], fern_sheet(scan), "redwood_fern_v1", (32, 110))


if __name__ == "__main__":
    if "bpy" in sys.modules:
        thin(*sys.argv[-2:])
    else:
        main()
