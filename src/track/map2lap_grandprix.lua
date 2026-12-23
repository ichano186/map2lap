-- The Grand Prix models around the camera (songgpside.py): in full detail nearby, as plain copies further away.
local rows = JSON.parse(io.load(io.relative('map2lap_grandprix.json')))
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()
local visible, pending, leaving, cells = {}, {}, {}, {}
local pitch, far = 256, 1500
-- Metres to which the full model and its plain copy show. Barriers appear about five seconds ahead at 300 km/h.
local RANGE = {grandstand={75,1500}, bleachers={65,1200}, marshal={70,600}, tyres={45,430}, rail={45,430}, fence={50,430},
  wall={50,430}, ad={60,500}, b={90,420}, c={60,300}}
-- The longest name that a role starts with decides: bleachers before b.
local function range(role)
  local best, size
  for name, value in pairs(RANGE) do
    if role:sub(1, #name) == name and #name > (size or 0) then best, size = value, #name end
  end
  return best
end
for id, row in ipairs(rows) do
  local i, j = math.floor(row[2]/pitch), math.floor(row[4]/pitch)
  cells[i] = cells[i] or {}
  local block = cells[i][j] or {}
  cells[i][j] = block
  block[#block+1] = id
  local r = range(row[1])
  row.near, row.enter, row.leave = r[1], r[2]^2, (r[2]+60)^2
end

-- Whether the plain copy shows at d (squared metres). The one shown now keeps a margin, so it never flickers.
local function plain(row, d, now)
  local limit = row.near*(now and .85 or 1)
  return d > limit*limit
end

local function display(item, row, distant)
  local name = 'nocol_gp_'..row[1]..(distant and 'far' or '')
  local model = assert(item.node:loadKN5({filename='map2lap_grandprix.kn5', filter=name..'_?'}))
  if item.model then item.model:dispose() end
  item.model, item.far = model, distant
end

local function show(id, d)
  local row = rows[id]
  local holder = root:createNode('M2L_GP_'..id, false)
  local frame = holder:getTransformationRaw()
  frame.position:set(row[2], row[3], row[4])
  frame.side:set(row[5], row[6], row[7])
  frame.up:set(row[8], row[9], row[10])
  frame.look:set(row[11], row[12], row[13])
  local item = {node=holder}
  visible[id] = item
  display(item, row, plain(row, d))
end

local x, y, z
local function distance(row)
  return (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
end

local function refresh()
  -- Look at deferred removals again: a hairpin can bring them back into range.
  pending, leaving = {}, {}
  for id in pairs(visible) do
    if distance(rows[id]) > rows[id].leave then leaving[#leaving+1] = id end
  end
  for i = math.floor((x-far)/pitch), math.floor((x+far)/pitch) do
    for j = math.floor((z-far)/pitch), math.floor((z+far)/pitch) do
      for _, id in ipairs(cells[i] and cells[i][j] or {}) do
        local row, item = rows[id], visible[id]
        local d = distance(row)
        if not item then
          if d < row.enter then pending[#pending+1] = {id=id, d=d} end
        elseif plain(row, d, item.far) ~= item.far then
          pending[#pending+1] = {id=id, d=d, swap=true}
        end
      end
    end
  end
  table.sort(pending, function(a, b) return a.d > b.d end)
end

local filling = true
function script.update()
  local p = sim.cameraPosition
  local moved = x and (x-p.x)^2+(y-p.y)^2+(z-p.z)^2 or math.huge
  if moved > 10^2 then
    filling = filling or moved > 110^2
    x, y, z = p.x, p.y, p.z
    refresh()
  end
  -- Fill the place at once on spawn or teleport, a few models per frame while driving.
  local budget = filling and 24 or 8
  for _ = 1, math.min(budget, #leaving) do
    local id = table.remove(leaving)
    visible[id].model:dispose()
    visible[id].node:dispose()
    visible[id] = nil
  end
  for _ = 1, math.min(budget, #pending) do
    local next = table.remove(pending)
    local row, item = rows[next.id], visible[next.id]
    if next.swap then
      if item then display(item, row, not item.far) end
    else
      show(next.id, next.d)
    end
  end
  if #pending == 0 then filling = false end
end
