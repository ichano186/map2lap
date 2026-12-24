"""Before the server starts: the page that shows the download, one Map2Lap per folder, and nothing at all in a complete folder."""
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
import unittest
from unittest import mock
import urllib.error
import urllib.request

sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src"), os.path.dirname(os.path.abspath(__file__))]
from app import assetsync, startpage, system, updater, version  # noqa: E402
from pack_server import serving  # noqa: E402
from test_assetsync import Folder, packed  # noqa: E402

SRC = Path(startpage.__file__).resolve().parents[1]


def free_port():
    import socket
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class StartTest(Folder):
    def setUp(self):
        super().setUp()
        self.port, self.opened = free_port(), []
        for obj, name, value in ((updater, "possible", lambda root=None: True), (startpage.webbrowser, "open", self.opened.append),
                                 (startpage, "RETRY_S", .3), (startpage, "_held", None), (assetsync, "TRIES", 1)):
            patch = mock.patch.object(obj, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(lambda: startpage.release())
        context = serving({})
        self.server = context.__enter__()
        self.addCleanup(context.__exit__, None, None, None)
        self.wanted, self.server.files["assets-1.pack"] = packed(self.FILES, self.LATER, self.server.url("assets-{}.pack"))
        self.install(self.wanted)

    def get(self, path):
        with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}", timeout=5) as r:
            return r.headers, r.read()

    def state(self):
        return json.loads(self.get("/api/assets")[1])

    def until(self, check, seconds=5):
        end = time.monotonic()+seconds
        while time.monotonic() < end:
            try:
                if value := check():
                    return value
            except OSError:
                pass
            time.sleep(.02)
        self.fail("It did not happen in time")

    def begin(self, browser=True):
        """run() in a thread; its result in the list."""
        out = []
        thread = threading.Thread(target=lambda: out.append(startpage.run(self.root, self.port, browser)), daemon=True)
        thread.start()
        return thread, out

    def test_the_files_for_map_tracks_arrive_and_the_groups_are_left_for_later(self):
        self.assertTrue(startpage.run(self.root, self.port, True))
        now = {p: raw for p, raw in self.FILES.items() if p not in self.LATER}
        self.assertFiles(now)
        self.assertFalse((self.root / "assets/music").exists())
        self.assertEqual(set(), assetsync.installed(self.root))
        self.assertEqual([f"http://localhost:{self.port}"], self.opened)
        with self.assertRaises(OSError):            # (the server needs the port)
            self.get("/")

    def test_a_complete_folder_starts_at_once_without_page_or_request(self):
        startpage.run(self.root, self.port, True)
        startpage.release()
        self.opened.clear()
        self.server.seen.clear()
        (self.root / "assets/a.json").write_bytes(b"changed by the user")
        with mock.patch.object(startpage, "_Page", side_effect=AssertionError("no page")):
            self.assertFalse(startpage.run(self.root, self.port, True))
        self.assertEqual(([], []), (self.opened, self.server.seen))
        self.assertEqual(b"changed by the user", (self.root / "assets/a.json").read_bytes())

    def test_a_deleted_file_comes_back_and_the_finished_groups_stay_finished(self):
        startpage.run(self.root, self.port, False)
        assetsync.mark(self.root, {"songs"})
        startpage.release()
        (self.root / "assets/a.json").unlink()
        startpage.run(self.root, self.port, False)
        self.assertFiles({"assets/a.json": self.FILES["assets/a.json"]})
        self.assertEqual({"songs"}, assetsync.installed(self.root))

    def test_old_assets_put_over_a_complete_folder_are_found_again(self):
        startpage.run(self.root, self.port, False)
        assetsync.mark(self.root, {"songs", "library", "studio"})
        startpage.release()
        self.write({"assets/a.json": b"of an older release"})
        self.install(self.wanted)
        startpage.run(self.root, self.port, False)
        self.assertFiles({"assets/a.json": self.FILES["assets/a.json"]})
        self.assertEqual(set(), assetsync.installed(self.root))

    def test_the_page_answers_before_the_comparison_and_looks_like_the_new_version_to_an_old_tab(self):
        go = threading.Event()
        real = assetsync.missing

        def waits(*args, **kw):
            go.wait(5)
            return real(*args, **kw)
        with mock.patch.object(assetsync, "missing", waits):
            thread, out = self.begin()
            state = self.until(self.state)
            self.assertEqual(("checking", True), (state["state"], state["starting"]))
            headers, page = self.get("/")
            self.assertIn(b"Map2Lap", page)
            self.assertEqual("no-store", headers["Cache-Control"])
            settings = json.loads(self.get("/api/settings")[1])
            self.assertEqual((version.VERSION, True), (settings["version"], settings["starting"]))
            with self.assertRaises(urllib.error.HTTPError) as error:
                self.get("/api/tracks")
            self.assertEqual(503, error.exception.code)
            error.exception.close()
            go.set()
            thread.join(5)
        self.assertEqual([True], out)

    def test_the_page_needs_no_other_file(self):
        self.assertNotRegex(startpage.PAGE, r"""(src|href)=["'](?!data:)""")

    def test_without_a_connection_it_names_the_pack_and_tries_again_by_itself(self):
        pack = self.server.files.pop("assets-1.pack")
        thread, out = self.begin()
        state = self.until(lambda: (s := self.state())["state"] == "waiting" and s)
        self.assertTrue(state["error"])
        self.assertEqual([{"name": "assets-1.pack", "url": self.server.url("assets-1.pack")}], state["packs"])
        self.assertEqual(str(self.root), state["folder"])
        (self.root / "assets-1.pack").write_bytes(pack)          # (downloaded by hand)
        thread.join(5)
        self.assertEqual([True], out)
        self.assertFiles({"assets/a.json": self.FILES["assets/a.json"]})

    def test_no_browser_opens_none(self):
        self.assertFalse(startpage.run(self.root, self.port, False))
        self.assertEqual([], self.opened)

    def test_a_port_in_use_does_not_stop_the_download(self):
        import socket
        with socket.socket() as s:
            s.bind(("127.0.0.1", self.port))
            s.listen()
            self.assertFalse(startpage.run(self.root, self.port, True))
        self.assertFiles({"assets/a.json": self.FILES["assets/a.json"]})

    def test_pieces_of_a_version_that_was_never_installed_go(self):
        self.stage({"next": b"piece of another version"})
        startpage.run(self.root, self.port, False)
        self.assertFalse((self.root / assetsync.STAGED).exists())

    def test_the_certificates_are_set_up_before_the_first_request(self):
        calls = []
        real = urllib.request.urlopen
        with mock.patch.object(system, "trust_windows_certificates", lambda: calls.append("trust")), \
             mock.patch.object(assetsync.urllib.request, "urlopen", lambda *a, **k: calls.append("request") or real(*a, **k)):
            startpage.run(self.root, self.port, False)
        self.assertEqual(["trust", "request"], calls[:2])

    def test_a_git_checkout_does_nothing(self):
        with mock.patch.object(updater, "possible", return_value=False):
            self.assertFalse(startpage.run(self.root, self.port, True))
        self.assertFalse((self.root / "out").exists())


class LockTest(Folder):
    CHILD = ("import sys, time; sys.path.insert(0, sys.argv[1]); from pathlib import Path\n"
             "from app import startpage, updater; updater.possible = lambda root=None: True\n"
             "startpage.webbrowser.open = lambda url: print('opened', url, flush=True)\n"
             "startpage.run(Path(sys.argv[2]), int(sys.argv[3]), True); print('running', flush=True); time.sleep(60)\n")

    def child(self, port):
        process = subprocess.Popen([sys.executable, "-c", self.CHILD, str(SRC), str(self.root), str(port)], stdout=subprocess.PIPE, text=True)
        self.addCleanup(process.stdout.close)
        self.addCleanup(process.wait)
        self.addCleanup(process.kill)
        return process

    def test_a_second_start_opens_the_first_one_and_ends_and_a_crash_frees_the_folder(self):
        wanted, _ = packed({"assets/a.json": b"x"})
        self.write({"assets/a.json": b"x"})
        self.install(wanted)
        assetsync.mark(self.root, ())
        port = free_port()
        first = self.child(port)
        self.assertEqual("running", first.stdout.readline().strip())
        second = self.child(port)
        said = second.communicate(timeout=20)[0]
        self.assertEqual(0, second.returncode)
        self.assertIn("already running", said)
        self.assertIn(f"opened http://localhost:{port}", said)
        self.assertNotIn("\nrunning", said)
        first.kill()
        first.wait()
        third = self.child(port)
        self.assertEqual("running", third.stdout.readline().strip())


del Folder      # (its tests run in test_assetsync)

if __name__ == "__main__":
    unittest.main()
