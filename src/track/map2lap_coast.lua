-- A coast's models, placed by map2lap_places.lua in three levels of detail, its rocking boats, its lamps after dark and the wind.
-- The wind follows the song and eases over seconds, never jumping on a beat. map2lap_halong.lua and map2lap_amalfi.lua use
-- it: world is the name of their files; options.skyline: kinds that always stand; range: metres at which a kind appears;
-- hull: metres of heave, radians of roll and seconds per roll of a boat; glow: colour of the lamps; rooms: lit windows.
return function(world, data, options)
local rows = data.rows
local sim = ac.getSim()

local range, afloat = {}, {}
for kind, metres in pairs(options.range) do range[kind] = metres end
for kind in pairs(options.skyline) do range[kind] = math.huge end
for _, row in ipairs(rows) do row.hull = options.hull[row[1]:match('^%a+')] end

-- Lamps by night. The track's config cannot reach the materials of a model that a script loads.
local GLOW = options.glow
local dusk = 0
local function kindle(item)
  if item.glow then item.glow:setMaterialProperty('ksEmissive', rgb(GLOW[1]*dusk, GLOW[2]*dusk, GLOW[3]*dusk)) end
end

local function shown(item, row, id)
  local glow = item.model:findMeshes(item.name..'_glow?')
  item.glow = #glow > 0 and glow or nil
  if dusk > 0 then kindle(item) end
  if row.hull then afloat[id] = item end
end

-- Each row names the metres to which its full model and its first copy show.
local places = require(package.relative('map2lap_places'))(world, rows, {default=380, range=range, shown=shown,
  hidden=function(id) afloat[id] = nil end})
local windows = io.fileExists and io.fileExists(io.relative('map2lap_rooms.json'))
  and require(package.relative('map2lap_rooms'))(rows, places.visible, true, options.rooms)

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
    local p = sim.cameraPosition
    if (p.x-row[2])^2+(p.y-row[3])^2+(p.z-row[4])^2 < 600^2 then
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

function coast.update(dt)
  dt = dt or 0
  coast.wind = math.lerp(coast.wind, songEnergy(), 1-math.exp(-dt/3))
  local filled = places.update()
  rock()
  local t = math.min(1, math.max(0, (.025-ac.getSkyFeatureDirection(ac.SkyFeature.Sun).y)/.12))
  if math.abs(t-dusk) > .02 or t ~= dusk and (t == 0 or t == 1) then
    dusk = t
    for _, item in pairs(places.visible) do kindle(item) end
  end
  if windows then windows.update(sim.cameraPosition, filled) end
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
