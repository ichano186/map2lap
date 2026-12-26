"""The plants of Track Studio as TreeFX trees, which CSP blends into its own far image instead of popping them in.

The page fetches the models here and packs them into its ZIP, and an install only takes the same bytes. Its list is that of
the track, extension/trees/trees.txt. In an opened track Studio's plants stand behind the trees that were there, from MARK on."""
from functools import lru_cache
from pathlib import Path
import re

from app import paths
from scenery import treefx

LIST = "extension/trees/trees.txt"
CONFIG = "[TREES]\nLIST_0 = trees/trees.txt\n"
# CSP takes a comment without a colon for the name of a model, misses its file and then loads no tree at all.
MARK = "; Map2Lap: planted in Track Studio\n"
MUSIC = Path(paths.ROOT, "assets/music")
# A model comes in several files of at most 1,000 trees each (seasons.TREE_BATCH_SIZE), numbered from the second on.
FILE = re.compile(r"extension/trees/studio_([a-z]+(?:_[a-z]+)*(?:_[0-9]+)?)(?:_g([1-9][0-9]{0,3}))?\.bin")
_POS = r"-?[0-9]{1,7}\.[0-9]{2}"
LINE = re.compile(rf"tree: (studio_[a-z0-9_]+\.bin); pos={_POS}, {_POS}, {_POS}; angle=[0-9]{{1,3}}; size=[0-9]{{1,3}}\.[0-9]{{3}}; width=[0-9]{{1,3}}\.[0-9]{{3}}")


def known(name):
    """Whether a plant of the kit, by its key without tree/, has a TreeFX model."""
    if name.startswith("forest_"):
        return name.removeprefix("forest_") in treefx.OWNED_SPECIES
    return bool(re.fullmatch(r"[a-z_]+", name)) and ("alpine_" + name in treefx.ALPINE_TREES or (MUSIC / (name + ".bin")).is_file() or name in treefx.MODELS)


@lru_cache(maxsize=None)
def model(name):
    """The .bin of a plant, with the changes of detail that the songs give it. The kit draws the same mesh (tools/studio_scenery.py). Pure."""
    from track import songkarst

    if not known(name):
        raise ValueError("Unknown Studio plant.")
    # The forest spruce is a different crown from the alpine spruce of the design kit.
    if name.startswith("forest_"):
        return treefx.without_spots(treefx.bin_bytes(name.removeprefix("forest_")))
    source = "alpine_" + name if "alpine_" + name in treefx.ALPINE_TREES else name
    if source in treefx.PASTURE_TREES or source.startswith(("halong_", "rio_")):
        raw = songkarst._model(source)
    elif source in treefx.ALPINE_TREES or not (MUSIC / (source + ".bin")).is_file():
        raw = treefx.bin_bytes(source)
    else:
        raw = (MUSIC / (source + ".bin")).read_bytes()
    return treefx.without_spots(raw)


def split(text, before=""):
    """(the track's own list, Studio's plants with their MARK) of an uploaded list. before: the list of the opened track, which can hold
    the plants of an earlier export. Pure."""
    if text.count(MARK) <= before.count(MARK):
        return text, ""
    at = text.rindex(MARK)
    return text[:at], text[at:]


def models(plants):
    """The model files that Studio's part of a list names. ValueError when it holds anything but plants. Pure."""
    used = set()
    for line in plants.removeprefix(MARK).splitlines():
        match = LINE.fullmatch(line)
        if not match:
            raise ValueError("Invalid Studio plant.")
        used.add(match[1])
    return used


def listed(section, plants):
    """The TreeFX section of a track's object list with Studio's plants behind its trees. The Editor writes trees.txt from it. Pure."""
    grown = [treefx.parse(line) for line in plants.splitlines() if line.startswith("tree:")]
    first = section["next"]
    return {**section, "next": first + len(grown), "trees": {**section["trees"], **{str(first + k): tree for k, tree in enumerate(grown)}}}
