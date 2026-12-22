"""Water buffalo for the rice fields: blender -b -P tools/data/music/build_halong_buffalo.py [-- --preview DIR]

The body is build_alpine_life's cow as a distance field with the buffalo's wide swept-back horns, longer muzzle and
slate skin. Writes assets/music/halong_<pose>.glb and its painted hide halong_<pose>.jpg for grazing, standing, lying.
"""
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402
import build_alpine_life as life  # noqa: E402
from build_alpine_pit import MUSIC, Y, Z, preview, reset  # noqa: E402

NAMES = {"cowgraze": "buffalograze", "cowstand": "buffalostand", "cowlie": "buffalolie"}


def horns(p, poll, muzzle):
    """Crescents that leave the skull sideways, sweep back level with the neck and curl up at the tips. Pure."""
    poll = np.asarray(poll, float)
    knots = np.array([(.07, .0, -.02), (.26, .06, -.03), (.46, .19, .0), (.60, .38, .07), (.62, .56, .17), (.53, .70, .27)])
    t = np.linspace(0., 5., 13)
    wide, back, high = (np.interp(t, np.arange(6), k) for k in knots.T)
    thick = np.linspace(.064, .008, 13)
    d = np.full(p.shape[:-1], 9.)
    for side in (-1, 1):
        path = [poll+(-b, h, side*w) for w, b, h in zip(wide, back, high)]
        for k in range(12):
            d = np.minimum(d, life.bone(p, path[k], path[k+1], thick[k], thick[k+1]))
    return d


def coat(p, n, pose, breed):
    """Slate hide, paler on throat and shins, dusted with dried mud from the paddy; dark horns. Pure."""
    poll, muzzle = (np.asarray(life.POSES[pose][k]) for k in ("poll", "muzzle"))
    along = kit.unit(muzzle-poll)
    y = p[..., 1]+(.50 if pose == "cowlie" else 0.)
    ramp, noise = life.ramp, life.noise

    def mix(a, b, t):
        return a*(1.-np.clip(t, 0., 1.)[..., None])+b*np.clip(t, 0., 1.)[..., None]
    base = np.array([.115, .108, .104])*np.ones_like(p)
    base = mix(base, np.array([.20, .165, .135]), .55*ramp(noise(p, .22, 5)+.4*noise(p, .06, 6), .0, .7))
    base = mix(base, np.array([.33, .29, .24]), .55*ramp(-n[..., 1], .35, .95)*ramp(y, .5, .7))
    mud = ramp(-y+.13*noise(p, .10, 11), -.52, -.22)+.55*ramp(noise(p, .16, 12), .30, .65)*ramp(-y, -1.05, -.65)
    base = mix(base, np.array([.36, .27, .18]), .72*mud)
    face = (p-poll) @ along
    onhead = np.linalg.norm(p-(poll+muzzle)/2., axis=-1) < .42
    base = mix(base, np.array([.045, .040, .040]), ramp(face, np.linalg.norm(muzzle-poll)-.08, np.linalg.norm(muzzle-poll)-.04)*onhead)
    up = kit.unit(np.cross(Z, along))
    up = up if up[1] > 0 or abs(up[1]) < .3 and up[0] > 0 else -up
    for side in (-1, 1):
        eye = np.linalg.norm(p-(poll+.17*along+.038*up+side*.112*Z), axis=-1)
        base = mix(base, np.array([.012, .010, .010]), 1.-ramp(eye, .020, .028))
    # Growth rings across the horns.
    away = np.linalg.norm(p-poll, axis=-1)
    horn = np.array([.14, .12, .10])*(1.+.28*np.sin(away*110.))[..., None]*(1.-.45*ramp(away, .5, .9))[..., None]
    base = mix(base, horn, 1.-ramp(horns(p, poll, muzzle), .002, .008))
    hair = 1.+.10*noise(p*[.35, 1., 1.], .014, 8)+.08*noise(p, .045, 9)
    return np.clip(base*hair[..., None], 0., 1.)


def main():
    folder = Path(sys.argv[sys.argv.index("--preview")+1]) if "--preview" in sys.argv else None
    life.horns, life.coat, life.COATS = horns, coat, ("hide",)
    life.TRIANGLES = 6500
    life.POSES["cowstand"] = dict(poll=(1.30, 1.33, .03), muzzle=(1.74, 1.10, .08))
    for pose, name in NAMES.items():
        reset()
        obj = life.skin(pose)
        life.save(life.paint(obj, pose)["hide"], MUSIC/f"halong_{name}.jpg")
        obj.name = obj.data.name = name
        material = bpy.data.materials.new("hide")
        obj.data.materials.append(material)
        kit.export(MUSIC/f"halong_{name}.glb", [obj])
        print(name, len(obj.data.polygons), "triangles", flush=True)
        if folder:
            if not material.node_tree:
                material.use_nodes = True
            nodes = material.node_tree.nodes
            texture = nodes.new("ShaderNodeTexImage")
            texture.image = bpy.data.images.load(str(MUSIC/f"halong_{name}.jpg"))
            material.node_tree.links.new(texture.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
            preview([obj], folder/f"{name}.png", (2.9, 1.5, -3.2), (.25, .75, 0.), lens=42.)


if __name__ == "__main__":
    main()
