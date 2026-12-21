"""Moroccan date palms for TreeFX. From the project root run .venv/bin/python tools/data/music/build_datepalms.py.

The project Python paints the fronds and packs the meshes. Blender models two palms and saves the editable
LOD collections with their shared image packed. The game files are assets/music/atlas_date{,b}.bin.
"""
import subprocess
import sys
import tempfile
import zipfile
from math import cos, pi, sin, tau
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
NAMES = ("atlas_date", "atlas_dateb")
W, H = 1024, 512


def paint(folder):
    """Paint the frond strips from olive green at the heart to old straw below, and the scars of cut fronds."""
    from PIL import Image, ImageDraw
    rng = np.random.default_rng(283)
    picture = Image.new("RGBA", (W, H))
    pen = ImageDraw.Draw(picture)
    for row, base in enumerate(((108, 139, 57), (69, 108, 60), (145, 105, 54))):
        y = row*170+84
        for sign in (-1, 1):
            for x in range(650, 61, -9):
                t = (x-60)/600
                width = rng.uniform(.63, 1.18)*sin(pi*t)**.44*63
                edge = x+width*(.42+.41*t+rng.uniform(-.17, .17))
                tip = y+sign*width
                colour = np.array(base)*rng.uniform(.7, 1.18)*(.69+.5*t)
                pen.polygon([(x-6, y), (edge, tip), (x+4, y)],
                            fill=tuple(map(int, colour)))
                pen.line([(x-2, y), (edge, tip)], fill=tuple(map(int, colour*1.21)), width=2)
        pen.polygon([(8, y+7), (709, y), (8, y-7)], fill=(144, 136, 72))
        pen.line([(8, y), (708, y)], fill=(184, 164, 87), width=2)
    pen.rectangle((720, 0, W, H), fill=(70, 46, 31))
    for j in range(-1, 16):
        for i in range(-1, 7):
            x, y = 755+49*i+24*(j % 2)+rng.integers(-5, 6), 34*j+rng.integers(-6, 6)
            if x < 733:
                continue
            tone = rng.uniform(.62, 1.17)
            for k, colour in enumerate(((88, 59, 39), (145, 108, 73), (180, 149, 109))):
                pen.polygon([(x-24+k*2, y), (x-13, y-17+k*5), (x+16, y-13+k*4),
                             (x+24-k*2, y), (x+6, y+19-k*7), (x-3, y+18-k*7)],
                            fill=tuple(int(c*tone) for c in colour))
            for _ in range(10):
                u = x+rng.integers(-19, 20)
                pen.line([(u, y-8), (u+rng.integers(-3, 4), y+rng.integers(1, 8))], fill=(114, 81, 51))
    for k, colour in enumerate(((121, 76, 33), (180, 90, 24), (233, 142, 41), (253, 182, 59))):
        pen.rectangle((986, 128*k, W, 128*k+127), fill=colour)
    picture.save(folder/"dates.png")


class Part:
    """One editable mesh of the palm, with UVs in atlas pixels from the top left."""

    def __init__(self):
        self.p, self.uv, self.faces = [], [], []

    def grid(self, points, uv):
        """Join consecutive pairs of rows into quads."""
        n, m = points.shape[:2]
        for j in range(n-1):
            for i in range(m-1):
                k = len(self.p)+j*m+i
                self.faces.append((k, k+1, k+m+1, k+m))
        self.p.extend(points.reshape(-1, 3))
        self.uv.extend(uv.reshape(-1, 2))

    def link(self, name, collection, material, offset):
        """Create a Blender object and pin the tree foot to its origin."""
        import bpy
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.p, [], self.faces)
        mesh.update()
        mesh.materials.append(material)
        layer = mesh.uv_layers.new(name="Frond atlas")
        for loop in mesh.loops:
            u, v = self.uv[loop.vertex_index]
            layer.data[loop.index].uv = (u/W, 1.-v/H)
        obj = bpy.data.objects.new(name, mesh)
        obj.location.x = offset
        collection.objects.link(obj)
        return obj


def stem(h, lean, lod):
    """A gently leaning trunk, wider at the foot and under the old cut fronds. Pure."""
    part = Part()
    segments = (18, 8, 6)[lod]
    turn = np.linspace(0., tau, segments+1)
    for row in range(4):
        t = np.linspace(row/4., (row+1)/4., (15, 4, 3)[lod])[:, None]
        r = .283+.14*np.exp(-20*t)+.18*np.exp(-((t-.96)/.063)**2)+.016*np.cos(t*22.)
        if not lod:
            r = r+.026*np.cos(5*turn+56*pi*t)+.014*np.cos(9*turn-42*pi*t)
        p = np.stack(np.broadcast_arrays(lean*t*(2.-t)+r*np.cos(turn), r*np.sin(turn), h*t), axis=-1)
        uv = np.stack(np.broadcast_arrays(748+turn*228/tau, 498-(t*4.-row)*484), axis=-1)
        part.grid(p, uv)
    return part


def crown(h, lean, lod, variant):
    """Helical leaf bases. Each successive tier reaches higher, from a skirt of old leaves to upright spears. Pure."""
    rng = np.random.default_rng(977+variant)
    fresh, dead, tips = Part(), Part(), Part()
    fringe = np.random.default_rng(571+variant)
    # INRA Morocco, Le palmier dattier p. 85: 2–6 m palmes. Warm old fronds form the skirt at the foot of the crown.
    for k in range(74):
        angle = k*pi*(3.-np.sqrt(5.))+rng.normal(0., .08)
        age = k/73.
        length = rng.uniform(4.3, 5.2)*(.89 if variant else 1.)
        width = rng.uniform(.50, .72)*(1., 1.24, 1.52)[lod]
        initial = -.28+age*1.86+rng.normal(0., .1)
        drop = (1.-age)*1.5+rng.uniform(.19, .57)
        row = 0 if age > .72 else 1
        if k < 10:
            row, length, initial = 2, length*.54, -.67
        if lod and k % (2 if lod == 1 else 4):
            continue
        along = np.array([cos(angle), sin(angle), 0.])
        side = np.array([-sin(angle), cos(angle), 0.])
        t = np.linspace(0., 1., (9, 6, 4)[lod])[:, None]
        # Integrate the tangents of a circular arc. Tips of low fronds turn down, the central ones almost upright.
        reach = (np.sin(initial)-np.sin(initial-drop*t))*length/drop
        lift = (np.cos(initial-drop*t)-np.cos(initial))*length/drop
        spine = [lean, 0., h-.96+age]+along*(reach+.18)+lift*[0., 0., 1.]
        s = np.linspace(-1., 1., 2 if lod else 3)
        blade = spine[:, None, :]+s[None, :, None]*side*width
        blade[:, :, 2] += width*(.09*s-.35*abs(s))*np.sin(t*pi)
        uv = np.stack(np.broadcast_arrays(8+t*700, row*170+84+79*s), axis=-1)
        (fresh if row != 2 else dead).grid(blade, uv)
        if not lod:
            # Individual blades, out of plane on either side of the folded central strip, break up its outline.
            for sign in (-1, 1):
                for j in range(1, 8):
                    tangent = (spine[j+1]-spine[j-1])
                    tangent /= np.linalg.norm(tangent)
                    for shift in (-.03, .04):
                        root = spine[j]+shift*tangent
                        tip = root+side*sign*width*fringe.uniform(.68, 1.14)+tangent*fringe.uniform(.18, .42)
                        tip[2] += fringe.uniform(-.38, .08)
                        start = len(tips.p)
                        tips.p.extend((root-.025*tangent, root+.025*tangent, tip))
                        tips.faces.append((start, start+1, start+2))
                        # The green base of a leaflet just beside the light rachis.
                        u, v = 650-9*int(fringe.integers(10, 52)), row*170+84
                        tips.uv.extend(((u, v+1), (u+1, v+1), (u+2, v+6)))
    return fresh, dead, tips, dates(h, lean, variant) if not lod else Part()


def dates(h, lean, variant):
    """Clusters of ripe dates on arching orange stalks just below the crown. Pure."""
    fruit = Part()
    rng = np.random.default_rng(22+variant)
    for angle in np.linspace(0., tau, 7, endpoint=False):
        out = np.array([cos(angle), sin(angle), 0.])
        side = np.array([-sin(angle), cos(angle), 0.])
        root = np.array([lean, 0., h-.65])
        t = np.linspace(0., 1., 7)[:, None]
        arc = root+out*np.sin(t*1.72)*rng.uniform(.82, 1.25)-[0., 0., 1.]*t*t*1.4
        turn = np.linspace(0., tau, 5)[:, None]
        tube = np.cos(turn)*side+np.sin(turn)*[0., 0., 1.]
        branch = arc[:, None, :]+.024*tube
        fruit.grid(branch, np.broadcast_to([1000., 180.], (*branch.shape[:2], 2)))
        for k in range(15):
            v = np.array([0., 0., .09])
            centre = arc[-1]+rng.normal(size=3)*[.10, .10, .16]
            hoop = centre+.064*(np.cos(turn)*side+np.sin(turn)*out)
            points = np.stack([hoop*.11+.89*centre-v, hoop, hoop*.11+.89*centre+v])
            uv = np.broadcast_to([1008., rng.integers(1, 4)*128.+64.], (3, 5, 2))
            fruit.grid(points, uv)
    return fruit


def gallery(folder):
    """Build and pack the editable Blender file and export its three detail meshes per palm."""
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    atlas = bpy.data.images.load(str(folder/"dates.png"))
    atlas.pack()
    atlas.filepath = "//dates.png"
    mat = bpy.data.materials.new("Draa | dates")
    mat.use_nodes = True
    image = mat.node_tree.nodes.new("ShaderNodeTexImage")
    image.image = atlas
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .88
    for channel, socket in (("Color", "Base Color"), ("Alpha", "Alpha")):
        mat.node_tree.links.new(image.outputs[channel], shader.inputs[socket])
    for variant, name in enumerate(NAMES):
        h, lean = (10.4, .45) if not variant else (7.2, 1.32)
        for lod in range(3):
            col = bpy.data.collections.new(f"{name} | LOD {lod}")
            scene.collection.children.link(col)
            labels = ("Stipe", "Palmes", "Skirt", "Pinnae", "Dates")
            for label, part in zip(labels, (stem(h, lean, lod), *crown(h, lean, lod, variant))):
                if part.p:
                    part.link(label, col, mat, 10.*variant-5.)
            export(col, folder/f"{name}{lod}.npz")
            col.hide_viewport = col.hide_render = bool(lod)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.type = "MATERIAL"
            region = view.region_3d
            region.view_distance, region.view_location = 23., (0., 0., 7.)
            region.view_rotation = Vector((-.14, -1., -.052)).to_track_quat("Z", "Y")
    scene.world = bpy.data.worlds.new("Oasis")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.58, .74, .94, 1.)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"atlas_dates.blend"), compress=True, relative_remap=False)
    bpy.ops.object.camera_add(location=(4., -25., 6.))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (Vector((.4, 0., 7.))-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 38.
    bpy.ops.object.light_add(type="SUN", rotation=(.75, -.56, .04))
    bpy.context.object.data.energy = 3.2
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.transparent_max_bounces = 32
    scene.render.resolution_x, scene.render.resolution_y = 1080, 800
    scene.render.filepath = str(ROOT/"out/music/atlas_dates.png")
    bpy.ops.render.render(write_still=True)


def export(collection, path):
    """The editable parts of one LOD as a single TreeFX mesh in AC coordinates."""
    points, normals, triangles, uv = [], [], [], []
    for obj in collection.objects:
        mesh = obj.data
        mesh.calc_loop_triangles()
        p = np.array([(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices])
        n = np.array([(v.normal.x, v.normal.z, -v.normal.y) for v in mesh.vertices])
        faces = np.array([t.vertices[:] for t in mesh.loop_triangles])[:, ::-1]
        if obj.name.startswith("Stipe"):
            n[:, 1] = 0.
        else:
            # From the driver's seat the front looks down and out. Shade the crown as one volume, as for Alpine.
            out = p[faces].mean(axis=1)
            out[:, 1] = -1.
            a, b, c = np.moveaxis(p[faces], 1, 0)
            flip = (np.cross(b-a, c-a)*out).sum(axis=1) > 0.
            faces[flip] = faces[flip, ::-1]
            n = p.copy()
            n[:, 1] = 2.4
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        triangles.extend(faces+len(points))
        points.extend(p)
        normals.extend(n)
        tex = np.empty((len(p), 2))
        for loop in mesh.loops:
            u, v = mesh.uv_layers.active.data[loop.index].uv
            tex[loop.vertex_index] = u, 1.-v
        uv.extend(tex)
    np.savez(path, p=points, n=normals, uv=uv, t=triangles)


def package(folder, name, atlas="atlas_dates", source="dates.png"):
    """Pack the three exported meshes with the same atlas and a TreeFX distance per LOD."""
    from PIL import Image
    sys.path.insert(0, str(ROOT/"src"))
    from scenery import treefx
    meshes = []
    for lod in range(3):
        m = treefx.Mesh()
        with np.load(folder/f"{name}{lod}.npz") as arrays:
            m.p, m.n, m.t, m.uv = (arrays[key] for key in ("p", "n", "t", "uv"))
        meshes.append(m)
    vertices = np.vstack([m.p for m in meshes])
    h, w = vertices[:, 1].max(), 2.*abs(vertices[:, (0, 2)]).max()
    textures = [(atlas+"_d.png", (folder/source).read_bytes()),
                (atlas+"_n.png", treefx.png(Image.new("RGBA", (32, 32), (128, 128, 255, 255))))]
    parts = [(f"{name}_{i}.mesh", treefx.mesh_bytes(m, textures, w/2., h)[0]) for i, m in enumerate(meshes)]
    ini = treefx.tree_ini(name, h, w, [key for key, _ in parts])
    # Leaves filter the sun. Keep small details to 90 m and the curved leaf sections to 350 m.
    ini = ini.replace("SUBSCATTERING=0.0", "SUBSCATTERING=0.5").replace("AO_OPACITY=0.75", "AO_OPACITY=0.40")
    for old, new in zip(treefx.LOD_M, (90, 350, 600)):
        ini = ini.replace(f"DISTANCE={old}\n", f"DISTANCE={new}\n")
    with zipfile.ZipFile(ROOT/"assets/music"/(name+".bin"), "w") as archive:
        for key, data in [*parts, *textures, ("tree.ini", ini.encode())]:
            archive.writestr(zipfile.ZipInfo(key), data, zipfile.ZIP_DEFLATED)
    print(name, h, w, [len(m.t) for m in meshes])


if __name__ == "__main__":
    if "bpy" in sys.modules:
        gallery(Path(sys.argv[-1]))
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            paint(path)
            subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1",
                            "-P", __file__, "--", temp], check=True)
            for species in NAMES:
                package(path, species)
