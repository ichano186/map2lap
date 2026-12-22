# Touge: a Japanese mountain pass at night for song tracks

## Intent

The song sets the course through a Japanese mountain pass at night. Everyday cars gather outside a tofu shop
and spectators watch from the bends. The drainage channel at the inside of a bend is part of the driving.
Narrow shoulders, low fog and dense cedar and deciduous forest give the pass its character.

## Goals

- A design key `touge`, labelled "Touge", in the Earth group of the Music page, for Route and Circuit.
- Night first: Play starts it at night. Moonlight and mist, with long dark stretches between small islands of light.
- Realistic models scripted in Blender (`tools/data/music/build_touge_*.py`, exported to `assets/music/`), photo
  textures and real dimensions. The anime mood comes from light and colour: blue moonlight, warm lamps, red tail lamps.
- Repeated scenery is instanced: TreeFX for trees, one library KN5 with CSP Lua placements for models.

## Non-goals

- Changing the road: no fixed hairpin sequences and no copy of a real pass.
- Live drives (Radio and playlists), weather and season variants.
- Eurobeat: the driver's own song plays.

## Anti-goals

- Original names, logos, characters, liveries or the lettering of the tofu shop. Shops, signs and cars are our own.
- Neon, billboards and arches everywhere. The charm is a quiet, dark, ordinary road.
- An evenly lit road. If every bend has a lamp, the headlights no longer matter.
- Moving existing songs to another design: `songmars.PLANETS` stays as it is.

## Approaches

1. **Real models with the mood of the anime** (chosen by the user). Fits AC's realistic cars and reuses the terrain,
   lamps, window lights and instancing of Alpine and Favelas.
2. **Cel shading.** More striking, but it needs shaders for every surface, and AC's cars would look foreign in it.
3. **An autumn day on a Japanese pass.** Simpler and pretty, but loses the night.

## The drive

| Place | What stands there |
|---|---|
| Start | Rest area on the pass: a small filling station and workshop bays as the pit lane, drinks machines, parked coupes |
| Forest | Cedars up to the road, undergrowth, moonlight, banks of mist |
| Uphill side | Concrete slope frames and block walls, a drainage channel |
| Valley side | White steel guardrail with reflectors, a view between the trees |
| Bends | Orange convex mirrors, red and white chevrons, groups of spectators with torches |
| Outlooks | The lights of the towns on the plain far below |
| Landmarks | A shrine with a red torii and stone lanterns, an old tunnel in orange light |
| Finish | A village, dark except for one shop front where the tofu is being made |

The city lights, drinks machines and concrete slopes come from general knowledge, not from the sources read.

## Phases

1. **Road, forest, night.** Design key, terrain, asphalt with worn white and yellow lines, channel, guardrail, walls,
   cedars, start hour. First version to drive.
2. **Roadside models.** Mirrors, chevrons, posts, lamps, drinks machines, slope frames.
3. **Rest area.** Pit buildings, gates, parked cars.
4. **Landmarks.** Shrine, village with the tofu shop, spectators.
5. **Distance and air.** City lights, mist, tunnel.

## Left to the builder

Texture choices, model counts, densities, lamp spacing and exact colours, tuned against AC screenshots.
