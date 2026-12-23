"""Pedestrian stretches selected for a single build, including the links to the carriageway."""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path

import numpy as np

import mapcells
import mapgeom as mg

ENV = "M2L_ROUTED_STREETS"
# Same default as pedestrian ground paint. Two narrow car lanes on a former street.
# A mapped width takes precedence, especially in alleys and on pedestrian bridges.
WIDTH_M = 5.


def _encoded(streets):
    """The build's unique filename and geometry bytes for the selected stretches. Pure."""
    data = json.dumps(streets, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    return "streets-" + hashlib.sha256(data).hexdigest() + ".json", data


@contextmanager
def using(folder, streets):
    """Share the selected geometry with spawned workers without putting a long route in the environment."""
    if not streets:
        yield
        return
    filename, data = _encoded(streets)
    path = Path(folder) / filename
    path.write_bytes(data)
    previous = os.environ.get(ENV)
    os.environ[ENV] = str(path)
    try:
        yield
    finally:
        if previous is None:
            del os.environ[ENV]
        else:
            os.environ[ENV] = previous
        path.unlink(missing_ok=True)


def signature(streets=None):
    """Content identifier for plans and tile facts, independent of the build folder."""
    if streets is not None:
        return _encoded(streets)[0] if streets else ""
    return os.path.basename(os.environ.get(ENV, ""))


def read():
    """Read the selected stretches once for a worker's MapData."""
    path = os.environ.get(ENV)
    return json.loads(Path(path).read_bytes()) if path else []


def section(way, first, last, width):
    """A contiguous run of used shape intervals of a pedestrian way, in map order. Pure."""
    fractions = way["fractions"]
    lo, hi = fractions[first], fractions[last]

    def clip(rows):
        return [(v, (max(a, lo) - lo) / (hi - lo), (min(b, hi) - lo) / (hi - lo))
                for v, a, b in rows if a < hi and b > lo]

    return {"id": f"routed-{way['id']}-{first}", "name": way["name"], "width": width,
            "coords": [p[::-1] for p in way["points"][first:last + 1]],
            "surface": way["surface"], "level": clip(way["levels"]), "flags": clip(way["flags"]),
            "connectors": [(node, (fractions[i] - lo) / (hi - lo))
                           for i, node in way["junctions"].items() if first <= i <= last]}


def apply(feats, key, streets):
    """Add the selected streets as unmarked service roads to a decoded cell. Never change cached arrays. Pure."""
    if not streets:
        return feats
    west, south, east, north = key.bounds()
    nearby = []
    for street in streets:
        coords = np.asarray(street["coords"], np.float64)
        x0, y0 = coords.min(axis=0)
        x1, y1 = coords.max(axis=0)
        # A street across the antimeridian occupies the two adjacent columns there.
        # Use the same short arc for the bounds test and the owner cell.
        shift = 0.
        if x1 - x0 > 180:
            lon = coords[:, 0] % 360
            x0, x1 = lon.min(), lon.max()
            if east <= 0:
                shift = 360.
        if x1 >= west + shift and x0 <= east + shift and y1 >= south and y0 <= north:
            cx = (x0 + x1) / 2
            nearby.append((street, coords, cx if cx < 180 else cx - 360, (y0 + y1) / 2))
    if not nearby:
        return feats
    nearby.sort(key=lambda row: row[0]["id"])
    rows, coords, x, y = zip(*nearby)
    extra = mg.build("roads", mg.text_column([r["id"] for r in rows]), [(mg.LINE, [[c]]) for c in coords])
    extra.attrs = {"class": mg.text_column(["service"] * len(rows)), "subtype": mg.text_column(["road"] * len(rows)),
                   "name": mg.text_column([r["name"] for r in rows]), "cx": np.asarray(x), "cy": np.asarray(y)}
    ox, oy = mapcells.owner(extra.attrs["cx"], extra.attrs["cy"], key.z)
    extra.own = (ox == key.x) & (oy == key.y)
    extra.rules = {
        "width": mg.rule_table([(i, r["width"], None) for i, r in enumerate(rows)], "float"),
        "surface": mg.rule_table([(i, r["surface"], None) for i, r in enumerate(rows)]),
        "connectors": mg.rule_table([(i, node, (t, t)) for i, r in enumerate(rows) for node, t in r["connectors"]]),
    }
    for name in ("flags", "level"):
        extra.rules[name] = mg.rule_table([(i, v, (a, b)) for i, r in enumerate(rows) for v, a, b in r[name]],
                                          "float" if name == "level" else "text")
    return mg.concat(feats, extra)
