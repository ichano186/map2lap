"""The assets that follow while Map2Lap is in use, group by group: song designs, the object library, Track Studio (assetsync).
Until a group is complete, assetsync.need() tells the user so; the group that somebody asked for is loaded next."""
from pathlib import Path
import threading

from app import assetsync
from app.paths import ROOT

RETRY_S = 30.           # s until a failed download is tried again
_lock = threading.Lock()
_work = {"thread": None, "stop": None}


def _open_groups(wanted, root):
    """The groups that are not complete, the one that somebody waits for first. A finished one counts until a file is gone."""
    done = assetsync.installed(root) or set()
    whole = {g for g in done if not assetsync.missing(wanted, root, assetsync.paths(wanted, g), quick=True)}
    if whole != done:
        assetsync.mark(root, whole)
    return sorted((g for g in wanted["later"] if g not in whole),
                  key=lambda g: (g not in assetsync.hurry, wanted["later"].index(g)))


def _load(wanted, root, group, stop):
    """Bring one group in; False when it was left for another group or for an update."""
    halt = threading.Event()

    def progress(done, total):
        assetsync.state.update(done=done, total=total)
        if stop.is_set() or any(g != group for g in assetsync.hurry):
            halt.set()
    assetsync.state.update(group=group, done=0, total=0)
    names = assetsync.missing(wanted, root, assetsync.paths(wanted, group))
    if names:
        assetsync.fetch(wanted, names, root, progress, halt)
        if halt.is_set() and assetsync.pieces(wanted, names, root):
            return False
        # In one go: a design never mixes files of two versions, and nothing reads the group before it is marked.
        if assetsync.place(wanted, root, names):
            return False
    assetsync.mark(root, (assetsync.installed(root) or set()) | {group})
    return True


def _run(root, stop):
    from app import system
    try:
        wanted = assetsync.load(root)
        while not stop.is_set() and (groups := _open_groups(wanted, root)):
            group = groups[0]
            try:
                finished = _load(wanted, root, group, stop)
                assetsync.state["error"] = None
                if finished and group in assetsync.hurry:
                    assetsync.hurry.remove(group)
            except (OSError, ValueError) as error:
                assetsync.state["error"] = str(error)
                print(f"{assetsync.GROUPS[group]}: {error}", flush=True)
                stop.wait(RETRY_S)
        if not stop.is_set():
            assetsync.tidy(wanted, root)
    finally:
        assetsync.state.update(group=None, done=0, total=0)


def start(root=ROOT):
    """Load what is not there yet in the background. Nothing in a Git checkout, a complete folder or while it already runs."""
    from app import updater
    with _lock:
        if busy() or not updater.possible(root) or not Path(root, assetsync.LIST).is_file():
            return
        _work["stop"] = threading.Event()
        _work["thread"] = threading.Thread(target=_run, args=(root, _work["stop"]), daemon=True, name="assets")
        _work["thread"].start()


def busy():
    return _work["thread"] is not None and _work["thread"].is_alive()


def pause():
    """End the download after the piece in work, before an update fetches its own. Finished pieces stay and count."""
    with _lock:
        if busy():
            _work["stop"].set()
            _work["thread"].join()


def view(root=ROOT):
    """What the page shows: each group with whether it is there and how far it is, and the last error."""
    state = dict(assetsync.state)
    return {"groups": {g: {"title": title, "ready": assetsync.ready(g, root), "percent": assetsync.percent() if state["group"] == g else 0}
                       for g, title in assetsync.GROUPS.items()}, "error": state["error"]}
