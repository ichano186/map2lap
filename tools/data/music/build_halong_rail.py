"""The parapet of Ha Long's lane changes and pit roads. Run: blender -b -P build_halong_rail.py [-- --preview DIR]

A plinth of coral stone with a lime coping carries whitewashed concrete posts with red heads and two round concrete
rails. One module is four metres along x with a cut at every metre, because songrails bends it over one-metre ribs.
All of it shares a 2048 x 1024 sheet at 512 pixels per metre: a metre of stone, half a metre of white and of red paint.
"""
from pathlib import Path
import sys
import tempfile

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402,F401  puts the project's packages on the path

ROOT = Path(__file__).resolve().parents[3]
MUSIC = ROOT/"assets/music"
NAME = "halong_rail"  # build_amalfi_rail.py exports its own module with this file
STONE, WHITE, RED = (0., 1.), (1., 1.5), (1.5, 2.)  # metres from the top of the sheet
POST, HEIGHT = .085, .86


def photo(scan, metres, height, tint=None):
    """height metres of a scan over the four metres of the sheet, brought to a mean colour. Pure."""
    image = bpy.data.images.load(str(ROOT/"assets/textures"/scan/f"{scan}_2K-JPG_Color.jpg"))
    side = int(metres*512)
    image.scale(side, side)
    tile = np.array(image.pixels[:], "f").reshape(side, side, 4)[::-1, :, :3]
    tile = np.tile(tile, (int(np.ceil(height/metres)), int(np.ceil(4./metres)), 1))[:int(height*512), :2048]
    return tile if tint is None else tile*(np.array(tint)/255./tile.mean(axis=(0, 1)))


def sheet():
    """The colours of the module, top row first."""
    rng = np.random.default_rng(5)
    stone = photo("coral_stone_wall", 2., 1., (150, 143, 124))
    # The coping: the lowest 30 cm of the metre are lime mortar.
    lime = photo("worn_mossy_plasterwall", 4., .30, (176, 172, 156))
    stone[-len(lime):] = lime
    white = photo("worn_mossy_plasterwall", 2., .5, (214, 211, 198))
    red = photo("painted_plaster_wall", 2., .5, (168, 38, 28))
    # Paint flakes off to grey concrete.
    raw = photo("Concrete034", 4., .5, (142, 138, 128))
    for paint in (white, red):
        grey = paint.mean(axis=2)
        flake = np.clip((np.quantile(grey, .10)-grey)*14.+.3*(rng.random(grey.shape)-.5), 0., 1.)[..., None]
        paint += flake*(raw-paint)
    return np.clip(np.concatenate((stone, white, red)), 0., 1.)


class Mesh:
    """Quads with their own corners and sheet coordinates in metres."""

    def __init__(self):
        self.points, self.uv, self.smooth = [], [], []

    def quad(self, corners, uv, smooth=False):
        self.points.append(corners)
        self.uv.append([(u/4., 1.-v/2.) for u, v in uv])
        self.smooth.append(smooth)

    def strip(self, outline, rows, x0, x1, smooth=False):
        """Extrude a closed (z, y) outline, clockwise seen from +x, from x0 to x1. rows: sheet metre of each corner."""
        for (a, ra), (b, rb) in zip(zip(outline, rows), zip(outline[1:], rows[1:])):
            self.quad([(x0, a[1], a[0]), (x1, a[1], a[0]), (x1, b[1], b[0]), (x0, b[1], b[0])],
                      [(x0+2., ra), (x1+2., ra), (x1+2., rb), (x0+2., rb)], smooth)

    def box(self, x, y0, y1, half, rows, taper=1.):
        """A post from y0 to y1 with its top scaled by taper. rows: (sheet metre at the top, at the foot)."""
        ring = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)])
        low = [(x+half*a, y0, half*b) for a, b in ring]
        high = [(x+half*taper*a, y1, half*taper*b) for a, b in ring]
        for k in range(4):
            j = (k+1) % 4
            u = x+2.+k*.2
            self.quad([low[j], low[k], high[k], high[j]], [(u+2*half, rows[1]), (u, rows[1]), (u, rows[0]), (u+2*half, rows[0])])
        self.quad(high[::-1], [(x+2.+half*a, rows[0]+.1+half*b) for a, b in ring[::-1]])


def module():
    """The four metres of parapet."""
    m = Mesh()
    # The plinth leans in a little; its coping hangs over by 3 cm.
    outline = [(-.20, 0.), (-.175, .27), (-.205, .285), (-.205, .335), (-.185, .355), (.185, .355), (.205, .335), (.205, .285), (.175, .27), (.20, 0.)]
    rows = [.62, .35, .74, .79, .82, .98, .82, .79, .74]
    for x in range(-2, 2):
        for k, (a, b) in enumerate(zip(outline, outline[1:])):
            ra, rb = ((.66, .39) if k == 0 else (.05, .32) if k == 8 else (.72+.03*k, .75+.03*k) if k != 4 else (.72, .98))
            m.strip([a, b], [ra, rb], x, x+1.)
        for y, radius in ((.50, .048), (.71, .048)):
            turn = np.linspace(0., -2.*np.pi, 13)
            ring = [(radius*np.cos(t), y+radius*np.sin(t)) for t in turn]
            # Alternate metres are red.
            top = WHITE[0]+.06 if (x+(y > .6)) % 2 else RED[0]+.06
            m.strip(ring, [top+.30*k/12. for k in range(13)], x, x+1., True)
    for x in (-1.5, -.5, .5, 1.5):
        m.box(x, .34, .69, POST, (WHITE[0]+.08, WHITE[0]+.43))
        m.box(x, .69, .83, POST*1.04, (RED[0]+.10, RED[0]+.24))
        m.box(x, .83, HEIGHT, POST*1.04, (RED[0]+.05, RED[0]+.08), .62)
    return m


def build():
    """The module as a Blender object with its embedded sheet."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pixels = sheet()
    m = module()
    mesh = bpy.data.meshes.new(NAME)
    corners = np.array(m.points, float).reshape(-1, 3)
    mesh.from_pydata([(x, -z, y) for x, y, z in corners], [], np.arange(len(corners)).reshape(-1, 4).tolist())
    layer = mesh.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", np.array(m.uv, "f").ravel())
    for polygon, smooth in zip(mesh.polygons, m.smooth):
        polygon.use_smooth = smooth
    mesh.validate()
    image = bpy.data.images.new(NAME, 2048, 1024)
    image.pixels.foreach_set(np.dstack((pixels, np.ones(pixels.shape[:2], "f")))[::-1].astype("f").ravel())
    file = Path(tempfile.mkdtemp())/f"{NAME}.jpg"
    image.filepath_raw, image.file_format = str(file), "JPEG"
    image.save()
    material = bpy.data.materials.new(NAME.split("_")[0])
    material.use_nodes = True
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = bpy.data.images.load(str(file))
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = .85
    material.node_tree.links.new(texture.outputs[0], shader.inputs["Base Color"])
    mesh.materials.append(material)
    obj = bpy.data.objects.new(NAME, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main():
    obj = build()
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(MUSIC/f"{NAME}.glb"), use_selection=True, export_format="GLB",
                              export_animations=False, export_image_format="AUTO", export_yup=True)
    print(NAME, len(obj.data.polygons)*2, "triangles")
    if "--preview" in sys.argv:
        second = obj.copy()
        second.location.x = 4.
        bpy.context.scene.collection.objects.link(second)
        kit_preview([obj, second], Path(sys.argv[sys.argv.index("--preview")+1])/f"{NAME}.png")


def kit_preview(objs, path):
    """Render the module twice in a row from a driver's height."""
    from mathutils import Vector
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.samples = "CYCLES", 24
    scene.render.resolution_x, scene.render.resolution_y = 1500, 700
    world = scene.world = bpy.data.worlds.new("Sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.6, .74, .92, 1.)
    bpy.ops.object.light_add(type="SUN", rotation=(.7, .2, .5))
    bpy.context.object.data.energy = 3.5
    bpy.ops.object.camera_add(location=(-1.2, -3.0, 1.3))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (Vector((1.6, 0., .4))-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 26.
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
