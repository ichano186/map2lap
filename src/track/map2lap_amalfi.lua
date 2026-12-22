-- Amalfi: villages, boats and rocks around the camera, the deep blue sea with the path of the low sun, and the warm haze.
-- The swell and the haze follow the song: calm water in quiet passages, wind lanes and glitter in loud ones.
local data = JSON.parse(io.load(io.relative('map2lap_amalfi.json')))
local TOWER = {needle=true, dome=true, wall=true, stack=true, table=true, fin=true, islet=true, arch=true, tunnel=true}
local RANGE = {casa=1700, hotel=2100, church=2300, tower=2300, garage=1100, timing=1500, yacht=1900, ferry=2300, gozzo=700, runabout=800,
  buoys=600, macera=900, luminaria=1000, garland=620, lido=1100, pier=1100, terrazza=560, stairs=420, stand=460, cinquecento=430,
  ape=430, bus=700, vespa=330, lamp=480, mirror=420, shrine=430, milestone=260, bench=300, tunnellamp=420}
local HULL = {yacht={.14,.040,5.6}, gozzo={.10,.070,2.9}, runabout={.10,.060,2.6}, ferry={.10,.014,7.4}, buoys={.05,.010,3.7}}
-- Bulbs by night. A house has five to ten windows, so a third of all rooms are lit.
local coast = require(package.relative('map2lap_coast'))('amalfi', data,
  {skyline=TOWER, range=RANGE, hull=HULL, glow={2.1, 1.6, 1.0}, rooms=100})
script.update, script.frameBegin = coast.update, coast.frameBegin

-- The water. The chart holds the depth: turquoise over the pebbles, then within a few metres the blue of the open gulf.
-- From a road high above, the sun lies on it as a broad field of sparks, not as one mirror image.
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
  float h = 1.1*swell(p*.055+float2(.04,.03)*t);
  h += .60*swell(p*.19+float2(-.09,.13)*t+h);
  h += .32*swell(p*.70+float2(.30,-.19)*t+h)/(1+2*footprint);
  h += .16*swell(p*2.3+float2(-.6,.8)*t)/(1+9*footprint);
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
  float e = .25+footprint*.6;
  float h = height(world,t,footprint);
  float2 slope = float2(height(world+float2(e,0),t,footprint)-h, height(world+float2(0,e),t,footprint)-h)/e;
  slope *= (.13+.20*gWind)/(1+.30*footprint);
  float3 n = normalize(float3(-slope.x,1,-slope.y));
  float fresnel = .02+.98*pow(1-saturate(dot(-ray,n)),5);
  float3 deep = float3(.006,.068,.165), mid = float3(.010,.205,.300), shallow = float3(.120,.520,.500);
  float3 body = lerp(shallow,mid,smoothstep(.2,3.4,depth));
  body = lerp(body,deep,smoothstep(2.8,10.5,depth));
  // Seagrass on the bed darkens the shallows in patches. Wind lanes streak the open water.
  body *= 1-.42*smoothstep(.52,.70,swell(world*.045))*smoothstep(.8,3,depth)*(1-smoothstep(6,11,depth));
  body *= .84+.34*swell(world*float2(.006,.017)+float2(.010,.005)*t);
  float3 back = reflect(ray,n);
  float low = pow(saturate(dot(normalize(back.xz+1e-4),normalize(gSun.xz+1e-4))),3)*saturate(1-gSun.y*1.4);
  float3 sky = lerp(float3(.46,.62,.76),float3(.22,.42,.68),saturate(back.y*1.9));
  sky = lerp(sky,float3(1.05,.76,.48),.55*low*saturate(1-back.y*1.6));
  float2 mirror = (world+ray.xz/max(.05,length(ray.xz))*26+slope*60-gBounds.xy)/(gBounds.zw-gBounds.xy);
  float rockface = inside > 0 ? txChart.SampleLevel(samLinear,mirror,0).b : 0;
  sky = lerp(sky,float3(.150,.130,.095),.80*smoothstep(.12,.72,rockface));
  float3 colour = lerp(body,sky,saturate(fresnel*.85));
  // Sparks: facets of a finer sea than the slope above can show, each flashing for a moment.
  // Seen from afar they run together, so the sheen below takes over.
  float cell = clamp(footprint*1.3,.35,1.6);
  float2 grain = floor(world/cell);
  float flash = hash2(grain+floor(t*7+hash2(grain)*9)*.37);
  float3 facet = normalize(float3(-slope.x*2.4+(flash-.5)*.34,1,-slope.y*2.4+(hash2(grain.yx+flash)-.5)*.34));
  float spark = pow(saturate(dot(reflect(ray,facet),gSun)),340);
  float sheen = pow(saturate(dot(reflect(ray,normalize(float3(-slope.x*1.5,1,-slope.y*1.5))),gSun)),26);
  colour += float3(1,.80,.52)*(spark*5.0*saturate(1.6-footprint*.7)+sheen*.55)*saturate(gSun.y*9)*(1-.9*smoothstep(.2,.7,rockface));
  float wash = depth+.34*sin(world.x*.27+world.y*.21+t*.8)+.5*(swell(world*.7+t*.4)-.5);
  float foam = (1-smoothstep(.05,.75,wash))/(1+.25*footprint)*smoothstep(.40,.76,swell(world*2.1+t*.5)*.6+.5*swell(world*.6-t*.3));
  // A few whitecaps when the song blows.
  foam = max(foam,smoothstep(.80,.90,swell(world*float2(.23,.61)+float2(.5,.2)*t))*smoothstep(.62,.95,gWind)*smoothstep(4,9,depth)*.6);
  colour = lerp(colour,float3(.95,.93,.86),foam*.85);
  float alpha = saturate(.40+depth*.28+fresnel);
  return pin.ApplyFog(float4(1.65*colour*gLight*gWhiteRefPoint,alpha));
}
]]
local bounds = vec4(data.bounds[1], data.bounds[2], data.bounds[3], data.bounds[4])
local chart = {txChart=io.relative('map2lap_amalfi.png')}

-- Haze over the water, golden towards the sun, so that each headland stands lighter behind the last.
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
  float3 colour = lerp(float3(.50,.66,.82),float3(1.10,.80,.50),.8*sun);
  veil = min(veil,.90);
  return float4(1.75*colour*gLight*gWhiteRefPoint*veil,veil);
}
]]
local sea
local veil = {blendMode=render.BlendMode.BlendPremultiplied, depthMode=render.DepthMode.Off, async=true,
  values={gSea=data.sea,gDepth=95,gThick=.0003,gSun=vec3(0,1,0),gLight=1}, shader=haze}

function script.draw3D()
  if sea == nil then
    local mesh = ac.findMeshes('nocol_amalfi_sea?')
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
  local v = veil.values
  v.gSun:set(sun)
  v.gLight, v.gThick = light, .00026-.00010*wind
  render.fullscreenPass(veil)
  if coast.windows then coast.windows.draw() end
end
