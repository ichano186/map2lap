"""Studio project resources are immutable and addressed by their content."""
import hashlib
from io import BytesIO
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from app import objectlibrary
import server

MEDIA = "application/x-map2lap-resource"
URL = "/api/studio/resources"


class Resources(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        root = patch.object(objectlibrary, "ROOT", temp.name)
        root.start()
        self.addCleanup(root.stop)

    def call(self, body=None, key="", *, length=None, host="localhost:8833", content=MEDIA, expected=None):
        request = object.__new__(server.Handler)
        request.path = URL if body is not None else URL + "/" + key
        request.command = "POST" if body is not None else "GET"
        request.headers = {"Content-Length": str(len(body or b"") if length is None else length), "Host": host, "Content-Type": content}
        if expected is not None:
            request.headers["X-Studio-Resource"] = expected
        request.rfile, request.wfile = BytesIO(body or b""), BytesIO()
        headers, code = {}, []
        request.send_response, request.send_header, request.end_headers = code.append, headers.__setitem__, lambda: None
        request.do_GET() if body is None else request.do_POST()
        data = request.wfile.getvalue()
        self.assertEqual(len(data), int(headers.get("Content-Length", 0)))
        if headers["Content-Type"].startswith("application/json"):
            data = json.loads(data)
        return code[0], data, headers

    def test_status_checks_the_pack_without_streaming_it_or_reusing_a_stale_response(self):
        body = b"picture" * 100000
        key = self.call(body)[1]["id"]
        path = key + "/status"
        code, result, headers = self.call(key=path)
        self.assertEqual((200, {"size": len(body)}), (code, result))
        self.assertEqual("no-store", headers["Cache-Control"])
        self.assertEqual(403, self.call(key=path, host="untrusted.test")[0])
        self.assertEqual(400, self.call(key="../layouts/" + path)[0])
        (self.root / "library" / "resources" / key).unlink()
        self.assertEqual(404, self.call(key=path)[0])

    def test_hash_id_only_one_copy_and_bit_exact_stream(self):
        data = bytes(range(256))*10000
        expected = hashlib.sha256(data).hexdigest()
        self.assertEqual((200, {"id": expected}), self.call(data)[:2])
        file, = (f for f in self.root.rglob("*") if f.is_file())
        self.assertEqual(file.parent, self.root / "library" / "resources")
        stamp = file.stat().st_mtime_ns
        self.assertEqual((200, {"id": expected}), self.call(data)[:2])
        self.assertEqual(stamp, file.stat().st_mtime_ns)
        self.assertEqual([file], [f for f in self.root.rglob("*") if f.is_file()])
        status, received, headers = self.call(key=expected)
        self.assertEqual(200, status)
        self.assertEqual(received, data)
        self.assertEqual("application/octet-stream", headers["Content-Type"])
        self.assertEqual("nosniff", headers["X-Content-Type-Options"])
        self.assertEqual(404, self.call(key="0"*64)[0])

    def test_open_blueprint_checks_the_expected_digest_before_keeping_the_upload(self):
        body = b"original"
        key = hashlib.sha256(body).hexdigest()
        for expected in [key, "", "../" + key, key.upper()]:
            self.assertEqual(400, self.call(b"tampered", expected=expected)[0])
        self.assertFalse(any(f.is_file() for f in self.root.rglob("*")))
        self.assertEqual((200, {"id": key}), self.call(body, expected=key)[:2])
        self.assertEqual((200, body), self.call(key=key)[:2])

    def test_partial_upload_does_not_leave_private_data_or_replace_a_file(self):
        data = b"abc"
        saved = self.call(data)[1]["id"]
        self.assertEqual(400, self.call(data, length=100)[0])
        self.assertEqual((200, data), self.call(key=saved)[:2])
        self.assertEqual(1, len([f for f in self.root.rglob("*") if f.is_file()]))

    def test_neither_a_remote_origin_nor_a_path_is_a_resource_key(self):
        for body in (None, b"binary"):
            self.assertEqual(403, self.call(body, "a"*64, host="untrusted.test")[0])
            self.assertEqual(403, self.call(body, "a"*64, content="text/plain")[0])
        for bad in ("A"*64, "../layouts/x", "%2e%2e%2Fsecret", "a"*65, "b"*63, "a"*64+"?x=3"):
            self.assertIn(self.call(key=bad)[0], (400, 404))
        for bad in ("missing", -1, 0, 2**32):
            self.assertEqual(413, self.call(b"x", length=bad)[0])
        self.assertFalse((self.root / "library").exists())

    @unittest.skipIf(sys.platform == "win32", "An ordinary Windows account may not create symlinks.")
    def test_links_cannot_leave_library_or_read_another_file(self):
        folder = self.root / "library" / "resources"
        folder.parent.mkdir()
        foreign = self.root / "elsewhere"
        foreign.mkdir()
        folder.symlink_to(foreign, target_is_directory=True)
        self.assertEqual(500, self.call(b"x")[0])
        self.assertFalse(list(foreign.iterdir()))
        folder.unlink()
        key = self.call(b"x")[1]["id"]
        secret = foreign / "private"
        secret.write_bytes(b"untouched")
        file = folder / key
        file.unlink()
        file.symlink_to(secret)
        self.assertIn(self.call(key=key)[0], (404, 500))
        self.assertEqual(500, self.call(b"x")[0])
        self.assertEqual(b"untouched", secret.read_bytes())


if __name__ == "__main__":
    unittest.main()
