-- The towns on the plain below the pass by night: warm points of light, denser along streets and around town centres,
-- drawn on a level far below the road behind everything opaque. The terrain's open sectors look down on them.
local sim = ac.getSim()
local shader = [[
float hash(float2 p) {
  p = frac(p*float2(.1031,.1030));
  p += dot(p, p.yx+33.33);
  return frac((p.x+p.y)*p.x*43.7585);
}
float noise(float2 p) {
  float2 i = floor(p), f = frac(p);
  f = f*f*(3-2*f);
  return lerp(lerp(hash(i),hash(i+float2(1,0)),f.x), lerp(hash(i+float2(0,1)),hash(i+1),f.x), f.y);
}
// One lamp per cell, no smaller than about a pixel, so that it dims with distance instead of flickering.
float lamps(float2 at, float cell, float dist, float density, float slant, out float tint) {
  float2 id = floor(at/cell), local = frac(at/cell);
  float roll = hash(id+17);
  tint = hash(id+71);
  float2 foot = .25+.5*float2(hash(id+3), hash(id+9));
  float width = max(2.2, dist*.0011);
  float2 off = (local-foot)*cell;
  float size = 2.2*2.2/(width*width);
  return step(roll, density)*size*exp(-dot(off,off)/(width*width));
}
float4 main(PS_IN pin) {
  float3 dir = normalize(pin.PosC);
  if (dir.y > -.004) discard;
  float dist = gDrop/-dir.y;
  float2 at = gEye + dir.xz*dist;
  float town = smoothstep(.40,.72, noise(at/2300)*.75+noise(at/700)*.25);
  float2 grid = abs(frac(at/float2(310,240))-.5);
  float street = smoothstep(.06,0,min(grid.x,grid.y));
  float tint, tint2;
  float light = lamps(at, 34, dist, .10+.55*town, -dir.y, tint)*(.25+town) + 1.6*lamps(at+900, 46, dist, street*(.15+.8*town), -dir.y, tint2);
  float3 colour = lerp(float3(1,.56,.22), tint > .82 ? float3(.7,.9,1) : float3(1,.82,.55), step(.45,tint));
  // Beyond a few kilometres single lamps merge into a glow under the haze.
  float haze = exp(-dist/11000);
  float3 glow = float3(1,.6,.3)*(.02+town)*.06*(.55+.45*noise(at/float2(160,90)))*smoothstep(1500,7000,dist);
  float seam = smoothstep(.004,.02,-dir.y);
  return float4((colour*light*8*haze + glow*haze)*gNight*seam*gWhiteRefPoint, 1);
}]]
local values = {gNight=0,gDrop=300,gEye=vec2()}
local draw = {p1=vec3(),p2=vec3(),p3=vec3(),p4=vec3(),shader=shader,values=values,textures={}}
-- The plain lies this far below the start. A pass can climb 900 m: from there the towns between the ridges and the
-- horizon would be 20 km away and drown in haze, so the plain never drops further than DEEPEST below the camera.
local BELOW, DEEPEST, FAR = 200, 300, 11000
local level

function script.draw3D()
  local p = sim.cameraPosition
  level = level or p.y-BELOW
  local sun = ac.getSkyFeatureDirection(ac.SkyFeature.Sun)
  local night = math.max(0,math.min(1,(.02-sun.y)/.14))
  if night <= 0 then return end
  values.gNight = night*(1-.8*math.min(1,sim.rainIntensity*3))
  values.gDrop = math.max(60,math.min(DEEPEST,p.y-level))
  values.gEye:set(p.x,p.z)
  render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
  render.setBlendMode(render.BlendMode.BlendAdd)
  render.setCullMode(render.CullMode.None)
  -- Four upright quads around the camera from the horizon down. Their depth is beyond the last mountain.
  for k = 0,3 do
    local c,s = math.cos(k*math.pi/2),math.sin(k*math.pi/2)
    local ax,az,bx,bz = FAR*(c-s),FAR*(s+c),FAR*(c+s),FAR*(s-c)
    draw.p1:set(p.x+ax,p.y,p.z+az)
    draw.p2:set(p.x+bx,p.y,p.z+bz)
    draw.p3:set(p.x+bx,p.y-FAR,p.z+bz)
    draw.p4:set(p.x+ax,p.y-FAR,p.z+az)
    render.shaderedQuad(draw)
  end
end
