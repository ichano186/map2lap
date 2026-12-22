"""Bake small, flat-coloured previews of the requested song models for Track Studio's offline worker."""
import argparse
from base64 import b64encode
from functools import lru_cache
import hashlib
import io
import json
from pathlib import Path
import re
import sys

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine")]
from app import songobjects
from track import songhalongkit, songhalongpaint


@lru_cache(maxsize=12)
def _sheet(raw):
    """Keep enough colour detail for a model a few hundred pixels tall. Pure."""
    with Image.open(io.BytesIO(raw)) as im:
        im.thumbnail((512, 512))
        return np.asarray(im.convert("RGB"))


def _colours(asset, role, material, uv, faces):
    """Sample each face at its UV centroid using the Library's material lookup."""
    images = {}
    paint, uv = songobjects._paint(asset, role, material, uv, images)
    pbr = paint["pbrMetallicRoughness"]
    factor = np.array(pbr.get("baseColorFactor", [1., 1., 1.])[:3])**(1/2.2)
    if images:
        sheet = _sheet(next(iter(images)))
        h, w = sheet.shape[:2]
        x, y = ((uv[faces].mean(axis=1) % 1) * [w, h]).astype(int).T
        rgb = sheet[y % h, x % w] * factor
    else:
        rgb = np.broadcast_to(factor*255, (len(faces), 3))
    # A single colour would turn a leaf with a transparent surround into a black rectangle.
    cutout = images and paint.get("alphaMode") in ("BLEND", "MASK") and (
        asset.startswith("../alpine-trees/") or asset in ("jungle", "rainforest", "ocean"))
    return np.uint8(rgb.clip(0, 255)), uv[faces], next(iter(images)) if cutout else None


def _parts(key):
    """Select a song assembly, material module or one city building, in the kit's local metres."""
    match = re.fullmatch(r"((?:orbit/|tree/)?[\w-]+)(?::(\w+)|#(\d+))?", key)
    if not match:
        raise ValueError(key)
    asset, module, node = match.groups()
    if asset == "halong":
        # One object per model and paint, coloured by the palette of its farthest level.
        for paint, (p, _, uv, faces) in songhalongkit.models()[module+"lod"].items():
            colour = songhalongpaint.SOLID.get(paint) or songhalongpaint.SURFACES[paint][2]
            yield p[faces], np.broadcast_to(np.uint8(colour), (len(faces), 3)), uv[faces], None
        return
    if asset.startswith("tree/"):
        asset = "../alpine-trees/alpine_" + asset[5:]
    model, groups = songobjects._source(asset)
    roles = groups if not module else dict(songobjects._modules(asset, model)).get(module, [module])
    if key.startswith("tree/"):
        # The scan contains two coincident levels of detail.
        node = next(i.node for i in model.instances if model.document["nodes"][i.node]["name"] == "lod1")
    elif node is not None:
        if int(node) >= len(model.instances):
            raise ValueError(key)
        node = model.instances[int(node)].node
    for role in roles:
        if role not in groups:
            raise ValueError(key)
        group = [(i, p) for i, p in groups[role] if node is None or i.node == node]
        if group:
            p, uv, faces, _ = songobjects._geometry(asset, module or "", group, model)
            material = model.materials[group[0][1].material]
            yield p[faces], *_colours(asset, role, material, uv, faces)


def _reduce(points, limit):
    """Merge vertices in progressively coarser cells, discarding collapsed and duplicate faces. Pure."""
    for cells in (255, 96, 64, 48, 36, 27, 21, 16, 12, 9, 7, 5, 3):
        triangles = np.rint(points*cells).astype(np.int32)
        a, b, c = triangles.transpose(1, 0, 2)
        keep = np.flatnonzero(np.any(np.cross(b-a, c-a), axis=1))
        if len(keep) > limit*2:
            continue
        keys = triangles[keep] @ [65536, 256, 1]
        keep = keep[np.unique(np.sort(keys, axis=1), axis=0, return_index=True)[1]]
        if len(keep) <= limit:
            break
    return triangles[keep]/cells, keep


def _tree(key, points, uv):
    """Thin the scan's foliage evenly through the crown and enlarge retained cards. Pure."""
    foliage = uv[:, :, 0].mean(axis=1) < .5  # build_alpine_trees puts wood in the right half
    trunk, keep = _reduce(points[~foliage], 120)
    # Spruce scans have separate triangular twigs. Fir and maple have paired triangles per card.
    pair = 1 if key == "tree/spruce" else 2
    cards = np.flatnonzero(foliage).reshape(-1, pair)
    centres = points[cards, :, 1].mean(axis=(1, 2))
    count = min(len(cards), 360//pair)
    selected = cards[centres.argsort()[np.linspace(0, len(cards)-1, count).astype(int)]]
    branches = points[selected]
    centre = branches.mean(axis=(1, 2), keepdims=True)
    # Replace some of the lost crown coverage without stretching the canopy past its bounds.
    gain = min(2.2, (len(cards)/count)**.46)
    branches = np.clip(centre + gain*(branches-centre), 0, 1)
    return np.concatenate((trunk, branches.reshape(-1, 3, 3))), np.concatenate((np.flatnonzero(~foliage)[keep], selected.ravel()))


@lru_cache(maxsize=12)
def _cutout(raw):
    """One small texture per shared foliage atlas. Pure."""
    with Image.open(io.BytesIO(raw)) as im:
        im.thumbnail((384, 384), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=78)
    return hashlib.sha256(raw).hexdigest()[:16], b64encode(buf.getvalue()).decode("ascii")


def preview(key, sheets=None):
    """One local preview, with the original scale and foundation depth retained for placement."""
    faces, paint, coords, images = zip(*_parts(key))
    points = np.concatenate(faces)
    low, high = points.min(axis=(0, 1)), points.max(axis=(0, 1))
    size = high-low
    points = (points-low)/np.maximum(size, 1e-8)
    uv = np.concatenate(coords)
    reduced, keep = _tree(key, points, uv) if key.startswith("tree/") else _reduce(points, 900)
    xyz = np.uint8(np.rint(reduced*255)).reshape(-1, 9)
    data = b64encode(np.column_stack((xyz, np.concatenate(paint)[keep])).tobytes()).decode("ascii")
    if not data:
        raise ValueError(f"No visible triangles in {key}")
    result = dict(bottom=round(float(min(0, low[1])), 4), size=size.round(4).tolist(), data=data)
    if sheets is not None and len(images) == 1 and images[0]:
        name, image = _cutout(images[0])
        sheets[name] = image
        result.update(sheet=name, uv=b64encode(np.uint8(np.rint(uv[keep].clip(0, 1)*255)).tobytes()).decode("ascii"))
    return result


def pack(keys):
    """Model references and shared sheets for the requested song modules."""
    sheets = {}
    models = {key: preview(key, sheets) for key in sorted(set(keys))}
    return dict(models=models, sheets=sheets)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", nargs="+", help="Kit, kit:role or kit#instance from the Studio presets")
    args = parser.parse_args()
    print(json.dumps(pack(args.models), separators=(",", ":")))


if __name__ == "__main__":
    main()
