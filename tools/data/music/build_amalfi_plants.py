"""The plants of the Amalfi coast for TreeFX. Run with the project Python: build_amalfi_plants.py

Three levels per species over one painted atlas, packed like the Ha Long plants into assets/music/amalfi_*.bin.
The atlas, 1024 x 512: a tuft of pine needles, a cypress spray, twigs of olive, macchia, oleander and broom, an agave
leaf and the pad of a prickly pear; bark on the right.
"""
from math import cos, pi, sin, tau
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
from build_datepalms import Part, export, package  # noqa: E402
from build_halong_plants import SCALE, lance  # noqa: E402
from build_tijuca import UP, axis, cane, tint  # noqa: E402

# x, y, width and height of each painted patch in atlas pixels.
NEEDLES, FROND, OLIVE, MACCHIA, OLEANDER, BROOM, AGAVE, PAD = PATCHES = (
    (8, 8, 330, 190), (8, 206, 330, 190), (346, 8, 260, 190), (616, 8, 260, 190), (346, 206, 260, 190), (616, 206, 260, 190),
    (8, 408, 330, 96), (350, 404, 150, 100))


def _twig(pen, rng, patch, base, wood, leaves, long, wide, spread, flower=None):
    """A forked twig of leaves over a patch, its stem on the left. flower: (colour, count, radius) on top."""
    x, y, w, h = patch
    tips = []
    for fork in range(9):
        a = rng.uniform(-spread, spread)
        root = np.array([x+4., y+h/2.])
        end = root+np.array([cos(a), sin(a)*.62])*rng.uniform(.55, .82)*w
        pen.line([tuple(root*SCALE), tuple(end*SCALE)], wood, 2*SCALE)
        for k in range(leaves):
            p = root+(end-root)*(.2+.8*k/(leaves-1.))
            lance(pen, p, a+(1 if k % 2 else -1)*rng.uniform(.3, 1.1), rng.uniform(.8, 1.2)*long, rng.uniform(.8, 1.2)*wide,
                  tint(base, rng.uniform(.68, 1.28)))
            tips.append(p)
    if flower:
        colour, count, radius = flower
        for _ in range(count):
            c = tips[rng.integers(len(tips))]+rng.normal(0., 9., 2)
            c = np.clip(c, (x+radius+3, y+radius+3), (x+w-radius-3, y+h-radius-3))
            turn, tone = rng.uniform(0., tau), rng.uniform(.8, 1.2)
            for j in range(5):
                q = c+.55*radius*np.array([cos(turn+j*tau/5.), sin(turn+j*tau/5.)])
                r = .55*radius
                pen.ellipse([tuple((q-r)*SCALE), tuple((q+r)*SCALE)], tint(colour, tone*(.88+.06*j)))
            pen.ellipse([tuple((c-.2*radius)*SCALE), tuple((c+.2*radius)*SCALE)], (244, 224, 150))


def paint(folder):
    """Paint every patch and the barks."""
    from PIL import Image, ImageDraw
    rng = np.random.default_rng(1953)
    picture = Image.new("RGBA", (1024*SCALE, 512*SCALE))
    pen = ImageDraw.Draw(picture)
    x, y, w, h = NEEDLES
    for fork in range(15):
        a = (fork-7.)*.105
        root = np.array([x+4., y+h/2.])
        end = root+np.array([cos(a), sin(a)*.9])*rng.uniform(.50, .80)*w
        pen.line([tuple(root*SCALE), tuple(end*SCALE)], (96, 76, 52), 2*SCALE)
        for k in range(46):
            p = root+(end-root)*(.12+.88*k/45.)
            lance(pen, p, a+(1 if k % 2 else -1)*rng.uniform(.12, .75), rng.uniform(26., 42.), 2.6, tint((64, 96, 44), rng.uniform(.66, 1.32)))
    x, y, w, h = FROND
    for fork in range(17):
        a = (fork-8.)*.088
        root = np.array([x+4., y+h/2.])
        end = root+np.array([cos(a), sin(a)])*rng.uniform(.60, .90)*w
        for k in range(38):
            p = root+(end-root)*(.05+.95*k/37.)
            lance(pen, p, a+(1 if k % 2 else -1)*rng.uniform(.2, .6), rng.uniform(16., 26.), 6.5, tint((44, 68, 38), rng.uniform(.62, 1.35)))
    _twig(pen, rng, OLIVE, (118, 130, 92), (126, 114, 92), 20, 30., 7.5, .75)
    _twig(pen, rng, MACCHIA, (74, 92, 44), (96, 78, 54), 17, 29., 13., .75)
    _twig(pen, rng, OLEANDER, (66, 96, 48), (96, 84, 58), 16, 40., 8., .7, ((228, 104, 142), 46, 11.))
    _twig(pen, rng, BROOM, (92, 116, 52), (92, 98, 52), 18, 30., 4., .6, ((246, 206, 44), 90, 6.5))
    x, y, w, h = AGAVE
    t = np.linspace(0., 1., 40)
    half = h*.47*np.clip(.55+.75*t-1.30*t**2.4, 0., 1.)**.9
    for f, colour in ((1., (190, 180, 112)), (.86, (104, 128, 108)), (.45, (122, 146, 122))):
        edge = np.concatenate((np.column_stack((x+t*w, y+h/2.-f*half)), np.column_stack((x+t*w, y+h/2.+f*half))[::-1]))
        pen.polygon([tuple(p*SCALE) for p in edge], colour)
    pen.polygon([tuple(np.array(p)*SCALE) for p in ((x+w*.955, y+h/2-4), (x+w, y+h/2), (x+w*.955, y+h/2+4))], (74, 52, 38))
    x, y, w, h = PAD
    pen.ellipse((x*SCALE, y*SCALE, (x+w)*SCALE, (y+h)*SCALE), (112, 138, 74))
    pen.ellipse(((x+10)*SCALE, (y+8)*SCALE, (x+w-14)*SCALE, (y+h-14)*SCALE), (124, 152, 82))
    for i in range(9):
        for j in range(6):
            q = np.array([x+(i+.5+.5*(j % 2))*w/9.5, y+(j+.5)*h/6.])
            if ((q[0]-x-w/2)/(w/2))**2+((q[1]-y-h/2)/(h/2))**2 < .86:
                pen.ellipse([tuple((q-1.6)*SCALE), tuple((q+1.6)*SCALE)], (226, 214, 164))
    # build_tijuca.cane reads three barks at the right edge, 170 px apart, and plain tones at 680-880, 460-510.
    for k, colour in enumerate(((142, 98, 70), (150, 140, 122), (104, 84, 66))):
        top = 170*k
        pen.rectangle((892*SCALE, top*SCALE, 1024*SCALE, (top+170)*SCALE), colour)
        for _ in range(900):
            u, v = rng.integers(892, 1024), top+rng.integers(150)
            pen.line([(u*SCALE, v*SCALE), ((u+1)*SCALE, (v+rng.integers(5, 24))*SCALE)], tint(colour, rng.uniform(.62, 1.30)), SCALE)
    for k, colour in enumerate(((116, 92, 62), (206, 72, 58), (92, 78, 54))):
        pen.rectangle(((680+68*k)*SCALE, 460*SCALE, (746+68*k)*SCALE, 510*SCALE), colour)
    small = picture.resize((1024, 512), Image.Resampling.LANCZOS)
    # Clear pixels carry leaf green, so the smaller mipmaps show no dark rims.
    rgba = np.asarray(small).copy()
    rgba[rgba[..., 3] < 8, :3] = (82, 100, 56)
    Image.fromarray(rgba).save(folder/"amalfi.png")


def spray(part, base, along, side, length, width, patch, bend=.15, lod=0):
    """A card with one painted patch: its stem end at base, along its length, drooping by bend of it."""
    x, y, w, h = patch
    t = np.linspace(0., 1., (4, 3, 2)[lod])[:, None]
    s = np.linspace(-1., 1., 3 if lod == 0 else 2)
    mid = np.asarray(base)+t*length*np.asarray(along)-bend*length*t*t*UP
    p = mid[:, None]+s[None, :, None]*np.asarray(side)*width/2.-(.14*width*np.abs(s)**1.5)[None, :, None]*UP
    part.grid(p, np.stack(np.broadcast_arrays(x+t*w, y+(s+1.)*h/2.), axis=-1))


def _card(part, at, along, rng, size, patch, wide=.75, bend=.15, lod=0):
    """A spray at a point with a random roll about its axis."""
    along = along/np.linalg.norm(along)
    side = np.cross(along, rng.normal(0., 1., 3))
    side /= np.linalg.norm(side)
    spray(part, at-along*size*.35, along, side, size, size*wide, patch, bend, min(lod+1, 2))


def _crown(leaves, centre, radii, count, size, patch, rng, lod, bend=.15, floor=-1.):
    """Sprays all over an ellipsoid, pointing outwards. floor: lowest share of its height that carries leaves."""
    for k in range(count):
        f = (k+.5)/count
        high = 1.-(1.-floor)*f
        flat, a = np.sqrt(max(0., 1.-high*high)), k*2.39996
        d = axis(a)*flat+UP*high
        at = np.asarray(centre)+d*np.asarray(radii)*rng.uniform(.72, 1.)
        _card(leaves, at, d*.8+rng.normal(0., .35, 3), rng, size*rng.uniform(.8, 1.2), patch, bend=bend, lod=lod)


def pine(lod, wood, leaves, extra):
    """The umbrella pine of every view on this coast: a bare leaning trunk under a wide flat crown, 13 m tall."""
    rng = np.random.default_rng(12)
    t = np.linspace(0., 1., (14, 7, 4)[lod])[:, None]
    trunk = np.array([1.5, .3, 0.])*np.sin(1.9*t)*t+UP*(9.4*t-.4)
    cane(wood, trunk, .30-.13*t[:, 0]+.10*np.exp(-14.*t[:, 0]), (12, 7, 4)[lod], 0)
    fork = trunk[-1]
    clusters = []
    for k in range(13):
        a, r = k*2.39996, 3.9*np.sqrt((k+.4)/13.)
        end = fork+axis(a)*r+UP*(2.7-.055*r*r+rng.uniform(-.2, .2))
        clusters.append((end, 1.+.25*rng.random()))
        cane(wood, [fork-.5*UP, fork+.45*(end-fork)+.35*UP, end-.35*UP], [.13, .085, .035], (6, 4, 3)[lod], 0)
    for end, big in clusters:
        _crown(leaves, end+.1*UP, (1.62*big, 1.62*big, .74), (54, 26, 11)[lod], (1.02, 1.42, 2.1)[lod], NEEDLES, rng, lod, bend=.02, floor=-.35)


def cypress(lod, wood, leaves, extra):
    """An Italian cypress: a dark green column, 12 m tall."""
    rng = np.random.default_rng(31)
    cane(wood, [-.3*UP, .8*UP, 3.*UP], [.19, .15, .09], (8, 5, 3)[lod], 2)
    count = (330, 150, 58)[lod]
    for k in range(count):
        f = (k+.5)/count
        h = .35+11.*f
        r = .98*np.sin(np.clip(pi*(.12+.88*f**.72), 0., pi))**.62*(1.-.42*f)
        a = k*2.39996
        at = axis(a)*r*rng.uniform(.72, 1.)+UP*h
        _card(leaves, at, UP*1.0+axis(a)*.34+rng.normal(0., .10, 3), rng, (1.25, 1.75, 2.7)[lod]*rng.uniform(.8, 1.15), FROND, .55, 0., lod)


def olive(lod, wood, leaves, extra):
    """An old olive with a split, twisted trunk and a silver crown, 5.5 m tall."""
    rng = np.random.default_rng(8)
    for k in range(3):
        a = k*2.1
        top = axis(a)*rng.uniform(.6, 1.1)+UP*rng.uniform(2.1, 2.7)
        cane(wood, [axis(a)*.20-.3*UP, axis(a+.9)*.26+.7*UP, axis(a+.3)*.40+1.5*UP, top], [.24, .17, .13, .08], (8, 5, 3)[lod], 1)
        for j in range(3):
            end = top+axis(a+(j-1)*1.2)*rng.uniform(.7, 1.1)+UP*rng.uniform(.5, 1.2)
            cane(wood, [top, (top+end)/2.+.1*UP, end], [.07, .045, .02], (5, 3, 3)[lod], 1)
            _crown(leaves, end, (1.05, 1.05, .82), (32, 15, 6)[lod], (.95, 1.3, 2.0)[lod], OLIVE, rng, lod)


def _shrub(patches, seed, radii, size, counts):
    """A builder for a dense shrub over the given patches."""
    def build(lod, wood, leaves, extra):
        rng = np.random.default_rng(seed)
        for k in range(6):
            a = k*2.4
            end = axis(a)*rng.uniform(.4, .8)*radii[0]+UP*rng.uniform(.6, 1.1)*radii[2]
            cane(wood, [-.2*UP, axis(a)*.2+.3*end, end], [.05, .035, .015], (5, 3, 3)[lod], 2)
        count = counts[lod]
        for k in range(count):
            f = (k+.5)/count
            high, a = 1.-1.25*f, k*2.39996
            d = axis(a)*np.sqrt(max(0., 1.-high*high))+UP*high
            at = d*np.asarray(radii)*rng.uniform(.62, 1.)+.62*radii[2]*UP
            _card(leaves, at, d*.8+rng.normal(0., .35, 3), rng, size*(1., 1.35, 1.95)[lod]*rng.uniform(.8, 1.2), patches[k % len(patches)], lod=lod)
    return build


def agave(lod, wood, leaves, extra):
    """A century plant, 1.6 m tall: a rosette of thick blue-green blades."""
    rng = np.random.default_rng(3)
    x, y, w, h = AGAVE
    count = (30, 20, 12)[lod]
    for k in range(count):
        f = k/(count-1.)
        a, rise = k*2.39996, .18+1.25*f
        out, reach = axis(a), rng.uniform(1.35, 1.7)*(1.-.22*f)
        t = np.linspace(0., 1., (7, 4, 3)[lod])[:, None]
        angle = rise-.75*t*(1.-.6*f)
        mid = out*.08+reach*(t*np.cos(angle)*out+t*np.sin(angle)*UP)+.05*UP
        side = np.cross(out, UP)
        s = np.linspace(-1., 1., 3)
        wide = .17*np.sin(pi*np.clip(.16+.84*t[:, 0], 0., 1.))**.6
        p = mid[:, None]+(s[None]*wide[:, None])[..., None]*side+(.10*s[None]**2)[..., None]*UP
        leaves.grid(p, np.stack(np.broadcast_arrays(x+t*w, y+(s+1.)*h/2.), axis=-1))


def pear(lod, wood, leaves, extra):
    """A prickly pear, 2.4 m tall: flat pads growing out of one another, red fruit on their rims."""
    rng = np.random.default_rng(5)
    x, y, w, h = PAD
    n = (12, 7, 5)[lod]
    turn = np.linspace(0., tau, n+1)

    def pad(foot, way, face, size):
        """One pad from its foot along way; returns points of its rim."""
        side = np.cross(way, face)
        rows = []
        for r, bulge in ((1., 0.), (.62, .055), (0., .075)) if lod == 0 else ((1., 0.), (0., .07)):
            rows.append([(r, bulge, a) for a in turn])
        for sign in (-1, 1):
            p = np.array([[foot+way*size*(.52+.5*r*np.cos(a))+side*size*.36*r*np.sin(a)+face*sign*b*size for r, b, a in row] for row in rows])
            uv = np.array([[(x+w*(.5+.48*r*np.cos(a)), y+h*(.5+.47*r*np.sin(a))) for r, b, a in row] for row in rows])
            leaves.grid(p, uv)
        return [(foot+way*size*(.52+.5*np.cos(a))+side*size*.36*np.sin(a), way*np.cos(a)+side*np.sin(a)) for a in np.linspace(-1.1, 1.1, 5)]
    stack = [(axis(k*1.7)*.25-.1*UP, UP+.35*axis(k*1.7), .62, 0) for k in range(4)]
    while stack:
        foot, way, size, depth = stack.pop()
        way = way/np.linalg.norm(way)
        face = np.cross(way, axis(rng.uniform(0., tau)))
        face /= np.linalg.norm(face)
        rim = pad(foot, way, face, size)
        if depth < 2:
            for k in rng.choice(5, 2 if depth else 3, replace=False):
                p, out = rim[k]
                stack.append((p, out+.5*UP+rng.normal(0., .25, 3), size*rng.uniform(.74, .92), depth+1))
        elif lod < 2:
            for p, out in rim[1:4]:
                cane(extra, [p, p+.05*out, p+.10*out], [.022, .034, .012], 5, 4)


SPECIES = {"amalfi_pine": pine, "amalfi_cypress": cypress, "amalfi_olive": olive,
           "amalfi_macchia": _shrub((MACCHIA, MACCHIA, OLIVE), 21, (1.2, 1.2, .95), .85, (120, 56, 24)),
           "amalfi_oleander": _shrub((OLEANDER, OLEANDER, OLEANDER, MACCHIA), 22, (1.25, 1.25, 1.5), 1.0, (140, 64, 28)),
           "amalfi_broom": _shrub((BROOM,), 23, (.95, .95, .95), .95, (90, 44, 20)), "amalfi_agave": agave, "amalfi_pear": pear}


def _studio(bpy, mat, places):
    """Export the middle level of every plant, each at the origin, as the kit that Track Studio and the Editor place."""
    copies = []
    for name, x in zip(SPECIES, places):
        paint = mat.copy()
        paint.name = name.removeprefix("amalfi_")
        for source in bpy.data.collections[f"{name} | LOD 1"].objects:
            plant = source.copy()
            plant.data = source.data.copy()
            plant.data.materials.clear()
            plant.data.materials.append(paint)
            plant.location.x -= x
            bpy.context.scene.collection.objects.link(plant)
            copies.append(plant)
    for thing in bpy.context.view_layer.objects:
        thing.select_set(thing in copies)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/"assets/music/amalfi_plants.glb"), use_selection=True, export_yup=True)
    for plant in copies:
        bpy.data.objects.remove(plant)


def gallery(folder):
    """Model the levels in Blender, export each at its own foot and save the editable gallery."""
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    image = bpy.data.images.load(str(folder/"amalfi.png"))
    image.pack()
    image.filepath = "//amalfi.png"
    image.packed_files[0].filepath = image.filepath
    mat = bpy.data.materials.new("Amalfi plants")
    if not mat.node_tree:
        mat.use_nodes = True
    sheet = mat.node_tree.nodes.new("ShaderNodeTexImage")
    sheet.image = image
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .8
    for channel, socket in (("Color", "Base Color"), ("Alpha", "Alpha")):
        mat.node_tree.links.new(sheet.outputs[channel], shader.inputs[socket])
    places = (-15., -7.5, -2.5, 2.6, 6., 9.2, 12., 15.)
    for (name, build), x in zip(SPECIES.items(), places):
        for lod in range(3):
            col = bpy.data.collections.new(f"{name} | LOD {lod}")
            scene.collection.children.link(col)
            parts = [Part(), Part(), Part()]
            build(lod, *parts)
            for label, part in zip(("Stipe", "Leaves", "Extra"), parts):
                if part.p:
                    part.link(label, col, mat, x)
            export(col, folder/f"{name}{lod}.npz")
            col.hide_viewport = col.hide_render = bool(lod)
    scene.world = bpy.data.worlds.new("Coast")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.58, .74, .94, 1.)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"song-amalfi-plants.blend"), compress=True, relative_remap=False)
    _studio(bpy, mat, places)
    bpy.ops.object.camera_add(location=(-1., -26., 5.))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (Vector((-1., 0., 5.4))-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 26.
    bpy.ops.object.light_add(type="SUN", rotation=(.75, -.56, .04))
    bpy.context.object.data.energy = 3.2
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.transparent_max_bounces = 32
    scene.render.resolution_x, scene.render.resolution_y = 1900, 800
    scene.render.filepath = str(ROOT/"out/music/amalfi-plants.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    if "bpy" in sys.modules:
        gallery(Path(sys.argv[-1]))
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            paint(path)
            subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--", temp], check=True)
            for species in SPECIES:
                package(path, species, "amalfi_plants", "amalfi.png")
