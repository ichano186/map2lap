-- Farms, herds, flowers, pasture fences and marker posts of the Alpine pass (songalpinefarm.py), placed by
-- map2lap_places.lua. Each row holds the model, its foot XYZ, side (+X, a fence's along the slope), look (+Z) and the
-- metres to which its full model shows: all stand upright.
local rows = {}
for id, r in ipairs(JSON.parse(io.load(io.relative('map2lap_alpine.json')))) do
  rows[id] = {r[1], r[2],r[3],r[4], r[5],r[6],r[7], 0,1,0, r[8],r[9],r[10], r[11]}
end
-- Metres at which each appears. A building shows across the valley and a herd over its whole pasture; fence rails and marker
-- posts are thinner than a pixel beyond 350 m, flower heads beyond 110.
local places = require(package.relative('map2lap_places'))('alpine', rows,
  {default=350, range={church=3000, inn=2000, terminal=2500, tower=2000, cable=2500, tractor=700, haystack=550, beehouse=500,
  cow=550, sheep=450, lamb=350, farmhouse=1500, barn=1500, hut=1500, chapel=1500, boulder=700, bale=600,
  arnica=110, daisies=110, bells=110}})
script.update = places.update
