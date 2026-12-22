"""The fixed Song scripts, pictures and layout-driven effects shared by Studio export and install."""
from base64 import b64encode
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
import tempfile

from app import paths

TRACK = Path(paths.SRC, "track")
MUSIC = Path(paths.ROOT, "assets/music")
SCRIPTS = {
    "alpine": ("alpinesky",), "favelas": (), "morocco": (),
    "alien": ("moon",), "city": ("moon",), "space": ("moon", "forcefield"),
    "desert": ("moon", "desert"), "jungle": ("moon", "fireflies"),
    "ice": ("moon", "frost", "flurry"), "lava": ("moon", "magma", "embers"),
    "ocean": ("ocean", "drips", "flurry"),
}
SOURCES = {"jungle": "map2lap_fireflies.csv", "desert": "map2lap_desert.csv",
           "space": "map2lap_boundary.csv", "ocean": "map2lap_drips.json"}


def config(world):
    """CSP script list and the daylight ground settings with Studio material names. Pure."""
    result = "".join(f"[SCRIPT_...]\nSCRIPT=map2lap_{key}.lua\n" for key in SCRIPTS[world])
    if world in ("alpine", "favelas", "morocco"):
        from track import songalpine, songatlas, songtijuca
        module = dict(alpine=songalpine, morocco=songatlas, favelas=songtijuca)[world]
        # Studio places its trees as instances. No CSP tree list is needed.
        ground = module.CONFIG.partition("[TREES]")[0]
        ground = ground.replace(world+"_terrain", "studio_?_Landscape").replace(world+"_cliff_?", "studio_?_"+world+"_cliff")
        ground = ground.replace("song_road", "studio_?_Asphalt").replace("music_pit_asphalt", "studio_?_Pit paving")
        result += ground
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
    names = SCRIPTS[world]
    result = {f"map2lap_{name}.lua": (TRACK / f"map2lap_{name}.lua").read_bytes() for name in names}
    if "moon" in names:
        from track import songsky
        planets = songsky.planet_json("studio/"+world)
        images = {"map2lap_moon.png", "map2lap_clouds.png", "map2lap_planet_rings.png"}
        images.update(f'map2lap_planet_{p["kind"]}.png' for p in json.loads(planets)["planets"])
        result.update({name: (TRACK / name).read_bytes() for name in sorted(images)})
        result[songsky.MODELS] = _planets()
        result[songsky.JSON] = planets
    if world == "alpine":
        result["map2lap_alpine_sky.jpg"] = (MUSIC / "alpine_sky.jpg").read_bytes()
        result["map2lap_alpine_range.png"] = (MUSIC / "alpine_sky_mask.png").read_bytes()
    if world == "ocean":
        from track import songaquarium
        with tempfile.TemporaryDirectory() as output:
            songaquarium.optics(Path(output))
            result.update({p.name: p.read_bytes() for p in sorted(Path(output).iterdir())})
        # The flurry script uses the swim manifest to distinguish plankton from snow.
        result["map2lap_swim.json"] = b"[]"
    return result


def bundle():
    """At UI build time embed one copy of each shared asset for all browser exports."""
    assets, worlds = {}, {}
    for world in SCRIPTS:
        keys = {}
        for path, data in files(world).items():
            key = hashlib.sha256(data).hexdigest()[:20]
            if key not in assets:
                assets[key] = b64encode(data).decode("ascii")
            keys[path] = key
        worlds[world] = dict(config=config(world), assets=keys)
    return dict(assets=assets, worlds=worlds)


def validate(name, text):
    """Validate the numeric, layout-dependent inputs to the trusted draw scripts. Pure."""
    if name not in SOURCES.values():
        raise ValueError("Unexpected Studio source.")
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
