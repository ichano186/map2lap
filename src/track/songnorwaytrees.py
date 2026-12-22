"""Norway's winter trees: birches in the sheltered hollows, dark spruce in the valleys behind the shore.

tools/data/music/build_norway_trees.py paints and packs the three models for CSP's TreeFX."""
from pathlib import Path

import numpy as np

from app.paths import ROOT
from scenery import treefx
from track import songalpine as mountain
from track import songorbit

MODELS = ("norway_spruce", "norway_spruceb", "norway_birch")
PITCH = 9.              # Metres between two places where a tree may stand.
REACH = 420.            # No tree stands farther from the road: from there the snow slopes read without them.
LINE = 210.             # Above this height over the water the wind leaves only snow. The birches end lower than in the Alps.
CLEAR = 3.5             # From the guardrail to the nearest trunk.


def model(name):
    """The TreeFX file of a model. Pure."""
    return Path(ROOT, "assets/music", name+".bin").read_bytes()


def _size(name):
    """Height and width of a model in metres. Pure."""
    return {"norway_spruce": (11.22, 4.87), "norway_spruceb": (6.12, 3.52), "norway_birch": (6.06, 5.66)}[name]


def _placement(name, foot, angle, height, wide):
    """A tree as treefx.write_text reads it. Pure."""
    return {"model": name, "pos": [round(float(v), 2) for v in foot], "angle": float(round(angle) % 360),
            "size": round(height/_size(name)[0], 3), "width": round(wide, 3)}


def trees(plan, verge, weights, seed):
    """Groves on the snow between the shore and the rock. Pure.

    plan: ground, levels and town of songnorway.shape. verge: (pit, left, right, ...). weights: songnorway.layers."""
    x, z, y, clearance = plan["ground"]
    pit, left, right = verge[:3]
    rng = songorbit._random(seed, "norway/trees")
    rims = max(np.linalg.norm((r-pit.deck.centre)[:, [0, 2]], axis=1).max() for r in (left, right))
    u, v = np.arange(x[0]+PITCH, x[-1]-PITCH, PITCH), np.arange(z[0]+PITCH, z[-1]-PITCH, PITCH)
    px, pz = (a.ravel() for a in np.meshgrid(u, v))
    px, pz = px+rng.uniform(-4., 4., len(px)), pz+rng.uniform(-4., 4., len(pz))
    i, j = np.searchsorted(x, px), np.searchsorted(z, pz)
    gap = clearance[j, i]
    near = (gap > rims+CLEAR) & (gap < REACH)
    px, pz, i, j, gap = (a[near] for a in (px, pz, i, j, gap))
    corners = np.stack([y[j+a, i+b] for a in (-1, 0) for b in (-1, 0)])
    foot, step = corners.min(axis=0), np.ptp(corners, axis=0)/max(x[1]-x[0], z[1]-z[0])
    above = foot-plan["levels"][j, i]
    # Woods and open snow alternate over a few hundred metres, with ragged edges.
    grove = mountain._noise(x, z, 170., rng)[j, i]+.35*(mountain._noise(x, z, 38., rng)[j, i]-.5)
    snow = (weights[0]+weights[3])[j, i]
    dense = mountain._smooth((grove-.47)/.22)*mountain._smooth((above-2.5)/4.)*mountain._smooth((LINE-above)/90.)
    dense *= mountain._smooth((.80-step)/.3)*mountain._smooth((snow-.45)/.3)*(1.-.94*plan["town"][j, i])
    # Fewer, but still a wood, towards the end of their reach.
    dense *= 1.-.55*mountain._smooth((gap-160.)/220.)
    stands = np.flatnonzero(rng.random(len(px)) < .80*dense)
    # Spruce fills the inner, lower hollows. The birch is what grows out by the sea and up at the tree line.
    kind = mountain._noise(x, z, 240., rng)[j, i]
    result = []
    for k in stands:
        spruce = kind[k]+.18*rng.normal() > .52+.25*mountain._smooth((above[k]-90.)/90.)
        young = rng.random() < .38
        name = ("norway_spruceb" if young else "norway_spruce") if spruce else "norway_birch"
        low, high = {"norway_spruce": (8., 14.), "norway_spruceb": (3.2, 6.5), "norway_birch": (3.6, 7.4)}[name]
        height = rng.uniform(low, high)*(1.-.35*mountain._smooth((above[k]-60.)/130.))
        result.append(_placement(name, (px[k], foot[k]-.12, pz[k]), rng.uniform(0., 360.), height, rng.uniform(.85, 1.15)))
    return result
