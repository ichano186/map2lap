"""Extract the Song-only planting tables and construction dimensions for the offline UI build."""
import argparse
import ast
import inspect
import json
import math
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "ui/src/studio/songRules.json"
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "engine")]
from track import songasfalto, songbairros, songjungle, songmars, songmasonry, songocean, songpit, songrails, songscenery
from track import songbarriers, songcostiera, songkarst, songnorway, songnorwaycoast, songnorwayroad, songnorwayside
from track import songgproad, songgprunoff as gp, songgpside
from track import songredwood, songredwoodlife, songredwoodroad, songredwoodside, songtouge, songtougeside, songtougesites


def _conditions(node, names):
    """The conjunction of growth tests in a Song habitat mask. Pure."""
    if isinstance(node, ast.Name):
        return _conditions(names[node.id], names)
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.BitAnd):
        return _conditions(node.left, names) + _conditions(node.right, names)
    if (isinstance(node, ast.Compare) and isinstance(node.left, ast.Name) and node.left.id in ("woods", "flowers")
            and len(node.ops) == 1 and isinstance(node.ops[0], (ast.Gt, ast.Lt))):
        return [[node.left.id, ">" if isinstance(node.ops[0], ast.Gt) else "<", ast.literal_eval(node.comparators[0])]]
    raise ValueError(f"Unknown Song habitat condition: {ast.unparse(node)}")


def _plants():
    """Read the local literal tables without running a landscape or compiling Python expressions. Pure."""
    # These two recipes live inside their builders. Fail the UI build on a changed
    # table shape rather than quietly shipping an outdated list of species.
    body = ast.parse(inspect.getsource(songjungle._habitats)).body[0].body
    names = {line.targets[0].id: line.value for line in body if isinstance(line, ast.Assign)}
    habitats, = [line.value for line in body if isinstance(line, ast.Return)]
    jungle = []
    for row in habitats.elts:
        role, _, count, density, low, high, size = map(ast.literal_eval, row.elts[:-1])
        jungle.append(dict(role=role, count=count, density=density, low=low, high=high, size=size,
                           conditions=_conditions(row.elts[-1], names)))
    reef = ast.parse(inspect.getsource(songocean._reef)).body[0].body
    rows, = [ast.literal_eval(line.iter) for line in reef if isinstance(line, ast.For) and isinstance(line.iter, ast.Tuple)]
    ocean = [dict(role=role, count=count, low=low, high=high, size=size) for role, count, low, high, size in rows]
    return jungle, ocean


def _centres(points):
    """The middle of each lamp glass in points. The glass of one lamp is less than 0.6 m wide, the next lamp metres away. Pure."""
    import numpy as np
    result, left = [], points
    while len(left):
        near = np.linalg.norm(left-left[0], axis=1) < 1.
        result.append((left[near].min(axis=0)+left[near].max(axis=0))/2.)
        left = left[~near]
    return np.array(sorted(result, key=lambda p: (p[0], p[2])))


def _lamps():
    """Centres of the actual light diffusers as x, y, z after each other, and colours of the original City lightboxes."""
    import numpy as np
    import studio_scenery as kit
    from app import songobjects
    from track import songdesign, songwet

    def origin(parts):
        used = np.concatenate([p[np.unique(f)] for _, _, _, p, _, f, _ in parts])
        low, high = used.min(axis=0), used.max(axis=0)
        p = (low+high)*.5
        p[1] = max(0, low[1])
        return p

    bulbs, signs = {}, {}
    for key in sorted({w["lamp"] for w in songdesign.WORLDS.values() if w.get("lamp")}):
        parts = list(kit._primitives(key))
        glass = [p for _, role, _, p, _, _, _ in parts if role.endswith("glass") or role.startswith("light_") or role in ("lantern_red", "bulb", "lamp")]
        if glass:
            bulbs[key] = (np.concatenate(glass).mean(axis=0)-origin(parts)).round(5).tolist()
    for key in sorted({w["stand"] for w in songdesign.WORLDS.values() if w.get("stand", "").endswith("_grandstand")}):
        parts = list(kit._primitives(key))
        glass = [p for _, role, _, p, _, _, _ in parts if role == "lamp"]
        if glass:
            bulbs[key] = (_centres(np.concatenate(glass))-origin(parts)).round(3).ravel().tolist()
    for asset in ("shophouses", "tenements", "overhead"):
        model, _ = songobjects._source(asset)
        sheet = kit._sheet(model.images[0])
        for i, instance in enumerate(model.instances):
            sign = songwet.sign(model, instance, sheet)
            if sign is None:
                continue
            point, tint = sign
            key = asset+"#"+str(i)
            centre = (instance.transform @ [*point, 1])[:3]-origin(list(kit._primitives(key)))
            signs[key] = np.round([*centre, *tint], 5).tolist()
    return bulbs, signs


def _plants_by_height(module, weights, shore):
    """Original plant roles, heights and proportions in Song selection order. Pure."""
    return [dict(role=role, low=low, high=high, weight=weight, shore=coastal)
            for (role, low, high), weight, coastal in zip(module.CANOPY, weights, shore, strict=True)]


def _coasts():
    """Heights, ground clearances and planting zones of each coastal design. Pure."""
    # Ha Long keeps the view over the bay open. Only low bushes grow along that bank.
    bushes = [int(role == "halong_bush") for role, *_ in songkarst.CANOPY]
    return {
        "halong": dict(freeboard=songkarst.FREEBOARD, bed=songkarst.BED, cove=songkarst.COVE,
                       ledge=songkarst.LEDGE, shelf=songkarst.SHELF, slope=songkarst.STEEPEST,
                       plants=_plants_by_height(songkarst, songkarst.CHANCE, bushes)),
        "amalfi": dict(freeboard=songcostiera.FREEBOARD, bed=songcostiera.BED, cove=0,
                       ledge=songcostiera.LEDGE, shelf=songcostiera.STREET, slope=songcostiera.STEEPEST,
                       plants=_plants_by_height(songcostiera, songcostiera.HIGH, songcostiera.LOW)),
        "norway": dict(freeboard=songnorwaycoast.FREEBOARD, bed=songnorwaycoast.BED, cove=songnorwaycoast.COVE,
                       ledge=songnorway.LEDGE, shelf=songnorway.SHELF, slope=songnorway.STEEPEST,
                       lampGap=songnorwayside.LAMP_GAP, fathoms=songnorway.FATHOMS, plants=[]),
    }


def _redwood():
    """The Song tree dimensions, species, roadside stops and their original socket offsets. Pure."""
    wood = songredwood
    return dict(height=wood.HEIGHT, low=wood.LOW, high=wood.HIGH, reach=wood.REACH, grove=wood.GROVE,
                dense=wood.DENSE, far=wood.FAR, thin=list(wood.THIN), sleeves=wood.SLEEVES, row=wood.ROW, glade=wood.GLADE,
                verge=wood.VERGE, steepest=wood.STEEPEST, giants=[[name, share] for name, share in wood.GIANTS.items()], trunks=list(songredwoodside.TRUNKS),
                spacing=wood.SPACING, young=list(map(list, wood.YOUNG)), wholeTrunk=wood.WHOLE_TRUNK, nearFir=list(wood.NEAR_FIR),
                opening=wood.OPENING*wood.FREE, archTree=wood.ARCH_TREE, archGirth=wood.ARCH_GIRTH,
                stops={k: list(map(list, v)) for k, v in songredwoodlife.STOPS.items()}, gap=list(songredwoodlife.GAP))


def _touge_sites():
    """Local assembly sockets for each Song village plot: (role, along, out, yaw). Pure."""
    import numpy as np
    # A level site at the origin leaves the sockets in the kit's own frame.
    # Studio chooses the parked cars and spectators again with the layout seed.
    sites = {}
    for kind, (half, depth) in songtougesites.SIZES.items():
        plot = songtougesites.Site(kind, 0., 1, np.zeros(3), np.eye(3), 0., half, depth)
        rows = songtougeside._site_rows(plot, np.random.default_rng(42))
        sites[kind] = [[role, x, z, round(math.atan2(-axes[2], axes[0]), 5)] for role, x, _, z, *axes in rows]
    return sites


def rules():
    """Song dimensions in metres and the original habitat order. Pure."""
    jungle, ocean = _plants()
    bulbs, signs = _lamps()
    return dict(shoulder=songscenery.SHOULDER_WIDTH, field=songscenery.FIELD, inset=songrails.INSET,
                rimWidth=songscenery.RIM_WIDTH, rimLift=songscenery.RIM_LIFT,
                panelBay=songbarriers.BAY, panelCap=songbarriers.CAP,
                ramp=songrails.RAMP, barrier=songscenery.BARRIER, masonry=songmasonry.REPEAT,
                gutter=songasfalto.DRAIN, inlet=songasfalto.DRAIN_LENGTH, kerb=songbairros.KERB,
                kerbWidth=songmars.KERB_WIDTH, kerbPair=songmars.PAIR, bendRadius=songmars.BEND_RADIUS,
                dampness=songasfalto.DAMPNESS, pitLines=list(songpit.WORKING_LINES), paint=songpit.LINE_WIDTH,
                dash=songpit.MOUTH_DASH, edgeStrip=songpit.EDGE_STRIP, jungle=jungle, ocean=ocean,
                bulbs=bulbs, signs=signs, coasts=_coasts(), redwood=_redwood(),
                touge=dict(sites=_touge_sites(), run=songtougeside.RUN, cedars=list(map(list, songtouge.CEDARS)), gutter=songtouge.GUTTER, channel=songtouge.CHANNEL.tolist(),
                           shelf=songtouge.SHELF, steepest=songtouge.STEEPEST, pitch=songtouge.PITCH, trunk=songtouge.TRUNK,
                           dense=songtouge.DENSE, far=songtouge.FAR, thin=list(songtouge.THIN), fade=songtouge.FADE, few=songtouge.FEW, frame=songtougeside.FRAME, wall=songtougeside.WALL),
                grandprix=dict(top=gp.TOP, grip=gp.GRIP, braking=gp.BRAKING, pull=gp.PULL, radius=gp.RADIUS,
                               shortest=gp.SHORTEST, approach=gp.APPROACH, hard=songgpside.HARD, bed=songgpside.BED,
                               near=songgpside.NEAR, boards=list(songgpside.BOARDS), first=songgpside.FIRST,
                               view=songgpside.VIEW, out=songgpside.BOARD_OUT),
                roadRepeats={"norway": songnorwayroad.LENGTH, "redwood": songredwoodroad.LENGTH, "grandprix": songgproad.LENGTH})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    data = rules()
    lines = []
    for name, value in data.items():
        text = json.dumps(value)
        if name in ("jungle", "ocean"):
            text = "[\n    " + ",\n    ".join(map(json.dumps, value)) + "\n  ]"
        elif isinstance(value, dict):
            text = "{\n    " + ",\n    ".join(json.dumps(k)+": "+json.dumps(v) for k, v in value.items()) + "\n  }"
        lines.append(f'  "{name}": {text}')
    content = "{\n" + ",\n".join(lines) + "\n}\n"
    if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != content:
        OUTPUT.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
