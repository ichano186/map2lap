"""Blender plant gallery with three TreeFX levels per species. Run with the project Python."""

from math import cos, sin, pi, tau
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
from build_datepalms import Part, export, package

UP = np.array([0., 0., 1.])


def axis(angle):
    return np.array([cos(angle), sin(angle), 0.])


def tint(base, amount):
    return tuple(int(min(255., n*amount)) for n in base)


def paint(folder):
    """Paint the two different crowns, split banana leaves and the marks left on shed leaf bases."""
    from PIL import Image, ImageDraw

    rng = np.random.default_rng(576)
    picture = Image.new("RGBA", (1024, 512))
    pen = ImageDraw.Draw(picture)
    for sign in (-1, 1):
        for x in range(604, 53, -7):
            extent = (1.-((x-330)/320)**2)**.55*rng.uniform(56, 79)
            tip = (x+53, 83+sign*extent)
            pen.polygon([(x-6, 82), (x+9, 82), tip], tint((55, 121, 48), rng.uniform(.68, 1.21)))
            pen.line([(x, 82), tip], (120, 166, 68))
    pen.polygon([(4, 78), (664, 83), (4, 87)], (173, 174, 76))
    # Two leaves with different tears in the lamina. The veins follow each side of the central rib.
    for y, base in ((258, (106, 156, 50)), (428, (51, 104, 49))):
        for sign in (-1, 1):
            for x in range(631, 64, -3):
                w = 76.*sin(pi*(x-60)/580)**.32
                if rng.random() < .05:
                    w *= rng.uniform(.12, .89)
                end = x+.39*w, y+sign*w
                pen.polygon([(x-2, y), (x+2, y), end, (end[0]-3, end[1])],
                            tint(base, rng.uniform(.8, 1.18)+.08*sign))
                pen.line([(x, y), end], tint(base, 1.18))
            pen.polygon([(4, y-5), (656, y), (4, y+5)], (176, 184, 82))
        pen.line([(4, y), (625, y)], (216, 205, 132), 2)
    for y, base in ((114, (79, 132, 65)), (344, (113, 154, 80))):
        for k in range(9):
            a = tau*k/9
            reach = rng.uniform(86., 106.)
            direction = axis(a)[:2]
            side = axis(a+.5*pi)[:2]
            def point(t, u):
                return tuple([778., y]+t*reach*direction+u*side)
            profile = [(0., 0.), (.29, 10.), (.64, 15.), (.91, 9.), (1., 0.)]
            for sign in (-1, 1):
                pen.polygon([point(t, u*sign) for t, u in profile], tint(base, 1.+.14*sign))
                for start in range(15, 80, 8):
                    pen.line([point(start/100, 0), point(start/100+.13, sign*10)], tint(base, 1.28))
            pen.line([point(0., 0.), point(.88, 0.)], (183, 190, 90), 2)
    for k, colour in enumerate(((112, 111, 85), (135, 141, 54), (134, 139, 112))):
        y = 170*k
        pen.rectangle((892, y, 1024, y+170), colour)
        for j in range(300):
            x, v = rng.integers(892, 1024), y+rng.integers(145)
            pen.line([(x, v), (x+1, v+rng.integers(6, 26))], tint(colour, rng.uniform(.52, 1.4)), 2)
        for j in range(4 if k != 1 else 1):
            v = y+36*j+19
            pen.line([(892, v), (981, v+4), (1024, v)], tint(colour, .43), 4)
            pen.line([(892, v-2), (981, v+2), (1024, v-2)], tint(colour, 1.24), 2)
    # Green crownshaft, violet fruit and old ochre leaf bases.
    for k, colour in enumerate(((91, 119, 43), (46, 26, 42), (154, 104, 58))):
        pen.rectangle((680+68*k, 460, 746+68*k, 510), colour)
    picture.save(folder/"tijuca.png")


def cane(part, centres, radii, sides, bark):
    """Sweep tapering rings along the curved trunk, branch or petiole."""
    centres = np.asarray(centres)
    angles = np.linspace(0., tau, sides+1)
    w = np.gradient(centres, axis=0)
    w /= np.linalg.norm(w, axis=1, keepdims=True)
    ref = axis(0.) if abs(w[0, 0]) < .8 else UP
    a = np.cross(w, ref)
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    b = np.cross(w, a)
    p = centres[:, None, :] + np.asarray(radii)[:, None, None]*(
        np.cos(angles)[:, None]*a[:, None, :] + np.sin(angles)[:, None]*b[:, None, :])
    v = np.linspace(159., 8., len(p))[:, None] + bark*170.
    uv = np.stack(np.broadcast_arrays(899.+angles*119./tau, v), axis=-1)
    if bark >= 3:
        uv[:] = [710.+68.*(bark-3), 482.]
    part.grid(p, uv)


def blade(part, base, angle, reach, width, lift, fall, lod, patch):
    """A drooping midrib with independently curled edges, in metres above the gallery floor."""
    t = np.linspace(0., 1., (14, 7, 4)[lod])[:, None]
    u = np.linspace(-1., 1., (5, 3, 2)[lod])
    mid = base + reach*(.26*t+.74*t**1.6)*axis(angle) + (lift*t-fall*t**2.25)*UP
    span = width*(.36+.7*np.sin(t*pi)**.56)
    droop = span*((.45+.50*t)*abs(u)**1.4+.22*u*np.sin(9*t+angle))
    p = mid[:, None, :] + (u*span)[..., None]*axis(angle+.5*pi) - droop[..., None]*UP
    centre = (83, 258, 428)[patch]
    uv = np.stack(np.broadcast_arrays(5.+t*656., centre+u*80.), axis=-1)
    part.grid(p, uv)
    return mid


def jucara(lod, wood, leaves, fruit):
    """Solitary ringed stem, pendulous pinnae and purple fruit sprays under a green crownshaft."""
    rng = np.random.default_rng(737)
    t = np.linspace(0., 1., (24, 10, 5)[lod])
    stem = np.column_stack((.44*t*t, -.16*t, 9.2*t-.38))
    cane(wood, stem, .105+.08*np.exp(-17*t)+.014*np.cos(t*7), (15, 8, 5)[lod], 0)
    tip = stem[-1]+1.05*UP
    cane(wood, [stem[-1]-.1*UP, tip-.3*UP, tip], [.145, .148, .085], (14, 8, 5)[lod], 3)
    for k in range(15):
        f, a = k/14., k*2.4
        reach = (.91+2.35*sin(.75*pi*f))*rng.uniform(.90, 1.09)
        mid = blade(leaves, tip-f*.52*UP, a, reach, .44+.25*f, 3.2-.84*f, .44+4.*f, lod, 0)
        if lod < 2:
            cane(wood, mid, np.linspace(.044, .008, len(mid)), (5, 3)[lod], 3)
    if lod == 0:
        for i in range(7):
            a = i*2.4
            base = stem[-1]+.21*UP
            top = base + .44*axis(a)+.11*UP
            cane(wood, [base, top], [.046, .02], 6, 5)
            for k in range(9):
                end = top+rng.uniform(.09, .31)*axis(k*2.4)-rng.uniform(.48, .85)*UP
                cane(fruit, [top, .6*top+.4*end, end], [.015, .048, .012], 6, 4)


def banana(lod, wood, leaves, fruit):
    """A clump of three pseudostems. Young leaves stand vertically and old leaves split and hang low."""
    rng = np.random.default_rng(3954)
    for k, (offset, h) in enumerate(((0., 2.74), (.67, 1.6), (-.68, 1.1))):
        start = np.array([offset, .15*k, -.28])
        tip = start + h*UP+offset*.44*axis(.2)
        radius = .072*h
        cane(wood, [start, start+.6*(tip-start), tip], [radius*1.35, radius, .7*radius], (11, 6, 5)[lod], 1)
        for i in range(12 if not k else 8):
            f, angle = i/11., i*2.4+.92*k
            reach = h*(.23+.61*sin(f*pi*.85))*rng.uniform(.85, 1.13)
            mid = blade(leaves, tip-f*.23*h*UP, angle, reach, .167*h, h*(.91-.28*f), h*(.13+1.23*f),
                        lod, 1+(i % 3 == 0 or f > .64))
            if lod == 0:
                cane(wood, mid, np.linspace(.021, .003, len(mid)), 4, 3)
        if not k and lod < 2:
            stalk = tip+.65*axis(3.9)
            cane(wood, [tip, stalk, stalk-.88*UP], [.045, .031, .025], 6, 3)
            for j in range(5):
                for i in range(8):
                    axis_i = axis(i*tau/8+j*.36)
                    p = stalk - (.2+.12*j)*UP
                    cane(fruit, [p, p+.15*axis_i, p+.21*axis_i+.115*UP], [.02, .046, .016], 5, 1)
            cane(fruit, [stalk-.82*UP, stalk-.96*UP, stalk-1.11*UP], [.02, .09, .025], 8, 4)


def embauba(lod, wood, leaves, fruit):
    """Forked pale stems with fans of deeply lobed leaves at the branch tips."""
    rng = np.random.default_rng(496)
    stem = np.array([[0., 0., -.4], [.18, .04, 1.3], [.36, .12, 3.7], [.29, .06, 5.5], [.44, .31, 7.6]])
    cane(wood, stem, [.32, .196, .152, .134, .082], (12, 7, 5)[lod], 2)
    for i in range(11):
        a, t = i*2.4, i/10
        z = 3.95+3.45*t
        base = np.array([np.interp(z, stem[:, 2], col) for col in stem.T])
        end = base+axis(a)*(2.65-1.64*t)*rng.uniform(.8, 1.2)+(2.81+.4*sin(i*1.7))*UP
        bend = base+.36*(end-base)+axis(a)*.47-.43*UP
        cane(wood, [base, bend, end], [.112-.039*t, .069, .042], (9, 5, 4)[lod], 2)
        for fork in (-1, 1):
            start = end+.18*(bend-end)
            head = end+axis(a+fork*1.35)*.75 + rng.uniform(-.27, .7)*UP
            cane(wood, [start, head], [.061, .031], (7, 4, 3)[lod], 2)
            for j in range((13, 9, 5)[lod]):
                turn = a+2.4*j
                f = j/(13, 9, 5)[lod]
                neck = head+axis(turn)*(.32+.45*f)+(.72-1.06*f)*UP
                if lod == 0:
                    cane(wood, [head, neck], [.017, .011], 4, 3)
                grid = np.linspace(-1., 1., (4, 3, 2)[lod])
                r = (.52, .66, .84)[lod]
                u, v = np.meshgrid(grid, grid)
                p = (neck+r*u[..., None]*axis(turn)+r*v[..., None]*axis(turn+.5*pi)
                     + (r*u*(.66-1.37*f)-.13*(v*v+u*u))[..., None]*UP)
                uv = np.stack((778.+107.*u, 114.+230*(j % 4 == 2)+107.*v), axis=-1)
                leaves.grid(p, uv)


SPECIES = {"rio_jucara": jucara, "rio_banana": banana, "rio_embauba": embauba}


def gallery(folder):
    """Keep the upright gallery editable. Export each LOD at its own foot."""
    import bpy
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    image = bpy.data.images.load(str(folder/"tijuca.png"))
    image.pack()
    image.filepath = "//tijuca.png"
    image.packed_files[0].filepath = image.filepath
    mat = bpy.data.materials.new("Mata Atlântica")
    mat.use_nodes = True
    sheet = mat.node_tree.nodes.new("ShaderNodeTexImage")
    sheet.image = image
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .83
    for channel, socket in (("Color", "Base Color"), ("Alpha", "Alpha")):
        mat.node_tree.links.new(sheet.outputs[channel], shader.inputs[socket])
    for n, (name, build) in enumerate(SPECIES.items()):
        for lod in range(3):
            col = bpy.data.collections.new(f"{name} | LOD {lod}")
            scene.collection.children.link(col)
            parts = [Part(), Part(), Part()]
            build(lod, *parts)
            for label, part in zip(("Stipe & petioles", "Folhas", "Frutos"), parts):
                if part.p:
                    part.link(label, col, mat, 7.*(n-1))
            export(col, folder/f"{name}{lod}.npz")
            col.hide_viewport = col.hide_render = bool(lod)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.type = "MATERIAL"
            region = view.region_3d
            region.view_distance, region.view_location = 25., (0., 0., 6.)
            region.view_rotation = Vector((-.14, -1., -.052)).to_track_quat("Z", "Y")
    scene.world = bpy.data.worlds.new("Serra")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.58, .74, .94, 1.)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"song-tijuca.blend"), compress=True, relative_remap=False)
    bpy.ops.object.camera_add(location=(3., -26., 6.))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (Vector((.25, 0., 6.))-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 35.
    bpy.ops.object.light_add(type="SUN", rotation=(.75, -.56, .04))
    bpy.context.object.data.energy = 3.2
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 6
    scene.cycles.transparent_max_bounces = 32
    scene.render.resolution_x, scene.render.resolution_y = 1500, 920
    scene.render.filepath = str(ROOT/"out/music/favelas-tijuca.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    if "bpy" in sys.modules:
        gallery(Path(sys.argv[-1]))
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            paint(path)
            subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1",
                            "-P", __file__, "--", temp], check=True)
            for species in SPECIES:
                package(path, species, "tijuca", "tijuca.png")
