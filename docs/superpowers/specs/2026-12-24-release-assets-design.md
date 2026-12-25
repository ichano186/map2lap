# Releases: code and assets apart

Status: waiting for approval. Nothing is built.

## Intent

An update loads what changed, not the whole asset collection again. This has to work for the users of 0.8.2, whose installed
updater cannot be changed any more.

## Decided with the user

- The release archive holds the code. The assets lie in packs, and Map2Lap fetches single files out of them.
- Each release with new assets adds one pack that holds only the new and changed files. Older packs stay as they are.
- 0.8.3 is the first such release and brings all new assets at once. There is no small release before it.
- Map2Lap starts as soon as tracks from the map can be built. Song designs, the library and Track Studio follow in the background, and
  whoever opens one of them earlier reads how far it is.

## Why now

| Update | Users load | Changed |
|---|---|---|
| 0.8.1 to 0.8.1.1 | 587 MB | 0.2 MB |
| 0.8.1.1 to 0.8.2 | 798 MB | 213 MB |
| 0.8.2 to 0.8.3, built as before (estimate) | 1,440 MB | 667 MB |

GitHub allows less than 2 GiB per release file, without a limit on the total size or the traffic. 0.8.2 alone caused about 660 GB of
downloads in four days, so the VPS is no place for the packs.

## Goals

- From 0.8.3 on, an update downloads everything while Map2Lap keeps running, then restarts for a few seconds.
- An interrupted asset download goes on after the last finished file. No state leaves a half-installed version that starts.
- 0.8.2 updates to 0.8.3 with its own **Install** button. Skipping versions works the same way.
- The archive stays small enough for Overtake: 101 MB for Windows, 136 MB for Linux.

## Not part of this

- Taking `assets/music` (445 MB) out of Git.
- Loading song worlds or the Library only when they are used.
- Patches inside a file, or fetching the code file by file.
- The user's own `library/`: no release contains it and no step here touches it.

## What a release contains

All files hang on the normal GitHub release of the version that introduced them. No second repository is needed.

| File | Holds | Size for 0.8.3 |
|---|---|---|
| `Map2Lap-0.8.3-win64.zip` | code, Python, `src/assets.json` | 101 MB |
| `Map2Lap-0.8.3-linux-x64.tar.gz` | the same for Linux | 136 MB |
| `assets.json` | the same list, to know the size before an update | under 1 MB |
| `assets-1.pack` | the assets of 0.8.2 that are still in use (three were replaced since) | 680 MB |
| `assets-2.pack` | what is new or changed since 0.8.2, Studio included | 651 MB |

- The archive names stay, because 0.8.2 looks for exactly these. It ignores all other files of the release.
- Windows and Linux share the packs. The 1,127 assets of 0.8.2 are identical in both archives.
- **A published pack is never changed or deleted**, and neither is its release. Later versions load from it.

### The list: `src/assets.json`

```json
{"format": 1,
 "packs": {"1": {"url": "https://github.com/zabooz/map2lap/releases/download/v0.8.3/assets-1.pack", "size": 682000000}},
 "later": ["songs", "library", "studio"],
 "removed": ["assets/music/old.glb"],
 "files": {"assets/music/amalfi.glb": {"sha256": "…", "size": 44699300, "pack": 2, "at": 1024, "bytes": 25100200, "zip": true, "later": "songs"}}}
```

- `at` and `bytes` are the place in the pack, `zip` says whether the piece is compressed with zlib. JPEG and WebP are stored as they are.
- `later` of a file names the group that may follow after the start. A file without it is needed for the start: 162 files, 65 MB. Three builds
  with only these gave the same number of meshes and vertices as with all assets.
- `removed` names every path that an earlier release shipped and this one does not. It is empty for 0.8.3.
- The file is committed with each release, one line per asset. It is the source for the next pack.
- The archive is checked against GitHub's SHA-256 and contains the list. The list checks every asset, so the chain is complete.

### The pack

The pieces one after another, sorted by path, without a header. Files with equal content are stored once. GitHub answers one range
per request (tested: 206; several ranges at once: 501). Neighbouring pieces are therefore fetched as one range, across gaps of up to 256 KB.

**What goes in.** A published pack stays online for good, so nothing private or unfinished may get into it. `assets/` also holds six
Blender projects, the recording `synth_demo.ogg` and the user's own songs.

- `make_assets.py` takes its files from the functions of `make_release.py` (`files`, `textures`, `library`, `studio_packs`), with the filter
  `release_asset`. There is one rule for both.
- Beyond that, a file of the Git part of `assets/` has to be committed. `files()` also takes new files that Git does not ignore, today
  `assets/music/objects.json`. An uncommitted file stops the packing with its name.
- Before it writes a pack, the tool lists the new and changed files with their sizes, to be read before publishing.
- `-text` in `.gitattributes` for `assets/**` and `src/assets.json` keeps line endings as committed. 17 text files in `assets/` have no rule
  today, and a Windows checkout could give them, or the list itself, another hash.

## Fetching: `src/app/assetsync.py`

New. It runs before NumPy and the engine are loaded and uses the standard library and `app.system`. Before its first request it calls
`system.trust_windows_certificates()`, as the server and the generator do. Without it some Windows PCs refuse GitHub's certificate: the
update from 0.8.2 would work and the progress page would then hang.

1. **Compare.** Hash the files in `assets/` and list what is missing or different. All 1.3 GB took 0.7 s here with the files
   in memory; a slow disk needs longer. It runs once after each update, not at every start.
2. **Fetch** the missing pieces into `assets-new/<sha256>`. Each is checked, then renamed to its final name, so every file found there
   is complete. A second run skips them.
3. **Place.** Put what lies in `assets-new/` into `assets/`, delete the paths in `removed`, then write the hash of the list and the complete groups to
   `src/assets.installed`. The mark needs every file of the start and names the groups that are complete. An interruption repeats this
   step at the next start.

`place` clears away only the pieces it used, since `assets-new/` can also hold the first part of the next update. When a new version has
been placed, the pieces its list does not name go as well.

Equal content is fetched once but may belong to several paths: today 91 paths share 10 contents, most of them licence texts, some cable
car models. Every path but the last gets a copy (written beside it, then renamed), the last one gets the file itself by `os.replace`.

The mark lies in `src/`, because each update replaces that folder, so each update compares everything again. In `assets/` it could
be wrong: with 0.8.3 installed, 0.8.2 unpacked over it and updated again, it would still fit while the old files are back. The archive
brings the mark as an empty file, so unpacking a release by hand resets it too.

- Paths outside `assets/` and paths with `..` are refused.
- A file that is in neither `files` nor `removed` is left alone.
- If `src/assets.installed` fits the list, a start only checks that the files exist. A missing one is fetched again. A shipped file the
  user changed stays until the next update, as today.
- If `assets-1.pack` lies in the Map2Lap folder, it is read from there. This helps users without a stable connection, and the tests.
- A Git checkout skips all of this (`updater.possible()`).

## Three ways in

### Update from 0.8.3 on

1. **Check for updates** also reads the new `assets.json` and compares it. The question before the update names the size.
2. The assets go to `assets-new/` first, then the archive to `update/`. Map2Lap keeps running and stays usable as in today's updates.
   In this order a lost connection costs at most the archive (about 100 MB), which starts again from the beginning.
3. `update/ready` is written only when both are complete and the list in the archive equals the one of the release. A release published
   without `assets.json` still installs; its assets then load after the restart, as after the update from 0.8.2. Then Map2Lap
   restarts, the start script installs the code, and the assets are placed before the server starts.

`assets-new/` lies outside `update/`, because the start scripts delete that folder.

### Update from 0.8.2

The old updater loads the archive (about 100 MB) and installs it. It replaces only the folders the archive contains, so `assets/` stays. Tested
with the real 0.8.2 updater and its `start.sh`: all 1,127 files unchanged. `tools/test_update.py` repeats this on Windows and Linux.

The new code cannot start with the old assets: `assets/music/designs.json` is missing. So `src/server.py` calls the sync before its heavy
imports. While it works, a small server on port 8800 shows a progress page:

- It is there before the files are compared and says "Checking files …" first. On a slow disk that takes a while, and the user would
  otherwise see nothing.
- It answers `/api/settings` with the new version. The open 0.8.2 tab polls that address, reloads and shows the progress. Without the
  answer it would report after 60 s that Map2Lap did not come back.
- It opens the browser itself, unless Map2Lap was started with `--no-browser` as after an update. The server then opens no second tab.
- Only the files for the start are missing there, well under 1 MB. The rest, 651 MB, follows while Map2Lap is in use.

### The groups afterwards

Song designs with their scenery (690 MB), the library (318 MB) and Track Studio (260 MB) follow while Map2Lap is already in use (`src/app/assetloader.py`).

- The server fetches them in a thread and puts each group into place when it is complete. A build never sees half a group.
- What reads a group asks `assetsync.need(group)` first. While it is missing, that raises the message the page shows and moves the group to the front.
  Track Studio waits and opens by itself.
- There is one download at a time. **Install** stops this one after its current piece and then fetches all the new version needs. The
  finished pieces count.

### One Map2Lap per folder

A lock on `out/map2lap.lock` is held from before the comparison until the server ends, so it also covers the download in the background.
The system releases it when the process ends, also after a crash. A second double-click opens the browser on the running page and ends.
The port alone is not enough: Python binds it with `SO_REUSEADDR`, which on Windows lets a second program take the same port (not
tested here). A Git checkout takes no lock.

The start scripts install an update before Python runs, so they take a lock of their own for that step. A second start waits, then goes on without
installing. The step from 0.8.2 still runs with the old scripts, without this lock.

### New installation

The same page at the first start, for 65 MB. The groups (1,266 MB) follow in the background while the first track is already being built.

## When something fails

| Case | Result |
|---|---|
| Connection lost during an update from 0.8.3 on | The old version keeps running. **Install** keeps the finished assets; the archive starts again. |
| Connection lost on the progress page | The page says so and tries again by itself every 30 s. Finished files stay. It also names the missing packs with their links and the folder to put them in; each new try looks there first. |
| Damaged piece | Fetched once more, then reported with the file's name. Nothing is placed. |
| Disk full | Checked before the download, with the space needed. |
| Started twice | The second one opens the browser on the first and ends. |
| Closed or crashed while placing files | The next start places the rest, then starts the server. |
| A file is locked (virus scanner) | Short retries, then the message names the file. The server does not start with mixed assets. |
| A group is not there yet | Everything else works. The message says how far the download is. |
| GitHub not reachable at a normal start | No effect: a start needs the network only when files are missing. |

## Track Studio's packs

Until 0.8.2 they were files in `src/web`, cut every 64 MB, so one changed picture renews every part behind it. As part of `src/` they would also
go into the archive.

They lie in `assets/studio/`, named by their content:

| File | Holds | Packed |
|---|---|---|
| one per picture | 361 pictures | 190 MB |
| one per world | the models only this world uses | together with the shared ones 65 MB |
| `shared` | the 23 models of several worlds | 9 MB unpacked; repeated in each world it would be 41 MB |
| `parts` | the pictures and KN5 of the effects, roads, tunnel parts, grounds, surfaces | about 8.5 MB |
| `index` | the places of the pictures and the grounds | small |

- The grandstand stands in 14 worlds. With `shared`, a new one renews one file, not 14.
- **Code stays out.** The catalogue also carries the version numbers, 39 text files of the effects (Lua, shaders, INI, JSON; 0.07 MB packed), the
  configurations of the worlds and the fixed files of an export with Studio's Lua script. They go to `src/web/studio-texts-<hash>.json`, so into the
  archive. In `assets/` each Lua fix would need a new pack and load 8.5 MB again (19 commits changed Lua files from 20 to 24 December), and the
  version numbers would force a pack for every release.
- 192 of the 361 pictures are named by their content, and the models name them. A new picture therefore also renews the files that name it: a
  world, about 4 MB, or `shared`. Names that stay would save this, but are not worth the effort.
- `offline.ts` already joins a pack from its parts; the list gets longer. The places of the pictures move out of the model
  catalogue into the index, otherwise a new picture would renew the catalogue too.
- `workerKit.ts` puts the catalogue together again from these files and the texts.
- The folder stays out of Git, as the packs did.
- All pictures are named by the hash of their file, so equal ones are stored once.

## Changes in the code

| File | Change |
|---|---|
| `src/app/assetsync.py` | new: compare, fetch, place |
| `src/app/startpage.py` | new: the progress page and its small server |
| `src/app/assetloader.py` | new: the groups in the background |
| `src/server.py` | the sync before the heavy imports, only when run as the program; the background download; `/studio/` from `assets/studio` |
| `src/app/updater.py` | fetch the assets before `ready`; refuse an archive that contains `assets/` |
| `Start Map2Lap.bat`, `start.sh` | a lock while an update is installed |
| `src/app/version.py` | `latest()` also returns the place of `assets.json` |
| `tools/make_assets.py` | new: writes the next pack and `src/assets.json`; `--first <0.8.2 zip>` splits packs 1 and 2 |
| `tools/make_release.py` | no assets in the archives; stops when one contains `assets/` or when `src/assets.json` does not fit |
| `ui/tools/studioPacks.ts` | new: cuts the catalogue into files, texts and version numbers apart |
| `tools/test_update.py` | runs the real archives with their start scripts against a copy of GitHub, on Windows and Linux |
| `.gitattributes`, `.gitignore` | `-text` for `assets/**` and `src/assets.json`; `assets-new/`, `assets/studio/`, `src/assets.installed` |
| `ui/build.ts`, `ui/tools/studioWorker.ts`, `ui/src/studio/offline.ts`, `workerKit.ts` | Track Studio's files as above |
| `ui/src/hooks/useRelease.ts` | the size in the question and the progress of both downloads |
| `docs/release.md`, `README.md` | the new steps, the first start |

The places that read assets (over 30) do not change: the files lie where they lie today.

## Making a release

1. `make_assets.py` writes `dist/assets-<n>.pack` when something is new, and `src/assets.json`. This happens on one machine, and the list is
   committed.
2. `make_release.py` builds both archives with this list. The machine for the Windows archive needs neither the packs nor the parts of
   `assets/` that are not in Git. It works in a fresh clone, since an existing checkout can keep its old line endings (not tested).
3. Publish on GitHub as a **pre-release**, packs first. 0.8.2 asks for the latest release and does not see pre-releases.
4. Test the update from 0.8.2 with the public files on Windows and Linux. The test installation does not see a pre-release either, so set
   `LATEST_URL` in its `src/app/version.py` to `…/releases/tags/v0.8.3`. **Install** and everything after it then run as for a user, and
   the update replaces the changed file.
5. Turn the pre-release into the latest release. Only now do users get the update.

A fault found in step 4 reaches no user. After step 5 a fault needs a 0.8.4, since packs are not replaced.

## Tests

- **Unit tests:** nothing missing, new, changed and removed files, equal content, a damaged piece, an interruption in each step, unsafe paths,
  a full disk, an unknown file that stays, a local pack, 0.8.2 unpacked over 0.8.3, a second start.
- **Packing:** a Blender file, a recording and an uncommitted file never reach a pack.
- **A local server with ranges** that cuts the connection, answers slowly or answers without the range.
- **Archives:** neither contains `assets/`, not even as an empty folder. 0.8.2 would replace the user's whole folder with it.
- **The whole way** from 0.8.2 with the real archives, on Linux here and on Windows on `windoof`: update, open tab, progress page, first
  track, Track Studio. Also with the program closed in the middle.
- **From 0.8.3 to a trial 0.8.4**, three times: with a changed Lua file the user loads only the archive; with a new texture the archive and this
  picture; with a new picture of a Studio model also the index and the files that name it.

## Open

1. **Overtake.** The size is settled: 0.8.2 went through there with 799 MB (the user), the new Windows archive has 101 MB. The description there
   should say that Map2Lap loads about 1.3 GB from GitHub after the first start.
2. **`TRACK_VERSION`** is still 0.7.5. Whether 0.8.3 raises it is the user's decision.
3. **Later:** many old packs can be merged into a new one. Installed files are recognised by their hash, so nobody loads them again.
