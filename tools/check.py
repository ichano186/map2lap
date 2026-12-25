"""One pass/fail check of the whole repo: the unit tests, each file in its own process (a crash in the native module
ends only that file), and a build of one test route up to the kn5 (gates, distant view and kn5 have no unit
tests; measure.py --build stops before them). Failures listed in KNOWN don't fail the check; a new one does, and a
KNOWN one that passes again is reported so its entry can go.

    .venv\\Scripts\\python.exe tools\\check.py                      # unit tests and the kn5 build
    .venv\\Scripts\\python.exe tools\\check.py --fast               # unit tests except the files in SLOW
    .venv\\Scripts\\python.exe tools\\check.py --staged             # only the tests of the staged files (the pre-commit hook)
    .venv\\Scripts\\python.exe tools\\check.py --fast --times       # ... and the slowest test files and tests
    .venv\\Scripts\\python.exe tools\\check.py test_roads test_grading   # only these test files, no build

Exit code 0: passed, 1: failed. The kn5 build goes into a temporary AC folder, so nothing in AC changes; its OBJ parts
stay in out/tracks/check_<track> to compare against. It needs the map services (OSRM) like any build. A build's
grading is cached (revisit.code_key): after a change to engine/ the first one runs cold, a few minutes.
"""
import argparse
import ast
import json
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

os.environ["MAP2LAP_STRICT"] = "1"     # (a mesh not entered in track.objectlist stops a build here, at a user's it is a line in the log)

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))     # (the project folder)
TESTS = os.path.join(HERE, "engine", "tests")
TRACK = "guillaumes_daluis"
FILE_TIMEOUT_S = 900                # s per test file (--limit): the slowest take about three minutes on 16 cores; past this it hangs
BUILD_TIMEOUT_S = 1800

# Failures that are there on main too: a test file, class or test id (all tests under it) -> why. An entry goes once
# it passes; one starting "flaky:" fails only sometimes and is never reported as passing again.
KNOWN = {}
# Test files that took over 30 s beside the others on 16 cores (--times): left out by --fast and --staged, so that a commit
# waits half a minute, not eight. The full check runs them.
SLOW = ("test_fastlane", "test_server_music", "test_songalien", "test_songalpine", "test_songalpinefarm",
        "test_songalpinepaving", "test_songalpineroad", "test_songalpinevillage", "test_songamalfi",
        "test_songatlas", "test_songcliffs", "test_songgp", "test_songhalong", "test_songice",
        "test_songjungle", "test_songlive", "test_songmars", "test_songnorway", "test_songredwood",
        "test_songredwoodlife", "test_songredwoodroad", "test_songroute", "test_songtouge", "test_songtrack",
        "test_studio_scenery")


def test_files(names=None, fast=False):
    """Module names of the test files in TESTS (without SLOW ones with fast), or names as given (with or without
    .py). Pure but for the listing."""
    if names:
        return [n[:-3] if n.endswith(".py") else n for n in names]
    return sorted(f[:-3] for f in os.listdir(TESTS) if f.startswith("test_") and f.endswith(".py")
                  and not (fast and f[:-3] in SLOW))


IMPORT_ROOTS = ("engine/tests/", "engine/", "src/", "tools/")      # (the folders on the tests' sys.path)


def staged():
    """The Python files of the staged change, relative to HERE: deleted ones too, and both names of a moved one."""
    out = subprocess.run(["git", "diff", "--cached", "--name-only", "--no-renames", "-z"], cwd=HERE,
                         capture_output=True, text=True, encoding="utf-8", check=True).stdout
    return [f for f in out.split("\0") if f.endswith(".py")]


def test_sources():
    """{module name: source} of every test file."""
    out = {}
    for name in test_files():
        with open(os.path.join(TESTS, name + ".py"), encoding="utf-8-sig") as f:
            out[name] = f.read()
    return out


def module_names(path):
    """The names a test imports the file `path` (relative to HERE) by. A part of a package whose __init__ brings its
    parts' names out (roads.road_specs is in roads/specs.py) has the package's name too."""
    root = next((r for r in IMPORT_ROOTS if path.startswith(r)), "")
    parts = path[len(root):-3].split("/")
    if parts[-1] == "__init__":
        return {".".join(parts[:-1])}
    names = {".".join(parts)}
    init = os.path.join(HERE, os.path.dirname(path), "__init__.py")
    if len(parts) > 1 and os.path.exists(init):
        with open(init, encoding="utf-8-sig") as f:
            if "\nfrom ." in f.read():
                names.add(".".join(parts[:-1]))
    return names


def used(source):
    """(the modules a test's source imports anywhere in it, the .py files it names in a text: a tool it runs). Pure."""
    modules, files = set(), set()
    for n in ast.walk(ast.parse(source)):
        if isinstance(n, ast.Import):
            modules.update(a.name for a in n.names)
        elif isinstance(n, ast.ImportFrom) and n.module:
            modules.add(n.module)
            modules.update(f"{n.module}.{a.name}" for a in n.names)
        elif isinstance(n, ast.Constant) and isinstance(n.value, str) and n.value.endswith(".py"):
            files.add(n.value.replace("\\", "/").rsplit("/", 1)[-1])
    return modules, files


def tests_for(changed, sources):
    """The test files of `sources` (test_sources) that are among the changed files or import one of them themselves.
    Tests that reach one only through other modules are left to the full check: that is nearly every test for most
    files (generator.py and server.py import everything)."""
    names = set().union(*map(module_names, changed))
    files = {os.path.basename(f) for f in changed} - {"__init__.py"}
    out = []
    for test, source in sources.items():
        modules, named = used(source)
        if test + ".py" in files or modules & names or named & files:
            out.append(test)
    return out


def staged_tests():
    """(the test files to run for the staged change, those of SLOW that belong to it too)."""
    names = tests_for(staged(), test_sources())
    return [n for n in names if n not in SLOW], [n for n in names if n in SLOW]


def known(tid):
    """The KNOWN key covering test id tid (a file, a class or the test itself; subtests included), or None. Pure."""
    return next((k for k in KNOWN if tid == k or tid.startswith(k + ".") or tid.startswith(k + " ")), None)


def run_child(name):
    """Run one test file here (a child process) and print its failures as a last line RESULT <json>:
    {"run": n, "bad": {test id: "fail" / "error"}}."""
    import unittest

    class Timed(unittest.TestResult):
        def startTest(self, test):
            self.t0 = time.perf_counter()
            super().startTest(test)

        def stopTest(self, test):
            super().stopTest(test)
            times[test.id()] = time.perf_counter() - self.t0

    os.chdir(TESTS)
    sys.path.insert(0, TESTS)
    times = {}
    result = Timed()
    unittest.defaultTestLoader.loadTestsFromName(name).run(result)
    bad = {t.id(): "fail" for t, _ in result.failures}
    bad.update({t.id(): "error" for t, _ in result.errors})
    bad.update({t.id(): "unexpected success" for t in result.unexpectedSuccesses})
    sys.stdout.flush()
    print("\nRESULT " + json.dumps({"run": result.testsRun, "bad": bad, "detail": {
        t.id(): text.strip().splitlines()[-1] for t, text in result.failures + result.errors}, "times": times}),
          flush=True)


def clean_env(env=None):
    """The environment without Git's own variables. In a commit hook GIT_DIR and GIT_INDEX_FILE name the real repository, and a
    test that makes a repository of its own in a temporary folder would commit into it. Pure."""
    return {k: v for k, v in (os.environ if env is None else env).items() if not k.startswith("GIT_")}


def run_file(name):
    """One test file in its own process -> (name, {"run", "bad", "detail"} or None when it crashed, output tail, s)."""
    t0 = time.perf_counter()
    try:
        p = subprocess.run([sys.executable, os.path.abspath(__file__), "--child", name], capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=FILE_TIMEOUT_S, cwd=TESTS,
                           env=clean_env())
        out = p.stdout + p.stderr
    except subprocess.TimeoutExpired:
        return name, None, f"timed out after {FILE_TIMEOUT_S} s", time.perf_counter() - t0
    lines = [ln for ln in p.stdout.splitlines() if ln.startswith("RESULT ")]
    res = json.loads(lines[-1][7:]) if lines else None
    tail = "" if res else f"exit code {p.returncode & 0xFFFFFFFF:#x}: " + " | ".join(out.strip().splitlines()[-3:])
    return name, res, tail, time.perf_counter() - t0


def unit_tests(names, times=False):
    """Run the test files in parallel and print what's new (times: the slowest files and tests too); -> (passed, the
    KNOWN keys that passed again)."""
    jobs = max(1, min(len(names), (os.cpu_count() or 2) // 2))     # (tests use the native module's threads too)
    new, healed, n_run, t0 = [], [], 0, time.perf_counter()
    file_s, test_s = {}, {}
    with ThreadPoolExecutor(jobs) as ex:
        for name, res, tail, took in ex.map(run_file, names):
            file_s[name] = took
            test_s.update((res or {}).get("times", {}))
            if res is None:
                if name not in KNOWN:
                    new.append(f"{name}: crashed ({tail})")
                continue
            n_run += res["run"]
            hit = {known(tid) for tid in res["bad"]}
            new += [f"{tid}: {kind}: {res['detail'].get(tid, '')}" for tid, kind in res["bad"].items()
                    if known(tid) is None]
            healed += [k for k in KNOWN if (k == name or k.startswith(name + ".")) and k not in hit
                       and not KNOWN[k].startswith("flaky:")]
    print(f"Unit tests: {len(names)} files, {n_run} tests in {time.perf_counter() - t0:.0f} s "
          f"({len(KNOWN)} known failures in tools/check.py)")
    for line in new:
        print("  NEW  " + line)
    for k in healed:
        print(f"  passes now, remove from KNOWN: {k}")
    if times:
        slow = sorted(file_s.items(), key=lambda x: -x[1])[:6]
        print("Slowest files: " + ", ".join(f"{n} {s:.1f} s" for n, s in slow))
        print("Slowest tests:")
        for tid, s in sorted(test_s.items(), key=lambda x: -x[1])[:10]:
            print(f"  {s:6.1f} s  {tid}")
    return not new, healed


def build_kn5(track):
    """Build test track `track` up to the kn5 into a temporary AC folder (a child process: a build's state is global);
    -> passed. Its log: out/build_check.log."""
    log_path = os.path.join(HERE, "out", "build_check.log")
    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="map2lap_check_") as ac, open(log_path, "w", encoding="utf-8") as log:
        try:
            p = subprocess.run([sys.executable, os.path.abspath(__file__), "--build-child", track, ac], stdout=log,
                               stderr=subprocess.STDOUT, timeout=BUILD_TIMEOUT_S, cwd=HERE)
            ok = p.returncode == 0
        except subprocess.TimeoutExpired:
            ok = False
        kn5 = os.path.join(ac, "content", "tracks", "check_" + track, "check_" + track + ".kn5")
        size = os.path.getsize(kn5) if os.path.exists(kn5) else 0
    ok = ok and size > 0
    print(f"kn5 build of {track}: {'passed' if ok else 'FAILED'} in {time.perf_counter() - t0:.0f} s"
          + (f", {size / 1e6:.0f} MB" if size else "") + ("" if ok else f" (log: {os.path.relpath(log_path, HERE)})"))
    if not ok:
        with open(log_path, encoding="utf-8", errors="replace") as f:
            print("  " + "\n  ".join(f.read().strip().splitlines()[-8:]))
    return ok


def build_inputs(entry):
    """Points, corridor width and optional area or circuit mode of a test entry. Pure."""
    return (entry.get("points", []), entry.get("width", 100.0),
            {k: entry[k] for k in ("area", "kind") if k in entry})


def build_child(track, ac):
    """Build test track `track` as "check_<track>" with AC at `ac` (a child process)."""
    sys.path.insert(0, os.path.join(HERE, "src"))
    import generator
    from app import buildoptions
    from track import make_track_folder
    make_track_folder.AC = ac
    with open(os.path.join(HERE, "tools", "test_tracks.json"), encoding="utf-8") as f:
        t = json.load(f)[track]
    points, width, options = build_inputs(t)
    os.environ.update(buildoptions.routing_environment(t))
    generator.build(points, width, "check_" + track, t["title"], **options)


def main():
    global FILE_TIMEOUT_S
    ap = argparse.ArgumentParser(description="unit tests and a kn5 build: pass or fail")
    ap.add_argument("files", nargs="*", help="only these test files (no build)")
    ap.add_argument("--fast", action="store_true", help="unit tests except the files in SLOW, no kn5 build")
    ap.add_argument("--staged", action="store_true", help="only the unit tests that import a staged file")
    ap.add_argument("--times", action="store_true", help="the slowest test files and tests too")
    ap.add_argument("--limit", type=int, default=FILE_TIMEOUT_S, metavar="S",
                    help="s until a test file counts as hung (default %(default)s; 8 threads and 8 GB need 5400)")
    ap.add_argument("--child", help=argparse.SUPPRESS)
    ap.add_argument("--build-child", nargs=2, help=argparse.SUPPRESS)
    a = ap.parse_args()
    if a.child:
        return run_child(a.child)
    if a.build_child:
        return build_child(*a.build_child)
    FILE_TIMEOUT_S = a.limit
    names, left = staged_tests() if a.staged else (test_files(a.files, a.fast), [])
    if left:
        print("Slow tests of this change, not run. Before a push: check.py " + " ".join(left))
    if not names:
        print("No other unit test imports the staged files." if left else "No unit test imports the staged files.")
        return
    ok, _ = unit_tests(names, a.times)
    if not (a.fast or a.files or a.staged):
        ok = build_kn5(TRACK) and ok
    print("PASSED" if ok else "FAILED")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
