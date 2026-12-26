"""Library HTTP endpoints; Handler supplies response, request and same-page helpers."""
import re
import sqlite3
import threading
from urllib.parse import parse_qs, urlsplit

from app import assetsync, layoutlibrary, materiallibrary, modeldata, objectlibrary, settings, studiodraft, studioresources

MODEL = r"/api/library/models/([a-f0-9]{64}|" + objectlibrary.OURS + r"[\w.-]+)"  # As a Studio layout names it (objectlibrary.current).
LAYOUT = re.compile(r"/api/studio/layouts(?:/([a-f0-9]{32})(/delete)?)?")
MATERIAL_UPLOADS = threading.BoundedSemaphore(2)  # Bound queued input buffers as well as serialized image preparation.


class LibraryHandlers:
    """Material, model, group and layout requests from the generator page."""

    def _studio_resource(self, key=None):
        """One shared binary pack by its digest, never by a user-supplied path."""
        if not self._own_page("application/x-map2lap-resource"):
            return self._send(403, {"error": "Only Track Studio can use project resources."})
        try:
            if key is None:
                length = self.headers.get("Content-Length", "")
                if not length.isdecimal() or len(length) > 10 or not 0 < int(length) <= studioresources.MAX_UPLOAD:
                    return self._send(413, {"error": "This project resource is empty or too large."})
                expected = self.headers.get("X-Studio-Resource")
                return self._send(200, {"id": studioresources.store(self.rfile, int(length), expected)})
            status = key.endswith("/status")
            stream, size = studioresources.opened(key.removesuffix("/status"))
            with stream:
                # The editor needs to know what is on this computer before replacing the draft.
                # Cached bytes of a picture do not prove that the local file is still there.
                if status:
                    return self._send(200, {"size": size}, headers={"Cache-Control": "no-store"})
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Content-Length", str(size))
                self.send_header("Cache-Control", "private, max-age=31536000, immutable")
                self.end_headers()
                try:
                    while block := stream.read(studioresources.BLOCK):
                        self.wfile.write(block)
                except OSError:
                    self.close_connection = True
        except ValueError:
            return self._send(400, {"error": "Invalid or incomplete project resource."})
        except FileNotFoundError:
            return self._send(404, {"error": "This blueprint needs a resource missing from the library."})
        except OSError:
            return self._send(500, {"error": "Could not access the project resource. Check the library folder and free space."})

    def _studio_draft(self):
        """Read a complete draft or commit changed pieces from a page holding the current revision."""
        if not self._own_page("application/x-map2lap-draft"):
            return self._send(403, {"error": "Only Track Studio can use its draft."})
        try:
            if self.command == "GET":
                with studiodraft.read() as draft:
                    if draft is None:
                        return self._send(204, b"", headers={"Cache-Control": "no-store"})
                    info, size, pieces = draft
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(size))
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("X-Studio-Draft", info)
                    self.end_headers()
                    for block in pieces:
                        self.wfile.write(block)
                    return
            length = self.headers.get("Content-Length", "")
            if not length.isdecimal() or len(length) > 10 or not 0 < int(length) <= studiodraft.MAX_UPLOAD:
                return self._send(413, {"error": "This update is empty or too large to save."})
            return self._send(200, studiodraft.write(self.rfile, int(length)))
        except studiodraft.Unreadable as exc:
            return self._send(422, {"unreadable": exc.args[0]}, headers={"Cache-Control": "no-store"})
        except studiodraft.Conflict:
            return self._send(409, {"error": "The draft changed in another window."})
        except (ValueError, RecursionError):
            return self._send(400, {"error": "This draft is incomplete or too large."})
        except ConnectionError:
            self.close_connection = True
        except (OSError, sqlite3.Error):
            return self._send(500, {"error": "Could not read or write the draft. Check the library folder and free space."})

    def _layouts(self, id, delete):
        """The layouts of Track Studio: list, open, save and delete. A Save sends its card in the first line, then the layout file."""
        try:
            if self.command == "GET":
                if id is None:
                    return self._send(200, {"saved": layoutlibrary.listing(), "installed": layoutlibrary.installed(settings.ac_path())},
                                      headers={"Cache-Control": "no-store"})
                try:
                    return self._send(200, layoutlibrary.project(id), headers={"Cache-Control": "no-store"})
                except ValueError as error:
                    return self._send(404, {"error": str(error)})
            if not self._own_page("application/json" if delete else "application/x-map2lap-layout"):
                return self._send(403, {"error": "Only the page itself can change saved blueprints"})
            if id is None:
                return self._send(404, {"error": "No blueprint here"})
            if delete:
                return self._send(200, {"deleted": layoutlibrary.remove(id)})
            length = self.headers.get("Content-Length", "")
            if not length.isdecimal() or len(length) > 10 or not 0 < int(length) <= layoutlibrary.MAX_BYTES:
                self.close_connection = True
                return self._send(413, {"error": "This blueprint is empty or too large to save."})
            return self._send(200, layoutlibrary.save(id, self.rfile.read(int(length))))
        except ValueError as error:
            return self._send(400, {"error": str(error)})
        except MemoryError:
            return self._send(500, {"error": "Insufficient memory to save this blueprint. Close other programs and try again."})
        except OSError:
            return self._send(500, {"error": "Could not read or write the saved blueprints. Check the free space and the library folder."})

    def _library(self):
        """Material summaries, small previews and bounded same-page imports; no absolute file paths enter a request."""
        path = urlsplit(self.path)
        try:
            assetsync.need("library")       # (a half-loaded library would look like one with models deleted)
            q = parse_qs(path.query)
            if path.path == "/api/library/groups" or path.path.startswith("/api/library/groups/"):
                from app import grouplibrary
                if self.command == "GET" and path.path == "/api/library/groups":
                    return self._send(200, grouplibrary.listing())
                if not self._own_page("application/json"):
                    return self._send(403, {"error": "Only the page itself can change groups"})
                if not 0 < int(self.headers.get("Content-Length", 0)) <= 32768:
                    self.close_connection = True
                    return self._send(413, {"error": "Too many group settings"})
                body = self._body()
                if path.path == "/api/library/groups":
                    return self._send(200, {"group": grouplibrary.save(body)})
                deleting = re.fullmatch(r"/api/library/groups/([a-f0-9]{32})/delete", path.path)
                if deleting:
                    return self._send(200, {"deleted": grouplibrary.remove(deleting[1])})
                return self._send(404, {"error": "No group here"})
            if (path.path in ("/api/library/models", "/api/library/model-imports")
                    or path.path.startswith(("/api/library/models/", "/api/library/model-imports/"))):
                if self.command == "GET":
                    if path.path == "/api/library/models/shipped":
                        return self._send(200, objectlibrary.shipped())
                    prepared = re.fullmatch(r"/api/library/model-imports/([a-f0-9]{64})/(preview|info)", path.path)
                    if prepared:
                        args = (prepared[1], q.get('material_colours', ['linear'])[0], q.get('material_lighting', ['model'])[0],
                                int(q.get('texture_side', ['1024'])[0]), int(q.get('simplify_level', ['100'])[0]))
                        if prepared[2] == 'info':
                            return self._send(200, objectlibrary.prepared_info(*args))
                        return self._send(200, objectlibrary.prepared_model(*args), "model/gltf-binary")
                    if path.path == "/api/library/models":
                        return self._send(200, objectlibrary.listing(q.get("q", [""])[0], q.get("category", [""])[0],
                            int(q.get("offset", ["0"])[0]), int(q.get("limit", ["40"])[0])))
                    description = re.fullmatch(MODEL, path.path)
                    if description:
                        return self._send(200, objectlibrary.lookup(description[1]))
                    original = re.fullmatch(MODEL + "/original", path.path)
                    if original:
                        return self._send(200, objectlibrary.lookup(original[1], raw=True), "model/gltf-binary")
                    cost = re.fullmatch(r"/api/library/models/([a-f0-9]{64})/cost", path.path)
                    if cost:
                        return self._send(200, objectlibrary.cost(cost[1]))
                    return self._send(404, {"error": "No model here"})
                if (deleting := re.fullmatch(r"/api/library/models/([a-f0-9]{64})/delete", path.path)):
                    if not self._own_page("application/json"):
                        return self._send(403, {"error": "Only the page itself can delete a model"})
                    if int(self.headers.get("Content-Length", 0)) > 4096:
                        return self._send(413, {"error": "Too many model settings"})
                    self._body()
                    return self._send(200, {"deleted": objectlibrary.remove(deleting[1])})
                upload = path.path == "/api/library/model-imports"
                if not self._own_page("application/x-map2lap-glb" if upload else "application/json"):
                    return self._send(403, {"error": "Only the page itself can import a model"})
                size = int(self.headers.get("Content-Length", 0))
                if not 0 < size <= (modeldata.MAX_BYTES if upload else 16384):
                    return self._send(413, {"error": "Choose a model up to 128 MB" if upload else "Too many model settings"})
                if upload:
                    if not MATERIAL_UPLOADS.acquire(blocking=False):
                        return self._send(429, {"error": "Another asset is being prepared"})
                    try:
                        raw = self.rfile.read(size)
                        if len(raw) != size:
                            raise ValueError("The model upload was interrupted")
                        return self._send(200, objectlibrary.prepare(q["filename"][0], raw))
                    finally:
                        MATERIAL_UPLOADS.release()
                return self._send(200, objectlibrary.add(self._body()))
            if self.command == "GET":
                if path.path == "/api/library/materials":
                    return self._send(200, materiallibrary.listing(q.get("q", [""])[0], q.get("category", [""])[0],
                                      int(q.get("offset", ["0"])[0]), int(q.get("limit", ["40"])[0])))
                preview = re.fullmatch(r"/api/library/(materials|imports)/([a-f0-9]{64})/preview", path.path)
                if preview:
                    return self._send(200, materiallibrary.preview(preview[2], preview[1] == "imports"), "image/png")
                image = re.fullmatch(r"/api/library/materials/([a-f0-9]{64})/(colour|normal)", path.path)
                if image:
                    return self._send(200, materiallibrary.map_image(image[1], image[2]), "image/png")
                material = re.fullmatch(r"/api/library/materials/([a-f0-9]{64})", path.path)
                if material:
                    return self._send(200, materiallibrary.get(material[1]))
            elif (deleting := re.fullmatch(r"/api/library/materials/([a-f0-9]{64})/delete", path.path)):
                if not self._own_page("application/json"):
                    return self._send(403, {"error": "Only the page itself can delete a texture"})
                if int(self.headers.get("Content-Length", 0)) > 4096:
                    return self._send(413, {"error": "Too many texture settings"})
                self._body()
                return self._send(200, {"deleted": materiallibrary.remove(deleting[1])})
            elif path.path in ("/api/library/imports", "/api/library/materials"):
                upload = path.path.endswith("/imports")
                if not self._own_page("application/x-map2lap-image" if upload else "application/json"):
                    return self._send(403, {"error": "Only the page itself can import a material"})
                size = int(self.headers.get("Content-Length", 0))
                if not 0 < size <= (materiallibrary.MAX_BYTES if upload else 16384):
                    return self._send(413, {"error": "Choose an image up to 64 MB" if upload else "Too many material settings"})
                if upload:
                    if not MATERIAL_UPLOADS.acquire(blocking=False):
                        return self._send(429, {"error": "Another image is being prepared. Try again in a moment."})
                    try:
                        raw = self.rfile.read(size)
                        if len(raw) != size:
                            raise ValueError("The image upload was interrupted")
                        return self._send(200, materiallibrary.prepare(q["filename"][0], raw, q.get("role", ["colour"])[0]))
                    finally:
                        MATERIAL_UPLOADS.release()
                return self._send(200, materiallibrary.add(self._body()))
            self._send(404, {"error": "No material here"})
        except assetsync.NotReady as error:
            self._send(503, {"error": str(error)})
        except (ValueError, KeyError, TypeError) as error:
            self._send(400, {"error": str(error)})
        except ConnectionError:
            pass
        except OSError:
            self._send(500, {"error": "Could not read or store the material. Check folder permissions and disk space."})
