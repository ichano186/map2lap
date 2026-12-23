# Grand Prix, steps 2 and 3: road, barriers, pit and grandstands

**Goal:** Replace every borrowed part of the Grand Prix design by its own: road, metre boards, guardrails, tyre stacks,
catch fences, pit building, pit wall, gantries and grandstands.

**Spec:** [2026-12-23-grand-prix-design.md](../specs/2026-12-23-grand-prix-design.md)

**Architecture:** One Blender script models everything as geometry with named finishes. Parts that repeat along the road
lie once in `map2lap_grandprix.kn5`, and `map2lap_grandprix.lua` places them near the camera, as on the Touge. Pit and
gantries bend onto the start straight and go into the track's own KN5.

## Rules

- No part, sign or paint of another design in sight. No real logos, no Formula 1 lettering. Teams and sponsors are invented.
- The collision line is the visible front of the barrier. Boards beside the road have no collision.
- At most 65,535 vertices per mesh; plain colours share one material.
- Route and Circuit both.

## Files

| File | Holds |
| --- | --- |
| `tools/data/music/grandprix_signs.py` | Paints `assets/music/grandprix_signs.jpg`; `CELLS` gives each sign's place |
| `tools/data/music/build_grandprix.py` | `assets/music/grandprix{,_pitlane,_pitwall,_pitstand,_gate}.glb` |
| `src/track/songgpkit.py` | Reads the models: finishes, materials, `pieces(asset)` |
| `src/track/songgproad.py` | Racing asphalt, shoulder, pit floor, rubbered line |
| `src/track/songgpside.py` | Which barrier stands where, boards, stands, marshal posts; the library |
| `src/track/songgppit.py` | `fittings` and `gates` |
| `src/track/map2lap_grandprix.lua` | Places the library |

## Tasks

- [ ] **1. Models.** Sheet and Blender script. Check: every finish is known, bounds fit the pit's frame (x ±96, z 14.4 to
  22.6), the front of every barrier is at z = 0, previews looked at.
- [ ] **2. Barriers** (`songgpside.edges`). Concrete blocks with a fence along the start straight; tyre stacks where gravel
  ends in front of a hard stop; fences on straights and before spectators; guardrail elsewhere. Tests: pieces join end to
  end on the collision line; tyres only behind gravel; none along the garages.
- [ ] **3. Metre boards** (`songgpside.boards`). 150, 100 and 50 m before the turn-in of corners that cost more than 80 km/h,
  200 where the road before is clear for 300 m. Tests: distances; none inside the previous corner; between shoulder and barrier;
  facing the driver.
- [ ] **4. Grandstands** (`songgpside.stands`). Beside the start straight and outside the hardest stops, on graded ground
  behind the fence. Tests: no stand on another leg, no tree in it.
- [ ] **5. Pit and gantries** (`songgppit`). Tests: the divider stays the collision; ten team stands clear of the gantry's leg;
  six start lights; a finish gantry only on a Route.
- [ ] **6. Road** (`songgproad`). Tests: the picture wraps; the rubbered line stays on the road, touches the inside at the apex
  and closes on a lap.
- [ ] **7. Build and look.** Circuit "Grand Prix Test" and Route "Neon Fuzz", photographs, frame rate, then the user drives.
- [ ] **8. Track Studio.** Own parts in `designs.json`, gates and pit in the studio, its tests and the browser build.

## Left for later

Camera towers, video wall, spectator banks, service roads, pedestrian bridge, asphalt before the gravel, floodlights and
music-driven parts.
