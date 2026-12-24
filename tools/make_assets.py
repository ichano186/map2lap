"""Write the next pack of assets and the list src/assets.json: what is new or changed since the last release goes into
dist/assets-<n>.pack, everything else stays where it lies in the older packs (docs/release.md, src/app/assetsync.py).

    .venv/bin/python tools/make_assets.py                                  # show what is new, write nothing
    .venv/bin/python tools/make_assets.py --write                          # the pack, and the list to commit
    .venv/bin/python tools/make_assets.py --first dist/Map2Lap-0.8.2-win64.zip [--write]     # packs 1 and 2 of 0.8.3

A published pack stays online for good and is never changed: read the files it names before publishing. Run it on the machine that
has all assets, after `bun run build` and with VERSION set, then commit the list. The archives are built with that list.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile
import zlib

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(HERE, "src"), os.path.join(HERE, "tools")]
from app import assetsync, version  # noqa: E402
import get_textures  # noqa: E402
import make_release  # noqa: E402

LIMIT = 2 << 30         # GitHub's limit for a release file: less than 2 GiB
LATER = list(assetsync.GROUPS)
# What the server reads as it starts and the models it lists in the Library. The models themselves follow with the songs.
INDEXES = ("assets/music/designs.json", "assets/music/objects.json")


def group(path):
    """The group of an asset that may follow after the start, None for one that tracks from the map need. An asset without a rule
    counts as needed: a start that waits a little longer is better than a build that lacks a file. Pure."""
    top, name = path.split("/")[1], path.rsplit("/", 1)[-1]
    if top == "music":
        return None if path in INDEXES else "songs"
    if top == "textures":
        return None if path.split("/")[2] in get_textures.TEXTURES and name.endswith("_Color.jpg") else "songs"
    return {"library": "library", "studio": "studio", "alpine-trees": "songs"}.get(top)


def sources():
    """{path in the release: file} of every asset that a release ships, by the rules of make_release."""
    names = {f for system in ("win", "linux") for f in make_release.files(system) if f.startswith("assets/")}
    found = {f: Path(make_release.HERE, f) for f in names}
    found.update((rel, Path(path)) for path, rel in make_release.textures()+make_release.library()+make_release.studio_packs()
                 if rel.startswith("assets/"))
    return dict(sorted(found.items()))


def require_committed(files, root=HERE):
    """Stop when a file of the Git part of assets/ is new, changed or gone: a published pack can't be taken back."""
    out = subprocess.run(["git", "status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--", "assets"], cwd=root,
                         capture_output=True, check=True).stdout.decode("utf-8").split("\0")
    bad = [(line[:2], line[3:]) for line in out if line]
    names = [name for state, name in bad if name in files or "D" in state and make_release.release_asset(name)]
    if names:
        raise SystemExit("Not committed, so not packed:\n  "+"\n  ".join(names))


def _read(path):
    raw = Path(path).read_bytes()
    return hashlib.sha256(raw).hexdigest(), len(raw)


def _squeeze(path):
    """A file's bytes for the pack and whether they are compressed. JPEG, WebP and the like gain nothing."""
    raw = Path(path).read_bytes()
    small = zlib.compress(raw, 9)
    return (small, True) if len(small) < .98*len(raw) else (raw, False)


def pack(old, files, number, url, stream):
    """Write the content of files {path: file} that no pack of the list old holds to stream, as pack `number` at url.
    Returns (the list, the paths of the new pieces); without new content nothing is written and no pack is added."""
    old = old or {"packs": {}, "removed": [], "files": {}}
    places = {e["sha256"]: {k: e[k] for k in ("pack", "at", "bytes", "zip") if k in e} for e in old["files"].values()}
    with ThreadPoolExecutor() as pool:
        facts = dict(zip(files, pool.map(_read, files.values())))
        order = sorted(files, key=lambda p: (-1 if group(p) is None else LATER.index(group(p)), p))
        fresh, seen = [], set(places)
        for path in order:
            if facts[path][0] not in seen:
                seen.add(facts[path][0])
                fresh.append(path)
        at = 0
        for i in range(0, len(fresh), 64):              # (a few at a time: the pieces of all of them would fill the memory)
            for path, (raw, small) in zip(fresh[i:i+64], pool.map(_squeeze, (files[p] for p in fresh[i:i+64]))):
                stream.write(raw)
                places[facts[path][0]] = dict(pack=number, at=at, bytes=len(raw), **({"zip": True} if small else {}))
                at += len(raw)
    if at >= LIMIT:
        raise SystemExit(f"The pack has {at/2**30:.2f} GiB, GitHub takes less than 2 GiB per file: split it")
    entries = {p: dict(sha256=facts[p][0], size=facts[p][1], **places[facts[p][0]], **({"later": group(p)} if group(p) else {}))
               for p in sorted(files)}
    packs = {**old["packs"], **({str(number): {"url": url, "size": at}} if fresh else {})}
    return {"format": 1, "packs": packs, "later": LATER, "removed": sorted({*old["removed"], *old["files"]}-set(files)),
            "files": entries}, fresh


def text(wanted):
    """The list as it is committed: one line per asset, so a change of a few shows as such. Pure."""
    line = lambda value: json.dumps(value, separators=(",", ":"), ensure_ascii=False)
    head = [f'"{key}":{line(wanted[key])}' for key in ("format", "packs", "later", "removed")]
    return "{"+",\n".join(head)+',\n"files":{\n'+",\n".join(f"{line(p)}:{line(e)}" for p, e in wanted["files"].items())+"\n}}\n"


def check(wanted, files):
    """[(path, why)] of what differs between the list and files {path: file}. A listed file that is not here is fine: the machine
    for the Windows archive has neither the textures nor the library."""
    with ThreadPoolExecutor() as pool:
        facts = dict(zip(files, pool.map(_read, files.values())))
    return [(p, "not in the list" if p not in wanted["files"] else "changed") for p in sorted(files)
            if p not in wanted["files"] or facts[p] != (wanted["files"][p]["sha256"], wanted["files"][p]["size"])]


def published():
    """The list of the newest release that has one, or None: (tag, list)."""
    git = lambda *args: subprocess.run(["git", *args], cwd=HERE, capture_output=True, text=True, encoding="utf-8")
    tags = sorted(git("tag", "--list", "v*").stdout.split(), key=lambda t: version.key(t[1:]), reverse=True)
    for tag in tags:
        found = git("show", f"{tag}:{assetsync.LIST}")
        if tag != f"v{version.VERSION}" and found.returncode == 0:
            return tag, assetsync.read_list(found.stdout.encode("utf-8"))
    return None, None


def _url(number):
    return f"{version.REPO_URL}/releases/download/v{version.VERSION}/assets-{number}.pack"


def _store(old, files, number, write):
    """pack() into dist/ (or nowhere): the list, and a line for each new file with its size."""
    target = Path(make_release.DIST, f"assets-{number}.pack")
    target.parent.mkdir(exist_ok=True)
    part = Path(str(target)+".part") if write else Path(os.devnull)
    with open(part, "wb") as stream:
        wanted, fresh = pack(old, files, number, _url(number), stream)
    if write and fresh:
        os.replace(part, target)
    elif write:
        part.unlink()
    print(f"assets-{number}.pack: {len(fresh)} new files, {wanted['packs'].get(str(number), {'size': 0})['size']/1e6:.1f} MB")
    return wanted, fresh


def _of_archive(archive, files):
    """(the files that the release archive holds with the same content, the paths of its assets that no longer ship)."""
    with zipfile.ZipFile(archive) as z:
        names = {i.filename.split("/", 1)[1]: i for i in z.infolist() if i.filename.startswith("Map2Lap/assets/") and not i.is_dir()}
        same = {p: f for p, f in files.items() if p in names and names[p].file_size == f.stat().st_size and z.read(names[p]) == f.read_bytes()}
    return same, sorted(set(names)-set(files))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--first", metavar="ZIP", help="the last release with its assets in the archive: they become pack 1, the rest pack 2")
    ap.add_argument("--write", action="store_true", help="write the pack into dist/ and the list")
    a = ap.parse_args()
    files = sources()
    require_committed(files)
    tag, old = published()
    if bool(a.first) == bool(old):
        raise SystemExit(f"{tag} has a list already: leave --first out" if old else "No release has a list yet: use --first")
    if a.first:
        same, gone = _of_archive(a.first, files)
        old, _ = _store(None, same, 1, a.write)
        old["removed"] = gone
    number = max(map(int, old["packs"]))+1
    wanted, fresh = _store(old, files, number, a.write)
    for path in fresh:
        print(f"  {files[path].stat().st_size/1e6:8.2f} MB  {path}")
    for path in wanted["removed"]:
        print(f"  no longer shipped: {path}")
    if a.write:
        Path(HERE, assetsync.LIST).write_bytes(text(wanted).encode("utf-8"))
        print(f"{assetsync.LIST}: {len(wanted['files'])} files. Commit it before make_release.py.")


if __name__ == "__main__":
    main()
