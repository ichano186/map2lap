-- Drive past a bolted shop sign and a crowded block, then jump to a different valley.
script = {}
io.relative = function(s) return s end
io.load = function(s) return s end
local rows = {}
local function put(role,x,z)
  rows[#rows+1] = {role,x,10,z, 1,.04,0, 0,1,0, 0,0,1}
end
put('moto',-7,-430)
rows[1][14] = 145
put('loja2',6,-760)
rows[2][14] = 230
put('bairro8',90,-1230)
put('morro1',-120,-4200)
for i=1,70 do put('casa5',-12,-i) end
JSON = {parse=function()return rows end}
local function vec() return {set=function(t,x,y,z)t.x,t.y,t.z=x,y,z end} end
local sim = {cameraPosition={x=0,y=20,z=0}}
local seen,live = {},0
local function spawn()
  local pose = {position=vec(),side=vec(),look=vec(),up=vec()}
  live=live+1
  return {getTransformationRaw=function()return pose end,dispose=function()live=live-1 end,
    loadKN5=function(_,args)
      assert(args.filename=='map2lap_favelas.kn5')
      local role = assert(args.filter:match('^nocol_favelas_(%w+)_%?$'))
      local key = role..'/'..pose.position.z
      assert(not seen[key], 'instance loaded twice')
      seen[key]=pose
      return {dispose=function()seen[key]=nil end}
    end}
end
ac = {findNodes=function()return {createNode=spawn}end,getSim=function()return sim end}
package.relative = function(name) return name end
package.preload.map2lap_places = function() return dofile(arg[2]) end
dofile(arg[1])
script.update()
assert(live>=70)
for i=1,8 do script.update() end
assert(live==73 and seen['motolod/-430'].side.y==.04 and seen['bairro8/-1230'])
local frame = seen['motolod/-430']
sim.cameraPosition.z=-310
script.update()
assert(live==73 and seen['moto/-430']==frame and not seen['motolod/-430'])
sim.cameraPosition.z=-290 -- no jumping back and forth at the threshold
script.update()
assert(seen['moto/-430']==frame)
sim.cameraPosition.z=-185
script.update()
assert(seen['motolod/-430']==frame and not seen['moto/-430'])
sim.cameraPosition.z=-725
script.update()
assert(seen['loja2/-760'] and not seen['loja2lod/-760'])
sim.cameraPosition.z=-4150
script.update()
assert(live==1 and seen['morro1/-4200'])
sim.cameraPosition.z=0
for i=1,8 do script.update() end
assert(live==73 and not seen['morro1/-4200'])

-- An entire street can cross its LOD threshold on a single refresh. Keep the existing
-- model on each holder until its replacement has a slot in the frame's loading budget.
rows,seen,live={},{},0
sim.cameraPosition.z=0
for i=1,28 do
  put('casa3',7,-226-i/4)
  rows[i][14]=225
end
package.relative = function(name) return name end
package.preload.map2lap_places = function() return dofile(arg[2]) end
dofile(arg[1])
for i=1,4 do script.update() end
assert(live==28)
sim.cameraPosition.z=-32
for frame=1,5 do
  script.update()
  local near=0
  for i=1,#rows do
    local suffix='/'..rows[i][4]
    assert(seen['casa3'..suffix] or seen['casa3lod'..suffix])
    if seen['casa3'..suffix] then near=near+1 end
  end
  assert(near>0 and near<=frame*8, 'synchronous detail swaps overload a frame')
  if frame==5 then assert(near==#rows) end
end

-- A long row can leave the streaming radius together. Spread removal over multiple frames.
for z=0,680,10 do
  sim.cameraPosition.z=z
  script.update()
end
for i=1,5 do script.update() end
assert(live==28)
sim.cameraPosition.z=730
for i=1,5 do
  local last=live
  script.update()
  assert(last-live<=8, 'all street nodes unloaded at once')
end
assert(live==0)
