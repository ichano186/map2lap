-- A separate translucent-ice pass over just the cliff triangles draws a zigzag at night.
local names = {'nocol_ice_terrain', 'nocol_ice_cliff_1', 'nocol_ice_front', 'nocol_ice_bank_right',
               'nocol_mars_bank_left', '1GRAVEL_music_sand_right'}
local meshes = {}
for i, name in ipairs(names) do meshes[i] = name end
local function noop() end
local function yes() return true end
local vector = {length=function() return 1 end}
local function same(a) return a end
setmetatable(vector, {__add=same, __sub=same, __mul=same})
function vec3() return vector end
function meshes:name(i) return self[i] end
function meshes:isPhysicsOnlyMesh(i) return false end
function meshes:at(i)
  return {i=i, getTextureSlotFilename=function() return 'test.dds' end,
          getStaticAABB=function() return vector, vector end, isVisible=yes, cullMode=noop}
end
local seen = {}
ac = {findMeshes=function() return meshes end, findNodes=noop, getSim=function() return {timeHours=22} end}
render = {DepthMode={}, BlendMode={}, setDepthMode=noop, setBlendMode=noop, setCullMode=noop, isVisible=yes,
          mesh=function(pass) seen[pass.mesh.i]=pass.defines.SNOW end}
script = {}
dofile(arg[1])
script.draw3D()
for i, name in ipairs(names) do
  assert(seen[i] == (name ~= 'nocol_ice_front'), name)
end
