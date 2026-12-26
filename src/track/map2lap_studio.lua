-- The index holds only the centre and draw radius of each region, even on a long forest stage.
local regions = JSON.parse(io.load(io.relative('map2lap_studio.json')))
local root = ac.findNodes('luaRoot:yes')
local sim = ac.getSim()
local loaded, pending = {}, {}
local active, time = {}, 0
local atan2 = math.atan2 or math.atan

-- Song templates retain the original Blender pivot. The Studio model has been
-- centred on its footprint. Undo that shift in the local, possibly banked frame
-- for the glass only, without loading a second copy of any building.
local windows, changed
local roles, rows, visible = {}, {}, {}
if io.fileExists and io.fileExists(io.relative('map2lap_rooms.json')) then
  for role in pairs(JSON.parse(io.load(io.relative('map2lap_rooms.json')))) do
    roles[#roles+1] = role
  end
  table.sort(roles)
  local style = JSON.parse(io.load(io.relative('map2lap_room_style.json')))
  windows = require(package.relative('map2lap_rooms'))(rows,visible,style.grid,style.share)
end

local function room(item, row, r, i)
  if not windows or not roles[r[1]] then return end
  local id = r[2]+i
  local function at(k) return row[9+k]-r[3]*row[k]-r[4]*row[3+k]-r[5]*row[6+k] end
  local x,y,z = at(1),at(2),at(3)
  local m = mat4x4.identity()
  m.side:set(row[1],row[2],row[3])
  m.up:set(row[4],row[5],row[6])
  m.look:set(row[7],row[8],row[9])
  m.position:set(x,y,z)
  rows[id] = {roles[r[1]],x,y,z,row[1],row[2],row[3],row[4],row[5],row[6],row[7],row[8],row[9]}
  visible[id],item.room,changed = {frame=m},id,true
end

-- Use the same socket-local rotation as Studio and Blender. Re-evaluating the saved affine
-- frame also keeps the fan on its original bearing after streaming a tunnel out and back in.
local function rotate(item, row, motion)
  local phase = (time%motion[2])/motion[2]*2*math.pi
  local angle = phase*motion[3]+math.sin(phase)*motion[4]
  local drift, rise = motion[6]*math.sin(phase), motion[5]*math.sin(2*phase)
  if (motion[9] == 1 or motion[9] == 2) and phase ~= 0 then
    -- The same 0.95 m eccentric, 3.2 m beam arm and 3.4 m rod as map2lap_desert.lua.
    local x,y = -4.15+.95*math.cos(phase), 2.3+.95*math.sin(phase)
    local d = math.sqrt(x*x+(y-5.7)^2)
    local beam = atan2(5.7-y,-x)-math.acos((d*d+3.2^2-3.4^2)/(6.4*d))
    if motion[9] == 1 then
      angle = beam
    else
      angle = atan2(x+3.2*math.cos(beam),5.7-y-3.2*math.sin(beam))
      drift, rise = x+3.2, y-2.3
    end
  end
  local c,s = math.cos(angle),math.sin(angle)
  local a,b = (motion[1]+1)%3, (motion[1]+2)%3
  local i,j = 3*a+1, 3*b+1
  local axes = item.axes
  axes[a+1]:set(c*row[i]+s*row[j],c*row[i+1]+s*row[j+1],c*row[i+2]+s*row[j+2])
  axes[b+1]:set(c*row[j]-s*row[i],c*row[j+1]-s*row[i+1],c*row[j+2]-s*row[i+2])
  local da = motion[7]*(1-c)+motion[8]*s
  local db = motion[8]*(1-c)-motion[7]*s
  item.frame.position:set(row[10]+drift*row[1]+rise*row[4]+da*row[i]+db*row[j],
    row[11]+drift*row[2]+rise*row[5]+da*row[i+1]+db*row[j+1],
    row[12]+drift*row[3]+rise*row[6]+da*row[i+2]+db*row[j+2])
end

-- offset: the lamps of the model as x, y, z after each other. Without it one hangs above its middle.
local function lamp(item, row, spec, camera, offset, level)
  -- Distant lights fade out before we free their handles. A large city only needs
  -- the handful of lamps within the next two hundred metres.
  local d = (row[10]-camera.x)^2+(row[11]-camera.y)^2+(row[12]-camera.z)^2
  if (d>220^2 or level==0) and item.lights then
    for _, light in ipairs(item.lights) do light:dispose() end
    item.lights = nil
  elseif d<200^2 and level~=0 and not item.lights then
    item.lights = {}
    local places = offset or {0,spec[1],0}
    for i=1,#places,3 do
      local light = ac.LightSource()
      local function at(k)
        return row[9+k]+places[i]*row[k]+places[i+1]*row[3+k]+places[i+2]*row[6+k]
      end
      light.position = vec3(at(1),at(2),at(3))
      light.direction = vec3(0,-1,0)
      local gain = level or 1
      light.color = rgb(gain*spec[2],gain*spec[3],gain*spec[4])
      light.range,light.spot = spec[5],level and 130 or 145
      light.fadeAt,light.fadeSmooth = 145,45
      light.shadows = false
      item.lights[#item.lights+1] = light
    end
  elseif level and item.level~=level and item.lights then
    for _,light in ipairs(item.lights) do light.color=rgb(level*spec[2],level*spec[3],level*spec[4]) end
  end
end

-- These models are loaded after the static track configuration. Bind their RoomWindows shader
-- on arrival, following scenery/facades.py. Only numeric mesh and mask slots cross the region file.
local night
local function lightGlass(item, id, parts)
  item.panes = {}
  for _, part in ipairs(parts) do
    local name, slot = 'nocol_studio_'..id..'_'..part[1], part[2]
    local glass = item.node:findMeshes(name):ensureUniqueMaterials()
    if slot>=0 then
      local mode, mask = 'DIFFUSE_TEXTURE', ''
      if slot>0 then
        mode = 'DIFFUSE_WITH_EMISSIVE'
        mask = 'RESOURCE_0 = txEmissive\nRESOURCE_FILE_0 = studio_window_'..slot..'.png'
      end
      local shader = [=[[INCLUDE: common/materials_track.ini]

[Material_RoomWindows]
Meshes = %s
EmissiveMode = %s
EmissiveDiffuseEXP = 1
NormalsFactor = 0
InteriorBaseBrightness = 1
InteriorVolumeBrightness = 0
InteriorLightsBrightness = 0
InteriorGlowBrightness = 0
InteriorVolumeAmbientBrightness = 0
%s
]=]
      glass:applyShaderReplacements(string.format(shader,name,mode,mask), ac.IncludeType.Track)
      if slot==0 then glass:setDepthMode(render.DepthMode.LessEqual) end
    end
    item.panes[#item.panes+1] = {mesh=glass,lamp=slot<0}
  end
end

local function effects(camera)
  local level = night and night:get()
  for cell, fx in pairs(active) do
    for i,item in ipairs(cell.items) do
      if fx.motion then rotate(item,cell[6][i],fx.motion) end
      if fx.light then lamp(item,cell[6][i],fx.light,camera,fx.offset,fx.night and level) end
      if item.level~=level then
        for _, pane in ipairs(item.panes or {}) do
          local colour = pane.lamp and rgb(20*level,16.4*level,12*level) or rgb(14*level,10*level,5*level)
          pane.mesh:setMaterialProperty('ksEmissive',colour)
        end
        item.level=level
      end
    end
  end
end

local function show(group, budget)
  local cell = group.cell
  local items = cell.items or {}
  local start = #items
  for i=start+1,math.min(start+budget, #cell[6]) do
    local row = cell[6][i]
    local holder = root:createNode('M2L_STUDIO_'..group.id..'_'..i, false)
    local frame = holder:getTransformationRaw()
    frame.side:set(row[1],row[2],row[3])
    frame.up:set(row[4],row[5],row[6])
    frame.look:set(row[7],row[8],row[9])
    frame.position:set(row[10],row[11],row[12])
    local model = holder:loadKN5({filename='map2lap_studio.kn5', filter='nocol_studio_'..cell[1]..'_?'})
    items[i] = {node=holder, frame=frame, model=assert(model)}
    if cell[7] then
      if cell[7].glow or cell[7].night then night = night or ac.TrackCondition('NIGHT_SMOOTH') end
      if cell[7].light or cell[7].motion or cell[7].glow then active[cell] = cell[7] end
      if cell[7].glow then lightGlass(items[i],cell[1],cell[7].glow) end
      if cell[7].room then room(items[i],row,cell[7].room,i) end
      if cell[7].motion then items[i].axes = {frame.side,frame.up,frame.look} end
    end
  end
  cell.items = items
  return #items-start, #items==#cell[6]
end

local function release(cell)
  if not cell.items then return end
  active[cell] = nil
  for _, item in ipairs(cell.items) do
    for _, light in ipairs(item.lights or {}) do light:dispose() end
    if item.room then visible[item.room],rows[item.room],changed = nil,nil,true end
    item.model:dispose()
    item.node:dispose()
  end
  cell.items = nil
end

local x,y,z
-- Leave 75 m of slack to prevent reloading when the camera rocks across a boundary.
local margin = 75
local function visit(i, region)
  local d = (x-region[1])^2+(z-region[2])^2
  local cells = loaded[i]
  if not cells then
    if d >= region[3]^2 then return end
    cells = JSON.parse(io.load(io.relative('map2lap_studio_'..i..'.json')))
    loaded[i] = cells
  elseif d > (region[3]+margin)^2 then
    for _,cell in ipairs(cells) do release(cell) end
    loaded[i] = nil
    return
  end
  for j,cell in ipairs(cells) do
    local distance = (x-cell[2])^2+(y-cell[3])^2+(z-cell[4])^2
    if distance > (cell[5]+margin)^2 then
      release(cell)
    elseif distance < cell[5]^2 and (not cell.items or #cell.items<#cell[6]) then
      pending[#pending+1] = {id=i..'_'..j, cell=cell, d=distance}
    end
  end
end

function script.update(dt)
  time = time+(dt or 0)
  local p = sim.cameraPosition
  -- Refresh the queue about once per tenth of a second at 290 km/h.
  if not x or (x-p.x)^2+(y-p.y)^2+(z-p.z)^2 > 8^2 then
    x,y,z = p.x,p.y,p.z
    pending = {}
    for i,region in ipairs(regions) do visit(i,region) end
    table.sort(pending, function(a,b) return a.d>b.d end)
  end
  -- At 60 fps a normal frame budget streams over 1,000 objects per second.
  -- Allow four times as much work just after a teleport into a dense cell.
  local count = 0
  while #pending>0 do
    local nextCell = pending[#pending]
    local budget = nextCell.d<100^2 and 72 or 18
    if count>=budget then break end
    local added, complete = show(nextCell,budget-count)
    count = count + added
    if complete then table.remove(pending) end
  end
  effects(p)
  if windows then
    -- Let a long queue settle instead of sorting every house on every frame.
    windows.update(p,changed and #pending==0)
    if #pending==0 then changed=false end
  end
end

function script.draw3D()
  if windows then windows.draw() end
end
