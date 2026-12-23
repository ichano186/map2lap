-- Norway: the rails, snowbanks, villages and boats (songnorwayside.py), placed by map2lap_places.lua in two levels of detail. After
-- sunset windows and lamps glow, and the lighthouse turns. The swell follows the song: the hulls lie still in quiet
-- passages and roll in loud ones. It eases over seconds and never jumps on a beat.
local data = JSON.parse(io.load(io.relative('map2lap_norway.json')))
local rows = data.rows
local sim = ac.getSim()

-- Metres at which a model appears, by the start of its role.
local RANGE = {ship=4200, church=2800, lighthouse=3200, warehouse=2200, villa=1700, cottage=1700, rorbu=1700, barn=1700, sjark=1500,
  icefall=1300, crane=1300, raillong=430, rail=430, parapet=900, bank=420, stake=300, lamppost=760, boulders=520, quay=1200, rack=900,
  car=480, buoy=700, rowboat=600, flagpole=700, sign=560, stack=320, cairn=420, snowman=280}
-- Hulls by how much they give to the swell: metres of heave, radians of roll, seconds per roll.
local HULL = {sjark={.12,.045,4.1}, rowboat={.09,.070,2.7}, buoy={.13,.10,3.2}, ship={.10,.006,9.5}}
-- Metres to which the full model shows, by role; its far copy wears one paint.
local levels = {}
for role, metres in pairs(data.far) do levels[role] = {metres} end
local afloat, towers = {}, {}
for id, row in ipairs(rows) do
  for name, hull in pairs(HULL) do
    if row[1]:sub(1,#name) == name then row.hull = hull end
  end
  if row[1] == 'lighthouse' then towers[#towers+1] = row end
end

-- What shines after sunset. The track's config cannot reach the materials of a model that a script loads.
local dusk = 0
local function kindle(item)
  for name, meshes in pairs(item.glow) do
    local light = data.glow[name]
    meshes:setMaterialProperty('ksEmissive', rgb(light[1]*dusk, light[2]*dusk, light[3]*dusk))
  end
end

local function shown(item, row, id)
  item.glow = {}
  for paint in pairs(data.glow) do
    local meshes = item.model:findMeshes(item.name..'_glow_'..paint..'?')
    if #meshes > 0 then item.glow[paint] = meshes end
  end
  if dusk > 0 then kindle(item) end
  if row.hull then afloat[id] = item end
end

local places = require(package.relative('map2lap_places'))('norway', rows, {default=400, range=RANGE, levels=levels, suffix={'', 'far'},
  shown=shown, hidden=function(id) afloat[id] = nil end})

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

local energy, time = .5, 0
local function rock()
  local swell = .35+1.1*energy
  for id, item in pairs(afloat) do
    local row = rows[id]
    local p = sim.cameraPosition
    if (p.x-row[2])^2+(p.y-row[3])^2+(p.z-row[4])^2 < 500^2 then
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

function script.update(dt)
  dt = dt or 0
  energy = math.lerp(energy, songEnergy(), 1-math.exp(-dt/4))
  places.update()
  rock()
  -- Lights come on with the sun just above the horizon and are full four degrees below it.
  local t = math.min(1, math.max(0, (.05-ac.getSkyFeatureDirection(ac.SkyFeature.Sun).y)/.12))
  if math.abs(t-dusk) > .02 or t ~= dusk and (t == 0 or t == 1) then
    dusk = t
    for _, item in pairs(places.visible) do kindle(item) end
  end
end

function script.frameBegin(dt, gameDT)
  time = time+(gameDT or 0)
end

-- The lighthouse's beam: one turn in twelve seconds, a faint band of light in the cold air.
local LONG, GLASS = 420, 17.5
local beam = {p1=vec3(),p2=vec3(),p3=vec3(),p4=vec3(),async=true,values={gPower=0,gFrom=vec3(),gAlong=vec3(),gLong=LONG},shader=[[
float4 main(PS_IN pin) {
  // From the lamp in the world, whichever way the quad's corners run.
  float3 p = pin.PosC+gCameraPosition-gFrom;
  float t = saturate(dot(p,gAlong)/gLong);
  float side = saturate(1-length(p-gAlong*dot(p,gAlong))/(.5+34*t));
  // No wall of light where the camera itself stands in the band.
  float near = smoothstep(4,60,length(pin.PosC));
  return float4(float3(1,.88,.62)*gWhiteRefPoint*gPower*side*side*(1-t)*(1-t)*near/(1+6*t),0);
}]]}
function script.draw3D()
  if dusk <= 0 then return end
  for _, row in ipairs(towers) do
    local p = sim.cameraPosition
    if (p.x-row[2])^2+(p.z-row[4])^2 < 2500^2 then
      local lx, ly, lz = row[2], row[3]+GLASS, row[4]
      for half = 0, 1 do
        local a = time*.5236+half*math.pi
        local dx, dz = math.cos(a), math.sin(a)
        -- The band turns its flat side to the camera: across is square to both the beam and the line of sight.
        local vx, vy, vz = lx+dx*60-p.x, ly-p.y, lz+dz*60-p.z
        local ax, ay, az = -dz*vy, dz*vx-dx*vz, dx*vy
        local n = math.max(1e-3, math.sqrt(ax*ax+ay*ay+az*az))
        ax, ay, az = ax/n, ay/n, az/n
        local w0, w1 = .5, 34
        beam.p1:set(lx-ax*w0, ly-ay*w0, lz-az*w0)
        beam.p2:set(lx+dx*LONG-ax*w1, ly-ay*w1, lz+dz*LONG-az*w1)
        beam.p3:set(lx+dx*LONG+ax*w1, ly+ay*w1, lz+dz*LONG+az*w1)
        beam.p4:set(lx+ax*w0, ly+ay*w0, lz+az*w0)
        beam.values.gPower = .16*dusk
        beam.values.gFrom:set(lx,ly,lz)
        beam.values.gAlong:set(dx,0,dz)
        render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
        render.setBlendMode(render.BlendMode.BlendPremultiplied)
        render.setCullMode(render.CullMode.None)
        render.shaderedQuad(beam)
      end
    end
  end
end
