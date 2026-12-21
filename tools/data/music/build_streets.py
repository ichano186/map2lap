"""Run with project Python to make the daylight barriers and night fittings in Blender.

Each barrier spans four metres along X with metre ribs for the road fitter. Local Y is up,
-Z faces the street. The lights mount against a wall at Z=0, centred on the fixing plate.
"""

import itertools
import subprocess
import sys
import tempfile
from math import cos, pi, sin, tau
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / "assets"
# Long tiles preserve the scale of wood grain, masonry courses and painted stripes.
COLORS = {"iron": "384049", "zinc": "919997", "silver": "c9d0ce", "rubber": "242628",
              "red": "d3271f", "opal": "faf1cf", "brass": "ce9241", "patina": "695033",
              "tile": "167e78", "ochre": "cb7c4c", "sand": "f7cb8d", "mortar": "848379",
              "amber": "ffb039", "gold": "f7d077", "enamel": "195260", "white": "eee9db"}
RECTS = {"stone": (0, 0, 1024, 256), "jersey": (0, 256, 1024, 256),
             "wood": (0, 512, 1024, 128), "frieze": (0, 640, 1024, 128)}
RECTS.update({key: (128*(i % 8), 768+128*(i//8), 128, 128) for i, key in enumerate(COLORS)})


def atlas(file):
    """Weather the three surfaces, add the ceramic frieze and the worn chevrons."""
    from PIL import Image, ImageDraw

    rng = np.random.default_rng(8149)

    def scan(name, box):
        base = Image.open(next((ASSETS/"textures"/name).glob("*_Color.jpg"))).convert("L")
        luma = np.asarray(base.crop(box).resize((1024, 256)), float)
        return luma/luma.mean()

    def noise(h, w, size=(1024, 256)):
        return np.asarray(Image.fromarray(rng.normal(size=(h, w)).astype("f")).resize(size, Image.Resampling.BICUBIC))

    result = Image.new("RGB", (1024, 1024))

    def put(key, data):
        result.paste(Image.fromarray(np.uint8(np.clip(data, 0, 255))), RECTS[key][:2])

    stone = scan("Bricks096", (0, 214, 2048, 726))
    put("stone", stone[:, :, None]*[202, 139, 88])
    y, x = np.indices(stone.shape)
    cement = scan("Concrete034", (0, 436, 2048, 948))
    grains = noise(256, 1024)
    pours = noise(5, 144)
    damp = np.clip((y-162+21*noise(4, 28)+9*pours)/66, 0, 1)
    wall = (cement**1.25+.038*pours+.041*grains)[:, :, None]*[159, 154, 144]
    wall *= 1-damp[:, :, None]*[.56, .44, .54]
    band = (y >= 30) & (y < 89)
    stripe = ((x-.65*y) % 128 < 64) ^ (x//512 > 0)
    paint = np.where(stripe[:, :, None], [244, 177, 42], [38, 40, 39])
    intact = band & (grains+.53*noise(48, 202)+.5*pours > -1.68)
    wall[intact] = paint[intact]*(.85+.08*grains+.12*(cement-1))[intact, None]
    for i in range(10):
        for j in (114, 198):
            d = (x-51-102*i)**2 + (y-j)**2
            wall[d < 34] *= 1.2
            wall[d < 19] *= .35
    wall[:, :7] *= .63
    wall[:, -7:] *= .63
    put("jersey", wall)
    wood = scan("Planks023A", (0, 442, 2048, 954))[::2]
    put("wood", (wood**1.18)[:, :, None]*[145, 98, 65])
    ribbon = Image.new("RGB", (1024, 128), "#ebe0c2")
    pen = ImageDraw.Draw(ribbon)
    for i in range(17):
        cx = i*64
        for radius, ink in ((40, "#0b554f"), (31, "#27a398"), (18, "#fcdea3"), (10, "#17445a")):
            pen.polygon([(cx-radius, 64), (cx, 64-radius), (cx+radius, 64), (cx, 64+radius)], ink)
        for cy in (22, 106):
            pen.polygon([(cx+16, cy), (cx+32, cy-14), (cx+48, cy), (cx+32, cy+14)], "#154061")
        pen.line((cx, 0, cx, 128), "#aba98e", 2)
    put("frieze", np.asarray(ribbon)*(.98+.052*grains[:128, :, None]))
    for key, hexcode in COLORS.items():
        rgb = list(bytes.fromhex(hexcode))
        factor = 1+.035*noise(128, 128, (128, 128))+.033*noise(6, 9, (128, 128))
        put(key, factor[:, :, None]*rgb)
    result.save(file, quality=93, subsampling=0)


class Module:
    """One local coordinate system, one material, separate editable assemblies."""

    def __init__(self, name, image, offset):
        import bpy

        self.collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.collection)
        self.offset = offset
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        tree = self.mat.node_tree
        picture = tree.nodes.new("ShaderNodeTexImage")
        picture.image = image
        shader = tree.nodes.get("Principled BSDF")
        tree.links.new(picture.outputs["Color"], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = .79
        self.points, self.uv, self.faces = [], [], []

    def face(self, key, points, uv=None):
        start = len(self.points)
        self.points.extend((x, -z, y) for x, y, z in points)
        self.faces.append(range(start, start+len(points)))
        if uv is None:
            uv = [(.5+.43*cos(tau*i/len(points)), .5+.43*sin(tau*i/len(points))) for i in range(len(points))]
        x, y, w, h = RECTS[key]
        self.uv.extend(((x+4+(w-8)*u)/1024, 1-(y+4+(h-8)*v)/1024) for u, v in uv)

    def part(self, label):
        import bpy

        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.uv_layers.new().data.foreach_set("uv", np.asarray(self.uv, "f").ravel())
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(label, mesh)
        self.collection.objects.link(obj)
        obj.location = self.offset
        self.points, self.uv, self.faces = [], [], []

    def beam(self, key, profile, ends=None):
        """Extrude a clockwise YZ outline along four metres with aligned seams at each rib."""
        bottom, top = np.min(profile, axis=0)[0], np.max(profile, axis=0)[0]
        for x in range(-2, 2):
            for i, (y, z) in enumerate(profile):
                a, b = profile[(i+1) % len(profile)]
                points = [(x, y, z), (x+1, y, z), (x+1, a, b), (x, a, b)]
                if y == a:
                    self.face(ends or key, points, [(.5+u*.25, (w-z)/(b-z)) for u, _, w in points])
                else:
                    self.face(key, points, [(.5+u*.25, (top-v)/(top-bottom)) for u, v, _ in points])
        # Both ends are exposed at the central pit divider. Use a solid cut surface
        # instead of drawing a stretched repeat of a four-metre course across its end.
        for x in (-2, 2):
            face = [(x, y, z) for y, z in profile]
            self.face(ends or key, face if x < 0 else face[::-1])

    def box(self, key, centre, size, angle=0.):
        """A housing or mounting plate with optional pitch about its long axis."""
        x, y, z = centre
        a, b, c = np.array(size)*.5
        points = [(x+i, y+j*cos(angle)-k*sin(angle), z+j*sin(angle)+k*cos(angle))
                  for i in (-a, a) for j in (-b, b) for k in (-c, c)]
        for side in ((0, 1, 3, 2), (5, 4, 6, 7), (0, 4, 5, 1), (3, 7, 6, 2), (0, 2, 6, 4), (5, 7, 3, 1)):
            self.face(key, [points[i] for i in side])

    def rod(self, key, start, end, r, sides=8):
        """A peg, rib or diagonal brace, with closed ends."""
        a, b = np.array(start), np.array(end)
        axis = (b-a)/np.linalg.norm(b-a)
        n = np.cross(axis, [1., 0., 0.] if abs(axis[0]) < .8 else [0., 1., 0.])
        n *= r/np.linalg.norm(n)
        m = np.cross(axis, n)
        ring = [n*cos(tau*i/sides)+m*sin(tau*i/sides) for i in range(sides)]
        for i, v in enumerate(ring):
            u = ring[i-1]
            self.face(key, [a+u, a+v, b+v, b+u])
        self.face(key, [a+v for v in reversed(ring)])
        self.face(key, [b+v for v in ring])

    def lathe(self, key, profile, sides=10, z=-.63):
        """Faceted brass and coloured glass at the same distance from the mounting plate."""
        rings = [[(r*cos(tau*i/sides), h, z+r*sin(tau*i/sides)) for i in range(sides)] for h, r in profile]
        for a, b in itertools.pairwise(rings):
            for i in range(sides):
                self.face(key, [a[i-1], b[i-1], b[i], a[i]])


def alpine(b):
    """Timber-clad steel, paired 20 cm high beams and protected flashing."""
    for x in (-1.5, .5):
        b.box("zinc", (x, .398, 0), (.115, .796, .132))
        b.box("iron", (x, .056, 0), (.235, .112, .21))
        b.box("silver", (x, .816, 0), (.16, .046, .194))
        for sign in (-1, 1):
            b.box("rubber", (x, .522, sign*.067), (.14, .53, .014))
            for y in (.344, .681):
                b.rod("zinc", (x, y, sign*.177), (x, y, sign*.201), .043, 10)
                b.rod("iron", (x, y, sign*.2), (x, y, sign*.221), .024, 6)
    b.part("Steel shoes, posts and through bolts")
    for sign in (-1, 1):
        for y in (.344, .681):
            profile = [(y+h, sign*.132+z) for h, z in
                       [(-.1, -.043), (-.1, .043), (-.083, .06), (.083, .06),
                        (.1, .043), (.1, -.043), (.083, -.06), (-.083, -.06)]]
            b.beam("wood", profile, "patina")
        b.box("iron", (-1.175, .681, sign*.2), (.218, .147, .021))
        b.box("red" if sign < 0 else "opal", (-1.175, .681, sign*.216), (.173, .099, .016))
    b.part("Chamfered larch planks and reflectors")


def morocco(b):
    """Dressed lower courses with a glazed band and bevelled coping."""
    b.beam("stone", [(0, -.225), (0, .225), (.112, .225), (.153, .178),
                     (.572, .169), (.6, .181), (.6, -.181), (.572, -.169),
                     (.153, -.178), (.112, -.225)], "ochre")
    b.part("Ochre fieldstone plinth")
    for lo, hi, depth, key in ((.6, .638, .186, "sand"), (.638, .759, .17, "frieze"),
                               (.759, .787, .193, "sand"), (.787, .82, .205, "tile")):
        b.beam(key, [(lo, -depth), (lo, depth), (hi, depth), (hi, -depth)], "ochre")
    b.beam("sand", [(.82, -.221), (.82, .221), (.851, .221), (.878, .189),
                    (.878, -.189), (.851, -.221)], "ochre")
    b.part("Zellij and sandstone coping")


def favelas(b):
    """Weathered two-sided New Jersey section, rebated joints and cast-in lifting sockets."""
    b.beam("jersey", [(0, -.287), (0, .287), (.09, .287), (.323, .14),
                      (.842, .086), (.881, .05), (.881, -.05), (.842, -.086),
                      (.323, -.14), (.09, -.287)], "mortar")
    b.part("Poured concrete and weathered paint")
    for x in (-1.56, 1.56):
        b.box("iron", (x, .889, 0), (.138, .023, .079))
        b.box("rubber", (x, .901, 0), (.088, .007, .045))
        for s in (-1, 1):
            b.box("rubber", (x, .041, s*.285), (.242, .082, .025))
            b.box("zinc", (x, .813, s*.094), (.134, .057, .025), -.1*s)
            b.box("amber", (x, .814, s*.111), (.098, .031, .018), -.1*s)
    b.part("Recesses, lifting sockets and reflectors")


def sconce(b, glass):
    """Wall-mounted brazier lantern. The glass sits inside the pierced copper cage."""
    b.box("patina", (0, 0, -.021), (.34, .71, .1))
    b.box("brass", (0, 0, -.079), (.25, .6, .044))
    b.rod("patina", (0, -.26, -.05), (0, -.26, -.63), .067)
    b.rod("brass", (0, .18, -.07), (0, -.26, -.5), .038)
    b.lathe("patina", [(-.596, .008), (-.5, .089), (-.432, .051), (-.32, .156),
                       (-.272, .176), (-.13, .245), (-.105, .237)])
    b.lathe("brass", [(-.151, .257), (-.09, .256), (-.051, .214)])
    b.part("Mount, cantilever and chased bowl")
    glass.lathe("amber", [(-.108, .203), (.409, .298)])
    glass.part("Honey glass")
    for i in range(10):
        def p(j, y, r):
            a = tau*j/10
            return r*cos(a), y, -.63+r*sin(a)

        lo, high = p(i, -.091, .235), p(i, .42, .327)
        b.rod("brass", lo, high, .016, 5)
        for k in (-.5, .5):
            mid = p(i+k, .167, .266)
            b.rod("patina", lo, mid, .01, 4)
            b.rod("patina", mid, high, .01, 4)
    b.part("Lozenge tracery")
    b.lathe("brass", [(.394, .319), (.449, .366), (.49, .355)])
    b.lathe("patina", [(.49, .353), (.522, .297), (.641, .165), (.71, .135)])
    b.lathe("gold", [(.7, .15), (.73, .157), (.792, .069), (.87, .04), (.935, .004)])
    b.part("Crown and finial")


def work(b, glass):
    """Downturned rectangular work light with a yoke and a cooling block."""
    b.box("iron", (0, 0, -.029), (.247, .305, .105))
    b.box("zinc", (0, 0, -.43), (.072, .077, .793))
    b.rod("iron", (0, -.121, -.055), (0, 0, -.402), .031)
    b.box("iron", (0, 0, -.79), (.71, .05, .061))
    for sign in (-1, 1):
        b.box("iron", (.342*sign, -.1, -.79), (.041, .234, .06))
        b.rod("zinc", (.308*sign, -.172, -.79), (.378*sign, -.172, -.79), .043)
    b.part("Wall cantilever and adjustable yoke")
    angle = pi/6
    for i in range(-4, 5):
        b.box("iron", (.062*i, -.112, -.765), (.025, .09, .29), angle)
    b.box("iron", (0, -.176, -.79), (.64, .11, .38), angle)
    b.box("silver", (0, -.221, -.816), (.58, .03, .32), angle)
    b.part("Cast hood, cooling ribs and gasket")
    glass.box("opal", (0, -.237, -.825), (.523, .024, .274), angle)
    glass.part("Prismatic lens")


def post(b, glass, rio):
    """Seven-metre twin-arm stanchion, with base plate and two downward-facing road optics."""
    finish, trim = ("zinc", "iron") if rio else ("enamel", "brass")
    b.box("iron", (0, .034, 0), (.35, .068, .33))
    for x in (-.126, .126):
        for z in (-.116, .116):
            b.rod("zinc", (x, .068, z), (x, .105, z), .025, 6)
    b.lathe(finish, [(.065, .141), (.19, .141), (.32, .114), (1.07, .114), (1.16, .089),
                     (5.82, .064), (6.34, .064), (6.44, .078)], sides=12, z=0)
    for y, r in ((.21, .134), (1.05, .122), (5.76, .079), (6.32, .079)):
        b.lathe(trim, [(y, r), (y+.056, r)], sides=12, z=0)
    if rio:
        for y in (.39, .62, .85):
            b.lathe("amber", [(y, .119), (y+.086, .119)], sides=12, z=0)
        b.lathe("iron", [(6.43, .092), (6.51, .092), (6.53, .006)], z=0)
    else:
        b.lathe("brass", [(6.42, .097), (6.56, .118), (6.64, .069), (6.83, .052),
                          (6.88, .127), (6.98, .075), (7.12, .005)], z=0)
    b.part("Bolted foot and tapered post")
    for s in (-1, 1):
        arm = [(0, y, s*z) for y, z in
               ((6.19, 0), (6.48, .34), (6.72, .79), (6.85, 1.26), (6.89, 1.59), (6.89, 2.14))]
        for a, end in itertools.pairwise(arm):
            b.rod(finish, a, end, .057)
        b.rod(trim, (0, 5.84, 0), (0, 6.816, 1.16*s), .032, 6)
        b.box(finish, (0, 6.821, s*2.08), (.49, .151, .89))
        b.box(trim, (0, 6.736, s*2.08), (.527, .055, .917))
        if glass:
            glass.box("opal", (0, 6.682, s*2.08), (.453, .071, .845))
    b.part("Opposed arms and optics")
    if glass:
        glass.part("Twin road lenses")


def build(sheet):
    """Save an editable gallery, then return each role to the common module origin."""
    import bpy
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    image = bpy.data.images.load(sheet)
    image.pack()
    image.filepath = "//streets.jpg"
    image.packed_files[0].filepath = image.filepath
    for fn, y, z in ((alpine, -1.7, 1.52), (morocco, 0, .79), (favelas, 1.7, 0)):
        fn(Module(fn.__name__, image, (0, y, z)))
    for fn, offset in ((sconce, (1.52, -.72, 4.76)), (work, (-1.25, -.35, 4.49))):
        fn(Module(fn.__name__, image, offset), Module(fn.__name__+"_glass", image, offset))
    for rio, label, offset in ((False, "medina_post", (-4.3, 2.4, 0)), (True, "rio_post", (4.3, -2.4, 0))):
        glass = Module(label+"_glass", image, offset)
        post(Module(label, image, offset), glass, rio)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.type = "SOLID"
            view.shading.color_type = "TEXTURE"
            view.shading.show_cavity = True
            view.overlay.show_overlays = False
            view.lens = 72.
            view.region_3d.view_rotation = Vector((-.62, -1, -.53)).to_track_quat("-Z", "Y")
            view.region_3d.view_location = (-.38, .14, 3.14)
            view.region_3d.view_distance = 18.
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"song-streets.blend"), compress=True, relative_remap=False)
    for obj in bpy.context.scene.objects:
        obj.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=str(ASSETS/"music/streets.glb"), export_format="GLB",
                              export_animations=False, export_image_format="AUTO")


if __name__ == "__main__":
    if "--" in sys.argv:
        build(sys.argv[-1])
    else:
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)/"streets.jpg"
            atlas(path)
            subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1",
                            "-P", __file__, "--", str(path)], check=True)
