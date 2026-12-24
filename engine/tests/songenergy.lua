-- Two clients of the same CSP song clock. A short power curve loops only for the Lava effects.
local clock = {song=0, position=0, active=false}
ac = {connect=function() return clock end, SharedNamespace={TrackScript=1},
  StructItem=setmetatable({},{__index=function() return function() return 0 end end})}
math.lerp = function(a,b,t) return a+(b-a)*t end
io.relative = function(s) return s end
io.load = function(path) assert(path == 'map2lap_shuffle/1.json') return 'next' end
JSON = {parse=function(s) assert(s == 'next') return {energy={1,0}, window_dt=2} end}
local reader = dofile(arg[1])
local curve = {energy={0,1}, energy_dt=1, duration=2}
local snow, lava = reader(curve, .5), reader(curve, 0, true)
assert(snow() == .5 and lava() == 0)
clock.active, clock.position = true, 2.25
assert(snow() == 1 and lava() == .25)
clock.song, clock.position = 1, .5
assert(snow() == .75 and lava() == .75)
clock.song = 0
assert(snow() == .5 and lava() == .5)
clock.position = -1
assert(snow() == 0 and lava() == 0)
