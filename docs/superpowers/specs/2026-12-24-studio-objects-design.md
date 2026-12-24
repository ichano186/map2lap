# Objects in Track Studio

Status: approved. All three steps are built.

## Intent

The author places single objects in Track Studio and edits them, as in the old Editor, which Studio is to replace. This holds on a
road drawn by hand, with or without Fast Design. Work done by hand must never disappear by itself.

## Decided with the user

- The functions of the Editor: Insert, Select, Transform, Copy, Delete, later Groups. **Edit house is left out.**
- **What the author has placed or touched belongs to the author. Fast Design makes the rest.**
- An object stays at its place when the road moves. Only the rest of Fast Design is placed anew, as today.
- Generating anew keeps the author's objects and the layout. It frees the places of deleted objects.
- The tools work in 3D **and** in 2D right away.
- An object the road runs over is hidden and comes back when the road is gone.
- A permanent note says that the road should be finished before single objects are edited.

| | Placed or touched objects | The rest of Fast Design |
|---|---|---|
| Place, move or delete an object | saved | stays, only makes room |
| Change the road, its height or the terrain | stay | placed anew |
| Generate anew or choose another design | stay | placed anew |

## Not part of this

- Edit house: roof, facade, windows.
- What follows the road: guard rails, street lamps, tunnels, gates, pit buildings. They keep their own controls.
- The houses and trees an opened track was built with.
- A Fast Design that only changes near an edit (see Known limit).

## Approaches

Today Fast Design saves a recipe (`world`, `seed`, `density`) and `scenery.ts` places everything again for each change of road, height or terrain.
A probe moved one point of a lap by 5 m. Of the objects of Norway, Alpine, Redwood and City 2 to 12 % were still within 10 cm of a former
place, and more than 450 m away it was 3 to 15 %. It used placeholder sizes for the models, so the numbers are a rough guide.

1. **Every object becomes the author's after generating.** Easy to grasp. The edge of a changed road stays bare, and generating anew loses all edits.
2. **As today until the first edit, then everything is fixed.** Same loss, only later.
3. **Touched objects are the author's, the rest is generated.** Nothing is lost and a new roadside fills itself. The rest still jumps when the
   road changes. **Chosen.**
4. **Refill only around the changed road.** Best result, but the seam between old and new objects is untried. It can follow later without a change to saved objects.

## Behaviour

### Where it is

A new group **Objects** in the *Design* tab, always visible: Select, Insert, Transform, Copy, Delete. Fields for Turn, Raise and Size below, greyed out
without a selection.

### 2D and 3D

All five tools work in both views from the first step, with the same keys. 2D already draws terrain and models from above on the same canvas
(`StudioPreview` with `planCamera`), below the SVG that takes the clicks. A click there asks for the object under the pointer from above. Raise works
through the wheel and its field, though its effect only shows in 3D. While the terrain is switched off, the author's objects show as outlines in both views.

### Controls, taken from the Editor

| Tool | Key | Use |
|---|---|---|
| Select | V | click; Ctrl adds or takes out; left drag selects a rectangle |
| Insert | Q | opens the library; each click on the ground places the model; Esc ends |
| Transform | T | drag moves; Shift, Ctrl, Alt with the wheel turn, raise, size |
| Copy | C | click the source, then click places |
| Delete | X | deletes the selection; with nothing selected each click deletes; Shift switches to the brush |

The keys count only while the Design tab is open, since Layout uses C for Cut. The camera stays that of Studio. One drag, one click or one turn of the wheel is one Undo step.

### The library

The dialog of the Editor with its models and the author's imports (GLB, FBX, OBJ, ZIP). An import adds nothing to the track until it is placed.

### Ground, road and water

- Saved are the place on the map and the height above the ground, never an absolute height. A new hill lifts the house with it.
- On a slope a building stands on the high side with a foundation below, as those of Fast Design do (`foundation` in `scenerySites.ts`).
- Hidden while the asphalt of the road or the pit lane runs through it, or while its place is under water. Below a bridge or above a tunnel it stays if it fits.
- Selecting and exporting skip hidden objects.

### Objects of Fast Design (step 2)

- They can be selected like the author's own. Moving, turning, raising or sizing one makes it the author's: it is saved, and its old place stays free.
- Deleting one saves only that its place stays free. After a change of the road another one may stand right beside it.
- Placing a building removes generated ones in its footprint **after** they were planned. Reserving the footprint before would shift every later roll and
  make the whole landscape jump at each click.

### The note

Fixed in Fast Design and in the Objects group, so nothing jumps:
"Finish your road first. When the road changes, Fast Design places its objects anew. Objects you placed or changed stay."

## Data

`Layout` gets two optional lists, checked in `project.ts`. Older files open unchanged.

- `objects`: the names of the used models once, and one row per object with its number, model, x, y, turn, raise and scale. A model is an id of the library, or the key of a model of the Studio kit for a former Fast Design object.
- `cleared` (step 2): `[x, y]`, places without a generated object within half a metre. Another seed or world empties the list.

**At most 20,000 own objects per layout.** Measured in Chrome: the browser keeps 5.18 million characters. With the 64-character model id in every object, one
takes 154 characters, and 40,000 no longer fit. With the ids listed once it takes about 50:

| Objects | Characters | Writing the draft |
|---|---|---|
| 5,000 | 0.25 million | 1 ms |
| 20,000 | 0.95 million | 3.5 ms |
| 40,000 | 1.94 million | 8 ms |

20,000 leaves over four million characters for the road. Fast Design alone placed 12,500 objects in the probe with Redwood.
With 20,000 objects of 40 models the browser drew 60 pictures a second in 3D and 2D, and either export took 5 to 7 seconds (Radeon 8060S). How AC runs with them is open.
Above the limit nothing is placed and a message says so.

The layout holds no geometry. A file opened where an imported model is missing keeps the object, shows a plain box and names the missing models. Export then asks
for them instead of leaving them out silently.

## Building it

- `terrain.worker.ts` and `export/scene.ts` share one function that puts the author's objects on the ground, after `scenery()`. Preview and export then agree.
- Models come from `/api/library/models/<id>/original` and are turned once into the `Part` format of the kit. Every copy shares one mesh.
- AC: `placeModels` already writes one library KN5 with the places in a list, so copies are not baked. Models with collision `mesh` add an invisible `1WALL_` to the main KN5.
- Blender: one node per object with a shared mesh, as today.
- Picking needs the object behind an instance. The packed batches carry no id today, so the worker sends one along.
- Reuse the Editor's library dialog and the maths of `tools/placing.ts`. `ghost.ts` and `mover.ts` hang on the Editor's draft on the server, so Studio needs its own small versions.

## Steps

1. The author's own objects with all five tools, the library, Undo, AC and Blender export, and the note.
2. Selecting, moving and deleting objects of Fast Design.
3. Groups: painting mixtures. See [Groups in Track Studio](2026-12-24-studio-groups-design.md).

Each step can be used and committed by itself.

## Checks

- The view with 20,000 own objects: time per picture and memory, in 3D and 2D.
- Unit tests: saving and opening, height on changed ground, hiding by road and water, preview and export with the same places, one mesh per model, collision.
- Step 2: a click leaves all other generated objects at their place; touched ones survive a road change, another seed and another world.
- Browser: insert, move, copy, delete, undo in 3D and in 2D, then reload.
- By hand in AC: a house with and without collision, a tree, an own import, a former Fast Design object. Frame rate with many different models is measured there.

## Known limit

The rest of Fast Design jumps everywhere when the road changes. If that disturbs, approach 4 or a random roll per place is the next step.

## Calls made without the user

- The Objects group sits in Design, not in Fast Design, because it works without a design too.
- Deleted places become free again when generating anew.
