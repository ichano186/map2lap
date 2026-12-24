"""Read the same shipped world definitions as the browser. No models or generator imports here."""
import json
import math
from pathlib import Path
import re

from app.paths import ROOT

FILE = Path(ROOT, "assets/music/designs.json")
# These are implemented construction methods. The names of the designs using them are data.
# Keys select existing terrain algorithms. Multiple recipes may select the same algorithm.
TERRAIN = {"city", "space", "alpine", "atlas", "tijuca", "karst", "costiera", "norway", "redwood", "touge", "grandprix", "alien", "desert", "ice", "jungle", "lava", "ocean"}
LUA = frozenset(p.stem.removeprefix("map2lap_") for p in Path(__file__).parent.glob("map2lap_*.lua"))
SOURCES = {"fireflies": "map2lap_fireflies.csv", "drips": "map2lap_drips.json",
           "desert": "map2lap_desert.csv", "forcefield": "map2lap_boundary.csv", "norwaysky": "map2lap_norwaysky.json"}
SUBJECTS = {"vegetation", "buildings", "animals", "rocks", "props", "aircraft"}
KINDS = {"front", "building", "grove", "stone", "pasture", "air", "verge"}
MODEL = re.compile(r"[\w-]+(?:/[\w-]+)?(?::[\w-]+|#\d+)?")


def _positive(value):
    """Finite positive dimension or separation. Pure."""
    return type(value) in (float, int) and math.isfinite(value) and value > 0


def _check(condition, detail):
    if not condition:
        raise ValueError(detail)


def _check_layer(layer):
    """Check a scatter layer before any model lookup. Pure."""
    _check(layer["kind"] in KINDS and _positive(layer["spacing"]) and _positive(layer.get("scale", 1)),
           "invalid placement kind, spacing or scale")
    _check(bool(layer.get("models")) != bool(layer.get("runoff")), "expected models or runoff")
    for key in layer.get("models", ()):
        _check(MODEL.fullmatch(key), f"invalid model {key}")
    for role, (count, subject) in layer.get("runoff", {}).items():
        _check(re.fullmatch(r"[a-z0-9_]+", role) and type(count) is int and count > 0 and subject in SUBJECTS,
               f"invalid runoff variants for {role}")


def _check_world(catalog, key, w):
    """Check cross-references, material selectors and the limited layout-generated effect inputs. Pure."""
    _check(re.fullmatch("[a-z][a-z0-9_]*", key) and w["name"].lower().replace(" ", "") == key, "invalid world key")
    _check(w["gate"] in catalog["gates"] and w["pit"] in catalog["pits"], "unknown gate or pit")
    _check(w["structures"]["type"] in catalog["structures"], "unknown structure")
    _check(w["road"]["material"] in ("alpine", "favelas", "halong", "amalfi", "norway", "redwood", "touge", "grandprix", "cassette")
           and w["road"]["gravel"] in ("sand", "gravel", "silent", "trap") and type(w["road"]["wet"]) is bool,
           "invalid road")
    _check(bool(w.get("rail")) != bool(w.get("barriers")), "expected a rail or barrier styles")
    if "barriers" in w:
        _check(len(w["barriers"]) == 2 and w.get("firstBarrier", 0) in (0, 1), "invalid barrier pair")
    terrain = w["terrain"]
    _check(terrain["builder"] in TERRAIN, "unknown terrain builder")
    for field in ("bed", "cliff"):
        if field in terrain:
            _check(re.fullmatch(r"\w+", terrain[field][0]), f"invalid {field} texture")
    if "layers" in terrain:
        _check(list(terrain["layers"]) == list("RGBA") and terrain["cliffStyle"] in catalog["cliffStyles"],
               "invalid terrain channels or cliff scan")
        for source, tile, size, _ in terrain["layers"].values():
            _check(re.fullmatch(r"\w+", source) and re.fullmatch(r"\w+", tile) and _positive(size), "invalid scan")
    _check(len(terrain["palette"]) == 4 and len(w["illustration"]["colours"]) == 6, "invalid palette")
    fx = w["effects"]
    scripts = fx["studio"]
    _check(set(scripts).union(fx.get("song", ())) <= LUA, "unknown effect script")
    sources = [SOURCES[name] for name in scripts if name in SOURCES]
    _check(sources == ([fx["source"]] if "source" in fx else []), "incorrect effect source")
    if "fireflies" in scripts:
        _check(_positive(fx["fireflies"]["spacing"]), "invalid swarm spacing")
    _check(w["layers"] and set(w.get("subjects", {})) <= SUBJECTS, "invalid scenery subjects")
    for layer in w["layers"]:
        _check_layer(layer)
        if layer["kind"] == "pasture":
            herd = w["herd"]
            _check(0 < herd["min"] <= herd["max"] and _positive(herd["maxSlope"]), "invalid herd")
    keys = {k for layer in w["layers"] for k in layer.get("models", ())}
    for group, models in w.get("subjects", {}).items():
        _check(set(models) <= keys, f"unknown {group} model")
    _check(set(w.get("assemblies", {})) <= keys, "unknown assembly base")
    structures = w["structures"]
    for crossing in structures.get("crossings", ()):
        model = crossing["key"]
        _check(MODEL.fullmatch(model) and model not in keys, "crossing needs a separate model")
        _check(_positive(crossing["halfOpening"]), "invalid crossing clearance")
        if "repeat" in crossing:
            _check(all(_positive(crossing["repeat"][field]) for field in ("from", "every", "leave")),
                   "invalid crossing interval")
    if structures["type"] == "refinery":
        _check(len(structures["crowns"]) == len(structures["roofs"]) == 3 and len(structures["equipment"]) == 4,
               "expected three refinery styles and a flare")
    if structures["type"] == "shipyard":
        _check(_positive(structures["encounter"]), "invalid shipyard length")


def validate(catalog):
    """Reject invalid shared data before loading the expensive source models. Pure."""
    _check(catalog["version"] == 1, "Unsupported music design catalogue")
    tunnel = catalog["course"]["tunnel"]
    _check(all(_positive(n) for n in tunnel.values()) and tunnel["maxBays"] >= tunnel["minBays"],
           "Invalid tunnel dimensions")
    slots = []
    for key, world in catalog["worlds"].items():
        try:
            _check_world(catalog, key, world)
            if "autoSlot" in world:
                slots.append(world["autoSlot"])
        except (ValueError, KeyError, TypeError, IndexError) as error:
            raise ValueError(f"Invalid design {key}: {error}") from error
    _check(slots and sorted(slots) == list(range(len(slots))), "Invalid automatic Circuit design order")
    seen = set()
    for fx in catalog["modelEffects"]:
        _check(not seen.intersection(fx["models"]), "Duplicate model effect")
        seen.update(fx["models"])
        if "motion" in fx:
            _check(len(fx["motion"]) == 9 and _positive(fx["motion"][1]), "Invalid motion")
        if "light" in fx:
            _check(len(fx["light"]) == 5 and _positive(fx["light"][4]), "Invalid light")


CATALOG = json.loads(FILE.read_text(encoding="utf-8"))
validate(CATALOG)
WORLDS = CATALOG["worlds"]
COURSE = CATALOG["course"]
SPANS = frozenset(name for name, spec in CATALOG["structures"].items() if spec["spans"])
DAYLIGHT = tuple(k for k, w in WORLDS.items() if "layers" in w["terrain"])
# Hashing a recording to a Circuit uses explicit slots, independent of presentation order.
PLANETS = tuple(k for _, k in sorted((w["autoSlot"], k) for k, w in WORLDS.items() if "autoSlot" in w))


def texture_order(keys):
    """Keep sheet offsets and the offline pack hash stable when only the chooser changes. Pure."""
    return sorted(keys, key=lambda key: WORLDS[key]["terrain"].get("textureSlot", len(WORLDS)))


def shells():
    """Fitted structures in texture pack order. A shell shared by multiple worlds needs one copy. Pure."""
    selected = {w["structures"]["type"] for w in WORLDS.values()}
    return list(dict.fromkeys(key for kind, kit in CATALOG["structures"].items() if kind in selected
                              for key in kit.get("shells", ())))


def models(world):
    """Scatter and structure keys in authored order. Repeated keys weight the Studio sampler. Pure."""
    recipe = WORLDS[world]
    for layer in recipe["layers"]:
        yield from layer.get("models", ())
    yield from recipe["structures"].get("models", ())
    for crossing in recipe["structures"].get("crossings", ()):
        yield crossing["key"]


def roles(world, asset, prefix=""):
    """Distinct material roles of a kit, ordered by first use in this design. Pure."""
    return tuple(dict.fromkeys(key.split(":", 1)[1] for key in models(world) if key.startswith(asset+":"+prefix)))


def runoff(world):
    """All numbered gravel models. The Blender material carries their placement and glow metadata. Pure."""
    return [f"{world}_{role}_{number}" for layer in WORLDS[world]["layers"]
            for role, (count, _) in layer.get("runoff", {}).items() for number in range(1, count+1)]


ENERGY = "map2lap_energy.lua"
ENERGY_READERS = {f"map2lap_{name}.lua" for name in ("coast", "norway", "norwaysky", "redwoodair", "magma", "embers")}


def modules(scripts):
    """Additional Lua files loaded with require, without a SCRIPT entry in ext_config.ini. Pure."""
    return (ENERGY,) if ENERGY_READERS.intersection(scripts) else ()


def scripts(world):
    """Song effect scripts in execution order. The player supplies the shared moon separately. Pure."""
    fx = WORLDS[world]["effects"]
    return tuple(f"map2lap_{key}.lua" for key in fx.get("song", fx["studio"]) if key != "moon")


def structure(world):
    """Song City predates planetary terrain and calls the tunnel builder with None. Pure."""
    return WORLDS[world or "city"]["structures"]["type"]


def gate(world):
    """The timing assembly and its localized captions. Pure."""
    return CATALOG["gates"][WORLDS[world]["gate"]]


def _grade(values):
    """Hashable scan grading for the texture caches. Pure."""
    rgb, *terms = values
    return (tuple(rgb), *terms)


def mountain(world):
    """RGBA mask channels and scan grading for a daylight world. Pure."""
    channels = WORLDS[world]["terrain"]["layers"]
    return ({k: tuple(values[:3]) for k, values in channels.items()},
            {k: _grade(values[3]) for k, values in channels.items()})


def cliff_scans():
    """Style to scan and scan to repeat length, grading and contrast. Pure."""
    styles = CATALOG["cliffStyles"]
    return ({k: spec[0] for k, spec in styles.items()},
            {source: (size, _grade(grade), contrast) for source, size, grade, contrast in styles.values()})
