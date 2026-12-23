-- Norway's two scripts against a stub of CSP: arg = the script, the folder of its data, its name.
local folder, which = arg[2], arg[3]
script = {}
io.relative = function(s) return folder..'/'..s end
io.load = function(path) local f = io.open(path) if not f then return nil end local s = f:read('*a') f:close() return s end
-- Enough JSON for the test's own file: turn it into a Lua table literal.
JSON = {parse=function(s)
  s = s:gsub('%[','{'):gsub('%]','}'):gsub('"([%w_]+)"%s*:', '%1=')
  return assert(loadstring('return '..s))()
end}
math.lerp = function(a,b,t) return a+(b-a)*t end
local function vec(x,y,z)
  return {x=x or 0, y=y or 0, z=z or 0, set=function(t,a,b,c)
    if type(a) == 'table' then t.x,t.y,t.z = a.x,a.y,a.z else t.x,t.y,t.z = a,b,c end return t end}
end
vec2, vec3 = vec, vec
vec4 = function(x,y,z,w) return {x=x,y=y,z=z,w=w} end
rgb = function(r,g,b) return {r=r,g=g,b=b} end

local sim = {cameraPosition=vec(0,8,0), rainIntensity=0}
local clock = {position=0, song=0, active=true}
local sun, shown, glow = vec(0,.8,.6), {}, {}
local passes, quads, meshes = {}, 0, 0
local function spawn()
  local pose = {position=vec(), side=vec(), look=vec(), up=vec()}
  return {getTransformationRaw=function() return pose end, dispose=function() end, loadKN5=function(_, args)
    local role = assert(args.filter:match('^nocol_norway_(%w+)_%?$'))
    shown[role] = pose
    return {dispose=function() shown[role] = nil end, findMeshes=function(_, name)
      local lit = name:match('cottage') and {1} or {}
      lit.setMaterialProperty = function(_, key, value) assert(key == 'ksEmissive') glow[role] = value.r end
      return lit
    end}
  end}
end
render = {DepthMode={ReadOnlyLessEqual=1,Off=2}, BlendMode={AlphaBlend=1,BlendPremultiplied=2,BlendMultiply=3}, CullMode={None=1},
  setDepthMode=function() end, setBlendMode=function() end, setCullMode=function() end,
  shaderedQuad=function() quads = quads+1 end, mesh=function(m) meshes = meshes+1 sea = m.values end,
  fullscreenPass=function(p) passes[#passes+1] = p end}
ac = {findNodes=function() return {createNode=spawn} end, getSim=function() return sim end, connect=function() return clock end,
  StructItem=setmetatable({},{__index=function() return function() return 0 end end}), SharedNamespace={TrackScript=1},
  findMeshes=function() return {1} end, SkyFeature={Sun=1}, getSkyFeatureDirection=function() return sun end}
package.path = arg[1]:match('^(.*)[/\\]')..'/?.lua;'..package.path
package.relative = function(name) return name end
dofile(arg[1])

local function run(n) for _ = 1,n do script.frameBegin(.05,.05) script.update(.05) end end
local function draw()
  passes, quads, meshes = {}, 0, 0
  script.draw3D()
end

if which == 'map2lap_norway.lua' then
  run(20)
  assert(shown.cottagea and shown.cottagebfar and not shown.cottageb, 'near models in full, far ones plain')
  assert(shown.lighthousefar and not shown.stake, 'a landmark shows from afar, a snow pole does not')
  assert(not next(glow), 'dark windows by day')
  draw()
  assert(quads == 0, 'no beam by day')
  sim.cameraPosition.z = -400
  run(20)
  assert(shown.cottageb and not shown.cottagebfar, 'copies swap as the car comes closer')
  sim.cameraPosition.z = 0
  run(20)
  -- The hull rolls further in the loud half of the song than in the quiet one.
  local function sway()
    local most = 0
    for _ = 1,400 do run(1) most = math.max(most, math.abs(shown.sjarka.look.y)) end
    return most
  end
  clock.position = 0
  sway()
  local calm = sway()
  clock.position = 300
  sway()
  local loud = sway()
  assert(loud > 1.5*calm and loud < .2, 'the swell follows the song')
  sun:set(0,-.2,1)
  run(2)
  assert(glow.cottagea > 1.5, 'lit after sunset')
  draw()
  assert(quads == 2, 'the lighthouse turns two beams')
  sun:set(0,.8,.6)
  run(2)
  assert(glow.cottagea == 0, 'out by day')
else
  run(400)
  draw()
  assert(quads == 0 and #passes == 1 and meshes == 1, 'by day only haze and water')
  sun:set(0,-.12,1)
  draw()
  assert(quads == 6 and #passes == 2, 'the drawn sky and the lift take over after sunset')
  local lift = passes[1].values.gLift
  assert(lift.x > 3 and lift.z > lift.x, 'dusk is lifted, a little more in blue')
  local calm = sea.gShow
  assert(calm > .1 and calm < .3, 'a faint arc in the quiet passage')
  -- The song turns loud at once. The lights take seconds, whatever the beat does.
  clock.position = 300
  local last, most = calm, 0
  for _ = 1,400 do
    run(1)
    draw()
    most, last = math.max(most, math.abs(sea.gShow-last)), sea.gShow
  end
  assert(last > .9, 'bright curtains in the loud passage')
  assert(most < .02, 'never a jump')
  sim.rainIntensity = 1
  draw()
  assert(sea.gShow == 0 and quads == 0, 'clouds hide the sky')
end
