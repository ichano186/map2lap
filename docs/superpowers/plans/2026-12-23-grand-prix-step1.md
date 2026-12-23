# Grand Prix step 1: run-off, gravel and plain barriers

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One installed Circuit with gravel wedges, near and far barriers and gravel that slows a car, for the user to
drive before any model is made.

**Architecture:** A pure module turns the deck into corners and run-off widths. The song builder uses these widths in
place of the constant 12 m, and the design's own terrain module lays grass and gravel bands up to a plain barrier.

**Tech Stack:** Python 3.14, NumPy, unittest, the song builder in `src/track`.

**Spec:** [Grand Prix song design](../specs/2026-12-23-grand-prix-design.md), order of work 1

## Global Constraints

- The lap keeps its course. Other designs build identical files.
- Straights 4 to 12 m of grass, changing over at least 150 m. Inside 8 to 30 m of grass. Outside about 25 to 60 m.
- Grass strip of 1.5 to 3 m between shoulder and gravel. Gravel `trap`: friction 0.80, damping 0.1.
- Too little room narrows the run-off, never the road.
- `grandprix` has no `autoSlot`. No Alpine parts in sight; this step uses plain shapes.
- Lengths in metres, docstrings say "Pure." without side effects, numbers get their physical reason.

## Review Focus

- A lap with fewer than three corners or one long straight: it builds, with grass only. (Task 1)
- An S with corners 40 m apart: both wedges stay on their own side and the barrier has no kink. (Task 1)
- A corner that crosses the start line: the widths match at the lap seam. (Task 1)
- A corner right after the pit exit: the pit apron and its divider keep their place. (Task 1)
- A steep bank beside 60 m of run-off: no step under a tyre and no ground through the gravel. (Task 2, Task 3)

## Files

| File | Responsibility |
|---|---|
| Create `src/track/songgprunoff.py` | Speeds, corners, widths and band edges. Pure. |
| Create `src/track/songgp.py` | Terrain, ground bands and plain barrier of the design |
| Create `engine/tests/test_songgp.py` | Tests of both |
| Modify `src/track/songroute.py` | `fields` and `_room` take the largest width |
| Modify `src/track/songscenery.py`, `src/track/songalpine.py` | Optional easing of the bank beyond the shoulder |
| Modify `assets/music/designs.json`, `src/track/songdesign.py`, `src/track/songmars.py`, `src/track/songtrack.py` | The design's entry |

---

### Task 1: Corners and run-off widths

**Files:** create `src/track/songgprunoff.py`, `engine/tests/test_songgp.py`

**Interfaces:**
- Consumes: `songwear.curvature(distance, centre, right)`, `songwear.bends(distance, signed, radius, shortest)`,
  `songpit.PitLane` with `deck.distance`, `deck.centre`, `deck.right`, `width(distance)`, `circuit`.
- Produces: `Corner(start, end, inside, approach, slowest)`, metres and m/s, `inside` -1 left or 1 right.
  `speeds(distance, signed, circuit) -> ndarray`, `corners(pit) -> list[Corner]`, `reach(corner) -> float`,
  `widths(pit, free, seed) -> ndarray (rows, 2)` as (left, right), `trap(pit, width) -> ndarray (rows, 2, 2)` with the
  inner and outer edge of the gravel in metres from the shoulder, equal where there is none.

- [ ] **Step 1: Write the failing tests** on a synthetic lap of two 900 m straights and two half circles of 60 m radius
  (right-hand), plus an S of two 90 degree bends of 50 m radius 40 m apart:

```python
self.assertTrue(all(c.inside == 1 for c in corners(lap)))
self.assertGreater((c.approach-c.slowest)*3.6, 80.)
self.assertAlmostEqual(width[apex, 0], 60., delta=3.)            # outside, a hard stop
self.assertTrue(((width[apex, 1] >= 8.) & (width[apex, 1] <= 30.)).all())
self.assertTrue(((width[straight] >= 4.) & (width[straight] <= 12.)).all())
self.assertLess(abs(np.diff(width, axis=0)).max()/2., .5)        # the barrier turns by less than 27 degrees
np.testing.assert_allclose(width[0], width[-1], atol=1e-6)       # the lap seam
np.testing.assert_array_equal(widths(lap, np.full((n, 2), 5.), "s") <= 5., True)
np.testing.assert_allclose(width[garages, 1], songscenery.FIELD) # the pit keeps its own strip
self.assertTrue((gravel[straight, :, 0] == gravel[straight, :, 1]).all())
self.assertTrue(((gravel[apex, 0, 0] >= 1.5) & (gravel[apex, 0, 0] <= 3.)).all())
self.assertEqual(corners(straight_only), [])
```

- [ ] **Step 2:** Run `.venv/bin/python tools/check.py test_songgp`. Expected: FAIL, no module `songgprunoff`.
- [ ] **Step 3: Implement.** Speeds: 80 m/s at most, 1.5 g sideways, 1.2 g braking, 5 m/s² fading to nothing at top speed,
  two laps on a Circuit. These are the values the references were classified with. `reach`: 25 m plus 0.25 m per km/h
  lost, at most 60. A wedge opens from 60 m before the bend to its middle and closes after its end at one metre per
  three and a half. Take the largest width where wedges of one side overlap, then `free`, then limit the slope.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit "Work out corners and run-off widths for a race track".

### Task 2: Wide, level run-off in the shared geometry

**Files:** modify `songroute.py` (`_room`, `fields`), `songscenery.py` (`field_edges`, `_shoulders`, `scenery`),
`songalpine.py` (`raised_verge`); test `test_songgp.py`

**Interfaces:**
- Produces: `songroute.fields(centre, edge, limit=FIELD, circuit=False)`. `songscenery.field_edges(centre, edge,
  pit_width=0., field=FIELD, ease=None)`. `ease`: metres over which the bank fades beyond the shoulder; height
  `slope*ease*(1-exp(-t/ease))` at `t` metres. The same keyword on `_shoulders`, `scenery` and `raised_verge`.

- [ ] **Step 1: Write the failing tests:**

```python
rim = songscenery.field_edges(centre, edge, field=60., ease=6.)[0]
self.assertLess(abs(rim[:, 1]-shoulder[:, 1]).max(), .05*6.+.01)      # 5 % bank: 0.3 m, not 3 m
np.testing.assert_array_equal(songscenery.field_edges(centre, edge, field=12.),
                              songscenery.field_edges(centre, edge, field=12., ease=None))
self.assertGreater(songroute.fields(centre, edge, 60.).max(), 50.)
np.testing.assert_array_equal(songroute.fields(centre, edge), before)  # golden array stored by the test's setup
```

- [ ] **Step 2:** Run `tools/check.py test_songgp`. Expected: FAIL, unexpected keyword `ease`.
- [ ] **Step 3: Implement** with defaults that take today's path unchanged.
- [ ] **Step 4:** Run `tools/check.py test_songgp test_songalpine test_songtouge test_songredwood test_songtrack`. Expected: PASS.
- [ ] **Step 5:** Commit "Let a song design ask for wide run-off that levels out".

### Task 3: The design's ground, gravel and barrier

**Files:** create `songgp.py`; modify `designs.json`, `songdesign.py`, `songmars.py`, `songtrack.py` (`surfaces`); test
`test_songgp.py`, `test_songdesign.py`, `test_server_music.py`, `test_studio_effects.py` (their lists of designs)

**Interfaces:**
- Consumes: Task 1 `trap`, Task 2 `ease`.
- Produces: `songgp.LAYERS, GRADE, STEEPEST, CONFIG, EASE = 6.`, `relief`, `landscape`, `finish`, `write` with the
  signatures of `songtouge`. `songgp.verge(pit, sides, width, slots, extent) -> list[Node]` with meshes `1GRASS_gp_verge_*`,
  `1GRAVEL_gp_trap_*`. `songgp.barrier(pit, sides, material) -> list[Node]`, a plain 1.05 m wall `nocol_gp_barrier_*` on the
  collision line. `songtrack.surfaces("grandprix")` with the trap values.

- [ ] **Step 1: Write the failing tests:** both bands share their seam vertices exactly; every band triangle faces up; the
  ground lies more than 0.1 m below road and bands; the barrier's foot is within 1 cm of `field_edges`; no tree within 4 m
  behind it; and

```python
self.assertIn("FRICTION=0.8\nDAMPING=0.1", gravel_section(songtrack.surfaces("grandprix")))
self.assertEqual(songtrack.surfaces("alpine"), make_track_folder.SURFACES)
self.assertNotIn("grandprix", songmars.PLANETS)
```

- [ ] **Step 2:** Run `tools/check.py test_songgp test_songdesign`. Expected: FAIL, unknown design.
- [ ] **Step 3: Implement.** Relief: gentle hills up to about 90 m, level for 80 m from the road. Trees from the shared
  models, none closer than 4 m behind the barrier. Gravel wears the `Gravel043` scan.
- [ ] **Step 4:** Run `tools/check.py test_songgp test_songdesign test_server_music test_studio_effects`. Expected: PASS.
- [ ] **Step 5:** Commit "Add the Grand Prix design with gravel traps and plain barriers".

### Task 4: Build, measure and hand over

**Files:** modify `songtrack.py` (`_write`: widths, ease, plain pit from `songpit.fittings`, no SLOW paint); create
`tools/circuit_runoff.py` and its line in `tools/README.md`; test `test_songgp.py`

**Interfaces:**
- Produces: `circuit_runoff.py [<track> ...]` prints metres to the barrier on straights, inside and outside corners for
  installed Kunos circuits and song Circuits, as in the spec's table.

- [ ] **Step 1: Write the failing test:** `songtrack.build_song` on the bundled Jupiter analysis, `kind="circuit"`,
  `design="grandprix"`: the zip holds `1GRAVEL_gp_trap_` and `1GRASS_gp_verge_` meshes, and the lap rows equal those of an
  Alpine build of the same song.
- [ ] **Step 2:** Run `tools/check.py test_songgp`. Expected: FAIL, no trap meshes.
- [ ] **Step 3: Implement** the assembly and the tool.
- [ ] **Step 4:** Run `tools/check.py --fast`. Expected: PASS. Build Alpine from Jupiter on `main` and here and compare with
  `tools/compare_kn5.py`. Expected: identical.
- [ ] **Step 5:** Check that no Map2Lap build and no AC is running. Install Jupiter as "Grand Prix Test" with an AI line. Run
  `circuit_runoff.py` on it. Expected: inside the spec's ranges.
- [ ] **Step 6:** Let one AI car drive a lap (`tools/ai_race.py`, about three minutes). Expected: a clean lap. Close AC.
- [ ] **Step 7:** Commit "Build the first Grand Prix circuit". Tell the user the track's name and what to try: brake late into
  the gravel, cut a corner over the grass, touch a near and a far barrier. Wait for their feedback before step 2.
