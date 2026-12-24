"""One village kit as one CSP library: its paints, three levels of detail and the file its Lua script reads.

A house wears up to thirty paints. Plain colours share one palette sheet. The farthest view uses the palette or a
baked facade, keeping the cost to one draw call per house. Ha Long and Amalfi each have a Kit. songhalongkit adds
the limestone that both use.
"""

from functools import lru_cache
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app.paths import ROOT
from track import kn5, songalpine, songalpinepit, songbuild, songcache, songdesign, songplaces, songstructures

SWATCHES = (16, 8)  # columns, rows
# Pixels of a photo. A repeat spans about two metres, so this is two millimetres each: finer than a driver sees.
PIXELS = 1024


def photo(scan, suffix):
    """A scan's colour or normal map at PIXELS a side: float RGB. Pure."""
    file = Path(ROOT, "assets/textures", scan, f"{scan}_2K-JPG_{suffix}.jpg")
    if not file.is_file():
        raise FileNotFoundError(f"{file} is missing: run tools/get_textures.py")
    return np.asarray(Image.open(file).convert("RGB").resize((PIXELS, PIXELS), Image.Resampling.BOX), "f")


def png(pixels):
    """Pixels as quickly written PNG bytes. Pure."""
    stream = io.BytesIO()
    Image.fromarray(np.clip(pixels, 0., 255.).astype("uint8")).save(stream, "PNG", compress_level=0)
    return stream.getvalue()


@lru_cache(maxsize=None)
@songcache.stored
def normal(scan):
    """The scan's DirectX normal map as DDS. Pure."""
    return songalpine.mipped(png(photo(scan, "NormalDX")))


def tinted(scan, mean):
    """A scan's photo brought to the mean colour (None: its own): float RGB. Pure."""
    pixels = photo(scan, "Color")
    return pixels if mean is None else pixels*(np.array(mean)/pixels.mean(axis=(0, 1)))


@songcache.stored
def coloured(scan, mean):
    """tinted as DDS. Pure."""
    return songalpine.mipped(png(tinted(scan, mean)))


def joined(parts):
    """Several (positions, normals, uv, triangles) as one. Pure."""
    offsets = np.cumsum([0]+[len(p[0]) for p in parts[:-1]])
    return (*(np.concatenate([p[k] for p in parts]) for k in range(3)),
            np.concatenate([p[3]+o for p, o in zip(parts, offsets)]))


class Shop:
    """Collects the materials and images a KN5 uses. kit: whose paints. first: index of the first one in the file."""

    def __init__(self, kit, first=0):
        self.kit, self.first, self.materials, self.images, self.index = kit, first, [], {}, {}

    def add(self, key, material, images):
        """Number a material under key and keep its images."""
        self.index[key] = self.first+len(self.materials)
        self.materials.append(material)
        self.images.update(images)
        return self.index[key]

    def get(self, key):
        """Index of the material for a paint, "palette" or "glow"."""
        if key in self.index:
            return self.index[key]
        world = self.kit.world
        if key in self.kit.surfaces:
            songbuild.checkpoint()
            scan, _, _, specular = self.kit.surfaces[key]
            colour, relief = f"{world}_{key}.dds", f"{world}_{scan.lower()}_nm.dds"
            paint = songalpine._material(f"{world}_{key}", colour)
            paint.shader = "ksPerPixelNM"
            paint.props = [(n, specular if n == "ksSpecular" else v, *rest) for n, v, *rest in paint.props]
            paint.maps.append(("txNormal", 1, relief))
            return self.add(key, paint, {colour: self.kit.colour(key), relief: normal(scan)})
        paint = songalpine._material(f"{world}_{key}", self.kit.sheet)
        if key == "glow":
            paint.props.append(("ksEmissive", 0., (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)))
        return self.add(key, paint, {self.kit.sheet: self.kit.palette()})


class Kit:
    """The models of assets/music/<world>.glb. paint: module with SURFACES and SOLID. glow: colours that light up after dark.
    distances: metres to which the full model and its first copy show, by the start of the role's name; street: the same
    for every other role. homes: roles whose windows songrooms lights."""

    def __init__(self, world, paint, glow, distances, street, homes):
        self.world, self.surfaces, self.solid = world, paint.SURFACES, paint.SOLID
        self.glow, self.reach, self.street, self.homes = glow, distances, street, homes
        self.sheet = f"{world}_palette.png"
        self._models, self._colours, self._pictures = None, {}, {}

    def shop(self, first=0):
        """A Shop for this kit's paints."""
        return Shop(self, first)

    def swatch(self, key):
        """UV of a colour's cell on the palette, with v up as obj_to_kn5 reads it. Pure."""
        k = (list(self.solid)+list(self.surfaces)).index(key)
        return (k % SWATCHES[0]+.5)/SWATCHES[0], -(k//SWATCHES[0]+.5)/SWATCHES[1]

    def palette(self):
        """All plain colours and the mean colour of each photo on one sheet: PNG bytes. Pure."""
        colours = [*self.solid.values(), *(s[2] for s in self.surfaces.values())]
        cells = np.zeros((SWATCHES[1]*SWATCHES[0], 3), "uint8")
        cells[:len(colours)] = colours
        pixels = cells.reshape(SWATCHES[1], SWATCHES[0], 3).repeat(32, 0).repeat(32, 1)
        stream = io.BytesIO()
        Image.fromarray(pixels).save(stream, "PNG")
        return stream.getvalue()

    def models(self):
        """{role: {paint: (positions, normals, uv in metres, triangles)}}, read once. A role ending in lod is the
        distant copy."""
        if self._models is None:
            model, result = songstructures._model(self.world), {}
            for instance in model.instances:
                role, key = model.document["nodes"][instance.node]["name"].rsplit(" ", 1)
                turn, shift = instance.transform[:3, :3], instance.transform[:3, 3]
                for index in instance.primitives:
                    part = model.primitives[index]
                    uv = np.column_stack((part.uvs[:, 0], 1.-part.uvs[:, 1])).astype(float)
                    result.setdefault(role, {})[key] = (part.positions @ turn.T+shift, part.normals @ turn.T, uv,
                                                        np.asarray(part.indices).reshape(-1, 3))
            self._models = result
        return self._models

    @lru_cache(maxsize=None)
    def size(self, role):
        """Lowest and highest corner of a model in its own metres. Pure."""
        p = np.concatenate([part[0] for part in self.models()[role].values()])
        return p.min(axis=0), p.max(axis=0)

    def tinted(self, key):
        """The photo of a SURFACES entry brought to its colour: float RGB. Pure."""
        scan, _, mean, _ = self.surfaces[key]
        return tinted(scan, mean)

    def colour(self, key):
        """A SURFACES entry for the track, as DDS, made once."""
        if key not in self._colours:
            scan, _, mean, _ = self.surfaces[key]
            self._colours[key] = coloured(scan, mean)
        return self._colours[key]

    def picture(self, key):
        """A SURFACES entry for Track Studio, half the track's size, as JPEG, made once."""
        if key not in self._pictures:
            stream = io.BytesIO()
            image = Image.fromarray(np.clip(self.tinted(key), 0., 255.).astype("uint8"))
            image.resize((PIXELS//2, PIXELS//2), Image.Resampling.BOX).save(stream, "JPEG", quality=92)
            self._pictures[key] = stream.getvalue()
        return self._pictures[key]

    def pieces(self, role, shop, *, plain=False):
        """A model as [(material index, positions, normals, uv, triangles)], small colours on the palette.
        plain: the photos as well, for the farthest view."""
        groups = {}
        for key, (p, n, uv, t) in self.models()[role].items():
            if key in self.surfaces and not plain:
                groups[key] = [(p, n, uv/self.surfaces[key][1], t)]
            else:
                groups.setdefault("glow" if key in self.glow else "palette", []).append(
                    (p, n, np.broadcast_to(self.swatch(key), (len(p), 2)), t))
        return [(shop.get(key), *joined(parts)) for key, parts in groups.items()]

    def meshes(self, role, shop, extra):
        """Yield (name with level, pieces) for every level of a role. extra: what library was given. A kit with models of
        another kind extends this."""
        yield role, self.pieces(role, shop)
        yield role+"lod", self.pieces(role+"lod", shop)
        yield role+"far", self.pieces(role+"lod", shop, plain=True)

    def distances(self, role, scale):
        """Metres to which the full model and its first copy show, growing with its scale. None without copies. Pure."""
        near, far = next((d for name, d in self.reach.items() if role.startswith(name)), self.street)
        return [round(near*scale), round(far*scale)]

    def shadowless(self, name):
        """Paints of this model and level that receive light but cast no shadow. Pure."""
        return ()

    def library(self, ext, rows, extra, **scene):
        """Write the models that rows use to ext/map2lap_<world>.kn5, and rows with scene's values for the Lua script.

        rows: [role, x, y, z, side, up, look], as songtown.put makes them. extra: see meshes."""
        shop, root = self.shop(), kn5.Node(1, self.world, 1, matrix=tuple(np.eye(4).ravel()))
        for role in sorted({r[0] for r in rows}):
            songbuild.checkpoint()
            for name, parts in self.meshes(role, shop, extra):
                no_shadow = {shop.index.get(key) for key in self.shadowless(name)}
                for material, p, n, uv, t in parts:
                    # The Lua script finds what glows by this name and lights it after dark.
                    part = "glow" if material == shop.index.get("glow") else material
                    nodes = songalpinepit._mesh(f"nocol_{self.world}_{name}_{part}", material, p, uv, t, n)
                    if material in no_shadow:
                        for node in nodes:
                            node.cast_shadows = 0
                    root.children += nodes
        kn5.write(ext/f"map2lap_{self.world}.kn5", list(shop.images.items()), shop.materials, root)
        data = [r+self.distances(r[0], float(np.linalg.norm(r[4:7]))) for r in rows]
        songplaces.install(ext)
        coast = "map2lap_coast.lua"
        for name in (*songdesign.modules((coast,)), coast):
            (ext/name).write_bytes(Path(__file__).with_name(name).read_bytes())
        (ext/f"map2lap_{self.world}.json").write_text(json.dumps({"rows": data, **scene}, allow_nan=False, separators=(",", ":")))
