# Track Studio layouts

The Track Studio tab of New Track owns a browser-local drawing. The Map2Lap tab keeps its map pins independently.
Layout and Design share one editable project. The [Editor](editor.md) works on installed tracks. Studio previews terrain
and scenery locally. Its current file format is the editable layout recipe.

## Project and undo

`ui/src/studio/useStudio.ts` owns the session. `project.ts` validates the version 1 recipe on file open, local restore and
commit. Pointer moves preview a change against the layout at gesture start. Release makes one undo step and replaces the
local draft under `map2lap.studio.layout.v1`. Cancel restores the last commit. Opening another file or starting a new
layout can also be undone in the current session. Only the current draft survives a page reload.

Save downloads the same JSON recipe as a `.m2l.json` file. The draft belongs to this browser and origin. Once the Studio
tab has loaded, drawing, file I/O and both previews run locally. No layout edit calls the generator or Editor APIs.

## Geometry

- `layout.ts` owns ordered knots in metres. Plan X points right and Y points down, mapping to world X and Z with Y up. Each stable
  knot ID owns its outgoing section. A circuit closes from the last knot to the first when at least three knots exist.
- `curves.ts` evaluates automatic cubics, straight lines, manual Béziers, arcs and logarithmic spirals. Manual handles
  are offsets from their endpoints. Automatic neighbours match an explicit section's end tangent. Positive turns go
  right. A spiral stores the radius multiplier per 90 degrees, inverted for a tightening bend.
- `profile.ts` anchors height keys to a knot ID and a fraction of its outgoing curve parameter. The graph uses horizontal
  distance. Splitting and reversing remap keys. Moving the lap start keeps the original zero-height datum in place.
  The profile wraps across the timing line with matching grade.
- `road.ts` calculates both edges and the 3D centreline length. Positive banking raises the left edge in driving
  direction. The plan, terrain, height grid and 3D picking share the guide rows, including height keys and grade
  extrema. Geometry, picking samples, camera state and undo history stay out of the file.
- `pavement.ts` samples 16 strips across the asphalt. The longitudinal pitch is 25 cm, reduced to 10 cm
  at crests, dips and changes of grade or cross slope of at least one percentage point in ten metres.
  This matches the target spacing of [song tracks](music.md). The interior follows the profile between
  guides and the outer vertices stay on the shoulder chords. The WebGL preview limits extra rows to
  131,072 on very long projects and preserves all guide rows. The saved project keeps the curves at full precision.
- `heightMap.ts` supplies the centreline height range for the plan, profile and 3D preview. The scale stays fixed
  while panning and zooming. A constant height leaves the road uncoloured. Ascent and descent include the last
  section back to the timing line on circuits.
- The 3D height grid joins the centreline to a flat reference plane. It sits at zero or at least two metres below
  the lowest banked edge, whichever is lower, rounded down to whole metres. The two switches for elevation colours
  and the grid are browser preferences, independent of the layout file and undo history.

## Terrain

Design opens the 3D landscape. Returning to Layout keeps the ground visible while the road and profile change.
The Terrain switch in Layout hides the ground and restores the height grid preference. The plan projects the same
landscape beneath the drawing with five-metre contours.

- `landscape.ts` defines the optional version 1 terrain settings. They include the margin around the road, the width
  of the transition to natural ground, the landform, hill height, hill size and variation seed. Opening Design
  uses the defaults without editing the project. Changing a setting participates in undo, local storage and file I/O.
- `terrainField.ts` samples both banked road edges, closes the ends of routes and blends the facing slopes of a
  hairpin. A smoothed reference height follows long climbs. Local peaks need embankments and dips need cuttings.
  Flat omits the added relief. Hills and ridges use repeatable noise anchored in world coordinates.
- `terrain.ts` uses Delaunator for the ground around the road and inside circuits. Width extends the convex outline
  of the road edges. Under the pavement, the bed uses the lower diagonal of each banked quad. It sits at
  least 12 cm below the guide rows, with extra clearance for short dips. This is a continuous ground surface.
  Crossings at different levels still need separate bridge geometry.
- `terrain.worker.ts` is bundled into Studio for offline use. A change to the road or terrain width rebuilds the
  triangulation. Other terrain controls reuse it and change the heights. `ui/src/editor/scene/studioTerrain.ts`
  keeps the latest pending edit while the worker is busy and owns the WebGL geometry and materials.

## Fast Design

The optional `fastDesign` in a version 1 layout holds the song world, scenery density in percent, a variation seed and
the roadside switch. `musicSettings.ts` lists the choices for Song Tracks and Studio. A design changes the terrain
material and placed objects. The road and the ground underneath come entirely from the layout and terrain settings.
Shuffling uses a separate seed. Removing the design leaves those settings in place.

- `sceneryCatalog.ts` selects roles, dimensions and spacing from the song kits. These are Studio placement rules for a
  user-drawn route or circuit. Song analysis, automatic road elevation and the game's scenery builders stay separate.
- `scenery.ts` runs in the terrain worker. A spatial index samples the rendered triangles and excludes pavement beds,
  even through crossings. Rail modules use two contacts on the same bank. Structures check their rotated footprint,
  with deeper foundations for hillside houses and a concrete base for City. The Editor's 3D memory setting is shared
  with Studio. The preview reserves space for the road, terrain and kit textures, then distributes available memory
  among scenery layers. This can reduce preview density without changing the saved project.
- `tools/studio_scenery.py` runs at UI build time and uses the project's Python environment. It reads the existing song
  GLBs through the Library's kit and paint lookup. The Studio worker includes reduced geometry and shared foliage textures.
  No model is added to the Library or saved in a project.
- `sceneryBatches.ts` groups transforms by model and the same 256 m cells as the Editor's TreeFX view. The worker
  sends packed matrices and contact shadows. `studioScenery.ts` culls offscreen cells and draws up to two instanced
  batches per model. The projected size of each cell's models determines when distant silhouettes replace the
  detailed preview meshes. Moving the camera never re-runs placement.

## Import and export boundary

The long-term goal is one browser workspace for new layouts and the installed tracks handled by the Editor.
Future local importers for Song Tracks, Map2Lap builds and Kunos tracks should keep any available editable source
data and support mesh layers for finished geometry. A KN5 alone cannot reliably recover the original control points,
height keys or procedural settings. Imported geometry needs its own identity so a layout edit cannot replace it.

Keep the common project in metres with stable source references. Game-specific exporters can resolve the full source
assets and translate surface types, collisions, timing, starts and other game conventions when writing files.
The reduced WebGL meshes are for viewing. Game import and export are outside the current layout format.
