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

local songEnergy = require(package.relative('map2lap_energy'))(data.music, .5)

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

local haze = [[
float4 main(PS_IN pin) {
  float depth = pin.GetDepth();
  float4 at = mul(float4(pin.Tex,depth,1),gTexToCamera);
  float3 ray = at.xyz/at.w;
  float away = length(ray);
  float3 dir = ray/away;
  if (depth >= 1) away = 9000;
  float base = max(gCameraPosition.y-gSea,0);
  // Exact thickness of an exponential layer along the ray.
  float k = dir.y/gDepth;
  float path = exp(-base/gDepth)*(abs(k*away) < 1e-3 ? away : (1-exp(-min(k*away,60)))/k);
  float veil = 1-exp(-max(0,path-60)*gThick);
  float sun = pow(saturate(dot(dir,gSun)),6);
  float3 colour = %s;
  veil = min(veil,.90);
  return float4(1.75*colour*gLight*gWhiteRefPoint*veil,veil);
}
]]

-- The sea comes first, then any fields below the haze, with the windows on top.
-- Each coast sets the colour, depth in metres and the reduction in density at full wind.
function coast.draw(surface, chart, bounds, air, field)
  local sea
  local veil = {blendMode=render.BlendMode.BlendPremultiplied, depthMode=render.DepthMode.Off, async=true,
    values={gSea=data.sea,gDepth=air.depth,gThick=air.thick,gSun=vec3(0,1,0),gLight=1}, shader=haze:format(air.colour)}
  return function()
    if sea == nil then
      local mesh = ac.findMeshes('nocol_'..world..'_sea?')
      sea = #mesh > 0 and {mesh=mesh, transform='original', async=true, textures=chart, shader=surface,
        values={gTime=0,gSun=vec3(0,1,0),gLight=1,gWind=.5,gBounds=bounds}} or false
    end
    local sun = ac.getSkyFeatureDirection(ac.SkyFeature.Sun)
    local light, wind = coast.light(sun), coast.wind
    if sea then
      local v = sea.values
      v.gSun:set(sun)
      v.gLight, v.gTime, v.gWind = light, coast.time, wind
      render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
      render.setBlendMode(render.BlendMode.AlphaBlend)
      render.setCullMode(render.CullMode.None)
      render.mesh(sea)
    end
    if field then
      local v = field.values
      v.gGust, v.gLight, v.gWind = coast.gust, light, math.max(0, math.min(1, (wind-.12)/.7))
      render.fullscreenPass(field)
    end
    local v = veil.values
    v.gSun:set(sun)
    v.gLight, v.gThick = light, air.thick-air.lift*wind
    render.fullscreenPass(veil)
    if coast.windows then coast.windows.draw() end
  end
end

return coast
end
