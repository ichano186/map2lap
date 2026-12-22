"""Bamboo, fan palms and cliff bushes of Ha Long for TreeFX. Run with the project Python: build_halong_plants.py

Three levels per species over one painted atlas, packed like the Tijuca plants into assets/music/halong_*.bin.
The atlas, 1024 x 512: a bamboo spray (left), a fan palm leaf (middle), a twig of round leaves (right), canes below.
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
from build_tijuca import UP, axis, cane, tint  # noqa: E402

SCALE = 4      # painted this much larger than the atlas, so blade edges stay smooth
SPRAYS = ((8, 8, 330, 190), (8, 206, 330, 190), (346, 8, 260, 300), (616, 8, 260, 190), (616, 206, 260, 190))


def lance(pen, base, angle, length, width, colour):
    """One leaf blade with a lighter midrib, from base at angle, in atlas pixels."""
    a, s = np.array([cos(angle), sin(angle)]), np.array([-sin(angle), cos(angle)])
    base = np.asarray(base, float)
    ts = np.linspace(0., 1., 9)
    wide = width*np.sin(pi*ts**.62)
    droop = np.array([0., .12*length])*ts[:, None]**2
    mid = base+a*length*ts[:, None]+droop
    for sign, tone in ((-1, .88), (1, 1.10)):
        edge = np.concatenate((mid, (mid+sign*s*wide[:, None]/2.)[::-1]))*SCALE
        pen.polygon([tuple(p) for p in edge], tint(colour, tone))
    pen.line([tuple(p) for p in mid*SCALE], tint(colour, 1.34), SCALE//2)


def paint(folder):
    """Paint the leaf sprays and the canes."""
    from PIL import Image, ImageDraw
    rng = np.random.default_rng(1967)
    picture = Image.new("RGBA", (1024*SCALE, 512*SCALE))
    pen = ImageDraw.Draw(picture)
    for (x, y, w, h), base in zip(SPRAYS[:2], ((60, 88, 34), (86, 102, 42))):
        # A twig along the middle carries alternating lances that hang forwards.
        pen.line([(x*SCALE, (y+h/2)*SCALE), ((x+w*.82)*SCALE, (y+h/2)*SCALE)], (134, 136, 70), 3*SCALE)
        for k in range(34):
            t = k/33.
            side = 1 if k % 2 else -1
            root = (x+4+w*.80*t, y+h/2)
            lance(pen, root, side*rng.uniform(.35, 1.05)*(1.-.45*t), min(rng.uniform(62., 92.), w-(root[0]-x)-6), rng.uniform(9., 13.),
                  tint(base, rng.uniform(.72, 1.22)))
    x, y, w, h = SPRAYS[2]
    hub = (x+w/2, y+h*.52)
    for k in range(38):
        a = -pi/2+(k-18.5)*.142
        lance(pen, hub, a, rng.uniform(104., 122.)*(1. if abs(k-18.5) < 14 else .84), 13., tint((64, 94, 40), rng.uniform(.75, 1.2)))
    pen.line([(hub[0]*SCALE, hub[1]*SCALE), (hub[0]*SCALE, (y+h)*SCALE)], (140, 146, 78), 5*SCALE)
    for (x, y, w, h), base in zip(SPRAYS[3:], ((50, 76, 33), (70, 92, 39))):
        for fork in range(9):
            a = rng.uniform(-.75, .75)
            root = np.array([x+4., y+h/2.])
            end = root+np.array([cos(a), sin(a)*.62])*rng.uniform(.55, .82)*w
            pen.line([tuple(root*SCALE), tuple(end*SCALE)], (92, 78, 52), 2*SCALE)
            for k in range(17):
                t = .22+.78*k/16.
                p = root+(end-root)*t
                lance(pen, p, a+(1 if k % 2 else -1)*rng.uniform(.5, 1.25), rng.uniform(24., 38.), rng.uniform(13., 19.), tint(base, rng.uniform(.68, 1.26)))
    # build_tijuca.cane takes its bark from three strips at the right edge, 170 px apart, and plain tones at 680-880, 460-510.
    for k, colour in enumerate(((132, 146, 62), (118, 108, 92), (96, 82, 66))):
        y = 170*k
        pen.rectangle((892*SCALE, y*SCALE, 1024*SCALE, (y+170)*SCALE), colour)
        for _ in range(900):
            u, v = rng.integers(892, 1024), y+rng.integers(150)
            pen.line([(u*SCALE, v*SCALE), ((u+1)*SCALE, (v+rng.integers(5, 24))*SCALE)], tint(colour, rng.uniform(.68, 1.28)), SCALE)
        if not k:
            for j in range(6):
                v = y+14+28*j
                pen.rectangle((892*SCALE, v*SCALE, 1024*SCALE, (v+2)*SCALE), tint(colour, .46))
                pen.rectangle((892*SCALE, (v+2)*SCALE, 1024*SCALE, (v+5)*SCALE), (196, 196, 150))
    for k, colour in enumerate(((112, 128, 52), (150, 140, 84), (92, 78, 54))):
        pen.rectangle(((680+68*k)*SCALE, 460*SCALE, (746+68*k)*SCALE, 510*SCALE), colour)
    small = picture.resize((1024, 512), Image.Resampling.LANCZOS)
    # Clear pixels carry leaf green, so the smaller mipmaps show no dark rims.
    rgba = np.asarray(small).copy()
    rgba[rgba[..., 3] < 8, :3] = (92, 118, 50)
    Image.fromarray(rgba).save(folder/"halong.png")


def spray(part, base, along, side, length, width, patch, bend=.25, lod=0):
    """A card with one painted spray: its stem end at base, along its length, drooping by bend of it."""
    x, y, w, h = SPRAYS[patch]
    t = np.linspace(0., 1., (4, 3, 2)[lod])[:, None]
    s = np.linspace(-1., 1., 3 if lod == 0 else 2)
    mid = np.asarray(base)+t*length*np.asarray(along)-bend*length*t*t*UP
    p = mid[:, None]+s[None, :, None]*np.asarray(side)*width/2.-(.16*width*np.abs(s)**1.5)[None, :, None]*UP
    uv = np.stack(np.broadcast_arrays(x+t*w, y+(s+1.)*h/2.), axis=-1)
    part.grid(p, uv)


def bamboo(lod, wood, leaves, extra):
    """A clump of thirty canes that arch outwards under their feathery tops, 13 m tall."""
    rng = np.random.default_rng(41)
    canes = (30, 16, 8)[lod]
    order = np.random.default_rng(7).permutation(30)[:canes]
    for k in range(30):
        a, r = rng.uniform(0., tau), 1.05*rng.uniform(0., 1.)**.5
        h, lean = rng.uniform(8.6, 13.2), rng.uniform(1.0, 3.9)
        out = axis(a+rng.uniform(-.5, .5))
        thick = rng.uniform(.040, .062)
        turns = rng.uniform(0., tau, 40)
        if k not in order:
            continue
        t = np.linspace(0., 1., (13, 7, 4)[lod])[:, None]
        line = r*axis(a)-.3*UP+out*lean*t**2.6+UP*h*(t-.13*t**4)
        cane(wood, line, (thick*(1.12 if lod else 1.)*(1.-.82*t[:, 0]**1.4)), (7, 4, 3)[lod], 0)
        for j in range((17, 11, 8)[lod]):
            f = .30+.70*(j+.5)/(17, 11, 8)[lod]
            at = np.array([np.interp(f, t[:, 0], c) for c in line.T])
            turn = axis(turns[j])
            along = turn*.86+UP*rng.uniform(.0, .45)+out*.25
            along /= np.linalg.norm(along)
            across = np.cross(along, UP)
            across /= np.linalg.norm(across)
            size = (1.15, 1.45, 2.1)[lod]*rng.uniform(.8, 1.25)*(1.12-.35*f)
            spray(leaves, at, along, across, size*1.5, size*.92, j % 2, rng.uniform(.25, .55), lod)
            if lod == 0:
                tilt = across*.35+np.cross(across, along)*.94
                spray(leaves, at+.15*along, along, tilt, size*1.25, size*.75, (j+1) % 2, .3, 1)


def fan(lod, wood, leaves, extra):
    """A fan palm of the limestone cliffs, 6 m tall on a slim leaning stem."""
    rng = np.random.default_rng(77)
    t = np.linspace(0., 1., (14, 7, 4)[lod])[:, None]
    stem = np.array([.9, .1, 0.])*t**1.8+UP*(5.0*t-.3)
    cane(wood, stem, .10+.05*np.exp(-9.*t[:, 0]), (10, 6, 4)[lod], 1)
    tip = stem[-1]
    for k in range((30, 20, 12)[lod]):
        f = k/((30, 20, 12)[lod]-1.)
        out = axis(k*2.4)
        rise = 1.25-1.9*f
        reach = rng.uniform(.8, 1.15)
        head = tip+out*reach*(.45+.55*f)+UP*reach*rise*.9
        cane(wood, [tip, (tip+head)/2.+.08*UP, head], [.02, .015, .011], (4, 3, 3)[lod], 3)
        way = head-tip
        way /= np.linalg.norm(way)
        side = np.cross(way, UP)
        side /= max(np.linalg.norm(side), 1e-6)
        x, y, w, h = SPRAYS[2]
        grid = np.linspace(-1., 1., (5, 3, 2)[lod])
        v = np.linspace(0., 1., (4, 3, 2)[lod])[:, None]
        size = rng.uniform(1.5, 1.9)
        p = head-way*.45*size+way[None, None]*(v[..., None]*size)+side*(grid[None, :, None]*size*.46)-UP*((.30*grid[None]**2+.42*v**2.2)*size*.55)[..., None]
        uv = np.stack(np.broadcast_arrays(x+(grid[None]+1.)*w/2., y+h-v*h), axis=-1)
        leaves.grid(p, uv)


def bush(lod, wood, leaves, extra):
    """A gnarled shrub that roots in limestone cracks: 3 m of dense round-leaved twigs that hang over the edge."""
    rng = np.random.default_rng(23)
    for k in range(7):
        a = k*2.4
        end = axis(a)*rng.uniform(.5, 1.0)+UP*rng.uniform(1.1, 2.1)
        cane(wood, [-.3*UP, axis(a)*.25+.3*UP, end-.5*UP], [.07, .045, .02], (6, 4, 3)[lod], 2)
    count = (150, 74, 34)[lod]
    for k in range(count):
        f = (k+.5)/count
        a, high = k*2.39996, 1.-1.5*f
        flat = np.sqrt(max(0., 1.-high*high))
        d = axis(a)*flat+UP*high
        r = rng.uniform(.62, 1.)
        at = d*[1.15*r, 1.15*r, .85*r]+.85*UP
        along = d*.8+rng.normal(0., .35, 3)-.15*UP
        along /= np.linalg.norm(along)
        side = np.cross(along, rng.normal(0., 1., 3))
        side /= np.linalg.norm(side)
        size = (.95, 1.25, 1.75)[lod]*rng.uniform(.8, 1.2)
        spray(leaves, at-along*size*.4, along, side, size, size*.75, 3+(k % 3 == 0), .15, min(lod+1, 2))


SPECIES = {"halong_bamboo": bamboo, "halong_fan": fan, "halong_bush": bush}


def gallery(folder):
    """Model the levels in Blender, export each at its own foot and save the editable gallery."""
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    image = bpy.data.images.load(str(folder/"halong.png"))
    image.pack()
    image.filepath = "//halong.png"
    image.packed_files[0].filepath = image.filepath
    mat = bpy.data.materials.new("Ha Long plants")
    if not mat.node_tree:
        mat.use_nodes = True
    sheet = mat.node_tree.nodes.new("ShaderNodeTexImage")
    sheet.image = image
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .8
    for channel, socket in (("Color", "Base Color"), ("Alpha", "Alpha")):
        mat.node_tree.links.new(sheet.outputs[channel], shader.inputs[socket])
    for n, (name, build) in enumerate(SPECIES.items()):
        for lod in range(3):
            col = bpy.data.collections.new(f"{name} | LOD {lod}")
            scene.collection.children.link(col)
            parts = [Part(), Part(), Part()]
            build(lod, *parts)
            for label, part in zip(("Stipe", "Leaves", "Extra"), parts):
                if part.p:
                    part.link(label, col, mat, 11.*(n-.8))
            export(col, folder/f"{name}{lod}.npz")
            col.hide_viewport = col.hide_render = bool(lod)
    scene.world = bpy.data.worlds.new("Bay")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.58, .74, .94, 1.)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"song-halong-plants.blend"), compress=True, relative_remap=False)
    bpy.ops.object.camera_add(location=(2., -28., 6.))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (Vector((2., 0., 6.))-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 32.
    bpy.ops.object.light_add(type="SUN", rotation=(.75, -.56, .04))
    bpy.context.object.data.energy = 3.2
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.transparent_max_bounces = 32
    scene.render.resolution_x, scene.render.resolution_y = 1500, 920
    scene.render.filepath = str(ROOT/"out/music/halong-plants.png")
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
                package(path, species, "halong_plants", "halong.png")
