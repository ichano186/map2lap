# Releases: Code and Assets Apart Implementation Plan

> **For agentic workers:** Work task by task. Steps use checkbox (`- [ ]`) syntax for tracking. Nothing is built before the user approves.

> **State, 25 December 2026:** Tasks 1 to 9 are built and tried on Windows and Linux; of Task 10 the publishing is open. Where the plan differs,
> the design and [docs/release.md](../../release.md) hold: groups that load after the start (`later` per file) replace the prefix list, and
> Map2Lap starts with 65 MB instead of all assets but Track Studio's.

**Goal:** From 0.8.3 on a release archive holds only code. Map2Lap fetches the missing and changed assets out of packs on GitHub. 0.8.2 gets there
with its own **Install** button.

**Architecture:** `src/assets.json` names every asset with its hash and its place in a pack. `assetsync` compares, fetches into `assets-new/` and moves
the files into `assets/`. It runs before the server loads the engine, and inside a running Map2Lap for the next update. `make_assets.py` writes the packs.

**Tech Stack:** Python standard library (`urllib`, `http.server`, `zlib`, `hashlib`), React, Bun, unittest, GitHub releases.

**Spec:** `docs/superpowers/specs/2026-12-24-release-assets-design.md`

## Global Constraints

- `Start Map2Lap.bat` and `start.sh` change only by the lock of Task 9. The step from 0.8.2 still runs with the old scripts, without the lock.
- No archive contains `assets/`, not even as an empty folder. 0.8.2 would replace the user's folder with it.
- Archive names stay `Map2Lap-<version>-win64.zip` and `-linux-x64.tar.gz`.
- `assetsync.py` and `startpage.py` import the standard library, `app.paths`, `app.version` and `app.system` only. Whoever sends the first request
  calls `system.trust_windows_certificates()` before it.
- `library/`, `settings.json`, `cache/`, `out/` and files in `assets/` that no list names are never touched.
- A Git checkout never syncs (`updater.possible()`).
- Start when the bug fixes in Track Studio are committed (the user's decision). Work in a worktree from local `main`, with links to `.venv`, `ui/node_modules`, `assets/textures` and `assets/library`. Never stage the links.
- Test first. Run only the test files of the task, no full suites. Commit, push and publish only when the user asks.

## Review Focus

- Closed at any moment: during the download, between two moved files, before `src/assets.installed` is written. The next start finishes. (Task 2, 4)
- One content for several paths: 91 paths share 10 contents today. A plain move would lose 81 of them. (Task 2)
- A pack is public for good: no Blender file, no recording, nothing uncommitted. (Task 1)
- The open 0.8.2 tab after its restart: it asks `/api/settings` every second and has to see the new version. (Task 4)
- A server that ignores the range and sends the whole pack with 200: read the wanted part, never save the wrong bytes. (Task 3)
- The user starts an update while Track Studio's files still load in the background: one download at a time, and `place` leaves the pieces of the
  other alone. (Task 2, 5)
- A release that changes only code needs no pack: no Lua, shader, configuration, version number, date or machine-dependent byte in `assets/studio/`. (Task 6)
- An archive, a list or a pack that do not belong together: noticed when packing, not by the user. (Task 1, 7)

---

### Task 1: The list and the packs

**Files:** Create `src/app/assetsync.py`, `tools/make_assets.py`, `engine/tests/test_assetsync.py`, `engine/tests/test_make_assets.py`. Modify
`.gitignore` (`assets-new/`, `assets/studio/`, `/assets-*.pack`, `src/assets.installed`), `.gitattributes` (`-text` for `assets/**` and `src/assets.json`).

**Produces:**
```python
# assetsync
LIST = "src/assets.json"; STAGED = "assets-new"; DONE = "src/assets.installed"; GAP = 256 * 1024
read_list(raw: bytes) -> dict                      # ValueError: format, a path outside assets/ or with "..", a place outside its pack
# make_assets
check(wanted, root) -> [str]                       # what does not fit the folder; files outside Git may be missing, with a note
next_list(old: dict | None, files: {path: Path}, number: int, url: str) -> (dict, [Piece])   # pieces: only content no pack has yet
write_pack(path, pieces) -> int                    # sorted by path, equal content once, zlib only where it is smaller
```
Command: `make_assets.py [--first dist/Map2Lap-0.8.2-win64.zip]`. `--first` writes pack 1 from that archive, without the three
files replaced since (26 MB nobody needs), and pack 2 from the rest.

- [ ] Tests for the list: a round trip; refused are an unknown format, `../x`, `/x`, `C:\x`, `library/x`, a place beyond the pack's end.
- [ ] Tests for the packs: every piece unpacks to its file; no new content writes no pack and keeps the old places; one changed file gives a pack with one piece;
  a file that went is in `removed`, and leaves it when it comes back; two equal files share one piece; a pack of 2 GiB or more stops.
- [ ] The files come from `make_release.files`, `textures`, `library` and `studio_packs`, with `release_asset`. Test: a `.blend`, `synth_demo.ogg` and an own song
  stay out, Jupiter's two files go in.
- [ ] An uncommitted or changed file in the Git part of `assets/` stops the tool with its name.
- [ ] The tool prints the new and changed files with their sizes and writes the pack only with `--write`.
- [ ] `git ls-files --eol assets src/assets.json` shows `attr/-text` for every file, and no content changes.
- [ ] Run with `--first` on this machine. Expected: about 682 MB and 396 MB, since Track Studio's files still lie in `src/web`. After Task 6 again: 682 MB
  and about 658 MB. Unpack both and compare every hash with the folder.

### Task 2: Compare and place

**Files:** Modify `assetsync.py`, `test_assetsync.py`.

**Produces:**
```python
missing(wanted, root, quick=False) -> [path]       # quick: only whether the files exist
split(wanted, paths) -> (now, later)               # later: the prefixes in wanted["later"]
installed(wanted, root) -> bool                    # src/assets.installed holds the hash of this list
place(wanted, root) -> [path]                      # copy or move, delete "removed", write src/assets.installed; returns what is still missing under "later"
tidy(wanted, root) -> None                         # after a new version was placed: pieces in assets-new/ its list does not name
```
- [ ] Tests: new, changed, equal and unknown files; a user's file that is in no list stays; `removed` deletes only its paths.
- [ ] A content for three paths reaches all three, also when it is interrupted after the first and after the second.
- [ ] Interruption after each single move, and before the mark: a second `place` ends in the same state.
- [ ] 0.8.3 installed, old assets put over it, `src/` replaced: everything is compared again and the old files are found. The same with an empty mark.
- [ ] A missing file under `later`: the mark is written, and the file is returned. Any other missing file: no mark.
- [ ] Pieces of a next update in `assets-new/` survive `place` and a normal start, and go with `tidy` when another version was installed instead.
- [ ] A locked file is retried for 10 s, then the error names it, and the mark is not written.
- [ ] `quick` finds a deleted file and leaves a file the user changed alone.

### Task 3: Fetch

**Files:** Modify `assetsync.py`, `test_assetsync.py`. Create `engine/tests/pack_server.py` (ranges, and on request: cut off, slow, 200 instead of 206, wrong bytes).

**Produces:**
```python
ranges(wanted, paths, staged) -> [Range]           # one per run of neighbours, across gaps up to GAP
fetch(wanted, paths, root, progress, stop=None)    # progress(done, total); stop: an Event another download sets
space(wanted, paths, root) -> (needed, free)
```
- [ ] Each piece is unpacked, checked against its SHA-256 and renamed inside `assets-new/`. A damaged one is fetched once more, then reported by name.
- [ ] A cut connection keeps finished pieces, and a second run asks only for the rest. Watch the requests the test server saw.
- [ ] One range per request. 200 instead of 206 still gives the right bytes.
- [ ] `assets-<n>.pack` in the Map2Lap folder is used without any request. A damaged or half one falls back to the network.
- [ ] Too little free space is reported before the first request, with both numbers.

### Task 4: Before the server starts

**Files:** Create `src/app/startpage.py`, `engine/tests/test_startpage.py`. Modify `src/server.py`.

**Produces:** `startpage.run(root, port, browser: bool) -> bool`: whether it opened the browser. Returns at once when nothing is to do.

It is called in `server.py` right after `named.restart_as("server")`, before `import generator`. On Windows `restart_as` starts a second process, and
only that one may sync. It calls `system.trust_windows_certificates()` first, as the server does.

- [ ] The page answers before the comparison begins (test: a comparison that waits) and says "Checking files …". It is skipped when the mark fits and nothing
  is missing.
- [ ] `/` gives the page, `/api/assets` its progress, `/api/settings` the version with `"starting": true`, everything else 503.
- [ ] The page is one string without outside files. It shows how much is loaded, tries again by itself after 30 s, and loads Map2Lap once `/api/settings`
  answers without `starting`.
- [ ] After a failed download the page also names the missing packs with their links and the Map2Lap folder to put them in. Each new try looks there first.
- [ ] The browser opens once: here when the page is needed, then not again when the server starts; otherwise by the server as today. With `--no-browser` never.
- [ ] A lock on `out/map2lap.lock` (`msvcrt.locking`; `fcntl.lockf`, which forked children do not inherit), from before the comparison until the server ends. A
  second start prints that Map2Lap is running, opens the browser on it and ends with code 0. After a crash and after exit code 75 the lock is free. Test
  with two processes, also during the background download, on Windows too.
- [ ] The certificates of Windows are set up before the first request (test: the order of the two calls).
- [ ] The port is free again before the server binds it.
- [ ] Importing `server` starts nothing (tests, worker processes).
- [ ] After the start a thread fetches what is `later` and places each file when it is complete. `/api/assets` of the real server tells its progress.
  Closed in the middle: the next start goes on, without the page.
- [ ] Trial in a temporary folder: unpacked 0.8.2, code of this branch, no network but both packs in the folder. The server starts and the page opens. Track
  Studio is not part of it before Task 6.

### Task 5: Updates from 0.8.3 on

**Files:** Modify `src/app/updater.py`, `src/app/version.py`, `src/server.py`, `test_updater.py`, `test_server_update.py`.

**Produces:** `latest()` also returns `"assets": {"url", "size", "digest"} | None`. `GET /api/update/size` returns `{"program", "assets"}` in bytes.

- [ ] Order: list, assets, archive, `update/ready`. The list in the archive has to equal the one from the release.
- [ ] No connection halfway through the assets: no `ready`, the old version keeps running, and **Install** fetches only the rest. Halfway through the archive: the
  assets stay, the archive starts again.
- [ ] `assets-new/` survives the failed update, `update/` does not, as today.
- [ ] An archive with `Map2Lap/assets` is refused in both formats, like `Map2Lap/library`.
- [ ] A release without `assets.json` still installs when its list equals the installed one, otherwise it is refused.
- [ ] The background download of Task 4 stops after its current piece when an update starts, and its finished pieces count. The update then fetches all that
  its own list names, Track Studio's files included. If it fails, the background download goes on at the next start.

### Task 6: Track Studio's files

**Files:** Modify `tools/studio_scenery.py`, `ui/build.ts`, `ui/dev.ts`, `ui/tools/studioWorker.ts`, `ui/src/studio/offline.ts`, `workerKit.ts`, their tests, `src/server.py` (`/studio/`),
`tools/make_release.py` (`studio_packs`), `test_materialupdates.py`, `ui/e2e/studio.e2e.ts` (the route of the retry test), `ui/AGENTS.md`.

**Produces:** `assets/studio/{world-<name>,shared,parts,sheet,index}-<hash>.<ext>` and, in Git and in the archive, `src/web/studio-texts-<hash>.json`.
```ts
STUDIO_PACKS = {models: string[]; parts: string; textures: string[]; index: string; texts: string}
StudioPacks  = {models: Blob[]; parts: Blob; textures: Blob; sheets: Record<string, [number, number]>; texts: Texts}
Texts        = {files; worlds; assets /* the effects that are UTF-8 text */; version: string; trackVersion: string}
```

- [ ] One file per picture. A model of one world goes into the file of that world, one of several worlds (23 today) into `shared`. `roads`, `shells`,
  `ground`, `surfaces` and the pictures and KN5 of `effects` go into `parts`. The places of the pictures and the grounds go into the index.
- [ ] `files`, the configurations of the worlds, the 39 text files of `effects`, `version` and `trackVersion` go into the texts. `workerKit` joins both, so
  `kit.files`, `kit.effects` and `kit.version` in `export/` stay as they are.
- [ ] Test, what changes in `assets/studio/`: nothing for another version, a changed Lua file, shader or configuration. For another grandstand only `shared`. For
  another picture the picture, the index and the files that name it, since 192 pictures are named by their content.
- [ ] A second export without `cache/studio-scenery` gives the same names. If not, find the byte that depends on the run.
- [ ] `make_release.studio_packs` reads the names from the page and `make_assets.py` takes exactly these files.
- [ ] Test: the kit a worker gets equals the one of today, for every model and picture.
- [ ] `bun run build` empties `assets/studio/` first, so old files do not get into a pack.
- [ ] Open Track Studio and export one track. Compare the loading time with today: 361 small requests instead of 3 large ones.

### Task 7: Packing the archives

**Files:** Modify `tools/make_release.py`, `test_materialupdates.py`.

- [ ] Neither archive has an entry below `Map2Lap/assets`, checked in the finished file. Both have an empty `Map2Lap/src/assets.installed`.
- [ ] Packing stops when `src/assets.json` is not committed, a file in the folder differs from it or is not in it, or the page names a Track Studio file it does
  not list. The message names `make_assets.py`. Missing textures, Library and Track Studio files do not stop it, so Windows can pack without them.
- [ ] Expected sizes: about 99 MB (Windows) and 138 MB (Linux). Above 200 MB it stops.

### Task 8: The page

**Files:** Modify `ui/src/hooks/useRelease.ts`, `types.ts`, `ui/src/App.tsx`, `offline.ts`. Create `useRelease.test.ts`.

- [ ] The question names the size. Proposed: "Install Map2Lap 0.8.4? It loads 112 MB and restarts. Your settings, tracks and map data stay."
- [ ] One percentage over archive and assets.
- [ ] Track Studio opened too early: "Track Studio is still loading its models (45 %)." It opens by itself when they are there.
- [ ] `bun run check`, `bun run build`, then only the browser tests of these places.

**Needs the user:** the wording above and the look of the start page.

### Task 9: The whole way

**Files:** Modify `Start Map2Lap.bat`, `start.sh`, `tools/test_update.py`, `test_update_launcher.py`, `test_update_tool.py`.

- [ ] Both start scripts install an update under a lock that the system releases when the process ends (`flock` in `start.sh`, a file held open in the
  batch file). A second start waits, then goes on without installing. Test on both systems: two starts at once, and one killed while installing. Without the
  lock a second double-click can leave the folder without `python/` (reproduced with the `start.sh` of 0.8.2).
- [ ] The launcher tests, Windows and Linux: an update without `assets/` leaves that folder alone.
- [ ] `test_update.py` gets a direct way on Linux: unpack, the install block of the old `start.sh` with `sh`, the new Python. Today it always runs `cmd` first and
  Linux only in WSL, so it does not run on this machine. On Windows both ways stay.
- [ ] `test_update.py` installs over 0.8.2, places the assets from `dist/`, starts the new Python and compares every hash with the list.
- [ ] The same without 0.8.2, as a new installation.
- [ ] Trials of 0.8.4 over 0.8.3. The test server hands out: nothing for a changed Lua file, one piece for a new file in `assets/textures`, and for a new picture of
  a Studio model that picture, the index and the files that name it.
- [ ] Linux here. Windows on `windoof`: code by push and pull, archives by download.

### Task 10: Docs and release

**Files:** Modify `docs/release.md`, `docs/architecture.md`, `README.md`, `tools/README.md`, `src/app/version.py`, and the docstrings of `updater.py`, `libraryfolders.py`
and `make_release.py`, which say that an update replaces `assets/` whole.

- [ ] `VERSION = "0.8.3"`. `TRACK_VERSION` is the user's decision: it marks older tracks as old.
- [ ] On this machine: `bun run build`, `make_assets.py --first …`, commit the list, `make_release.py --linux`, `test_update.py`. On Windows, in a fresh
  clone of the same commit: `make_release.py --win`, `test_update.py`. An existing checkout can keep old line endings and would stop the packing. The list in both archives has the hash of the `assets.json` that gets published.
- [ ] **Stop: the user's go.** Push, then publish as a pre-release: packs, `assets.json`, archives. The names of the packs in the notes as "loaded by Map2Lap itself".
- [ ] Update a real 0.8.2 on Linux and on `windoof` from the public files. It does not see a pre-release, so set `LATEST_URL` in its `src/app/version.py` to
  `https://api.github.com/repos/zabooz/map2lap/releases/tags/v0.8.3` and press **Install**. Close it once in the middle. Then build a track and open Track Studio.
- [ ] Check that `releases/latest` still answers 0.8.2.
- [ ] **Stop: the user's go.** Make it the latest release, then press **Install** in a real 0.8.2.
- [ ] Overtake gets the Windows archive. The description says that the first start loads about 1.3 GB from GitHub.

## Order

1 to 10 as numbered. Task 6 comes before 7: until then Track Studio's packs lie in `src/web` and would get into the archive. The first complete
trial is Task 9.

The packs for the public are written only once, after everything that goes into 0.8.3 is merged: a published pack is never replaced.

## If it goes wrong

| When | Way back |
|---|---|
| Before the pre-release | Nothing is public. |
| Pre-release has a fault | Delete it, fix, publish again. No user has seen it. |
| Fault in the code after the release | 0.8.4 with new code and the same packs. |
| Wrong asset after the release | 0.8.4 with a small pack 3. |
| The step from 0.8.2 fails for users | Make 0.8.2 the latest release again, which stops further updates. Who is stuck unpacks the new archive over the folder. |
