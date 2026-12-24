"""Before the server starts: fetch the assets that tracks from the map need and put them into place (assetsync). While that takes
time, a small server on Map2Lap's port shows the progress in the browser. A complete folder starts at once.

server.py calls run() before it imports NumPy and the engine: after the step from 0.8.2, whose archive replaced the code alone,
they would not even import. Song designs, the library and Track Studio follow in the running server (assetloader).
"""
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sys
import threading
import webbrowser

from app import assetsync, system, version
from app.paths import ROOT

LOCK = "out/map2lap.lock"
RETRY_S = 30.           # s until a failed download is tried again
_held = None            # the open lock file: the system frees it when the process ends, also after a crash


def hold(root):
    """Take this folder for this process until it ends; False when a running Map2Lap has it. The port alone would not do: Windows
    lets a second program take a port that is in use."""
    global _held
    path = Path(root, LOCK)
    path.parent.mkdir(exist_ok=True)
    file = open(path, "a+b")
    try:
        file.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.lockf(file, fcntl.LOCK_EX | fcntl.LOCK_NB)      # (not flock: forked worker processes would inherit it)
    except OSError:
        file.close()
        return False
    _held = file
    return True


def release():
    """Give the folder back (tests)."""
    global _held
    if _held is not None:
        if os.name == "nt":
            import msvcrt
            _held.seek(0)
            msvcrt.locking(_held.fileno(), msvcrt.LK_UNLCK, 1)
        _held.close()
        _held = None


PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Map2Lap</title>
<style>
:root { --bg: #cfd8d1; --panel: #e2e8e3; --text: #18221e; --muted: #3f4c45; --line: #b6c3ba; --accent: #006b60; --error: #b02035; }
:root[data-theme=dark] { --bg: #0f1416; --panel: #1a2123; --text: #f0f5f3; --muted: #b5c5bf; --line: #384648; --accent: #33c3b2; --error: #ff8797; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--text);
       font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { width: 460px; padding: 28px 32px; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; }
h1 { margin: 0 0 4px; font-size: 20px; } p { margin: 8px 0; } .muted { color: var(--muted); } #error { color: var(--error); }
progress { width: 100%; height: 10px; margin: 14px 0 4px; accent-color: var(--accent); }
a { color: var(--accent); } code { overflow-wrap: anywhere; } [hidden] { display: none; }
</style>
<script>
let theme; try { theme = localStorage.getItem("map2lap.theme"); } catch {}
document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
</script></head>
<body><main>
<h1>Map2Lap __VERSION__</h1>
<p id="what" role="status">Checking files …</p>
<progress id="bar"></progress>
<p class="muted">Map2Lap opens here by itself. Song designs, the object library and Track Studio load while you already build tracks.</p>
<div id="trouble" hidden>
<p id="error"></p>
<p>Map2Lap keeps trying. Finished files are kept.</p>
<p class="muted">You can also download <span id="packs"></span> yourself and put it into <code id="folder"></code>.</p>
</div>
</main>
<script>
const at = id => document.getElementById(id), mb = n => Math.round(n / 1e6).toLocaleString("en");
function show(s) {
  const loading = s.state === "loading" && s.total > 0;
  at("what").textContent = loading ? `Loading ${mb(s.done)} of ${mb(s.total)} MB` : {checking: "Checking files …", placing: "Putting the files into place …",
    waiting: "The download stopped.", starting: "Starting Map2Lap …"}[s.state] || "Checking files …";
  if (loading) { at("bar").max = s.total; at("bar").value = s.done; } else at("bar").removeAttribute("value");
  at("trouble").hidden = !s.error;
  at("error").textContent = s.error || "";
  at("folder").textContent = s.folder;
  at("packs").replaceChildren(...s.packs.flatMap((pack, i) => {
    const link = Object.assign(document.createElement("a"), {href: pack.url, textContent: pack.name});
    return i ? [" and ", link] : [link];
  }));
}
async function poll() {
  try {
    const answer = await fetch("/api/assets", {cache: "no-store"}), state = await answer.json();
    if (!state.starting) return location.reload();
    show(state);
  } catch { show({state: "starting", packs: [], folder: ""}); }
  setTimeout(poll, 500);
}
poll();
</script></body></html>
""".replace("__VERSION__", escape(version.VERSION))


class _Page(ThreadingHTTPServer):
    """The page while there is no Map2Lap yet. state is what it shows."""
    daemon_threads = True
    allow_reuse_address = os.name != "nt"       # (Windows would let it share the port of a running program)

    def __init__(self, port, state):
        self.state = state
        super().__init__(("127.0.0.1", port), _Answer)


class _Answer(BaseHTTPRequestHandler):
    def do_GET(self):
        path, code, kind = self.path.split("?")[0], 200, "application/json; charset=utf-8"
        if path in ("/", "/index.html"):
            body, kind = PAGE.encode("utf-8"), "text/html; charset=utf-8"
        elif path == "/api/assets":
            body = json.dumps(self.server.state).encode("utf-8")
        elif path == "/api/settings":           # (a tab that was open during the update waits here for the new version)
            body = json.dumps({"version": version.VERSION, "starting": True}).encode("utf-8")
        else:
            code, body = 503, b'{"error": "Map2Lap is starting"}'
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")       # (the same address shows Map2Lap itself in a moment)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def _say(text):
    print(text, flush=True)


def _load(wanted, root, state, names):
    """Fetch and place names, tried again until it works: without these files Map2Lap can't start."""
    told = [-1]

    def progress(done, total):
        state.update(done=done, total=total)
        if total and 100*done//total//5 != told[0]:
            told[0] = 100*done//total//5
            _say(f"Loading {done/1e6:,.0f} of {total/1e6:,.0f} MB ...")
    while names:
        state.update(state="loading", done=0, total=0)
        try:
            assetsync.fetch(wanted, names, root, progress)
            state["state"] = "placing"
            names = assetsync.place(wanted, root, names)
            state.update(error=None, packs=[])
        except (OSError, ValueError) as error:
            _say(f"{error}\nTrying again in {RETRY_S:.0f} s ...")
            numbers = sorted({entry["pack"] for _, entry in assetsync.pieces(wanted, names, root).values()})
            state.update(state="waiting", error=str(error),
                         packs=[{"name": f"assets-{n}.pack", "url": wanted["packs"][str(n)]["url"]} for n in numbers])
            threading.Event().wait(RETRY_S)
            names = assetsync.missing(wanted, root, names)


def run(root=ROOT, port=8800, browser=True):
    """Make the folder complete enough to start; whether this opened the browser. Ends the program when this folder's Map2Lap runs
    already. A Git checkout skips all of it: its assets come with Git."""
    from app import updater
    if not updater.possible(root) or not Path(root, assetsync.LIST).is_file():
        return False
    url = f"http://localhost:{port}"
    if not hold(root):
        _say(f"Map2Lap is already running: {url}")
        if browser:
            webbrowser.open(url)
        sys.exit(0)
    wanted, done = assetsync.load(root), assetsync.installed(root)
    needed = assetsync.paths(wanted)
    if done is not None and not assetsync.missing(wanted, root, needed, quick=True):
        return False
    system.trust_windows_certificates()
    state = {"starting": True, "state": "checking", "done": 0, "total": 0, "error": None, "packs": [], "folder": str(root)}
    try:
        page = _Page(port, state)
    except OSError:
        page = None                 # (another program has the port: the server will say so)
    if page:
        threading.Thread(target=page.serve_forever, kwargs={"poll_interval": .05}, daemon=True).start()
        if browser:
            webbrowser.open(url)
    try:
        _say("Checking the files ...")
        _load(wanted, root, state, assetsync.missing(wanted, root, needed, quick=done is not None))
        if done is None:
            assetsync.drop_removed(wanted, root)
            assetsync.tidy(wanted, root)
        assetsync.mark(root, done or ())
        state["state"] = "starting"
    finally:
        if page:
            page.shutdown()
            page.server_close()
    return bool(page and browser)
