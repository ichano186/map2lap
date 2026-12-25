"""The fixed Song scripts, pictures and layout-driven effects shared by Studio export and install."""
from base64 import b64encode
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
import tempfile

from app import paths
from track import songdesign

TRACK = Path(paths.SRC, "track")
MUSIC = Path(paths.ROOT, "assets/music")
SCRIPTS = {key: tuple(w["effects"]["studio"]) for key, w in songdesign.WORLDS.items()}
SOURCES = {key: w["effects"]["source"] for key, w in songdesign.WORLDS.items() if "source" in w["effects"]}
# Song room templates use a rectangular or diagonal lattice and light this many of 257 panes.
TOWNS = {"morocco": ("medina", False, 90), "favelas": ("favelas", True, 51),
         "halong": ("halong", True, 118), "amalfi": ("amalfi", True, 100)}
WET = {key for key, w in songdesign.WORLDS.items() if w["road"]["wet"]}


def _scripts(world):
    """Keep the original recipe and add the adapters for Studio's water and road meshes. Pure."""
    names = SCRIPTS[world]
    if world == "morocco" and "morocco" not in names:
        names += ("morocco",)
    if world in WET:
        names += ("studiowet",)
    return names


@lru_cache(maxsize=len(TOWNS))
def rooms(world):
    """Only house roles in the design catalogue, once per town, with the original Song shader."""
    from track import songrooms
    asset, grid, share = TOWNS[world]
    prefix = asset+":"
    rows = [(key[len(prefix):],) for layer in songdesign.WORLDS[world]["layers"]
            for key in layer.get("models", ()) if key.startswith(prefix)]
    result = songrooms._files(rows, world)
    result["map2lap_room_style.json"] = json.dumps(dict(grid=grid, share=share)).encode("ascii")
    result["map2lap_rooms.lua"] = (TRACK / "map2lap_rooms.lua").read_bytes()
    return result


def road_variants():
    """Song surfaces used for the Studio asphalt runs and their Grass FX masks. Pure."""
    from track import songamalfiroad, songasfalto, songgproad, songhalongroad, songnorwayroad, songredwoodroad
    return dict(favelas=songasfalto, halong=songhalongroad, amalfi=songamalfiroad,
                norway=songnorwayroad, redwood=songredwoodroad, grandprix=songgproad)


def _occlusion(world):
    """The exported road always starts with Asphalt. Only subsequent tiles keep their Song names. Pure."""
    road = songdesign.WORLDS[world]["road"]
    family = road["material"]
    names = ["Asphalt", "Pit paving", "Pit markings", road.get("shoulder", family)+"_shoulder"]
    if source := road_variants().get(family):
        names.extend(source.NAMES[1:])
    if family == "touge":
        names.append("touge_drain")
    return "OCCLUDING_MATERIALS = " + ", ".join("studio_?_"+name for name in names)


def config(world):
    """CSP script list and the daylight ground settings with Studio material names. Pure."""
    result = "".join(f"[SCRIPT_...]\nSCRIPT=map2lap_{key}.lua\n" for key in _scripts(world))
    if world in songdesign.DAYLIGHT:
        from track import songmars
        module = songmars.MOUNTAINS[world]
        # The page adds the tree list itself, and only for a layout with plants (studiotrees.CONFIG).
        ground = module.CONFIG.partition("[TREES]")[0]
        ground = ground.replace(world+"_terrain", "studio_?_Landscape").replace(world+"_cliff_?", "studio_?_"+world+"_cliff")
        # The Studio KN5 prefixes each material with its slot. Song names by themselves
        # would let Grass FX grow through the road and the seams of asphalt repairs.
        ground = "".join(_occlusion(world)+"\n" if line.startswith("OCCLUDING_MATERIALS =") else line
                         for line in ground.splitlines(keepends=True))
        ground = ground.replace("song_road", "studio_?_Asphalt").replace("music_pit_asphalt", "studio_?_Pit paving")
        result += ground
    if world in ("morocco", "halong", "amalfi", "norway"):
        from track import songamalfi, songhalong, songmorocco, songnorway
        # A town can also have Song-only tunnel lights. Only its water section
        # applies to the projected sea, regardless of the order of the sections.
        source = {"morocco": songmorocco, "halong": songhalong, "amalfi": songamalfi, "norway": songnorway}[world].CONFIG
        water = source[source.index("[Material_Water]"):].partition("\n[")[0].rstrip()
        result += "\n[INCLUDE: common/materials_track.ini]\n\n"
        result += water.replace(world+"_water", "studio_?_"+world+"_water") + "\n"
    return result


@lru_cache(maxsize=1)
def _planets():
    """The same hidden unit sphere and ring for all skies."""
    from track import songsky
    return songsky.model_bytes()


@lru_cache(maxsize=len(SCRIPTS))
def files(world):
    """The exact files installed alongside a world. No music player or audio is needed."""
    if world not in SCRIPTS:
        raise ValueError("Unknown Studio design.")
    names = _scripts(world)
    result = {f"map2lap_{name}.lua": (TRACK / f"map2lap_{name}.lua").read_bytes() for name in names}
    for module in songdesign.modules(result):
        result[module] = (TRACK / module).read_bytes()
    if world in TOWNS:
        result.update(rooms(world))
    if world in WET:
        result["map2lap_wet.hlsl"] = (TRACK / "map2lap_wet.hlsl").read_bytes()
    if world == "morocco":
        # A second town loader would load the window templates at night even
        # with an empty list of houses. Keep the Song water pass byte for byte.
        source = result["map2lap_morocco.lua"]
        surf = source[source.index(b"local sea, clock"):]
        result["map2lap_morocco.lua"] = b"local sim, windows = ac.getSim(), nil\n" + surf
    if "moon" in names:
        from track import songsky
        planets = songsky.planet_json("studio/"+world)
        images = {"map2lap_moon.png", "map2lap_clouds.png", "map2lap_planet_rings.png"}
        images.update(f'map2lap_planet_{p["kind"]}.png' for p in json.loads(planets)["planets"])
        result.update({name: (TRACK / name).read_bytes() for name in sorted(images)})
        result[songsky.MODELS] = _planets()
        result[songsky.JSON] = planets
    if "alpinesky" in names:
        result["map2lap_alpine_sky.jpg"] = (MUSIC / "alpine_sky.jpg").read_bytes()
        result["map2lap_alpine_range.png"] = (MUSIC / "alpine_sky_mask.png").read_bytes()
    if "ocean" in names:
        from track import songaquarium
        with tempfile.TemporaryDirectory() as output:
            songaquarium.optics(Path(output))
            result.update({p.name: p.read_bytes() for p in sorted(Path(output).iterdir())})
        # The flurry script uses the swim manifest to distinguish plankton from snow.
        result["map2lap_swim.json"] = b"[]"
    return result


def surfaces(world):
    """Use Song contact rules, including Morocco's loose sand for the Studio dunes. Pure."""
    from track import make_track_folder, songtrack
    source = "morocco" if world == "desert" else world
    return (songtrack.surfaces(source) + make_track_folder.MODE_SCRIPTS + make_track_folder.PIT_SURFACE).encode("utf-8")


def bundle():
    """At UI build time embed one copy of each shared asset for all browser exports."""
    assets, worlds = {}, {}
    def store(data):
        key = hashlib.sha256(data).hexdigest()[:20]
        if key not in assets:
            assets[key] = b64encode(data).decode("ascii")
        return key

    for world in SCRIPTS:
        keys = {path: store(data) for path, data in files(world).items()}
        worlds[world] = dict(config=config(world), assets=keys, surfaces=store(surfaces(world)))
    return dict(assets=assets, worlds=worlds)


def _sky(data):
    """Only numeric layout bounds, sea level and water depth can reach the Norway shader. Pure."""
    if not isinstance(data, dict) or data.keys() != {"bounds", "sea", "fathoms"}:
        return False
    bounds = data["bounds"]
    if not isinstance(bounds, list) or len(bounds) != 4:
        return False
    if not all(type(v) in (float, int) and abs(v) < 1e7 for v in [*bounds, data["sea"], data["fathoms"]]):
        return False
    return bounds[0] < bounds[2] and bounds[1] < bounds[3] and data["fathoms"] > 0


def validate(name, text):
    """Validate the numeric, layout-dependent inputs to the trusted draw scripts. Pure."""
    if name not in SOURCES.values():
        raise ValueError("Unexpected Studio source.")
    if name == "map2lap_norwaysky.json":
        if not _sky(json.loads(text)):
            raise ValueError("Invalid sky coordinates.")
        return
    if name.endswith(".json"):
        sources = json.loads(text)
        if not isinstance(sources, list):
            raise ValueError("Invalid condensation.")
        for row in sources:
            if not (isinstance(row, list) and len(row) == 8
                    and all(type(v) in (float, int) and abs(v) < 1e7 for v in row)
                    and 0 < row[3] < 100 and .1 <= row[4] <= 600):
                raise ValueError("Invalid condensation.")
        return
    for line in text.splitlines():
        if not line and name.endswith("boundary.csv"):
            continue
        row = line.split(",")
        if name.endswith("desert.csv"):
            if len(row) != 5 or row[0] not in ("sand", "flare") or not row[1].isascii() or not row[1].isdigit():
                raise ValueError("Invalid refinery.")
            row = row[2:]
        if len(row) != 3 or not all(math.isfinite(float(v)) and abs(float(v)) < 1e7 for v in row):
            raise ValueError("Invalid Studio effect coordinates.")
