"""The road of the Amalfi coast: asphalt bleached by salt and sun, stretches with old repairs, and basalt cobbles laid in
fans through the villages. All lines are white, as everywhere in Italy. All dimensions in metres."""

from functools import lru_cache

import numpy as np

from track import songalpine, songasfalto, songbuild, songcache, songdeck, songhalongroad

ASPHALT, PATCHED, BASALT = range(3)
NAMES = ("song_road", "amalfi_patched", "amalfi_basalt")
TILE = songhalongroad.TILE
WHITE = (228., 226., 216.)
# Metres of road one photo of the cobbles covers: stones of eight centimetres, as in every old town of the coast.
FAN = 2.


def deck(surface, pit, zones, seed):
    """The race deck's nodes, each stretch with its surface as material number."""
    d = np.r_[0., np.linalg.norm(np.diff(surface.rows[:, 1], axis=0), axis=1).cumsum()]
    return songdeck.mesh_nodes(surface, songhalongroad.courses(d, zones, [], pit.circuit, seed))


def _cobbles(shape, scale, rng):
    """Basalt fans: (colour, normal), polished where wheels run and with sand in the joints. Pure given rng."""
    size = int(FAN*scale[0]), int(FAN*scale[1])
    maps = []
    for kind in ("Color", "NormalDX"):
        photo = songalpine._photo_tile("patterned_cobblestone", kind, size).astype("f")
        maps.append(np.tile(photo, (shape[0]//size[0]+1, shape[1]//size[1]+1, 1))[:shape[0], :shape[1]])
    colour, normal = maps
    noise = songasfalto._noise
    colour = colour*(np.array([116., 110., 102.])/colour.mean(axis=(0, 1)))
    tone = 1.+.07*noise(shape, 2.1*scale[0], rng)+.05*noise(shape, .45*scale[0], rng)
    return colour*tone[..., None], 127.5+.8*(normal-127.5)


def _bitumen(shape, scale, kind, rng):
    """Pale asphalt with limestone in its grain: (colour, relief in metres, normal of the grain). Pure given rng."""
    noise = songasfalto._noise
    colour, normal = songalpine._asphalt(shape, scale)
    worn, dust = noise(shape, 2.6*scale[0], rng), noise(shape, .5*scale[0], rng)
    colour = colour*(np.array([1.30, 1.25, 1.17])*(1.+.05*worn+.03*dust)[..., None])
    many = kind == PATCHED
    metres = shape[1]/scale[1]
    cracks = songhalongroad._cracks(shape, scale, int(metres*(1.6 if many else .5)), 3., rng)
    fill, bead = songhalongroad._patches(shape, scale, int(metres*.55) if many else 0, rng)
    colour *= (1.-.22*fill)[..., None]
    tar = np.clip(np.maximum(.8*bead, cracks), 0., 1.)[..., None]
    colour += .55*tar*(np.array([56., 54., 52.])-colour)
    return colour, .0015*tar[..., 0]-.003*fill+.0008*dust, normal


def surface(kind, panels, pitch, lines=True):
    """One TILE of road across all lanes of the atlas: colour and DirectX normal arrays. lines: with its paint. Pure."""
    rng = np.random.default_rng(4063+kind)
    shape, scale = songhalongroad._grid(panels, pitch)
    if kind == BASALT:
        colour, normal = _cobbles(shape, scale, rng)
        relief = np.zeros(shape, "f")
    else:
        colour, relief, normal = _bitumen(shape, scale, kind, rng)
    songbuild.checkpoint()
    across = (np.arange(shape[1])+.5)/scale[1] % pitch-pitch/2.
    tyres = sum(np.exp(-.5*((across-side*.8)/.28)**2) for side in (-1, 1))
    colour = colour*(1.-.08*tyres-.05*np.exp(-.5*(across/.35)**2))[None, :, None]
    flakes = np.clip(.82+.28*songasfalto._noise(shape, 5., rng)+.22*songasfalto._noise(shape, 26., rng)-.18*tyres[None, :], 0., .96)
    # Paint wears off the domed stones first.
    flakes = flakes*(.62 if kind == BASALT else 1.)
    for mask in songhalongroad._paint(shape, scale, panels, pitch) if lines else ():
        colour += (mask*flakes)[..., None]*(np.array(WHITE, "f")-colour)
    v, u = np.gradient(relief, 1./scale[0], 1./scale[1])
    normal = normal-127.5*np.stack((u, v, 0.*u), axis=-1)
    return np.clip(colour, 0., 255.).astype("uint8"), np.clip(normal, 0., 255.).astype("uint8")


@lru_cache(maxsize=6)
@songcache.stored
def material(kind, panels, pitch):
    """KN5 material and images of one surface. Pure."""
    return songhalongroad.finished(NAMES[kind], *surface(kind, panels, pitch), .10 if kind == BASALT else .06)


@lru_cache(maxsize=1)
@songcache.stored
def shoulder():
    """The strip outside the edge line, under pale limestone grit. See songhalongroad.edge. Pure."""
    return songhalongroad.edge("amalfi_shoulder", (1.28, 1.23, 1.15), (152., 138., 114.), 4066)
