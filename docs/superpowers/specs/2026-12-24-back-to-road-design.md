# Back to the road after a rollover

Status: decided with the user, findings of two reviews worked in. The calls were measured in AC, nothing is built yet.

## Intent

In offline Practice a car that rolls over or falls off the road stands again on the road, shortly before the place where it left it.
Today AC sends it to the pits, which on a real road are the start grid, and the driver has to drive the whole way again.

## Goals

- Automatic after a rollover or a fall, and with a key when the car stands on its wheels in the valley.
- Works without an AI line: Areas and most Studio tracks have none.
- The car comes back to the road it left, also in stacked hairpins and under bridges.
- The song keeps playing.
- New tracks have it from the build on, installed ones get it at the next Play, without a rebuild. Only builds from before 2026-11-24 need one (see Physics permission).

## Decided with the user

- The track script does the work, so every driver has it. The Track Debug app holds the controls.
- The key is Backspace, and pressing the right stick on a gamepad. Both are free in the present `controls.ini`. The left stick steers and
  would be pressed by accident.
- The Track Debug app is on by default, for present users too. It can be switched off in Settings as before.
- Its mark key has no default any more. Today it is F10, and an accidental press would leave a screenshot and a folder behind.
- The car is repaired and keeps its fuel.
- No switch in the Play dialog. The automatic return is on in offline Practice and can be turned off in the app.

## Not part of this

- Race, Hotlap and online sessions. They stay as they are, the retirement of rolled AI opponents included.
- Kunos tracks: Play writes no scripts into them.
- Imported copies of Kunos tracks (`kunos` in `data/map2lap.json`), for now. Play treats them like our own tracks, but they lack the physics
  permission and their surfaces have other keys, such as `CONCRETE` and `PITS`.
- Recording an AI line and the Garage test bench. A jump would spoil the recording or the measurement.
- An automatic return for a car that stands on its wheels. A script cannot tell being stuck from having stopped.

## What happens today

Read in `acs.exe` with its symbols and in CSP 0.2.11, which replaces AC's function (`RaceManager::resetInvalidStateCarsToPits`):

- The timer runs while fewer than two wheels carry load and the car is tilted by more than 60° or slower than 36 km/h.
- After 5 s the car goes to the spawn set `PIT`. Two loaded wheels set the timer back to zero.
- `AUTOFLIP_RECOVERY=0` in AC's `system/cfg/options.ini` turns this off for every track.

CSP has two keys of its own for offline Practice, *Reset car* (30 m back) and *Reset & step back* (300 m). They look up the nearest
point of the AI line and subtract the distance.

## Approaches

1. **CSP's reset** (`ac.resetCar`). Little work. It needs an AI line, takes the nearest point even when that is the road one hairpin
   below, and wraps to the end of an A–B route within its first 30 m. A track script cannot call it, so it would need an app.
2. **Own places on the AI line.** The same gaps without a line.
3. **A trail of the places the car itself drove over.** Needs no line, and the car has been on that very road. **Chosen.**

Where it runs: a **track script**, not the Track Debug app. CSP lets a script move the car only if the track's `surfaces.ini` allows that kind of
script, and ours allow track scripts. A switch for apps (`ALLOW_APPS`) is in CSP's DLL but not in its documentation. It would have to go into
every track and, by its name, would hold for every installed app. The return also has to work for a driver who switched the app off.

## Behaviour

### The trail

Every 5 m the script keeps the car's place and heading if the car drives cleanly:

- All four wheels carry load on a road surface.
- It drives forwards, and its nose points within 10° of its movement. That leaves out slides and reversing.
- It is tilted by less than 26° (`up.y` over 0.9). That covers the steepest roads with their crossfall. A car could not stand still in a
  steep bank or a loop.

The trail holds the last 300 m. A session start empties it, and so does every jump of the car that is not the script's own (`ac.onCarJumped`):
Esc and back to the pits, or AC's own rescue. Otherwise the key would send the car from the pits back to where it was, kilometres away.

A step of more than 10 m between two places is a gap: the car slid, flew or fell there. Its length does not count as driven. Otherwise a
fall onto the hairpin below would use up the 30 m, and the car would return to the very edge it fell from.

**Road surface** means the wheel's section in `surfaces.ini`, read by its `KEY`. `surfaceValidTrack` is no use here, because our file marks
grass and gravel as valid track too.

| Key | Counts as road |
|---|---|
| `ROAD`, `KERB`, `PIT` | always |
| `GRAVEL` | in an Area (`area` in `data/map2lap.json`); elsewhere only between the side limits of the AI line |
| `GRASS` | never |

`GRAVEL` is an unpaved road, but also loose ground, rock and the run-off of song tracks. Without a line outside an Area it does not count,
so on an unpaved road there the car returns to the last asphalt.

### When it acts

- **By itself:** fewer than two wheels carry load for 3 s. This includes every case of AC's own rule and is 2 s ahead of it. A jump of
  3 s would be 11 m high, so ordinary crests do not trigger it.
- **By key, or by the button in the app:** at once, in any position.
- **Never in a replay, in the pause, in the menu or on the results screen.** No place is kept there, the 3 s stand still, and a press is
  forgotten and not made up for later. A replay of a rollover would otherwise move the car.

### Where the car goes

- To the newest place at least 30 m before the end of the trail, measured along the trail without its gaps. This is CSP's distance too.
- The newer places leave the trail, and the used one becomes its end. Pressing the key again therefore goes another 30 m back.
- A ray from 1 m above the place must find ground within 3 m. Otherwise the next older place is tried. Live tracks remove road behind the car.
- With no place left, the car stays where it is. After a press a short message says "No road to go back to yet", or the key would seem broken.
  The automatic case ends in the pits after 5 s, as today. AC's own rescue stays on as this safety net, so nothing calls
  `ac.disableCarRecovery`.

The car stands still, faces its former heading, is repaired and keeps its fuel. A short message says "Back on the road".
CSP invalidates the current lap with each of these calls, and this cannot be avoided.

### The song

`map2lap_soundtrack.lua` starts over at every jump of the car outside a Race. After a return in the middle of a route the song would begin
again or stay silent. The return script therefore announces its jump in a shared structure, and the soundtrack ignores jumps within half a
second of it. A window of time and not "the next jump": by CSP's documentation a reset of the car's state counts as a jump too, so one
return may report two. The script's own listener uses the same window, and so does `map2lap_live.lua`: it rebuilds the live road after a jump
within 48 m of the start, and the song would then run on without it. `map2lap_forcefield.lua` only clears its glow and can stay.

Half a second is enough: a return is reported once, 0.02 to 0.05 s after the call.

### In the Track Debug app

A part of its window, always visible:

- **The key**, with the same field that already sets the mark key. CSP keeps the choice in `controls.ini`.
- **A button "Go back now"**, which does the same as the key.
- **A switch "Automatic after a rollover or fall".** The app remembers it for later sessions. The key works with the switch off too. AC's own rule then
  acts after 5 s, as today.

Where the script does nothing, the button and the switch are greyed out, and a line below says why: "Only in offline Practice, on Map2Lap tracks started
with Play". Everyone has the app now, so grey controls without a reason would look broken. Without the app, the default key works and the
automatic return is on.

## Building it

- **`src/track/map2lap_respawn.lua`**, a track script. It does nothing unless the session is offline Practice, `physics.allowed()` is true
  and `race.ini` holds neither `__MAP2LAP_RECORDING` nor `__MAP2LAP_BENCH`.
- It moves the car with `physics.setCarPosition` and `physics.setCarVelocity`, and repairs it with `physics.resetCarState`. Both the repair and
  the move change the fuel, and the move takes effect one frame late. So `physics.setCarFuel` puts the amount back only after the jump is reported.
- **Installing:** `weather.install_track` writes a block into `ext_config.ini` that loads the weather and the season. The script gets its line there,
  `[INCLUDE: map2lap_respawn.ini]`, except for a track with `kunos` in `data/map2lap.json`. Builds, Editor saves and Play all go through this function.
- **Why there and not as an entry of its own:** `musictrack._same_stage` compares a new build of a song with the installed one and leaves out only this
  block. With an entry of our own the same song would count as another one and get a second folder, whose lap records start empty.
- **Physics permission:** the script needs `[_SCRIPTING_PHYSICS] ALLOW_TRACK_SCRIPTS=1` in `surfaces.ini`. Builds have it since 2026-11-24, song and
  Studio tracks from their first version on. Installed here, 83 of 89 tracks have it, and the other 6 are imported copies of Barcelona.
  **Nobody adds it later.** `surfaces.ini` is part of the lobby's digest (`lobbydigest.py`) and of a song track's fingerprint, so adding it
  would set a track apart from the same track of a friend. Without the permission the script stays off until the track is built again.
- **`map2lap_soundtrack.lua`** gets the exception above. Play already refreshes it.
- **`src/acapp/TrackDebug`** gets the controls and a new version number. It talks to the script through `ac.connect` in the `TrackScript`
  namespace, as `Map2LapStageMix` does with the soundtrack. The structure holds:
  - `off`, from the app. It means off and not on, because the memory starts at zero: without the app the automatic return is on.
  - `presses`, from the app, counted up by the button. The script acts when the number changes. At its start it only takes the number over.
  - `ready`, from the script, true where the session and the permission allow it. The app greys its controls by it.
- **The app is on by default.** The setting gets a new name, because `settings.json` holds a saved "off" for nearly everyone. Installing
  then needs two checks: a real AC folder, and no app of that name by someone else.
- Both sides open `ac.ControlButton('map2lap/Back to road')` with the same defaults. The script reads the key, the app only shows the field.
- **Docs:** a row in `docs/ac-plugins.md`, the shared structures in `docs/music.md`, the app's controls in `docs/ac-reports.md` and in its text
  in Settings.

## Tests

First, with LuaJIT as for the other track scripts, and each must fail before the script exists:

- Roof for 2.9 s: nothing. For 3 s: the car is moved. Two loaded wheels in between start the time again.
- The target is 30 m back along the trail and not the nearest place, shown on two hairpins above each other.
- Grass, slides, reversing and steep bank leave no place. Gravel follows the table.
- A second press goes further back. Missing ground takes an older place. An empty trail moves nothing and shows the message after a press.
- A jump to the pits empties the trail. The script's own return does not, even when it reports two jumps.
- After a fall onto the road below and 5 m driven there, the key returns to 25 m before the edge above: the 5 m below count, the fall does not.
- In a replay of a rollover nothing happens. The pause stops the 3 s, and a press during it does nothing afterwards.
- Nothing happens in Race, Hotlap, online, while recording a line or on the bench.
- The soundtrack and the live road go on after a return, and both still start over after a jump to the pits.
- The switch stops the automatic return and leaves the key alone. One press of the app's button moves the car once. Without the app the automatic
  return is on.
- In the app (`test_track_debug.py`): the button and the switch write the structure, the switch survives a restart, and both are greyed
  out while the script is not ready, with the reason below.
- The same song built again after a Play keeps its installed track. A build with one script less still gives a new one.
- Installing twice gives one line and leaves a song track's fingerprint and `surfaces.ini` alone. An imported Kunos copy gets nothing.

Then in AC, about 3 minutes a run, with a script that rolls the car as `tools/ai_rollover.lua` does for opponents:

| Track | What it must show |
|---|---|
| Heiligenblut Short | heading, height on the road, a fall in the hairpins, a place on or under a bridge |
| A song Route | the song plays on, the timing at the finish still works |
| A Studio track without an AI line | the trail alone is enough |

## Measured in AC

On 2026-12-24 with CSP 0.2.11 on Heiligenblut Short, by a script that drove the car, rolled it four times and moved it back eight times:

- `setCarPosition` wants the reversed heading: with `-look` the car faces as before, with `look` it stands the wrong way round. It stands within 13 cm
  of the place and 1 cm of its height. The move shows one frame after the call.
- `resetCarState` leaves the car where it is and reports no jump. It fills up half a tank, and the move then sets the fuel of the session's start.
- `ac.onCarJumped` reports the script's return once, AC's rescue once, Esc to the pits once, and the car's placing at the start. When it is called, `car.position` may still
  be the old one.
- On the roof all four wheels carry no load. AC's rescue came after 5.01 s.
- A return 4.8 s and 4.95 s after the rollover holds: AC does not send the car to the pits afterwards.
- A script loaded from the weather block runs beside the track's parked cars, and may move the car.

The finished script, the same day on the same track and car (the BMW M3 E30 DTM), driven by script:

- Rolled over at 230 m: back by itself after 3.02 s, 31 m before. Two presses through the app's structure: 33 m and 31 m further back.
- Pushed off the road, 32 m away and 3 m lower: back by itself on the road, 32 m before.
- Each time it stood within 14 cm of a place driven before, on four wheels, facing as before. The fuel stayed at 16.74 L.
- With the automatic return off, AC's rescue came after 5.00 s and led to the pits. A press there found no road and moved nothing.
- The Track Debug app reached the script with its window closed, and its window opened without an error.

## Open until driven in AC

- How the controls look in the app's window, and the key itself: AC's screenshots do not show windows, and the presses came through the app's structure.
- Whether the song and the live road go on. Their tests run outside AC only.
- Whether `setCarPosition` keeps the right level where roads lie above each other.
- Whether the repair resets anything a driver would miss, such as tyre temperature.
- Whether a key changed in the app reaches the script at once or only in the next session.
- A car lying on its side: if two wheels still carry load there, neither AC nor the script acts by itself, and only the key helps.
- Song traffic: a traffic car may stand at the place. A track script does not see these cars.
