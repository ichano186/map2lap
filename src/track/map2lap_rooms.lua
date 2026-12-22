-- Shared by the three town scripts. One hidden KN5 per town, one draw template per house type.
-- Integer U is the room ID, including all triangles of an arched opening. Keep this score
-- in sync with the CPU light selection below. No wall, clock or camera-dependent random noise.
local shader = [[
float4 main(PS_IN pin) {
  float room = floor(pin.Tex.x);
  float h = floor(fmod((room+7)*gSeed + (room*room+11)*13,257)+.5);
  clip(gShare-.5-h);
  float2 p = (frac(pin.Tex)-.02)/.96;
  float2 edge = min(p,1-p);
  float2 lattice = gRio>.5 ? p*float2(2,2) : float2(3.5*p.x+5*p.y,3.5*p.x-5*p.y);
  float2 footprint = fwidth(lattice);
  float2 bars = abs(frac(lattice+.5)-.5);
  float2 width = max(.003,footprint*.5);
  float2 opening = smoothstep(.052-width,.052+width,bars);
  // Integrate unresolved bars instead of letting the grille shimmer at a distance.
  opening = lerp(opening,.89,smoothstep(.22,.85,footprint));
  float grille = .11+.89*opening.x*opening.y;
  float curtain = .68+.32*smoothstep(0,.34,edge.x);
  curtain *= .84+.16*cos(p.x*30+h);
  float falloff = (.71+.29*p.y)*(.63+.37*smoothstep(0,.06,min(edge.x,edge.y)));
  float warmth = fmod(h,7)/6;
  float3 tint = gRio>.5 && fmod(h,5)==1 ? float3(.62,.85,1) : lerp(float3(1,.38,.12),float3(1,.79,.43),warmth);
  float3 col = tint*(.63+fmod(h,11)*.103)*grille*curtain*falloff;
  float fade = 1-smoothstep(390,640,length(pin.PosC));
  return float4(col*gNight*fade*gWhiteRefPoint*(1-saturate(pin.Fog)),1);
}
]]

local function score(id, seed)
  return ((id+7)*seed+(id*id+11)*13)%257
end

local function nearby(list, row, panes, seed, share, camera)
  for i,q in ipairs(panes) do
    local h = score(i-1,seed)
    if h < share then
      -- A short throw just outside the reveal reaches the shutters, balcony and ground.
      local u,v,w = q[1]+q[4]*.54,q[2]+q[5]*.54,q[3]+q[6]*.54
      local x = row[2]+u*row[5]+v*row[8]+w*row[11]
      local y = row[3]+u*row[6]+v*row[9]+w*row[12]
      local z = row[4]+u*row[7]+v*row[10]+w*row[13]
      local d = (x-camera.x)^2+(y-camera.y)^2+(z-camera.z)^2
      if d < 65^2 then
        list[#list+1]={x=x,y=y,z=z,d=d,h=h}
      end
    end
  end
end

local function illuminate(pool, list, rio, night)
  table.sort(list,function(a,b) return a.d<b.d end)
  -- Distant panes need only the additive pass. Feather the outer lights as the nearest
  -- 24 change so that driving along a long frontage never switches a bright pool abruptly.
  local count = math.min(24,#list)
  local edge = list[25] and list[25].d or 65^2
  for i=1,count do
    local room = list[i]
    local light = pool[i]
    if not light then
      light = ac.LightSource()
      light.range,light.rangeGradientOffset = 7.5,.18
      light.direction,light.spot,light.spotSharpness = vec3(0,-1,0),238,.3
      light.fadeAt,light.fadeSmooth = 52,26
      light.shadows,light.specularMultiplier = false,.12
      pool[i]=light
    end
    local h = room.h
    local strength = night*(1.15+.12*(h%11))*math.min(1,(edge-room.d)/math.max(.01,edge*.36))
    local warmth = h%7/6
    light.position = vec3(room.x,room.y,room.z)
    if rio and h%5==1 then
      light.color = rgb(.62*strength,.85*strength,strength)
    else
      light.color = rgb(strength,(.38+.41*warmth)*strength,(.12+.31*warmth)*strength)
    end
  end
  for i=#pool,count+1,-1 do
    pool[i]:dispose()
    pool[i]=nil
  end
end

-- share: how many of 257 rooms are lit. Default 51 in Rio, 90 in Morocco.
return function(rows, visible, rio, share)
  share = share or (rio and 51 or 90)
  local rooms = JSON.parse(io.load(io.relative('map2lap_rooms.json')))
  local library, templates, pool, active = nil, {}, {}, {}
  local night, last, x,y,z = 0,0
  local function clear()
    for i=#pool,1,-1 do
      pool[i]:dispose()
      pool[i]=nil
    end
    active,x = {},nil
  end
  ac.onRelease(clear)

  local function load()
    library = ac.findNodes('trackRoot:yes'):loadKN5('map2lap_rooms.kn5')
    library:setVisible(false)
    for name in pairs(rooms) do
      templates[name] = {mesh=library:findMeshes('nocol_rooms_'..name), shader=shader, async=true,
                         values={gNight=0, gSeed=1, gRio=rio and 1 or 0, gShare=share}}
    end
  end

  local function update(camera, filled)
    local sun = ac.getSkyFeatureDirection(ac.SkyFeature.Sun)
    local twilight = math.min(1,math.max(0,(.025-sun.y)/.12))
    night = twilight*twilight*(3-2*twilight)
    if night==0 then
      if x then clear() end
      return
    end
    if not library then load() end
    if x and not filled and (x-camera.x)^2+(y-camera.y)^2+(z-camera.z)^2 < 4^2 and math.abs(night-last)<.01 then
      return
    end
    last,x,y,z = night,camera.x,camera.y,camera.z
    local lights = {}
    active = {}
    for id,item in pairs(visible) do
      local row = rows[id]
      local name = row[1]
      local panes = rooms[name]
      if panes then
        local d = (x-row[2])^2+(y-row[3])^2+(z-row[4])^2
        -- Sparse points on distant Rio hills. Keep the much closer shop and house rows intact.
        local seed = 1+(id*73+(id*id%101)*31)%256
        local hill = rio and (name:sub(1,5)=='morro' or name:sub(1,6)=='bairro')
        if d<665^2 and (not hill or seed%4==0) then
          active[#active+1] = {id=id,seed=seed,name=name}
          if d < 90^2 then nearby(lights,row,panes,seed,share,camera) end
        end
      end
    end
    illuminate(pool,lights,rio,night)
  end

  local function draw()
    if night==0 or #active==0 then return end
    render.setDepthMode(render.DepthMode.ReadOnlyLessEqual)
    render.setBlendMode(render.BlendMode.BlendAdd)
    render.setCullMode(render.CullMode.None)
    for _,home in ipairs(active) do
      local item = visible[home.id]
      if item and render.isVisible(item.frame.position,32,false) then
        local pass = templates[home.name..((item.distant or (item.level or 1)>1) and 'lod' or '')]
        if pass then
          pass.transform = item.frame
          pass.values.gNight,pass.values.gSeed = night,home.seed
          render.mesh(pass)
        end
      end
    end
  end
  return {update=update,draw=draw}
end
