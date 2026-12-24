-- The scenery script against a stub of CSP: detail by distance, boats that roll with the song, water and wind passes.
local folder = arg[2]
package.path = folder..'/?.lua;'..arg[1]:match('^(.*)[/\\]')..'/?.lua;'..package.path
package.relative = function(name) return name end
script = {}
io.relative = function(s) return folder..'/'..s end
io.load = function(path) local f = io.open(path) if not f then return nil end local s = f:read('*a') f:close() return s end
-- Enough JSON for the test's own file: turn it into a Lua table literal.
JSON = {parse=function(s)
  s = s:gsub('%[','{'):gsub('%]','}'):gsub('"([%w_]+)"%s*:', '%1=')
  return assert(loadstring('return '..s))()
end}
math.lerp = function(a,b,t) return a+(b-a)*t end
local function vec() return {set=function(t,x,y,z) if type(x) == 'table' then t.x,t.y,t.z = x.x,x.y,x.z else t.x,t.y,t.z = x,y,z end end} end
vec3 = function(x,y,z) local v = vec() v.x,v.y,v.z = x,y,z return v end
rgb = function(r,g,b) return {r=r,g=g,b=b} end
vec2 = function(x,y) return {x=x,y=y} end
vec4 = function(x,y,z,w) return {x=x,y=y,z=z,w=w} end
local sim = {cameraPosition={x=0,y=8,z=0}, rainIntensity=0}
local shown = {}
local function spawn()
  local pose = {position=vec(),side=vec(),look=vec(),up=vec()}
  return {getTransformationRaw=function() return pose end, dispose=function() end, loadKN5=function(_,args)
    local role = assert(args.filter:match('^nocol_%l+_(%w+)_%?$'))
    shown[role] = pose
    return {dispose=function() shown[role] = nil end, findMeshes=function(_, name)
      local lit = name:match('lamp') and {1} or {}
      lit.setMaterialProperty = function(_, key, value) assert(key == 'ksEmissive') glow = value.r end
      return lit
    end}
  end}
end
local bay = arg[1]:match("halong%.lua$") ~= nil
local meshes, passes = 0, 0
local function drawSea(p)
  assert(p.textures.txChart:find(bay and 'map2lap_halong.png' or 'map2lap_amalfi.png', 1, true))
  meshes = meshes+1
end
local function drawLayer(p)
  local v = p.values
  if v.gGust then
    assert(bay and passes < meshes, 'rice follows the water in Ha Long only')
    passes = passes+1
    breeze = v.gWind
  else
    assert(meshes > 0 and (not bay or passes == meshes), 'the haze covers the water and fields')
    assert(v.gDepth == (bay and 70 or 95) and v.gSea == 2, 'haze depth in metres')
    local tint = bay and 'lerp(float3(.70,.80,.85),float3(.98,.92,.80),.55*sun)' or 'lerp(float3(.50,.66,.82),float3(1.10,.80,.50),.8*sun)'
    assert(p.shader:find(tint,1,true), 'local haze colour')
    fog = v.gThick
  end
end
render = setmetatable({mesh=drawSea, fullscreenPass=drawLayer,
  setDepthMode=function() end, setBlendMode=function() end, setCullMode=function() end},
  {__index=function() return setmetatable({},{__index=function() return 1 end}) end})
local clock = {position=0, song=0, active=true}
ac = {findNodes=function() return {createNode=spawn} end, getSim=function() return sim end, connect=function() return clock end,
  StructItem=setmetatable({},{__index=function() return function() return 0 end end}), SharedNamespace={TrackScript=1},
  findMeshes=function() return {1} end, SkyFeature={Sun=1}, getSkyFeatureDirection=function() return vec3(0,sunHeight or .8,.6) end}
dofile(arg[1])

local function run(n) for _ = 1,n do script.frameBegin(.05,.05) script.update(.05) end end
run(20)
if bay then
  assert(shown.junk1 and shown.tube1far and shown.domefar, 'levels by distance')
  assert(not shown.lamp and not shown.lamplod, 'a lamp three kilometres away is not loaded')
  sim.cameraPosition.z = 680
  run(20)
  assert(shown.tube1lod and not shown.tube1far and shown.domelod, 'copies swap as the car comes closer')
  sim.cameraPosition.z = 0
  run(20)
else
  assert(shown.yacht1 and shown.casa1far and shown.stackfar and not shown.vespa1, 'levels by distance')
end

local function sway()
  local most, hull = 0, bay and shown.junk1 or shown.yacht1
  for _ = 1,400 do run(1) most = math.max(most, math.abs(hull.look.y)) end
  return most
end
clock.position = 0
sway()
local calm = sway()
script.draw3D()
assert(meshes == 1 and (not bay or passes == 1 and breeze < .02), 'no gusts over the rice without wind')
assert(math.abs(fog-(bay and .00052 or .00026)) < 1e-8, 'thick haze in calm air')
clock.position = 1
sway()
local loud = sway()
assert(loud > 1.5*calm and (not bay or loud < .2), 'the swell follows the song')
script.draw3D()
assert(meshes == 2 and math.abs(fog-(bay and .00030 or .00016)) < 1e-8, 'the haze lifts with the song')
if not bay then return end
assert(passes == 2 and breeze > .9, 'gusts over the fields')
-- Lanterns light up at dusk and go out in the morning.
sim.cameraPosition.z = 3000
run(20)
assert(shown.lamp and not glow, 'dark lanterns by day')
sunHeight = -.2
run(2)
assert(glow > 1, 'lit after sunset')
sunHeight = .8
run(2)
assert(glow == 0, 'out by day')
