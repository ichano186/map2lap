-- The models of a coast around the camera in three levels of detail, its rocking boats, its lamps after dark and the wind.
-- The wind follows the song and eases over seconds, never jumping on a beat. map2lap_halong.lua and map2lap_amalfi.lua use
-- it: world is the name of their files; options.skyline: kinds that always stand; range: metres at which a kind appears;
-- hull: metres of heave, radians of roll and seconds per roll of a boat; glow: colour of the lamps; rooms: lit windows.
return function(world, data, options)
local rows = data.rows
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()

local pitch, reach = 256, 2300
local cells, skyline = {}, {}
for id, row in ipairs(rows) do
  local kind = row[1]:match('^%a+')
  row.hull = options.hull[kind]
  if options.skyline[kind] then
    skyline[#skyline+1] = id
  else
    local i, j = math.floor(row[2]/pitch), math.floor(row[4]/pitch)
    cells[i] = cells[i] or {}
    local block = cells[i][j] or {}
    cells[i][j] = block
    block[#block+1] = id
    local range = options.range[kind] or 380
    row.enter, row.leave = range^2, (range+90)^2
  end
end

local visible, pending, leaving, afloat = {}, {}, {}, {}
local SUFFIX = {'', 'lod', 'far'}
local windows = io.fileExists and io.fileExists(io.relative('map2lap_rooms.json'))
  and require(package.relative('map2lap_rooms'))(rows, visible, true, options.rooms)

-- Level of detail at d (squared metres). The level shown now keeps a margin, so it never flickers at a threshold.
local function level(row, d, now)
  local result = 1
  for k = 1, 2 do
    local limit = row[13+k]
    if limit then
      if now and now > k then limit = limit*.92 end
      if d > limit*limit then result = k+1 end
    end
  end
  return result
end

-- Lamps by night. The track's config cannot reach the materials of a model that a script loads.
local GLOW = options.glow
local dusk = 0
local function kindle(item)
  if item.glow then item.glow:setMaterialProperty('ksEmissive', rgb(GLOW[1]*dusk, GLOW[2]*dusk, GLOW[3]*dusk)) end
end

local function display(item, row, at)
  local model = assert(item.node:loadKN5({filename='map2lap_'..world..'.kn5', filter='nocol_'..world..'_'..row[1]..SUFFIX[at]..'_?'}))
  if item.model then item.model:dispose() end
  item.model, item.level = model, at
  local glow = model:findMeshes('nocol_'..world..'_'..row[1]..SUFFIX[at]..'_glow?')
  item.glow = #glow > 0 and glow or nil
  if dusk > 0 then kindle(item) end
end

local function show(id, d)
  local row = rows[id]
  local holder = root:createNode('M2L_'..world:upper()..'_'..id, false)
  local frame = holder:getTransformationRaw()
  frame.position:set(row[2],row[3],row[4])
  frame.side:set(row[5],row[6],row[7])
  frame.up:set(row[8],row[9],row[10])
  frame.look:set(row[11],row[12],row[13])
  local item = {node=holder, frame=frame}
  visible[id] = item
  if row.hull then afloat[id] = item end
  display(item, row, level(row, d))
end

local function hide(id)
  visible[id].model:dispose()
  visible[id].node:dispose()
  visible[id], afloat[id] = nil, nil
end

local x, y, z
local function distance(row)
  return (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
end

local function consider(id)
  local row, item = rows[id], visible[id]
  local d = distance(row)
  if not item then
    if not row.enter or d < row.enter then pending[#pending+1] = {id=id, d=d} end
  elseif level(row, d, item.level) ~= item.level then
    pending[#pending+1] = {id=id, d=d, swap=true}
  end
end

local function refresh()
  pending, leaving = {}, {}
  for id in pairs(visible) do
    if rows[id].leave and distance(rows[id]) > rows[id].leave then leaving[#leaving+1] = id end
  end
  for _, id in ipairs(skyline) do consider(id) end
  for i = math.floor((x-reach)/pitch), math.floor((x+reach)/pitch) do
    local column = cells[i]
    if column then
      for j = math.floor((z-reach)/pitch), math.floor((z+reach)/pitch) do
        for _, id in ipairs(column[j] or {}) do consider(id) end
      end
    end
  end
  table.sort(pending, function(a,b) return a.d > b.d end)
end

-- The song clock and energy as the other landscapes read them, Shuffle included.
local clock = ac.connect({ac.StructItem.key('M2LCanyonSongTime2'), position=ac.StructItem.float(), song=ac.StructItem.float(),
  upcoming=ac.StructItem.float(), active=ac.StructItem.boolean()}, false, ac.SharedNamespace.TrackScript)
local music, song = data.music, 0
local function songEnergy()
  if (clock.song or 0) ~= song then
    song, music = clock.song, data.music
    if song > 0 then music = JSON.parse(io.load(io.relative('map2lap_shuffle/'..song..'.json')) or '{}') end
  end
  local list, dt = music and music.energy, music and (music.energy_dt or music.window_dt)
  if not clock.active or not list or #list == 0 or not dt or dt <= 0 then return .5 end
  local at = math.max(0, clock.position)/dt
  local i = math.min(#list, 1+math.floor(at))
  return math.max(0, math.min(1, math.lerp(list[i], list[math.min(#list,i+1)], at%1)))
end

local coast = {wind=.5, time=0, gust=0, windows=windows}
local function rock()
  local swell, time = .45+1.1*coast.wind, coast.time
  for id, item in pairs(afloat) do
    local row = rows[id]
    local d = distance(row)
    if d < 600^2 then
      local heave, roll, period = row.hull[1]*swell, row.hull[2]*swell, row.hull[3]
      local t = time*6.2832/period+id*2.399
      local a, b = roll*math.sin(t), .4*roll*math.sin(.77*t+1.3)
      local f = item.frame
      f.position:set(row[2], row[3]+heave*math.sin(.83*t+.6), row[4])
      -- Roll about the keel (local X), pitch about the beam (local Z). Small angles keep the axes square enough.
      f.side:set(row[5]+b*row[8], row[6]+b*row[9], row[7]+b*row[10])
      f.look:set(row[11]+a*row[8], row[12]+a*row[9], row[13]+a*row[10])
      f.up:set(row[8]-b*row[5]-a*row[11], row[9]-b*row[6]-a*row[12], row[10]-b*row[7]-a*row[13])
    end
  end
end

local filling = true
function coast.update(dt)
  dt = dt or 0
  coast.wind = math.lerp(coast.wind, songEnergy(), 1-math.exp(-dt/3))
  local p = sim.cameraPosition
  local moved = x and (x-p.x)^2+(y-p.y)^2+(z-p.z)^2 or math.huge
  if moved > 12^2 then
    filling = filling or moved > 110^2
    x,y,z = p.x,p.y,p.z
    refresh()
  end
  -- Everything near is there at once on spawn or after a jump. On the move a few models per frame keep up at 300 km/h.
  local busy = #pending > 0
  local budget = filling and 20 or 6
  for _ = 1, moved > 110^2 and #leaving or math.min(budget, #leaving) do hide(table.remove(leaving)) end
  for i = 1, #pending do
    if i > budget and pending[#pending].d > 110^2 then break end
    local job = table.remove(pending)
    if job.swap then display(visible[job.id], rows[job.id], level(rows[job.id], job.d, visible[job.id].level)) else show(job.id, job.d) end
  end
  if #pending == 0 then filling = false end
  rock()
  local t = math.min(1, math.max(0, (.025-ac.getSkyFeatureDirection(ac.SkyFeature.Sun).y)/.12))
  if math.abs(t-dusk) > .02 or t ~= dusk and (t == 0 or t == 1) then
    dusk = t
    for _, item in pairs(visible) do kindle(item) end
  end
  if windows then windows.update(p, busy and #pending == 0) end
end

function coast.frameBegin(dt, gameDT)
  coast.time = coast.time+(gameDT or 0)
  coast.gust = coast.gust+(gameDT or 0)*(1.5+7*coast.wind)
end

-- Daylight on what a shader draws by itself: from full sun to a little moonlight, dimmed by rain.
function coast.light(sun)
  return .03+.97*math.min(1,math.max(0,(sun.y+.085)/.31))*(1-.5*math.min(1,sim.rainIntensity*3))
end

return coast
end
