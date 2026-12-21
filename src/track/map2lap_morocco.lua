-- Load each building from one shared library. Keep the high skyline visible before the souk comes into view.
local rows = JSON.parse(io.load(io.relative('map2lap_morocco.json')))
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()
local visible, pending = {}, {}
local windows = io.fileExists and io.fileExists(io.relative('map2lap_rooms.json'))
  and require(package.relative('map2lap_rooms'))(rows,visible,false)
-- At 300 km/h even the smallest stones have six seconds of lead time.
-- Spread the larger crowns and roadside signs over the approach to a bend.
local ranges = {mosque=2300, kasbah=2000, boat=680, rugs=270, spices=270, produce=270, ceramics=270,
  flowers=320, agave=320, fountain=380, waystone=820, turnleft=1000, turnright=1000,
  aloe=580, shingle=520, oleander=750, broom=750}
local function show(id)
  local row = rows[id]
  local holder = root:createNode('M2L_MOROCCO_'..id,false)
  local frame = holder:getTransformationRaw()
  frame.position:set(row[2],row[3],row[4])
  frame.side:set(row[5],row[6],row[7])
  frame.up:set(row[8],row[9],row[10])
  frame.look:set(row[11],row[12],row[13])
  local model = holder:loadKN5({filename='map2lap_morocco.kn5', filter='nocol_morocco_'..row[1]..'_?'})
  visible[id] = {node=holder, frame=frame, model=assert(model)}
end

local x,y,z
function script.update()
  local p = sim.cameraPosition
  if not x or (x-p.x)^2+(y-p.y)^2+(z-p.z)^2 > 4^2 then
    x,y,z = p.x,p.y,p.z
    pending = {}
    for id,row in ipairs(rows) do
      local distance = (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
      local range = ranges[row[1]] or 920
      local item = visible[id]
      if item then
        if distance > (range+75)^2 then
          item.model:dispose()
          item.node:dispose()
          visible[id] = nil
        end
      elseif distance < range^2 then
        pending[#pending+1] = {id=id, d=distance}
      end
    end
    table.sort(pending, function(a,b) return a.d>b.d end)
  end
  -- Fill the foreground immediately after a teleport, then spread distant quarters over several frames.
  local loading = #pending>0
  for i=1,#pending do
    if i>10 and pending[#pending].d>100^2 then break end
    show(table.remove(pending).id)
  end
  if windows then windows.update(p,loading and #pending==0) end
end

-- Keep CSP's sea material as a base. Add the changing surface and surf in the same local
-- metres as the carved inlet, with the time of the simulation (including pauses).
local sea, clock = nil, 0
local surf = [[
float hash2(float2 p) {
  float3 q = frac(p.xyx*float3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return frac((q.x+q.y)*q.z);
}
float swell(float2 p) {
  float2 i=floor(p), f=frac(p);
  f=f*f*(3-2*f);
  return lerp(lerp(hash2(i),hash2(i+float2(1,0)),f.x),
              lerp(hash2(i+float2(0,1)),hash2(i+1),f.x),f.y);
}
float4 main(PS_IN pin) {
  float2 p = pin.Tex*12;
  float2 world = (pin.PosC+gCameraPosition).xz;
  float offshore = max(p.y,0)*gOpen;
  float radius = length(float2(p.x/(345+.65*offshore),(p.y-offshore)/215));
  float beach = radius + .033*sin(world.x/47) + .025*cos(world.y/28);
  float depth = max(0,(.88-beach)*43);
  float t = gTime;
  float2 q = p*float2(.18,.58);
  float fold = swell(q*.35 + float2(.14,.37)*t);
  float a = swell(q+float2(.29,.83)*t+fold*2);
  float b = swell(q*2.7+float2(-.73,1.27)*t+2*a);
  float c = swell(q*7.8+float2(1.4,2.4)*t+b);
  float footprint = max(length(ddx(p)),length(ddy(p)));
  float ripple = (a-.5)*.51 + (b-.5)*.34/(1+footprint) + (c-.5)*.28/(1+3*footprint);
  float3 ray = normalize(pin.PosC);
  float grazing = pow(1-saturate(-ray.y),4);
  float3 deep = float3(.009,.132,.224), shallow = float3(.057,.45,.405);
  float3 water = lerp(shallow,deep,smoothstep(0,9,depth));
  float3 sky = float3(.35,.57,.72);
  float distanceFade = 1/(1+.0017*length(pin.PosC));
  float sheen = saturate(.13+.45*grazing + distanceFade*ripple*1.52);
  float3 col = lerp(water,sky,sheen);
  float shine = pow(saturate(dot(ray.xz,gSun.xz)),9);
  col += float3(1,.86,.61)*smoothstep(.19,.42,ripple)*(.14+2.7*shine);
  float wash = depth + .25*sin(p.x*.4+t) + .75*(b-.5);
  float crest = .5+.5*cos(wash*4.4+t*2.2+fold*3);
  float foam = (1-smoothstep(.15,2.15,depth))*smoothstep(.59,1.12,crest*.67+.57*c+.23*b);
  col = lerp(col,float3(.84,.94,.91),foam*.86);
  return pin.ApplyFog(float4(col*gLight*gWhiteRefPoint,.91));
}
]]

function script.frameBegin(dt,gameDT)
  clock = clock+gameDT
end

function script.draw3D()
  if windows then windows.draw() end
  if sea==nil then
    local mesh=ac.findMeshes('nocol_morocco_bay?')
    if #mesh==0 then sea=false return end
    sea={mesh=mesh,transform='original',async=true,shader=surf,
      values={gTime=0,gOpen=#ac.findMeshes('nocol_morocco_bay_open')>0 and 1 or 0,gSun=vec3(0,1,0),gLight=1}}
  end
  if not sea then return end
  local sun=ac.getSkyFeatureDirection(ac.SkyFeature.Sun)
  sea.values.gSun:set(sun)
  sea.values.gLight=.03+.97*math.min(1,math.max(0,(sun.y+.085)/.31))*(1-.5*math.min(1,sim.rainIntensity*3))
  sea.values.gTime=clock
  render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
  render.setBlendMode(render.BlendMode.AlphaBlend)
  render.setCullMode(render.CullMode.None)
  render.mesh(sea)
end
