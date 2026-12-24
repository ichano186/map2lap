-- Back to the road, in offline Practice: a car that rolled over or fell off the road stands on it again, by itself
-- or with a key. AC would send it to the pits after 5 s, on a real road the start of the route.
-- It goes back along the trail of places it drove over cleanly. An AI line is not needed, and in stacked hairpins the
-- nearest road can be the wrong one.
local sim, car = ac.getSim(), ac.getCar(0)

-- Shared with the soundtrack, the live road and the Track Debug app: the same layout everywhere. It starts at zero.
local shared = ac.connect({ac.StructItem.key('Map2LapReturn'),
  at=ac.StructItem.float(),        -- sim.gameTime of the last own jump: the song and the live road go on after it
  presses=ac.StructItem.int32(),   -- the app's button counts up
  off=ac.StructItem.boolean(),     -- the app's switch: no automatic return
  ready=ac.StructItem.boolean()},  -- whether this session allows a return, for the app
  false, ac.SharedNamespace.TrackScript)
shared.at, shared.ready = -1, false
local presses = shared.presses
local key = ac.ControlButton('map2lap/Back to road', {keyboard={key=ui.KeyIndex.Back}, gamepad=ac.GamepadButton.RightThumb})

local STEP, GAP = 5, 10            -- m between two places; a longer step was a slide or a fall and does not count as driven
local KEEP, PLACES = 300, 100      -- m of trail; at most so many places, since steps without metres would never leave it
local BACK = 30                    -- m to go back, as CSP's own reset
local ROOF_S = 3                   -- s with fewer than two loaded wheels, 2 s ahead of AC. A jump of 3 s is 11 m high.
local OWN_S = 0.5                  -- s in which a reported jump is our own (measured: 0.02 to 0.05 s)
local UPRIGHT = 0.9                -- up.y at 26°: steeper than any road, flatter than a bank the car would slide down
local STRAIGHT = math.cos(math.rad(10))      -- between the nose and the movement: beyond, the car slides or reverses
local ABOVE, DOWN, REACH = vec3(0, 1, 0), vec3(0, -1, 0), 3      -- the ray that looks for the road at a place

-- The wheels' surfaces by their key. IS_VALID_TRACK is 1 for grass too. GRAVEL is an unpaved road, but also loose
-- ground and run-off: in an Area it counts, elsewhere only within the side limits of the AI line.
local kinds = {}
local surfaces = ac.INIConfig.trackData('surfaces.ini')
for _, section in surfaces:iterate('SURFACE') do
  kinds[tonumber(section:match('%d+'))] = surfaces:get(section, 'KEY', '')
end
local built = io.load(ac.getTrackDataFilename('map2lap.json'))
local area = built and (JSON.parse(built) or {}).area
local function onRoad(wheel)
  local kind = kinds[wheel.surfaceSectionIndex]
  if kind ~= 'GRAVEL' then return kind == 'ROAD' or kind == 'KERB' or kind == 'PIT' end
  return area or ac.hasTrackSpline() and math.abs(ac.worldCoordinateToTrack(wheel.contactPoint).x) <= 1
end

-- An own jump would spoil the recording of an AI line and a measurement on the Garage bench.
local race = ac.INIConfig.raceConfig()
local busy = race:get('RACE', '__MAP2LAP_RECORDING', '') ~= '' or race:get('RACE', '__MAP2LAP_BENCH', '') ~= ''
local function ready()
  return sim.raceSessionType == ac.SessionType.Practice and not sim.isOnlineRace and not sim.isReplayOnlyMode
    and not busy and physics.allowed()
end

local trail = {}                   -- {pos, look, s}, oldest first; s: metres driven up to there
local roof, fuel = 0, 0

local function clean()
  local forward = car.velocity:dot(car.look)
  if car.up.y < UPRIGHT or forward < 1 or forward < STRAIGHT * car.velocity:length() then return false end
  for i = 0, 3 do
    if car.wheels[i].load <= 0 or not onRoad(car.wheels[i]) then return false end
  end
  return true
end

local function keep()
  local last = trail[#trail]
  local step = last and car.position:distance(last.pos) or 0
  if last and step < STEP or not clean() then return end
  if step > GAP then step = 0 end
  trail[#trail + 1] = {pos=car.position:clone(), look=car.look:clone(), s=(last and last.s or 0) + step}
  while #trail > PLACES or trail[#trail].s - trail[1].s > KEEP do table.remove(trail, 1) end
end

local function move(place, why)
  ac.log(string.format('Map2Lap: back on the road (%s) from %.1f %.1f %.1f to %.1f %.1f %.1f', why, car.position.x,
    car.position.y, car.position.z, place.pos.x, place.pos.y, place.pos.z))
  -- Pressed twice at once, the car already has the fuel of the session's start.
  if sim.gameTime - shared.at >= OWN_S then fuel = car.fuel end
  roof, shared.at = 0, sim.gameTime
  physics.resetCarState(0, 0.5)
  physics.setCarPosition(0, place.pos, place.look * -1)      -- (it wants the reversed heading)
  physics.setCarVelocity(0, vec3(0, 0, 0))
  ac.setMessage('Back on the road', '', nil, 2)
end

-- The place becomes the end of the trail, so the next press goes further back. A live road is gone behind the car.
local function goBack(pressed)
  for i = #trail, 1, -1 do
    local place = trail[i]
    if trail[#trail].s - place.s >= BACK and physics.raycastTrack(place.pos + ABOVE, DOWN, REACH) >= 0 then
      for j = #trail, i + 1, -1 do trail[j] = nil end
      return move(place, pressed and 'key' or 'rollover')
    end
  end
  -- Without a place, AC's own rescue brings the car to the pits.
  if pressed then ac.setMessage('No road to go back to yet', '', nil, 3) end
end

local function forget() trail, roof = {}, 0 end
ac.onSessionStart(forget)
-- After Esc and AC's rescue the trail lies kilometres away. car.position can still be the old one in here.
ac.onCarJumped(0, function()
  if sim.gameTime - shared.at >= OWN_S then return forget() end
  physics.setCarFuel(0, fuel)      -- (the move itself fills in the fuel of the session's start)
end)

function script.update()
  -- Read in every frame: a press in the pause must not act after it.
  local pressed = key:pressed()
  if shared.presses ~= presses then presses, pressed = shared.presses, true end
  shared.ready = ready()
  if not shared.ready or sim.isReplayActive or sim.isPaused or sim.isInMainMenu or sim.isLookingAtSessionResults then return end
  local loaded = 0
  for i = 0, 3 do if car.wheels[i].load > 0 then loaded = loaded + 1 end end
  roof = loaded < 2 and roof + sim.dt or 0
  if pressed or roof >= ROOF_S and not shared.off then goBack(pressed) else keep() end
end
