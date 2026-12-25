"""Static Library views of the Blender kits used by song tracks. No models are installed in the Library."""
from collections import defaultdict
from functools import lru_cache
import hashlib
import io
import json
from pathlib import Path
import re

import numpy as np
from PIL import Image

from app import assetsync, builtinobjects, modeldata, objectlibrary, paths, version
from track import songdesign

MUSIC = Path(paths.ROOT, "assets/music")

# Single assemblies. Kits below use their material role as the module boundary.
EQUIPMENT = {
    "grandstand": "grandstand", "pitlane": "pit lane", "pitwall": "pit wall", "alien": "alien pit crew",
    "rail_panel": "guardrail panel", "rail_twin": "twin guardrail", "lamp": "lamp", "lamp_twin": "twin lamp",
    "lamp_wing": "wing lamp", "sodium": "street lamp", "fan": "tunnel fan", "jet": "jet fan",
    "portal": "portal", "tunnel": "tunnel section", "tunnel_lit": "lit tunnel section",
}
WORLDS = {asset: world["name"] for world in songdesign.WORLDS.values() for asset in world.get("library", ())}
WORLDS["streets"] = "Track"
# In these kits the node is named "<assembly> <paint>". The same paint
# can cover windows, roofs or decking in dozens of different buildings.
# The City kits have one node per building.
PAINTED = {"shophouses", "tenements", "towers", "overhead", "halong", "amalfi", "norway", "redwood", "redwood_life", "redwood_elk", "touge", "grandprix", "grandprix_pitwall", "grandprix_pitstand"}
SINGLE = {**{name+"_grandstand": "grandstand" for name in ("beco", "medina", "amalfi", "halong", "norway", "redwood", "touge")},
          "grandprix_pitlane": "pit lane", "halong_buffalograze": "buffalo grazing", "halong_buffalolie": "buffalo resting",
          "halong_buffalostand": "buffalo standing", "norway_pitlane": "pit lane",
          "norway_pitstand": "pit stand", "norway_pitwall": "pit wall",
          "redwood_pitlane": "pit lane", "redwood_pitstand": "pit stand", "redwood_pitwall": "pit wall"}
# The Alpine trees lie beside the kits. Each is made from a scan of Poly Haven (build_alpine_trees.py).
ALPINE_TREES = "../alpine-trees/"
SCANS = {"alpine_fir": ("fir A", "fir_tree_01"), "alpine_firb": ("fir B", "fir_tree_01"),
         "alpine_spruce": ("spruce A", "fir_sapling_medium"), "alpine_spruceb": ("spruce B", "fir_sapling_medium"),
         "alpine_maple": ("maple", "jacaranda_tree"), "alpine_ash": ("ash", "tree_small_02")}
KIT_LABELS = {
    "shophouses": {"noodles": "noodle shop", "radio": "radio shop", "video": "video shop"},
    "tenements": {"flats": "apartment house", "garage": "apartment house with garage", "laundry": "apartment house with laundry",
                  "records": "apartment house with record shop"},
    "towers": {"court": "court tower", "exchange": "exchange tower", "relay": "relay tower", "twins": "twin towers"},
    "overhead": {"bundle": "cable bundle", "crossing": "cable crossing", "express": "express footbridge", "market": "market footbridge"},
    "grandprix": {"rail": "guardrail", "raillong": "long guardrail", "fence": "catch fence", "fencelong": "long catch fence",
                  "b": "braking board", "c": "corner", "ad": "advertising board", "marshal": "marshal post",
                  "wallad": "sponsor wall", "tyreslong": "long tyre barrier", "walllong": "long wall"},
    "grandprix_pitstand": {"Stand": "pit stand"}, "grandprix_pitwall": {"Wall": "pit wall"},
    "touge": {"tofu": "tofu shop", "drinks": "vending machines", "gatepost": "gate post", "gatespan": "gate beam",
              "rail": "guardrail", "raillong": "long guardrail", "frame": "framed cutting", "framelong": "long framed cutting",
              "wall": "retaining wall", "walllong": "long retaining wall", "left": "left chevron", "right": "right chevron",
              "station": "service station", "pole": "lamp", "limit": "speed limit", "pass": "pass sign", "rest": "rest sign"},
    "redwood": {"arch": "tree arch A", "archb": "tree arch B", "barrier": "timber barrier",
                "rail": "guardrail", "raillong": "long guardrail", "stump": "stump A"},
    "redwood_life": {"spanstone": "stone span", "cover": "covered bridge", "bent": "trestle",
                     "giant": "giant statue", "fire": "campfire", "signcamp": "camp sign", "neon": "neon sign",
                     "signelk": "elk sign", "signpond": "pond sign", "signburn": "burn sign", "signgifts": "gift shop sign"},
    "redwood_elk": {"elkgraze": "elk grazing", "elkstand": "elk standing", "elklie": "elk resting",
                    "bullgraze": "elk bull grazing", "bullstand": "elk bull standing"},
    "norway": {"ship": "coastal steamer", "rowboat": "rowboat", "rail": "guardrail", "raillong": "long guardrail",
               "lamppost": "lamp", "signharbour": "harbour sign", "signnorth": "north sign", "signlight": "lighthouse sign",
               "signisland": "island sign", "rack": "drying rack", "buoy": "buoy"},
    "amalfi": {"gozzo": "boat gozzo", "runabout": "boat runabout", "yacht": "yacht", "macera": "terrace wall",
               "tunnellamp": "tunnel lamp", "timing": "timing tower", "ape": "Ape van", "cinquecento": "Cinquecento"},
    "halong": {"tube": "house", "merchant": "merchant house", "stilt": "stilt house", "float": "floating house",
               "junk": "boat junk", "sampan": "boat sampan", "trawler": "boat trawler", "basket": "basket boat",
               "tunnellamp": "tunnel lamp", "fieldhut": "field hut", "timing": "timing tower"},
}
LABELS = {
    "pitlane": "pit lane", "pitstand": "pit stand", "pitwall": "pit wall", "boulderflat": "flat boulder",
    "cowgraze": "cow grazing", "cowlie": "cow resting", "cowstand": "cow standing", "sheepgraze": "sheep grazing",
    "carrier": "freighter", "cradle": "shipyard", "wheel": "orbital wheel", "casa": "house", "loja": "shop",
    "laje": "tower block", "morro": "hillside house", "adobe": "adobe house", "moto": "motorcycle",
    "rio_post": "Favelas lamp", "medina_post": "Morocco lamp", "sconce": "wall lamp", "work": "work lamp",
    "turnleft": "left chevron", "turnright": "right chevron", "racegate": "race gate", "bab": "city gate",
    "kasbah": "kasbah", "rugs": "rugs stall", "spices": "spice stall", "ceramics": "ceramics stall",
    "produce": "produce stall", "pole": "utility pole", "pots": "potted plants", "steps": "stairs",
}
TAGS = {"farmhouse": "Bauernhaus Bauernhäuser Bauernhof", "barn": "Scheune", "church": "Kirche Kirchen", "chapel": "Kapelle",
        "tractor": "Traktor Traktoren", "fence": "Zaun Zäune", "cow": "Kuh Kühe", "sheep": "Schaf", "house": "Haus Häuser",
        "tower": "Turm Türme", "stall": "Marktstand Marktstände", "balcony": "Balkon Balkone",
        "freighter": "spaceship Raumschiff Raumschiffe", "asteroid": "Asteroiden", "lamp": "Lampe Lampen Licht",
        "grandstand": "Tribüne Tribünen", "guardrail": "Leitplanke Leitplanken", "pit": "Boxengasse Boxenanlage Boxenanlagen",
        "plant": "Pflanzen", "rock": "Felsen", "building": "Gebäude", "boat": "Boot Boote",
        "buffalo": "Büffel Wasserbüffel", "bamboo": "Bambus", "gate": "gate Tor Starttor Zieltor",
        "elk": "Wapiti Hirsch Hirsche", "fern": "Farn", "tent": "Zelt Zelte", "giant tree": "Mammutbaum Mammutbäume"}
BUILDINGS = {"barn", "beehouse", "chapel", "church", "farmhouse", "hut", "inn", "garage", "grandstand",
             "pitlane", "kasbah", "mosque", "tower", "kiosk", "lodge", "market", "hall", "longhouse",
             "roundhouse", "granary", "station", "pergola", "bab", "racegate"}
PLANTS = set("agave aloe bamboo banana banyan bloom broom cactus canopy fan fern ferns flame flowers frond ginger "
             "grass grove heliconia kapok kelp leaves monstera moss mushrooms oleander orchid palm raintree "
             "rosette seagrass thicket treefern vine pine cypress olive macchia pear".split())


def _category(asset, role):
    """Editor category of a song assembly or material role. Pure."""
    base = re.sub(r'_?\d+$', '', role)
    if asset in ("shophouses", "tenements", "towers"):
        return "building"
    if asset == "overhead":
        return "prop"  # A footbridge named after its market hangs over the road and needs no foundation.
    if asset == "touge" and base in ("tofu", "shrine", "torii"):
        return "building"
    if asset == "redwood_life" and base in ("shop", "canopy", "diner", "station"):
        return "building"
    if asset == "redwood" and base != "barrier" and not base.startswith("rail"):
        return "plant"
    if asset == "redwood_life" and (base.startswith("snag") or base == "reeds"):
        return "plant"
    if asset.endswith("_pitlane") or base in BUILDINGS or asset == "favelas" and base != "balcony":
        return "building"
    if asset != "fan" and (base in PLANTS or base.startswith("kapok_")):
        return "plant"
    if base in ("arnica", "bells", "daisies"):
        return "flower"
    if asset.startswith("orbit/rock") or base in ("basalt", "scoria", "boulder", "boulders", "boulderflat", "rock", "serac", "geode", "asteroid"):
        return "rock"
    return "prop"


def _kits():
    """Source names, worlds and complete-object labels. A blank label denotes a modular kit. Pure."""
    for name in sorted(p.stem for p in MUSIC.glob("alpine_*.glb")):
        role = name.removeprefix("alpine_")
        yield name, "Alpine", LABELS.get(role, role)
    for name, (title, _scan) in SCANS.items():
        yield ALPINE_TREES+name, "Alpine", title
    for name, title in EQUIPMENT.items():
        yield name, "Track", title
    for name in ("station", "monolith", "rock1", "rock2", "rock3"):
        yield "orbit/"+name, "Space", name.replace("rock", "asteroid ")
    for name, world in WORLDS.items():
        if name.endswith(".bin"):
            label = {"norway_spruceb.bin": "young spruce", "atlas_date.bin": "date palm A", "atlas_dateb.bin": "date palm B",
                     "rio_banana.bin": "banana plant", "rio_embauba.bin": "embauba tree", "rio_jucara.bin": "jucara palm"}.get(name, Path(name).stem.partition("_")[2].replace("_", " "))
            if re.fullmatch(r"redwood_[a-d]\.bin", name):
                label = "giant tree "+label.upper()
            yield name, world, label
        else:
            yield name, world, SINGLE.get(name, "")
    for name in ("barriers", "runoff"):
        yield name, "", ""


def assembly(node):
    """The object carrying a paint, without its material name. Pure."""
    return node.rsplit(" ", 1)[0]


def _modules(asset, model):
    """Name and material roles of each high-detail object. Keep glass and glow with their supports. Pure."""
    groups = defaultdict(list)
    if _gate_kit(asset):
        for gate in ("Start", "Finish"):
            yield gate.lower(), list(dict.fromkeys(model.materials[model.primitives[p].material]["name"]
                for i in model.instances if _gate_node(model.document["nodes"][i.node]["name"], gate.lower())
                for p in i.primitives))
        return
    if asset in PAINTED:
        for instance in model.instances:
            key = assembly(model.document["nodes"][instance.node]["name"])
            if key.endswith(("lod", "far")):
                continue
            for index in instance.primitives:
                role = model.materials[model.primitives[index].material]["name"]
                if role not in groups[key]:
                    groups[key].append(role)
        yield from groups.items()
        return
    for mat in model.materials:
        role = mat["name"]
        if role.endswith("lod") or asset == "halong_karst" and role.endswith("far"):
            continue
        base = re.sub(r"_(glow|glass|lit|water|face)$", "", role)
        groups[base].append(role)
    yield from groups.items()
    if asset == "medina":
        for i in range(4):
            yield f"tower{i}", ["kasbah"]
    if asset == "favelas":
        # These three street houses have a second-floor balcony without hanging laundry.
        for i in (1, 4, 7):
            yield f"balcony{i}", [f"casa{i}"]


def _label(asset, world, role):
    """World, object title and category for a material group. Pure."""
    if not world:
        world, role = role.split("_", 1)
        world = world.title()
    key, number = re.fullmatch(r"(.+?)(\d*)", role).groups()
    key = key.rstrip("_")
    label = KIT_LABELS.get(asset, {}).get(key, LABELS.get(key, key.replace("_", " ")))
    if asset == "medina" and key not in BUILDINGS and key not in LABELS and key not in ("lantern", "boat", "waystone", "aloe", "shingle", "adobe"):
        label = "house "+key.title()
    category = "building" if label.startswith("house ") else _category(asset, role)
    if _gate_kit(asset):
        return world, label+" gate", "prop"
    if asset in ("redwood", "redwood_life"):
        for role, name in (("fallen", "fallen tree"), ("sawn", "sawn log"), ("stump", "stump"),
                           ("trunk", "trunk"), ("snag", "snag"), ("tent", "tent")):
            if key.startswith(role):
                return world, name+" "+(key[len(role):].upper() or "A"), category
    if asset == "touge":
        for prefix, kind in (("house", "building"), ("coupe", "prop"), ("crowd", "prop")):
            if key.startswith(prefix):
                return world, prefix+" "+key[-1].upper(), kind
    if asset == "norway":
        for prefix, title, kind in (("cottage", "house", "building"), ("rorbu", "fishing cabin", "building"),
                                    ("sjark", "boat", "prop"), ("car", "car", "prop"), ("bank", "snow bank", "prop")):
            if key.startswith(prefix):
                return world, title+" "+key[len(prefix):].upper(), kind
        if key in ("villa", "warehouse", "lighthouse"):
            category = "building"
    if asset in PAINTED and key in ("tube", "merchant", "stilt", "float", "pagoda", "temple", "fieldhut", "timing",
                                    "casa", "hotel"):
        category = "building"
    if asset == "streets" and key in songdesign.DAYLIGHT:
        return key.title(), "guardrail", "prop"
    if asset in ("halong_rail", "amalfi_rail"):
        return world, "guardrail", "prop"
    if asset == "halong_karst":
        return world, "limestone "+label, "rock"
    if asset == "barriers":
        label += " barrier"
    if number:
        label += " "+str(int(number)+(asset in ("favelas", "medina")))
    return world, label, category


@lru_cache(maxsize=2)
def _source(asset):
    """Read the immutable source kit and index instances by material for selection."""
    model = modeldata.load((MUSIC / (asset+".glb")).read_bytes())
    groups = defaultdict(list)
    for instance in model.instances:
        for index in instance.primitives:
            part = model.primitives[index]
            groups[model.materials[part.material]["name"]].append((instance, part))
    return model, groups


def _balcony(p, faces):
    """Select the slab, tiled lip and rail from a Rio facade in build_favelas.balcony. Pure."""
    # The lip projects 1.18 m. Windows and sills stop short of the middle of
    # the slab. Start below the rail top (1.145 m), then follow shared corners
    # to retain the back faces and any planters, even across UV seams.
    front, foot = p[:, 2].min(), p[:, 1].min()
    tri = p[faces]
    chosen = (tri[:, :, 2].min(1) < front+.6) & (tri[:, :, 1].max(1) < foot+1.15)
    corners = np.unique(p, axis=0, return_inverse=True)[1].ravel()[faces]
    while True:
        connected = np.isin(corners, corners[chosen]).any(axis=1)
        if np.array_equal(connected, chosen):
            return faces[chosen]
        chosen = connected


def _gate_kit(asset):
    """Song workshop responsible for the nominal span and board of a complete gate. Pure."""
    if asset == "grandprix_gate":
        from track import songgppit
        return songgppit
    if asset == "norway_gate":
        from track import songnorwaypit
        return songnorwaypit
    if asset == "redwood_gate":
        from track import songredwoodpit
        return songredwoodpit
    return None


def _gate_node(node, key):
    """Keep the start lights on the start gantry and the finish posts on the other one. Pure."""
    return node.lower().startswith(key+" ") or key == "start" and node.startswith(("Lens", "Lamps"))


def _geometry(asset, key, group, model):
    """One indexed primitive per material, with all component transforms in metres. Pure."""
    points, normals, coords, triangles, offset = [], [], [], [], 0
    gate = _gate_kit(asset) if key in ("start", "finish") else None
    for instance, part in group:
        node = model.document["nodes"][instance.node]["name"]
        if gate and not _gate_node(node, key):
            continue
        if asset in PAINTED and key and assembly(node) != key:
            continue
        if asset == "medina" and key.startswith("tower"):
            if node != "Battered corner tower"+(f".00{key[-1]}" if key[-1] != "0" else ""):
                continue
        balcony = asset == "favelas" and key.startswith("balcony")
        if balcony and not node.startswith("Piso 2 | fachada"):
            continue
        axis = instance.transform[:3, :3]
        p = part.positions @ axis.T + instance.transform[:3, 3]
        n = part.normals @ np.linalg.inv(axis)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        uv, faces = part.uvs, part.indices
        if balcony:
            used, inverse = np.unique(_balcony(p, faces).ravel(), return_inverse=True)
            p, n, uv, faces = p[used], n[used], uv[used], inverse.reshape(-1, 3)
        if np.linalg.det(axis) < 0:
            faces = faces[:, ::-1]
        # The kit supplies one post at the origin. Studio fits each one separately
        # to its road. A standalone Library gate uses both ends of the native beam.
        shifts = (-gate.NOMINAL/2, gate.NOMINAL/2) if gate and node.split()[1:2] == ["Leg"] else (0.,)
        for shift in shifts:
            points.append(p + [shift, 0., 0.] if shift else p)
            normals.append(n)
            coords.append(uv)
            triangles.append(faces.astype(np.uint32)+offset)
            offset += len(p)
    return tuple(np.concatenate(values) for values in (points, coords, triangles, normals))


@lru_cache(maxsize=12)
def _sheet(asset, index):
    """A kit's shared base-colour sheet, limited to the native model texture resolution."""
    from app import modelmesh
    raw = _source(asset)[0].images[index]
    with Image.open(io.BytesIO(raw)) as im:
        # A tiny prop can refer to an entire kit atlas. Use the same compact
        # colour sheet for all roles so the bank can store its DDS only once.
        if max(im.size) <= modelmesh.MAX_SIDE and (im.format == "JPEG" or "A" in im.getbands()):
            return raw
        im.thumbnail((modelmesh.MAX_SIDE,)*2)
        out = io.BytesIO()
        if 'A' in im.getbands():
            im.save(out, "PNG", compress_level=1)
        else:
            im.convert("RGB").save(out, "JPEG", quality=94)
        return out.getvalue()


def _norway(role):
    """(photo or None, metres per repeat, RGB) of a paint of the Norway kits, None for one of the Alpine workshops. Pure."""
    from track import songnorwaykit as kit
    if role in kit.SURFACES:
        return kit.photo(role), *kit.SURFACES[role][1:3]
    paint = kit.SOLID.get(role) or kit.GLOW.get(role, (None,))[0]
    return paint and (None, 1., paint)


@lru_cache(maxsize=None)
def _redwood(role):
    """Song bark, wood stain, end grain and animal coats, including the artist's tint. Pure."""
    from track import songredwoodside as kit
    if role in kit.SURFACES or role in kit.ELK or role == "rings":
        _, pictures = kit.finish(role)
        return next(iter(pictures.values())), kit.SURFACES[role][1] if role in kit.SURFACES else 1., None
    paint = kit.SOLID.get(role) or kit.GLOW.get(role, (None,))[0]
    return paint and (None, 1., paint)


@lru_cache(maxsize=None)
def _touge(role):
    """The pass uses one sign atlas, tinted scans and independent lamp diffusers. Pure."""
    from track import songtougeside as kit
    if role in kit.SURFACES:
        return next(iter(kit.finish(role)[1].values())), kit.SURFACES[role][1], None
    if role in ("sign", "signlit"):
        return (MUSIC / kit.SHEET).read_bytes(), 1., None
    if role.startswith("light_"):
        colour = kit.LAMPS[role[6:]][0]
        return None, 1., [round(255*float(c)) for c in colour.split(",")]
    return None, 1., kit.PAINT.get(role) or kit.GLOW[role]


def board(world, key):
    """The sign on the Library gate. Use the same pixels as the catalogue regardless of the local font renderer. Pure."""
    return MUSIC / "objects" / f"{world}_{key}.jpg"


@lru_cache(maxsize=None)
def _grandprix_sheet(role):
    """The race kit's diffuse map in a GLB image format, shared across all its models."""
    from track import songgpkit as kit, songkit
    if role == "palette":
        return songkit.png(np.asarray(kit.palette()))
    if role == "lens":
        return songkit.png(np.full((4, 4, 3), (64, 8, 8)))
    if role in ("sign_start", "sign_finish"):
        return board("grandprix", role[5:]).read_bytes()
    material, images = kit.finish(role)
    raw = images[material.maps[0][2]]
    if not raw.startswith(b"DDS "):
        return raw
    with Image.open(io.BytesIO(raw)) as image:
        stream = io.BytesIO()
        image.save(stream, "PNG", compress_level=1)
        return stream.getvalue()


def _grandprix(role, uv, images):
    """Translate the Song finish into glTF UVs with V downwards. Keep the sky shade baked into each vertex."""
    from track import songgpkit as kit
    slot, coords = kit.finish_uv(role, uv*[1., -1.]+[0., 1.])
    sheet = _grandprix_sheet("palette" if slot in ("paint", "metal") else slot)
    texture = dict(index=images.setdefault(sheet, len(images)))
    pbr = dict(baseColorTexture=texture, metallicFactor=float(slot == "metal"))
    paint = dict(name=role, doubleSided=True, pbrMetallicRoughness=pbr)
    if role in kit.CLEAR:
        paint["alphaMode"] = "BLEND"
    if role in kit.SHINE or role == "lamp":
        # Core glTF limits the factor to one. The Studio exporter adds the Song lamp strength separately.
        paint.update(emissiveFactor=[min(1., kit.SHINE.get(role, 1.))]*3, emissiveTexture=texture)
    return paint, coords*[1., -1.]+[0., 1.]


def _stand_paint(asset, role):
    """RGB of what every design's grandstand has beside the paints of its kit: the glass of the lamps, and the board without a
    title in the colour of the design's gates. Pure."""
    if role == "lamp":
        return 255, 226, 176
    colour = songdesign.CATALOG["gates"][asset.removesuffix("_grandstand")]["colour"]
    return tuple(int(colour[k:k+2], 16) for k in (1, 3, 5))


def _paint(asset, role, material, uv, images):
    """Resolve the same colour sheets as the track, including external Alpine photos and coats."""
    if asset.startswith("grandprix"):
        return _grandprix(role, uv, images)
    pbr = dict(material.get("pbrMetallicRoughness", {}))
    picture = None
    recipe = {"norway": _norway, "redwood": _redwood, "touge": _touge}.get(asset.partition("_")[0])
    if SINGLE.get(asset) == "grandstand" and role in ("banner", "lamp"):
        def recipe(role):
            return None, 1., _stand_paint(asset, role)
    own = recipe(role) if recipe else None
    if own:
        picture, size, colour = own
        if picture:
            uv = (uv - [0., 1.])/size
        else:
            pbr["baseColorFactor"] = [*((np.array(colour)/255)**2.2).tolist(), 1.]
    elif asset.startswith(("alpine_", "norway", "redwood")):
        from track import songalpinepit as alpine
        if role in alpine.SURFACES:
            picture = alpine._photo(role)[0][1]
            uv = (uv - [0., 1.])/alpine.SURFACES[role][1]
        elif role == "cow":
            coat = "fleck" if asset.startswith("alpine_cow") else "wool"
            picture = (MUSIC / f"{asset}_{coat}.jpg").read_bytes()
        elif role in alpine.SOLID:
            pbr["baseColorFactor"] = [*((np.array(alpine.SOLID[role])/255)**2.2).tolist(), 1.]
    elif asset.removesuffix("_grandstand") in ("halong", "amalfi"):
        from track import songamalfi, songhalongkit
        kit = songhalongkit.KIT if asset.startswith("halong") else songamalfi.KIT
        if role in kit.surfaces:
            picture = kit.picture(role)
            uv = (uv - [0., 1.])/kit.surfaces[role][1]
        else:
            pbr["baseColorFactor"] = [*((np.array(kit.solid[role])/255)**2.2).tolist(), 1.]
    elif asset == "medina_grandstand" and role == "grandstand":
        # Morocco's stand is painted with the shared sheet of the medina's houses.
        picture = _sheet("medina", 0)
        pbr.pop("baseColorFactor", None)
    elif asset.startswith("halong_buffalo"):
        picture = (MUSIC / f"{asset}.jpg").read_bytes()
    elif texture := pbr.get("baseColorTexture"):
        picture = _sheet(asset, _source(asset)[0].document["textures"][texture["index"]]["source"])
    if picture:
        if asset.startswith(("alpine_", "halong", "amalfi", "norway", "redwood", "touge")):
            pbr.pop("baseColorFactor", None)
        pbr["baseColorTexture"] = {"index": images.setdefault(picture, len(images))}
    paint = {k: v for k, v in material.items() if k not in ("normalTexture", "emissiveTexture")}
    # The song shaders cut leaves and reef cards out at 0.4. This also lets
    # the Editor batch these cards while water and glass remain transparent.
    if asset in ("jungle", "rainforest", "ocean", "amalfi_plants") and paint.get("alphaMode") == "BLEND" and role != "bubble":
        paint.update(alphaMode="MASK", alphaCutoff=.4)
    return {**paint, "pbrMetallicRoughness": pbr}, uv


def _is_plant(asset):
    """Whether an asset is a single plant instead of a kit. Pure."""
    return asset.endswith(".bin") or asset.startswith(ALPINE_TREES)


def _plant(asset):
    """Expose the finest Song TreeFX mesh as one cutout object in the shared CSP scenery bank."""
    from scenery import treefx
    if asset.startswith(ALPINE_TREES):
        # The scan's own normals belong to single cards, so half of a crown would be black. treefx lights it as one volume.
        name = asset.removeprefix(ALPINE_TREES)
        mesh = treefx.base_model(name)[1][0]
        paint = dict(name=name, alphaMode="MASK", alphaCutoff=.4, doubleSided=True)
        return builtinobjects._glb([(mesh.p, mesh.uv, mesh.t, paint, mesh.n)], _source(asset)[0].images[0], indexed=True)
    tree = treefx.read_bin(MUSIC / asset)
    parts, images = [], {}
    for part in tree["lods"][0]["parts"]:
        texture = tree["textures"][part["diffuse"]]
        paint = dict(name=Path(asset).stem, alphaMode="MASK", alphaCutoff=.4, doubleSided=True,
                     pbrMetallicRoughness={"baseColorTexture": {"index": images.setdefault(texture, len(images))},
                                          "metallicFactor": 0, "roughnessFactor": 1})
        parts.append((part["pos"], part["uv"], part["indices"].reshape(-1, 3), paint, part["normals"]))
    return builtinobjects._glb(parts, list(images), indexed=True)


def _render(asset, key, roles):
    """Assemble a self-contained GLB in memory from the selected roles of a shipped kit."""
    if _is_plant(asset):
        return _plant(asset)
    model, groups = _source(asset)
    parts, images = [], {}
    for role in roles:
        group = groups[role]
        p, uv, faces, normal = _geometry(asset, key, group, model)
        material = model.materials[group[0][1].material]
        paint, uv = _paint(asset, role, material, uv, images)
        if role == "sign" and asset in ("norway_gate", "redwood_gate"):
            picture = board(asset.removesuffix("_gate"), key).read_bytes()
            paint["pbrMetallicRoughness"] = {"baseColorTexture": {"index": images.setdefault(picture, len(images))}}
        parts.append((p, uv, faces, paint, normal))
    return builtinobjects._glb(parts, list(images), indexed=True)


def _entry(asset, world, title, category, key, digest, size, geometry):
    """Describe one selection of a shipped kit from its measured geometry. Pure."""
    low, high = geometry["bounds"]
    # These kits sink roots, posts and foundations below their local ground.
    # Detached or flying objects stand on their lowest point instead.
    anchor = [(a+b)/2 for a, b in zip(low, high)]
    grounded = (category == "building" or asset in PAINTED or _is_plant(asset)
                or asset in ("jungle", "rainforest", "medina", "runoff", "barriers") or _gate_kit(asset)
                or asset.startswith("alpine_") and asset not in ("alpine_buzzard", "alpine_glider"))
    # The City's cables and footbridges have their height above the road below them. On the ground they would block it.
    anchor[1] = 0. if grounded and low[1] <= 0 <= high[1] or asset == "overhead" else low[1]
    meta = dict(name=world+" "+title, category=category, metres_per_unit=1, anchor=anchor, collision="none")
    ident = objectlibrary.identity(digest, meta)
    scan = asset.removeprefix(ALPINE_TREES) if asset.startswith(ALPINE_TREES) else None
    name = "song_"+(scan or asset.removesuffix(".bin").replace("/", "_"))+("_"+key if key else "")
    source = f"assets/alpine-trees/{scan}.glb" if scan else "assets/music/"+(asset if asset.endswith(".bin") else asset+".glb")
    credit = (dict(creator="Poly Haven", license="CC0", source_url="https://polyhaven.com/a/"+SCANS[scan][1]) if scan else
              dict(creator="Map2Lap (zabooz)", license="MIT", source_url=version.REPO_URL))
    tags = ["Map2Lap", "Song", world, category, asset, key]
    # The Library matches a whole phrase, including searches like “Alpine Kühe”.
    for word, names in TAGS.items():
        if word == category or word in title:
            tags.extend(world+" "+name for name in names.split())
    return dict(schema=objectlibrary.SCHEMA, kind="model", id=ident, **meta, **credit, material_lighting="matte", native_song=True,
                tags=tags, geometry=geometry,
                builtin={"name": name, "source": source},
                model=dict(file="original/model.glb", filename=name+".glb", sha256=digest, bytes=size))


INDEX = MUSIC / "objects.json"


def selectors():
    """Each distinct model in the kits, with its Library title and category. Used by the catalogue builder."""
    for asset, world, title in _kits():
        if _is_plant(asset):
            yield asset, "", (), world, title, "plant"
            continue
        model, groups = _source(asset)
        if title:
            yield asset, "", tuple(groups), world, title, _category(asset, "grandstand" if title == "grandstand" else asset.removeprefix("alpine_"))
        else:
            for key, roles in _modules(asset, model):
                yield asset, key, tuple(roles), *_label(asset, world, key)


@lru_cache(maxsize=1)
def _catalogue():
    """Only the selectors and geometry facts prepared by studio_scenery.py. Rendering waits for a model request."""
    result = {}
    for asset, key, roles, world, title, category, digest, size, geometry in json.loads(INDEX.read_bytes()):
        record = _entry(asset, world, title, category, key, digest, size, geometry)
        result[record["id"]] = record, (asset, key, tuple(roles))
    return result


def entries():
    """Library entries without preparing any persistent packages."""
    with builtinobjects._gate:
        return [meta for meta, _ in _catalogue().values()]


@lru_cache(maxsize=16)
def original(ident):
    """Render a known immutable selector, never a path from the request. The last ones are kept: a model is placed again and again.
    ValueError while the song designs still load."""
    assetsync.need("songs")
    return _render(*_catalogue()[ident][1])
