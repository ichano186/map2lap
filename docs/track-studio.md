# Track Studio layouts

The Track Studio tab of New Track owns a browser-local drawing. The Map2Lap tab keeps its map pins independently.
The [Editor](editor.md) works on installed tracks. A Studio file contains an editable layout with no terrain, scenery or KN5.

## Project and undo

`ui/src/studio/useStudio.ts` owns the session. `project.ts` validates the version 1 recipe on file open, local restore and
commit. Pointer moves preview a change against the layout at gesture start. Release makes one undo step and replaces the
local draft under `map2lap.studio.layout.v1`. Cancel restores the last commit. Opening another file or starting a new
layout can also be undone in the current session. Only the current draft survives a page reload.

Save downloads the same JSON recipe as a `.m2l.json` file. The draft belongs to this browser and origin. Once the Studio
tab has loaded, drawing, file I/O and both previews run locally. No layout edit calls the generator or Editor APIs.

## Geometry

- `layout.ts` owns ordered knots in metres. Plan X points right and Y points down, mapping to AC X and Z. Each stable
  knot ID owns its outgoing section. A circuit closes from the last knot to the first when at least three knots exist.
- `curves.ts` evaluates automatic cubics, straight lines, manual Béziers, arcs and logarithmic spirals. Manual handles
  are offsets from their endpoints. Automatic neighbours match an explicit section's end tangent. Positive turns go
  right. A spiral stores the radius multiplier per 90 degrees, inverted for a tightening bend.
- `profile.ts` anchors height keys to a knot ID and a fraction of its outgoing curve parameter. The graph uses horizontal
  distance. Splitting and reversing remap keys. Moving the lap start keeps the original zero-height datum in place.
  The profile wraps across the timing line with matching grade.
- `road.ts` calculates both edges and the 3D centreline length. Positive banking raises the left edge in driving
  direction. The plan and `ui/src/editor/scene/studioPreview.ts` use the same rows, including height keys and grade
  extrema. Geometry, picking samples, camera state and undo history stay out of the file.
- `heightMap.ts` supplies the centreline height range for the plan, profile and 3D preview. The scale stays fixed
  while panning and zooming. A constant height leaves the road uncoloured. Ascent and descent include the last
  section back to the timing line on circuits.
- The 3D height grid joins the centreline to a flat reference plane. It sits at zero or at least two metres below
  the lowest banked edge, whichever is lower, rounded down to whole metres. The two switches for elevation colours
  and the grid are browser preferences, independent of the layout file and undo history.
