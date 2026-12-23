-- The Touge kit's models (songtougeside.py), placed by map2lap_places.lua. Metres at which each appears.
-- Rails appear about five seconds ahead at 300 km/h, lit buildings and walls from across the valley.
local far = 900
local places = require(package.relative('map2lap_places'))('touge', JSON.parse(io.load(io.relative('map2lap_touge.json'))),
  {range={rail=430, wall=650, frame=650, garage=far, station=far, tofu=far, house=far, shrine=600, torii=600,
  pole=700, drinks=600, coupe=400, crowd=330}})
script.update = places.update
