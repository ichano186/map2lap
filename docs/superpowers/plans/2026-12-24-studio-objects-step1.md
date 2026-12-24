# Own Objects in Track Studio (step 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The author inserts, selects, transforms, copies and deletes single library objects in Track Studio, in 3D and 2D, with Undo and in the AC and Blender export.

**Architecture:** The layout stores rows of placed models. Each worker turns a library GLB into the `Part`/`Paint` format of the Studio kit and one shared pure
function puts the rows on the ground, so preview and export agree. The page draws them as a scenery layer of their own, picks them itself and never waits for
Fast Design, whose plots stay cached.

**Tech Stack:** TypeScript, React, Three.js, two web workers, Bun tests, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-studio-objects-design.md`

## Global Constraints

- At most 20,000 own objects per layout. Model ids are stored once.
- Saved are place, turn, raise above the ground and scale, never an absolute height.
- Keys V, Q, T, C, X only in the Design tab. Shift, Ctrl, Alt with the wheel turn (5°), raise (0.1 m), size (×1.05), as in the Editor.
- All tools in 3D and in 2D. Panel controls always visible, greyed out when unusable.
- Note, exact copy: "Finish your road first. When the road changes, Fast Design places its objects anew. Objects you placed or changed stay."
- Commit only when the user asks. No change to `engine/` or `src/` besides the built `src/web`.

## Review Focus

- A model that is gone from the library: a box in the view, its name in a message, the export refuses and names it. (Task 2, 3)
- An object on the road, in water or outside the land after an edit: hidden, not lost, and back again. (Task 3)
- A GLB with nested nodes, mirrored scale, `KHR_texture_transform`-free UVs outside 0..1, 16-bit indices and no normals. (Task 2)
- A drag that ends outside the land or is cancelled with Esc: the object stays where it was. (Task 5)
- Undo of an insert while the same object is selected: no selection of a missing object. (Task 5)

---

### Task 1: The list in the layout

**Files:** Create `ui/src/studio/objects/objects.ts`, `objects.test.ts`. Modify `layout.ts`, `project.ts`.

**Produces:**
```ts
export const MAX_OBJECTS = 20_000;
export interface ModelRef {id: string; name: string}               // 64 hex digits of the library
export type ObjectRow = [id: number, model: number, x: number, y: number, turn: number, raise: number, scale: number];
export interface Objects {models: ModelRef[]; rows: ObjectRow[]}    // Layout.objects
export interface Pose {x: number; y: number; turn: number; raise: number; scale: number}
addObjects(plan, model: ModelRef, poses: Pose[]): Layout | null      // null above MAX_OBJECTS; ids from plan.nextId
changeObjects(plan, ids: Set<number>, change: (p: Pose) => Pose): Layout
removeObjects(plan, ids: Set<number>): Layout                        // drops unused models, `objects` undefined when empty
poseOf(row): Pose; validObjects(objects, nextId): boolean
```
- [x] Tests: ids are unique and below `nextId`; adding the same model twice stores one `ModelRef`; turn wraps to ±180, raise clamps to ±100, scale to 0.1–10,
  x/y rounded to mm; removing the last object removes `objects`; the limit returns null; `validate` accepts a round trip and rejects a double id, an unknown
  model number, a bad hash, NaN, 20,001 rows; a layout without objects is unchanged.
- [x] Run (fail), implement, run (pass).

### Task 2: A library model as Studio parts

**Files:** Create `objects/glbModel.ts`, `glbModel.test.ts`, `objects/modelStore.ts`.

**Produces:**
```ts
export const guestKey = (id: string) => "own/"+id;
export interface Guest {id: string; name: string; glb?: ArrayBuffer; metres: number; anchor: number[]; solid: boolean; building: boolean} // without glb: missing
readGlb(glb: ArrayBuffer, key: string, metres: number, anchor: number[]): {parts: Part[]; sheets: Record<string, Blob>; size; bottom}
admit(kit: Kit, guest: Guest): void       // adds kit.models[guestKey] with `ready` parts and its sheets
fetchGuest(id, name): Promise<Guest>      // modelStore, page side, once per id
```
- [x] Tests on GLBs built in the test: node transforms are applied, a mirrored node keeps faces outward, missing normals are computed, 8/16/32-bit indices,
  colour, MASK → `cutout`, BLEND → `transparent`, emissive, one part per material, anchor at the origin, a missing guest is a box.
- [x] A test over every shipped model in `assets/library/objects`: it reads, and its triangle count equals that of the accessors.

### Task 3: On the ground, and in both exports

**Files:** Create `objects/place.ts`, `place.test.ts`. Modify `scenery.ts` (`Placement.own`), `model.ts`, `export/scene.ts`, `export.worker.ts`, `export/assetto.ts`.

**Produces:** `placeObjects(objects, sites, mesh, kit.models): {items: Placement[]; poses: Float32Array /* x,h,z,yaw,scale per row */; hidden: Uint8Array}`

- [x] Tests: height follows changed land by exactly its rise; a building on a slope stands on the high side with a foundation, a tree does not; on the asphalt,
  the pit lane, in the sea and beside the land it is hidden; under a bridge that clears it, it stays; preview and export give equal matrices; two copies share one
  mesh; a solid model adds walls, others none; a missing model makes AC and Blender export throw with its name.

### Task 4: The view

**Files:** Create `editor/scene/studioObjects.ts` and its test. Modify `terrain.worker.ts`, `studioTerrain.ts`, `studioPreview.ts`, `StudioPreview.tsx`.

**Produces on the preview:** `objects(objects?, guests)`, `objectAt(e): number | null`, `objectsIn(a, b): number[]`, `outline(ids, ghost?)`. All work for the camera of either view.

- [x] A change of objects alone must not run `scenery()` or `shapeTerrain()` again (the browser test watches for it).
- [x] Picking: box first, then triangles, nearest wins, nothing behind the land.

### Task 5: Tools, keys and panel

**Files:** Create `objects/useObjects.ts`, `objects/ObjectControls.tsx`. Modify `useStudio.ts` (Tool `insert|transform|copy|remove`, Selection `{objects: number[]}`),
`usePlanGesture.ts`, `StudioPreview.tsx`, `PlanView.tsx`, `StudioPanel.tsx`, `StudioIcons.tsx`, `SceneryControls.tsx` or `StudioPanel.tsx` for the note.

- [x] Browser tests in `ui/e2e/studio.e2e.ts`, each in 3D and in 2D: insert twice, select, drag, wheel, copy, delete, Undo; then reload and find the objects again.
- [x] Browser test: Esc during a drag; Undo of a selected new object.

### Task 6: Limit, documents, build

- [x] Measure 20,000 objects in the view (3D and 2D) and in the export. Lower `MAX_OBJECTS` if it does not run well, and tell the user.
- [x] `docs/track-studio.md` (Objects), `GLOSSARY.md`; `bun run build`; all unit tests, types, lint, Studio browser tests.
