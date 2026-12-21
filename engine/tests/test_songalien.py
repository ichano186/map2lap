"""Bioluminescent groves of the alien Circuit."""
import io
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songalien, songscenery, songstructures

PLANTS = {"canopy", "bell", "lantern", "chalice", "frond", "crook", "nursery", "spire"}
GATES = {"reef", "medusa", "skull", "ribs", "relic", "obelisk"}
EXTRAS = {"tendrils", "horns", "halo"}


class AlienTest(unittest.TestCase):
    def test_groves_and_gateways_share_one_packed_atlas(self):
        parts = songstructures._parts("mycelium")
        self.assertEqual(set(parts), PLANTS | GATES | EXTRAS | {"shelf", "veil"})
        sheet, = songstructures._model("mycelium").images
        self.assertGreaterEqual(min(Image.open(io.BytesIO(sheet)).size), 2048)
        for role, (verts, faces) in parts.items():
            self.assertLess(len(faces), 25000, role)
            # Curved silhouettes share smooth normals across their rings.
            self.assertLess(len(verts), len(faces), role)
            uv = verts["uv"].copy()
            if role == "medusa":
                groups = np.floor(uv[:, 0])
                self.assertEqual(set(groups), {0., 1., 2.})
                self.assertFalse(np.ptp(groups[faces], axis=1).any())
                uv[:, 0] -= groups
            self.assertTrue(np.all((uv >= 0.) & (uv <= 1.)))
            x, y, z = verts["pos"].T
            if role in ("shelf", "veil"):
                # The back plugs into the retaining face and a short lip looks down on the lower lane.
                self.assertLess(z.min(), 0.)
                self.assertGreater(z.max(), .25)
                self.assertLess(z.max(), 1.)
                if role == "veil":
                    self.assertLess(y.min(), -3.)
            elif role in PLANTS:
                self.assertLess(y.min(), 0.)
                if role in ("canopy", "bell"):
                    self.assertGreater(np.ptp(x[y > .6*y.max()]), 2*np.ptp(x[y < 1.]))
            else:
                if role in ("reef", "skull", "relic", "ribs", "obelisk"):
                    self.assertLess(y.min(), 0., role)
                self.assertFalse(((abs(x) < 20.) & (y < 7.)).any(), role)

    def test_sculpt_is_a_closed_shell_after_decimation(self):
        verts, faces = songstructures._parts("mycelium")["skull"]
        # The occlusion ramp in the fourth column of the second glTF row belongs to
        # the sculpt. Tusks and buttresses are separate sweeps on other atlas tiles.
        tile = (4*verts["uv"]).astype(int)
        sculpt = faces[(tile[faces] == [3, 1]).all(axis=(1, 2))]
        self.assertGreater(len(sculpt), 10000)
        _, index = np.unique(verts["pos"], axis=0, return_inverse=True)
        triangles = index[sculpt]
        edges = np.stack((triangles, np.roll(triangles, 1, axis=1)), axis=-1).reshape(-1, 2)
        _, counts = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
        self.assertEqual(np.count_nonzero(counts != 2), 0)
        # Each vertex must have one cycle of incident triangles. A point shared
        # by two otherwise separate sheets passes the edge count above.
        fan = {}
        for a, b, c in triangles.tolist():
            for i, j, k in ((a, b, c), (b, c, a), (c, a, b)):
                fan.setdefault(i, {})[j] = k
        for around in fan.values():
            start = next(iter(around))
            at = around.pop(start)
            while at != start:
                at = around.pop(at)
            self.assertFalse(around)

    def test_fossil_has_actual_recessed_orbits_and_a_nasal_opening(self):
        verts, faces = songstructures._parts("mycelium")["skull"]
        triangle = verts["pos"][faces].astype(float)

        def front(x, height):
            # Intersect the actual exported faces with a ray from the approaching car.
            a, b, c = triangle.transpose(1, 0, 2)
            u, v = b-a, c-a
            p, q = x-a[:, 0], height-a[:, 1]
            determinant = u[:, 0]*v[:, 1]-u[:, 1]*v[:, 0]
            with np.errstate(divide="ignore", invalid="ignore"):
                r = (p*v[:, 1]-q*v[:, 0])/determinant
                s = (q*u[:, 0]-p*u[:, 1])/determinant
                hit = (r >= 0) & (s >= 0) & (r+s <= 1)
            return (a[hit, 2]+u[hit, 2]*r[hit]+v[hit, 2]*s[hit]).max(initial=-20.)

        for side in (-1, 1):
            rim = front(side*5.7, 27.)
            self.assertGreater(rim, 2.)
            self.assertLess(front(side*5.7, 23.), rim-4.)
        self.assertLess(front(0., 18.8), front(2.6, 18.8)-2.)

    def test_fossil_keeps_the_weathered_bone_and_the_luminous_gills_separate(self):
        d = np.arange(0., 4100., 2.)
        deck = songstructures.Deck(np.column_stack((0*d, 0*d, -d)),
                                   np.broadcast_to([6., 0., 0.], (len(d), 3)), 1.8)
        layout = (d, [(90, 390), (550, 940), (1300, 1750)])
        nodes = songalien.crossings(deck, layout, np.full((len(d), 2), 20.), "bones", 3, bone=7)
        self.assertTrue(any("skull" in node.name for node in nodes))
        for node in nodes:
            fossil = node.name.split("_")[2] in ("skull", "horns", "ribs")
            self.assertEqual(node.material, 7 if fossil else 3)
        # Keep the bone readable at night without the orange cast of the warm gills.
        r, g, b = songalien.BONE_LIGHT
        self.assertGreaterEqual(b, r)
        self.assertLess(max(r, g, b), 1.3)

    def test_built_reef_registers_the_swimmers_and_only_one_atlas(self):
        from track import kn5, songtrack
        song = dict(song_id="shoal", energy=[.55]*48, window_dt=1., duration=48.)
        with tempfile.TemporaryDirectory() as temp:
            path = songtrack.build_song(song, "Shoal", temp, design="alien")
            with ZipFile(path) as archive:
                prefix = "content/tracks/"+path.stem+"/"
                config = archive.read(prefix+"extension/ext_config.ini")
                self.assertIn(b"SCRIPT=map2lap_medusa.lua", config)
                self.assertNotIn(b"map2lap_turbines", config)
                model = kn5.read(archive.extract(prefix+path.stem+".kn5", temp))
        sheets = [name for name, _, _ in model["textures"]]
        self.assertEqual(sheets.count("music_gills.png"), 1)
        shoals = [n for n in model["root"].children if n.name.startswith("nocol_alien_medusa_")]
        self.assertTrue(shoals)
        for node in shoals:
            self.assertEqual(model["materials"][node.material].maps[0][2], "music_gills.png")
            self.assertEqual(set(np.floor(node.vertices["uv"][:, 0])), {0., 1., 2.})

    def test_tentacles_start_inside_the_bell(self):
        verts, faces = songstructures._parts("mycelium")["medusa"]
        # The gills curve up towards the centre. Filaments at two thirds of
        # the radius must reach past that surface, well above the outer lip.
        group = np.floor(verts["uv"][:, 0])
        x, y, z = verts["pos"].T
        for i, (cx, cz, lip, radius) in enumerate(((-9, 0, 17, 4.7), (8, -3, 23, 6), (0, 2, 14, 2.8))):
            roots = (group == i) & (np.abs(np.hypot(x-cx, z-cz)/radius-.67) < .045)
            self.assertTrue(np.any(roots & (y > lip+.22*radius) & (y < lip+.4*radius)))

    @unittest.skipUnless(shutil.which("luajit"), "Needs LuaJIT")
    def test_jellies_contract_and_trail_at_different_phases(self):
        host = """
local sim={cameraPosition={x=0,z=0}}
local buffer={raw={},size=function()return 8 end}
for i=0,7 do
  local id=i<4 and 0 or 1
  local x=({-4,4,0,0})[i%4+1]
  local y=({16,16,20,9})[i%4+1]
  buffer.raw[i]={pos={x=x+id*15,y=y,z=0},uv={x=id+.3}}
end
local mesh={getVertices=function()return buffer end,alterVertices=function(_,b)assert(b==buffer)end,
  getStaticAABB=function()return {x=-4,z=-4},{x=19,z=4} end}
ac={getSim=function()return sim end,findMeshes=function()return {mesh,at=function()return mesh end}end}
script={}
dofile(arg[1])
for i=1,45 do script.frameBegin(.016,.016) end
local function p(i)return buffer.raw[i].pos end
assert(math.abs(p(1).x-4)>.03 and math.abs(p(1).x-p(5).x+15)>.04)
assert(math.abs(p(3).x)>.03 and p(3).y>7)
local y=p(2).y
sim.isPaused=true
script.frameBegin(1,1)
assert(y==p(2).y)
sim.isPaused=false
sim.cameraPosition.x=1000
script.frameBegin(.02,.02)
assert(y==p(2).y)
sim.cameraPosition.x=0
for i=1,600 do script.frameBegin(.016,.016) end
assert(math.abs(p(2).y-20)<2 and math.abs(p(3).x)<2)
"""
        script = Path(songalien.__file__).with_name("map2lap_medusa.lua")
        result = subprocess.run(["luajit", "-", str(script)], input=host, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_shuffled_passages_have_no_tunnel_wall_or_fans(self):
        d = np.arange(0., 4001., 2.)
        mid = np.column_stack((0*d, 0*d, -d))
        right = np.array([.995, np.sqrt(1.-.995**2), 0.])
        edge = np.linspace(4., 15., len(d))[:, None]*right
        road = np.stack((mid-edge, mid, mid+edge), axis=1).reshape(-1, 3)
        field = np.column_stack((7.+2.*np.sin(d/75), 12.+0*d))
        _, images, nodes = songscenery.scenery(road, 0, field=field, world="alien")
        self.assertTrue(any(n.name.startswith("1WALL_music_boundary") for n in nodes))
        self.assertFalse(any(n.name.startswith(("1WALL_music_tunnel", "M2L_TURBINE_", "nocol_vault_"))
                             for n in nodes))
        self.assertNotIn("music_portals.png", dict(images))
        self.assertEqual(songscenery.tunnel_lighting("alien"), "")
        deck = songstructures.Deck(mid, edge, songscenery.SHOULDER_WIDTH)
        stations, spans = songstructures.tunnel_layout(deck, field=field)
        runs = [(stations[a], stations[b]) for a, b in spans]
        def order(seed):
            return [role for role, *_ in songalien.passages(runs, seed) if role in ("reef", "skull", "relic")]
        self.assertEqual(order("dusk"), order("dusk"))
        self.assertEqual(set(order("dusk")[:3]), {"reef", "skull", "relic"})
        self.assertGreater(len({tuple(order(str(i))) for i in range(10)}), 1)
        # Within a single passage some arches carry the extra fittings, others stay open.
        for extra in EXTRAS:
            counts = [sum(role == extra for role, *_ in songalien.passages(runs, str(i))) for i in range(10)]
            self.assertGreater(len(set(counts)), 1, extra)
        nodes = songalien.crossings(deck, (stations, spans), deck.rim[:, None]+field, "dusk", 13)
        for role in GATES:
            self.assertTrue(any(n.name.startswith("nocol_alien_"+role) for n in nodes), role)
        # Break up the procession of identical horizontal trios. The angle
        # from the first to the second bell changes within a reef.
        angles = []
        for node in nodes:
            if node.name.startswith("nocol_alien_medusa_"):
                group = np.floor(node.vertices["uv"][:, 0])
                a, b = [node.vertices["pos"][group == i].mean(0) for i in range(2)]
                angles.append(np.arctan2(b[2]-a[2], (b-a)@right))
        self.assertGreater(np.ptp(angles), .5)
        for node in nodes:
            self.assertEqual(node.material, 13)
            self.assertLessEqual(len(node.vertices), 65535)
            p = node.vertices["pos"]
            x = p@right
            low = p@[-right[1], right[0], 0.] < 6.
            width = np.interp(-p[:, 2], d, deck.rim)
            gravel = np.where(x < 0, np.interp(-p[:, 2], d, field[:, 0]), 12.)
            self.assertTrue((abs(x[low]) >= (width+gravel)[low]-.01).all(), node.name)

    def test_shoals_spread_over_both_banks_and_beyond_the_reef(self):
        from track import songliveworld
        d = np.arange(0., 4001., 2.)
        mid = np.column_stack((0*d, 0*d, -d))
        edge = np.tile([6., 0., 0.], (len(d), 1))
        deck = songstructures.Deck(mid, edge, songscenery.SHOULDER_WIDTH)
        layout = (d, [(200, 370)])
        edges = np.full((len(d), 2), 20.)
        nodes = songalien.crossings(deck, layout, edges, "shoal", 0)
        schools = [n.vertices["pos"] for n in nodes if n.name.startswith("nocol_alien_medusa_")]
        x, y, z = np.array([points.mean(0) for points in schools]).T
        self.assertLess(x.min(), -40.)
        self.assertGreater(x.max(), 40.)
        self.assertGreater(np.ptp(y), 10.)
        self.assertLessEqual(sum(abs(x) < 20), 1)
        self.assertTrue(np.any(-z > 1000.))
        self.assertTrue(all(points[:, 1].min() > 7. for points in schools))

        rows = np.column_stack((d, mid, edge))
        free = np.full_like(edges, 75.)
        live = songliveworld._bays(d, rows, free, "alien", edges-deck.rim[:, None], "shoal")[0]
        swimmers = [row for row in live if row[1] == "medusa"]
        self.assertTrue({-1, 1} <= {row[2] for row in swimmers})
        self.assertLess(sum(row[2] == 0 for row in swimmers), len(swimmers)/3)
        for i, _, sign, offset, rise, sx, sy, sz, yaw in swimmers:
            if sign:
                self.assertGreater(offset, 16*sx)
                self.assertLessEqual(offset+16*sx, free[i, int(sign > 0)])

    def test_cool_and_warm_colonies_reach_the_ground(self):
        from track import songground
        x = np.arange(-600., 601., 10.)
        clearance = np.broadcast_to(abs(x), (len(x), len(x)))
        soil = songalien._mycelium(x, x, np.zeros_like(clearance), clearance, "dusk")
        for raw in (soil, songground._tiles("alien")[0]):
            r, g, b = np.asarray(Image.open(io.BytesIO(raw)), dtype=float).T
            self.assertGreater((g-r > 42).mean(), .002)
            self.assertGreater((r-b > 36).mean(), .002)

    def test_caps_and_spores_keep_clear_of_the_pit_and_both_lap_arms(self):
        x, z = np.arange(-980., 981., 10.), np.arange(-820., 821., 10.)
        clearance = np.broadcast_to(abs(abs(x)-120.), (len(z), len(x)))
        y = .2*x+.06*z[:, None]
        before = y.copy()
        materials, images, nodes = songalien.landscape(x, z, y, clearance, "dusk", 10)
        np.testing.assert_array_equal(y[clearance <= 60.], before[clearance <= 60.])
        self.assertGreater(np.ptp(y-before), 8.)
        for mat in materials:
            Image.open(io.BytesIO(dict(images)[mat.maps[0][2]])).verify()
        self.assertLessEqual(sum(n.indices.size//3 for n in nodes), 550000)
        for role in PLANTS:
            self.assertTrue(any(n.name.startswith("nocol_alien_"+role) for n in nodes))
        for node in nodes:
            self.assertTrue(node.name.startswith("nocol_alien_"))
            self.assertTrue(10 < node.material < 10+len(materials))
            self.assertLessEqual(len(node.vertices), 65535)
            a, b, c = node.vertices["pos"].T
            self.assertTrue((abs(abs(a)-120.) > 45.).all())
            foot = node.vertices["uv"][:, 1] > .99
            self.assertTrue(foot.any())
            i, j = np.searchsorted(x, a[foot]), np.searchsorted(z, c[foot])
            for dx, dz in ((0, 0), (0, -1), (-1, 0), (-1, -1)):
                self.assertTrue((b[foot] < y[j+dz, i+dx]).all())

    def test_luminous_understory_reaches_the_bank_along_a_long_straight(self):
        x, z = np.arange(-600., 601., 10.), np.arange(-3400., 3401., 10.)
        clearance = np.broadcast_to(abs(x), (len(z), len(x)))
        nodes = songalien.landscape(x, z, np.zeros_like(clearance), clearance, "dusk", 0)[2]
        points = np.concatenate([n.vertices["pos"] for n in nodes])
        a, b, c = points.T
        # At 200 km/h the next clump of lanterns should come into view within a few seconds.
        near = c[(abs(a) < 80.) & (b > 4.)]
        self.assertTrue(np.all(np.histogram(near, np.arange(-3200., 3201., 200.))[0]))
