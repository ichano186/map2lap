# Editor library and imports

Start with [editor.md](editor.md). Ground application: [editor-ground.md](editor-ground.md); native helper builds:
[rust.md](rust.md). Paths are relative to `src/` or `ui/src/editor/`.

## Ownership

| Data | Owner and lifetime |
|---|---|
| `library/materials`, `library/objects`, `library/groups` | the user's; out of Git, releases and updates |
| `assets/library` | shipped; replaced by updates, merged with the user's by `app/libraryfolders.py` |
| `library/<kind>/hidden.json` | hides shipped entries without removing files |
| `cache/materials`, `cache/models`, `cache/builtin-objects` | disposable preparations |
| Track paint/model bundles | frozen applied inputs, independent of later library changes |

## Where things are

| What | Where |
|---|---|
| Material packages (colour, normal, roughness) | `app/materiallibrary.py` |
| Model packages (canonical `original/model.glb`) | `app/objectlibrary.py` |
| Import of GLB/FBX/OBJ/ZIP, conversion, simplification | `app/modelimport.py`, `native/modelconvert` ([rust.md](rust.md#model-converter)) |
| GLB validation | `app/modeldata.py` |
| Track cost of a model | `modelmesh.track_cost` |
| Applying models to a track, snapshots | `app/trackmodels.py` → `data/map2lap_models` |
| Drawing and picking instances | `scene/modelDraw.ts` |
| Built-in objects | `assets/builtin-objects.json`, `app/builtinobjects.py`, `scenery/catalogue.py` |
| Song scenery | `assets/music`, `assets/alpine-trees`, `app/songobjects.py`, `app/parkedmodels.py` |
| Category that a shipped object is shown in | `app/modelshelves.py`, titles in `library/library.ts` |
| Parked cars, paints | `assets/parked-cars`, `scenery/parkedcars.py`, `app/parkedmodels.py` |
| TreeFX library trees | `app/modeltrees.py`, `assets/deciduous-trees` |
| House windows and doors (one CSP bank) | `app/housewindowbank.py` → `extension/map2lap_windows` |
| Traffic signs by country | `scenery/trafficsigns.py`, `assets/traffic-signs` |
| Town signs | `data/map2lap_settlements.json` |
| Object groups and the brush | `library/groups/<id>.json`, `tools/scatter.worker.ts` |

## How objects are stored in a track

| Card label | Shared | Per placement |
|---|---|---|
| **TreeFX** | a CSP tree model with LODs | a row in `extension/trees/trees.txt` |
| **CSP parked car** | one model per vehicle and paint in `extension/map2lap_cars/models.kn5` | a transform in `extension/map2lap_parked_cars.lua`, optional collision box in the main KN5 |
| **CSP scenery** | one visual per used song object, and per large model in many copies, in `extension/map2lap_scenery/models.kn5` | a transform in `extension/map2lap_scenery.lua`, optional collision mesh in the main KN5 |
| **CSP window/door** | one mesh per shape in `extension/map2lap_windows/models.kn5` | a transform in `extension/map2lap_windows.lua` |
| **Track KN5** | materials and textures | the geometry in the main KN5, faces named in the object list |

Save decides for each model of the last row (`trackmodels.worth_sharing`): from 250 kB per copy and 10 MB saved in all it goes into the CSP
scenery bank, otherwise into the KN5. There Save merges the copies of a tile, which the bank can't: each of its copies is a node of its own.
So a hundred trees share one model, and a meadow of flowers stays a few meshes. Lamps, reflectors and hay bales always stay in the KN5,
where the light rules and the winter coat look for them. The next Save decides anew.

## Song scenery

Search by world or object name. The catalogue references the shipped Blender kits in `assets/music`.
A kit can provide several independently placeable objects. Each includes its own glass and illuminated parts.
For painted kits, `app/songobjects.py` selects the assembly by the node name before the final space.
For example, `tube1 glass` and `tube1 plank` belong to one house. Studio uses that selection too.
The `library` list in `assets/music/designs.json` names GLB kits by stem and individual TreeFX plants by
their `.bin` filename. The Alpine trees come from `songobjects.SCANS` and credit their Poly Haven scan. A Song plant uses its finest mesh with cutout leaves in the same scenery bank as the houses.
These are static props with collision off by default. World animations, light scripts and driving surfaces
belong to the song generator.

Browsing reads the selectors, bounds, sizes and GLB hashes in `assets/music/objects.json`. The start and finish
lettering in `assets/music/objects/` keeps gate hashes independent of the installed font renderer. Refresh both
with `tools/studio_scenery.py --catalogue` when a kit, paint or assembly changes. Only a model request assembles
the GLB. Its bytes differ between computers, since processors round the last digit of a matrix product and pack a PNG
in their own way. So it is not compared with the hash in the index, and a track records the hash of what was assembled.
Groups keep the name of every shipped object alongside its id, which is the hash
of its content: an update that changes the object gives it a new id, and the group follows the name.
An older group can recover that name from its cached Library card. The first placement freezes
one portable GLB per used model in the draft and Save includes it in the track bundle. All placements of that
model share the resource. The Editor instances opaque and alpha-tested parts in each spatial cell and sorts
transparent parts separately. Save applies the same transforms through CSP, including anchor and scale exactly once.

## Rules and traps

- Packages are immutable and published atomically; an own package wins over a shipped one with the same id. A library
  import alone changes no track.
- The id of one of our own models changes with every update and, for models painted at run time, between computers. What is saved
  finds the model by its builtin name instead: Studio layouts as `map2lap/<name>` (`objectlibrary.current`), groups by the name beside the id.
- So a builtin name stays for good. `engine/tests/fixtures/builtin-names.txt` lists all of them: add new ones there, and enter a changed one in
  `builtinobjects.RENAMED`. Song names come from the parts of a kit. Renumbering those would put another house into saved layouts, which no test sees.
- A package's category is part of its id. It also sets the light in AC and the foundation in Track Studio. To show a shipped object in another category, enter it in `modelshelves.py`.
- Every model that a design places belongs in the Library. `test_songobjects.py` compares both.
- Only the canonical GLB is kept, not the uploaded FBX/OBJ/ZIP.
- Unsupported content (animation, skinning, external resources, extra UV sets) is refused, not silently dropped.
- **Native export writes base colour only**, not GLB normal/roughness/metallic shading, though the browser shows them.
- Collision `none` writes `nocol_`, `mesh` adds invisible double-sided `1WALL_`. Pieces stay under 65,535 vertices;
  BLEND parts stay in smaller chunks because AC sorts a whole transparent mesh.
- MASK textures keep binary coverage at each mip so distant leaves do not dither away.
- Lamp glass carries `m2lLamp` and gets the generator's light rule (`scenery/lamps.py`).
- Frame rate and memory need a measurement in AC; the cost figure is a size budget only.
