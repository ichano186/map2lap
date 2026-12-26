-- CSP test doubles. One remote cell is deliberately larger than a single frame's work.
script = {}
io.relative = function(path) return path end
io.load = function(path) return path end
io.fileExists = function(path) return path=='map2lap_rooms.json' end
local function row(x,y,z) return {1,.1,0, 0,1,0, 0,0,2, x,y,z} end
local forest = {}
for i=1,70 do forest[i] = row(i,0,270) end
local pages = {0,0}
JSON = {parse=function(path)
  if path=='map2lap_rooms.json' then return {morro0={},casa0={}} end
  if path=='map2lap_room_style.json' then return {grid=true,share=51} end
  if path=='map2lap_studio.json' then return {{0,0,800},{0,2048,600}} end
  local page = tonumber(path:match('map2lap_studio_(%d+)%.json'))
  pages[page] = pages[page]+1
  if page==1 then
    return {{0,0,0,0,360,{row(1,2,3),row(4,5,6)}, {motion={2,4,1,0,0,0,0,0,0},light={4,1,.6,.35,18},glow={{1,1},{2,-1},{3,0}}}},
      {2,0,0,270,500,forest,{room={2,10,1,.5,-2}}},
      {4,0,0,0,360,{row(20,1,6)},{light={0,1,.6,.35,15},offset={-9,5,2, 9,6,3}}}}
  end
  return {{5,0,0,2200,400,{row(8,9,2200)},{motion={2,8,0,0,0,0,0,0,2},light={2,6,4.92,3.6,25},night=true}}}
end}
local function vec() return {set=function(p,x,y,z) p.x,p.y,p.z=x,y,z end} end
local sim = {cameraPosition=vec()}
mat4x4={identity=function() return {side=vec(),up=vec(),look=vec(),position=vec()} end}
local rooms,frames,drawn
package.relative=function(path) return path end
package.preload.map2lap_rooms=function()
  return function(rows,items,grid,share)
    assert(grid and share==51)
    rooms,frames=rows,items
    return {draw=function() drawn=true end,update=function(p) assert(p==sim.cameraPosition) end}
  end
end
local visible, count, root = {}, 0, {}
local darkness, panes = 0, {}
local function surface(_, name)
  local pane = {
    ensureUniqueMaterials = function(self) return self end,
    applyShaderReplacements = function(self, shader) self.shader=shader end,
    setDepthMode = function(self, mode) self.depth=mode end,
    setMaterialProperty = function(self, key, colour) assert(key=='ksEmissive') self.glow=colour end
  }
  panes[name]=pane
  return pane
end
function root:createNode(id)
  local m={side=vec(),up=vec(),look=vec(),position=vec()}
  return {findMeshes=surface, getTransformationRaw=function() return m end,dispose=function() end,
    loadKN5=function(_,args)
      assert(args.filename=='map2lap_studio.kn5')
      assert(not visible[id])
      m.filter=args.filter
      visible[id]=m
      count=count+1
      return {dispose=function() assert(visible[id]) visible[id]=nil count=count-1 end}
    end}
end
ac = {findNodes=function() return root end,getSim=function() return sim end}
ac.IncludeType={Track=1}
render={DepthMode={LessEqual=2}}
ac.TrackCondition=function(name)
  assert(name=='NIGHT_SMOOTH')
  return {get=function() return darkness end}
end
local lights={}
function ac.LightSource()
  local item={dispose=function(self) lights[self]=nil end}
  lights[item]=true
  return item
end
vec3=function(x,y,z) return {x=x,y=y,z=z} end
rgb=vec3
dofile(arg[1])
sim.cameraPosition:set(0,0,0)
script.update()
assert(pages[1]==1 and pages[2]==0, 'only read the nearby region')
local first=assert(visible.M2L_STUDIO_1_1_1)
local wall,pole,glass=panes.nocol_studio_0_1,panes.nocol_studio_0_2,panes.nocol_studio_0_3
assert(wall and wall.shader:find('studio_window_1.png',1,true) and wall.glow.x==0)
assert(glass and glass.shader:find('DIFFUSE_TEXTURE',1,true) and glass.depth==2)
darkness=1
script.update()
assert(wall.glow.x==14 and wall.glow.y==10 and glass.glow.z==5 and pole.glow.x==20)
darkness=0
script.update()
assert(pole.glow.x==0 and wall.glow.y==0 and glass.glow.z==0)
assert(first.filter=='nocol_studio_0_?' and first.look.z==2 and first.side.y==.1 and first.position.y==2)
assert(count>3 and count<73, 'defer distant trees across frames')
local lamp,stand={},{}
for light in pairs(lights) do table.insert(light.range==18 and lamp or stand,light) end
assert(#lamp==2 and lamp[1].spot>90 and lamp[1].position.y>=6, 'load the lights of nearby cells')
-- One stand with a lamp over each wing.
table.sort(stand,function(a,b) return a.position.x<b.position.x end)
assert(#stand==2 and math.abs(stand[1].position.x-11)<1e-6 and math.abs(stand[1].position.z-10)<1e-6 and stand[1].range==15)
assert(math.abs(stand[2].position.x-29)<1e-6 and stand[2].position.y>=6 and math.abs(stand[2].position.z-12)<1e-6)
script.update(1)
assert(math.abs(first.side.x)<1e-6 and math.abs(first.side.y-1)<1e-6, 'rotate from the saved frame')
script.update(3)
assert(math.abs(first.side.x-1)<1e-6 and math.abs(first.side.y-.1)<1e-6, 'return to the mount every cycle')
sim.cameraPosition:set(0,0,12)
for i=1,10 do script.update() end
assert(count==73, 'continue partially loaded cells after a camera move')
script.draw3D()
assert(drawn and rooms[11][1]=='morro0')
assert(math.abs(rooms[11][3]+.6)<1e-5 and frames[11].frame.position.z==274, 'room origin follows all three model axes')
assert(visible.M2L_STUDIO_1_2_1.position.z==270, 'keep the house transform')
assert(pages[1]==1)
sim.cameraPosition:set(0,0,-380)
script.update()
assert(count==3, 'release a remote cell inside the same region and retain the nearer one in the margin')
assert(not next(rooms) and not next(frames),'release the night pass with its house')
sim.cameraPosition:set(0,0,2200)
script.update()
assert(next(lights)==nil,'unload the lights of distant cells')
assert(count==1 and visible.M2L_STUDIO_2_1_1.filter=='nocol_studio_5_?')
darkness=.5
script.update()
local street=assert(next(lights))
assert(street.color.x==3 and street.spot==130)
darkness=1
script.update()
assert(street.color.x==6, 'track the smooth night condition')
darkness=0
script.update()
assert(next(lights)==nil, 'the street lights switch off again')
-- At t=4 the bearing has crossed the 1.9 m diameter of the crank, in the local frame.
local link = visible.M2L_STUDIO_2_1_1
assert(math.abs(link.position.x-6.1)<1e-5 and math.abs(link.position.y-8.81)<1e-5, 'follow the pump eccentric')
script.update(4)
assert(math.abs(link.position.x-8)<1e-5 and math.abs(link.up.x)<1e-5, 'restore the connecting rod after one revolution')
assert(pages[1]==1 and pages[2]==1)
sim.cameraPosition:set(0,0,0)
for i=1,10 do script.update() end
assert(count==73 and visible.M2L_STUDIO_1_1_2.position.z==6)
assert(pages[1]==2 and pages[2]==1, 'release far regions as well as their scene nodes')
