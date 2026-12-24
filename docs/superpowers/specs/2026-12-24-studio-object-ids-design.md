# Placed objects follow our own models across updates

Status: built on 2026-12-24.

## Problem

The id of a library model is the hash of its GLB and its import settings (`objectlibrary.identity`). An imported model never changes. One of our
own (`builtinobjects.py`, `songobjects.py`) got a new id with every change, and a Studio layout kept only that id. After an update the view showed
a box in place of the object, and the export to AC and to Blender stopped.

Checked on 2026-12-24:

- `cache/builtin-objects` held the cards of 25 earlier versions. 23 of them no longer load, and all 23 have a current model of the same name. 14 of
  the 23 have the same shape and picture as today. Only the hash of their TreeFX file inside the GLB differs.
- The id also differs between computers. It covers PNG bytes that are packed at run time, and the Linux and the Windows test machine pack the same
  pixels differently with the same Pillow. With other PNG bytes, 139 of our 191 models outside the song kits get another id.

Not affected: tracks that are already exported, and the old Editor, which stores a copy of the model with the track (`trackmodels.snapshot`).

## Decision

A layout names one of our own models by its name, `map2lap/birch`, and an import by its hash. Models of a Fast Design already stood in layouts by
name. Studio objects were in no release yet, so no user has a layout with the hashes.

- `refOf` in `objects.ts` makes the reference, for single objects and for the group brush (`libraryRefs.ts`).
- `objectlibrary.current` finds the package. The server takes both forms in `/api/library/models/<id>` and `/original`.
- A hash that one of our models had before leads to the current version through its old card in the cache. That covers the layouts of 2026-12-24 on
  the computer where they were made. Groups use the same card (d4212c47).
- An import that was deleted, and a name that Map2Lap does not know, are named as missing.
- Place, turn, raise and size stay. Collision and category are those of the current version, since its walls come from its current shape.
- The author gets no message about a new version.

Considered and dropped: the hash with the name as an extra field (every place that copies a reference has to pass it on, and one model can stand in a
layout twice), rewriting ids when a layout is opened (opening would change the file), shipping every earlier version, and a copy in the layout.

## Names stay

`engine/tests/fixtures/builtin-names.txt` lists every name. A test fails when one is lost, and `builtinobjects.RENAMED` leads an old name to the new
one. The test cannot see when the parts of a song kit are renumbered: the names stay, but mean other houses.

## Found on the way

- **Song objects on other computers.** The library compared each assembled song object with the hash from the release computer. With other PNG bytes
  it refused 73 of 874, and with the maths of a processor without AVX-512 another 103. Now it does not compare them, and a track records the hash of what
  was assembled.
- **Names from the group brush.** The view asked for the models of a stroke without their names and kept them that way, so Blender got `own/<hash>`.
