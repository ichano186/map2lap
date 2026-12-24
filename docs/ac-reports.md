# Following up a report from AC

## What a session leaves

The Track Debug app (`src/acapp/TrackDebug`, `app/debugapp.py`) marks a spot with **Mark** or a key set in the app, or records
a drive. It is in AC unless switched off under Settings → Map2Lap → Testing. Each session is a folder under
`Documents\Assetto Corsa\map2lap_debug\<track>_<time>\`:

| File | What |
|---|---|
| `info.txt` | the track's build, versions, track code and map data |
| `marks.csv`, `mark_NN.csv`, `mark_NN.jpg` | the marks, telemetry around each, a screenshot |
| `drive.csv` | the recorded drive |
| `map2lap.json`, `map2lap_route.txt` | the track's settings and route |

The app also has the controls for going [back to the road](ac-plugins.md): the key, a button, and the switch for the automatic
return. They are grey outside offline Practice, on tracks not started with Play since the script exists, on Kunos imports, and
on tracks built before 2026-11-24: their `data/surfaces.ini` does not let a script move the car, so they have to be built again.

## Finding the cause

1. `tools\mark.py [track]` reads the newest session: passes, hits, the physics under the car, and the `measure.py`
   commands for that stretch. The asphalt you see is only the terrain's texture: the object's prefix decides the grip.
2. `tools\from_debug.py <folder>` rebuilds the recorded route or area (`--upto obj` stops at the OBJ parts). Match the
   session's build options from its `map2lap.json` ([build switches](architecture.md#build-switches)).
3. Find the spot: the route metre is the same count in `measure.py` (`--from/--to`) and `check_drive.py`. AC coordinates:
   x east, z = −north, y up; the anchor is in `data/map2lap_route.txt`.
4. See what was built: a kept build is in `out/tracks/<name>/` (`obj/parts/t_<tx>_<ty>.obj`, `build.log`).
5. Find out why from the code that decided it: call the module on the map data around the spot (e.g.
   `roads.road_specs`) after `generator._init_worker(cache)`. At a tunnel portal start with `tools\portal.py`.

Tools for a spot: the [tool catalogue](../tools/README.md).

## Sharing a track

A track code holds the title, track version, pins or Area bounds, and the build options; importing it routes the pins
on the current map. The prefix identifies the required options in `app/trackcode.py`. Codes with custom pins
start with `M2L8-`. Each number in `r.custom_pins` identifies a pin, counting from 1. Both connections
at that pin use custom routing. `M2L7-` stores whole-route options. A debug session with a saved line also retains the
pedestrian street geometry in `map2lap.json`.
