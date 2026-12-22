"""Build Redwood's Roosevelt elk: blender -b -P tools/data/music/build_redwood_elk.py [-- --preview DIR]

Cows elkgraze, elkstand and elklie, bulls bullgraze and bullstand with antlers: 1.5 m at the withers, head towards +x, the
ground at y = 0. Each is one smooth skin over a signed distance field, as build_alpine_life's cattle. All go into
assets/music/redwood_elk.glb; the painted coats into assets/music/redwood_<model>.jpg."""
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402
import build_alpine_life as life  # noqa: E402
from alpine_kit import Mesh  # noqa: E402
from build_alpine_life import ball, bone, noise, ramp, smin  # noqa: E402
from build_alpine_pit import MUSIC, Y, Z, preview, reset  # noqa: E402

POSES = {"graze": dict(poll=(1.36, .52, .04), muzzle=(1.52, .07, .10)), "stand": dict(poll=(1.20, 1.93, .04), muzzle=(1.62, 1.74, .14)),
         "lie": dict(poll=(1.14, 1.22, -.06), muzzle=(1.55, 1.05, -.18))}
MODELS = ("elkgraze", "elkstand", "elklie", "bullgraze", "bullstand")
LOW, HIGH = (-1.15, -.04, -.62), (1.85, 2.25, .62)


def parted(model):
    """(whether it is a bull, its pose) of a model's name. Pure."""
    return model.startswith("bull"), model.removeprefix("bull").removeprefix("elk")


def ends(model):
    """The poll and the muzzle of a model. Pure."""
    pose = POSES[parted(model)[1]]
    return np.array(pose["poll"], float), np.array(pose["muzzle"], float)


def elk(p, model):
    """Distance to the animal's skin at points p. Pure."""
    bull, pose = parted(model)
    poll, muzzle = ends(model)
    lying, big = pose == "lie", 1.07 if bull else 1.
    drop = np.array([0., -.68 if lying else 0., 0.])
    q = p-drop
    d = ball(q, (.0, 1.13, 0.), (.72, .315*big, .27*big))                             # barrel
    d = smin(d, ball(q, (.46, 1.14, 0.), (.33, .36*big, .225*big)), .14)              # chest
    d = smin(d, ball(q, (-.55, 1.19, 0.), (.34, .28, .225)), .14)                     # rump
    d = smin(d, bone(q, (-.72, 1.38, 0.), (.42, 1.42, 0.), .065, .075), .12)          # back line
    d = smin(d, ball(q, (.42, 1.44, 0.), (.2, .10, .08)), .10)                        # withers
    for side in (-1, 1):
        d = smin(d, bone(q, (.42, 1.30, side*.11), (.55, .98, side*.13), .11, .10), .10)
    base = np.array([.60, 1.27, 0.])+drop
    middle = (base+poll)/2.+np.array([.05, .02 if pose == "graze" else -.05, 0.])
    d = smin(d, bone(p, base, middle, .20*big, .14*big), .12)
    d = smin(d, bone(p, middle, poll, .14*big, .095), .08)
    if bull or pose != "graze":
        # The mane hangs under the neck.
        d = smin(d, bone(p, base+[.05, -.16, 0.], middle+[.02, -.09, 0.], .12*big, .10*big), .09)
    along = kit.unit(muzzle-poll)
    up = kit.unit(np.cross(Z, along))
    up = up if up[1] > 0 or abs(up[1]) < .3 and up[0] > 0 else -up
    d = smin(d, bone(p, poll+.02*along, muzzle-.05*along, .098, .052), .05)
    d = smin(d, ball(p, muzzle-.03*along, (.055, .052, .046)), .04)
    for side in (-1, 1):
        d = smin(d, bone(p, poll+.08*along-.075*up+side*.02*Z, muzzle-.14*along-.03*up, .055, .034), .04)
        root = poll+side*.075*Z-.03*along+.02*up
        ear = np.maximum(bone(p, root, root+side*.19*Z+.10*up-.05*along, .052, .022), np.abs((p-root) @ kit.unit(up+.8*along))-.018)
        d = smin(d, ear, .02)
    for side in (-1, 1):
        if lying:
            chain = [((.46, .42, side*.17), (.82, .17, side*.18), .10, .06), ((.82, .17, side*.18), (.42, .06, side*.22), .055, .04),
                     ((-.52, .44, side*.18), (-.06, .22, side*.32), .18, .10), ((-.06, .22, side*.32), (-.62, .07, side*.38), .075, .04),
                     ((-.62, .07, side*.38), (-.30, .045, side*.42), .04, .036)]
        else:
            step = .10*side
            chain = [((.46, 1.0, side*.13), (.46+step*.5, .56, side*.125), .10, .052), ((.46+step*.5, .56, side*.125), (.45+step, .15, side*.12), .044, .032),
                     ((.45+step, .15, side*.12), (.485+step, .05, side*.12), .036, .046),
                     ((-.58, 1.10, side*.12), (-.46, .84, side*.15), .18, .11), ((-.46, .84, side*.15), (-.74-step*.6, .60, side*.12), .10, .048),
                     ((-.74-step*.6, .60, side*.12), (-.68-step, .15, side*.12), .046, .033), ((-.68-step, .15, side*.12), (-.645-step, .05, side*.12), .037, .046)]
        for a, b, ra, rb in chain:
            d = smin(d, bone(p, a, b, ra, rb), .045)
    tail = np.array([-.86, 1.24, 0.])+drop
    d = smin(d, bone(p, tail, tail-[.03, .12, 0.], .04, .025), .04)
    return np.maximum(d, .012-p[..., 1]) if lying else np.maximum(d, -p[..., 1])


def coat(p, n, model, _):
    """Tan body, dark brown neck and legs, a pale rump: the colour (0..1 RGB) at skin points p with normals n. Pure."""
    bull, pose = parted(model)
    poll, muzzle = ends(model)
    y = p[..., 1]+(.68 if pose == "lie" else 0.)
    x, along = p[..., 0], kit.unit(muzzle-poll)
    face = (p-poll) @ along
    onhead = ramp(face, -.05, .03)*(np.linalg.norm(p-(poll+muzzle)/2., axis=-1) < .40)
    patches = noise(p, .30, 5)+.4*noise(p, .10, 6)

    def mix(a, b, t):
        return a*(1.-t[..., None])+np.asarray(b)*t[..., None]
    tan, dark = np.array([.36, .235, .135]) if bull else np.array([.33, .20, .11]), np.array([.105, .058, .032])
    base = mix(tan*np.ones_like(p), dark, ramp(x+.05*patches, .56, .80))
    base = mix(base, dark*1.2, ramp(-y+.04*patches, -.98, -.72))
    base = mix(base, [.60, .47, .31], ramp(-x+.02*patches, .74, .80)*ramp(y, .92, 1.02))
    base = mix(base, [.17, .10, .06], onhead*.7)
    tip = np.linalg.norm(muzzle-poll)
    base = mix(base, [.03, .025, .022], ramp(face, tip-.05, tip-.02)*(onhead > .5))
    up = kit.unit(np.cross(Z, along))
    up = up if up[1] > 0 or abs(up[1]) < .3 and up[0] > 0 else -up
    for side in (-1, 1):
        eye = np.linalg.norm(p-(poll+.15*along+.035*up+side*.082*Z), axis=-1)
        base = mix(base, [.012, .01, .01], 1.-ramp(eye, .018, .028))
    if pose != "lie":
        base = mix(base, [.03, .025, .02], ramp(-p[..., 1], -.07, -.055))
    hair = 1.+.09*noise(p*[.35, 1., 1.], .013, 8)+.07*noise(p, .05, 9)
    return np.clip(base*hair[..., None], 0., 1.)


def antlers(model):
    """Both beams with their tines, swept back over the shoulders."""
    poll, muzzle = ends(model)
    along, m = kit.unit(muzzle-poll), Mesh()
    up = kit.unit(np.cross(Z, along))
    up = up if up[1] > 0 or abs(up[1]) < .3 and up[0] > 0 else -up
    if parted(model)[1] == "graze":
        # With the head down the antlers lie back along the neck.
        up = kit.unit(.35*up-.6*along)
    for side in (-1, 1):
        points = [poll+np.array(side*z*Z+u*up-a*along) for z, u, a in ((.05, .04, .02), (.17, .22, .12), (.33, .44, .30), (.42, .70, .46), (.40, .96, .54), (.33, 1.18, .52))]
        for k, (a, b) in enumerate(zip(points, points[1:])):
            m.log("antler", a, b, .030-.004*k, 7)
        for k, (length, lean) in enumerate(((.34, .9), (.30, .8), (.28, .6), (.26, .35), (.22, .2))):
            root = points[k]
            middle = root+.55*length*kit.unit(lean*along+.35*up+side*.25*Z)
            m.log("antler", root, middle, .019, 6)
            m.log("antler", middle, middle+.5*length*kit.unit(.35*lean*along+up), .012, 5)
    return m


def main():
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    folder = Path(args[args.index("--preview")+1]) if "--preview" in args else None
    reset()
    kept = []
    for model in MODELS:
        obj = life.skin(model, elk, LOW, HIGH, f"{model} {model}")
        life.save(life.paint(obj, model, elk, coat, (model,))[model], MUSIC/f"redwood_{model}.jpg")
        material = bpy.data.materials.new(model)
        obj.data.materials.append(material)
        objs = [obj, *(kit.objects(antlers(model), model) if model.startswith("bull") else [])]
        kept += objs
        print(f"{model}: {sum(len(o.data.vertices) for o in objs)} vertices", flush=True)
        if folder:
            folder.mkdir(parents=True, exist_ok=True)
            material.use_nodes = True
            nodes = material.node_tree.nodes
            texture = nodes.new("ShaderNodeTexImage")
            texture.image = bpy.data.images.load(str(MUSIC/f"redwood_{model}.jpg"))
            material.node_tree.links.new(texture.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
            nodes["Principled BSDF"].inputs["Roughness"].default_value = .9
            preview(objs, folder/f"{model}.png", (2.7, 1.9, -4.1), (.25, 1.15, 0.), lens=45.)
        for o in objs:
            o.hide_render = True
    kit.export(MUSIC/"redwood_elk.glb", kept)


if __name__ == "__main__":
    main()
