"""Build the houses, boats and street life of the Ha Long song design:
blender -b -P tools/data/music/build_halong.py [-- [--preview DIR] [models ...]]

Writes assets/music/halong.glb: one object per model and material, geometry only, in metres with +Y up and fronts
towards -Z. A model named <name>lod is its distant copy. track.songhalongpaint gives the materials their photos.
Preview renders use the same photos and tints.
"""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT/"src")]
import alpine_kit as kit  # noqa: E402
import halong_boats as boats  # noqa: E402
import halong_houses as houses  # noqa: E402
import halong_street as street  # noqa: E402
from halong_parts import Part  # noqa: E402
from track.songhalongpaint import SOLID, SURFACES  # noqa: E402

TARGET = ROOT/"assets/music/halong.glb"
MODELS = houses.MODELS | boats.MODELS | street.MODELS


def tinted(key):
    """A Blender image of a surface in the colour the game gives it."""
    import bpy
    scan, _, colour, _ = SURFACES[key]
    image = bpy.data.images.load(str(ROOT/f"assets/textures/{scan}/{scan}_2K-JPG_Color.jpg"))
    pixels = np.empty(len(image.pixels), "f")
    image.pixels.foreach_get(pixels)
    p = pixels.reshape(-1, 4)
    p[:, :3] = np.clip(p[:, :3]*(np.array(colour)/255./p[:, :3].mean(axis=0)), 0., 1.)
    image.pixels.foreach_set(pixels)
    image.pack()
    return image


def dress(material):
    """Give a preview material its photo, normal map and repeat."""
    key, nodes, links = material.name, material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = .75
    if key in SOLID:
        colour = (np.array(SOLID[key])/255.)**2.2
        shader.inputs["Base Color"].default_value = (*colour, 1.)
        if key == "glass":
            shader.inputs["Roughness"].default_value = .1
        return
    scan, repeat, _, _ = SURFACES[key]
    uv, scale = nodes.new("ShaderNodeUVMap"), nodes.new("ShaderNodeMapping")
    scale.inputs["Scale"].default_value = (1./repeat[0], 1./repeat[1], 1.)
    links.new(uv.outputs[0], scale.inputs[0])
    photo, relief, turn = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeNormalMap")
    photo.image = tinted(key)
    relief.image = __import__("bpy").data.images.load(str(ROOT/f"assets/textures/{scan}/{scan}_2K-JPG_NormalDX.jpg"))
    relief.image.colorspace_settings.name = "Non-Color"
    for tex in (photo, relief):
        links.new(scale.outputs[0], tex.inputs[0])
    links.new(photo.outputs[0], shader.inputs["Base Color"])
    links.new(relief.outputs[0], turn.inputs["Color"])
    links.new(turn.outputs[0], shader.inputs["Normal"])


def render(folder, made):
    """One picture of each model from its front corner, sized to its bounds."""
    import bpy
    from mathutils import Vector
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 20, True
    scene.view_settings.view_transform = "AgX"
    scene.render.resolution_x, scene.render.resolution_y = 1100, 800
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.62, .74, .92, 1.)
    bpy.ops.object.light_add(type="SUN", rotation=(.80, .15, .55))
    bpy.context.object.data.energy = 3.6
    bpy.ops.mesh.primitive_plane_add(size=600.)
    ground = bpy.context.object
    bpy.ops.object.camera_add()
    camera = scene.camera = bpy.context.object
    for objs in made.values():
        for obj in objs:
            obj.hide_render = True
    for name, objs in made.items():
        if name.endswith("lod"):
            continue
        v = np.concatenate([np.array([c[:] for c in obj.bound_box]) for obj in objs])
        low, high = v.min(axis=0), v.max(axis=0)
        low[2] = max(low[2], -.6)
        aim, size = (low+high)/2., np.linalg.norm(high-low)
        ground.location.z = -.6 if name in boats.MODELS else 0.
        eye = aim+size*np.array([-.62, .98 if low[1] < high[1] else 1., .16])
        eye[2] = max(eye[2], ground.location.z+min(1.7, size*.6))
        camera.location, camera.data.lens = eye, 38.
        camera.rotation_euler = (Vector(aim)-Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        for obj in objs:
            obj.hide_render = False
        scene.render.filepath = str(Path(folder)/f"{name}.png")
        bpy.ops.render.render(write_still=True)
        for obj in objs:
            obj.hide_render = True


def main():
    """Build every model (or the named ones, for previews only) with its distant copy."""
    import bpy
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    folder = None
    if "--preview" in args:
        k = args.index("--preview")
        folder = args[k+1]
        del args[k:k+2]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = {}
    for name in args or MODELS:
        for lod in (False, True):
            mesh = Part(lod)
            MODELS[name](mesh)
            label = name+"lod"*lod
            made[label] = kit.objects(mesh, label)
            print(f"{label:16}", sum(len(p)-2 for f in mesh.parts.values() for p, _, _ in f), "triangles", sorted(mesh.parts), flush=True)
    if not args:
        kit.export(TARGET, [obj for objs in made.values() for obj in objs])
        print(TARGET, TARGET.stat().st_size//1000, "kB")
    if folder:
        for material in bpy.data.materials:
            if material.name in SURFACES or material.name in SOLID:
                dress(material)
        render(folder, made)


if __name__ == "__main__":
    main()
