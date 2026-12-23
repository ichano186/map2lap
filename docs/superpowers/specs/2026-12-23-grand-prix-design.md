# Grand Prix song design

A permanent Formula 1 circuit of today for Circuits and Routes, with gravel traps after Mugello and the green, wooded
hills of Spielberg. It is the first song design whose theme is the race track itself.

## What a driver sees

Dark asphalt between white edge lines and red and white kerbs. On the straights the guardrail stands close, behind a few
metres of grass. Before a corner the 150, 100 and 50 metre boards count down, the barrier runs straight on, the road
turns away from it, and a wide bed of gravel opens in between, with tyre stacks at its far end. The start straight has
a pit wall with team stands, garages with a race control tower, grandstands and a light gantry. By day it lies in
sunlit meadows and forest. At 21:00, the hour song tracks start at, floodlight masts light the whole lap.

## Decided with the user

- A classic race track in the style of Formula 1, with metre boards before corners, protective barriers and a pit wall.
- Run-off differs by place and side: gravel outside a corner, grass inside, wider at fast corners. The guardrail is
  sometimes near and sometimes far away.
- References: Monza, Hungaroring, Spielberg. Mugello for the mix of gravel and grass.
- Green hills with forest, floodlights when it is dark.

## Reference measurements

Cross sections every 5 m of ten Kunos circuits (Monza, Spa, Silverstone, Imola, Mugello, Barcelona, Red Bull Ring,
Zandvoort, Nürburgring GP, Brands Hatch), from the edge of the road to the first wall. Hungaroring is not installed.

| Place | Metres to the barrier |
|---|---|
| Straight | median 4 to 13 per circuit |
| Inside of a corner | median 6 to 41 per circuit, mostly grass |
| Outside, after hard braking | at its widest: median 60, middle 80 % from 24 to 102 |
| Outside, fast corner with little braking | at its widest: median 28, middle 80 % from 5 to 62 |

Most gravel starts behind a strip of grass, opens in the braking zone, is widest outside the corner and ends in a point
at the exit. In an S it changes sides. Narrow asphalt tracks for marshals and recovery vehicles cross it.

Song Circuits have the room: of 209 corners in 16 songs at the default settings, one has slightly less than 60 m free
outside. Of 424 Route corners, 15 % have less than 60 m and 7 % less than 30 m.

## Approaches

1. **A wedge per corner on the unchanged lap** (chosen). Each side gets its own width at every deck row, which
   `songscenery.field_edges` already accepts. The lap stays the same as in every other design.
2. **A lap laid out with more distance between its parts.** Rejected: the measurement shows that the room is there.
3. **The present 12 m strip with new models beside it.** Least work, but every corner would look alike and the barrier
   would never leave the road. That is the opposite of what the user asked for.

## Run-off

- **Straights:** 4 to 12 m of grass. The width changes in long stretches of at least 150 m, never in a zigzag.
- **Inside:** 8 to 30 m of grass, limited by the turn radius.
- **Outside:** the barrier follows the direction of the approach while the road turns away. The target width grows
  with approach speed and speed lost, about 25 m at a fast bend and up to 60 m at a hard stop. It closes again after
  the exit at a shallow angle.
- **Bands from the road outward:** shoulder with kerb, 1.5 to 3 m of grass, gravel, a narrow strip of grass, barrier.
  The one or two hardest stops of a lap get asphalt first and gravel behind it, like Monza's Parabolica.
- **Too little room:** the wedge narrows, never the road. Route keeps its present share of the free room
  (`songroute.fields`), with a higher maximum for this design only.
- **Slope:** the strip starts at the road's bank and eases to nearly level. Continuing a 5 % bank over 60 m would lift
  the barrier by three metres.
- **Pit side:** unchanged beside the garages and their access roads.

Gravel uses the values of Kunos' `SAND`: friction 0.80 and damping 0.1. The gravel of the other song designs has 0.75
and 0.02 and barely slows a car. They keep their values.

## Parts, all this design's own

- **Road:** racing asphalt with a rubbered line, repair joints and white edge lines, no lane lines. Traffic keeps its
  lanes, because its plan comes from the geometry and not from the paint. The painted SLOW warnings are left out;
  the metre boards replace them.
- **Metre boards:** 150, 100 and 50 before the turn-in of corners that cost more than 80 km/h, and 200 where the
  approach is long enough. Outside the road, without collision. A board is left out where the previous corner is closer
  than its distance.
- **Barriers:** three-rail guardrail, with catch fence on straights and in front of spectators. Strapped tyre stacks in
  front of it at the end of a gravel trap. Concrete wall along the start straight. The collision wall stands exactly
  at the visible barrier.
- **Pit:** concrete pit wall with fence, covered team stands with screens and openings for pit boards. Twenty garages in
  the colours of ten invented teams, a lounge floor above, a race control tower at one end.
- **Start and finish:** light gantry with AC's start lights, a painted grid, a finish line. Route gets its own finish
  gate.
- **Trackside:** grandstands at the start and at the hardest corners, grass banks with spectators, marshal posts with
  light panels, corner numbers, camera towers, video wall, advertising hoardings, service roads, a pedestrian bridge.
- **Landscape:** mown grass near the track, meadows, wooded hills and a few distant farms.
- **Light:** floodlight masts behind the barrier around the whole lap, on at dusk. Their brightness is constant.
- **Music:** screens, light panels and flags on the stands follow the song's energy gently. Nothing flashes on a beat.

All teams and sponsors are invented. No real logos, no Formula 1 lettering.

## Non-goals and anti-goals

- No change to the course of a lap or to any other design. Other designs build the same files as before.
- No copy of a real circuit and nothing taken from Kunos' models. They are measured, not used.
- No parts from Alpine or another design in sight. Trees may come from the shared tree models.
- Not in the automatic choice of a Circuit's world: existing songs keep the world they have.
- No second set of rules for Track Studio. It reads the same widths and bands from the catalogue.

## In the code

The design follows the [shared catalogue](../../music.md#shared-designs). Everything that is data goes into its entry in
`designs.json`, which Song tracks and Track Studio both read: terrain, road, pit, gate, rail, layers, effects and, new, the
run-off widths and bands and the gravel response `trap`. Code that a later design could use reads these fields and does not
ask for the design's name. Track Studio already has surfaces, widths, kerbs and barriers per section and side, and painted
ground. In Studio the catalogue's run-off becomes their automatic values, and what the author enters still wins.

The ID is `grandprix`, the name Grand Prix (`songdesign` derives the ID from the name), the group Earth. Own modules
`src/track/songgp*.py`, own Lua scripts, own
Blender builders in `tools/data/music/`. These shared files gain an entry or a branch for this design and nothing else:
`designs.json`, `songtrack.py` (run-off widths, surfaces, assembly), `songdesign.py`, `songmars.py`, `songroute.py`
(maximum width), `songscenery.py` and `songalpine.py` (a wide verge that levels out, off by default), `songwear.py` and `map2lap_roadwear.lua` (no SLOW), `songobjects.py`, `musictrack.py`,
`get_textures.py`, the Studio tools and `ui/src/studio`. Any further shared change is told to the user first.

## Order of work

1. **Run-off, gravel and barriers in plain shapes** on one Circuit. The user drives it before any model is made.
   This settles what is untested: terrain at 60 m, the AI line, and how the gravel slows a car.
2. Road, kerbs, metre boards, finished barriers and tyre stacks.
3. Pit, pit wall, gantry and grandstands.
4. Landscape and trackside life.
5. Floodlights and the parts that follow the music.
6. Route, Track Studio with its automatic run-off, the picture in the design chooser, `docs/music.md`.

## Done when

- A Circuit and a Route are built, installed and driven by the user.
- The built Circuit, measured like the references, lies in their range on straights, inside and outside.
- An AI car drives a clean lap, and a car that misses a braking point is slowed by gravel before it reaches the tyres.
- 60 fps on the reference machine, by day and at 21:00.
- Another design built from the same song before and after the change has identical files.

## Left to the builder

Exact widths within the ranges, spacing of masts and marshal posts, team colours and names, textures and mesh budgets.
