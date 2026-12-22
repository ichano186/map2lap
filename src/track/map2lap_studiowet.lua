-- The Song reflection shader runs on every Studio asphalt split, never
-- on shoulder, pit, or wall geometry. Light positions are baked in metres.
local spec = JSON.parse(io.load(io.relative('map2lap_glints.json')))
local values = {gWidth=spec.width, gTile=spec.tile, gDampness=spec.dampness,
  gLightGrid=vec4(unpack(spec.grid)), gLightSize=vec4(unpack(spec.size))}
local shader = io.load(io.relative('map2lap_wet.hlsl'))
local tablePath = io.relative('map2lap_glints.png')
local passes

local function collect()
  local result = {}
  local meshes = ac.findMeshes('1ROAD_studio_?')
  for i=1,#meshes do
    local mesh = meshes:at(i)
    if mesh:name():match('^1ROAD_studio_%d+$') and not meshes:isPhysicsOnlyMesh(i) then
      local base = mesh:getTextureSlotFilename(1,'txDiffuse')
      if base and base~='' then
        if not base:find('::',1,true) then base='track::track::'..base end
        local lo,hi = mesh:getStaticAABB()
        result[#result+1] = {centre=(hi+lo)*.5, radius=(hi-lo):length()*.5,
          pass={mesh=mesh, transform='original', async=true, shader=shader, values=values,
                textures={txBase=base, txGlints=tablePath}}}
      end
    end
  end
  return result
end

function script.draw3D()
  if not passes then passes=collect() end
  render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
  render.setBlendMode(render.BlendMode.BlendAdd)
  for _,p in ipairs(passes) do
    local mesh=p.pass.mesh
    if mesh:isVisible() and render.isVisible(p.centre,p.radius,false) then
      render.setCullMode(mesh:cullMode())
      render.mesh(p.pass)
    end
  end
end
