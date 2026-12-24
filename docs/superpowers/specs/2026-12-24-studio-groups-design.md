# Groups in Track Studio

Status: approved and built. Step 3 of [Objects in Track Studio](2026-12-24-studio-objects-design.md).

## Intent

A forest edge or a rocky meadow should not take a click for every tree. The author mixes objects of the library once and paints them on
the ground, as with Groups in the old Editor, which Studio is to replace.

## Decided with the user

- Groups are the brush of the old Editor: a mixture that is painted. They do not tie objects together.
- It should work as it does in the old Editor.

Everything below that the old Editor does not have is listed under "Calls for the user to check".

## Approaches

1. **Painted plants become ordinary objects of the author.** Each can be selected, moved and deleted, and they survive a new Fast Design and a change
   of the road. Saving, both exports, hiding under the road and the limit of 20,000 exist already. A stroke costs one row per plant. **Recommended.**
2. **Save the stroke as a recipe** (path, mixture, seed) and plant it again on each change. Files stay small, but a single tree could not be moved
   without taking it out of the recipe first, and it would need a second kind of saved object.
3. **Paint where Fast Design plants more or less.** Fits forests of a design, but does nothing on a road without one and cannot use the author's own models.

## Behaviour

### Where it is

A sixth tool **Groups** beside Select, Insert, Transform, Copy and Delete in *Objects*, always visible. It has no key, as in the old Editor.

- The button opens the library on its Groups page. **Paint group** closes it and puts the brush in the hand. Pressing the button again while painting
  opens the library to choose another group.
- Three fields below are always there and greyed out without the brush: Radius (0.5 to 500 m, at first 10), Density (1 to 1,000 per 100 m², at first 10)
  and Spacing (0.1 to 100 m, at first 2).
- The library is the one of the old Editor with its saved groups. Mixing, weights, sizes, *Random position* and deleting a group work there as before.
  In Studio it has the pages Objects and Groups. Insert opens the first, Groups the second.

### Painting, in 3D and in 2D

| Action | Effect |
|---|---|
| Move the pointer | a ring, and in it what a click would plant |
| Click | plants exactly that |
| Left drag | paints along the path; the plants show while dragging and none jumps as the stroke grows |
| Shift, Ctrl, Alt with the wheel | radius, density, spacing |
| Esc during a stroke | drops the stroke |
| Esc otherwise | puts the brush down |
| Undo | takes back one whole stroke |

A stroke plants at most 2,000 objects. A larger one is thinned evenly and a line in the panel says so. The same line tells how many were planted.

### Where nothing is planted

- On the asphalt of the road or the pits, under water and beside the land: wherever a single object would be hidden.
- Closer than Spacing to another object that is visible, the author's or of Fast Design.
- Inside a house, the author's or of Fast Design.
- On an opened track, in its own houses, on its side roads and on its trees, as with Fast Design.

If nothing fits, the panel says so. If a stroke would go beyond 20,000 objects, nothing of it is planted and the known message appears.

### Afterwards

The plants are the author's objects. All tools of *Objects* work on them, and nothing remembers the stroke. Changing or deleting a group in the library
changes nothing on the track. If the road is later drawn through them, they hide and come back like all others.

## Not part of this

- Objects of Fast Design in a mixture. The library holds the author's imports and the shipped models, while the models of the designs are in Studio's own pack.
- Tying objects together so that one click selects all.
- Erasing only the objects of one group. The brush of Delete takes everything it touches.

## Data

Nothing new in the project. A stroke adds rows to `objects`, about 50 characters each, so a full one takes about 0.1 million of the 5.18 million characters the
browser keeps. Groups stay in `library/groups`, shared with the old Editor.

## Building it

- `tools/scatter.ts` already does the mixing, the spacing and strokes that do not reshuffle. It knows nothing of the Editor, so both use it. In Studio it runs in
  `terrain.worker.ts`, which knows the road, the water, the houses and all other objects.
- `GroupLibrary`, `ModelLibrary` (`embedded`) and `AssetLibrary` are reused. `AssetLibrary` gets a way to leave out the Textures page.
- Ring and preview: the ring exists for the Delete brush. The plants are a layer of their own in the view, so the author's other objects are not sent again with each move.
- Only the worker knows what is hidden. The end of a stroke therefore waits for its answer to exactly this stroke and adds the visible plants to the
  layout as it is by then, in one Undo step. Undo before the answer drops the stroke, so nothing appears after it. Esc or another tool keeps a stroke that was already finished.
- `Groups.tsx` of the Editor hangs on its draft on the server, so Studio gets a small hook of its own beside `useObjects.ts`.

## Checks

- Unit tests: spacing to own and generated objects, nothing on road, water or in houses, one Undo step, the limit, a stroke dropped before the answer.
- Browser, in 3D and 2D: choose a group, click, drag, undo, reload, and select a single plant afterwards. Preview and result have the same places.
- Speed: a stroke of 2,000 plants on a layout with 18,000 objects, in both views. While dragging, the picture must not stall. If it does, the preview is refreshed
  less often, never the result changed.
- The old Editor's tests for groups stay green.
- By hand in AC: a painted forest edge, with its frame rate.

## Calls for the user to check

- Plants keep their distance from the objects of Fast Design too. In a dense forest a stroke therefore adds little.
- Nothing is planted inside houses. The old Editor does not check that.
- The button opens the library first. In the old Editor the way to the brush leads only through the library.
