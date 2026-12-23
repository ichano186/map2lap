-- The shared loader of placed models: what is in reach appears, the nearest first, and goes again beyond its margin.
io.relative = function(s) return s end
local function vec() return {set=function(t,x,y,z) t.x,t.y,t.z = x,y,z end} end
local sim = {cameraPosition={x=0,y=0,z=0}}
local seen, live, order = {}, 0, {}
local function spawn()
  local pose = {position=vec(),side=vec(),look=vec(),up=vec()}
  live = live+1
  return {getTransformationRaw=function() return pose end, dispose=function() live = live-1 end,
    loadKN5=function(_,args)
      assert(args.filename=='map2lap_wood.kn5')
      local key = assert(args.filter:match('^nocol_wood_(%w+)_%?$'))..'/'..pose.position.z
      assert(not seen[key], 'loaded twice')
      seen[key], order[#order+1] = pose, key
      return {dispose=function() seen[key] = nil end}
    end}
end
ac = {findNodes=function() return {createNode=function() return spawn() end} end, getSim=function() return sim end}
local rows = {}
local function put(role,z) rows[#rows+1] = {role,0,0,z, 1,0,0, 0,1,0, 0,0,1} end
put('rail1',-420) put('raillong',-520) put('bench',-290) put('bin',-310) put('church',-1690)
for i=1,40 do put('post',-130-i) end
local places = dofile(arg[1])('wood', rows, {range={rail=430, raillong=600, church=1700}})

-- On spawn 24 models a frame, the nearest first.
places.update()
assert(live==24 and order[1]=='post/-131' and order[24]=='post/-154')
places.update() places.update()
-- The longest name decides: raillong reaches 600 m, rail 430. Without a name 300 m: the bench shows, the bin does not.
assert(live==44 and seen['rail1/-420'] and seen['raillong/-520'] and seen['church/-1690'])
assert(seen['bench/-290'] and not seen['bin/-310'])
local side = seen['bench/-290'].side
assert(side.x==1 and side.y==0 and side.z==0)

-- 60 m of margin, so a model does not come and go around a standing camera.
sim.cameraPosition.z = 60 places.update()
assert(seen['bench/-290'])
sim.cameraPosition.z = 73 places.update()
assert(not seen['bench/-290'])

-- A step under 12 m changes nothing. Driving on, the bin comes into reach.
sim.cameraPosition.z = 0 places.update()
assert(seen['bench/-290'] and not seen['bin/-310'])
sim.cameraPosition.z = -11 places.update()
assert(not seen['bin/-310'])
sim.cameraPosition.z = -13 places.update()
assert(seen['bin/-310'])

-- After a jump the old place goes at once, and what stands within 110 m is there in the first frame.
sim.cameraPosition.z = 5000 places.update()
assert(live==0)
sim.cameraPosition.z = -150 places.update()
for i=1,40 do assert(seen['post/'..(-130-i)]) end

-- A design can name another distance for all other roles. The frame that loads the last model says so, and the poses are
-- there for its script (lit windows).
sim.cameraPosition = {x=0,y=0,z=0}
rows = {{'hut',0,0,-800, 1,0,0, 0,1,0, 0,0,1}}
places = dofile(arg[1])('wood', rows, {default=920})
assert(places.update() and places.visible[1].frame.position.z==-800)
assert(not places.update())

-- Three levels: a place names its own distances, else its role does. 8 % of margin on the way back to the finer model.
seen, live = {}, 0
rows = {{'hut',0,0,0, 1,0,0, 0,1,0, 0,0,1, 100,300}, {'inn',0,0,1, 1,0,0, 0,1,0, 0,0,1}, {'bin',0,0,2, 1,0,0, 0,1,0, 0,0,1}}
local log = {}
places = dofile(arg[1])('wood', rows, {default=500, levels={inn={200}}, shown=function(item,row,id) log[#log+1] = id..item.name..item.level end,
  hidden=function(id) log[#log+1] = 'gone'..id end})
local function at(metres) sim.cameraPosition = {x=0,y=0,z=-metres} for i=1,3 do places.update() end end
at(250) assert(seen['hutlod/0'] and seen['innlod/1'] and seen['bin/2'] and live==3)
at(93) assert(seen['hutlod/0'] and seen['inn/1'])
at(75) assert(seen['hut/0'] and not seen['hutlod/0'] and places.visible[1].level==1)
at(99) assert(seen['hut/0'])
at(320) assert(seen['hutfar/0'] and seen['innlod/1'] and seen['bin/2'] and live==3)
assert(log[1]=='1nocol_wood_hutlod2')
-- A jump beyond the margin drops a full model without asking for its copy first.
at(20) at(570) assert(live==0 and next(seen)==nil and log[#log]:match('^gone'))
