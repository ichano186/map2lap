"""The redwood's trunk, shared by its TreeFX trees (build_redwood_trees.py) and the Blender sleeves (build_redwood.py)."""
import numpy as np

HEIGHT = 80.            # The model tree in metres. A placement scales it to 60 to 95 m.
RADIUS = 2.05           # Its trunk above the buttress roots.
# A sleeve covers the trunk up to here and ends inside it. The limbs begin at 22 to 37 m, so their needles hide its edge;
# at 26 m it lay bare on most trees, and the bark changed its colour along a sharp line.
SLEEVE = 48.
# The tree that the road runs through: its height over the road and its girth against a placed model tree's
# (songredwood.ARCH_TREE, .ARCH_GIRTH), and the height at which its Blender trunk ends inside redwood_crown's.
ARCH_TREE, ARCH_GIRTH, ARCH_JOIN = 95., 1.34, 46.


def radius(h):
    """The plain trunk's radius at height h of the model tree, both in metres. Pure."""
    h = np.maximum(np.asarray(h, float), 0.)
    return RADIUS*(np.clip(1.-h/HEIGHT, 0., 1.)**.92*.96+.02)+.45*np.exp(-h/1.5)


def bored(h):
    """The radius of the trunk that the road runs through, h metres over the road. Pure.

    The opening is 15 m wide, so the trunk is 20 m thick at its foot. It keeps four fifths of that 34 m up, as old giants
    do; narrowed to a usual redwood's trunk right above the opening it looked like a vase."""
    return 10.2*np.clip(1.-np.asarray(h, float)/ARCH_TREE, 0., 1.)**.45
