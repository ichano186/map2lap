-- The Redwood design's models (songredwoodside.py). Loads only the places within reach of the camera.
local rows = JSON.parse(io.load(io.relative('map2lap_redwood.json')))
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()
local visible, pending, leaving, cells = {}, {}, {}, {}
-- Rails appear about five seconds ahead at 300 km/h. A sleeve sits on its TreeFX trunk: beyond its range only roots and
-- furrows disappear, never the tree.
local pitch, far = 256, 1200
local range = {rail=430, trunk=260, arch=far, sawn=600, fallen=420, stump=300,
  span=far, bent=far, cover=far, portal=far, rib=far, column=far, snag=700, elk=520, bull=520, reeds=260,
  diner=900, neon=far, shop=800, giant=far, station=800, canopy=800, pole=far, camper=600, pickup=600, tent=500}
for id,row in ipairs(rows) do
  local i,j = math.floor(row[2]/pitch),math.floor(row[4]/pitch)
  cells[i] = cells[i] or {}
  local block = cells[i][j] or {}
  cells[i][j] = block
  block[#block+1] = id
  local radius = 300
  for name,reach in pairs(range) do
    if row[1]:sub(1,#name)==name then radius = reach end
  end
  row.enter, row.leave = radius^2, (radius+60)^2
end

local function show(id)
  local row = rows[id]
  local holder = root:createNode('M2L_REDWOOD_'..id,false)
  local frame = holder:getTransformationRaw()
  frame.position:set(row[2],row[3],row[4])
  frame.side:set(row[5],row[6],row[7])
  frame.up:set(row[8],row[9],row[10])
  frame.look:set(row[11],row[12],row[13])
  local model = assert(holder:loadKN5({filename='map2lap_redwood.kn5', filter='nocol_redwood_'..row[1]..'_?'}))
  visible[id] = {node=holder,model=model}
end

local x,y,z
local function distance(row)
  return (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
end

local function refresh()
  -- Re-evaluate deferred removals too. A hairpin can bring them back into range.
  pending,leaving = {},{}
  for id in pairs(visible) do
    if distance(rows[id]) > rows[id].leave then leaving[#leaving+1] = id end
  end
  for i=math.floor((x-far)/pitch),math.floor((x+far)/pitch) do
    for j=math.floor((z-far)/pitch),math.floor((z+far)/pitch) do
      for _,id in ipairs(cells[i] and cells[i][j] or {}) do
        if not visible[id] then
          local d = distance(rows[id])
          if d < rows[id].enter then pending[#pending+1] = {id=id,d=d} end
        end
      end
    end
  end
  table.sort(pending, function(a,b) return a.d>b.d end)
end

local filling = true
function script.update()
  local p = sim.cameraPosition
  local moved = x and (x-p.x)^2+(y-p.y)^2+(z-p.z)^2 or math.huge
  if moved > 12^2 then
    filling = filling or moved > 110^2
    x,y,z = p.x,p.y,p.z
    refresh()
  end
  -- Fill the place at once on spawn or teleport, a few models per frame while driving.
  local budget = filling and 18 or 7
  for _=1,moved>110^2 and #leaving or math.min(budget,#leaving) do
    local id = table.remove(leaving)
    visible[id].model:dispose()
    visible[id].node:dispose()
    visible[id] = nil
  end
  for i=1,#pending do
    if i>budget and pending[#pending].d>110^2 then break end
    show(table.remove(pending).id)
  end
  if #pending==0 then filling = false end
end
