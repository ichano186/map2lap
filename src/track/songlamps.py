"""Mount Morocco lanterns and workshop lights. Local Y is up and -Z points out from the wall."""

import numpy as np

from scenery import lamps
from track import (
    songalpine,
    songalpinepit,
    songdesign,
    songlandscape,
    songpit,
    songrails,
    songscenery,
    songstructures,
)


def workshop_config(world):
    """Night sources for the apron and the shorter throw of the interior strip lights. Pure."""
    rio = world == "favelas"
    # The outer lamp sits 2.5 m from the car stop and has to reach the next bay 9.6 m away.
    apron = lamps.config([world+"_apron_glass"], include=False, colour="1, 0.9, 0.74" if rio else "1, 0.72, 0.4",
                         range_m=17, spot=166, intensity=5, glass=10, specular=.6)
    shop = lamps.config([world+"_shop_glass"], include=False, colour="0.84, 0.94, 1" if rio else "1, 0.79, 0.54",
                        range_m=8, spot=135, intensity=1.6 if rio else 4, glass=6, specular=.4)
    grid = lamps.config([world+"_grid_glass"], include=False, colour="1, 0.83, 0.59" if rio else "1, 0.67, 0.34",
                        range_m=23, spot=156, intensity=3.6, glass=7, specular=.5)
    arch = lamps.config([world+"_arch_glass"], include=False, colour="1, 0.86, 0.69" if rio else "1, 0.74, 0.43",
                        range_m=29, spot=150, intensity=4, glass=9, specular=.6)
    # The spotlights graze the timber at a shallow angle. Backlight the artwork
    # independently of the six AC-controlled signal lenses.
    return apron+shop+grid+arch+f"""
[MATERIAL_ADJUSTMENT_...]
MATERIALS = {world}_start, {world}_finish
KEY_0 = ksEmissive
VALUE_0 = 0.79, 0.72, 0.58, 1
VALUE_0_OFF = 0, 0, 0
CONDITION = NIGHT_SMOOTH
"""


# Four lanterns wash the gate piers. The overhead pair reaches the centre of a six-lane boulevard.
GATES = lamps.config(["morocco_brazier"], include=False, colour="1, 0.39, 0.095",
                     range_m=18, spot=234, intensity=7, glass=11)


def bays(pit):
    """Shared poses for the twenty porticos and their fittings on the banked apron. Pure."""
    for station in songpit.BAY*(np.arange(20)-9.5):
        edge, right, up, forward = pit.axes(station)
        yield edge+18.95*right, np.stack((forward, up, right))


def _glass(name):
    """Diffuse in daylight. At night CSP sets the emission together with the light source. Pure."""
    return songscenery._light_material(name, (0., 0., 0.), lit=True)


def _fixture(name, role, poses, metal, glass):
    """Transform the Blender fitting and its separate light-emitting insert together."""
    nodes = []
    for suffix, material in (("", metal), ("_glass", glass)):
        v, f = songstructures._parts("streets")[role+suffix]
        points = np.stack([origin+v["pos"]@frame for origin, frame in poses])
        batch = songlandscape.instances(name+suffix, material, points, v["uv"], f)
        for node in batch:
            node.cast_shadows = int(not suffix)
        nodes.extend(batch)
    return nodes


def _grid(pit, world, metal, glass):
    """Twin arms on the divider and on both tapered outer rails, clear of the timing pier."""
    poses = []
    # Every second or third bay keeps light across the grid, with the arch itself
    # between stations 0 and 34. Continue 23 and 46 m into each 63.6 m pit taper.
    for distance in (-142., -119., -92., -69., -46., -23., 0., 34., 63., 92., 119., 142.):
        edge, right, up, forward = pit.axes(distance)
        if abs(distance) < songpit.GARAGE_END:
            origin = edge+songalpinepit.PIT_WALL*right+.909*up
        else:
            d = pit.station(distance)
            extra = np.interp(d, pit.deck.distance, pit.width(pit.deck.distance))
            origin = edge+(extra+songscenery.SHOULDER_WIDTH-songrails.INSET)*right
        poses.append((origin, np.stack((forward, up, right))))
    # Only the streets kit has fittings with a separate lens. On an unlit road
    # the pit divider still gets the same grid lights as a village with its own lamp.
    asset, role = songdesign.WORLDS[world].get("lamp", "streets:medina_post").split(":")
    role = role if asset == "streets" else "medina_post"
    return _fixture(world+"_grid_post", role, poses, metal, glass)


def workshop(pit, world, first):
    """Follow the fascia and the real ceiling lenses (Rio) or central cedar beam (Morocco)."""
    paint = [songalpine._material(world+"_fittings", songrails.SHEET),
             _glass(world+"_apron_glass"), _glass(world+"_shop_glass"), _glass(world+"_grid_glass")]
    poses, faces = [], []
    rio = world == "favelas"
    # The workshop sign fills the centre of the Rio lintel. Mount on its outside pier,
    # away from the copy. In Morocco the cedar under the tile frieze is clear.
    # In Ha Long the lamp hangs under the eaves, in Amalfi over the arch, beside the painted sign.
    mount = np.array({"favelas": [4.32, 4.12, -3.60], "halong": [3.1, 3.62, -3.66], "amalfi": [3.1, 4.05, -3.72]}.get(world, [0., 4.39, -3.50]))
    # Below the four recessed lenses of beco.garage, or flush with the 4.16 m beam in medina.garage.
    if world == "halong":
        # Flush with the middle roof beam of halong_houses.garage.
        pads, w, d = [(0., 3.915, -.4)], .07, 1.13
    elif world == "amalfi":
        # Under the crown of the vault in amalfi_houses.garage.
        pads, w, d = [(0., 3.98, -.4)], .07, 1.13
    elif rio:
        pads = [(x, 3.888, z) for x in (-2.353, 2.353) for z in (-1.61, 1.84)]
        w, d = .91, .104
    else:
        pads = [(0., 4.144, -.15)]
        w, d = .102, 1.13
    panel = np.array([[-w, 0, -d], [w, 0, -d], [w, 0, d], [-w, 0, d]])
    for origin, frame in bays(pit):
        poses.append((origin+mount@frame, frame))
        faces.extend(origin+(pad+panel)@frame for pad in pads)
    nodes = _fixture(world+"_apron", "work", poses, first, first+1)
    nodes += _grid(pit, world, first, first+3)
    nodes += songlandscape.instances(world+"_shop_glass", first+2, np.stack(faces), np.zeros((4, 2)),
                                     np.array([[0, 1, 2], [0, 2, 3]]))
    return paint, nodes


def gates(portals, materials, first=0, *, timing=False, world="morocco"):
    """Brass sconces on both faces and downlights over the roadway. Frames are rigid, spans are in metres."""
    if not portals:
        return []
    slots = {m.name: first+i for i, m in enumerate(materials)}
    metal = world+"_lantern_frame"
    finishes = [songalpine._material(metal, songrails.SHEET), _glass(world+"_arch_glass")]
    if world == "morocco":
        finishes.append(_glass("morocco_brazier"))
    for paint in finishes:
        if paint.name not in slots:
            slots[paint.name] = first+len(materials)
            materials.append(paint)
    torches, top = [], []
    for centre, frame, span in portals:
        # Attach to the actual sebka panel or the front of the tapered bastion. Only
        # the bastion spacing stretches on a wide road, never the light itself.
        height, depth = (5.76, 1.225) if timing else (4.87, 2.46)
        if world == "morocco":
            for face in (-1, 1):
                basis = frame*np.array([[-face], [1], [-face]])
                for side in (-1, 1):
                    torches.append((centre+[side*span, height, face*depth]@frame, basis))
        # Two fittings above the timing board (well clear of the six start lenses).
        # The taller town gate has a cornice on either side of the arch.
        for side in (-1, 1):
            if timing:
                z = -1.01 if world == "morocco" else -1.10
                top.append((centre+[side*.38*span, 8.405, z]@frame, frame))
            else:
                for face in (-1, 1):
                    basis = frame*np.array([[-face], [1], [-face]])
                    top.append((centre+[side*.35*span, 16.65, face*1.86]@frame, basis))
    nodes = _fixture(world+"_downlight", "work", top, slots[metal], slots[world+"_arch_glass"])
    if torches:
        nodes += _fixture("morocco_sconce", "sconce", torches, slots[metal], slots["morocco_brazier"])
    return nodes
