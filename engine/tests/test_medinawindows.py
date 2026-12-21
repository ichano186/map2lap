"""Distance stability of the visible window surfaces in the exported Morocco kit."""

import sys
import tempfile
import unittest
from unittest import mock
import zlib
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from track import songstructures

HOUSES = ("rose", "ochre", "indigo", "riad", "blue", "peach")
COURTS = ("rif", "fondouk", "mint", "dar", "saffron", "azure", "citrus", "almond")
ADOBE = ("adobe0", "adobe1", "adobe2", "adobe3")


class InstalledWindowsTest(unittest.TestCase):
    def test_only_unchanged_generated_windows_are_replaced_on_play(self):
        from app import musictrack
        from track import kn5, songmorocco, songtown

        with tempfile.TemporaryDirectory() as temp:
            ext = Path(temp)
            rows = [["rose"], ["adobe1"], ["boat"]]
            songtown.library(ext, "morocco", rows, [("medina", songmorocco.SHEET)])
            path = ext / "map2lap_morocco.kn5"
            layout = ext / "map2lap_morocco.json"
            poses = layout.read_bytes()
            scene = kn5.read(path)
            nodes = {m.name[14:-6]: m for m in scene["root"].children}
            old = {}
            for name in ("rose", "adobe1"):
                node = nodes[name]
                node.indices = node.indices[:-6]
                old[name] = (len(node.indices), zlib.crc32(node.indices, zlib.crc32(node.vertices)))
            # A local edit with the same topology must survive a neighbour's window upgrade.
            nodes["rose"].vertices = nodes["rose"].vertices.copy()
            nodes["rose"].vertices["pos"][0, 0] += .2
            textures = [(name, data) for name, _, data in scene["textures"]]
            kn5.write(path, textures, scene["materials"], scene["root"])
            with mock.patch.object(songmorocco, "OLD_WINDOWS", old, create=True):
                changed = {}
                musictrack.street_visuals(ext, changed)
                self.assertEqual(list(changed), [path])
                path.write_bytes(changed[path])
                now = kn5.read(path)
                revised = {m.name[14:-6]: m for m in now["root"].children}
                self.assertEqual(len(revised["adobe1"].indices), len(nodes["adobe1"].indices) + 6)
                for role in ("rose", "boat"):
                    self.assertEqual(kn5.node_bytes(nodes[role]), kn5.node_bytes(revised[role]))
                self.assertEqual(scene["textures"], now["textures"])
                self.assertEqual(layout.read_bytes(), poses)
                changed = {}
                musictrack.street_visuals(ext, changed)
                self.assertFalse(changed)


def geometry(role):
    """Triangle positions, atlas swatch numbers and UVs measured in tiles."""
    vertices, faces = songstructures._parts("medina")[role]
    tile = vertices["uv"][faces] * [8, 4]
    i, j = tile[:, 0].astype(int).T
    return vertices["pos"][faces], i + 8 * j, tile


def layers(triangles, screen):
    """Count front-facing triangles under a point inside a window, along its normal. Pure."""
    n = np.cross(screen[1] - screen[0], screen[2] - screen[0])
    axis = 0 if abs(n[0]) > abs(n[2]) else 2
    # Stay away from seams. Project along the wall axis, including battered towers.
    point = [0.29, 0.38, 0.33] @ screen
    local = triangles - point
    local = local[(abs(local[:, :, axis]) < 0.45).all(axis=1)]
    a, b, c = local[:, :, [2 - axis, 1]].transpose(1, 0, 2)

    def area(p, q):
        return p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]

    edges = np.stack((area(a, b), area(b, c), area(c, a)))
    return int(np.count_nonzero((edges > 1e-8).all(axis=0) | (edges < -1e-8).all(axis=0)))


class MedinaWindows(unittest.TestCase):
    def test_tower_arrowslits_follow_the_battered_wall(self):
        p, key, _ = geometry("kasbah")
        # Two rows of three slits, four faces on each of four tapered towers.
        screens = p[(key == 28) & (np.ptp(p[:, :, 1], axis=1) > 0.9)]
        self.assertEqual(len(screens), 2 * 2 * 3 * 4 * 4)
        for screen in screens:
            normal = np.cross(screen[1] - screen[0], screen[2] - screen[0])
            self.assertGreater(normal[1], 0)
            self.assertEqual(layers(p[key == 0], screen), 0)

    def test_inlaid_friezes_replace_the_outer_plaster(self):
        for role in HOUSES + COURTS:
            p, key, _ = geometry(role)
            friezes = p[
                np.isin(key, [16, 17, 22])
                & (np.ptp(p[:, :, 0], axis=1) > 1.0)
                & (np.ptp(p[:, :, 2], axis=1) < 0.01)
                & (np.ptp(p[:, :, 1], axis=1) > 0.3)
            ]
            for strip in friezes:
                # Ignore projecting rafters and trim above the plaster.
                self.assertEqual(layers(p[(key < 6) | (key == 29) | (key == 30)], strip), 0, role)

    def test_wall_splits_end_at_the_corner_without_slivers(self):
        for role in HOUSES + COURTS + ADOBE + ("kasbah",):
            p, _, _ = geometry(role)
            a, b, c = p.transpose(1, 0, 2)
            self.assertTrue(np.all(np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-8), role)

    def test_hillside_windows_replace_plaster(self):
        for role, expected in zip(ADOBE, (20, 26, 9, 21)):
            p, key, _ = geometry(role)
            windows = p[key == 11]  # shadow
            self.assertEqual(len(windows), 2 * expected)
            for screen in windows:
                self.assertEqual(layers(p, screen), 1, role)
            # Window on the rooftop addition.
            aperture = p[(key == 28) & (np.ptp(p[:, :, 1], axis=1) > 0.48)]
            self.assertEqual(len(aperture), 2)
            self.assertEqual(layers(p, aperture[0]), 1, role)

    def test_lattices_and_shutters_are_single_surfaces(self):
        # Keep the existing 223 screens, including those opening onto an alley or rear courtyard.
        screens = (26, 12, 22, 33, 11, 25, 14, 14, 17, 16, 11, 6, 13, 3)
        for role, count in zip(HOUSES + COURTS, screens):
            with self.subTest(role=role):
                p, key, _ = geometry(role)
                # Exclude arch fans and tiny trim, count only the rectangular openings.
                h = np.ptp(p[:, :, 1], axis=1)
                windows = (key == 18) & (h > 0.78)
                self.assertEqual(windows.sum(), 2 * count)
                if role in HOUSES:
                    windows |= (key == 8) & np.isclose(h, 0.86)
                elif role in ("almond", "saffron"):
                    windows |= key == 11
                for screen in p[windows]:
                    self.assertEqual(layers(p, screen), 1, (role, screen.mean(axis=0)))

    def test_dark_swatch_sampling_scales_with_the_small_faces(self):
        for role in HOUSES + COURTS + ADOBE:
            p, key, uv = geometry(role)
            small = np.isin(key, [8, 9, 11, 18, 28]) & (np.ptp(p, axis=1).max(axis=1) < 0.9)
            # A narrow piece of timber must not pull the entire atlas cell into a single pixel.
            self.assertLess(np.ptp(uv[small], axis=1).max(), 0.5, role)
