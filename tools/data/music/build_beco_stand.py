"""Build the grandstand of Favelas: blender -b -P tools/data/music/build_beco_stand.py [-- --preview DIR]

Writes assets/music/beco_grandstand.glb with the paint sheet of beco.glb, which build_beco.py makes. In Blender metres X runs along the
road, Y points to it and Z up. The front stands at Y = 0 and the rows rise away from it, so the exported model faces -Z as the other stands.

A neighbourhood stand poured by hand: nine painted concrete rows between raw brick walls, murals along the front, a patchwork of
corrugated sheets on steel posts, water tanks on the roof, bunting and the loudspeakers of a baile. The board (material banner) carries the title.
"""
from math import sin
from pathlib import Path
import json
import struct
import sys
import tempfile

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blendkit as bk  # noqa: E402
import build_beco as beco  # noqa: E402

OUT = beco.ASSETS/"music/beco_grandstand.glb"
LENGTH, ROWS, RISE, TREAD = 72., 9, .44, .86
PLINTH, FIRST, DEEP = 1.1, 1., -3.      # Floor of the first row, its distance from the front, foot of the walls below the road.
BACK = -(FIRST+TREAD*ROWS)
BLOCK = 12.                             # An aisle runs up between two blocks.
PAINTS = ("gold", "teal", "red", "blue", "emerald", "orange")


def sheet_image(folder):
    """The paint sheet inside beco.glb as a file."""
    with open(beco.ASSETS/"music/beco.glb", "rb") as f:
        f.read(12)
        document = json.loads(f.read(struct.unpack("<II", f.read(8))[0]))
        data = f.read(struct.unpack("<II", f.read(8))[0])
    view = document["bufferViews"][document["images"][0]["bufferView"]]
    start = view.get("byteOffset", 0)
    path = Path(folder, "beco.jpg")
    path.write_bytes(data[start:start+view["byteLength"]])
    return path


def tiled(b, key, x0, x1, y, z0, z1, d, w=2., h=1.5, pick=None):
    """A wall across X in pieces no larger than w by h, so the paint keeps its scale."""
    nx, nz = max(1, round((x1-x0)/w)), max(1, round((z1-z0)/h))
    for i in range(nx):
        for j in range(nz):
            b.box(pick(i, j) if pick else key, x0+(i+.5)*(x1-x0)/nx, y, z0+(j+.5)*(z1-z0)/nz, (x1-x0)/nx, d, (z1-z0)/nz)


def roof_at(y):
    """Height of the roof, which falls towards the back."""
    return 8.7+.17*(y-1.4)


def terraces(b, rng):
    """The rows with a bench each, and half steps in the aisles."""
    for r in range(ROWS):
        y, z = -(FIRST+TREAD*r), PLINTH+RISE*(r+1)
        for i in range(36):
            x = -LENGTH/2+2*i+1
            b.box("concrete" if rng.random() < .8 else "stain", x, y-TREAD/2, z-RISE/2, 2., TREAD, RISE)
        for k in range(6):
            x0 = -LENGTH/2+k*BLOCK+(.35 if k == 0 else .7)
            x1 = -LENGTH/2+(k+1)*BLOCK-(.35 if k == 5 else .7)
            n = 6
            for i in range(n):
                w = (x1-x0)/n
                key = PAINTS[k] if (r+i) % 5 or rng.random() < .4 else "cream"
                b.box(key, x0+(i+.5)*w, y-.56, z+.39, w-.035, .38, .07)
                b.box("stain", x0+(i+.5)*w, y-.56, z+.18, .16, .3, .36)
        for k in range(1, 6):
            b.box("gold" if r % 2 else "white", -LENGTH/2+k*BLOCK, y+.2, z-RISE*.75, 1.1, .4, RISE/2)
    # The floor in front of the first row.
    tiled(b, "concrete", -LENGTH/2, LENGTH/2, -(FIRST+.2)/2, PLINTH-.2, PLINTH, FIRST-.2, h=.2)
    b.commit("Concrete rows and benches")


def front(b):
    """A brick wall that reaches below the road, murals on it and a rail on top."""
    tiled(b, "brick", -LENGTH/2, LENGTH/2, -.14, DEEP, PLINTH+.75, .28, w=1.5, h=1.)
    tiled(b, "concrete", -LENGTH/2, LENGTH/2, -.14, PLINTH+.75, PLINTH+.87, .36, h=.12)
    low, high = .12, PLINTH+.66
    x = -LENGTH/2+.5
    for key, w in (("graffiti", 3.4), ("palm", 3.4), ("brick", 1.2), ("tucano", 6.4), ("graph", 3.4), ("shop", 1.7), ("graffiti", 3.4), ("palm", 3.4),
                   ("teal", 2.), ("tucano", 6.4), ("graph", 3.4), ("palm", 3.4), ("coco", 1.7), ("tucano", 6.4), ("graffiti", 3.4), ("menu", 1.7),
                   ("graph", 3.4), ("palm", 3.4), ("tucano", 6.4), ("graffiti", 3.4)):
        if key not in ("brick",):
            b.label(key, x+w/2, .012, (low+high)/2, w-.12, high-low)
        x += w
    for i in range(37):
        b.rod("navy", (-LENGTH/2+2*i*(LENGTH-.1)/LENGTH+.05, -.14, PLINTH+.85), (-LENGTH/2+2*i*(LENGTH-.1)/LENGTH+.05, -.14, PLINTH+1.35), .022, 6)
    b.rod("gold", (-LENGTH/2, -.14, PLINTH+1.35), (LENGTH/2, -.14, PLINTH+1.35), .032, 8)
    b.commit("Front wall and murals")


def sides(b, rng):
    """Unplastered brick between concrete columns, stepped at the ends and closed at the back."""
    for s in (-1, 1):
        x = s*(LENGTH/2+.13)
        for r in range(-1, ROWS):
            y = -(FIRST+TREAD*(r+.5)) if r >= 0 else -FIRST/2
            d, top = (TREAD if r >= 0 else FIRST), PLINTH+RISE*(r+1)+.95
            n = round(top-DEEP)
            for j in range(n):
                b.box("brick", x, y, DEEP+(j+.5)*(top-DEEP)/n, .26, d, (top-DEEP)/n)
            b.box("concrete", x, y, top+.05, .34, d, .1)
    y, top = BACK-.13, roof_at(BACK)-.35
    skins = ("brick", "brick", "brick", "stain", "cream", "teal")
    tiled(b, "brick", -LENGTH/2, LENGTH/2, y, DEEP, top, .22, w=1.5, h=1.,
          pick=lambda i, j: "brick" if rng.random() < .93 else skins[3+int(rng.integers(3))])
    for i in range(19):
        x = -LENGTH/2+4*i
        for z0 in np.arange(DEEP, top-.1, 1.8):
            z1 = min(z0+1.8, top)
            b.box("concrete", x, y-.02, (z0+z1)/2, .28, .32, z1-z0)
        # Starter bars wait for a next floor.
        for dx in (-.07, .07):
            b.rod("rust", (x+dx, y-.1, top), (x+dx*1.6, y-.12, top+.32+.2*rng.random()), .011, 5)
    for z in (1.4, 4.4, top):
        tiled(b, "concrete", -LENGTH/2, LENGTH/2, y-.02, z-.12, z+.12, .3, w=2., h=.24)
    for i, key in enumerate(("cafe", "graffiti", "fruits", "palm", "bar", "graph", "shop", "palm", "ice")):
        b.label(key, -32+8*i, y-.2, 2.9, 2.1, 1.9, rear=True)
    b.commit("Brick walls and columns")


def slab(b, key, x, w, y0, y1, lift, thick=.03):
    """A sheet lying on the slope of the roof. Its ribs run down the fall."""
    rings = [[(x-w/2, y, roof_at(y)+lift), (x+w/2, y, roof_at(y)+lift), (x+w/2, y, roof_at(y)+lift+thick), (x-w/2, y, roof_at(y)+lift+thick)]
             for y in (y0, y1)]
    b.m.grid(rings, key)


def roof(b, rng):
    """Steel posts and trusses under patched corrugated sheets."""
    front_y, back_y = 1.3, BACK-.7
    for i in range(10):
        x = -LENGTH/2+.3+i*(LENGTH-.6)/9
        b.rod("navy", (x, -.5, PLINTH), (x, -.5, roof_at(-.5)-.5), .085, 12)
        b.box("concrete", x, -.5, PLINTH+.12, .36, .36, .24)
        for lift in (-.5, -.1):
            b.rod("navy", (x, front_y-.2, roof_at(front_y-.2)+lift*(.35 if lift < -.2 else 1.)), (x, back_y+.5, roof_at(back_y+.5)+lift), .045, 8)
        ys = np.linspace(front_y-.3, back_y+.6, 9)
        for j in range(8):
            a, c = (-.45, -.1) if j % 2 else (-.1, -.45)
            b.rod("zinc", (x, ys[j], roof_at(ys[j])+a), (x, ys[j+1], roof_at(ys[j+1])+c), .026, 6)
        for d in (-1, 1):
            if abs(x+d*1.3) < LENGTH/2:
                b.rod("navy", (x, -.5, roof_at(-.5)-1.7), (x+d*1.3, -.5, roof_at(-.5)-.4), .04, 8)
    for y in np.linspace(front_y-.15, back_y+.3, 7):
        b.rod("metal", (-LENGTH/2-.3, y, roof_at(y)-.05), (LENGTH/2+.3, y, roof_at(y)-.05), .04, 6)
    b.commit("Posts and trusses")
    middle = (front_y+back_y)/2
    for i in range(73):
        x = -LENGTH/2-.0+i*LENGTH/72
        for y0, y1, lift in ((front_y, middle-.2, .03), (middle+.0, back_y, 0.)):
            key = "rib" if rng.random() < .72 else ("rust", "zinc", "teal", "cream", "metal")[int(rng.integers(5))]
            slab(b, key, x, 1.04, y0+rng.uniform(-.08, .08), y1, lift+.008*(i % 2)+rng.uniform(0, .006))
    # Tyres and blocks keep the sheets down in a storm.
    for _ in range(16):
        x, y = rng.uniform(-34, 34), rng.uniform(back_y+.8, front_y-.8)
        z = roof_at(y)+.1
        if rng.random() < .5:
            b.ring("tyre", (x, y, z+.06), .27, .085, "z", n=16)
        else:
            b.box("brick", x, y, z+.07, .4, .2, .19)
    # Water tanks on a brick base along the back wall.
    for x in (-27., -10.5, -8.7, 14., 30.):
        y = BACK+.9
        z = roof_at(y)
        # In courses that follow the slope, so none shows below the sheets.
        for d in (-.52, -.26, 0., .26, .52):
            low = roof_at(y+d)+.02
            b.box("brick", x, y+d, (low+z+.72)/2, 1.3, .26, z+.72-low)
        b.vase("blue", x, y, z+.72, [(.575, 0), (.62, .2), (.64, .22), (.62, .25), (.68, .6), (.7, .62), (.68, .65), (.73, .84), (.76, .88), (.57, .99), (.02, 1.02)], 20)
        b.pipe("cream", [(x, y-.75, z+.8), (x, y-1.05, z+.8), (x, y-1.05, z-.6)], .03, 6)
    b.commit("Corrugated roof and water tanks")


def bunting(b, rng):
    """Paper flags of a street party between the posts."""
    colours = ("red", "gold", "green", "blue", "pink", "white", "orange", "banana")
    for i in range(9):
        x0 = -LENGTH/2+.3+i*(LENGTH-.6)/9
        x1 = x0+(LENGTH-.6)/9
        for y, top, sag in ((-.35, 7.5, .75), (-3.6, 6.95, .55)):
            def level(t, top=top, sag=sag):
                return top-4*sag*t*(1-t)
            b.pipe("white", [(x0+(x1-x0)*t, y, level(t)) for t in np.linspace(0, 1, 13)], .008, 4)
            for j in range(20):
                t = (j+.5)/20
                x, z, sway = x0+(x1-x0)*t, level(t), .05*sin(3*j+i)
                k = len(b.m.vertices)
                key = colours[(j+3*i) % 8]
                # A flag with the cut lower edge of São João, a hair thick so it is closed.
                outline = ((-.13, 0), (.13, 0), (.13, -.34), (0, -.24), (-.13, -.34))
                for dy in (0, -.008):
                    b.m.vertices.extend((x+u, y+dy+sway*(-v/.34), z+v) for u, v in outline)
                b.m.faces += [tuple(k+n for n in range(5)), tuple(k+5+n for n in reversed(range(5)))]
                b.m.uv += [beco.SHEET.uv(key, .5+u, .5+v) for u, v in outline]+[beco.SHEET.uv(key, .5+u, .5+v) for u, v in reversed(outline)]
    b.commit("Bunting")


def party(b, rng):
    """The sound system at both ends, and parasols and crates on the rows."""
    for s in (-1, 1):
        for i in range(2):
            for j in range(3):
                x, z = s*(LENGTH/2-1.15-i*1.05), PLINTH+.52+j*1.04
                b.box("ink", x, -.98+.35, z, 1., .7, 1.0, .03)
                b.box(("red", "gold", "blue")[j], x, -.27, z, .95, .02, .95)
                b.box("black", x, -.262, z, .87, .02, .87)
                for r, thick, key in ((.33, .035, "rubber"), (.2, .03, "metal")):
                    b.ring(key, (x, -.24, z), r, thick, "y", n=12)
                b.round("silver", (x, -.24, z), (.1, .05, .1), n=10)
    for n, (block, row) in enumerate(((0, 2), (3, 4))):
        x = -LENGTH/2+BLOCK*(block+1)-.95
        y, z = -(FIRST+TREAD*(row+.16)), PLINTH+RISE*(row+1)
        shade, b.m = b.m, bk.Module()
        known = set(b.objects.objects)
        beco.parasol(b)
        for part in set(b.objects.objects)-known:
            for v in part.data.vertices:
                v.co = (x+.92*v.co.x, y+.92*v.co.y, z+.92*v.co.z)
        b.m = shade
        beco.crate(b, x-.55, y-.02, z, ("red", "green")[n])
    b.commit("Sound system, parasols and crates")


def banner():
    """The title board under the edge of the roof, a material of its own for the words of the track."""
    b = beco.Kit("grandstand", (0, 0, 0))
    y, z = 1.36, roof_at(1.3)-.72
    b.box("navy", 0, y, z, 12.4, .12, 1.5)
    for i, key in enumerate(("green", "gold")):
        tiled(b, key, -LENGTH/2-.3, LENGTH/2+.3, y-.03, z+.79+.13*i, z+.92+.13*i, .1, h=.13)
    for x in (-5.5, 0, 5.5):
        b.rod("navy", (x, y-.1, z+.7), (x, y-.9, z+.55), .035, 6)
    b.label("check", -6.95, y+.08, z, 1.3, 1.3)
    b.label("check", 6.95, y+.08, z, 1.3, 1.3)
    b.commit("Title board")
    mesh = bpy.data.meshes.new("banner")
    w, h, front_y = 11.6, 1.28, y+.075
    mesh.from_pydata([(w/2, front_y, z-h/2), (-w/2, front_y, z-h/2), (-w/2, front_y, z+h/2), (w/2, front_y, z+h/2)], [], [(3, 2, 1, 0)])
    mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", [0, 1, 1, 1, 1, 0, 0, 0])
    if mesh.polygons[0].normal.y < 0:
        mesh.flip_normals()
    board = bpy.data.materials.new("banner")
    board.diffuse_color = (.9, .85, .7, 1.)
    mesh.materials.append(board)
    obj = bpy.data.objects.new("banner", mesh)
    b.objects.objects.link(obj)


def preview(folder):
    """Views from the road, the side and the back."""
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device, scene.cycles.samples = "CPU", 24
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 1500, 800
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.55, .7, .9, 1)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.rotation_euler = 3.2, (.75, .15, 2.6)
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    bpy.ops.mesh.primitive_plane_add(size=400)
    for name, eye, target, lens in (("front", (-22, 30, 5), (0, 0, 4), 24), ("near", (-31, 9, 2.2), (-24, -4, 4.), 22),
                                    ("back", (30, -32, 9), (8, -8, 4), 26), ("rows", (-3, 1., 7.), (-14, -6, 3.5), 20)):
        camera.location = eye
        camera.rotation_euler = (Vector(target)-Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        camera.data.lens = lens
        scene.render.filepath = str(folder/(name+".png"))
        bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory() as temp:
        beco.bpy, beco.bk, beco.Vector = bpy, bk, Vector
        beco.SHEET = beco.Sheet(sheet_image(temp))
        rng = np.random.default_rng(2611)
        b = beco.Kit("grandstand", (0, 0, 0))
        terraces(b, rng)
        front(b)
        sides(b, rng)
        roof(b, rng)
        bunting(b, rng)
        party(b, rng)
        banner()
        objects = [o for o in bpy.data.objects if o.type == "MESH"]
        bpy.ops.object.select_all(action="DESELECT")
        body = [o for o in objects if o.name != "banner"]
        for o in body:
            o.select_set(True)
        bpy.context.view_layer.objects.active = body[0]
        bpy.ops.object.join()
        body[0].name = body[0].data.name = "grandstand"
        bpy.data.objects["banner"].select_set(True)
        bpy.ops.export_scene.gltf(filepath=str(OUT), use_selection=True, export_animations=False, export_format="GLB")
        print("triangles", sum(len(p.vertices)-2 for p in body[0].data.polygons), flush=True)
        if "--preview" in args:
            preview(Path(args[args.index("--preview")+1]).resolve())


if __name__ == "__main__":
    main()
