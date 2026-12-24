"""A local stand-in for GitHub's release files: ranges as GitHub answers them (one per request) and, on request, its faults."""
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import re
import threading
import time


class PackServer(ThreadingHTTPServer):
    """files: {path: bytes, or a callable that returns them}. seen: the (path, start, end) asked for, end excluded, None without a range.
    cut: end each answer after so many bytes, for the next `cuts` answers. pause: seconds before each 64 KB. whole: ignore ranges
    (200). wrong: {path: byte positions that arrive changed, each once}."""
    daemon_threads = True

    def __init__(self, files):
        super().__init__(("127.0.0.1", 0), _Handler)
        self.files, self.seen = files, []
        self.cut, self.cuts, self.pause, self.whole, self.wrong = 0, 0, 0., False, {}

    def url(self, path):
        return f"http://127.0.0.1:{self.server_address[1]}/{path}"


class _Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        s, path = self.server, self.path.lstrip("/")
        data = s.files.get(path)
        if data is None:
            return self.send_error(404)
        data = data() if callable(data) else data
        asked = self.headers.get("Range")
        if asked and "," in asked:                      # (as GitHub: several ranges at once are not supported)
            return self.send_error(501)
        span = re.fullmatch(r"bytes=(\d+)-(\d+)", asked or "")
        start, end = (int(span[1]), min(int(span[2])+1, len(data))) if span else (0, len(data))
        s.seen.append((path, start, end) if span else (path, None, None))
        if span and start >= len(data):
            return self.send_error(416)
        if s.whole:
            span, start, end = None, 0, len(data)
        body = bytearray(data[start:end])
        for at in {a for a in s.wrong.get(path, ()) if start <= a < end}:
            body[at-start] ^= 255
            s.wrong[path].remove(at)
        self.send_response(206 if span else 200)
        self.send_header("Content-Length", str(len(body)))
        if span:
            self.send_header("Content-Range", f"bytes {start}-{end-1}/{len(data)}")
        self.end_headers()
        if s.cuts > 0:
            s.cuts -= 1
            body = body[:s.cut]
        try:
            for at in range(0, len(body), 1 << 16):
                if s.pause:
                    time.sleep(s.pause)
                self.wfile.write(body[at:at+(1 << 16)])
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        self.close_connection = True

    def log_message(self, *args):
        pass


@contextmanager
def serving(files):
    server = PackServer(files)
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .02}, daemon=True).start()
    try:
        yield server
    finally:
        server.shutdown()
        server.server_close()
