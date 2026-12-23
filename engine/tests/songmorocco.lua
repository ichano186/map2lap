-- Simulate CSP holders and a camera that drives away from a souk and a hillside.
script = {}
io.relative = function(path) return path end
io.load = function(path) return path end
JSON = {parse=function() return {
  {'shingle',0,0,490, 1,0,0, 0,1,0, 0,0,1},
  {'aloe',0,0,500, 1,0,0, 0,1,0, 0,0,1},
  {'oleander',0,0,640, 1,0,0, 0,1,0, 0,0,1},
  {'broom',0,0,640, 1,0,0, 0,1,0, 0,0,1},
  {'waystone',0,0,720, 1,0,0, 0,1,0, 0,0,1},
  {'turnright',0,0,800, 1,0,0, 0,1,0, 0,0,1},
  {'rugs',0,0,0, 1,.1,0, 0,1,0, 0,0,1},
  {'kasbah',0,0,0, 1,0,0, 0,1,0, 0,0,1},
  {'mosque',0,0,3000, 1,0,0, 0,1,0, 0,0,1}
} end}
local function vec(x,y,z)
  return {x=x,y=y,z=z,set=function(v,a,b,c) v.x,v.y,v.z=a,b,c end}
end
local sim = {cameraPosition=vec(0,0,0)}
local shown = {}
local root = {}
function root:createNode()
  local m = {side=vec(),up=vec(),look=vec(),position=vec()}
  return {getTransformationRaw=function() return m end,dispose=function() end,
    loadKN5=function(_,args)
      assert(args.filename=='map2lap_morocco.kn5')
      local model = assert(args.filter:match('^nocol_morocco_(%w+)_%?$'))
      shown[model] = m
      return {dispose=function() shown[model]=nil end}
    end}
end
ac = {findNodes=function() return root end,getSim=function() return sim end}
package.relative = function(name) return name end
package.preload.map2lap_places = function() return dofile(arg[2]) end
dofile(arg[1])
script.update()
assert(shown.rugs and shown.kasbah and not shown.mosque)
assert(shown.aloe and shown.shingle and shown.waystone and shown.turnright and shown.broom and shown.oleander)
assert(shown.rugs.side.y==.1 and shown.kasbah.look.z==1)
sim.cameraPosition.z = 800
script.update()
assert(not shown.rugs and shown.kasbah)
sim.cameraPosition.z = 2900
script.update()
assert(not shown.aloe and not shown.waystone and not shown.oleander)
assert(not shown.kasbah and shown.mosque and shown.mosque.position.z==3000)

-- The surface moves in game time even if the car and the camera stay in one place.
local times = {}
render = {DepthMode={},BlendMode={},CullMode={},setDepthMode=function() end,setBlendMode=function() end,
  setCullMode=function() end,mesh=function(pass) times[#times+1]=pass.values.gTime end}
ac.SkyFeature = {Sun=1}
ac.getSkyFeatureDirection = function() return vec(0,1,0) end
ac.findMeshes = function() return {'sea'} end
sim.rainIntensity = 0
vec3 = vec
script.frameBegin(.25,.25)
script.draw3D()
script.frameBegin(.25,.25)
script.draw3D()
script.frameBegin(.25,0)
script.draw3D()
assert(times[1]<times[2] and times[3]==times[2])
