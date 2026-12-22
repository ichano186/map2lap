# Track Studio Layout, part 1: hot bar, corners, crossings and road edges

Status: steps A and B built. Step C follows.

## Intent

The Layout tab should have what a track builder needs and be usable without reading help text. Today a sharp turn only
raises the "Tight turn" warning, nothing lets the author build a street corner or a junction, sizes such as a bend's
radius are shown but cannot be entered, and the strip beside the road cannot be shaped at all.

## Decided with the user

- A context-dependent hot bar at the bottom middle of the plan, as in the Editor.
- Corners and crossings are built on purpose. Side streets of a crossing are short closed stubs, not a road network.
- Shape and dimensions of the road and its edges belong to Layout. Look, props and terrain ("Slope width") stay in Design.
- Road edges and kerbs move into part 1. The Design tab keeps its controls.
- On- and off-ramps are left out for now, closed ones as well as drivable ones.

## Parts

1. **This document.** Hot bar, exact sizes, smooth joints, corners, crossings, road edges with kerbs.
2. Multiple selection (move, rotate, scale, mirror), snapping, background template, redrawing a stretch in the middle.
3. Pit lane site and side, start and sectors, grade and banking tools, estimated lap time.
4. Bridges (built before step C, see `docs/track-studio.md`), tunnels under the ground, and drivable branches, which need a road graph.

Part 1 ships in three steps, each usable alone: **A** hot bar, sizes, joints and corners; **B** road edges; **C** crossings.

## Hot bar

Reuses the look and controls of the Editor's `ToolOptions` (`ToolAction`, `ToolChoice`, `ToolNumber`). One bar, whose content
follows the selection. Labels are English like the rest of the page.

| Selected | Bar | Left panel |
|---|---|---|
| Nothing | hidden | Points, Freehand with its smoothing, Crossing |
| Point | Inside radius (Corner, Crossing), Set start, Delete | Curve / Corner / Crossing, position, width, banking, height |
| Section | Length or Radius, Split | Auto / Straight / Bézier / Arc / Spiral, Edges, angle |
| Section, Edges open | Width of the chosen side | Left / Right / Both, surface, Kerb, Barrier |
| Problem | What is wrong here, and one button per fix | as for the point or section |

- Changed after trying step A: the tools stand in the left panel as buttons, the bar holds only sizes and quick actions.
- Selecting a point no longer opens the section block as well.
- The left panel is made of titled groups of buttons as in the Editor (Track, Draw, Point or Section), without segment switches.
- Keys follow the Editor where it has one: V Select, R repair, X delete. New are P, H, C, M, J (Merge), T, N and the digits.
  The wheel with Shift, Ctrl or Alt turns length or radius, width and banking, with Ctrl and Alt together the runoff.
- Both side panels have the same width.
- Drawing has to be switched on: **Select** is the resting tool once a road exists. An empty plan starts with Points.
- A section has its own width and banking, set at both of its ends.
- **Cut** only divides the road at a click. **Delete** removes the selected section and leaves a gap in the middle of a route. **Merge** joins
  sections or closes a gap. A gap blocks the export.
- **Move** is a tool beside Select. Every group of the panel stays visible and is switched off while it does not apply.
- Banking names the higher side instead of a sign.
- Zoom and fit move to the upper right below Undo, so the bar has the bottom edge for itself.
- Every layout tool works in 3D as well. The held wheel turns the camera, as in the Editor.
- No new keyboard shortcuts in part 1. Existing ones stay (Delete, F, Esc, Ctrl+S/Z/Y, WASD, Shift-drag, Alt-drag).
- Every change is one undo step, dragging a number included.

## Exact sizes

- **Straight:** entering a length moves the section's end point along its direction.
- **Arc:** entering a radius keeps the angle and the direction at the start, and moves the end point.
- **Spiral:** the same with the radius at its start.
- Only that end point moves. The next section adapts to it. An entry that would put two points on one spot is refused.

## Smooth joints

A joint is a kink when the directions of its two sections differ by more than 1° and it is not a Corner. Two
automatic sections never kink. **Smooth** repairs the joint:

1. Beside an arc, set the arc's angle so it meets the neighbour's direction, if its other end stays smooth.
2. Otherwise turn the longer of the two sections into a Bézier whose handle continues the neighbour's direction.

## Corners

A Corner is a turn with a small inside radius, as at a street corner.

- Turning a point into a Corner replaces it with two points and a new curve kind between them:
  `{kind:"corner", at, radius}`. `at` is where the two legs meet, `radius` the inside edge. The centreline follows a circle of
  `radius + width / 2`, so the inside edge never folds.
- The plan shows one handle at `at`. The two end points are derived: every edit that moves the corner or a neighbour
  recalculates them. They cannot be dragged alone.
- Default inside radius 6 m, allowed 2–50 m. If the legs are too short the radius is reduced to what fits and the bar shows the
  radius in use. Turns up to 150° are allowed; sharper ones stay a normal bend.
- Being an ordinary section of the route, a Corner carries height keys, width, banking and edges, and it needs no
  special case in the terrain or the export.
- "Tight turn" is not raised for a Corner. For other folds the bar offers **Make corner** and **Widen bend**.

## Crossings

**Built at a point.** A Crossing is a Corner, or a point on a straight, plus side streets.

- `crossing: {arms, length}` on the point. `arms` are the free directions: straight on and opposite the exit at a corner,
  left and right on a straight. Each can be switched off; at least one stays on.
- A stub has the road's width there, is 15 m long (5–60 m) and ends in a barrier across its full width. Its mouths use the
  same inside radius.
- A stub that would run into another part of the track is shortened, and left out below 5 m. The bar says so.

**Where the track crosses itself.** The Studio finds the spots where two sections cut each other and marks them.

- **Make crossing** adds a point to both sections there and links them: `links: [[idA, idB]]`. Linked points share position and
  height; dragging one moves both. Deleting either removes the link.
- The first pass keeps its grade and banking. The second is fitted to that plane over the crossing, with a transition on
  both sides, so both driving directions are level with each other.
- Angles below 30° are refused, because the shared area gets too long.
- Until it is made a crossing, an intersection stays marked as a problem. With enough height between both roads a bridge solves it as well.

**Surface.** Two coincident asphalt layers would flicker and give the tyres two contacts. The second pass therefore leaves its
faces out inside the first. One patch mesh fills the rest of the junction, sharing the vertices of the road
edges. The patch outline joins the boundary the terrain is cut with and gets its own bed below. Timing, markers and the
centreline stay continuous. Lane paint stops at the junction.

## Road edges

Each section may hold `edges: {left?, right?}`, each side with:

| Setting | Values |
|---|---|
| Runoff surface | Automatic, Asphalt, Gravel, Grass |
| Shoulder | 0–10 m of asphalt directly beside the road |
| Runoff width | 0–40 m behind the shoulder |
| Kerb | Automatic, On, Off |
| Barrier | Automatic, On at the outside, Off |

- A side without settings behaves as today: automatic with a generated Fast Design, nothing without one.
- The strip appears in the plan as a coloured band. Its outer line can be dragged to set the width.
- Widths change over 1 m of width per 3 m of road, the taper `vergePlan` already uses. Kerbs keep their 12 m clearance around
  the start. Next to another leg the strip narrows as today, and the plan marks where the entered width does not fit.
- Edges work without a Fast Design, with neutral Asphalt, Gravel and Grass materials and a plain concrete barrier.
  With a design they use its textures and rails. In City and Space, whose decks have no runoff, the entered surface replaces the deck's edge.
- Asphalt, Gravel, Grass and kerbs export with the AC surfaces of the same names, barriers as `1WALL_`.
- Design keeps the **Road edges** switch. It hides the look of automatic strips; authored edges are part of the road and stay.

## Problems

One list replaces the single "Tight turn" button: folds, kinks, unresolved intersections, strips that do not fit. The
button shows the count, a click visits the next one, selects it and opens its fixes in the bar. Problems never block saving
or exporting.

## File

Still version 1. All new fields are optional, so existing drafts and `.m2l.json` files open unchanged. The Studio has
not been part of a release (0.8.2 predates it), so files need not open in older versions.

## Approaches considered

- **Corner as a rounded single point, inside `trace()`.** Keeps one point, but one section would no longer belong to one
  point, which heights, edges, selection and the terrain all rely on. Rejected for two points and a derived curve.
- **Crossing as part of a road network.** Would allow driving on into side streets, but changes the basic model of one chain
  of points. Left to part 4; the user chose stubs.
- **Overlapping road meshes at a crossing.** Least work, but two contact surfaces. Rejected for a cut and a patch.

## Not in part 1

Tunnels, drivable side streets, on- and off-ramps, choosing the pit site, traffic lights or signs at crossings, AI lines, new Design controls.

## Checks

- Unit tests first for: corner end points after every kind of edit, radius reduced on short legs, exact sizes, both ways of
  smoothing, finding intersections, linked points, edges across split, delete, reverse and Set start, reading old files.
- Mesh tests for a crossing: no gaps, no coincident faces, no zero-area triangles, level driving surface in both directions.
- One browser test for each step A, B and C.
- An installed test track in AC with a corner, a stub crossing, a figure of eight and gravel on one side. Only driving it
  decides whether kerbs, transitions and the crossing feel right.

## Risks

- The terrain cut assumes one left and one right edge per road row. A junction outline breaks that assumption, which makes step C
  the hardest one.
- Automatic scenery (rails, lamps, houses, tunnels, pits) must keep clear of stubs and wide edges in all eleven designs.

## Calls made here, open to correction

Default inside radius 6 m, stub length 15 m with the barrier at its far end, 30° minimum crossing angle, 40 m maximum edge width,
only the end point moves when a size is entered, problems never block an export.
