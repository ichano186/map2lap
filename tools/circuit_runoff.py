"""Measure how far the barriers stand from the road on installed circuits, and what lies in between.

    python circuit_runoff.py [<track folder>[/<layout>] ...]

Without names: the Kunos circuits in KUNOS. A name of your own, such as map2lap_music_jupiter_circuit, is measured the same way.
The physics meshes are drawn into a plan of 25 cm squares and probed across the AI line every five metres."""
import argparse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import re
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app import settings
from track import fastlane, kn5, songgprunoff

CELL, STEP, SIDE = .25, 5., 120.
ROAD, KERB, GRAVEL, GRASS, PAVED, WALL = range(1, 7)
# Mesh names of the racing surface, after the leading digits. Every other named surface that is no kerb, gravel or
# grass counts as paved run-off.
KUNOS = {"monza": "MONZA-ASPH", "ks_red_bull_ring/layout_gp": "ASPRBRING", "ks_barcelona/layout_gp": "TRM-BRC",
         "spa": "ASPH-SPA", "imola": "TARMAC-IM", "mugello": "TARMAC-MUG", "ks_silverstone/gp": "TARMSIL",
         "ks_zandvoort": ("TRM-ZNDV", "TRAV"), "ks_nurburgring/layout_gp_a": "ASPH-NURB", "ks_brands_hatch/gp": "ASPH_BRANDS"}


def surface(name, main):
    """The kind of a physics mesh by its name. Pure."""
    name = re.sub(r"^\d+", "", name)
    for kind, starts in ((WALL, "WALL"), (ROAD, main),
                         (KERB, ("KERB", "CURB", "GRILL", "BUMP", "RUMBLE", "PAINT", "KRB", "CUTKRB", "CRB")),
                         (GRAVEL, ("SAND", "GRAVEL")),
                         (GRASS, ("GRASS", "GRS", "PEN-GRS", "CARPET", "CUTGRA", "GRSCUT", "CRP-", "TURF"))):
        if name.startswith(starts):
            return kind
    return PAVED


def plan(folder, layout, main, line):
    """The surfaces around the line from above: (kind per square, its corner)."""
    ini = folder/("models_"+layout+".ini" if layout else "models.ini")
    files = re.findall(r"FILE=(\S+)", ini.read_text()) if ini.exists() else [folder.name+".kn5"]
    found = {kind: [] for kind in range(1, 7)}
    for file in (folder/f for f in files if (folder/f).exists()):
        meshes = [m for m in kn5.scan(file)["meshes"] if re.match(r"\d", m["name"])]
        with open(file, "rb") as data:
            for mesh in meshes:
                vertices, faces = kn5.mesh_arrays(data, mesh)
                found[surface(mesh["name"], main)].append(vertices["pos"][faces][:, :, [0, 2]])
    low = line.min(axis=0)-SIDE-30.
    size = tuple(((line.max(axis=0)+SIDE+30.-low)/CELL).astype(int))
    image = Image.new("L", size)
    draw = ImageDraw.Draw(image)
    # Later kinds cover earlier ones, as kerbs lie on the road and walls stand on everything.
    for kind in (GRASS, PAVED, GRAVEL, ROAD, KERB, WALL):
        corners = (np.concatenate(found[kind])-low)/CELL if found[kind] else np.zeros((0, 3, 2))
        for a in corners[((corners > 0) & (corners < size)).all(axis=(1, 2))]:
            points = [tuple(p) for p in a]
            draw.line(points+points[:1], fill=kind) if kind == WALL else draw.polygon(points, fill=kind)
    return np.asarray(image), low


def probe(folder, layout, main):
    """(distance, signed curvature, metres to the wall, metres of gravel): rows, and the last two by (left, right)."""
    points, _, _ = fastlane.read_lane(folder/layout/"ai/fast_lane.ai")
    lane = points["pos"][:, [0, 2]].astype(float)
    at = np.r_[0., np.linalg.norm(np.diff(lane, axis=0), axis=1).cumsum()]
    distance = np.arange(0., at[-1], STEP)
    line = np.column_stack([np.interp(distance, at, lane[:, i]) for i in (0, 1)])
    ahead = np.roll(line, -2, axis=0)-np.roll(line, 2, axis=0)
    ahead /= np.linalg.norm(ahead, axis=1)[:, None]
    right = np.column_stack((-ahead[:, 1], ahead[:, 0]))
    turn = np.unwrap(np.arctan2(ahead[:, 1], ahead[:, 0]))
    signed = (np.roll(turn, -2)-np.roll(turn, 2))/(4*STEP)
    signed[[0, 1, -2, -1]] = 0.
    signed = np.convolve(np.r_[signed[-3:], signed, signed[:3]], np.ones(7)/7, "valid")
    kinds, low = plan(folder, layout, main, lane)
    out = np.arange(0., SIDE, CELL)
    room, stones = np.full((len(line), 2), np.nan), np.zeros((len(line), 2))
    for side, sign in enumerate((-1, 1)):
        spot = ((line[:, None]+sign*out[:, None]*right[:, None]-low)/CELL).astype(int)
        across = kinds[spot[..., 1], spot[..., 0]]
        for i, row in enumerate(across):
            paved = np.isin(row, (ROAD, KERB))
            # The road ends where the next metre and a quarter is neither road nor kerb.
            ends = np.flatnonzero(~np.logical_or.reduce([np.roll(paved, -k) for k in range(5)]))
            if not len(ends) or not (row[ends[0]:] == WALL).any():
                continue
            strip = row[ends[0]:ends[0]+np.argmax(row[ends[0]:] == WALL)]
            room[i, side], stones[i, side] = len(strip)*CELL, (strip == GRAVEL).sum()*CELL
    return distance, signed, room, stones


def measure(ac, name):
    """The rows of the table for one track: {group: [metres ...]}."""
    venue, _, layout = name.partition("/")
    main = KUNOS.get(name, "ROAD")
    distance, signed, room, stones = probe(Path(ac, "content/tracks", venue), layout, main)
    groups = {"straight": room[abs(signed) < 1/900].ravel()}
    inside, hard, fast, gravel = [], [], [], []
    for corner in songgprunoff.corners(distance, signed):
        rows = (distance >= corner.start) & (distance <= corner.end+25.)
        near = int(corner.inside > 0)
        inside += list(room[rows, near])
        if np.isfinite(room[rows, 1-near]).any():
            (hard if (corner.approach-corner.slowest)*3.6 > 80. else fast).append(np.nanmax(room[rows, 1-near]))
            gravel.append(stones[rows, 1-near].max())
    return name, {**groups, "inside": inside, "after hard braking": hard, "other corners": fast, "gravel outside": gravel}


def spread(values):
    """10th, 50th and 90th percentile and the number of values, as text. Pure."""
    values = np.asarray(values, float)
    values = values[np.isfinite(values)]
    return " ".join(f"{v:4.0f}" for v in np.percentile(values, (10, 50, 90)))+f" ({len(values)})" if len(values) else "-"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tracks", nargs="*", help="folders in content/tracks (default: the Kunos circuits)")
    parser.add_argument("--ac", type=Path, help="Assetto Corsa root (default from settings)")
    args = parser.parse_args()
    ac = args.ac or Path(settings.ac_path())
    names = args.tracks or [n for n in KUNOS if Path(ac, "content/tracks", n, "ai/fast_lane.ai").exists()]
    print("Metres from the road's edge to the barrier: p10 p50 p90 (count). Outside corners: the widest place of each.")
    with ProcessPoolExecutor(min(8, len(names))) as pool:
        for name, groups in pool.map(measure, [ac]*len(names), names):
            print(name)
            for label, values in groups.items():
                print(f"  {label:20s}{spread(values)}")


if __name__ == "__main__":
    main()
