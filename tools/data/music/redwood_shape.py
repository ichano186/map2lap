"""The redwood's trunk, shared by its TreeFX trees (build_redwood_trees.py) and the Blender sleeves (build_redwood.py)."""
import numpy as np

HEIGHT = 80.            # The model tree in metres. A placement scales it to 60 to 95 m.
RADIUS = 2.05           # Its trunk above the buttress roots.
SLEEVE = 26.            # A sleeve covers the trunk up to here and ends inside it.


def radius(h):
    """The plain trunk's radius at height h of the model tree, both in metres. Pure."""
    h = np.maximum(np.asarray(h, float), 0.)
    return RADIUS*(np.clip(1.-h/HEIGHT, 0., 1.)**.92*.96+.02)+.45*np.exp(-h/1.5)
