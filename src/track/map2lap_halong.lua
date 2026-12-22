-- Ha Long: the towers, villages and boats around the camera in three levels of detail, the emerald water, and the wind.
-- The wind follows the song: in quiet passages the rice stands still and the boats lie calm, in loud ones waves run
-- through the fields and the hulls roll. It eases over seconds and never jumps on a beat.
local data = JSON.parse(io.load(io.relative('map2lap_halong.json')))
local rows = data.rows
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()

-- Metres at which a model appears, by the start of its role. The limestone always stands: it is the skyline.
local TOWER = {needle=true, dome=true, wall=true, stack=true, table=true, fin=true, islet=true, arch=true, tunnel=true}
local RANGE = {junk=2200, trawler=1300, float=1300, pagoda=2200, temple=1700, gate=700, tube=1500, merchant=1500, stilt=1300,
  garage=1100, garland=520, tunnellamp=420, sampan=620, basket=420, pole=560, lamp=460, pier=700, market=460, stall=430, fieldhut=700,
  haystack=560, buffalograze=430, buffalostand=430, buffalolie=430}
-- Hulls by how much they give to the swell: metres of heave, radians of roll, seconds per roll.
local HULL = {junk={.16,.030,6.1}, trawler={.17,.045,4.3}, sampan={.10,.060,3.1}, basket={.10,.085,2.6}, float={.05,.007,5.2}}
local pitch, reach = 256, 2300
local cells, skyline = {}, {}
for id, row in ipairs(rows) do
  local kind = row[1]:match('^%a+')
  row.hull = HULL[kind]
  if TOWER[kind] then
    skyline[#skyline+1] = id
  else
    local i, j = math.floor(row[2]/pitch), math.floor(row[4]/pitch)
    cells[i] = cells[i] or {}
    local block = cells[i][j] or {}
    cells[i][j] = block
    block[#block+1] = id
    local range = RANGE[kind] or 380
    row.enter, row.leave = range^2, (range+90)^2
  end
end

local visible, pending, leaving, afloat = {}, {}, {}, {}
local SUFFIX = {'', 'lod', 'far'}
-- These houses have two to five windows to the street, so nearly half of all rooms are lit.
local windows = io.fileExists and io.fileExists(io.relative('map2lap_rooms.json'))
  and require(package.relative('map2lap_rooms'))(rows, visible, true, 118)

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

-- Silk lanterns by night. The track's config cannot reach the materials of a model that a script loads.
local GLOW = {1.7, 1.25, .95}
local dusk = 0
local function kindle(item)
  if item.glow then item.glow:setMaterialProperty('ksEmissive', rgb(GLOW[1]*dusk, GLOW[2]*dusk, GLOW[3]*dusk)) end
end

local function display(item, row, at)
  local model = assert(item.node:loadKN5({filename='map2lap_halong.kn5', filter='nocol_halong_'..row[1]..SUFFIX[at]..'_?'}))
  if item.model then item.model:dispose() end
  item.model, item.level = model, at
  local glow = model:findMeshes('nocol_halong_'..row[1]..SUFFIX[at]..'_glow?')
  item.glow = #glow > 0 and glow or nil
  if dusk > 0 then kindle(item) end
end

local function show(id, d)
  local row = rows[id]
  local holder = root:createNode('M2L_HALONG_'..id, false)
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

local wind, time, gust = .5, 0, 0
local function rock()
  local swell = .45+1.1*wind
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
function script.update(dt)
  dt = dt or 0
  wind = math.lerp(wind, songEnergy(), 1-math.exp(-dt/3))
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

function script.frameBegin(dt, gameDT)
  time = time+(gameDT or 0)
  gust = gust+(gameDT or 0)*(1.5+7*wind)
end

-- The water. The chart holds the depth, so the shallows glow turquoise, foam lines the shore and the towers' feet, and
-- the towers darken the water in front of them like a reflection broken by ripples.
local surface = [[
float hash2(float2 p) {
  float3 q = frac(p.xyx*float3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return frac((q.x+q.y)*q.z);
}
float swell(float2 p) {
  float2 i=floor(p), f=frac(p);
  f=f*f*(3-2*f);
  return lerp(lerp(hash2(i),hash2(i+float2(1,0)),f.x), lerp(hash2(i+float2(0,1)),hash2(i+1),f.x),f.y);
}
float height(float2 p, float t, float footprint) {
  float h = 1.0*swell(p*.09+float2(.05,.03)*t);
  h += .55*swell(p*.31+float2(-.10,.17)*t+h);
  h += .30*swell(p*.95+float2(.33,-.21)*t+h)/(1+2*footprint);
  h += .15*swell(p*2.9+float2(-.7,.9)*t)/(1+9*footprint);
  return h;
}
float4 main(PS_IN pin) {
  float2 world = (pin.PosC+gCameraPosition).xz;
  float2 uv = (world-gBounds.xy)/(gBounds.zw-gBounds.xy);
  float inside = all(uv > .002 && uv < .998);
  float3 chart = txChart.SampleLevel(samLinear, uv, 0).rgb;
  float depth = inside > 0 ? chart.r*12 : 12;
  float t = gTime;
  float away = length(pin.PosC);
  float3 ray = pin.PosC/away;
  float footprint = away*.0011/max(.06,-ray.y);
  float e = .22+footprint*.6;
  float h = height(world,t,footprint);
  float2 slope = float2(height(world+float2(e,0),t,footprint)-h, height(world+float2(0,e),t,footprint)-h)/e;
  slope *= (.10+.16*gWind)/(1+.35*footprint);
  float3 n = normalize(float3(-slope.x,1,-slope.y));
  float fresnel = .02+.98*pow(1-saturate(dot(-ray,n)),5);
  float3 deep = float3(.010,.215,.185), mid = float3(.030,.375,.300), shallow = float3(.190,.590,.460);
  float3 body = lerp(shallow,mid,smoothstep(.1,2.6,depth));
  body = lerp(body,deep,smoothstep(2.2,11,depth));
  // Wind lanes and drifting patches keep a wide view from going flat.
  body *= .86+.30*swell(world*.011+float2(.012,.006)*t);
  float3 back = reflect(ray,n);
  float3 sky = lerp(float3(.74,.86,.88),float3(.34,.58,.76),saturate(back.y*1.7));
  float2 mirror = (world+ray.xz/max(.05,length(ray.xz))*26+slope*60-gBounds.xy)/(gBounds.zw-gBounds.xy);
  float rockface = inside > 0 ? txChart.SampleLevel(samLinear,mirror,0).b : 0;
  sky = lerp(sky,float3(.085,.125,.070),.86*smoothstep(.12,.72,rockface));
  float3 colour = lerp(body,sky,saturate(fresnel*.80));
  float glint = pow(saturate(dot(reflect(ray,normalize(float3(-slope.x*2.2,1,-slope.y*2.2))),gSun)),240);
  colour += float3(1,.93,.78)*glint*3.2*(1-.9*smoothstep(.2,.7,rockface));
  float wash = depth+.28*sin(world.x*.31+world.y*.23+t*.9)+.5*(swell(world*.7+t*.4)-.5);
  float foam = (1-smoothstep(.05,.62,wash))/(1+.35*footprint)*smoothstep(.42,.78,swell(world*2.1+t*.5)*.6+.5*swell(world*.6-t*.3));
  colour = lerp(colour,float3(.86,.93,.90),foam*.8);
  float alpha = saturate(.42+depth*.30+fresnel);
  return pin.ApplyFog(float4(1.65*colour*gLight*gWhiteRefPoint,alpha));
}
]]

-- Gusts over the rice: light bands where the blades bow, a darker one behind each, drifting with the wind. Freshly
-- planted paddies lie under water and mirror the sky between their rows of seedlings.
local fields = [[
float hash2(float2 p) {
  float3 q = frac(p.xyx*float3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return frac((q.x+q.y)*q.z);
}
float soft(float2 p) {
  float2 i=floor(p), f=frac(p);
  f=f*f*(3-2*f);
  return lerp(lerp(hash2(i),hash2(i+float2(1,0)),f.x), lerp(hash2(i+float2(0,1)),hash2(i+1),f.x),f.y);
}
float4 main(PS_IN pin) {
  float depth = pin.GetDepth();
  float4 at = mul(float4(pin.Tex,depth,1),gTexToCamera);
  float3 ray = at.xyz/at.w;
  float3 facing = normalize(cross(ddx(ray),ddy(ray)));
  float2 world = (gCameraPosition+ray).xz;
  float2 uv = (world-gBounds.xy)/(gBounds.zw-gBounds.xy);
  if (depth >= 1 || any(uv < 0) || any(uv > 1)) return 0;
  float ground = lerp(gHeights.x,gHeights.y,txWet.SampleLevel(samLinear,uv,0).g);
  // Towers, huts, walls and crowns stand higher than the blades.
  float above = abs(gCameraPosition.y+ray.y-ground);
  if (above > 1.3) return 0;
  float rice = smoothstep(.35,.75,txChart.SampleLevel(samLinear,uv,0).g);
  if (rice <= 0) return 0;
  float away = length(ray);
  float3 light = 1.5*gLight*gWhiteRefPoint;
  float wet = txWet.SampleLevel(samLinear,uv,0).r*rice;
  if (wet > .02) {
    // Water stands around the blades and up to .45 m on buffaloes, stooks and hut posts (the height chart has steps
    // of .4 m). Above that only level ground is wet. Beyond 120 m the depth buffer is too coarse for a slope.
    if (above > .45 && (away < 120 || above > .8) && (above > .8 || abs(facing.y) < .97)) return 0;
    float3 dir = ray/away;
    float2 slope = (soft(world*2.1+gGust*.12)-.5)*.05*(.3+gWind)/(1+away*.02);
    float mirror = .30+.70*pow(1-saturate(-dir.y+slope.x),3.2);
    float3 sky = lerp(float3(.74,.86,.88),float3(.34,.58,.76),saturate(-dir.y*2.2));
    float rows = smoothstep(.60,.86,soft(float2(dot(world,float2(.83,.56))*3.6,dot(world,float2(-.56,.83))*1.1)));
    float3 colour = lerp(float3(.10,.115,.075),sky,saturate(mirror));
    colour = lerp(colour,float3(.21,.37,.10),rows*.75*saturate(1.2-away/70)+.24*saturate(away/70));
    return float4(colour*light*wet,wet);
  }
  float2 down = float2(dot(world,float2(.83,.56)),dot(world,float2(-.56,.83)));
  float front = down.x-gGust+7*soft(down/float2(31,19));
  float wave = soft(float2(front/7.5,down.y/23))*.65+.35*soft(float2(front/2.6,down.y/9));
  float strength = rice*gWind*saturate(1-length(ray)/900);
  float crest = smoothstep(.52,.80,wave)*strength, trough = smoothstep(.50,.24,wave)*strength;
  float3 sheen = float3(.80,.90,.42)*light;
  return float4(sheen*crest*.20,crest*.20+trough*.24);
}
]]
local bounds = vec4(data.bounds[1], data.bounds[2], data.bounds[3], data.bounds[4])
local chart = {txChart=io.relative('map2lap_halong.png'), txWet=io.relative('map2lap_halong_fields.png')}

-- The bay's own haze: pale and low over the water, so each row of towers stands lighter behind the last. It thickens in
-- the quiet parts of the song and lifts in the loud ones.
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
  float3 colour = lerp(float3(.70,.80,.85),float3(.98,.92,.80),.55*sun);
  veil = min(veil,.90);
  return float4(1.75*colour*gLight*gWhiteRefPoint*veil,veil);
}
]]
local sea
local veil = {blendMode=render.BlendMode.BlendPremultiplied, depthMode=render.DepthMode.Off, async=true,
  values={gSea=data.sea,gDepth=70,gThick=.0004,gSun=vec3(0,1,0),gLight=1}, shader=haze}
local field = {blendMode=render.BlendMode.BlendPremultiplied, depthMode=render.DepthMode.Off, async=true, textures=chart,
  values={gHeights=vec2(data.heights[1],data.heights[2]),gGust=0,gWind=0,gLight=1,gBounds=bounds}, shader=fields}

function script.draw3D()
  if sea == nil then
    local mesh = ac.findMeshes('nocol_halong_sea?')
    sea = #mesh > 0 and {mesh=mesh, transform='original', async=true, textures=chart, shader=surface,
      values={gTime=0,gSun=vec3(0,1,0),gLight=1,gWind=.5,gBounds=bounds}} or false
  end
  local sun = ac.getSkyFeatureDirection(ac.SkyFeature.Sun)
  local light = .03+.97*math.min(1,math.max(0,(sun.y+.085)/.31))*(1-.5*math.min(1,sim.rainIntensity*3))
  if sea then
    local v = sea.values
    v.gSun:set(sun)
    v.gLight, v.gTime, v.gWind = light, time, wind
    render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
    render.setBlendMode(render.BlendMode.AlphaBlend)
    render.setCullMode(render.CullMode.None)
    render.mesh(sea)
  end
  local v = field.values
  v.gGust, v.gLight, v.gWind = gust, light, math.max(0, math.min(1, (wind-.12)/.7))
  render.fullscreenPass(field)
  v = veil.values
  v.gSun:set(sun)
  v.gLight, v.gThick = light, .00052-.00022*wind
  render.fullscreenPass(veil)
  if windows then windows.draw() end
end
