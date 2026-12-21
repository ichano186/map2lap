-- Shared Blender modules. Only visit neighbourhoods within reach of the camera.
local rows = JSON.parse(io.load(io.relative('map2lap_favelas.json')))
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()
local visible, pending, leaving, cells = {}, {}, {}, {}
local windows = io.fileExists and io.fileExists(io.relative('map2lap_rooms.json'))
  and require(package.relative('map2lap_rooms'))(rows,visible,true)
-- A street object appears at least six seconds ahead at 300 km/h. Rooflines stay
-- visible across a valley. Keep a second margin to avoid reloading on a bend.
local pitch, far = 256, 1500
local range = {bairro=far, morro=far, loja=860, casa=860, laje=1100, pole=860, mural=650, steps=650}
for id,row in ipairs(rows) do
  local i,j = math.floor(row[2]/pitch),math.floor(row[4]/pitch)
  cells[i] = cells[i] or {}
  local block = cells[i][j] or {}
  cells[i][j] = block
  block[#block+1] = id
  local radius = range[row[1]:match('^%a+')] or 510
  row.enter, row.leave = radius^2, (radius+90)^2
end

local function display(item, role, distant)
  local name = role..(distant and 'lod' or '')
  local model = assert(item.node:loadKN5({filename='map2lap_favelas.kn5', filter='nocol_favelas_'..name..'_?'}))
  if item.model then item.model:dispose() end
  item.model, item.distant = model, distant
end

local function show(id, d)
  local row = rows[id]
  local holder = root:createNode('M2L_FAVELAS_'..id,false)
  local frame = holder:getTransformationRaw()
  frame.position:set(row[2],row[3],row[4])
  frame.side:set(row[5],row[6],row[7])
  frame.up:set(row[8],row[9],row[10])
  frame.look:set(row[11],row[12],row[13])
  visible[id] = {node=holder,frame=frame}
  display(visible[id], row[1], row[14] and d>row[14]^2)
end

local x,y,z
local function distance(row)
  return (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
end

local function refresh()
  -- Re-evaluate deferred removals too. A switchback can bring them back into range.
  pending,leaving = {},{}
  for id,item in pairs(visible) do
    local row = rows[id]
    local d = distance(row)
    if d > row.leave then
      leaving[#leaving+1]=id
    elseif row[14] and ((item.distant and d < row[14]^2) or (not item.distant and d > (row[14]+32)^2)) then
      pending[#pending+1]={id=id,d=d,swap=true}
    end
  end
  for i=math.floor((x-far)/pitch),math.floor((x+far)/pitch) do
    local column = cells[i]
    if column then
      for j=math.floor((z-far)/pitch),math.floor((z+far)/pitch) do
        if column[j] then
          for _,id in ipairs(column[j]) do
            if not visible[id] then
              local d = distance(rows[id])
              if d < rows[id].enter then pending[#pending+1]={id=id,d=d} end
            end
          end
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
  -- Fill the street immediately on spawn or teleport. While driving a whole block can
  -- change detail in one refresh. Queue those loads too, keeping the old model until its turn.
  -- Seven per frame fits a typical 30-model burst between 12 m refreshes at 300 km/h.
  local budget = filling and 18 or 7
  -- Free distant holders separately, without starving approaching façades.
  -- After a camera jump no part of the old neighbourhood needs to be retained.
  for i=1,moved>110^2 and #leaving or math.min(budget,#leaving) do
    local id = table.remove(leaving)
    visible[id].model:dispose()
    visible[id].node:dispose()
    visible[id] = nil
  end
  local loading = #pending>0
  for i=1,#pending do
    if i>budget and pending[#pending].d>110^2 then break end
    local nextItem = table.remove(pending)
    local id = nextItem.id
    if nextItem.swap then
      display(visible[id], rows[id][1], not visible[id].distant)
    else
      show(id, nextItem.d)
    end
  end
  if #pending==0 then filling=false end
  if windows then windows.update(p,loading and #pending==0) end
end

function script.draw3D()
  if windows then windows.draw() end
end
