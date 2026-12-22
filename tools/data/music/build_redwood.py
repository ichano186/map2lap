"""Build the Redwood design's models: blender -b -P tools/data/music/build_redwood.py [-- [--preview DIR] [models ...]]

All go into assets/music/redwood.glb as objects named "<model> <material>", in glTF axes and metres: y up, fronts towards
the road at -z, x along it, the foot at y = 0. songredwoodside maps the material names to photos.

A trunk* is the sleeve of a TreeFX redwood at its model height (redwood_shape): buttress roots, furrowed bark and burnt
hollows up to SLEEVE, where it ends inside the tree's own trunk. The arch stands in the middle of the road with its
opening along x, HALF metres to either side at the ground.
Without --preview every model is written. With it, only the named models are rendered: a face seen from behind, which AC
would leave out, shines magenta."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alpine_kit as kit  # noqa: E402
import redwood_shape as shape  # noqa: E402
from alpine_kit import Mesh, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
PHOTOS = {"bark": ("metasequoia_bark", 3.2), "char": ("metasequoia_bark", 2.2), "timber": ("Planks037A", 2.),
          "moss": ("moss_wood", 2.4), "steel": None, "rings": None, "soil": ("forest_ground_04", 3.)}
TINT = {"char": (.16, .13, .12), "steel": (.3, .2, .14), "moss": (.45, .55, .4), "rings": (.55, .33, .2)}
HALF, TOP = 7.4, 10.5
# Height of the tree over the road and its girth against the model tree's (songredwood.ARCH_TREE, .ARCH_GIRTH).
ARCH_TREE, ARCH_GIRTH = 95., 1.34
GROWN = ARCH_TREE/shape.HEIGHT*ARCH_GIRTH


def waves(rng, count, low, high):
    """A smooth random function of an angle with whole periods between low and high: around -1 to 1. Pure given rng."""
    n = rng.integers(low, high+1, count)
    phase, size = rng.uniform(0., tau, count), rng.uniform(.4, 1., count)
    size /= np.sqrt((size**2).sum())*1.2
    return lambda angle: (size*np.sin(np.multiply.outer(angle, n)+phase)).sum(axis=-1)


def skin(mesh, material, rings, scale=1., flip=False, v0=0., pick=None):
    """Cover rows of closed rings (rows, corners, 3): the outside is where the corners run from +x to -z from above.
    pick: a test (row, corner) for the faces of this material. UVs are metres."""
    rings = np.asarray(rings, float)
    rows, n = rings.shape[:2]
    girth = np.linalg.norm(np.diff(np.concatenate((rings, rings[:, :1]), axis=1), axis=1), axis=2)
    # The bark keeps the width it has at mid height, so its fibres run straight up the flare.
    u = np.r_[0., girth[rows//2].cumsum()]*scale
    v = v0+np.r_[0., np.linalg.norm(np.diff(rings, axis=0), axis=2).mean(axis=1).cumsum()]
    for j in range(rows-1):
        for i in range(n):
            if pick is not None and not pick(j, i):
                continue
            k = (i+1) % n
            q = [rings[j, i], rings[j, k], rings[j+1, k], rings[j+1, i]]
            w = [(u[i], v[j]), (u[i+1], v[j]), (u[i+1], v[j+1]), (u[i], v[j+1])]
            if flip:
                q, w = q[::-1], w[::-1]
            mesh.face(material, q, w, True)


def furrows(rng, n):
    """Ridges of bark about 40 cm apart that wander, split and join on their way up: a function of (row height) giving n
    depths from 0 (ridge) to 1 (furrow). Pure given rng."""
    angle = np.linspace(0., tau, n, endpoint=False)
    sway, second = waves(rng, 5, 2, 9), waves(rng, 5, 3, 11)
    count = 36
    phases = rng.uniform(0., tau, 3)

    def depth(h):
        lean = .10*sway(angle+.03*h)*np.sin(h/7.+phases[0])+.05*second(angle-.02*h)*np.sin(h/3.1+phases[1])
        a = np.abs(np.sin(.5*count*(angle+lean)))
        b = np.abs(np.sin(.5*(count-7)*(angle-lean)+phases[2]))
        return 1.-np.minimum(1., 1.5*np.minimum(a, .55+b))**.8
    return depth


def trunk(seed, hollow=0., top=None):
    """A sleeve for the lower trunk. hollow: width in radians of a burnt cave at its foot, 0 for none. top: height at which
    the tree was sawn off."""
    rng, mesh = np.random.default_rng(seed), Mesh()
    n = 144
    angle = np.linspace(0., tau, n, endpoint=False)
    direction = np.stack((np.cos(angle), 0*angle, -np.sin(angle)), axis=1)
    heights = np.r_[-1.6, -.5, 0., .35, .8, 1.4, 2.2, 3.2, 4.4, 5.8, 7.4, 9.2, 11.2, 13.4, 15.8, 18.4, 21., 23.4, shape.SLEEVE]
    if hollow:
        # Close rows keep the cave's edge from running in steps.
        heights = np.unique(np.r_[heights, np.arange(.2, 4.8, .3)].round(2))
    if top:
        heights = np.r_[heights[heights < top], top]
    lobes, small, cut = waves(rng, 4, 3, 6), waves(rng, 4, 7, 12), furrows(rng, n)
    cave = rng.uniform(0., tau)
    rings, burnt = [], []
    for h in heights:
        root = np.exp(-max(h, 0.)/1.5)
        # The bark swells towards the ground and runs out into the tree's own trunk without a step.
        rough = 1.-np.clip((h-11.)/13., 0., 1.)**2
        r = shape.radius(h)*(1.02+.12*np.exp(-max(h, 0.)/8.))
        r = r+root*(.62*np.maximum(0., lobes(angle)+.25)**1.3+.16*small(angle))+.10*np.exp(-max(h, 0.)/9.)*lobes(angle)
        r = r+rough*(.24-.22*cut(h))
        if h < 0:
            r = r+.35
        off = np.abs((angle-cave+pi) % tau-pi)
        inside = np.zeros(n, bool)
        if hollow:
            # A pointed cave as tall as a man on a man's shoulders, as old fires leave it.
            reach = hollow*np.clip(1.-max(h, 0.)/4.6, 0., 1.)**.6
            t = np.clip(1.-off/max(reach, 1e-6), 0., 1.) if reach > 0 else 0*off
            inside = t > .02
            r = np.where(inside, np.minimum(r, r-(r-shape.radius(h)-.03)*np.minimum(1., 3.*t)), r)
        if h == shape.SLEEVE:
            r = np.full(n, shape.radius(h)*1.004)
        rings.append(r[:, None]*direction+[0., h, 0.])
        burnt.append(inside)

    def charred(j, i):
        return burnt[j][i] and burnt[j][(i+1) % n]
    skin(mesh, "bark", rings, pick=lambda j, i: not charred(j, i), v0=rng.uniform(0., 3.))
    if hollow:
        skin(mesh, "char", rings, pick=charred)
    if top:
        face_of(mesh, rings[-1], 1, (0, 2))
    return mesh


def solid(name, mesh, material_names):
    """A watertight Blender object from kit faces, welded."""
    import bmesh
    import bpy
    points, polys, uvs, slots = [], [], [], []
    for slot, material in enumerate(material_names):
        for p, uv, _ in mesh.parts.get(material, ()):
            polys.append(range(len(points), len(points)+len(p)))
            points.extend(p)
            uvs.extend(uv)
            slots.append(slot)
    data = bpy.data.meshes.new(name)
    data.from_pydata(np.asarray(points).tolist(), [], [list(p) for p in polys])
    data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uvs, "f").ravel())
    for material in material_names:
        data.materials.append(bpy.data.materials.get(material) or bpy.data.materials.new(material))
    data.polygons.foreach_set("material_index", slots)
    work = bmesh.new()
    work.from_mesh(data)
    bmesh.ops.remove_doubles(work, verts=work.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    work.to_mesh(data)
    work.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def carve(body, cutter, material_names):
    """body minus cutter as kit faces."""
    import bpy
    a, b = solid("body", body, material_names), solid("cutter", cutter, material_names)
    modifier = a.modifiers.new("cut", "BOOLEAN")
    modifier.operation, modifier.solver, modifier.object = "DIFFERENCE", "EXACT", b
    mesh = a.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    result, layer = Mesh(), mesh.uv_layers[0].data
    for polygon in mesh.polygons:
        result.face(material_names[polygon.material_index], [mesh.vertices[k].co[:] for k in polygon.vertices],
                    [layer[k].uv[:] for k in polygon.loop_indices], True)
    for obj in (a, b):
        bpy.data.objects.remove(obj)
    return result


def cap(mesh, material, ring, up):
    """Close a ring with a fan."""
    ring = np.asarray(ring, float)
    middle = ring.mean(axis=0)
    for k in range(len(ring)):
        q = [middle, ring[k], ring[(k+1) % len(ring)]]
        if not up:
            q = [q[0], q[2], q[1]]
        mesh.face(material, q, [(p[0], p[2]) for p in q], True)


def arch(seed=71, top=TOP, deep_foot=4.3, point=.62):
    """A giant that the road runs through: two buttressed legs that close to one trunk above a burnt opening.

    top: height of the opening. deep_foot: half its depth along the road at the foot. point: below 1 the opening is round,
    towards 1 it is pointed. The width at the ground is always HALF to either side."""
    rng, body = np.random.default_rng(seed), Mesh()
    n = 224
    angle = np.linspace(0., tau, n, endpoint=False)
    lobes, small, cut = waves(rng, 5, 4, 9), waves(rng, 5, 9, 15), furrows(rng, n)
    heights = np.r_[-4., -1., 0., .5, 1.2, 2.1, 3.2, 4.5, 6., 7.6, 9.2, 10.8, 12.4, 14.2, 16.4, 19., 22., 25., 28., 31., 34.]
    rings = []
    for h in heights:
        t = max(h, 0.)
        # Above the opening it narrows to the trunk of the crown that songredwood plants in it.
        above = max(h-16., 0.)
        crown = GROWN*shape.radius(max(h, 16.)*shape.HEIGHT/ARCH_TREE)*(1.005+.17*np.exp(-above/6.))
        rough = 1.-np.clip((h-18.)/14., 0., 1.)**2
        # Across the road the trunk spreads far beyond the opening, along it only as much as a giant would.
        blend = 1./(1.+np.exp((t-12.6)/2.3))
        wide = crown+(HALF+4.4-crown)*blend+1.5*np.exp(-t/1.7)
        deep = crown+(deep_foot-crown)*blend+1.1*np.exp(-t/1.7)
        c, s = np.cos(angle), np.sin(angle)
        r = (np.abs(c/deep)**2.4+np.abs(s/wide)**2.4)**(-1/2.4)
        root = np.exp(-t/2.2)
        r = r+root*(.8*np.maximum(0., lobes(angle)+.2)+.25*small(angle))+rough*(.22*lobes(angle)+.30-.30*cut(h*.7))
        if h == heights[-1]:
            r = np.full(n, crown*.999)
        rings.append(np.stack((r*c, np.full(n, h), -r*s), axis=1))
    skin(body, "bark", rings)
    cap(body, "bark", rings[0], False)
    cap(body, "bark", rings[-1], True)
    # The opening: a pointed arch swept along the road, its burnt walls uneven.
    cutter, stations = Mesh(), np.linspace(-14., 14., 29)
    side = np.linspace(0., 1., 15)
    rough = waves(rng, 6, 2, 9)
    outline = []
    for x in stations:
        row = []
        for sign in (1, -1):
            for t in side if sign > 0 else side[-2::-1]:
                y = top*np.sin(.5*pi*t)**1.05
                z = HALF*np.cos(.5*pi*t)**point if t < 1 else 0.
                swell = .28*float(rough(np.array([x*.33+sign*t*2.4]))[0])
                flare = .035*abs(x)**1.5*(1.-.5*t)
                row.append((x, y+swell*t+flare*.3*t, sign*(z+(swell+.25+flare)*(z > 0))))
        row = [(x, -7., row[0][2])]+row+[(x, -7., row[-1][2])]
        outline.append(row)
    outline = np.array(outline)
    for j in range(len(outline)-1):
        for i in range(outline.shape[1]):
            k = (i+1) % outline.shape[1]
            q = np.array([outline[j, i], outline[j+1, i], outline[j+1, k], outline[j, k]])
            along = np.linalg.norm(np.diff(outline[0], axis=0), axis=1).cumsum()
            v = np.r_[0., along, along[-1]+2.]
            cutter.face("char", q, [(p[0], v[m]) for p, m in zip(q, (i, i, i+1, i+1))], True)
    for row, up in ((outline[0], 0), (outline[-1], 1)):
        middle = np.array([row[0][0], 2., 0.])
        for i in range(len(row)):
            q = [middle, row[i], row[(i+1) % len(row)]]
            cutter.face("char", q if up else q[::-1], [(p[2], p[1]) for p in q])
    return carve(body, cutter, ["bark", "char"])


def bole(rng, length, r0, r1, sides=56, tilt=0.):
    """Rings of a lying trunk from z = 0 away from the road: rows of (sides, 3), its underside sunk into the ground."""
    angle = np.linspace(0., tau, sides, endpoint=False)
    cut, lobes = furrows(rng, sides), waves(rng, 4, 2, 5)
    rings = []
    for z in np.linspace(0., length, max(4, round(length/1.4))+1):
        r = r0+(r1-r0)*z/length
        r = r*(1.+.04*lobes(angle+.05*z))+.05-.12*cut(z)
        rings.append(np.stack((r*np.cos(angle), .74*r0+r*np.sin(angle)+tilt*z, np.full(sides, z)), axis=1))
    return rings


def lying(mesh, rings, rng):
    """Bark on a lying trunk and a cushion of moss along its back, whose wavy edges sink into the bark."""
    skin(mesh, "bark", rings)
    middle = np.array([r.mean(axis=0) for r in rings])
    reach = np.array([np.linalg.norm(r-m, axis=1).max() for r, m in zip(rings, middle)])
    z = np.linspace(rings[0][0, 2]+.3, rings[-1][0, 2]-.3, 3*len(rings))
    left, right = waves(rng, 6, 2, 13), waves(rng, 6, 2, 13)
    span = tau*(z-z[0])/np.ptp(z)
    low, high = .5*pi-.62-.30*left(span), .5*pi+.55+.30*right(span)
    rows = []
    for k, at in enumerate(z):
        m = np.array([np.interp(at, middle[:, 2], middle[:, i]) for i in (0, 1)])
        t = np.linspace(-1., 1., 9)
        turn = .5*(low[k]+high[k])+.5*t*(high[k]-low[k])
        r = np.interp(at, middle[:, 2], reach)+.05-.20*np.abs(t)**3-.25*(k in (0, len(z)-1))
        rows.append(np.stack((m[0]+r*np.cos(turn), m[1]+r*np.sin(turn), np.full(9, at)), axis=1))
    rows = np.array(rows)
    for j in range(len(rows)-1):
        for i in range(8):
            q = [rows[j, i], rows[j, i+1], rows[j+1, i+1], rows[j+1, i]]
            mesh.face("moss", q, [(p[0], p[2]) for p in q], True)


def face_of(mesh, ring, sign, plane=(0, 1)):
    """The sawn end of a trunk with its year rings, facing -z (sign -1), +z or up. plane: the axes it lies in."""
    middle = ring.mean(axis=0)
    reach = np.linalg.norm(ring-middle, axis=1).max()
    for k in range(len(ring)):
        q = [middle, ring[k], ring[(k+1) % len(ring)]]
        if sign < 0:
            q = [q[0], q[2], q[1]]
        # The year rings span the picture of songredwoodside once.
        mesh.face("rings", q, [tuple(.5+.48*(p[a]-middle[a])/reach for a in plane) for p in q])


def sawn(seed, length=17., r0=1.75, r1=1.3):
    """Half of a fallen giant, sawn off beside the road to let it pass."""
    rng, mesh = np.random.default_rng(seed), Mesh()
    rings = bole(rng, length, r0, r1)
    lying(mesh, rings, rng)
    face_of(mesh, rings[0], -1)
    face_of(mesh, rings[-1], 1)
    return mesh


def fallen(seed=9, length=30., r0=1.6, r1=1., roots=True):
    """A giant blown over long ago, its plate of roots standing upright. It lies from x = 0 towards +x."""
    rng, mesh = np.random.default_rng(seed), Mesh()
    rings = bole(rng, length, r0, r1, tilt=-.008)
    lying(mesh, rings, rng)
    face_of(mesh, rings[-1], 1)
    if roots:
        mesh.extend(root_plate(rng))
    else:
        face_of(mesh, rings[0], -1)
    turned = Mesh()
    turned.extend(mesh, axes=np.array([[0., 0., -1.], [0., 1., 0.], [1., 0., 0.]]))
    return turned


def root_plate(rng):
    """The upturned earth and torn roots at z = 0 of a blown-over trunk."""
    mesh = Mesh()
    plate = Mesh()
    angle = np.linspace(0., tau, 26, endpoint=False)
    lobes = waves(rng, 6, 3, 8)
    rows = []
    for z, r in ((.5, 1.1), (-.1, 2.6), (-.7, 2.9), (-1.1, 2.2), (-1.3, .9)):
        reach = r*(1.+.24*lobes(angle+z))
        rows.append(np.stack((reach*np.cos(angle), 1.5+reach*np.sin(angle), np.full(26, z)), axis=1))
    skin(plate, "soil", rows[::-1])
    plate.face("soil", rows[-1][::-1], rows[-1][::-1, :2])
    mesh.extend(plate)
    for k in range(17):
        a = tau*k/17+rng.uniform(-.15, .15)
        d = np.array([cos(a), sin(a), 0.])
        p = np.array([0., 1.5, -.7])+d*2.2
        for step in range(3):
            q = p+d*rng.uniform(.4, .8)+rng.uniform(-.25, .25, 3)+[0., -.12*step, -.12]
            mesh.log("bark", p, q, (.13, .085, .05)[step], 5, ends=True)
            p = q
    return mesh


def rail(length):
    """The parks' guardrail: a squared timber on heavy posts, a steel band behind it. Its face stands on the line."""
    rng, mesh = np.random.default_rng(int(length)), Mesh()
    h = length/2
    mesh.beam("timber", (-h, .62, .11), (h, .62, .11), .20, .27, rng=rng)
    mesh.box("steel", (0., .62, .216), (length, .15, .012), grain=0)
    for x in np.arange(-h+1., h, 2.):
        mesh.box("timber", (x, .10, .34), (.24, 1.56, .24), grain=1, rng=rng)
        mesh.box("timber", (x, .62, .225), (.20, .24, .03), grain=1, rng=rng)
    return mesh


def barrier():
    """Four metres of the same timber as a rail that is seen and hit from both sides, along x around z = 0. It follows
    the road where songrails narrows it."""
    rng, mesh = np.random.default_rng(44), Mesh()
    for z in (-.15, .15):
        for x in np.arange(-1.5, 2., 1.):
            mesh.box("timber", (x, .62, z), (1., .27, .11), grain=0, offset=(x, 3.*z))
    for x in (-1., 1.):
        mesh.box("timber", (x, .37, 0.), (.22, .98, .19), grain=1, rng=rng)
    return mesh


MODELS = {"trunka": lambda: trunk(3), "trunkb": lambda: trunk(21, .62), "trunkc": lambda: trunk(35), "trunkd": lambda: trunk(52, .45),
          "arch": arch, "archb": lambda: arch(88, 12.4, 3.4, .80), "sawna": lambda: sawn(12), "sawnb": lambda: sawn(15, 12., 1.7, 1.25), "fallen": fallen, "fallenb": lambda: fallen(23, 21., 1.25, .8, False), "fallenc": lambda: fallen(31, 26., 1.9, 1.3),
          "stump": lambda: trunk(4, top=2.6), "stumpb": lambda: trunk(66, .75, 4.1), "stumpc": lambda: trunk(77, top=1.3),
          "rail": lambda: rail(4.), "raillong": lambda: rail(8.), "barrier": barrier}


def dress():
    """Photos on the preview's materials and magenta on every back face."""
    import bpy
    for material in bpy.data.materials:
        tree, spec = material.node_tree, PHOTOS[material.name]
        shader = tree.nodes["Principled BSDF"]
        shader.inputs["Roughness"].default_value = .9
        tint = (*TINT.get(material.name, (1., 1., 1.)), 1.)
        if spec:
            name, metres = spec
            image, coords, mapping, mix = (tree.nodes.new("ShaderNode"+k) for k in ("TexImage", "TexCoord", "Mapping", "MixRGB"))
            image.image = bpy.data.images.load(str(ROOT/f"assets/textures/{name}/{name}_2K-JPG_Color.jpg"), check_existing=True)
            mapping.inputs["Scale"].default_value = (1/metres, 1/metres, 1.)
            mix.blend_type, mix.inputs[0].default_value, mix.inputs[2].default_value = "MULTIPLY", 1., tint
            tree.links.new(coords.outputs["UV"], mapping.inputs[0])
            tree.links.new(mapping.outputs[0], image.inputs[0])
            tree.links.new(image.outputs[0], mix.inputs[1])
            tree.links.new(mix.outputs[0], shader.inputs["Base Color"])
        else:
            shader.inputs["Base Color"].default_value = tint
        side, alarm, choose = (tree.nodes.new("ShaderNode"+k) for k in ("NewGeometry", "Emission", "MixShader"))
        alarm.inputs["Color"].default_value = (1., 0., 1., 1.)
        output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
        for a, b in ((side.outputs["Backfacing"], choose.inputs[0]), (shader.outputs[0], choose.inputs[1]),
                     (alarm.outputs[0], choose.inputs[2]), (choose.outputs[0], output.inputs["Surface"])):
            tree.links.new(a, b)


def main():
    from build_alpine_pit import preview, reset
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if "--preview" in args:
        folder = Path(args[args.index("--preview")+1])
        folder.mkdir(parents=True, exist_ok=True)
        for name in args[args.index("--preview")+2:] or MODELS:
            reset()
            mesh = MODELS[name]()
            p = np.concatenate([f[0] for faces in mesh.parts.values() for f in faces])
            low, high = p.min(axis=0), p.max(axis=0)
            low[1], high[1] = max(low[1], 0.), min(high[1], 15.)
            size, middle = max(1.2, np.linalg.norm(high-low)), .5*(low+high)
            objs = kit.objects(mesh, name)
            dress()
            look = np.array((-1., .22, -.55)) if name.startswith("arch") else np.array((-.55, .22, -1.))
            preview(objs, folder/(name+".png"), middle+look*size*1.05, middle)
            print(f"{name}: {mesh.count()} corners", flush=True)
        return
    reset()
    objs = []
    for name, build in MODELS.items():
        mesh = build()
        objs += kit.objects(mesh, name)
        print(f"{name}: {mesh.count()} corners", flush=True)
    kit.export(ROOT/"assets/music/redwood.glb", objs)


if __name__ == "__main__":
    main()
