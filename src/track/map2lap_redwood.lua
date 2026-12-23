-- The Redwood design's models (songredwoodside.py), placed by map2lap_places.lua. Metres at which each appears.
-- Rails appear about five seconds ahead at 300 km/h. A sleeve sits on its TreeFX trunk: beyond its range only roots and
-- furrows disappear, never the tree.
local far = 1200
local places = require(package.relative('map2lap_places'))('redwood', JSON.parse(io.load(io.relative('map2lap_redwood.json'))),
  {range={rail=430, trunk=260, arch=far, sawn=600, fallen=420, stump=300,
  span=far, bent=far, cover=far, portal=far, rib=far, column=far, snag=700, elk=520, bull=520, reeds=260,
  diner=900, neon=far, shop=800, giant=far, station=800, canopy=800, pole=far, camper=600, pickup=600, tent=500}})
script.update = places.update
