"""Whether releases install, start and update as they do for users: this version's archives (dist/, tools/make_release.py) and packs
(tools/make_assets.py), and a published release, run with their own start scripts, bundled Python and server against a copy of
GitHub on this PC. Run it on Windows and on Linux.

    .venv/bin/python tools/test_update.py                       # all three trials, Windows: .venv\\Scripts\\python.exe
    .venv/bin/python tools/test_update.py update --from v0.8.2  # an installed older release updates itself to this one
    .venv/bin/python tools/test_update.py new                   # only this archive: assets arrive, tracks get built (needs the net)
    .venv/bin/python tools/test_update.py next                  # this version updates itself to a next one with other assets
    .venv/bin/python tools/test_update.py github                # two pieces of a published release, over the real GitHub

The copies of the archives differ from the files in dist/ in three texts: Map2Lap's port (--port: 8800 may be in use), the address
asked for the newest release and the addresses of the packs. The Assetto Corsa folder is an empty one, everything happens in a
temporary folder below out/, and only the processes started here are ended. A published archive is downloaded once into
dist/published/ and checked against GitHub's SHA-256.
"""
import argparse
from contextlib import contextmanager
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(HERE, "src"), os.path.join(HERE, "tools")]
from app import assetsync, updater, version  # noqa: E402
import make_assets  # noqa: E402
import make_release  # noqa: E402

WIN = os.name == "nt"
SUFFIX = "win64.zip" if WIN else "linux-x64.tar.gz"
PUBLISHED = os.path.join(make_release.DIST, "published")
DOWNLOADS = version.REPO_URL + "/releases/download/"
NEW_ASSET = "assets/trial-new.json"
OWN = {"library/objects/own/asset.json": "my object", "cache/mine.txt": "map data", "out/mine.txt": "a build"}     # (a user's files)
PARIS = {"name": "paris_trial", "title": "Paris Trial", "points": [[48.8695, 2.31344], [48.8713, 2.31566]], "width": 100}
# run by the installed Python in the installed folder: is everything there, bit for bit, and does the engine import
PROBE = """import json, os, sys
root = os.getcwd()
sys.path[:0] = [os.path.join(root, "engine"), os.path.join(root, "src")]
from app import assetsync, version
wanted = assetsync.load(root)
missing = assetsync.missing(wanted, root)
gone = [p for p in wanted["removed"] if os.path.exists(p)]
os.chdir("engine")
import earthfast, generator
print("PROBE " + json.dumps({"version": version.VERSION, "earthfast": earthfast.VERSION, "missing": missing[:5], "gone": gone}))
"""


def say(text):
    print(time.strftime("%H:%M:%S ")+text, flush=True)


def expect(true, what):
    """Say what was checked; the trial ends at the first thing that is wrong."""
    say(("  ok   " if true else "  BAD  ")+what)
    if not true:
        raise SystemExit("FAILED: "+what)


# ---- archives

def published(tag):
    """The GitHub release tag (None: the latest): {"version", "assets": {name: (url, sha256 or None)}}."""
    url = version.LATEST_URL if tag is None else version.LATEST_URL.replace("/latest", f"/tags/{tag}")
    req = urllib.request.Request(url, headers={"User-Agent": version.USER_AGENT, "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        rel = json.load(r)
    return {"version": rel["tag_name"].lstrip("v"), "assets": {
        a["name"]: (a["browser_download_url"], (a.get("digest") or "").removeprefix("sha256:") or None) for a in rel["assets"]}}


def _sha256(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def archive_of(rel):
    """The local path of rel's archive for this system, downloaded once into dist/published/ (apart from dist/'s own archives: a
    published one can have the same name) and checked against its SHA-256."""
    name = next((n for n in rel["assets"] if n.endswith("-"+SUFFIX)), None)
    if name is None:
        raise SystemExit(f"Release {rel['version']} has no *{SUFFIX}")
    url, sha = rel["assets"][name]
    path = os.path.join(PUBLISHED, name)
    if not os.path.exists(path):
        os.makedirs(PUBLISHED, exist_ok=True)
        say(f"Downloading {name} ...")
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": version.USER_AGENT}), timeout=300) as r, \
                open(path+".part", "wb") as f:
            shutil.copyfileobj(r, f, 1 << 20)
        os.replace(path+".part", path)
    if sha and _sha256(path) != sha:
        os.remove(path)
        raise SystemExit(f"{name}: wrong SHA-256, deleted (run again)")
    return path


def ours():
    """This version's archive in dist/."""
    path = os.path.join(make_release.DIST, f"{make_release.NAME}-{version.VERSION}-{SUFFIX}")
    if not os.path.isfile(path):
        raise SystemExit(f"{os.path.relpath(path, HERE)} is missing: run tools/make_release.py first")
    return path


def addressed(name, raw, port, url):
    """The content of the archive's file name with the trial's port and addresses. Pure."""
    changes = {"src/server.py": [(b"PORT = 8800", b"PORT = %d" % port)],
               "src/app/version.py": [(version.LATEST_URL.encode(), url.encode()+b"/latest")],
               "src/assets.json": [(DOWNLOADS.encode(), url.encode()+b"/")]}
    for old, new in changes.get(name.removeprefix("Map2Lap/"), ()):
        if old not in raw:
            raise ValueError(f"{name} has no {old.decode()}")
        raw = raw.replace(old, new)
    return raw


def redirect(src, dst, port, url, replace=None):
    """Copy the archive src to dst with addressed() content. replace: {name in the archive: other bytes}, taken as they are."""
    content = lambda name, read: replace[name] if replace and name in replace else addressed(name, read(), port, url)
    if str(src).endswith(".zip"):
        with zipfile.ZipFile(src) as old, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as new:
            for info in old.infolist():
                new.writestr(info, b"" if info.is_dir() else content(info.filename, lambda: old.read(info)))
        return
    with tarfile.open(src) as old, tarfile.open(dst, "w:gz", compresslevel=1) as new:
        for info in old:
            raw = content(info.name, lambda: old.extractfile(info).read()) if info.isfile() else None
            if raw is not None:
                info.size = len(raw)
            new.addfile(info, None if raw is None else io.BytesIO(raw))


def unpack(archive, folder):
    if str(archive).endswith(".zip"):
        with zipfile.ZipFile(archive) as z:
            z.extractall(folder)
    else:
        with tarfile.open(archive) as t:
            t.extractall(folder, filter="data")


def next_list(old, number, url, stream, changed, gone):
    """The list of release `number` after the list old: changed {path: other content}, gone (a path) is no longer shipped and NEW_ASSET
    is new. Their pack goes to stream. Pure but for that."""
    last = max(map(int, old["packs"]))+1
    files, at = {p: dict(e) for p, e in old["files"].items() if p != gone}, 0
    for path, raw in {**changed, NEW_ASSET: json.dumps({"trial": number}).encode()}.items():
        stream.write(raw)
        keep = {"later": files[path]["later"]} if "later" in files.get(path, {}) else {}
        files[path] = dict(sha256=hashlib.sha256(raw).hexdigest(), size=len(raw), pack=last, at=at, bytes=len(raw), **keep)
        at += len(raw)
    return {**old, "packs": {**old["packs"], str(last): {"url": f"{url}/v{number}/assets-{last}.pack", "size": at}},
            "removed": sorted({*old["removed"], gone}), "files": dict(sorted(files.items()))}


# ---- the copy of GitHub

class GitHub(ThreadingHTTPServer):
    """Serves the newest release and the files of all, ranges as GitHub does. sent: {name: bytes}. cut: {name: bytes after which its
    next answer breaks off}. rate: bytes/s of each answer, None for no limit."""
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), _Release)
        self.url = f"http://127.0.0.1:{self.server_address[1]}"
        self.files, self.sent, self.cut, self.rate, self.latest = {}, {}, {}, None, None

    def publish(self, number, files):
        """Release `number` with files {name: path} becomes the newest."""
        for name, path in files.items():
            self.files[f"v{number}/{name}"] = Path(path)
        self.latest = {"tag_name": "v"+number, "html_url": self.url, "assets": [
            {"name": n, "browser_download_url": f"{self.url}/v{number}/{n}", "size": os.path.getsize(p), "digest": "sha256:"+_sha256(p)}
            for n, p in files.items()]}

    def total(self):
        return sum(self.sent.values())


class _Release(BaseHTTPRequestHandler):
    def do_GET(self):
        github, name = self.server, self.path.lstrip("/")
        if name == "latest":
            raw = json.dumps(github.latest).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            return self.wfile.write(raw)
        path = github.files.get(name)
        if path is None:
            return self.send_error(404)
        size = path.stat().st_size
        span = re.fullmatch(r"bytes=(\d+)-(\d+)", self.headers.get("Range") or "")
        start, end = (int(span[1]), min(int(span[2])+1, size)) if span else (0, size)
        self.send_response(206 if span else 200)
        self.send_header("Content-Length", str(end-start))
        if span:
            self.send_header("Content-Range", f"bytes {start}-{end-1}/{size}")
        self.end_headers()
        stop = start+github.cut.pop(name) if name in github.cut else end
        try:
            with open(path, "rb") as f:
                f.seek(start)
                while start < stop and (chunk := f.read(min(1 << 16, stop-start))):
                    self.wfile.write(chunk)
                    start += len(chunk)
                    github.sent[name] = github.sent.get(name, 0)+len(chunk)
                    if github.rate:
                        time.sleep(len(chunk)/github.rate)
        except OSError:         # (Map2Lap was ended in the middle)
            pass
        self.close_connection = True

    def log_message(self, *args):
        pass


# ---- an installed Map2Lap

class Map2Lap:
    """A release folder below tmp with its start script. port: Map2Lap's own."""

    def __init__(self, tmp, port):
        self.tmp, self.root, self.url, self.process = Path(tmp), Path(tmp, make_release.NAME), f"http://127.0.0.1:{port}", None
        self.log, self.tabs = Path(tmp, "log.txt"), Path(tmp, "tabs.txt")
        Path(tmp, "ac/content/tracks").mkdir(parents=True)
        Path(tmp, "ac/acs.exe").touch()
        Path(tmp, "home").mkdir()
        Path(tmp, "tab.py").write_text(f"import sys\nopen({str(self.tabs)!r}, 'a').write(sys.argv[1] + '\\n')\n")

    def user_files(self):
        """Settings with the empty AC folder, and files of the user's own that no update may touch."""
        for name, text in {**OWN, "settings.json": json.dumps({"ac_path": str(self.tmp / "ac"), "cores": 50})}.items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(text, encoding="utf-8")

    def start(self):
        """What a double-click does. Tabs are counted instead of opened."""
        tab = f'"{Path(sys.executable).as_posix()}" "{(self.tmp / "tab.py").as_posix()}" %s'
        env = {**os.environ, "MAP2LAP_TERMINAL": "1", "BROWSER": tab, "HOME": str(self.tmp / "home")}
        extra = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if WIN else {"start_new_session": True}
        with open(self.log, "ab") as log:
            self.process = subprocess.Popen(["cmd.exe", "/d", "/c", str(self.root / "Start Map2Lap.bat")] if WIN else ["sh", str(self.root / "start.sh")],
                                            cwd=self.root, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log, **extra)

    def kill(self):
        """End the start script and everything it started, as closing the window or a power cut would."""
        if self.process and WIN:
            subprocess.run(["taskkill", "/PID", str(self.process.pid), "/T", "/F"], capture_output=True)
        elif self.process:
            try:
                os.killpg(self.process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        if self.process:
            self.process.wait()
        self.process = None

    def ask(self, path, body=None):
        """(HTTP code, the answer), (None, None) while nothing answers."""
        data = None if body is None else json.dumps(body).encode()
        headers = {"Content-Type": "application/json", "Origin": self.url, "Host": self.url.removeprefix("http://")}
        try:
            with urllib.request.urlopen(urllib.request.Request(self.url+path, data, headers), timeout=60) as r:
                raw, code = r.read(), r.status
        except urllib.error.HTTPError as e:
            raw, code = e.read(), e.code
        except OSError:
            return None, None
        try:
            return code, json.loads(raw)
        except ValueError:
            return code, raw

    def wait(self, what, true, seconds=300):
        """The first true answer of true(); the trial ends when it takes too long or the start script ends."""
        end = time.monotonic()+seconds
        while not (got := true()):
            if time.monotonic() > end or self.process.poll() is not None:
                tail = self.log.read_text(encoding="utf-8", errors="replace")[-3000:]
                raise SystemExit(f"FAILED: waiting for {what}\n{tail}")
            time.sleep(.1)
        return got

    def running(self, number):
        """Wait for the server of version `number` itself, not its start page."""
        def there():
            _, got = self.ask("/api/settings")
            return isinstance(got, dict) and got.get("version") == number and not got.get("starting")
        self.wait(f"Map2Lap {number}", there)

    def groups(self):
        _, got = self.ask("/api/assets")
        return {k: g["ready"] for k, g in got["groups"].items()} if isinstance(got, dict) and "groups" in got else {}

    def complete(self):
        self.wait("all assets", lambda: (g := self.groups()) and all(g.values()), 900)

    def built(self, what, name):
        """Wait for the running build and look for a track of that name (a pattern) in the empty Assetto Corsa folder."""
        self.wait(what, lambda: (self.ask("/api/status")[1] or {}).get("state") in ("done", "error"), 1500)
        _, job = self.ask("/api/status")
        expect(job["state"] == "done", f"{what} is built {job.get('error') or ''}")
        found = [p.parent.name for p in (self.tmp / "ac/content/tracks").glob(name+"/*.kn5")]
        expect(bool(found), f"it is installed: {sorted(set(found))}")

    def install(self):
        """Press "Install update" and follow it like the page: "restarting", or the message of an update that failed."""
        code, got = self.ask("/api/update/install", {})
        expect(code == 200, f"the update starts ({got})")
        while True:
            _, got = self.ask("/api/update/progress")
            if not isinstance(got, dict) or got.get("state") in (None, "restarting"):
                return None
            if got["state"] == "error":
                return got["error"]
            time.sleep(.1)

    def check(self, number, tabs):
        """Everything of version `number` is there, the user's files stayed, the page and Track Studio answer, no second tab."""
        r = subprocess.run([str(self.root / updater.PYTHON), "-c", PROBE], cwd=self.root, capture_output=True, text=True, encoding="utf-8", errors="replace")
        line = next((ln for ln in r.stdout.splitlines() if ln.startswith("PROBE ")), None)
        got = json.loads(line[6:]) if line else {"error": r.stderr[-1500:]}
        expect(got.get("version") == number and got["missing"] == [] and got["gone"] == [], f"every asset bit for bit: {got}")
        expect(all((self.root / p).read_text(encoding="utf-8") == t for p, t in OWN.items()), "the user's own files stayed")
        expect(json.loads((self.root / "settings.json").read_text(encoding="utf-8"))["cores"] == 50, "the settings stayed")
        left = [n for n in ("update", "assets-new", "vendor") if (self.root / n).exists()]
        expect(not left, f"nothing is left over {left or ''}")
        code, page = self.ask("/")
        expect(code == 200 and b"<div id=\"root\"" in page, "the page opens")
        index = next(p for p in assetsync.load(self.root)["files"] if p.startswith("assets/studio/index-"))
        code, got = self.ask(index.removeprefix("assets"))
        expect(code == 200 and "sheets" in got, "Track Studio gets its files")
        code, got = self.ask("/api/library/models")
        expect(code == 200, f"the library answers{'' if code == 200 else f': {code} {got}'}")
        opened = self.tabs.read_text().splitlines() if self.tabs.is_file() else []
        expect(len(opened) == tabs, f"{tabs} browser tab(s) opened: {opened}")
        text = self.log.read_text(encoding="utf-8", errors="replace")
        expect("Traceback" not in text, "no error in the window"+(text[text.find("Traceback"):][:1500] if "Traceback" in text else ""))


# ---- the trials

def release(github, tmp, port):
    """Publish this version's trial archive and packs; the archive's path."""
    archive = Path(tmp, os.path.basename(ours()))
    redirect(ours(), archive, port, github.url)
    packs = {}
    for number, entry in assetsync.read_list(Path(HERE, assetsync.LIST).read_bytes())["packs"].items():
        name = f"assets-{number}.pack"
        tag = entry["url"].removeprefix(DOWNLOADS).split("/")[0]
        path = Path(make_release.DIST, name) if tag == "v"+version.VERSION else Path(PUBLISHED, name)
        expect(path.is_file() and path.stat().st_size == entry["size"], f"{path.name} of {tag} is there")
        github.files[f"{tag}/{name}"] = path
        if tag == "v"+version.VERSION:
            packs[name] = path
    packs["assets.json"] = Path(tmp, "list.json")
    packs["assets.json"].write_bytes(addressed("Map2Lap/"+assetsync.LIST, Path(HERE, assetsync.LIST).read_bytes(), port, github.url))
    github.publish(version.VERSION, {archive.name: archive, **packs})
    return archive


def publish_next(github, tmp, number, root, changed, gone):
    """Publish a release after the one installed in root: other code, one asset changed, one new and one gone."""
    old, path = assetsync.load(root), Path(tmp, f"next-{number}.pack")
    with open(path, "wb") as stream:
        wanted = next_list(old, number, github.url, stream, {changed: (root / changed).read_bytes()+b"\n"}, gone)
    code = (root / "src/app/version.py").read_bytes()
    code = re.sub(rb'^VERSION = "[^"]*"', f'VERSION = "{number}"'.encode(), code, flags=re.M)
    base = next(p for n, p in github.files.items() if n.endswith(SUFFIX))
    archive = Path(tmp, f"{make_release.NAME}-{number}-{SUFFIX}")
    unchanged = {f"Map2Lap/{p}": (root / p).read_bytes() for p in ("src/server.py",)}       # (redirected already)
    redirect(base, archive, 0, "", {**unchanged, "Map2Lap/src/app/version.py": code, "Map2Lap/"+assetsync.LIST: make_assets.text(wanted).encode()})
    listed = Path(tmp, f"list-{number}.json")
    listed.write_bytes(make_assets.text(wanted).encode())
    github.publish(number, {archive.name: archive, "assets.json": listed, f"assets-{max(map(int, wanted['packs']))}.pack": path})
    return archive.stat().st_size+path.stat().st_size


def trial_update(github, tmp, port, tag):
    """The published release tag updates itself to this version: first with a connection that breaks, then for real."""
    rel = published(tag)
    say(f"== {rel['version']} -> {version.VERSION}")
    old = Path(tmp, "old-"+SUFFIX)
    redirect(archive_of(rel), old, port, github.url)
    app = Map2Lap(tmp, port)
    unpack(old, tmp)
    app.user_files()
    archive = release(github, tmp, port)
    try:
        app.start()
        app.running(rel["version"])
        _, got = app.ask("/api/update?fresh=1")
        expect(got["newer"] and got["can_install"] and got["version"] == version.VERSION, f"{rel['version']} offers {version.VERSION}")
        github.cut[f"v{version.VERSION}/{archive.name}"] = 30_000_000
        error = app.install()
        expect(bool(error), f"a download that breaks off is an error: {error}")
        app.running(rel["version"])
        expect(not (app.root / "update/ready").exists(), "the old version runs on")
        before, start = github.total(), time.monotonic()
        expect(app.install() is None, "the second try installs")
        app.running(version.VERSION)
        say(f"  {version.VERSION} runs after {time.monotonic()-start:.0f} s and {(github.total()-before)/1e6:.0f} MB")
        app.complete()
        say(f"  everything is there after {time.monotonic()-start:.0f} s and {(github.total()-before)/1e6:.0f} MB")
        app.check(version.VERSION, tabs=1)
    finally:
        app.kill()


def trial_new(github, tmp, port):
    """A new user with this archive alone: the start page, a power cut in the middle, a track while the rest loads, then all of it."""
    say(f"== {version.VERSION} for a new user")
    app = Map2Lap(tmp, port)
    unpack(release(github, tmp, port), tmp)
    app.user_files()
    wanted = assetsync.load(app.root)
    start_bytes = sum(e["bytes"] for _, e in assetsync.pieces(wanted, assetsync.paths(wanted), app.root).values())
    all_bytes = sum(e["bytes"] for _, e in assetsync.pieces(wanted, assetsync.paths(wanted)+[p for g in assetsync.GROUPS for p in assetsync.paths(wanted, g)],
                                                           app.root).values())
    try:
        github.rate = 12_000_000
        app.start()
        code, page = app.wait("the start page", lambda: (got := app.ask("/"))[0] and got, 60)
        expect(code == 200 and b"Map2Lap opens here by itself" in page, "the browser shows the progress at once")
        app.wait("half of the files", lambda: github.total() > start_bytes/2)
        app.kill()
        say(f"  ended after {github.total()/1e6:.0f} of {start_bytes/1e6:.0f} MB")
        app.start()
        app.running(version.VERSION)
        expect(github.total() < start_bytes*1.15+2e6, f"it went on where it was: {github.total()/1e6:.0f} MB in all until Map2Lap runs")
        expect(not app.groups()["songs"], "Map2Lap runs while the song designs still load")
        code, got = app.ask("/api/music/build", {})
        expect("still loading" in str(got), f"a song track says so: {got}")
        code, got = app.ask("/api/build", PARIS)
        expect(code == 200, "a track from the map starts at once")
        github.rate = None
        app.built("the track", "paris_trial")
        app.complete()
        expect(github.total() < all_bytes*1.1+2e6, f"{github.total()/1e6:.0f} MB loaded in all, {all_bytes/1e6:.0f} MB in the list")
        app.check(version.VERSION, tabs=2)
        _, songs = app.ask("/api/music/songs")
        song = next(s["id"] for s in songs["songs"] if "Jupiter" in s["title"])
        # (Morocco's walls read a map that a developer's folder has and a release once lacked)
        code, got = app.ask("/api/music/build", {"song_id": song, "kind": "circuit", "design": "morocco", "generate_ai_line": False})
        expect(code == 200, f"a song track starts {'' if code == 200 else got}")
        app.built("the song track", "*")
        before = github.total()
        app.kill()
        app.start()
        app.running(version.VERSION)
        expect(github.total() == before, "another start loads nothing")
    finally:
        github.rate = None
        app.kill()


def trial_next(github, tmp, port):
    """This version updates itself: once while its own songs still load, once when it is complete."""
    app = Map2Lap(tmp, port)
    unpack(release(github, tmp, port), tmp)
    app.user_files()
    first, second = version.VERSION+".1", version.VERSION+".2"
    say(f"== {version.VERSION} -> {first} while it still loads -> {second}")
    index, texts = "assets/builtin-objects.json", ("assets/fonts/ArchivoBlack-OFL.txt", "assets/fonts/LiberationSans-OFL.txt")    # (nothing reads these)
    try:
        github.rate = 40_000_000
        app.start()
        app.running(version.VERSION)
        expect(not app.groups()["songs"], "the song designs still load")
        github.rate = 5_000_000
        publish_next(github, tmp, first, app.root, index, texts[0])
        app.ask("/api/update?fresh=1")
        github.rate = None
        error = app.install()
        expect(error is None, f"the update installs {error or ''}")
        app.running(first)
        app.complete()
        app.check(first, tabs=1)
        size = publish_next(github, tmp, second, app.root, index, texts[1])
        app.ask("/api/update?fresh=1")
        _, asked = app.ask("/api/update/size")
        expect(asked["program"]+asked["assets"] == size, f"the question names {size/1e6:.0f} MB: {asked}")
        before = github.total()
        error = app.install()
        expect(error is None, f"the update installs {error or ''}")
        app.running(second)
        app.complete()
        more = github.total()-before-size           # (the list itself, once for the question and once for the update)
        expect(0 <= more < 2_000_000, f"only what changed was loaded: {(github.total()-before)/1e6:.1f} of {size/1e6:.1f} MB and the list")
        app.check(second, tabs=1)
    finally:
        github.rate = None
        app.kill()


def trial_github(_github, tmp, _port):
    """Read two files out of the published archive over the real GitHub, as pieces of a pack: its redirect, certificates and ranges."""
    say("== the real GitHub")
    from app import system
    system.trust_windows_certificates()
    rel = published(None)
    name = next(n for n in rel["assets"] if n.endswith("win64.zip"))
    url = rel["assets"][name][0]
    size = int(urllib.request.urlopen(urllib.request.Request(url, method="HEAD", headers={"User-Agent": version.USER_AGENT})).headers["Content-Length"])
    whole = {}
    for i, at in enumerate((1_000_000, size//2)):       # (what lies there does not matter: it is asked for twice)
        req = urllib.request.Request(url, headers={"User-Agent": version.USER_AGENT, "Range": f"bytes={at}-{at+99_999}"})
        whole[f"assets/part{i}.bin"] = (at, urllib.request.urlopen(req).read())
    wanted = {"packs": {"1": {"url": url, "size": size}}, "later": [], "removed": [], "files": {
        p: {"sha256": hashlib.sha256(raw).hexdigest(), "size": len(raw), "pack": 1, "at": at, "bytes": len(raw)} for p, (at, raw) in whole.items()}}
    root = Path(tmp, "real")
    root.mkdir()
    assetsync.fetch(wanted, sorted(whole), root)
    expect(assetsync.place(wanted, root, sorted(whole)) == [] and assetsync.missing(wanted, root) == [], f"two pieces of {name} arrived")


@contextmanager
def github():
    server = GitHub()
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .05}, daemon=True).start()
    try:
        yield server
    finally:
        server.shutdown()
        server.server_close()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("trial", nargs="*", choices=["update", "new", "next", "github", []], help="default: all")
    ap.add_argument("--from", dest="tag", help="the published release to update from (default: the latest)")
    ap.add_argument("--port", type=int, default=8893, help="Map2Lap's port in the trials")
    a = ap.parse_args()
    trials = {"update": lambda *args: trial_update(*args, a.tag), "new": trial_new, "next": trial_next, "github": trial_github}
    out = Path(HERE, "out")
    out.mkdir(exist_ok=True)
    for name in a.trial or trials:
        with github() as server, tempfile.TemporaryDirectory(prefix="t_", dir=out, ignore_cleanup_errors=True) as tmp:
            trials[name](server, tmp, a.port)
        say(f"PASSED: {name}")


if __name__ == "__main__":
    main()
