"""Rebuild Alien's packed Blender modules with blender -b -P tools/data/music/build_mycelium.py.

X crosses the road, Y follows it, Z is height. The wall sockets are at X ±20 m.
Export removes only the layout translations, keeping the add-ons on the same sockets.
"""
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import alien_fossil

ROOT, BARK, IVORY, BASALT, GILLS, CORAL, CAP, GOLD, JADE, ROSE, EYE, GLASS, RUNE, COPPER, LIME, MARROW = range(16)
RNG = np.random.default_rng(7461)


def atlas():
    """Paint the continuous wraps for the lathed caps, carved metal and swept bones."""
    n = 512
    y, x = np.mgrid[0:n, 0:n]/n

    def noise(h, w):
        grid = RNG.standard_normal((h+1, w))
        j, i = (y*h).astype(int), (x*w).astype(int)
        a, b = x*w-i, y*h-j
        return sum(grid[j+v, (i+u)%w]*p*q for u, p in enumerate((1-a, a)) for v, q in enumerate((1-b, b)))

    warp = noise(5, 6)+.28*noise(17, 15)
    pith = noise(6, 79)
    grit = noise(112, 121)*.06+noise(n, n)*.047
    phase = tau*(x*13+.18*warp+.023*pith)
    fibre = .14*np.sin(phase)+.1*np.cos(phase*3)+.09*pith
    cells = abs(noise(8, 14)+.13*noise(33, 54))
    thread = np.exp(-13*cells)
    seam = np.exp(-26*np.sin(phase/2)**2)
    # Pores are rings with a luminous lip and a darker core. Stagger the rows.
    a = (x*17+.48*np.floor(y*10)+.14*warp)%1-.5
    b = (y*10+.08*warp)%1-.5
    r = np.hypot(a, b)
    pores = np.exp(-220*(r-.19)**2)*np.clip(.6+noise(8, 14), 0, 1)
    tiles = []

    def paint(base, relief, light=(0, 0, 0), mask=0.):
        colour = np.array(base)*(relief+grit)[..., None]+np.array(light)*np.asarray(mask)[..., None]
        # Extend the wrap into a gutter for filtered mip levels.
        tiles.append(np.pad(colour[8:-8, 8:-8], ((8, 8), (8, 8), (0, 0)), mode="edge"))

    paint((59, 34, 86), .52+y*.68+fibre, (55, 205, 182), seam*y**2)
    paint((45, 28, 79), 1.+fibre+.18*warp, (72, 196, 190), .54*seam+thread*.42)
    paint((188, 174, 152), .69+.26*fibre+.092*warp-.28*thread-.1*seam, (26, 34, 49), np.sin(pi*y)**2)
    paint((35, 29, 66), 1.+.21*warp+.16*pith, (81, 41, 90), thread)
    for base, light in [((36, 90, 127), (79, 212, 151)), ((135, 32, 87), (149, 142, 64))]:
        folds = (.5+.5*np.cos(tau*68*x+.64*warp))**2
        paint(base, .65+.53*y+.17*warp, light, (.18+.76*folds)*np.sin(pi*y)+.83*y**8)
    for base, light in [((66, 26, 116), (56, 246, 238)), ((142, 43, 82), (255, 171, 75))]:
        paint(base, .78+.21*warp+fibre+.24*y, light, .21*thread+pores+.89*(1-y)**9)
    for base, light in [((33, 207, 204), (104, 57, 48)), ((221, 55, 129), (77, 129, 42)),
                        ((251, 134, 43), (71, 123, 123))]:
        paint(base, .62+.46*np.sin(y*pi)+fibre*.35, light, seam+.61*y)
    # V holds baked cavity shading on the skull. Preserve dark violet in the deepest openings.
    paint((221, 204, 176), y**.82*(1.18+.15*fibre+.08*warp-.23*thread), (18, 12, 35), 1.-y)
    # Offset angular sigils, cut into dark ceramic with a bright inner channel.
    u, v = (x*8)%1-.5, (y*5)%1-.5
    glyph = np.minimum(abs(abs(u)+abs(v)-.31), np.where(abs(v) > .21, abs(u), 1.))
    paint((33, 22, 59), .92+.12*warp, (255, 154, 43), np.exp(-670*glyph**2))
    paint((141, 71, 54), .99+.16*warp+fibre, (96, 95, 55), seam+.33*thread)
    paint((126, 223, 91), .81+.17*warp, (130, 85, 100), pores+seam)
    paint((108, 48, 62), .84+fibre+.18*warp, (237, 118, 47), thread+pores)
    rgba = np.ones((4*n, 4*n, 4), dtype='f')
    rgba[:, :, :3] = np.clip(np.vstack([np.hstack(tiles[i:i+4]) for i in range(0, 16, 4)])/255., 0, 1)
    image = bpy.data.images.new("Mycelium • nacre, phosphor, bone and bronze", 4*n, 4*n, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    image.filepath_raw = "//mycelium.png"
    image.packed_files[0].filepath = image.filepath
    return image


class Module:
    """One smooth, editable Blender mesh with a material role and local sockets."""

    def __init__(self):
        self.vertices, self.faces, self.uv = [], [], []
        self.group = 0

    def skin(self, rows, tile):
        """Join closed rings. Split UVs only on the seam, keeping its normals continuous."""
        n = len(rows[0])
        for j, row in enumerate(rows):
            k = len(self.vertices)
            self.vertices.extend(row)
            if not j:
                continue
            for i in range(n):
                b = (i+1)%n
                self.faces.append((k-n+i, k-n+b, k+b, k+i))
                for u, v in ((i, j-1), (i+1, j-1), (i+1, j), (i, j)):
                    self.uv.append((self.group+(tile%4+.02+.96*u/n)/4, (tile//4+.02+.96*v/(len(rows)-1))/4))

    def sweep(self, path, tile, sides=12, depth=1.):
        """Sweep a fluted stem along (x, y, z, radius) samples with parallel transport."""
        axes = [Vector(p[:3]) for p in path]
        rows = []
        u = Vector((0, 1, 0))
        for i, centre in enumerate(axes):
            w = (axes[min(i+1, len(axes)-1)]-axes[max(i-1, 0)]).normalized()
            v = w.cross(u).normalized()
            u = v.cross(w)
            row = []
            for j in range(sides):
                t = tau*j/sides
                radius = path[i][3]*(1+.055*cos(5*t+i*.29))
                row.append(centre+float(radius)*(u*depth*cos(t)+v*sin(t)))
            rows.append(row)
        self.skin(rows, tile)

    def bud(self, centre, radii, tile, sides=16, steps=10, tilt=0.):
        """Ellipsoid with polar fans and a tilted major axis."""
        x, y, z = centre
        a, b, c = radii
        rows = []
        for t in np.linspace(-pi/2, pi/2, steps+1):
            row = []
            for j in range(sides):
                h = a*cos(t)*cos(tau*j/sides)
                k = c*sin(t)
                row.append((x+h*cos(tilt)-k*sin(tilt), y+b*cos(t)*sin(tau*j/sides), z+h*sin(tilt)+k*cos(tilt)))
            rows.append(row)
        self.skin(rows, tile)

    def save(self, role, location):
        mesh = bpy.data.meshes.new(role)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', np.ones(len(self.faces), dtype=bool))
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.asarray(self.uv, dtype='f').ravel())
        # Weld polar rings to a single vertex while preserving each fan's UVs.
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.remove_doubles(edit, verts=list(edit.verts), dist=.00001)
        edit.to_mesh(mesh)
        edit.free()
        obj = bpy.data.objects.new(role, mesh)
        obj["module"] = True
        obj.location = location
        bpy.context.scene.collection.objects.link(obj)
        mat = bpy.data.materials.new(role)
        mat.use_nodes = True
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = IMAGE
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        mesh.materials.append(mat)
        return obj


def crown(m, x, y, z, width, height, warm=False, sides=40):
    """Undulating radial gills beneath a spotted bell, with a rolled luminous lip."""
    def ring(r, h):
        row = []
        for i in range(sides):
            a = tau*i/sides
            radius = width*r*(1+.046*cos(5*a+.4*z)+.039*sin(3*a+.7)+.018*sin(7*a+.3*z))
            ripple = width*(.048*sin(5*a)+.024*cos(9*a)+.056*sin(a+.3*z))*r*r
            row.append((x+radius*cos(a)+.11*h*width, y+radius*sin(a), z+h*height+ripple))
        return row

    edge = ring(1., 0.)
    m.skin([ring(r, .35*(1-r*r)) for r in (0., .25, .6, .9)]+[edge], CORAL if warm else GILLS)
    lip = ring(.995, .075)
    m.skin([edge, ring(1.015, .034), lip], EYE if warm else JADE)
    m.skin([lip]+[ring(cos(t), sin(t)) for t in np.linspace(.19, pi/2, 8)], GOLD if warm else CAP)


def flora():
    """Three sizes of fruiting body, a branching rosette, pitcher cups and curled fiddleheads."""
    for role, h, r, rise, n, loc in (("canopy", 34, 21, 10, 52, (-64, 46, 0)),
                                     ("bell", 14, 9, 12, 32, (-27, 38, 0))):
        m = Module()
        m.sweep([(r*.16*sin(t*5), r*.07*cos(t*4), t*h, r*(.10+.15*(2*t-1)**4))
                 for t in np.linspace(-.11, 1.12, 13)], ROOT, 20)
        crown(m, -.16*r, 0, h, r, rise, role == "bell", n)
        # A fringe with drooping, weighted tips, anchored inside the folds.
        for i in range(7):
            a = tau*i/7
            x, y = r*(.72*cos(a)-.16), r*.72*sin(a)
            drop = r*(.22+.16*sin(a*3+1.3))
            path = [(x+.05*r*sin(a+4*t), y+.04*r*t*t, h+.34*rise*(1-t)-drop*t,
                     r*(.016-.008*t)) for t in np.linspace(0., 1., 5)]
            m.sweep(path, BARK, 5)
            m.bud(path[-1][:3], (.023*r, .023*r, .05*r), JADE if i%2 else ROSE, 6, 4)
        m.save(role, loc)
    m = Module()
    for i in range(4):
        a = i*2.4
        h = 10-i*1.6
        x, y = (i+1)*cos(a), (i+1)*sin(a)
        m.sweep([(x*t, y*t, t*h, .34-.20*t) for t in (-.19, .27, .7, 1.)], ROOT, 7)
        m.sweep([(x+t*t*cos(a), y+t*t*sin(a), h+t*2., r) for t, r in (
            (-.81, .02), (-.68, .69), (-.39, .92), (.02, .87), (.39, .68), (.72, .29), (1., .01))],
            (ROSE, EYE, JADE, ROSE)[i], 9)
    m.save("lantern", (-10, 34, 0))
    m = Module()
    for i in range(7):
        a = 2.4*i
        path = []
        for t in np.linspace(-.2, 1., 10):
            r = (.8+t**2)*(2.+i*.25)
            path.append((r*cos(a), r*sin(a), t*(11.-i), .08+1.12*sin(pi*max(t, 0))**2))
        m.sweep(path, (ROOT, BARK, JADE)[i%3], 8, .36)
    m.save("frond", (4, 33, 0))
    m = Module()
    for x, h in ((0., 16.), (-5., 8.), (4., 10.)):
        m.sweep([(x*t, .8*sin(t*4), h*t, h*(.047+.24*max(t, 0)**4))
                 for t in np.linspace(-.16, 1., 9)], ROOT, 12)
        m.sweep([(x, -.6, h*t, h*r) for t, r in ((.98, .26), (1.01, .30), (1.04, .29),
                (1.05, .26), (.99, .22), (.86, .13), (.8, .001))], CORAL, 16)
        m.bud((x, -.6, h*1.01), (h*.11,)*3, EYE, 10, 6)
    m.save("chalice", (20, 33, 0))
    m = Module()
    for side, h in ((-1, 21), (1, 14)):
        path = [(side*3, 0, t*h, 1.6-.82*t) for t in np.linspace(-.18, 1., 9)]
        for t in np.linspace(.1, 5.3, 26):
            r = h*(.32-.042*t)
            path.append((side*(3+r*(1-cos(t))), .9*t, h+r*sin(t), .78-.085*t))
        m.sweep(path, ROOT, 10)
        m.bud(path[-1][:3], (1.4,)*3, LIME, 12, 8)
    m.save("crook", (43, 34, 0))


def bracket(m, x, y, z, width, reach, warm, sides):
    """An asymmetric shelf. On a bank the thick back goes into the wall along +Y."""
    def ring(r, h):
        row = []
        for i in range(sides):
            a = tau*i/sides
            k = r*(1.+.11*cos(3*a+z)+.065*sin(5*a))
            u, v = k*cos(a), k*sin(a)
            row.append((x+width*(u-.14*v), y+reach*v, z+width*(h+.12*u+.07*cos(5*a)*r*r)))
        return row

    rim = ring(1., .07)
    m.skin([ring(0., -.18), ring(.56, -.09), rim], CORAL if warm else GILLS)
    m.skin([rim, ring(.97, .15), ring(.65, .25), ring(0., .35)], GOLD if warm else CAP)


def flute(vent, i, x, y, h, r):
    """Curl the layers of stalk i over the rim at height h and down its luminous throat."""
    def section(t, width):
        row = []
        for j in range(9):
            a = tau*j/9
            radius = width*r*(1.+.13*cos(3*a-i)+.065*cos(7*a+t))
            row.append((x+radius*cos(a)+t*t*(x-.8), y+radius*sin(a)+t*.7,
                        h*t+r*(.29*cos(2*a+i)+.12*sin(5*a))))
        return row

    rim = section(1., .57)
    vent.skin([section(t, w) for t, w in ((-.55, 1.3), (.16, 1.07), (.49, .85),
               (.71, .59), (.88, .54), (.95, .63))]+[rim], ROOT)
    vent.skin([rim, section(.99, .42), section(.84, .26), section(.72, 0.)], CORAL if i%2 else GILLS)


def understory():
    """Low fruiting beds, a cluster of volcanic flutes and a wall-mounted mycelium colony."""
    bed, vent, shelf = Module(), Module(), Module()
    for i, (x, y, h, r) in enumerate(((0., .21, 3.36, 1.86), (2., .32, 1.86, 1.31),
                                       (-1.63, -1.04, 1.4, .94), (.47, -1.25, .93, .73))):
        bed.sweep([(x*(.58+.42*t), y*t, h*t, r*(.19-.076*t))
                   for t in (-.68, .28, .71, 1.06)], ROOT, 6)
        bracket(bed, x, y, h, r, r*.8, i in (0, 3), 10)
    bed.save("nursery", (-10, -9, 0))
    for i, (x, y, h, r) in enumerate(((0., 0., 17., 2.64), (-2.6, .85, 11., 1.9),
                                        (2.43, -.27, 8., 1.44), (-.92, -2.05, 5., 1.68))):
        flute(vent, i, x, y, h, r)
    vent.save("spire", (16, -9, 0))
    for i, (x, z, width) in enumerate(((-.46, 0., .92), (.44, .31, .75), (.74, -.33, .49))):
        bracket(shelf, x, -.19, z, width, width*.6, i == 2, 14)
    for i in range(4):
        x = -.48+i*.34
        path = [(x+.05*sin(5*t+i), -.31-.1*t*t, -.67*t*(1+.52*cos(2*i)), .039-.024*t)
                for t in np.linspace(0., 1., 5)]
        shelf.sweep(path, BARK, 5)
        shelf.bud(path[-1][:3], (.04, .05, .09), JADE if i%2 else ROSE, 6, 4)
    shelf.save("shelf", (-6, -11, 1.4))
    veil = Module()
    bracket(veil, -.39, -.22, 0., 1.08, .64, True, 18)
    bracket(veil, .56, -.21, .22, .89, .6, False, 14)
    for i in range(11):
        x = -.96+.18*i
        h = 2.96+1.23*sin(1.7*i)+.71*cos(.61*i)
        path = [(x+.13*t*sin(4*t+i), -.42-.16*t-.135*sin(7*t+i), .06-h*t,
                 (.044+.023*cos(i))*(1.-t)+.01) for t in np.linspace(0., 1., 11)]
        veil.sweep(path, (BARK, CORAL, BARK, GILLS)[i%4], 6)
        for sample in ((5, -1) if i%2 else (-1,)):
            veil.bud(path[sample][:3], (.08, .07, .16), ROSE if i%3 else JADE, 7, 5)
    veil.save("veil", (-3, -11, 5.2))


def arch(m, tile, height, radius, lean=0.):
    """Continuous arch with feet behind the barrier and a high crown."""
    path = []
    for t in np.linspace(-pi/2, pi/2, 55):
        x = 23*sin(t)
        path.append((x, lean*cos(t), 8+height*cos(t), radius*(.82+.18*cos(6*t))))
    for side in (-1, 1):
        leg = [(23*side, 0., h, radius*(1+.18*((8-h)/12)**2)) for h in (6., 4., 1., -4.)]
        if side < 0:
            path = leg[::-1]+path
        else:
            path.extend(leg)
    m.sweep(path, tile, 22)


def swim(obj):
    """Key a three-second Blender preview. CSP deforms the same resting pose in track coordinates."""
    mesh = obj.data
    groups = np.empty(len(mesh.vertices), dtype=int)
    for loop in mesh.loops:
        groups[loop.vertex_index] = int(mesh.uv_layers.active.data[loop.index].uv.x)
    base = obj.shape_key_add(name="Rest")
    pos = np.array([v.co[:] for v in base.data])
    # Two quadrature keys carry a travelling wave from the lip down each filament.
    for quarter in range(2):
        key = obj.shape_key_add(name=("Pulse", "Glide")[quarter])
        key.slider_min = -1.
        pose = pos.copy()
        for i in range(3):
            mask = groups == i
            points = pos[mask]
            centre = (points.max(0)+points.min(0))*.5
            height = np.ptp(points[:, 2])
            centre[2] += .15*height
            tail = np.clip((centre[2]-points[:, 2])/(.65*height), 0., 1.)
            phase = i*2.1+quarter*pi/2
            beat = np.sin(phase-tail*2.8)
            offset = points-centre
            offset[:, :2] *= (1.-.14*beat[:, None])
            offset[:, 0] += .10*height*tail**2*np.cos(phase-tail*3.4)
            offset[:, 2] += .055*height*cos(phase)+.10*np.maximum(0., offset[:, 2])*beat
            pose[mask] = centre+offset
        key.data.foreach_set("co", pose.astype('f').ravel())
        for frame in range(0, 73, 6):
            key.value = sin(tau*frame/72+quarter*pi/2)
            key.keyframe_insert(data_path="value", frame=frame+1)
    bpy.context.scene.frame_end = 72
    bpy.context.scene.frame_set(1)


def reef():
    """Braided fruiting arch, free swimming bells and trailing luminous filaments."""
    m, fringe, shoal = Module(), Module(), Module()
    arch(m, BARK, 12, 1.65)
    for side in (-1, 1):
        for j in range(2):
            h = 16+5*j+side*2
            path = [(side*(23+1.5*sin(7*t+j*pi)), 1.45*cos(7*t+j*pi), t*h, 1.16-.46*t)
                    for t in np.linspace(-.19, 1.1, 24)]
            m.sweep(path, ROOT, 12)
            x, y = path[-2][:2]
            crown(m, x, y, h, 5.+j, 4.+j, j == 0)
    for i in range(-9, 10):
        x = i*1.94
        h = 8+12*np.sqrt(1-(x/23)**2)
        length = RNG.uniform(2., 6.)
        path = [(x+.58*sin(t*4+i), .6*cos(t*5+i), h-t*length, .17-.095*t)
                for t in np.linspace(0., 1., 10)]
        fringe.sweep(path, BARK, 7)
        fringe.bud(path[-1][:3], (.32, .32, .64), JADE if i%3 else ROSE, 10, 7)
    for i, (x, y, z, r) in enumerate(((-9, 0, 17, 4.7), (8, 3, 23, 6), (0, -2, 14, 2.8))):
        # An integer texture repeat survives GLB and CSP vertex reordering.
        shoal.group = i
        crown(shoal, x, y, z, r, r*.86, i == 1, 36)
        for j in range(11):
            a = tau*j/11
            length = r*(1.15+.46*sin(a*3))
            path = [(x+r*(.67*cos(a)+.21*sin(4*t+a)*t+.5*t*t), y+r*(.67*sin(a)+.18*t*cos(7*t+a)),
                     z+.29*r*(1-t)-t*length, r*(.034-.031*t)) for t in np.linspace(0., 1., 14)]
            shoal.sweep(path, (JADE, ROSE, CORAL)[(i+j)%3], 7)
    m.save("reef", (-68, 0, 0))
    fringe.save("tendrils", (-68, 0, 0))
    swim(shoal.save("medusa", (-68, -24, 0)))


def fossil():
    """Support the hollow cranium on fused cheekbones with weathered tusks and paired spinal ribs."""
    head, ribs, horns = Module(), Module(), Module()
    arch(head, IVORY, 10.8, 2.1, 2.8)
    for s in (-1, 1):
        for i in range(2):
            # Two splayed struts grow from the same zygomatic arch and join at a thickened knee.
            path = [(s*(8+15*t), -3+3*t+(i-.5)*8*sin(t*pi), 20-12*t*t+(2.-6*i)*sin(pi*t),
                     1.15+.46*cos(t*6)+.14*sin(16*t+i)) for t in np.linspace(0., 1., 23)]
            head.sweep(path, IVORY, 14)
            head.sweep([(s*(23.+1.72*t*t), (i-.5)*(1.+5*t), 9-13*t, .8+.94*t*t)
                        for t in np.linspace(0., 1., 10)], IVORY, 10)
        # Growth from the outer cheekbones, with a few descending spore sacs.
        for i in range(5):
            t = .25+.07*i
            x, y = 8+15*t, -3+3*t-4*sin(pi*t)
            h = 20-12*t*t+2*sin(pi*t)
            path = [(s*(x+.27*sin(4*u+i)), y-.56*u, h-u*(5+1.65*sin(4*i+s)), .15-.09*u)
                    for u in np.linspace(0., 1., 11)]
            head.sweep(path, BARK, 7)
            head.bud(path[-1][:3], (.21, .18, .42), JADE if i%3 else ROSE, 8, 6)
        # Different lengths and broken tips on either side of the upper palate.
        for i, (x, y, length) in enumerate(((.56, -10.8, 3.2), (1.7, -10.5, 3.8), (2.9, -9.84, 6.7),
                                             (4., -8.42, 4.3), (4.8, -6.88, 3.25), (5.16, -5.3, 2.8))):
            scale = .94 if i == 2 else .65
            broken = i == 3 and s == 1
            path = [(s*(x+.48*sin(t*pi)-.42*t*t), y-.86*t+1.55*t*t, 15.56-length*t+.22*sin(i*s),
                     scale*(1.-t**1.4)+.007) for t in np.linspace(0., .62 if broken else 1., 9)]
            if broken:
                path.append((*path[-1][:2], path[-1][2]-.1, .003))
            head.sweep(path, IVORY, 12, 1.12)
        for i in range(3):
            reach = 11.+s*(1.-i*.76)
            path = [(s*(7.8+.76*i+(13-1.6*i)*t), -.68+(11+1.94*i)*t*t, 27-2.91*i+reach*t**1.6-2.56*i*t,
                     (2.12-.26*i)*(1-t)**1.17*(1.+.1*sin(t*49))+.009) for t in np.linspace(0., 1., 34)]
            horns.sweep(path, IVORY, 16, 1.35)
        for i in range(2):
            h = 20.-6*i+.84*s
            path = [(s*(23.5+1.36*sin(t*pi)-t**3*(20-9*i)), 3*i+2*sin(4*t)+s*t*t,
                     -4+h*sin(t*1.76)+5*t, 1.44*(1.-t**4)*(1.+.14*cos(22*t))+.04)
                    for t in np.linspace(0., 1., 33)]
            ribs.sweep(path, IVORY, 16)
            ribs.sweep([(x+s*(1.9*sin(j*pi/18)), y-1.95*sin(j*pi/18), z, .61*r)
                        for j, (x, y, z, r) in enumerate(path[:19])], IVORY, 10)
        ribs.bud((s*24., 1.2, 3.), (2.15, 3., 2.63), MARROW, 16, 9)
    alien_fossil.sculpt(head.save("skull", (0, 0, 0)).data.materials[0], GLASS)
    horns.save("horns", (0, 0, 0))
    ribs.save("ribs", (0, 24, 0))


def ruins():
    """Separated basalt keystones, copper races and levitating inscribed shards."""
    gate, posts, halo = Module(), Module(), Module()
    for m, height in ((gate, 26.), (posts, 15.)):
        for side in (-1, 1):
            h = height+side*2.
            for lo, hi, r, tile in ((-4, .58*h, 2.24, BASALT), (.58*h, .62*h, 2.25, EYE),
                                    (.62*h, .74*h, 2.32, RUNE), (.74*h, .8*h, 2.39, COPPER),
                                    (.86*h, 1.2*h, 2.12, BASALT)):
                shape = [(0., .001), (.008, .87), (.035, 1.), (.12, 1.), (.85, .96), (.98, .87), (1., .001)]
                m.sweep([(side*23.4, 0., lo+(hi-lo)*t, r*w*(1.-t*.92 if lo > .8*h else 1.))
                         for t, w in shape], tile, 24)
            for i in range(3):
                x = side*(19.-2.4*i)
                m.bud((x, .4, 12+i*2.8), (.58, .63, 2.34), RUNE, 15, 10, side*.52)
    for i in range(13):
        t = -pi/2+pi*i/12
        path = [(19*sin(a), 0., 10.2+16*cos(a), r)
                for a, r in zip(np.linspace(t-.117, t+.117, 9), (.01, 1.6, 1.85, 1.92, 1.94, 1.92, 1.85, 1.6, .01))]
        gate.sweep(path, RUNE if i%2 else BASALT, 20, 1.28)
    for radius, y, tile in ((18., -1.7, EYE), (17.45, -1.6, COPPER), (21.5, 0., EYE)):
        gate.sweep([(radius*sin(a), y, 10.2+(radius-3)*cos(a), .19)
                    for a in np.linspace(-pi/2, pi/2, 80)], tile, 10)
    for i, (radius, thick, tile) in enumerate(((5, .61, RUNE), (4, .15, JADE), (3.5, .36, COPPER))):
        halo.sweep([(radius*cos(a), sin(a*2+i), 15+radius*sin(a), thick)
                    for a in np.linspace(0, tau, 72)], tile, 12)
    halo.bud((0., 0., 15.), (1.28, 1.28, 2.8), JADE, 24, 18)
    gate.save("relic", (68, 0, 0))
    posts.save("obelisk", (68, -24, 0))
    halo.save("halo", (68, 0, 0))


bpy.ops.wm.read_factory_settings(use_empty=True)
IMAGE = atlas()
flora()
understory()
reef()
fossil()
ruins()
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        view = area.spaces.active
        view.shading.color_type = "TEXTURE"
        view.shading.light = "STUDIO"
        view.shading.show_cavity = True
        view.shading.cavity_type = "BOTH"
        view.overlay.show_overlays = False
        view.region_3d.view_location = (0, 0, 18)
        view.region_3d.view_rotation = Vector((-.14, 1, -.04)).to_track_quat('-Z', 'Y')
        view.region_3d.view_distance = 66
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name("song-alien.blend")), compress=True)
