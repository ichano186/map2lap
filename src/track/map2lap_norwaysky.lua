-- Norway's air and water: the long blue twilight with its stars and northern lights, the haze between the mountains and
-- the fjord that mirrors them. The northern lights follow the song: a faint arc in quiet passages, tall bright curtains
-- in loud ones. They ease over seconds and never jump on a beat. By day AC's own sky shows.
local data = JSON.parse(io.load(io.relative('map2lap_norwaysky.json')))
local sim = ac.getSim()

-- Shared by the sky and its mirror image in the water, so that both always agree.
local heavens = [[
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
// The clear sky: gDusk 1 while the last light glows over the horizon, 0 in the polar night.
float3 twilight(float3 dir) {
  float up = saturate(dir.y);
  float2 flat = dir.xz/max(.001,length(dir.xz)), sun = gSun.xz/max(.001,length(gSun.xz));
  float toward = .5+.5*dot(flat,sun);
  float3 high = lerp(float3(.006,.012,.034),float3(.022,.060,.150),gDusk);
  float3 mid = lerp(float3(.012,.028,.062),float3(.075,.165,.300),gDusk);
  float3 low = lerp(float3(.020,.042,.080),lerp(float3(.200,.245,.370),float3(.640,.360,.215),pow(toward,3)),gDusk);
  float3 colour = lerp(mid,high,smoothstep(.10,.75,up));
  colour = lerp(low,colour,smoothstep(0,.02+.24*lerp(1,pow(toward,2),.5),up));
  // Opposite the sun lies the pink belt of Venus above the earth's shadow.
  colour += gDusk*float3(.090,.034,.060)*pow(1-toward,2)*exp(-pow((up-.13)/.07,2));
  return colour;
}
// Curtains between 95 and 250 km, seen as layers of a warped ridge. steps trades detail for speed.
float3 aurora(float3 dir, int steps, float jitter) {
  if (dir.y < .035) return 0;
  float3 sum = 0;
  float2 north = float2(gNorth.x,gNorth.y);
  [loop]
  for (int i = 0; i < steps; i++) {
    float t = (i+jitter)/steps;
    float high = 1+1.15*gTall*t;
    float2 p = dir.xz/(dir.y+.10)*high;
    // Along and across the arc, which spans from west to east.
    float2 q = float2(dot(p,float2(-north.y,north.x)),dot(p,north));
    float bend = 1.5*soft(q*float2(.33,.10)+float2(gFlow*.55,0))+.55*soft(q*float2(1.1,.35)-float2(gFlow*.9,3.1));
    float3 glow = 0;
    float across = q.y*.62+bend;
    float cell = frac(across)-.5;
    float number = floor(across);
    // Each fold is a sheet with a sharp near edge that fades to the other side.
    float sheet = exp(-pow(cell/.055,2))+.45*exp(-abs(cell+.02)*9)*step(cell,.03);
    float ray = .45+.75*soft(float2(q.x*7+number*17+gFlow*2.2,number))*soft(float2(q.x*1.9-gFlow*1.3,number+5));
    float patchy = smoothstep(.30-.16*gShow,.78-.16*gShow,soft(float2(q.x*.42+gFlow*.35,number*1.7+9)));
    // The lower hem is the brightest, the upper end thins out.
    float body = smoothstep(0,.05,t)*exp(-3.1*t);
    float3 tone = lerp(float3(.10,.95,.42),float3(.10,.62,.66),smoothstep(.12,.42,t));
    tone = lerp(tone,float3(.52,.16,.66),smoothstep(.38,.85,t));
    glow = tone*sheet*ray*patchy*body*step(-.5,number)*step(number,3.5);
    sum += glow;
  }
  float horizon = smoothstep(.035,.17,dir.y)*(1-.35*smoothstep(.75,1,dir.y));
  return sum/steps*7.5*horizon;
}
]]

local skyShader = heavens..[[
float4 main(PS_IN pin) {
  float3 dir = normalize(pin.PosC);
  float3 colour = twilight(dir);
  float jitter = frac(52.9829189*frac(dot(pin.PosH.xy,float2(.06711056,.00583715))));
  float3 lights = gShow > .01 ? aurora(dir,18,.25+.5*jitter)*gShow : 0;
  // Stars keep their size on the screen: cells of a third of a degree on the faces of a cube.
  float3 a = abs(dir);
  float2 face = a.x > a.y && a.x > a.z ? dir.yz/dir.x : a.y > a.z ? dir.xz/dir.y : dir.xy/dir.z;
  float2 cell = floor(face*150), spot = frac(face*150)-.5;
  float seed = hash2(cell+(a.y > max(a.x,a.z) ? 311 : a.x > a.z ? 97 : 0));
  float2 off = float2(frac(seed*91.7),frac(seed*47.3))-.5;
  float star = step(.955,seed)*exp(-dot(spot-.6*off,spot-.6*off)*70)*pow(frac(seed*613.1),3)*1.5;
  colour += star*(1-.75*gDusk)*smoothstep(.02,.25,dir.y)*float3(.85,.93,1.1);
  colour += lights;
  return float4(colour*gWhiteRefPoint,gNight);
}
]]

local hazeShader = heavens..[[
float4 main(PS_IN pin) {
  float depth = pin.GetDepth();
  if (depth >= 1) return 0;
  float4 at = mul(float4(pin.Tex,depth,1),gTexToCamera);
  float3 ray = at.xyz/at.w;
  float away = length(ray);
  float3 dir = ray/away;
  float base = max(gCameraPosition.y-gSea,0);
  // Exact thickness of an exponential layer along the ray. The first metres stay clear.
  float k = dir.y/gDeep;
  float path = exp(-base/gDeep)*(abs(k*away) < 1e-3 ? away : (1-exp(-min(k*away,60)))/k);
  float veil = min(.80,1-exp(-max(0,path-120)*gThick));
  float3 colour = lerp(gDay*float3(.72,.80,.90),.55*twilight(normalize(float3(dir.x,.14,dir.z))),gNight);
  return float4(colour*gWhiteRefPoint*veil,veil);
}
]]

local seaShader = heavens..[[
float height(float2 p, float t, float footprint) {
  float h = 1.1*soft(p*.07+float2(.05,.03)*t);
  h += .55*soft(p*.27+float2(-.10,.17)*t+h);
  h += .26*soft(p*.95+float2(.33,-.21)*t+h)/(1+2*footprint);
  h += .12*soft(p*2.9+float2(-.7,.9)*t)/(1+9*footprint);
  return h;
}
float4 main(PS_IN pin) {
  // A lake lies higher than the road below it. Nobody looks at its surface from underneath.
  clip(-pin.PosC.y);
  float2 world = (pin.PosC+gCameraPosition).xz;
  float2 uv = (world-gBounds.xy)/(gBounds.zw-gBounds.xy);
  float inside = all(uv > .002 && uv < .998);
  float2 chart = txChart.SampleLevel(samLinear,uv,0).rg;
  float depth = inside > 0 ? chart.r*gFathoms : gFathoms;
  float calm = inside > 0 ? chart.g : 0;
  float away = length(pin.PosC);
  float3 ray = pin.PosC/away;
  float footprint = away*.0011/max(.06,abs(ray.y));
  float e = .22+footprint*.6;
  float h = height(world,gTime,footprint);
  float2 slope = float2(height(world+float2(e,0),gTime,footprint)-h, height(world+float2(0,e),gTime,footprint)-h)/e;
  slope *= (.055+.15*gWind)*(1-.6*calm)/(1+.35*footprint);
  float3 n = normalize(float3(-slope.x,1,-slope.y));
  float fresnel = .02+.98*pow(1-saturate(dot(-ray,n)),5);
  float3 back = reflect(ray,n);
  back.y = abs(back.y)+.01;
  back = normalize(back);
  // By day AC's light, after sunset the drawn sky.
  float3 mirror = lerp(gDay*lerp(float3(.70,.80,.88),float3(.26,.46,.68),saturate(back.y*1.7)),twilight(back),gNight);
  if (gShow > .01) mirror += aurora(back,7,.5)*gShow*gNight*.9;
  // Mountains stand around the fjord: a flat look meets their dark walls, not the horizon.
  mirror *= lerp(1,.62,exp(-back.y*7)*inside);
  float3 deep = float3(.008,.034,.046), shallow = float3(.050,.150,.150);
  float bright = lerp(gDay,.10+.32*gDusk,gNight);
  float3 body = lerp(shallow,deep,smoothstep(.2,5.,depth))*bright*(.85+.3*soft(world*.013+gTime*.01));
  float3 colour = lerp(body,mirror,saturate(fresnel*.92+.03));
  float wash = depth+.25*sin(world.x*.31+world.y*.23+gTime*.8)+.5*(soft(world*.7+gTime*.35)-.5);
  float foam = (1-smoothstep(.05,.55,wash))/(1+.35*footprint)*smoothstep(.42,.78,soft(world*2.1+gTime*.4)*.6+.5*soft(world*.6-gTime*.25));
  colour = lerp(colour,float3(.80,.88,.95)*(bright+.02),foam*.7*(1-.7*calm));
  float veil = min(.80,1-exp(-max(0,away-120)*gThick));
  float3 air = lerp(gDay*float3(.72,.80,.90),.55*twilight(normalize(float3(ray.x,.14,ray.z))),gNight);
  colour = lerp(colour,air,veil);
  return float4(colour*gWhiteRefPoint,saturate(.55+depth*.35+fresnel+veil));
}
]]

local function shared(extra)
  local values = {gSun=vec3(0,-.1,1),gNorth=vec2(0,-1),gDusk=1,gNight=0,gDay=1,gShow=0,gTall=1,gFlow=0}
  for name, value in pairs(extra or {}) do values[name] = value end
  return values
end
local sky = {p1=vec3(),p2=vec3(),p3=vec3(),p4=vec3(),values=shared(),shader=skyShader}
local haze = {blendMode=render.BlendMode.BlendPremultiplied,depthMode=render.DepthMode.Off,async=true,
  values=shared({gSea=data.sea,gDeep=240,gThick=.0002}),shader=hazeShader}
local bounds = vec4(data.bounds[1],data.bounds[2],data.bounds[3],data.bounds[4])
-- Snow gives the last light back, so a winter dusk is brighter than AC draws it: the picture so far is multiplied, a little
-- more in blue. (dynamic::hdr and dynamic::screen hold the last frame, which would feed back on itself.)
local lift = {blendMode=render.BlendMode.BlendMultiply,depthMode=render.DepthMode.Off,async=true,values={gLift=vec3(1,1,1),gSun=vec3(0,0,1),gGlare=0},shader=[[
float4 main(PS_IN pin) {
  float depth = pin.GetDepth();
  if (depth >= 1) return 1;
  // AC's own fog turns the mountains below a setting sun into one flat red pane. They stay dark and blue instead.
  float4 at = mul(float4(pin.Tex,depth,1),gTexToCamera);
  float3 ray = at.xyz/at.w;
  float away = length(ray);
  float toward = saturate(dot(ray.xz/max(.01,length(ray.xz)),gSun.xz/max(.01,length(gSun.xz))));
  float glare = gGlare*pow(toward,3)*smoothstep(150,1100,away);
  return float4(gLift*lerp(1,float3(.34,.46,.62),glare),1);
}]]}
local sea

-- Six quads of a cube around the camera, beyond the last mountain of the terrain. AC cuts off what lies more than some
-- 17 km away, and a corner of the cube lies 1.73 times as far as its faces.
local FAR = 9500
local faces = {}
for axis = 1,3 do
  for _,side in ipairs({-FAR,FAR}) do
    local a,b = axis%3+1,(axis+1)%3+1
    local function corner(u,v)
      local c = {}
      c[axis],c[a],c[b] = side,u*FAR,v*FAR
      return c
    end
    faces[#faces+1] = {corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)}
  end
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

local function smooth(t)
  t = math.max(0,math.min(1,t))
  return t*t*(3-2*t)
end

local energy, time, flow = .5, 0, 0
function script.update(dt)
  -- About four seconds from an arc to full curtains: a musical phrase, never a beat.
  energy = math.lerp(energy, songEnergy(), 1-math.exp(-(dt or 0)/4))
end

function script.frameBegin(dt, gameDT)
  time = time+(gameDT or 0)
  flow = flow+(gameDT or 0)*(.012+.030*energy)
end

local turned
local function light(values)
  local sun = ac.getSkyFeatureDirection(ac.SkyFeature.Sun)
  local cloud = math.max(0,1-3*sim.rainIntensity)
  values.gSun:set(sun)
  -- The drawn sky takes over while the sun sinks from three degrees above to one degree below the horizon.
  values.gNight = (1-smooth((sun.y+.02)/.075))*cloud
  -- The glow over the horizon is gone when the sun stands fourteen degrees below it.
  values.gDusk = smooth((sun.y+.25)/.24)
  values.gDay = .03+.97*smooth((sun.y+.09)/.3)*(1-.5*math.min(1,sim.rainIntensity*3))
  values.gShow = (.16+.84*energy)*smooth((.02-sun.y)/.09)*cloud
  values.gTall = .45+.75*energy
  values.gFlow = flow
  -- The arc stands opposite the last light when the session starts, as in the far north in December.
  if not turned then
    local n = math.max(1e-3,math.sqrt(sun.x*sun.x+sun.z*sun.z))
    turned = {-sun.x/n,-sun.z/n}
  end
  values.gNorth:set(turned[1],turned[2])
end

function script.draw3D()
  if sea == nil then
    local mesh = ac.findMeshes('nocol_norway_water?')
    sea = #mesh > 0 and {mesh=mesh, transform='original', async=true, textures={txChart=io.relative('map2lap_norway.png')}, shader=seaShader,
      values=shared({gTime=0,gWind=.5,gThick=.0002,gFathoms=data.fathoms,gBounds=bounds})} or false
  end
  light(sky.values)
  local night = sky.values.gNight
  -- Deep valleys lose the sun long before it sets, so this starts a little ahead of the drawn sky.
  local dim = 1-smooth((sky.values.gSun.y+.01)/.13)
  if dim > 0 then
    -- The darker the evening gets, the more of it: the mountains stay readable beside the road.
    local more = dim*(3.4+2.6*(1-sky.values.gDusk))
    lift.values.gLift:set(1+more,1+1.08*more,1+1.28*more)
    lift.values.gSun:set(sky.values.gSun)
    lift.values.gGlare = dim*sky.values.gDusk*smooth((sky.values.gSun.y+.07)/.05)
    render.fullscreenPass(lift)
  end
  local p = sim.cameraPosition
  if night > 0 then
    render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
    render.setBlendMode(render.BlendMode.AlphaBlend)
    render.setCullMode(render.CullMode.None)
    for _,f in ipairs(faces) do
      for k = 1,4 do sky['p'..k]:set(p.x+f[k][1],p.y+f[k][2],p.z+f[k][3]) end
      render.shaderedQuad(sky)
    end
  end
  light(haze.values)
  -- Clearest when the song is loud.
  haze.values.gThick = .00026-.00010*energy
  render.fullscreenPass(haze)
  if sea then
    local v = sea.values
    light(v)
    v.gTime, v.gWind, v.gThick = time, energy, haze.values.gThick
    render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
    render.setBlendMode(render.BlendMode.AlphaBlend)
    render.setCullMode(render.CullMode.None)
    render.mesh(sea)
  end
end
