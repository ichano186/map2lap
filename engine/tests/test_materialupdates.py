"""User libraries stay outside both release formats and cannot be replaced by a downloaded update."""
import io
import os
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest import mock
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
from app import updater
import make_release


def archive(zip_format, own_library):
    entries = {"Map2Lap/src/server.py": b"server", "Map2Lap/" + updater.PYTHON: b"python"}
    if own_library:
        entries["Map2Lap/library/materials/own/asset.json"] = b"replacement"
    output = io.BytesIO()
    if zip_format:
        with zipfile.ZipFile(output, "w") as file:
            for name, raw in entries.items():
                file.writestr(name, raw)
    else:
        with tarfile.open(fileobj=output, mode="w:gz") as file:
            for name, raw in entries.items():
                entry = tarfile.TarInfo(name)
                entry.size = len(raw)
                file.addfile(entry, io.BytesIO(raw))
    return output.getvalue()


class MaterialUpdatesTest(unittest.TestCase):
    def test_embedded_python_omits_host_bytecode_and_console_launchers(self):
        def install(target, *options):
            self.assertIn("--no-compile", options)
            scripts = Path(target, "bin")
            scripts.mkdir(parents=True)
            (scripts / "f2py.exe").write_bytes(b"launcher with developer interpreter path")
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp, "embedded.zip")
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("python314._pth", ".")
                z.writestr("python314.zip", b"")
            with mock.patch.object(make_release, "fetch", return_value=archive), mock.patch.object(make_release, "pip_install", install):
                make_release.embedded_python(tmp)
            self.assertFalse(Path(tmp, "python/Lib/site-packages/bin").exists())

    def test_neither_system_packages_user_assets_or_developer_output_even_if_tracked(self):
        with tempfile.TemporaryDirectory() as temporary:
            names = ("src/server.py", "library/materials/own/asset.json", "out/release-notes.md",
                     "assets/music/local.blend", "assets/music/local.blend1", "assets/music/other.ogg",
                     "assets/music/songs/Extra/track.json", "assets/music/songs/Extra/playback.ogg")
            for name in names:
                path = Path(temporary, name)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("own", encoding="utf-8")
            result = mock.Mock(stdout="\0".join(names).encode() + b"\0")
            with mock.patch.object(make_release, "HERE", temporary), mock.patch.object(make_release.subprocess, "run", return_value=result):
                for system in ("win", "linux"):
                    self.assertEqual(["src/server.py"], make_release.files(system))

    def test_the_shipped_library_goes_into_both_systems_releases_and_a_missing_one_stops_the_release(self):
        with tempfile.TemporaryDirectory() as temporary:
            with mock.patch.object(make_release, "HERE", temporary):
                with self.assertRaisesRegex(SystemExit, "library"):
                    make_release.library()
                for name in ("assets/library/objects/a/asset.json", "assets/library/objects/a/original/model.glb",
                             "assets/library/materials/b/preview.png"):
                    path = Path(temporary, name)
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(b"shipped")
                self.assertEqual(["assets/library/materials/b/preview.png", "assets/library/objects/a/asset.json",
                                  "assets/library/objects/a/original/model.glb"], sorted(rel for _path, rel in make_release.library()))

    def test_the_studio_files_the_page_names_are_assets_and_a_missing_one_stops(self):
        with tempfile.TemporaryDirectory() as temporary, mock.patch.object(make_release, "HERE", temporary):
            web, studio = Path(temporary, "src/web"), Path(temporary, "assets/studio")
            web.mkdir(parents=True)
            studio.mkdir(parents=True)
            with self.assertRaisesRegex(SystemExit, "bun run build"):       # (a page that names no files)
                make_release.studio_packs()
            page = 'x={models:["world-alpine-1a.bin","world-space-2b.bin","shared-3c.bin","parts-4d.bin"],index:"index-5e.json",texts:"studio-texts-6f.json"}'
            (web / "chunk-a.js").write_text(page, encoding="utf-8")
            for name in ("world-alpine-1a.bin", "world-space-2b.bin", "shared-3c.bin", "parts-4d.bin", "world-alpine-0old.bin", "picture-0old.webp"):
                (studio / name).write_bytes(b"pack")
            with self.assertRaisesRegex(SystemExit, "index-5e.json"):
                make_release.studio_packs()
            (studio / "index-5e.json").write_text('{"sheets":{"wood":"picture-7g.webp","plank":"picture-7g.webp"}}', encoding="utf-8")
            with self.assertRaisesRegex(SystemExit, "picture-7g.webp"):
                make_release.studio_packs()
            (studio / "picture-7g.webp").write_bytes(b"picture")
            self.assertEqual(["assets/studio/index-5e.json", "assets/studio/parts-4d.bin", "assets/studio/picture-7g.webp", "assets/studio/shared-3c.bin",
                              "assets/studio/world-alpine-1a.bin", "assets/studio/world-space-2b.bin"], [rel for _path, rel in make_release.studio_packs()])
            # Newer pages share leaf coverage across worlds. An old kit can still have no masks.
            page = page.replace('"parts-4d.bin"', '"parts-4d.bin","cutouts-9h.bin"')
            (web / "chunk-a.js").write_text(page, encoding="utf-8")
            with self.assertRaisesRegex(SystemExit, "cutouts-9h.bin"):
                make_release.studio_packs()
            (studio / "cutouts-9h.bin").write_bytes(b"mask")
            self.assertIn("assets/studio/cutouts-9h.bin", [rel for _path, rel in make_release.studio_packs()])
            (web / "chunk-a.js").write_text(page.replace('index:"index-5e.json",', ""), encoding="utf-8")
            with self.assertRaisesRegex(SystemExit, "index"):
                make_release.studio_packs()

    def test_update_archives_with_a_library_are_refused_before_the_install_is_marked_ready(self):
        for zip_format in (True, False):
            with self.subTest(zip=zip_format), tempfile.TemporaryDirectory() as temporary:
                path = Path(temporary, "library/materials/own/asset.json")
                path.parent.mkdir(parents=True)
                path.write_bytes(b"my material")
                raw = archive(zip_format, True)
                work = os.path.join(temporary, "update")
                with mock.patch.multiple(updater, DIR=work, NEW=os.path.join(work, "Map2Lap"), READY=os.path.join(work, "ready")), \
                     mock.patch.object(updater.urllib.request, "urlopen", return_value=io.BytesIO(raw)):
                    with self.assertRaisesRegex(ValueError, "library"):
                        updater.download({"archive": {"name": "release.zip" if zip_format else "release.tar.gz", "url": "https://example.invalid/release", "size": len(raw)}})
                    self.assertFalse(os.path.exists(updater.READY))
                self.assertEqual(b"my material", path.read_bytes())


if __name__ == "__main__":
    unittest.main()
