"""The parapet of the Amalfi coast road. Run: blender -b -P build_amalfi_rail.py [-- --preview DIR]

A rubble wall with a small round arch in every metre, so that the sea shows through from a low seat, under a coping of
pale limestone. One module is four metres along x with a cut at every metre, because songrails bends it over one-metre
ribs. All of it shares a 2048 x 1024 sheet at 512 pixels per metre: a metre of rubble above a metre of coping stone.
"""
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_halong_rail as rail  # noqa: E402

HEIGHT, COPING, HALF = .80, .13, .19  # of the wall with its coping, of the coping alone, and half the wall's thickness
ARCH, SILL, CROWN = .28, .16, .55     # half width of an opening, its foot and its crown
STEPS = 8


def sheet():
    """The colours of the module, top row first."""
    rubble = rail.photo("stone_wall", 2., 1., (176, 163, 138))
    coping = rail.photo("coral_stone_wall", 2., 1., (206, 196, 172))
    return np.clip(np.concatenate((rubble, coping)), 0., 1.)


def module():
    """The four metres of parapet."""
    m = rail.Mesh()
    top = HEIGHT-COPING

    def face(corners, z):
        """A piece of either wall face from (x, y) corners, counter-clockwise seen from the road at -z."""
        flip = corners if z < 0 else corners[::-1]
        m.quad([(x, y, z) for x, y in flip], [(x+2., .97-y) for x, y in flip])
    turn = np.linspace(np.pi, 0., STEPS+1)
    for x in range(-2, 2):
        c, spring = x+.5, CROWN-ARCH
        arc = [(c+ARCH*np.cos(a), spring+ARCH*np.sin(a)) for a in turn]
        for z in (-HALF, HALF):
            face([(c-ARCH, 0.), (x, 0.), (x, top), (c-ARCH, top)], z)
            face([(x+1., 0.), (c+ARCH, 0.), (c+ARCH, top), (x+1., top)], z)
            face([(c+ARCH, 0.), (c-ARCH, 0.), (c-ARCH, SILL), (c+ARCH, SILL)], z)
            for (a, b), (p, q) in zip(arc, arc[1:]):
                face([(p, q), (a, b), (a, top), (p, top)], z)
        # The opening's own faces: sill, jambs and vault.
        ring = [(c-ARCH, SILL), *arc, (c+ARCH, SILL), (c-ARCH, SILL)]
        run = np.r_[0., np.cumsum(np.hypot(*np.diff(np.array(ring), axis=0).T))]
        for (a, b), (p, q), s, t in zip(ring, ring[1:], run, run[1:]):
            m.quad([(a, b, -HALF), (a, b, HALF), (p, q, HALF), (p, q, -HALF)], [(1.+s, .30), (1.+s, .68), (1.+t, .68), (1.+t, .30)], False)
        # The coping hangs over by five centimetres.
        w = HALF+.05
        outline = [(-HALF, top), (-w, top+.02), (-w, HEIGHT-.03), (-w+.04, HEIGHT), (w-.04, HEIGHT), (w, HEIGHT-.03), (w, top+.02), (HALF, top)]
        rows = np.r_[0., np.cumsum(np.hypot(*np.diff(np.array(outline), axis=0).T))]+1.08
        m.strip(outline, list(rows), x, x+1.)
    return m


def main():
    """The module as a GLB with its sheet, through the exporter of the Ha Long rail."""
    rail.sheet, rail.module, rail.NAME = sheet, module, "amalfi_rail"
    rail.main()


if __name__ == "__main__":
    main()
