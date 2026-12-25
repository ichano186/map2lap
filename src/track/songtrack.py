"""Build AC circuits and point-to-point tracks from song analysis or baked ride frames."""
from dataclasses import replace
from functools import partial
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw

from app import version
from scenery import gates
from track import (kn5, make_track_folder, obj_to_kn5, songalpine, songalpinefarm, songalpinepaving, songalpinepit, songamalfi, songamalfiroad,
                   songahead, songaquarium, songasfalto, songbarriers, songbuild, songcassette, songcity, songcourse,
                   songdeck, songdesert, songdesign, songfavelas, songfrontages, songgp, songgppit, songgproad, songgprunoff, songgpside, songhalong, songhalongroad, songjet, songjungle, songline, songmars, songmasonry, songmorocco,
                   songnorway, songnorwaycoast, songnorwaypit, songnorwayroad, songnorwayside,
                   songorbit, songpit, songpresets, songrace, songredwood, songredwoodlife, songredwoodpit,
                   songredwoodroad, songredwoodside, songroute, songrunoff, songscenery, songstand, songstructures,
                   songtouge, songtougeside, songtraffic, songwear, songwet)


def _frames(rows):
    """Split [distance, centre xyz, right half-width xyz, up xyz] samples. Pure."""
    rows = np.asarray(rows, dtype=float)
    if rows.ndim != 2 or rows.shape[1] != 10 or len(rows) < 2 or not np.isfinite(rows).all():
        raise ValueError("Expected at least two finite ride frames")
    d, centre, side, up = rows[:, 0], rows[:, 1:4], rows[:, 4:7], rows[:, 7:10]
    width = np.linalg.norm(side, axis=1)
    if np.any(np.diff(d) <= 0) or np.any(width <= 0):
        raise ValueError("Ride distance must increase and the road must have positive width")
    right = side / width[:, None]
    if not np.allclose(np.linalg.norm(up, axis=1), 1) or not np.allclose((right * up).sum(axis=1), 0, atol=1e-6):
        raise ValueError("Expected perpendicular right and up axes in ride frames")
    return d, centre, side, up, np.cross(up, right)


def _deck(d, centre, side, forward, texture_length=4., circuit=False, slots=1):
    """Road vertices, UVs and triangles with a grid approach and braking space. Pure."""
    # Leave room behind the last car. songstructures.RUNOUT explains the other end.
    if not circuit:
        approach, runout = (slots + 2) * obj_to_kn5.SLOT_GAP, songpit.RUNOUT
        if slots > 1:
            approach = max(approach, songpit.APPROACH)
        centre = np.vstack((centre[0] - approach * forward[0], centre, centre[-1] + runout * forward[-1]))
        side = np.vstack((side[0], side, side[-1]))
        d = np.r_[d[0] - approach, d, d[-1] + runout]
    # Keep the centreline as a shared edge through twists: a wheel crossing the middle follows the song profile.
    vertices = np.stack((centre - side, centre, centre + side), axis=1).reshape(-1, 3)
    uv = np.column_stack((np.tile([0., .5, 1.], len(d)), np.repeat(d / texture_length, 3)))
    row = (np.arange(len(d) - 1) * 3)[:, None, None]
    faces = row + np.array([[0, 1, 3], [1, 4, 3], [1, 2, 4], [2, 5, 4]])
    return vertices, uv, faces.reshape(-1, 3)


def _marker(name, position, right, up, forward):
    """AC spawn or timing matrix on a banked road frame. Pure."""
    matrix = np.eye(4)
    matrix[:3, :3] = [-right, up, forward]
    matrix[3, :3] = position + obj_to_kn5.START_LIFT * up
    return kn5.Node(1, name, 1, matrix=tuple(matrix.ravel()))


def _song_grid(rows, slots, circuit, pit):
    """Staggered starts on the main road and separate pit spawns at the garage stops. Pure."""
    centre = rows[:,1]
    edge = rows[:,2] - centre
    deck = songstructures.Deck(centre, edge, 0.)
    gate = deck.distance[-1] if circuit else deck.distance[1]
    stations = gate - obj_to_kn5.STAGE_START_GAP_M - obj_to_kn5.SLOT_GAP * np.arange(slots)
    centres, rights, ups = deck.frame(stations)
    widths = 2*np.interp(stations, deck.distance, np.linalg.norm(edge, axis=1))
    # The same two columns and 2.6 m painted boxes as the mapped grid.
    offsets = (widths + obj_to_kn5.GRID_BOX_M)/6
    offsets[::2] *= -1
    nodes = []
    for i, (p, right, up) in enumerate(zip(centres, rights, ups)):
        forward = np.cross(up, right)
        nodes.append(_marker(f"AC_START_{i}", p+offsets[i]*right, right, up, forward))
    for i, (p, right, up, forward) in enumerate(pit.bays()):
        nodes.append(_marker(f"AC_PIT_{i}", p, right, up, forward))
    return nodes


def _grid_marks(road, grid, first_material):
    """Cyan and magenta brackets clipped to the road at their matching grid column. Pure."""
    materials, textures, marks = [], [], []
    palette = (("magenta", (255, 54, 206), (3.4, .065, 1.55)), ("cyan", (38, 226, 255), (.08, 2.4, 3.8)))
    starts = [n for n in grid if n.name.startswith("AC_START_")]
    for column, (colour, diffuse, emission) in enumerate(palette):
        name = "music_grid_" + colour
        image = io.BytesIO()
        Image.new("RGB", (4, 4), diffuse).save(image, format="PNG")
        textures.append((name + ".png", image.getvalue()))
        materials.append(songscenery._light_material(name, emission, name + ".png", lit=True))
        marks.extend(gates.grid_marks(road, starts[column::2], first_material + column))
    return materials, textures, marks


def _markers(centre, side, up, forward, d, circuit, grid, pit=None):
    """AC grid, hotlap spawn and gate matrices using the local tangent and bank. Pure."""
    def marker(name, i, position):
        return _marker(name, position, side[i]/np.linalg.norm(side[i]), up[i], forward[i])

    start = centre[0] - obj_to_kn5.STAGE_START_GAP_M * forward[0]
    nodes = [*grid, marker("AC_HOTLAP_START_0", 0, start)]
    if not grid:
        nodes.extend((marker("AC_START_0", 0, start),
                      marker("AC_PIT_0", 0, start - obj_to_kn5.SLOT_GAP * forward[0])))
    # A player leaving the garages crosses the start plane before joining the road.
    start_right = pit.points(0., 0., pit.width(pit.origin)) if pit is not None else centre[0]+side[0]
    if circuit:
        for k in range(3):
            i = np.searchsorted(d, d[-1]*k/3)
            right = start_right if k == 0 else centre[i]+side[i]
            nodes.extend((marker(f"AC_TIME_{k}_L", i, centre[i]-side[i]), marker(f"AC_TIME_{k}_R", i, right)))
        return nodes
    for gate, i in (("START", 0), ("FINISH", -1)):
        right = start_right if i == 0 else centre[i]+side[i]
        nodes.extend((marker(f"AC_AB_{gate}_L", i, centre[i]-side[i]), marker(f"AC_AB_{gate}_R", i, right)))
    return nodes


def lane_atlas(circuit, lanes, mixed_lanes):
    """Grid lanes, metres per lane and number of texture panels for a song layout. Pure."""
    # A two-lane Route narrows behind its three-lane grid even without Mixed lanes.
    usual = lanes if circuit else max(3, lanes)
    pitch = songcourse.CIRCUIT_LANE if circuit else songroute.LANE
    panels = usual+2 if mixed_lanes or usual != lanes else usual
    return usual, pitch, panels


def panel_u(width, usual, panels):
    """Left, middle and right texture coordinates for each road width in lanes. Pure."""
    # The direction pair stays on one texture seam through every width change.
    oncoming, _ = songcourse.lane_split(width, usual)
    left = panels//2 - oncoming
    return (left[:, None] + width[:, None]*np.array([0., .5, 1.]))/panels


def _neon_panels(panels=3):
    """Paint an atlas of that many four-metre lanes side by side. Pure."""
    edge = 2*panels
    # Beyond five lanes 512 pixels would blur the dividers.
    count = 512 if panels <= 5 else 1024
    x = (np.arange(count)[None, :] + .5) * 2*edge/count - edge
    z = (np.arange(512)[:, None] + .5) * 16/512
    joint = abs((z + 4) % 8 - 4)
    crown = np.sin((x+edge) * np.pi/4)**2
    pixels = (np.full((512, count, 3), [27., 29., 48.]) + crown[..., None] * [7, 9, 14])
    pixels += np.exp(-joint/.073)[..., None] * [26, 42, 65]
    pixels += songcassette.lane_lights(x[0]+edge, z[:, 0], panels, 4.)
    # Two short inset bars beside each eight-metre joint give the driver a distance cue.
    for sign, colour in ((-1, np.array([173, 41, 216])), (1, np.array([31, 169, 215]))):
        tick = np.maximum(0., 1 - abs(joint - .46)/.14) * np.clip((sign*x - (edge-.95))/.12, 0, 1)
        pixels += tick[..., None]*colour
    return Image.fromarray(np.uint8(np.clip(pixels, 0, 255)))


def _road_material(racing=False, panels=3, cassettes=False, *, wet=False):
    """AC road material and embedded texture for a music race or a baked ride. Pure.

    panels: see _neon_panels. cassettes: the Space road of enamel cassettes like the tunnel (songcassette.road)."""
    if racing and cassettes:
        image = Image.open(io.BytesIO(songcassette.road(panels)))
    elif racing:
        image = _neon_panels(panels)
    else:
        image = Image.new("RGB", (256, 64), (29, 34, 52))
        draw = ImageDraw.Draw(image)
        draw.line((0, 0, 255, 0), fill=(42, 94, 110))
        for x in (1, 254):
            draw.line((x, 0, x, 63), fill=(55, 222, 243), width=3)
    stream = io.BytesIO()
    image.save(stream, format="PNG")
    values = dict(obj_to_kn5.light_values("asphalt"))
    if wet:
        # A tighter specular lobe catches headlights on damp enamel.
        values.update(ksAmbient=.32, ksDiffuse=.22, ksSpecular=.42, ksSpecularEXP=64.)
    props = [(key, value, (0., 0.), (0., 0., 0.), (0., 0., 0., 0.)) for key,value in values.items()]
    if racing:
        props.append(("ksEmissive", 0., (0., 0.), (1.15, 1.15, 1.3), (0., 0., 0., 0.)))
    name = "song_road.png"
    return kn5.Material("song_road", "ksPerPixel", 0, 0, 0, props, [("txDiffuse", 0, name)]), (name, stream.getvalue())


def build(rows, title, output):
    """Write one installable zip to output from sampled song frames, replacing it only after a complete export."""
    return _write(rows, title, output, racing=False)


# Mixed lanes can add one lane at musical peaks or take one away down to two.
DEFAULT_LANES = {"route": 2, "circuit": 3}
DEFAULT_LENGTH = {"route": "230", "circuit": "100"}


# The phases build_song goes through, as the generator page lists them.
def build_steps(scene):
    """Ordered progress markers for the selected song design. Pure."""
    cliffs = ("song_cliffs",) if scene in songmars.CLIFF_WORLDS else ()
    return ("song_road", "song_terrain", *cliffs, "song_scenery", "song_pit", "song_files")


def surfaces(scene):
    """AC contact sounds and CSP particle types for the selected racing landscape. Pure."""
    gravel = songdesign.WORLDS[scene]["road"]["gravel"]
    if gravel == "silent":
        # The force field covers invisible gravel.
        return make_track_folder.SURFACES_TEMPLATE.format(
            gravel_wav="", gravel_dirt="DIRT_ADDITIVE=0\n_EXT_SURFACE_TYPE=GRAVEL")
    if gravel == "sand":
        # The same 1GRAVEL strip carries tyre contact and the AI line. CSP would
        # infer grass from the default WAV even on a visibly sandy shoulder.
        return make_track_folder.SURFACES_TEMPLATE.format(
            gravel_wav="sand.wav", gravel_dirt="DIRT_ADDITIVE=1\n_EXT_SURFACE_TYPE=SAND")
    if gravel == "trap":
        # Kunos' SAND, the loose stones beside its own circuits: five times the drag of the usual gravel.
        head, mark, rest = make_track_folder.SURFACES.partition("KEY=GRAVEL\n")
        return head+mark+rest.replace("FRICTION=0.75\nDAMPING=0.02", "FRICTION=0.8\nDAMPING=0.1", 1)
    return make_track_folder.SURFACES


def build_setting(kind, setting):
    """Resolve the length percentage, including requests from older Circuit clients. Pure."""
    if kind not in DEFAULT_LENGTH:
        raise ValueError("Choose Route or Circuit")
    if setting is None or (kind == "circuit" and setting == "technical"):
        return DEFAULT_LENGTH[kind]
    percent = str(setting)
    if re.fullmatch(r"[0-9]{3}", percent) and 100 <= int(percent) <= 500:
        return percent
    raise ValueError("Choose a whole percentage from 100% to 500%")


def build_lanes(kind, lanes):
    """The chosen base lane count, or the layout's usual count. Pure."""
    if lanes is None:
        return DEFAULT_LANES[kind]
    if type(lanes) is not int or not 2 <= lanes <= 6:
        raise ValueError("Choose 2 to 6 lanes")
    return lanes


def build_profile(kind, profile):
    """Resolve the Route elevation profile for a music layout. Pure."""
    if kind == "route":
        if profile is None:
            return "mountain"
        if profile in songroute.PROFILES:
            return profile
        raise ValueError("Choose Mountain, Downhill, Alpine, Extreme or Flat")
    if profile is not None:
        raise ValueError("Elevation profiles are only available for Route")
    return None


def resolve_design(kind, seed, design):
    """Choose the default surroundings for a layout or use the driver's choice. Pure."""
    if design == "auto":
        if kind == "circuit":
            return songmars.planet(seed)
        return "space"
    if not isinstance(design, str) or design not in songdesign.WORLDS:
        raise ValueError("Choose a supported music design")
    return design


def road_frames(analysis, kind, setting, lanes, mixed_lanes, profile, curviness=100):
    """Banked road from a song and validated layout settings, shared by live and installed drives. Pure."""
    percent = int(setting)
    if kind == "route":
        return songroute.frames(analysis, percent, mixed_lanes, lanes, profile=profile, curviness=curviness)
    if kind != "circuit":
        raise ValueError("Choose Route or Circuit")
    rows = songrace.frames(analysis, percent, lanes, curviness=curviness)
    return songcourse.mixed_frames(rows, analysis, lanes) if mixed_lanes else rows


def build_song(analysis, title, output, kind="route", setting=None, mixed_lanes=False, preset="space", lanes=None,
               step=lambda phase: None, say=lambda line: None, *, design="auto", profile=None, curviness=None):
    """Write an installable, banked AC racing stage to the output directory from song analysis.

    lanes: two to six. step: told each phase of build_steps as it begins; raising there ends the build. say: told a line for the build's log."""
    setting = build_setting(kind, setting)
    lanes = build_lanes(kind, lanes)
    profile = build_profile(kind, profile)
    curviness = songcourse.curviness_percent(curviness)
    preset = songpresets.resolve(preset)
    if not isinstance(mixed_lanes, bool):
        raise ValueError("Mixed lanes must be true or false")
    step("song_road")
    if kind == "route":
        analysis = songroute.measured(analysis)     # the city beats to it as well
    rows = road_frames(analysis, kind, setting, lanes, mixed_lanes, profile, curviness)
    seed = analysis.get("song_id") or hashlib.sha256(np.asarray(analysis["energy"], "<f4").tobytes()).hexdigest()
    scene = resolve_design(kind, seed, design)
    count = songbuild.limit() if scene in songmars.CLIFF_WORLDS else 1
    if count > 1:
        say(f"Scenery using up to {count} threads")
    with songbuild.workers(count, say), songahead.helpers():
        return _write(rows, title, output, racing=True, seed=seed, scene=scene, kind=kind, setting=setting, lanes=lanes,
                      mixed_lanes=mixed_lanes, analysis=analysis, preset=preset, step=step, say=say, design=design,
                      profile=profile, curviness=curviness)


def _write(rows, title, output, racing, *, seed=None, scene=None, kind="route", setting=None, lanes=2, mixed_lanes=False, analysis=None,
           preset=songpresets.SPACE, step=lambda phase: None, say=lambda line: None, design="auto", profile=None, curviness=None):
    """Export a staged AC zip from the sampled road and its presentation. step and say: see build_song."""
    circuit = kind == "circuit"
    d, centre, side, up, forward = _frames(rows)
    length = np.linalg.norm(np.diff(centre, axis=0), axis=1).sum()
    say(f"Road: {length/1000:.2f} km, {np.ptp(centre[:, 1]):.0f} m height difference")
    slots = obj_to_kn5.SLOTS if racing else 1
    recipe = songdesign.WORLDS[scene] if racing else None
    street = racing and recipe["road"]["material"] == "favelas"
    # A coast road changes its surface along the way and brings a module with material and deck.
    coast = {"halong": songhalongroad, "amalfi": songamalfiroad}.get(recipe["road"]["material"]) if racing else None
    daylight = scene in songdesign.DAYLIGHT
    tile = songasfalto.TILE if street else 16. if racing else 4.
    vertices, uv, faces = _deck(d, centre, side, forward, texture_length=tile, circuit=circuit, slots=slots)
    slug = re.sub(r"[^a-z0-9]+", "_", title.lower()).strip("_")
    if not slug:
        slug = hashlib.sha256(title.encode()).hexdigest()[:12]
    name = ("map2lap_music_" if racing else "map2lap_ride_") + slug[:96].rstrip("_")
    if circuit:
        name += "_" + kind
    if racing and preset != songpresets.SPACE:
        name += "_" + preset.key
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    target = output / (name + ".zip")
    with tempfile.TemporaryDirectory(dir=output) as temp:
        folder = Path(temp, "content/tracks", name)
        (folder / "data").mkdir(parents=True)
        (folder / "ui").mkdir()
        usual, pitch, panels = lane_atlas(circuit, lanes, mixed_lanes)
        changing_width = racing and panels != usual
        world = None
        if racing:
            world = scene if scene in songmars.LANDSCAPES else None
            terrain = recipe["terrain"]["builder"]
            structure = recipe["structures"]["type"]
            town = {"atlas": songmorocco, "tijuca": songfavelas, "karst": songhalong, "costiera": songamalfi, "touge": songtouge}.get(terrain)
            fx = recipe["effects"]
            programs = songdesign.scripts(scene)
            say(f"Design: {recipe['name']}")
            if daylight:
                # Daylight worlds build their own pits and gates.
                preset = replace(preset, garage=None, marshal=None)
        wet = racing and recipe["road"]["wet"]
        if daylight:
            # Reserve the deck slots before terrain or pit materials are numbered. None of the
            # road atlases depends on the path taken by the song.
            paving_source = {"norway": songnorwayroad, "redwood": songredwoodroad, "grandprix": songgproad}.get(terrain)
            if street or coast:
                source = coast or songasfalto
                painted = [(source.material, (k, panels, pitch)) for k in range(len(source.NAMES))]
            elif paving_source:
                painted = [(paving_source.material, (k, panels)) for k in range(len(paving_source.NAMES))]
            else:
                painted = [((songtouge if terrain == "touge" else songalpine).road_material, (panels,))]
            floor = (paving_source.pit_material if paving_source else songalpinepaving.material), ("music_pit_asphalt",)
            if songahead.begin(scene, [floor, *painted, (songmasonry.finish, (scene,))]):
                songbuild.painted_ahead()
            roads = [songbuild.background(make, *args) for make, args in painted]
            paving = songbuild.background(floor[0], *floor[1])
            materials, textures = [None]*len(roads), []
        else:
            material, texture = _road_material(racing, panels, cassettes=preset.space_structures, wet=wet)
            materials, textures = [material], [texture]
        root = kn5.Node(1, "map2lap", 1, matrix=tuple(np.eye(4).ravel()))
        if changing_width:
            deck = vertices.reshape(-1, 3, 3)
            width = np.linalg.norm(deck[:,2]-deck[:,0], axis=1)/pitch
            uv[:,0] = panel_u(width, usual, panels).ravel()
        road_name = "1ROAD_deck_music" if racing else "1ROAD_music_ride"
        if not racing:
            root.children = obj_to_kn5.mesh_nodes(road_name, 0, True, vertices, uv, faces)
        grid, pit = [], None
        if racing:
            step("song_terrain")
            rows = vertices.reshape(-1, 3, 3)
            perimeter = songpit.perimeter_rows(rows, circuit)
            pit = songpit.PitLane(perimeter, circuit)
            axis, edge = perimeter[:, 1], perimeter[:, 2]-perimeter[:, 1]
            field = None if terrain == "city" else songscenery.FIELD if circuit else songroute.fields(axis, edge)
            racing_shoulder = ease = run = None
            if terrain == "grandprix":
                ease = songgp.EASE
                run = songgprunoff.plan(pit, songroute.fields(axis, edge, songgprunoff.WIDEST, songgprunoff.SHARE,
                                                              circuit), seed)
                field = run.width
            if world or circuit:
                songbuild.checkpoint()
                layout = songstructures.tunnel_layout(pit.deck, circuit, pit, field)
            if town in (songmorocco, songhalong, songamalfi):
                zones = town.quarters(pit, layout)
            elif town is songfavelas:
                zones = town.forest(pit, layout, seed)
            inset = partial(songalpine.edge_inset, strips=songdeck.STRIPS+1, panels=panels)
            surface = songdeck.Deck(vertices, uv, atlas_width=pitch*panels if changing_width else None,
                                    inset=inset if daylight else None)
            root.children = (songasfalto.deck(surface, zones, seed, circuit) if street
                             else coast.deck(surface, pit, zones, seed) if coast
                             else songnorwayroad.deck(surface, seed) if terrain == "norway"
                             else songredwoodroad.deck(surface, seed) if terrain == "redwood"
                             else songgproad.deck(surface, seed) if terrain == "grandprix"
                             else songdeck.mesh_nodes(surface))
            coastline = songnorwaycoast.survey(pit, seed, analysis) if terrain == "norway" else {}
            if coastline:
                field = songnorway.runoff(pit, field, coastline["sites"])
            if town:
                narrow = town.runoff(pit, field) if town is songtouge else town.runoff(pit, field, zones)
                # The safe runoff calculated on this side already excludes the other leg of a return.
                # Spend only the part behind the new curb on the pavement, stalls and their retaining wall.
                room = field - narrow
                field = narrow
            if terrain == "redwood":
                field = songredwood.runoff(pit, field)
            if structure == "canopy":
                zones = songjungle.stretches(layout)
                field = songjungle.runoff(pit.deck.distance, field, zones, pit)
            left, right = songscenery.field_edges(axis, edge, pit.width(pit.deck.distance), field, ease)
            # Planets share the physical kerb paint with their barriers.
            if circuit:
                racing_shoulder = partial(songmars.shoulder, pit, len(materials), submerged=structure == "aquarium",
                                          layout=layout)
                if not world:
                    paint, sheet = songmars.race_finish()
                    materials.append(paint)
                    textures.append(sheet)
            effects, plan = [], coastline
            if run:
                plan["runoff"] = run
            if scene in songmars.CLIFF_WORLDS:
                plan["step"] = step
            # Before the ground: a hillside is cut away for the stand, and houses and trees keep clear of it.
            plan["stand"] = songstand.place(world, pit, left, right)
            if terrain == "redwood":
                plan["loud"] = songredwoodlife.loudness(analysis, pit)
            if town:
                # The pit apron has already consumed its allowance. The sidewalk behind it is clear.
                room[pit.width(pit.deck.distance) > 0., 1] = songscenery.FIELD
                plan["room"] = (town.shelf(room) if town is songtouge
                                else town.pavement(pit.deck.distance, zones, room))
                plan["layout"] = layout
                if town is not songtouge:
                    plan["zones"] = zones
                plan["music"] = songorbit.music_curves(analysis) if analysis else None
            if town is songmorocco:
                coast = town.harbour(pit, zones)
                if coast:
                    plan["coast"] = coast
            if world:
                swim_paths = {}
                finishes, sheets, planet = songmars.scenery(pit, left, right, len(materials), seed, world,
                                                           swim_paths=swim_paths, layout=layout, effects=effects,
                                                           plan=plan)
                materials.extend(finishes)
                textures.extend(sheets)
                root.children.extend(planet)
            step("song_scenery")
            if daylight:
                swatches = []
                for i, road in enumerate(roads):
                    materials[i], road_images = road()
                    swatches.extend(road_images)
                textures[:0] = swatches
            fixtures_world = scene if structure == "shipyard" else world
            lights, images, scenery = songscenery.scenery(perimeter.reshape(-1, 3), len(materials),
                                                         circuit=circuit, pit=pit,
                                                         base_lanes=usual if changing_width else None,
                                                         preset=preset, field=field, racing_shoulder=racing_shoulder,
                                                         world=fixtures_world, seed=seed, effects=effects,
                                                         ease=ease)
            materials.extend(lights)
            # Cave walls and outcrops share the same packed blue ice.
            if structure == "glacier":
                images = [item for item in images if item[0] != "music_glacier.jpg"]
            if structure == "refinery":
                images = [item for item in images if item[0] != songdesert.SHEET]
            textures.extend(images)
            root.children.extend(scenery)
            (folder / "extension").mkdir()
            if preset.marshal:
                songpit.write_ai_marshal(folder/"extension/map2lap_ai_marshal.kn5", preset.marshal)
            by_name = {m.name: i for i, m in enumerate(materials)}
            if daylight:
                builder = {"alpine": songalpinepit, "medina": songmorocco, "beco": songfavelas,
                           "halong": songhalong, "amalfi": songamalfi, "norway": songnorwaypit, "redwood": songredwoodpit,
                           "touge": songtougeside, "grandprix": songgppit}[recipe["pit"]]
                fixtures, swatches, garages = builder.fittings(pit, len(materials), by_name["music_pit_paint"])
                songalpinepaving.lay(root.children, pit)
                songalpine.lay_flat(root.children)
            else:
                step("song_pit")
                fixtures, swatches, garages = songpit.fittings(pit, len(materials), preset,
                    base_material=by_name["music_arch"], line_material=by_name["music_pit_paint"])
            materials.extend(fixtures)
            textures.extend(swatches)
            root.children.extend(garages)
            line_materials, arrows = songline.arrows(rows, circuit, len(materials))
            materials.extend(line_materials)
            root.children.extend(arrows)
            songbuild.checkpoint()
            grid = _song_grid(rows, slots, circuit, pit)
            paint, swatches, marks = _grid_marks({road_name: (0, vertices, uv, faces)}, grid, len(materials))
            materials.extend(paint)
            textures.extend(swatches)
            root.children.extend(marks)
            if preset.neon_city:
                songcity.write(folder/"extension", left, right, pit, analysis, title)
            config = songscenery.tunnel_lighting(fixtures_world) if preset.space_structures else ""
            scripts = ["map2lap_songline.lua"]
            if kind == "route" and world in songbarriers.KINDS:
                songbarriers.write(folder/"extension", pit, left, right, seed, world)
                scripts.append("map2lap_barriers.lua")
            # Daylight designs furnish the verge along with the terrain.
            if kind == "route" and world and songdesign.runoff(world):
                songrunoff.write(folder/"extension", pit, left, right, seed, world)
                scripts.append("map2lap_runoff.lua")
            if fx.get("source") == "map2lap_desert.csv":
                with (folder/"extension"/fx["source"]).open("w", encoding="ascii") as output:
                    for index, (role, x, y, z) in enumerate(effects):
                        print(f"{role},{index},{x:.3f},{y:.3f},{z:.3f}", file=output)
                    for n in planet:
                        if n.name.startswith("M2L_PUMP_"):
                            print("pump", n.name.split("_")[-1], *n.matrix[12:15], sep=",", file=output)
            if terrain == "alien" and any(n.name.startswith("nocol_alien_medusa_") for n in planet):
                scripts.append("map2lap_medusa.lua")
            if "fireflies" in fx:
                songjungle.fireflies(folder/"extension", pit, left, right, seed)
            # The force field must run first. City and Ocean have later, layout-dependent setup.
            if structure == "shipyard":
                scripts[:0] = programs
            elif structure not in ("city", "aquarium"):
                scripts.extend(programs)
            if terrain == "alpine":
                say(songalpine.write(folder/"extension", plan))
                songalpinefarm.write(folder/"extension", songalpinefarm.placements(pit, left, right, plan),
                                     plan.get("air"))
                config += songalpine.CONFIG+songscenery.STANDALONE_BOX_LIGHTING
                for build in (partial(songalpinepit.grandstand, pit, left, right, title=title),
                              partial(songalpinepit.gates, pit, title, folder/"data")):
                    fixtures, swatches, buildings = build(first_material=len(materials))
                    materials.extend(fixtures)
                    # The buildings share their photo textures: each goes into the KN5 once.
                    known = {name for name, _ in textures}
                    textures.extend(item for item in swatches if item[0] not in known)
                    root.children.extend(buildings)
            songstand.clear(plan)
            if terrain == "norway":
                say(songnorway.write(folder/"extension", plan))
                config += songnorway.CONFIG+songnorwaypit.LIGHTING
                for build in (partial(songnorwayside.build, folder/"extension", pit, left, right, plan, seed, analysis),
                              partial(songnorwaypit.gates, pit, title, folder/"data")):
                    fixtures, swatches, buildings = build(first_material=len(materials))
                    materials.extend(fixtures)
                    known = {name for name, _ in textures}
                    textures.extend(item for item in swatches if item[0] not in known)
                    root.children.extend(buildings)
                config += songnorwayside.lights(pit, plan)
            if terrain == "grandprix":
                say(songgp.write(folder/"extension", plan))
                config += songgp.CONFIG+songscenery.STANDALONE_BOX_LIGHTING
                say(songgpside.build(folder/"extension", pit, left, right, plan, seed))
                dark, sheets = songgproad.rubber_material()
                materials.append(dark)
                textures.extend(sheets)
                root.children.extend(songgproad.rubber(pit, perimeter, len(materials)-1))
                fixtures, swatches, buildings = songgppit.gates(pit, title, folder/"data", len(materials))
                materials.extend(fixtures)
                known = {name for name, _ in textures}
                textures.extend(item for item in swatches if item[0] not in known)
                root.children.extend(buildings)
                bends = [c for c in run.corners if (c.approach-c.slowest)*3.6 > 80.]
                say(f"Run-off: {len(run.corners)} corners, {len(bends)} hard stops, up to {run.width.max():.0f} m wide")
            if terrain == "redwood":
                extension = folder/"extension"
                say(songredwood.write(extension, plan))
                say(songredwoodside.build(extension, pit, left, right, plan, seed))
                songredwoodside.air(extension, analysis)
                config += songredwood.CONFIG+songscenery.STANDALONE_BOX_LIGHTING
                fixtures, swatches, buildings = songredwoodpit.gates(pit, title, folder/"data", len(materials))
                materials.extend(fixtures)
                known = {name for name, _ in textures}
                textures.extend(item for item in swatches if item[0] not in known)
                root.children.extend(buildings)
            if town:
                # The pass has no quarters: its level places come from the terrain in plan.
                quarters = () if town is songtouge else (zones,)
                fixtures, swatches, buildings = builder.build(folder/"extension", pit, left, right, *quarters, plan,
                                                              seed, len(materials))
                materials.extend(fixtures)
                # The pit already brought some of the street's paints.
                known = {name for name, _ in textures}
                textures.extend(item for item in swatches if item[0] not in known)
                root.children.extend(buildings)
                songstand.clear(plan)       # Once more: the builders plant trees too.
                say(songmars.MOUNTAINS[scene].write(folder/"extension", plan))
                config += builder.CONFIG
                root.children.extend(builder.timing(pit, title, folder/"data", materials, textures))
            if plan["stand"]:
                fixtures, swatches, buildings = songstand.build(plan["stand"], title, len(materials))
                materials.extend(fixtures)
                known = {name for name, _ in textures}
                textures.extend(item for item in swatches if item[0] not in known)
                root.children.extend(buildings)
                config += songstand.config(plan["stand"])
            if daylight:
                step("song_pit")
                materials, images = songalpine.daylight(materials, paving=paving())
                known = {name for name, _ in textures}
                textures.extend(item for item in images.items() if item[0] not in known)
            if structure == "glacier":
                songwet.glacier(folder/"extension", scenery)
            if recipe.get("lamp") == "sodium":
                config += "\n"+songscenery.SODIUM_LIGHTING
            elif structure == "shipyard":
                if any(n.name.startswith("M2L_ORBITAL_") for n in scenery):
                    scripts.append("map2lap_orbital.lua")
                with (folder/"extension"/fx["source"]).open("w", encoding="ascii") as boundary:
                    if circuit:
                        # Two closed walls. A connecting segment would flash across the start line.
                        np.savetxt(boundary, left, delimiter=",", fmt="%.4f")
                        boundary.write("\n")
                        np.savetxt(boundary, right, delimiter=",", fmt="%.4f")
                    else:
                        np.savetxt(boundary, np.vstack((left, right[::-1], left[:1])), delimiter=",", fmt="%.4f")
            if preset.marshal:
                scripts.append("map2lap_pitcrew.lua")
            if preset.garage:
                config = config+"\n"+songscenery.BOX_LIGHTING if config else songscenery.STANDALONE_BOX_LIGHTING
                # The grandstand normally sits outside the wall, beyond the glass in the ocean.
                if recipe.get("stand"):
                    fixtures, swatches, stand = songpit.grandstand(pit, left, right, len(materials))
                    materials.extend(fixtures)
                    textures.extend(swatches)
                    if stand:
                        # Only the visual assembly moves. The left wall stays on the deck.
                        root.children.append(kn5.Node(1, "M2L_GRANDSTAND", 1, matrix=tuple(np.eye(4).ravel()),
                                                      children=stand))
                scripts.append("map2lap_pitwall.lua")
            if preset.neon_city:
                scripts.append("map2lap_neoncity.lua")
            if any(n.name.startswith("M2L_TURBINE_") for n in scenery):
                scripts.append("map2lap_turbines.lua")
            if preset.space_structures:
                if structure == "city":
                    say(songfrontages.write(folder/"extension", seed, left, right, pit, analysis, scenery))
                    scripts.extend(programs)
                if structure == "aquarium":
                    songaquarium.effects(folder/"extension", pit, left, right, seed)
                    (folder/"extension/map2lap_swim.json").write_text(json.dumps(swim_paths, allow_nan=False))
                    scripts.extend(programs)
                elif not daylight:
                    say(songorbit.write(folder/"extension", seed, pit, field, left, right, analysis, kind, setting,
                                        design=scene))
                if recipe["gate"] == "jet":
                    root.children.extend(songjet.boards(folder/"extension", title, rows, circuit, by_name, garages))
                    root.children.extend(songjet.start_lights(folder/"data", materials))
                    scripts.append("map2lap_jet.lua")
                options = dict(tile=tile, dampness=songasfalto.DAMPNESS, warning="DEVAGAR") if street else {}
                if terrain == "grandprix":
                    # A race track announces its corners with boards beside the road.
                    options["warning"] = None
                patches = songwear.write(folder/"extension", vertices.reshape(-1, 3, 3), uv, panels, pitch, d,
                                         analysis, kind, setting, wet=wet, enamel=not daylight,
                                         **options)
                scripts.append("map2lap_roadwear.lua")
                say(f"Road wear: {sum(p.kind != 'slow' for p in patches)} patches, "
                    f"{len({p.start for p in patches if p.kind == 'slow'})} {options.get('warning', 'SLOW') or 'words'}")
            for module in songdesign.modules(scripts):
                (folder / "extension" / module).write_bytes(Path(__file__).with_name(module).read_bytes())
            for name_lua in scripts:
                player = Path(__file__).with_name(name_lua)
                (folder / "extension" / player.name).write_bytes(player.read_bytes())
                config += f"\n[SCRIPT_...]\nSCRIPT={player.name}\n"
            (folder / "extension/ext_config.ini").write_text(config, encoding="utf-8")
            say(f"Scenery: {len(scenery)} objects, {slots} starts and {len(grid) - slots} pit boxes")
        step("song_files")
        root.children.extend(_markers(centre, side, up, forward, d, circuit, grid, pit))
        model = folder / (name + ".kn5")
        # Write one node at a time. A second full copy of the tyre mesh would
        # otherwise be resident alongside all the scenery during serialisation.
        kn5.write_streamed(model, textures, materials, root, [], 0)
        say(f"Track file: {model.stat().st_size/1e6:.1f} MB")
        surface_config = surfaces(scene) if racing else make_track_folder.SURFACES
        if racing:
            surface_config += "ALLOW_NEW_MODE_SCRIPTS=1\nALLOW_TOOLS=1\n"
            surface_config += make_track_folder.PIT_SURFACE
            # Route traffic uses the sampled approach through the grid, stopping at
            # the finish. The timed route and the braking area stay independent.
            if circuit:
                traffic = songtraffic.plan(centre, side, True, usual, pitch)
            else:
                end = songpit.APPROACH_STEPS + len(centre)
                traffic = songtraffic.plan(axis[:end], edge[:end], False, usual, pitch)
            (folder/"data/traffic.json").write_text(json.dumps(traffic, separators=(",", ":")), encoding="utf-8")
        (folder / "data/surfaces.ini").write_text(surface_config, encoding="utf-8")
        route = centre[:, [0, 2]] * [1, -1]
        if racing:
            # Synthetic stage, with no geographic anchor. The blank first line also supports
            # Map2Lap's metre and surface tools, which skip the anchor line of a mapped route.
            np.savetxt(folder / "data/map2lap_route.txt", centre[:, [0, 2]], fmt="%.3f", header=" ", comments="")
        make_track_folder.write_map(folder, None, route, None, None, (vertices, {"1ROAD": faces}))
        description = (f"Music-generated racing stage with the {recipe['name']} design." if racing
                       else "Generated by Map2Lap from a recorded ride.")
        ui = {"name": title, "description": description, "author": "Map2Lap",
              "version": version.VERSION, "run": "point-to-point", "tags": ["music", "point to point"],
              "length": str(round(length)), "pitboxes": str(slots)}
        if racing:
            ui["map2lap_lanes"] = lanes
        if profile is not None:
            ui["map2lap_music_profile"] = profile
        # Identical exports keep their folder and AC times. Older tracks omit the default.
        if curviness not in (None, 100):
            ui["map2lap_music_curviness"] = curviness
        if mixed_lanes:
            ui["map2lap_mixed_lanes"] = True
        if racing and setting is not None:
            ui["map2lap_music_setting"] = setting
        if circuit:
            ui.update(run="free", tags=["music", kind])
        if racing:
            ui["name"] = f"{title} · {recipe['name']}"
            ui["map2lap_music_preset"] = preset.key
            ui["map2lap_music_design"] = design
            ui["map2lap_music_world"] = scene
            ui["tags"].append("traffic-planner-ready")
        (folder / "ui/ui_track.json").write_text(json.dumps(ui, ensure_ascii=False, indent=2), encoding="utf-8")
        staged = Path(temp, target.name)
        # Uncompressed: the build unpacks it a moment later in the same folder.
        with ZipFile(staged, "w") as archive:
            for path in sorted(folder.rglob("*")):
                if path.is_file():
                    songbuild.checkpoint()
                    archive.write(path, path.relative_to(temp))
        staged.replace(target)
    return target
