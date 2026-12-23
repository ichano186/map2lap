"""Opt-in pin routing over the road segments used to build the track."""
from bisect import bisect_left
from collections import defaultdict
from contextlib import closing, contextmanager
from functools import lru_cache
from itertools import pairwise
import math
import os

import duckdb
import numpy as np

import geodesy
import mapcells
import mapdata
import mapgeom
import overturebuild
import roads
import routedstreets
from app import circuitlap, raceway, trackcode


# A click across a wide boulevard can still name it. Beyond that a different street or even the
# other bank of a river would be a guess. Place such pins on the mapped centreline.
SNAP_M = 50.
# Bound a failed search on a disconnected network. The vertex budget protects the generator page
# in dense cities, the cell budget limits downloads in sparse country with no reachable destination.
MAX_CELLS = 128
MAX_VERTICES = 300_000


def _shape(lonlat, xyz):
    """Distinct consecutive vertices and their fractions of the mapped WGS84 length. Pure."""
    # Overture measures connector positions on the ellipsoid. A spherical distance can move a
    # junction to the preceding vertex on a long road that changes compass direction.
    points, distances = [], []
    for coord, position in zip(lonlat, xyz, strict=True):
        point = raceway._point(coord)
        if points and point == points[-1]:
            continue
        distances.append(distances[-1] + math.dist(previous, position) if points else 0.)
        previous = position
        points.append(point)
    return points, [s / distances[-1] for s in distances] if len(points) > 1 else []


def _junctions(rows, fractions):
    """Overture connector IDs at the nearest shape vertex to each mapped distance fraction. Pure."""
    out = {}
    for key, at, _ in rows:
        i = min(len(fractions) - 1, bisect_left(fractions, at))
        if i and at - fractions[i - 1] < fractions[i] - at:
            i -= 1
        out[i] = key
    return out


def _ways(f, pedestrian_roads, connect_raceways):
    """Eligible ways in a roads layer, including possible crossing links. Pure."""
    def attr(name, default=""):
        return str(f.attrs[name][i]) if name in f.attrs else default

    def rules(name):
        return f.rules[name].for_feature(i) if name in f.rules else []

    xyz = np.column_stack(geodesy.geodetic_to_ecef(f.lonlat[:, 1], f.lonlat[:, 0]))
    for i, fid in enumerate(f.ids):
        kind = attr("class")
        if attr("subtype") != "road" or roads.unbuilt(f, i):
            continue
        if kind == "footway" and attr("subclass") == "crosswalk":
            kind = "crosswalk"
        if kind in ("pedestrian", "crosswalk"):
            if not pedestrian_roads:
                continue
        elif kind not in roads.STYLE or kind == "unknown" or (kind == "raceway" and not connect_raceways):
            continue
        parts = f.parts(i)
        if not parts or not parts[0]:
            continue
        points, fractions = _shape(parts[0][0], f.parts(i, xyz)[0][0])
        if not fractions:
            continue
        extra = {}
        if kind in ("pedestrian", "crosswalk"):
            # Use road_specs' range in metres, from narrow alleys to broad plazas.
            # Fall back to the mapped OSM width for missing or implausible Overture values.
            width = roads._rule_value(f.rules.get("width"), i)
            if width is None or not 1 <= width <= 40:
                width = roads._osm(f, "width", i, *roads.OSM_WIDTH_M)
            surface = roads._rule_value(f.rules.get("surface"), i) or attr("osm_surface") or "paved"
            extra = dict(name=attr("name"), width=float(width or routedstreets.WIDTH_M), surface=str(surface))
        yield {"id": str(fid), "kind": kind, "points": points, "fractions": fractions, **extra,
               "junctions": _junctions(rules("connectors"), fractions),
               "oneway": attr("osm_oneway"), "directions": rules("oneway"),
               "levels": rules("level"), "flags": rules("flags")}


def _level(way, at):
    """Mapped level and structure at a vertex shared with an OSM raceway. Pure."""
    level = next((v for v, a, b in way["levels"] if a <= at <= b), 0)
    structure = next((v for v, a, b in way["flags"] if a <= at <= b and v in ("is_bridge", "is_tunnel")), "")
    return level, structure


def _direction(way, i):
    """One-way direction of the shape interval starting at vertex i. Pure."""
    at = (way["fractions"][i] + way["fractions"][i + 1]) / 2
    for direction, a, b in way["directions"]:
        if a <= at <= b:
            return direction
    return raceway._direction(way["oneway"])


def _pin_keys(point):
    """Map cells in snapping range of a pin including across the antimeridian. Pure."""
    lat, lon = point
    if not -mapcells.MAX_LAT <= lat <= mapcells.MAX_LAT or not math.isfinite(lon):
        raise circuitlap.NoLap("Place the pins inside the map")
    pad = SNAP_M / 111_320
    return mapcells.cells_near_points([lat], [lon], pad, pad / math.cos(math.radians(lat)))


def _pin_fraction(way, i, fraction):
    """Keep a pin at a vertex when the shared code only differs by coordinate rounding. Pure."""
    # A few centimetres beyond a junction can force a whole detour down the next branch.
    # Each coordinate of a shared pin can move by half the last decimal place in its code.
    a, b = way["points"][i:i + 2]
    point = raceway._interpolate(a, b, fraction)
    endpoint = a if fraction <= .5 else b
    tolerance = .5 * 10 ** -trackcode.DIGITS
    if max(abs(point[0] - endpoint[0]), abs(raceway._delta_lon(point[1], endpoint[1]))) <= tolerance:
        return float(fraction > .5)
    return fraction


class MixedCourse(raceway.Course):
    """A directed course that loads the next map cell only when the search reaches it."""

    network = "road"

    def __init__(self, source, pins, pedestrian_roads, connect_raceways, *, custom_from=None, start_on=None,
                 raceway_run=False):
        super().__init__({}, [])
        self.source = source
        self.options = pedestrian_roads, connect_raceways
        # A custom connection can run either way, even along a one-way raceway or its pit lane.
        self.two_way = custom_from is not None
        self.race_only = connect_raceways and not self.two_way
        self.raceway_run = raceway_run
        self.road_nodes, self.race_nodes = set(), set()
        self.cells, self.ways, self.nodes = {}, {}, {}
        self.roads, self.races = {}, {}
        self.endpoints = defaultdict(set)
        self.pedestrian, self.car_junctions = {}, set()
        self.crossings = defaultdict(list)
        self.cuts = defaultdict(lambda: defaultdict(list))
        self.connected = set()
        self.street_edges, self.used = {}, defaultdict(dict)
        for index, pin in enumerate(pins):
            match = self._snap(pin, start_on if index == 0 else None)
            racing = match is not None and self.ways[match[0]]["kind"] == "raceway"
            if raceway_run and not racing:
                break
            if match is None:
                raise circuitlap.NoLap(f"Move pin {index + (custom_from or 1)} onto a road in the selected network")
            fid, i, fraction = match
            self.race_only = self.race_only and racing
            fraction = _pin_fraction(self.ways[fid], i, fraction)
            self.pins.append(None)
            self.cuts[fid, i][fraction].append(index)
        for key in self.cells:
            self._connect(key)

    def _snap(self, pin, start_on):
        """Find the nearest way, keeping the preceding route's network at a shared pin."""
        candidates = {}
        for key in _pin_keys(pin):
            for way in self._read(key):
                kind = way["kind"]
                if kind == "crosswalk":
                    continue
                if start_on and (kind == "pedestrian" or (kind == "raceway") != (start_on == "raceway")):
                    continue
                candidates[way["id"]] = way
        if self.race_only:
            # At a shared entrance the pin is also on the racing line. Break exact ties in its favour.
            candidates = dict(sorted(candidates.items(), key=lambda item: item[1]["kind"] != "raceway"))
        return raceway._closest(candidates, pin, SNAP_M, on_track=False)

    def raceway_prefix(self, targets):
        """Follow consecutive raceway pins from the last snap, including a shared pit entrance."""
        end = self.pins[-1]
        if end not in self.race_nodes:
            return None
        run = MixedCourse(self.source, [self.coords[end], *targets], False, True,
                          start_on="raceway", raceway_run=True)
        return run if len(run.pins) > 1 else None

    def open_roads(self):
        """Expose road junctions when leaving a raceway-only path."""
        if self.race_only:
            self.race_only = False
            for key in self.cells:
                self._connect(key)

    def _read(self, key):
        """Read full, unclipped road shapes, deduplicating those in more than one cell."""
        if key not in self.cells:
            if len(self.cells) >= MAX_CELLS:
                raise circuitlap.NoLap("Mixed routing covered too much map data. Try a shorter route or closer pins.")
            arrays, _ = self.source.layer_arrays(key, "roads")
            f = mapgeom.Features.from_arrays("roads", arrays, "")
            self.cells[key] = [self.ways.setdefault(w["id"], w) for w in _ways(f, *self.options)]
            for way in self.cells[key]:
                if way["kind"] == "crosswalk":
                    continue
                if self.options[1]:
                    for i in (0, -1):
                        self.endpoints[way["points"][i]].add(_level(way, way["fractions"][i]))
                if way["kind"] == "pedestrian":
                    for node in way["junctions"].values():
                        self.pedestrian[node] = way["width"]
                else:
                    self.car_junctions.update(way["junctions"].values())
        return self.cells[key]

    def _connect(self, key):
        """Install the cell's roads and just the parts of crosswalks connecting pedestrian streets to roads."""
        ways = self._read(key)
        for way in ways:
            if way["kind"] == "raceway" or (not self.race_only and way["kind"] != "crosswalk"):
                self._add(way, 0, len(way["points"]) - 1)
        if self.race_only:
            return
        for way in ways:
            if way["kind"] != "crosswalk":
                continue
            for (i, a), (j, b) in pairwise(sorted(way["junctions"].items())):
                for node, far in ((a, j), (b, i)):
                    if node in self.nodes:
                        self.crossings[self.nodes[node]].append((way, i, j, far))

    def _link_crossings(self, here):
        """Check both ends of a crossing only when reached. The far side can lie in the next cell."""
        for way, i, j, far in self.crossings.pop(here, ()):
            if self.source is not None:
                key = mapcells.cell_of(*way["points"][far])
                if key not in self.cells:
                    self._connect(key)
            a, b = way["junctions"][i], way["junctions"][j]
            # A zebra crossing's own width runs along the carriageway. Continue the selected
            # pedestrian street's width to the centre, stopping before the opposite pavement.
            if a in self.pedestrian and b in self.car_junctions:
                self._add(way, i, j, self.pedestrian[a])
            elif b in self.pedestrian and a in self.car_junctions:
                self._add(way, i, j, self.pedestrian[b])

    def _node(self, way, i):
        """Use shared Overture connector IDs. OSM raceways can join at exact vertices on the same level."""
        point = way["points"][i]
        key = way["junctions"].get(i, (way["id"], i))
        if key in self.nodes:
            return self.nodes[key]
        node = None
        if self.options[1]:
            level = _level(way, way["fractions"][i])
            if i in (0, len(way["points"]) - 1):
                level = raceway._endpoint_level(level, self.endpoints[point])
            place = point, level
            if way["kind"] == "raceway":
                node = self.races.setdefault(place, self.roads.get(place, len(self.coords)))
            else:
                node = self.roads[place] = self.races.get(place, len(self.coords))
        if node is None or node == len(self.coords):
            node = len(self.coords)
            self.coords.append(point)
        self.nodes[key] = node
        return node

    def _add(self, way, start, end, width=None):
        """Add a mapped stretch once, splitting it at all its pins before the search begins."""
        fid = way["id"]
        if (fid, start, end) in self.connected:
            return
        self.connected.add((fid, start, end))
        if len(self.coords) > MAX_VERTICES:
            raise circuitlap.NoLap("Mixed routing covered too many roads. Try a shorter route or closer pins.")
        for i in range(start, end):
            a, b = way["points"][i:i + 2]
            def at(t):
                if t in (0., 1.):
                    return self._node(way, i + int(t))
                self.coords.append(raceway._interpolate(a, b, t))
                return len(self.coords) - 1
            chain = self._segment(self.cuts.get((fid, i), {}), at, _direction(way, i))
            if way["kind"] in ("pedestrian", "crosswalk"):
                for u, v in pairwise(chain):
                    self.street_edges[min(u, v), max(u, v)] = fid, i, width or way["width"]
            elif way["kind"] == "raceway":
                self.race_nodes.update(chain)
            else:
                self.road_nodes.update(chain)

    def path(self, closed=False):
        """Remember the stretches actually driven, including the last leg of a lap."""
        path, legs = super().path(closed)
        self.remember(path)
        return path, legs

    def remember(self, path):
        """Include only pedestrian edges driven by this sequence of nodes in the built roads."""
        for u, v in pairwise(path):
            edge = self.street_edges.get((min(u, v), max(u, v)))
            if edge:
                fid, i, width = edge
                self.used[fid][i] = width

    def _extensions(self, path, metres, incoming):
        """Grid and run-out may continue on a selected street but cannot select another one."""
        for u, v, t in super()._extensions(path, metres, incoming):
            if edge := self.street_edges.get((min(u, v), max(u, v))):
                fid, i, width = edge
                if fid not in self.used:
                    break
                self.used[fid][i] = width
            yield u, v, t

    @property
    def streets(self):
        """Selected stretches in map order, once even if driven twice. Pure."""
        return sections([self])

    def _directed(self, here, incoming=False):
        """Mapped road directions, including at a junction reached beyond the pin cells."""
        if self.source is not None:
            key = mapcells.cell_of(*self.coords[here])
            if key not in self.cells:
                self._connect(key)
        self._link_crossings(here)
        return super()._neighbours(here, incoming)

    def _neighbours(self, here, incoming=False):
        """Custom connections can traverse each mapped edge in either direction."""
        edges = self._directed(here, incoming)
        if self.two_way:
            return edges | super()._neighbours(here, not incoming)
        return edges

    def route(self, path):
        """Use the mapped length also when travelling against a one-way direction. Pure."""
        if not self.two_way:
            return super().route(path)
        metres = sum(self.edges[a].get(b) or self.incoming[a][b] for a, b in pairwise(path))
        return [self.coords[n] for n in path], metres

    def _estimate(self, here, end):
        """Great-circle lower bound to guide A* towards the next pin. Pure."""
        return geodesy.haversine_m(*self.coords[here], *self.coords[end])

    def _leg(self, start, end, previous, arrive_from_other_than):
        """Check the destination component before following an unrelated road into more cells."""
        # With all pins on the course, keep the racing line even where a service road cuts off
        # a corner. Only open the road network if the raceways have no directed connection.
        if self.race_only:
            leg = super()._leg(start, end, previous, arrive_from_other_than)
            if leg is not None or self.raceway_run:
                return leg
            self.open_roads()
        # A pedestrian street or a raceway can be isolated inside a town. Walk backwards in
        # the loaded cells only. At the first unexplored boundary the forward search takes over.
        seen, pending = {end}, [end]
        while pending:
            here = pending.pop()
            if here == start or mapcells.cell_of(*self.coords[here]) not in self.cells:
                return super()._leg(start, end, previous, arrive_from_other_than)
            for there in self._neighbours(here, incoming=True):
                if there not in seen and (here != end or there != arrive_from_other_than):
                    seen.add(there)
                    pending.append(there)
        return None


def sections(courses):
    """Unite driven intervals on each mapped street across separate custom legs. Pure."""
    ways, used = {}, defaultdict(dict)
    for course in courses:
        for fid, widths in course.used.items():
            ways[fid] = course.ways[fid]
            used[fid].update(widths)
    result = []
    for fid, widths in sorted(used.items()):
        ordered = sorted(widths)
        first = ordered[0]
        for i, j in pairwise([*ordered, None]):
            if j != i + 1 or widths[i] != widths[j]:
                result.append(routedstreets.section(ways[fid], first, i + 1, widths[i]))
                first = j
    return result


@lru_cache(maxsize=1)
def _preview_release(cache):
    """Choose the map as a build would, once per server session instead of on each pin change."""
    try:
        return overturebuild.choose(cache)[0]
    except RuntimeError as error:
        raise circuitlap.NoLap(str(error)) from error


@contextmanager
def road_data(cache):
    """Use one release of the build's map for all selected legs of a route."""
    try:
        release = overturebuild.effective() if os.environ.get(overturebuild.ENV) else _preview_release(cache)
        with closing(mapdata.MapData(cache, release=release)) as md:
            yield md
    except (OSError, duckdb.Error) as e:
        raise circuitlap.NoLap(f"Could not load roads for mixed routing. Check your connection and retry. {e}") from e


def solve(points, cache, *, closed=False, pedestrian_roads=False, connect_raceways=False):
    """Mixed course and open path or validated lap for (lat, lon) pins on the build's road data."""
    if len(points) < 2:
        raise circuitlap.NoLap("Set at least two pins")
    with road_data(cache) as md:
        course = MixedCourse(md, points, pedestrian_roads, connect_raceways)
        result = course.lap() if closed else course.path()[0]
        course.source = None
        return course, result
