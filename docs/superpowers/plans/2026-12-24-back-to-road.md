# Back to the Road Implementation Plan

> **For agentic workers:** Work task by task. Steps use checkbox (`- [ ]`) syntax for tracking. Nothing is built before the user approves.

**Goal:** In offline Practice a car that rolled over or fell off the road stands on the road again, about 30 m before the place where it left it:
by itself after 3 s, or with a key.

**Architecture:** A track script keeps a trail of the places the car drove over cleanly and moves the car back along it. It is loaded from the block
that `weather.install_track` already keeps in every track's CSP config. A small shared structure tells the soundtrack and the live road to ignore this
jump, and carries the controls of the Track Debug app, which is on by default from now on.

**Tech Stack:** CSP Lua (0.2.11), Python standard library, LuaJIT and `lupa` for the tests, unittest.

**Spec:** `docs/superpowers/specs/2026-12-24-back-to-road-design.md`

## Global Constraints

- Only offline Practice. Off in a replay, the pause, the menu, on the results screen, while recording an AI line and on the Garage bench.
- `surfaces.ini` is never changed. Without the physics permission the script stays off.
- Imported Kunos copies (`kunos` in `data/map2lap.json`) get nothing.
- The script is loaded by `[INCLUDE: map2lap_respawn.ini]` inside the weather block, never by an entry of its own (Task 3 says why).
- Exact texts in AC: "Back on the road", "No road to go back to yet". In the app: `Back to the road:`, `Go back now`,
  `Automatic after a rollover or fall`, `Only in offline Practice, on Map2Lap tracks started with Play`.
- Work in a worktree from local `main`, with links to `.venv`, `ui/node_modules` and `out/weather-lua-tests`. Never stage the links. The main folder has
  open changes in `server.py`, `test_songplayback.py`, `docs/music.md` and `src/web`: merge once they are committed.
- Test first. Run only the test files of the task, no full suites. Commit only when the user asks.
- `.venv` has no `lupa`, so `test_track_debug` skips all its tests, and `check.py` says PASSED without a word about it. It also runs the tests inside
  `engine/tests`, so a relative path leads nowhere. Always: `PYTHONPATH="$PWD/out/weather-lua-tests" .venv/bin/python tools/check.py test_track_debug`.
  Before trusting it, see the new tests fail.

## Review Focus

- The key right after Esc → pits: the trail must be empty, or the car lands kilometres away. (Task 1)
- One return that reports two jumps, or reports late: the trail, the song and the live road must all survive it. (Task 1, 2)
- A roof landing in the pause or in a replay of it. (Task 1)
- A song built again after a Play: no second version, or the lap records are gone. A build with one script less is still a new version. (Task 3)
- A track without `data/map2lap.json`, such as a song or a live drive: no error, and `GRAVEL` counts only with an AI line. (Task 1, 3)
- The app without the script and the script without the app: both work, neither shows an error. (Task 4)
- The app reaches people who never chose it: no AC folder made up, no other author's app overwritten, off stays off. (Task 5)

---

### Task 0: Measured in AC first

- [x] Done on 2026-12-24. The results are in the spec under *Measured in AC*. Nothing there stands against the design. Two things follow for Task 1: the
  heading is `-look`, and the fuel is put back only after the jump is reported. Time alone tells the own jump apart, so no position is compared.

### Task 1: The script

**Files:** Create `src/track/map2lap_respawn.lua`, `engine/tests/respawn.lua` (a small AC for LuaJIT, as `songlive.lua`), `engine/tests/test_respawn.py`.

**Produces:**
```lua
-- The same layout in every script that opens it (Task 2, 4). Memory starts at zero.
local shared = ac.connect({ac.StructItem.key('Map2LapReturn'),
  at=ac.StructItem.float(),        -- sim.gameTime of the last own jump, -1 before the first; written before the car moves
  presses=ac.StructItem.int32(),   -- the app counts up, the script acts on a change
  off=ac.StructItem.boolean(),     -- the app: no automatic return
  ready=ac.StructItem.boolean()},  -- the script: it works in this session
  false, ac.SharedNamespace.TrackScript)
local key = ac.ControlButton('map2lap/Back to road', {keyboard={key=ui.KeyIndex.Back}, gamepad=ac.GamepadButton.RightThumb})

local STEP, GAP, KEEP, BACK = 5, 10, 300, 30     -- m
local ROOF_S, OWN_S = 3, 0.5                     -- s with fewer than two loaded wheels; s in which a jump is our own
-- trail[i] = {pos=vec3, look=vec3, s=metres driven, without gaps}
```
Rules the spec leaves to the code:
- Time comes from `sim.dt`, which is 0 in the pause. The key and `presses` are read every frame, so a press at the wrong moment is lost.
- "Driving forwards" needs 1 m/s: `velocity · look > cos(10°) · speed`.
- At most 100 places. Gaps add no metres, so the 300 m alone would not limit a drive full of slides.
- `GRAVEL` outside an Area: `ac.hasTrackSpline()` and `abs(ac.worldCoordinateToTrack(wheel).x) <= 1`.
- Order of a return: `shared.at`, `resetCarState`, `setCarPosition`, `setCarVelocity(0)`. `setCarFuel` follows in the own jump's callback: the move takes
  effect a frame later and would overwrite it.
- `setCarPosition` gets `-look`.
- In the callback `car.position` may still be the old one. Nothing there may rely on it.
- One `ac.log` line per return: from where, to where, by key or by itself.

- [x] Tests, automatic: 2.9 s on the roof do nothing, 3 s move the car; two loaded wheels in between start the time again; `off` stops it, the key still works.
- [x] Tests, target: 30 m back along the trail with a nearer hairpin above; a second press goes 30 m further; after a fall and 5 m below it is 25 m before
  the edge; missing ground takes the next older place; an empty trail moves nothing and shows the message only after a press.
- [x] Tests, places: grass, a slide, reversing and a bank of 30° leave none; gravel in an Area, between the side limits, beside them and without a line.
- [x] Tests, jumps: a foreign jump and a session start empty the trail; the own one does not, reported twice within 0.5 s.
- [x] Tests, silence: replay, pause, menu, results, Race, Hotlap, online, recording, bench, `physics.allowed()` false: the car is never moved.
  `ready` is false where the session or the missing permission is the reason, and stays true in the pause and in a replay.
- [x] Tests, app: a change of `presses` moves the car once, the number found at the start moves nothing. The fuel is the same afterwards,
  with a test host that sets it to the start value one frame after `setCarPosition`, as AC does.
- [x] Run (fail), implement, run (pass): `.venv/bin/python tools/check.py test_respawn`

### Task 2: The song and the live road go on

**Files:** Modify `src/track/map2lap_soundtrack.lua` (l. 95), `src/track/map2lap_live.lua` (l. 1129), `engine/tests/test_songplayback.py`, `engine/tests/songlive.lua`.

**Consumes:** `Map2LapReturn` from Task 1. Both listeners start with `if sim.gameTime - back.at < 0.5 then return end`.

- [x] Both test hosts get `gameTime`, `int32` and a structure of its own for this key. Today `ac.connect` hands out one table for almost every key.
- [x] Tests: a jump 0.1 s after `at` keeps the song's position and the live road's meshes; a second one at 0.4 s too; one at 0.6 s starts both over;
  with `at` at zero (no return script) everything is as before.
- [x] Run (fail), implement, run (pass): `test_songplayback`, `test_songlive`.

### Task 3: Into the tracks

**Files:** Create `src/app/backtoroad.py`, `engine/tests/test_backtoroad.py`. Modify `src/app/weather.py` (`install_track`),
`engine/tests/test_songplayback.py`, `engine/tests/test_play_clock.py`.

**Produces:**
```python
# backtoroad: imports the standard library and app.paths only, weather imports it
install(track: str | Path) -> bytes     # writes extension/map2lap_respawn.lua and .ini, returns b"[INCLUDE: map2lap_respawn.ini]\n";
                                        # b"" for an imported Kunos copy, which gets no files
```
`weather.install_track` puts that line into its block behind the season's. Every caller has it with that: Play, a new build, an Editor save, a lobby. The script
itself stays off online. `server.py` and `musictrack.py` need no change.

Why in the block: `_same_stage` and `_own_config` already leave it out. An entry of its own makes `_same_stage` take the same song for a new version. Comparing
with `_own_config` there instead would hide that a new build has one script less. Both were tried on small folders with the real functions.

- [x] Tests: installing twice gives one line; a missing `ext_config.ini` or `map2lap.json` is no error; an older script is replaced; `surfaces.ini` stays
  byte for byte; a track with `kunos` gets neither line nor files, and loses the line if it had one; `_own_config` is the same before and after.
- [x] Tests in `test_songplayback.py`: build, install, `weather.install_track`, build again: the same folder name. A changed route and a build with one script
  less each give a new one.
- [x] Test in `test_play_clock.py`: Play leaves the script and its line in the track. A Kunos original (`stock`) gets nothing.
- [x] Run (fail), implement, run (pass): `test_backtoroad`, `test_weather`, `test_songplayback`, `test_play_clock`.

### Task 4: The controls in the Track Debug app

**Files:** Modify `src/acapp/TrackDebug/TrackDebug.lua`, `manifest.ini` (both 1.5), `engine/tests/test_track_debug.py`, `ui/src/components/SettingsDialog.tsx` (the text).

**Consumes:** `Map2LapReturn` and the key's name and defaults from Task 1.

**Produces**, below the mark key, always visible:
```
Back to the road:  [key field]  [Go back now]
[x] Automatic after a rollover or fall
Only in offline Practice, on Map2Lap tracks started with Play      <- only while the controls are grey
```
- The switch lives in `ac.storage` and is written to `shared.off` when the app starts and at each click.
- With `shared.ready` false, the button and the switch are inside `ui.pushDisabled()` / `ui.popDisabled()`. The key field stays usable.
- The manifest gets `[CORE] LAZY = NONE`, as Stage Mix has it: the saved switch must reach the script before anyone opens the window.

- [x] Tests: a click counts `presses` up by one; the switch writes `off` and is still off after loading the app again; both are greyed out without `ready`,
  and only then the reason stands below; marks and recordings work as before.
- [x] Run (fail), implement, run (pass) with the command from *Global Constraints*.
- [x] Settings text: one sentence on the new controls. `src/web` is built in the worktree: main's changes there are committed.

### Task 5: The app is on by default

**Files:** Modify `src/app/settings.py`, `src/app/debugapp.py`, `src/server.py`, `src/generator.py`, `ui/src/types.ts`, `ui/src/components/SettingsDialog.tsx`,
`ui/e2e/settings.e2e.ts`, `ui/e2e/server.py`, `src/acapp/TrackDebug/TrackDebug.lua`, `engine/tests/test_track_debug.py`, `engine/tests/test_ac_folder.py`,
and the setting's name in `test_aimargins.py` and `test_circuit_build.py`.

- The setting gets a new name, `track_debug`, with `True` as default. `settings.save` writes every value, so `debug_app: false` stands in the file of anyone
  who ever changed any setting. A new default under the old name would reach new users only.
- The old value is not read. Whoever had switched the app off gets it once more, and from then on off stays off.
- `debugapp.sync` installs only into a folder with `content/tracks`. At every start it gets Steam's default path when no AC was found, and today it
  would create that folder.
- `debugapp.sync` leaves an app of the same name by someone else alone when installing too, not only when removing.
- The mark key has no default any more: `ac.ControlButton('map2lap/Track Debug mark')` without F10. An accidental press would leave a screenshot and a
  folder in the documents of people who never asked for the app. The key field and the **Mark** button stay. CSP keeps a key only once the driver
  has set it, so whoever used the default F10 has to set it once.
- The return key keeps its defaults, Backspace and the right stick.

- [x] Tests: no `settings.json` and one with `debug_app: false` both give on; off is still off after another setting is saved; no folder is made
  without AC; another author's app stays byte for byte; our older one is replaced; the mark key is opened without defaults, and **Mark** still marks.
- [x] Run (fail), implement, run (pass): `test_ac_folder`, `test_aimargins`, `test_circuit_build`, `test_track_debug` (with the path from *Global Constraints*), and
  `settings.e2e.ts` alone.

### Task 6: Documents

- [x] `README.md` (*Found a broken road or bridge?*) and `docs/ac-reports.md`: the app is there from the start, no longer something to enable.
  Marking goes by the **Mark** button, or by a key set in the app. F10 also goes from the Settings text, `debugapp.py` and the comments in `TrackDebug.lua`.
- [x] `docs/ac-plugins.md`: a row for the script, and under *Rules and traps* why it runs ahead of AC's own rescue and never turns that off.
- [x] `docs/music.md`: the shared structure, and that a new listener for jumps has to look at it.
- [x] `docs/ac-reports.md`: the controls in the app, and that a track from before 2026-11-24 has to be built again for them. `GLOSSARY.md`: **Trail**, one sentence.

### Task 7: In AC

About 3 minutes a run. Say so before, close AC after each run, restore the track's files.

- [x] **One run by script** with the finished script and the probe's rollover on `m2l_heiligenblut_short`: by itself after 3 s, then twice by key.
  The fuel has to be the same afterwards.
- [ ] **The user drives:** Heiligenblut Short (a fall in the hairpins, on and under a bridge, the car on its side), a song Route (the song plays on, the finish still
  takes the time), a Studio track without an AI line. Also: F10 does nothing, change the key in the app and see whether it works at once,
  and switch the automatic return off, restart AC and roll over without opening the app's window.
- [ ] Put what was found into the spec's list "Open until driven in AC", then ask whether to merge.
