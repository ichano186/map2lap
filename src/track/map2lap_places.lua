-- The placed models of a song design around the camera: only what is within reach is loaded, far ones as simpler copies.
-- A design's own script calls it. world: the name of its files (map2lap_<world>.kn5). rows: {role, foot XYZ, side XYZ,
-- up XYZ, look XYZ, and metres to which the full model and its first copy show, if the place names them}. options:
--   range    metres at which a model appears, by the start of its role; default: metres for every other role (300)
--   levels   metres to which the full model and its first copy show, by the start of the role, where rows name none
--   suffix   what the names of the full model and its copies end in, {'', 'lod', 'far'}
--   prefix   what the models' names start with, nocol_<prefix>_<role><suffix>_*, when it isn't world
--   shown    called with (item, row, id) for every model that appears or changes its level; hidden: with (id)
-- It returns {visible = {[row] = {node, frame, model, level, name}}, update}.
return function(world, rows, options)
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()
local file, prefix = 'map2lap_'..world..'.kn5', 'nocol_'..(options.prefix or world)..'_'
local suffix = options.suffix or {'', 'lod', 'far'}
-- MARGIN: metres more before a model goes, so it never comes and goes around a standing camera. BACK: a copy gives way to
-- the finer model at this share of its distance, for the same reason. NEAR: metres within which nothing may be missing
-- after a jump, whatever the budget. SKYLINE: what appears from further away is looked at on every refresh, not by cells.
local MARGIN, BACK, NEAR, SKYLINE = 60, .92, 110, 1500

-- The longest name that a role starts with decides: raillong before rail.
local function starting(list, role)
  local best, size
  for name, value in pairs(list or {}) do
    if #name > (size or 0) and role:sub(1,#name) == name then best, size = value, #name end
  end
  return best
end

local pitch, far = 256, 0
local cells, skyline = {}, {}
for id, row in ipairs(rows) do
  local metres = starting(options.range, row[1]) or options.default or 300
  row.enter, row.leave = metres^2, (metres+MARGIN)^2
  row.limits = row[14] and {row[14], row[15]} or starting(options.levels, row[1])
  if metres > SKYLINE then
    skyline[#skyline+1] = id
  else
    far = math.max(far, metres)
    local i, j = math.floor(row[2]/pitch), math.floor(row[4]/pitch)
    cells[i] = cells[i] or {}
    local block = cells[i][j] or {}
    cells[i][j] = block
    block[#block+1] = id
  end
end

-- Level of detail at d (squared metres), 1 for the full model. now: the one that shows.
local function level(row, d, now)
  local result = 1
  for k, limit in ipairs(row.limits or {}) do
    if now and now > k then limit = limit*BACK end
    if d > limit^2 then result = k+1 end
  end
  return result
end

local visible, pending, leaving = {}, {}, {}
local function display(id, at)
  local row, item = rows[id], visible[id]
  local name = prefix..row[1]..suffix[at]
  local model = assert(item.node:loadKN5({filename=file, filter=name..'_?'}))
  if item.model then item.model:dispose() end
  item.model, item.level, item.name = model, at, name
  if options.shown then options.shown(item, row, id) end
end

local function show(id, at)
  local row = rows[id]
  local holder = root:createNode('M2L_'..world:upper()..'_'..id, false)
  local frame = holder:getTransformationRaw()
  frame.position:set(row[2],row[3],row[4])
  frame.side:set(row[5],row[6],row[7])
  frame.up:set(row[8],row[9],row[10])
  frame.look:set(row[11],row[12],row[13])
  visible[id] = {node=holder, frame=frame}
  display(id, at)
end

local function hide(id)
  visible[id].model:dispose()
  visible[id].node:dispose()
  visible[id] = nil
  if options.hidden then options.hidden(id) end
end

local x, y, z
local function consider(id)
  local row, item = rows[id], visible[id]
  local d = (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
  if not item then
    if d < row.enter then pending[#pending+1] = {id=id, d=d} end
  elseif d <= row.leave and level(row, d, item.level) ~= item.level then
    pending[#pending+1] = {id=id, d=d}
  end
end

local function refresh()
  -- Look at deferred removals again too: a hairpin can bring them back into range.
  pending, leaving = {}, {}
  for id in pairs(visible) do
    local row = rows[id]
    if (x-row[2])^2+(y-row[3])^2+(z-row[4])^2 > row.leave then leaving[#leaving+1] = id end
  end
  for _, id in ipairs(skyline) do consider(id) end
  for i = math.floor((x-far)/pitch), math.floor((x+far)/pitch) do
    local column = cells[i]
    for j = math.floor((z-far)/pitch), column and math.floor((z+far)/pitch) or -math.huge do
      for _, id in ipairs(column[j] or {}) do consider(id) end
    end
  end
  table.sort(pending, function(a,b) return a.d > b.d end)
end

local places, filling = {visible=visible}, true
-- True in the frame that loads the last model within reach.
function places.update()
  local p = sim.cameraPosition
  local moved = x and (x-p.x)^2+(y-p.y)^2+(z-p.z)^2 or math.huge
  if moved > 12^2 then
    filling = filling or moved > NEAR^2
    x, y, z = p.x, p.y, p.z
    refresh()
  end
  -- Fill the place at once on spawn or teleport. On the move a few models per frame keep up at 300 km/h, also where a whole
  -- block changes its level in one refresh; the old model stays until its turn.
  local budget, busy = filling and 24 or 8, #pending > 0
  for _ = 1, moved > NEAR^2 and #leaving or math.min(budget, #leaving) do hide(table.remove(leaving)) end
  for i = 1, #pending do
    if i > budget and pending[#pending].d > NEAR^2 then break end
    local job = table.remove(pending)
    local item = visible[job.id]
    local at = level(rows[job.id], job.d, item and item.level)
    if item then display(job.id, at) else show(job.id, at) end
  end
  if #pending == 0 then filling = false end
  return busy and #pending == 0
end
return places
end
