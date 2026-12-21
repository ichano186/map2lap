-- The same room must stay lit across a teleport. The coast shader is optional.
script = {}
local function vec(x,y,z)
  return {x=x, y=y, z=z, set=function(self,a,b,c) self.x,self.y,self.z=a,b,c end}
end
vec3, rgb = vec, vec
local sun, sim = vec(0,1,0), {cameraPosition=vec(0,0,0)}
local rows, rooms = {}, {rose={}}
for i=1,40 do
  rows[i] = {'rose', i-20,0,8, 1,0,0, 0,1,0, 0,0,1}
end
for j=1,12 do rooms.rose[j]={j-6,5,-2,0,0,-1} end
io.relative = function(s) return s end
io.load = function(s) return s end
io.fileExists = function(s) return s:find('map2lap_rooms') ~= nil end
package.path = arg[1]:match('(.*/)')..'?.lua;'..package.path
package.relative = function(s) return s end
JSON = {parse=function(s) return s=='map2lap_rooms.json' and rooms or rows end}
local alive, released, passes = 0, nil, {}
local root = {}
function root:loadKN5(path)
  assert(path=='map2lap_rooms.kn5')
  return {setVisible=function(_,visible) assert(not visible) end,
    findMeshes=function(_,name) assert(name=='nocol_rooms_rose') return {1, size=function() return 1 end} end}
end
function root:createNode()
  local pose = {side=vec(),up=vec(),look=vec(),position=vec()}
  return {getTransformationRaw=function() return pose end,dispose=function() end,
    loadKN5=function() return {dispose=function() end} end}
end
ac = {findNodes=function() return root end, getSim=function() return sim end,
  getSkyFeatureDirection=function() return sun end, SkyFeature={Sun=1},
  findMeshes=function() return {} end, onRelease=function(fn) released=fn end,
  LightSource=function()
    alive=alive+1
    return {dispose=function(self) assert(not self.dead) self.dead=true alive=alive-1 end}
  end}
render = {DepthMode={},BlendMode={},CullMode={},setDepthMode=function() end, isVisible=function() return true end,
  setCullMode=function() end,setBlendMode=function() end,mesh=function(pass)
    assert(pass.values.gNight>0 and pass.values.gNight<=1)
    passes[pass.transform.position.x]=pass.values.gSeed
  end}
dofile(arg[1])
local function tick()
  script.update(.016)
  script.draw3D()
end
tick()
assert(alive==0 and not next(passes))
sun.y=-.25
tick()
assert(alive>0 and alive<=24, 'nearby windows should illuminate the street with a bounded light pool')
local original=passes
assert(original[0] and original[1] and original[0]~=original[1])
sim.cameraPosition.z=1800
passes={}
tick()
assert(alive==0 and not next(passes))
sim.cameraPosition.z=0
tick()
assert(passes[0]==original[0] and passes[1]==original[1])
sun.y=.9
passes={}
tick()
assert(alive==0 and not next(passes))
sun.y=-.2
tick()
assert(alive>0)
released()
assert(alive==0)
