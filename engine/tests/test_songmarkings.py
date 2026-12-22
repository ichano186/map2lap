"""Sharp song dividers on a foreshortened deck, including installed tracks and Live."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from app import musictrack

TRACK = ROOT / "src/track"


class MarkingsTest(unittest.TestCase):
    def test_play_updates_the_paint_filter_on_a_dry_existing_track_without_rebuilding_it(self):
        for world in ("alpine", "morocco", "space"):
            with self.subTest(world=world), tempfile.TemporaryDirectory() as temp:
                folder = Path(temp)
                ext = folder/"extension"
                ext.mkdir()
                (folder/"ui").mkdir()
                (folder/"ui/ui_track.json").write_text(json.dumps({"map2lap_music_world": world}))
                (ext/"map2lap_song.ogg").touch()
                (ext/"map2lap_roadwear.json").write_text('{"wet":false}')
                for suffix in ("_paint.png", ".png"):
                    (ext/("map2lap_roadwear"+suffix)).touch()
                script = ext/"map2lap_roadwear.lua"
                script.write_text("outdated")
                for _ in range(2):
                    musictrack.prepare_playback(folder, "stage")
                self.assertEqual(script.read_bytes(), (TRACK/script.name).read_bytes())
                shader = ext/"map2lap_markings.hlsl"
                self.assertEqual(shader.read_bytes(), (TRACK/shader.name).read_bytes())
                self.assertFalse((ext/"map2lap_wet.hlsl").exists())
                self.assertEqual((ext/"ext_config.ini").read_text().count("SCRIPT="+script.name), 1)

    @unittest.skipUnless(shutil.which("luajit"), "Requires LuaJIT for CSP drawing")
    def test_choose_the_right_divider_and_leave_the_cobbles_unpainted(self):
        host = """
script = {}
io.relative = function(s) return s end
io.load = function(s) return s end
JSON = {parse=function()return {panels=5, lane=5, slow={}}end}
local v = setmetatable({}, {__add=function(a)return a end, __sub=function(a)return a end,
    __mul=function(a)return a end,__index={length=function()return 1 end}})
local meshes={}
local fav=false
for i,k in ipairs({'song_road.png','song_road.dds','favelas_repair.dds','favelas_setts.dds','norway_road.dds','norway_road_drift.dds',
                    'redwood_road.dds','redwood_road_sealed.dds'}) do
  meshes[i] = {name=function()return '1ROAD_deck_music_'..i end,
    getTextureSlotFilename=function()return 'track::track::'..k end, getStaticAABB=function()return v,v end,
    isVisible=function()return true end,cullMode=function()return 0 end}
end
function meshes:at(i)return self[i]end
function meshes:isPhysicsOnlyMesh(i)return false end
ac={findMeshes=function()return meshes end}
local function noop()end
local seen={}
render={on=noop, setDepthMode=noop,setBlendMode=noop,setCullMode=noop,DepthMode={},BlendMode={},
  isVisible=function()return true end,mesh=function(p)
    assert(p.shader:find('map2lap_markings.hlsl',1,true))
    seen[#seen+1]=p.values.gMarkings
  end}
dofile(arg[1]);script.draw3D()
assert(table.concat(seen,',')=='1,2,3,0,4,4,4,4')
JSON.parse=function()return {panels=3,lane=4,tile=32,slow={}}end
seen={}
dofile(arg[1]);script.draw3D()
assert(seen[2]==3, 'worn yellow pair on the base Favelas asphalt')
"""
        result = subprocess.run(["luajit", "-", str(TRACK/"map2lap_roadwear.lua")],
                                text=True, input=host, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    @unittest.skipUnless(shutil.which("glslangValidator"), "Optional shader compiler")
    def test_markings_compile_inside_both_roadwear_variants_and_live(self):
        import re

        lines = (TRACK/"map2lap_markings.hlsl").read_text()
        header = """
struct PS_IN { float3 PosC : TEXCOORD0; float2 Tex : TEXCOORD1; float Fog : TEXCOORD2; };
Texture2D txBase, txWear, txPaint, txGlints;
SamplerState samAnisotropic;
cbuffer Settings {
  float gPanels,gTile,gLane,gMarkings,gOrigin,gRow,gSlowMargin,gColumns;
  float gSlowStep,gSlowLength,gDampness;
  float gWidth, gWhiteRefPoint;
  float3 gCameraPosition;
  float4 gLightGrid, gLightSize;
};
"""
        for filename, wet in (("map2lap_roadwear.lua", False), ("map2lap_roadwear.lua", True),
                              ("map2lap_live.lua", False), ("map2lap_wet.hlsl", True)):
            main = (TRACK/filename).read_text()
            if filename.endswith(".lua"):
                fragments = re.findall(r"\[\[(.*?)\]\]", main, re.S)
                main = lines+next(s for s in fragments if "markings(pin.Tex" in s)
            hlsl = header+main.replace("main(PS_IN pin)", "main(PS_IN pin) : SV_Target")
            with tempfile.TemporaryDirectory() as temp:
                file = Path(temp)/"lane.hlsl"
                file.write_text(("#define WET 1\n" if wet else "")+hlsl)
                run = subprocess.run(["glslangValidator", "-D", "-V", "-S", "frag", "-e", "main",
                                      "--auto-map-bindings", file.name], cwd=temp, capture_output=True, text=True)
                self.assertEqual(run.returncode, 0, run.stderr+run.stdout)
