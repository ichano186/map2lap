"""Select independently placeable assemblies in the shared Song GLBs for the two Studio workers."""
import numpy as np


VAULT = {
    "bay": "cliff liner arch trim glow glass sprout pane shoal",
    "portal": "gate cap bolt beacon bud hood foliage face",
    "mount": "fan_case fan_rim fan_light",
    "rotor": "fan_rotor fan_tip",
}


def roles(asset, module, groups):
    """Material groups that belong together at one socket. Pure."""
    if asset == "grandprix_pitlane" and module.startswith("pair"):
        return groups
    if asset == "alpine_gate" and module in ("tower", "beam", "board") or (
            asset in ("alpine_pitlane", "norway_pitlane", "redwood_pitlane", "pitlane") and module == "pair"):
        return groups
    if asset in ("norway", "norway_gate", "redwood_gate", "grandprix_gate"):
        # Objects there are named "<model> <paint>", and many models share a paint.
        return groups
    if asset == "glacier":
        from track import songglacier as ice
        return {"bay": ice.BAY, "portal": ice.MOUTH, "sign": ice.MARKER,
                "mount": ("cowl", "baffle", "grille", "signal"), "rotor": ("fan_rotor", "fan_tip")}.get(module)
    if asset == "lavatube":
        from track import songlavatube as lava
        return {"bay": lava.BAY, "portal": lava.MOUTH}.get(module)
    if asset == "aquarium" and module == "ring":
        return ("rib", "inlay", "guide", "clasp")
    if asset.startswith("vault_") and module in VAULT:
        return [s for s in VAULT[module].split() if s in groups]
    if asset == "jet" and module == "case":
        return groups
    if asset in ("fan", "jet") and module in ("case", "spinner"):
        return [s for s in groups if (s == "rotor") == (module == "spinner")]
    if asset == "wasteland" and module == "derrick":
        return ["pump", "link"]
    return None


def keep(asset, module, node):
    """The Alpine kit has one tower, a repeatable beam and a fixed board at the same origin. Pure."""
    if asset == "alpine_gate" and module in ("tower", "beam", "board"):
        if module == "board":
            # The track name and the six active AC lenses have per-layout finishes.
            return not node.startswith(("Tower", "Span", "Lens", "Lamps", "Sign sign"))
        return node.startswith("Tower" if module == "tower" else "Span")
    if asset == "norway":
        return node.rsplit(" ", 1)[0] == module
    if asset == "grandprix_gate":
        # The Studio layout supplies its title and all six independently switched lens pairs.
        part, finish = node.rsplit(" ", 1)
        return (part.lower().replace(" ", "") == module and not finish.startswith("sign_")
                or module == "startsign" and part == "Lamps")
    if asset in ("norway_gate", "redwood_gate"):
        # The painted name and the six active lenses have per-layout finishes.
        part = "".join(node.lower().split()[:2])
        return not node.endswith(" sign") and (part == module or module == "startsign" and node.startswith("Lamps"))
    if asset == "jet" and module == "case":
        return node == "body"
    if asset == "jet" and module == "rotor":
        return node == "R"
    if asset == "pitlane" and module == "pair":
        from track import songpit
        return not songpit._replaced(asset, node) and not node.startswith(
            (*songpit.PAINT_PARTS, "Bay number", "Section letter"))
    return True


def _clip(vertices, faces, side, limit):
    """Cut roof and facade triangles at the bay boundary, interpolating UVs and normals. Pure."""
    distance = limit-side*vertices[:, 0]
    inside = distance[faces] >= 0
    kept = faces[inside.all(axis=1)]
    points, extra = [], []
    for face in faces[inside.any(axis=1) & ~inside.all(axis=1)]:
        poly = []
        for i, b in enumerate(face):
            a = face[i-1]
            if (distance[a] >= 0) != (distance[b] >= 0):
                t = distance[a]/(distance[a]-distance[b])
                poly.append(len(vertices)+len(points))
                points.append(vertices[a]+t*(vertices[b]-vertices[a]))
            if distance[b] >= 0:
                poly.append(b)
        for i in range(2, len(poly)):
            extra.append([poly[0], poly[i-1], poly[i]])
    if points:
        vertices = np.vstack((vertices, points))
        kept = np.vstack((kept, extra))
    return vertices, kept


def bays(asset, p, uv, faces, normals, module="pair"):
    """Two garages about the origin. Local X runs along the race and Z out from the right edge. Pure."""
    from track.songpit import BAY, GARAGE_END
    if asset == "grandprix_pitlane":
        # Each team owns two consecutive garages, numbered from the entry end of the pit.
        team = int(module[4:] or 0)
        p[:, 0] -= (2*team+1)*BAY-GARAGE_END
    if asset == "pitlane":
        # The neon garage was built on the left. Reflect it and leave the painted apron to Studio.
        p[:, 2] = 10.-p[:, 2]
        normals[:, 2] *= -1
        faces = faces[:, ::-1]
    faces = faces[p[faces, 2].min(axis=1) > 9.]
    data = np.column_stack((p, uv, normals))
    for sign in (-1, 1):
        data, faces = _clip(data, faces, sign, BAY)
    if not len(faces):
        return None
    t = data[faces, :3]
    good = np.linalg.norm(np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0]), axis=1) > 1e-9
    if not good.any():
        return None
    used, indices = np.unique(faces[good], return_inverse=True)
    data = data[used]
    n = data[:, 5:]
    n /= np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True))
    return data[:, :3], data[:, 3:5], indices.reshape(-1, 3), n


def emission(asset, role, material):
    """Linear emission including Blender's strength extension, plus the song kit's lit inserts. Pure."""
    strength = material.get("extensions", {}).get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 1.)
    colour = np.array(material.get("emissiveFactor", [0., 0., 0.]))*strength
    if not colour.any():
        if asset.endswith("_grandstand") and role == "lamp":
            return [1., .7, .42]
        asset = asset.removesuffix("_grandstand")
        if asset == "aquarium":
            return {"guide": [.08, 1.94, 2.26], "clasp": [2.5, .82, .22], "pane": [.19, .37, .44]}.get(role)
        if asset == "overpass":
            from track.songunderpass import PAINT
            return list(PAINT[role])
        if asset in ("glacier", "lavatube") and role == "glass":
            return [1.84, 2.65, 3.2] if asset == "glacier" else [3.4, 1.48, .55]
        if asset == "glacier" and role in ("signal", "fan_tip", "beacon"):
            return [.12, 1.72, 2.45] if role == "beacon" else [1.66, .53, .095]
        if asset in ("halong", "amalfi") and (role in ("window", "shoplight") or role.startswith(("lantern_", "bulb"))):
            return [1., .7, .42]
        if role.endswith("_glass") and asset == "streets":
            return [1.4, .83, .4]
        if asset.startswith("grandprix"):
            from track import songgpkit as kit
            return [kit.SHINE.get(role, 1.5)]*3 if role in kit.SHINE or role == "lamp" else None
        if asset == "touge":
            from track import songtougeside as kit
            if role.startswith("light_"):
                colour, _, _, power = kit.LAMPS[role[6:]]
                return [float(c)*power for c in colour.split(",")]
            if role == "signlit":
                return [1., 1., 1.]
            if role in kit.GLOW:
                return [c/255 for c in kit.GLOW[role]]
        if asset.startswith("redwood"):
            from track import songredwoodside
            if role in songredwoodside.GLOW:
                return list(songredwoodside.GLOW[role][1])
        if role in ("lamp", "window") and asset.startswith("norway"):
            return [1., .7, .42]
        if role in ("lamp", "glass", "beacon") and asset in ("alpine_pitlane", "wasteland", "sodium"):
            return [1., .7, .42]
        if role.endswith(("_glow", "_lit")) or role in ("neon", "glow"):
            return [1., 1., 1.]
        return None
    return colour.tolist()
