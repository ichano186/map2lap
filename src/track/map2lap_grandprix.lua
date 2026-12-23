-- The Grand Prix models (songgpside.py), placed by map2lap_places.lua: in full detail nearby, as plain copies further away.
-- Metres at which each appears, and to which its full model shows. Barriers appear about five seconds ahead at 300 km/h.
local places = require(package.relative('map2lap_places'))('grandprix', JSON.parse(io.load(io.relative('map2lap_grandprix.json'))),
  {prefix='gp', suffix={'', 'far'},
  range={grandstand=1500, bleachers=1200, marshal=600, tyres=430, rail=430, fence=430, wall=430, ad=500, b=420, c=300},
  levels={grandstand={75}, bleachers={65}, marshal={70}, tyres={45}, rail={45}, fence={50}, wall={50}, ad={60}, b={90}, c={60}}})
script.update = places.update
