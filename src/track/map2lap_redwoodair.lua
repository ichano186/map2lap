-- Morning mist and sunbeams under the redwoods. A full-screen pass marches from the camera to the scene's depth. It
-- gathers mist, which lies on the forest floor and fills the valleys, and light where the sun finds a gap in the crowns.
-- The gaps are a noise on a plane at crown height, looked up along the sun's direction, so each beam stands still in the
-- world while the car drives through it. The song's energy thins the mist and lights the beams, never on single beats.
local shader = [[
static const int STEPS = 44;
float field(float2 p) {
  return txNoise.SampleLevel(samLinear, p/32, 0).x;
}
// Light through the crowns: gaps of a few metres inside larger openings.
float gaps(float2 p) {
  float wide = field(p/19), fine = field(p/5.3+7.3);
  return smoothstep(.55, .70, wide*.62+fine*.48);
}
float4 main(PS_IN pin) {
  float depth = pin.GetDepth();
  float4 at = mul(float4(pin.Tex, depth, 1), gTexToCamera);
  float3 ray = at.xyz/at.w;
  float dist = length(ray);
  float3 dir = ray/dist;
  float far = min(depth >= 1 ? 1e4 : dist, gReach);
  float3 sun = -gLightDirection;
  float up = max(sun.y, .16);
  float jitter = frac(52.9829189*frac(dot(pin.PosH.xy, float2(.06711056, .00583715))));
  float through = 1, beams = 0, veil = 0;
  float last = 0;
  [loop]
  for (int i = 0; i < STEPS; i++) {
    float t = far*pow((i+.35+.65*jitter)/STEPS, 1.7);
    float next = far*pow((i+1.)/STEPS, 1.7);
    float3 p = gCameraPosition+dir*t;
    float height = p.y-gFloor;
    float drift = field(p.xz/46+gWind)+.5*field(p.xz/17-gWind*1.7);
    float mist = gMist*(.35+1.3*smoothstep(.35, 1.05, drift))*exp(-max(height, -30)/gDepth);
    float haze = gHaze*exp(-max(height, 0)/70);
    float span = next-last;
    // The first metres stay clear, so that neither the road ahead nor the pit boxes look smoky.
    float loss = (1-exp(-(mist+haze)*span))*smoothstep(6, 45, t);
    float2 crown = p.xz+sun.xz/up*(46-height);
    float lit = height < 46 ? gaps(crown) : 1;
    beams += through*loss*lit;
    veil += through*loss;
    through *= 1-loss;
    last = next;
  }
  // Drops throw most of the light forward, towards someone who looks into the sun.
  float c = dot(dir, sun);
  float phase = .34+1.5*pow(saturate(.5+.5*c), 5);
  // Shaded mist takes the sky's blue, the beams the low sun's gold.
  float3 shade = gAmbientColor*float3(.80,.98,1.16)*gShade;
  float3 light = gLightColor*float3(1.08,1.,.86)*gBeam*phase;
  // The veil hides what lies behind it. The beams only add light.
  float3 colour = shade*veil*gVeil+light*beams;
  return float4(colour, (1-through)*gVeil);
}]]
local sim = ac.getSim()
local values = {gFloor=0, gReach=320, gMist=.004, gHaze=.001, gDepth=9, gWind=vec2(), gBeam=1, gShade=.62, gVeil=.25}
local pass = {blendMode=render.BlendMode.BlendPremultiplied, depthMode=render.DepthMode.Off, async=true,
  textures={txNoise='dynamic::noise'}, values=values, shader=shader}

-- The song clock and energy, as the lava reads them, including Shuffle.
local clock = ac.connect({ac.StructItem.key('M2LCanyonSongTime2'),
  position=ac.StructItem.float(), song=ac.StructItem.float(), upcoming=ac.StructItem.float(), active=ac.StructItem.boolean()}, false, ac.SharedNamespace.TrackScript)
local original = (JSON.parse(io.load(io.relative('map2lap_redwoodair.json')) or '{}') or {}).music
local music, song = original, 0

local function sample(list, dt, t)
  if not list or #list == 0 or not dt or dt <= 0 then return .5 end
  local at = math.max(0,t)/dt
  local i = math.min(#list, 1+math.floor(at))
  return math.lerp(list[i], list[math.min(#list,i+1)], at%1)
end

local function songEnergy()
  if (clock.song or 0) ~= song then
    song, music = clock.song, original
    if song > 0 then music = JSON.parse(io.load(io.relative('map2lap_shuffle/'..song..'.json')) or '{}') end
  end
  if not clock.active or not music then return .5 end
  return math.max(0, math.min(1, sample(music.energy, music.energy_dt or music.window_dt, clock.position)))
end

local energy, floor, wind = .5, nil, 0
function script.update(dt)
  -- About three seconds from thick to thin, a musical phrase rather than a beat.
  energy = math.lerp(energy, songEnergy(), 1-math.exp(-dt/3))
  wind = wind+dt*.004
end

function script.draw3D()
  local car, camera = ac.getCar(math.max(0,sim.focusedCar)), sim.cameraPosition
  -- The mist lies at the height of the road under the car. A camera far from it takes its own.
  local target = camera.y-1.2
  if car and (car.position.x-camera.x)^2+(car.position.z-camera.z)^2 < 200^2 then target = car.position.y end
  if not floor or math.abs(floor-target) > 25 then floor = target end
  floor = math.lerp(floor, target, .06)
  local quiet = 1-energy
  -- By midday the sun has dried the wood. Rain and fog of the weather itself stay as they are.
  local hour = sim.timeHours+sim.timeMinutes/60
  local morning = 1-.65*math.min(1,math.max(0,(hour-10)/2.5))*math.min(1,math.max(0,(20-hour)/2))
  values.gFloor = floor
  -- Thin enough that sky, bark and leaves keep their colours. Only faint beams between the trunks remain.
  values.gMist = morning*(.0005+.0020*quiet*quiet)
  values.gHaze = morning*.00010
  values.gDepth = 5+6*quiet
  values.gBeam = 1.5+1.3*energy
  values.gWind:set(wind,wind*.6)
  render.fullscreenPass(pass)
end
