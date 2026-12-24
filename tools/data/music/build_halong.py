"""Build the houses, boats and street life of the Ha Long song design:
blender -b -P tools/data/music/build_halong.py [-- [--preview DIR] [models ...]]

Writes assets/music/halong.glb: one object per model and material, geometry only, in metres with +Y up and fronts
towards -Z. A model named <name>lod is its distant copy. track.songhalongpaint gives the materials their photos.
Preview renders use the same photos and tints.
"""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT/"src")]
import coastal_models  # noqa: E402
import halong_boats as boats  # noqa: E402
import halong_houses as houses  # noqa: E402
import halong_street as street  # noqa: E402
from track.songhalongpaint import SOLID, SURFACES  # noqa: E402

TARGET = ROOT/"assets/music/halong.glb"
MODELS = houses.MODELS | boats.MODELS | street.MODELS


def main():
    """Build the design's models and optional previews."""
    coastal_models.build(TARGET, MODELS, boats.MODELS, SURFACES, SOLID)


if __name__ == "__main__":
    main()
