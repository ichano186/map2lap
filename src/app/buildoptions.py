"""Validated per-track generation choices. Each build has its own worker environment."""
import json
import math
import os

ROUTING = {"pedestrian_roads": "Include pedestrian streets", "connect_raceways": "Connect raceways"}
# Road smoothing: the choice -> BNE_ROAD_SMOOTH, the grading's step between a road's height points
# (engine/grading/settings.py, vertex_step: 4 m, or 2 m without the ripple a grade has at 4 m).
ROAD_SMOOTHING = {"standard": 1, "smooth": 2}
DEFAULTS = {"terrain_cell_m": 2, "parked_cars": True, "tree_spacing_m": 0.0, "ground_quality": "sd", "auto_stitch": False,
            "generate_ai_line": True, "infer_sidewalks": True, "road_smoothing": "standard", **dict.fromkeys(ROUTING, False)}


def routing(values):
    """One-based custom pin numbers or the whole-route switches of an M2L7 track. Pure."""
    for key, label in ROUTING.items():
        if type(values.get(key, False)) is not bool:
            raise ValueError(f"{label} must be on or off")
    legacy = {key: True for key in ROUTING if values.get(key) and not values.get("area")}
    pins = values.get("custom_pins", [])
    if not isinstance(pins, list) or any(type(n) is not int or n < 2 for n in pins) or len(set(pins)) != len(pins):
        raise ValueError("Custom pins must be distinct pin numbers starting at 2")
    if not pins:
        return legacy
    if values.get("area") or legacy:
        raise ValueError("Custom pins require a route or circuit without whole-route switches")
    if "points" in values and max(pins) > len(values["points"] or []):
        raise ValueError("Custom pin number exceeds the number of pins")
    return {"custom_pins": sorted(pins)}


def routing_environment(values):
    """Set all choices explicitly so a previous route cannot affect the next build. Pure."""
    enabled = routing(values)
    flags = {"M2L_" + k.upper(): "1" if k in enabled else "0" for k in ROUTING}
    return {**flags, "M2L_CUSTOM_PINS": json.dumps(enabled.get("custom_pins", []), separators=(",", ":"))}


def stored(options):
    """Keep the original anchor and track metadata for builds using default routing. Pure."""
    return {k: v for k, v in options.items() if k not in ROUTING or v}


def terrain_cell(value=2):
    """The supported terrain spacing from a build input; old inputs use 2 m. Pure."""
    if type(value) not in (int, float) or value not in (1, 2):
        raise ValueError("Terrain grid must be 1 or 2 m")
    return int(value)


def checked(values):
    """The build choices from saved settings or an API request, with legacy defaults. Pure."""
    grid = terrain_cell(values.get("terrain_cell_m", 2))
    infer = values.get("infer_sidewalks", True)
    if type(infer) is not bool:
        raise ValueError("Infer missing sidewalks must be on or off")
    cars = values.get("parked_cars", True)
    spacing = values.get("tree_spacing_m", 0.0)
    if type(cars) is not bool:
        raise ValueError("Parked cars must be on or off")
    if type(spacing) not in (int, float) or not math.isfinite(spacing) or not 0 <= spacing <= 100:
        raise ValueError("Tree spacing must be 0–100 m")
    quality = values.get("ground_quality", "sd")
    if quality not in ("sd", "hd"):
        raise ValueError("Ground textures must be SD or HD")
    stitch = values.get("auto_stitch", False)
    if type(stitch) is not bool:
        raise ValueError("Auto-Stitch must be on or off")
    generate_ai_line = values.get("generate_ai_line", True)
    if type(generate_ai_line) is not bool:
        raise ValueError("AI line must be on or off")
    smoothing = values.get("road_smoothing", "standard")
    if type(smoothing) is not str or smoothing not in ROAD_SMOOTHING:
        raise ValueError("Road smoothing must be standard or smooth")
    return {"infer_sidewalks": infer, "ground_quality": quality, "terrain_cell_m": grid, "parked_cars": cars, "tree_spacing_m": float(spacing),
            "auto_stitch": stitch, "generate_ai_line": generate_ai_line or bool(values.get("area")), "road_smoothing": smoothing,
            **dict.fromkeys(ROUTING, False), **routing(values)}


def environment(values):
    """The worker's environment entries for validated build choices. Pure."""
    options = checked(values)
    return {"BNE_INFER_SIDEWALKS": "1" if options["infer_sidewalks"] else "0",
            "BNE_AC_GRID_M": str(options["terrain_cell_m"]), "BNE_PARKED_CARS": "1" if options["parked_cars"] else "0",
            "BNE_TREE_SPACING_M": str(options["tree_spacing_m"]), "BNE_GROUND_QUALITY": options["ground_quality"],
            "BNE_AUTO_STITCH": "1" if options["auto_stitch"] else "0",
            "BNE_ROAD_SMOOTH": str(ROAD_SMOOTHING[options["road_smoothing"]]),
            "M2L_GENERATE_AI_LINE": "1" if options["generate_ai_line"] else "0",
            **routing_environment(options)}


def from_environment():
    """Build choices inherited by this build and its workers."""
    routes = {"custom_pins": json.loads(os.environ.get("M2L_CUSTOM_PINS", "[]"))}
    for key in ROUTING:
        name = "M2L_" + key.upper()
        value = os.environ.get(name, "0")
        if value not in ("0", "1"):
            raise ValueError(f"{name} must be 0 or 1")
        routes[key] = value == "1"
    cars, stitch = os.environ.get("BNE_PARKED_CARS", "1"), os.environ.get("BNE_AUTO_STITCH", "0")
    infer = os.environ.get("BNE_INFER_SIDEWALKS", "1")
    if infer not in ("0", "1"):
        raise ValueError("BNE_INFER_SIDEWALKS must be 0 or 1")
    line = os.environ.get("M2L_GENERATE_AI_LINE", "1")
    if line not in ("0", "1"):
        raise ValueError("M2L_GENERATE_AI_LINE must be 0 or 1")
    if cars not in ("0", "1"):
        raise ValueError("BNE_PARKED_CARS must be 0 or 1")
    if stitch not in ("0", "1"):
        raise ValueError("BNE_AUTO_STITCH must be 0 or 1")
    smoothing = {str(factor): choice for choice, factor in ROAD_SMOOTHING.items()}.get(os.environ.get("BNE_ROAD_SMOOTH", "1"))
    if smoothing is None:
        raise ValueError("BNE_ROAD_SMOOTH must be 1 or 2")
    return checked({"infer_sidewalks": infer == "1", "terrain_cell_m": float(os.environ.get("BNE_AC_GRID_M", "2")), "parked_cars": cars == "1",
                    "tree_spacing_m": float(os.environ.get("BNE_TREE_SPACING_M", "0")),
                    "ground_quality": os.environ.get("BNE_GROUND_QUALITY", "sd"), "auto_stitch": stitch == "1",
                    "generate_ai_line": line == "1", "road_smoothing": smoothing, **routes})
