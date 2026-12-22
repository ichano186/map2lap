"""Amalfi houses beyond the legible range of shutters. Bake orthographic colours from the same GLB used on the street.

A hillside can show a thousand houses at once. At 540 m a one-metre pane covers about two pixels at 1080p.
The mip chain then averages sash, shutters and glass together before sampling, without distant depth ties.
"""
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw

from track import songalpine, songkit

# Four wall strips and the roof, with edge extension into each gutter to isolate neighbouring views in the mip chain.
WIDTH, HEIGHT, STRIP, PAD = 512, 256, 96, 12


def _sides(glass, floor, top):
    """Four elevations and the roof as (foot, across, up) in local metres. Pure."""
    # The night pass still draws panes to 640 m. End the shell at the glass on each side so the
    # projected light 6 mm in front of it remains visible at the switch to the far model.
    x0, _, z0 = glass.min(axis=0)
    x1, _, z1 = glass.max(axis=0)
    x, y, z = np.diag([x1-x0, top-floor, z1-z0])
    return [((x1, floor, z0), -x, y), ((x0, floor, z0), z, y), ((x0, floor, z1), x, y),
            ((x1, floor, z1), -z, y), ((x0, top, z1), x, -z)]


def _paint(tris, colours, area, origin, across, up, normal, base):
    """One elevation from back to front, supersampled. Pure."""
    # Do not rasterise sub-decimetre wires as full strokes. Keep window panes, stonework and shutter leaves.
    visible = np.flatnonzero(area@normal > .025)
    depth = tris[visible].mean(axis=1)@normal
    indices = visible[np.argsort(depth, kind="stable")]
    size = STRIP-2*PAD, HEIGHT-2*PAD
    canvas = Image.new("RGB", (size[0]*2, size[1]*2), base)
    draw = ImageDraw.Draw(canvas)
    projection = np.column_stack((across/(across@across), -up/(up@up)))
    xy = ((tris[indices]-origin-up)@projection*canvas.size).round().astype(int).reshape(-1, 6)
    for k, polygon in zip(indices, xy.tolist()):
        draw.polygon(polygon, fill=colours[k])
    return np.pad(np.asarray(canvas.resize(size, Image.Resampling.BOX)), ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")


@lru_cache(maxsize=None)
def house(kit, role):
    """The projected model, with the same axes and buried foot as the building. Pure."""
    parts = kit.models()[role+"lod"]
    triangles, colours, heights = [], [], []
    for key, (p, _, _, faces) in parts.items():
        if key in kit.surfaces:
            scan, _, colour, _ = kit.surfaces[key]
            if "plaster" in scan or key == "bianco":
                heights.append(p[:, 1].max())
        else:
            colour = kit.solid[key]
        triangles.append(p[faces])
        colours.extend([colour]*len(faces))
    tris = np.concatenate(triangles)
    a, b, c = tris.transpose(1, 0, 2)
    area = np.cross(b-a, c-a)
    sheet = np.empty((HEIGHT, WIDTH, 3), "uint8")
    quads = []
    sides = _sides(parts["glass"][0], tris[:, :, 1].min(), max(heights))
    for k, (origin, across, up) in enumerate(sides):
        normal = np.cross(across, up)
        normal /= np.linalg.norm(normal)
        start = (WIDTH-5*STRIP)//2+k*STRIP
        sheet[:, start:start+STRIP] = _paint(tris, colours, area, origin, across, up, normal, (174, 151, 129))
        points = np.array([origin, origin+across, origin+across+up, origin+up])
        u, v = (start+PAD)/WIDTH, (start+STRIP-PAD)/WIDTH
        bottom, top = PAD/HEIGHT-1., -PAD/HEIGHT
        uv = np.array([[u, bottom], [v, bottom], [v, top], [u, top]])
        quads.append((points, np.tile(normal, (4, 1)), uv, np.array([[0, 1, 2], [0, 2, 3]])))
    margin = (WIDTH-5*STRIP)//2
    sheet[:, :margin] = sheet[:, margin:margin+1]
    sheet[:, -margin:] = sheet[:, -margin-1:-margin]
    return songkit.joined(quads), songalpine.mipped(songkit.png(sheet), calm=.99)
