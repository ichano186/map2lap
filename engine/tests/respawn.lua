-- A small AC for map2lap_respawn.lua, with one car on a flat world. A test drives with the functions below and
-- looks at `moves`. The move behaves as measured in AC: it is reported and shows one frame late, sets the fuel of
-- the session's start, and the position may still be the old one inside the callback.
local Vec = {}
Vec.__index = Vec
function vec3(x, y, z) return setmetatable({x=x or 0, y=y or 0, z=z or 0}, Vec) end
function Vec.__add(a, b) return vec3(a.x+b.x, a.y+b.y, a.z+b.z) end
function Vec.__mul(a, k) return vec3(a.x*k, a.y*k, a.z*k) end
function Vec:dot(b) return self.x*b.x+self.y*b.y+self.z*b.z end
function Vec:length() return math.sqrt(self:dot(self)) end
function Vec:distance(b) return (self+b*-1):length() end
function Vec:clone() return vec3(self.x, self.y, self.z) end

FPS, START_FUEL = 50, 30
sim = {dt=1/FPS, gameTime=10, raceSessionType=1, isOnlineRace=false, isReplayActive=false, isReplayOnlyMode=false,
       isPaused=false, isInMainMenu=false, isLookingAtSessionResults=false}
car = {position=vec3(), look=vec3(0, 0, -1), up=vec3(0, 1, 0), velocity=vec3(), fuel=20, wheels={}}
for i = 0, 3 do car.wheels[i] = {load=2500, surfaceSectionIndex=0, contactPoint=car.position} end
surfaces = surfaces or {'ROAD', 'GRASS', 'KERB', 'GRAVEL', 'PIT'}
built, race = built, race or {}            -- data/map2lap.json; [RACE] of race.ini
line, lineHalf = line or false, 4          -- an AI line along x = 0, and its side limits
allowed, ground = true, function() return true end
moves, messages, logs = {}, {}, {}
late, reports = 1, 1                       -- frames until a move shows; how often it is reported
keyDown = false
shared = {at=0, presses=0, off=false, ready=false}
local jump, session, moving

script = {}
JSON = {parse=function(raw) return raw end}
io.load = function(name) assert(name=='data/map2lap.json'); return built end
ui = {KeyIndex={Back=8}}
ac = {
  getSim=function() return sim end, getCar=function(i) assert(i==0); return car end,
  SessionType={Practice=1, Race=3, Hotlap=4}, GamepadButton={RightThumb=128},
  SharedNamespace={TrackScript='track_script'},
  StructItem={key=function(s) return s end, float=function() end, int32=function() end, boolean=function() end},
  connect=function(layout, keep, space)
    assert(layout[1]=='Map2LapReturn' and keep==false and space=='track_script')
    return shared
  end,
  ControlButton=function(id, defaults)
    assert(id=='map2lap/Back to road' and defaults.keyboard.key==8 and defaults.gamepad==128)
    return {pressed=function() local down = keyDown; keyDown = false; return down end}
  end,
  INIConfig={
    trackData=function(name)
      assert(name=='surfaces.ini')
      return {iterate=function()
        local i = 0
        return function() i = i+1; if surfaces[i] then return i, 'SURFACE_'..(i-1) end end
      end, get=function(_, section, key) assert(key=='KEY'); return surfaces[section:match('%d+')+1] end}
    end,
    raceConfig=function() return {get=function(_, section, key, default)
      assert(section=='RACE'); return race[key] or default
    end} end},
  getTrackDataFilename=function(name) return 'data/'..name end,
  hasTrackSpline=function() return line end,
  worldCoordinateToTrack=function(p) assert(line, 'no AI line'); return vec3(p.x/lineHalf, 0, 0) end,
  onCarJumped=function(i, f) assert(i==0); jump = f end, onSessionStart=function(f) session = f end,
  setMessage=function(title) messages[#messages+1] = title end, log=function(text) logs[#logs+1] = text end}
physics = {
  allowed=function() return allowed end,
  raycastTrack=function(from, direction, length)
    assert(direction.y==-1 and length==3)
    return ground(from) and 1 or -1
  end,
  resetCarState=function(i) assert(i==0); car.fuel = 35 end,
  setCarPosition=function(i, position, direction)
    assert(i==0 and sim.gameTime-shared.at<.001, 'announce the jump before moving')
    moving = {position=position:clone(), look=direction*-1, frames=late}
  end,
  setCarVelocity=function(i, v) assert(i==0 and v:length()==0) end,
  setCarFuel=function(i, litres) assert(i==0); car.fuel = litres end}

local function each(field, value) for i = 0, 3 do car.wheels[i][field] = value end end
function wheels(loaded) for i = 0, 3 do car.wheels[i].load = i<loaded and 2500 or 0 end end
function surface(key) for i, name in ipairs(surfaces) do if name==key then each('surfaceSectionIndex', i-1) end end end
function roof() car.up = vec3(0, -1, 0); car.velocity = vec3(); wheels(0) end
function upright() car.up = vec3(0, 1, 0); wheels(4) end
function frame()
  if not sim.isPaused then sim.gameTime = sim.gameTime+sim.dt end
  if moving then moving.frames = moving.frames-1 end
  if moving and moving.frames==0 then
    local to = moving
    moving = nil
    car.fuel = START_FUEL
    for _ = 1, reports do jump() end
    car.position, car.look, car.velocity = to.position, to.look, vec3()
    each('contactPoint', car.position)
    upright()
    moves[#moves+1] = to
  end
  script.update(sim.dt)
end
function wait(seconds) for _ = 1, math.floor(seconds*FPS+.5) do frame() end end
-- metres at 20 m/s along the heading, which `slide` (degrees) turns away from the movement
function drive(metres, slide)
  local look, a = car.look, math.rad(slide or 0)
  car.velocity = look*20
  car.look = vec3(look.x*math.cos(a)-look.z*math.sin(a), look.y, look.x*math.sin(a)+look.z*math.cos(a))
  for _ = 1, math.floor(metres/20*FPS+.5) do
    car.position = car.position+car.velocity*sim.dt
    each('contactPoint', car.position)
    frame()
  end
  car.look = look
end
function put(x, y, z) car.position = vec3(x, y, z); each('contactPoint', car.position) end
function press() keyDown = true; frame(); frame() end
function teleport(x, y, z) put(x, y, z); jump(); frame() end
function restart() session() end
function near(value, want, by) assert(math.abs(value-want)<=(by or 1), ('%s instead of %s'):format(value, want)) end
function start() assert(loadfile(arg[1]))(); frame() end
