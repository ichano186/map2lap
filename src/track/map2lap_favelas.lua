-- The Favelas' houses, street things and hillsides (songfavelas.py), placed by map2lap_places.lua, and their lit windows. Each
-- row names the metres to which its full model shows.
local rows = JSON.parse(io.load(io.relative('map2lap_favelas.json')))
local sim = ac.getSim()
-- Metres at which each appears. A street object is there at least six seconds ahead at 300 km/h. Rooflines stay visible
-- across a valley.
local far = 1500
local places = require(package.relative('map2lap_places'))('favelas', rows,
  {default=510, range={bairro=far, morro=far, loja=860, casa=860, laje=1100, pole=860, mural=650, steps=650}})
local windows = io.fileExists and io.fileExists(io.relative('map2lap_rooms.json'))
  and require(package.relative('map2lap_rooms'))(rows, places.visible, true)
function script.update()
  local filled = places.update()
  if windows then windows.update(sim.cameraPosition, filled) end
end

function script.draw3D()
  if windows then windows.draw() end
end
