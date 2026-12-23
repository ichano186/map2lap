"""Use the build's extended road network for both connections at a custom pin."""
from dataclasses import dataclass
import heapq
from itertools import groupby, pairwise
import math

import geodesy
from app import circuitlap, mixedrouting, raceway, trackcode


# A short shape interval can be a few metres long with ends rounded to 11 cm in GeoJSON.
# Allow a few degrees in each map when matching the incoming edge, preserving acute turns.
HEADING_TOLERANCE = 10


def same_direction(a, b):
    """Whether two compass headings in degrees agree within map precision. Pure."""
    return abs((a - b + 180) % 360 - 180) < HEADING_TOLERANCE


@dataclass
class Leg:
    """A pin-to-pin line in driving order, including both ends."""
    coords: list
    metres: float


def _distance(a, b):
    """Great-circle metres between two (lat, lon) points. Pure."""
    return geodesy.haversine_m(*a, *b)


def _key(p):
    """Common precision of shared pins and the car router's GeoJSON. Pure."""
    return tuple(round(v, trackcode.DIGITS) for v in p)


def _check_snap(a, b, pin):
    """Require the two routes to meet at the same pin. Pure."""
    # The two maps round their centrelines independently. Within a metre the snaps fit
    # under the same car. Farther apart they can be different carriageways or a bridge.
    if _distance(a, b) > 1:
        raise circuitlap.NoLap(f"At pin {pin} the roads do not join up. Move the pin along its road")


def _join(a, b, pin):
    """Join lines at a common snap and keep the preceding leg exactly as previewed. Pure."""
    _check_snap(a[-1], b[0], pin)
    return [*a, *b[1:]]


def _ordinary_legs(answer):
    """Split full OSRM geometry at the annotated pin boundaries, keeping its reported length. Pure."""
    route = answer["routes"][0]
    coords = [(lat, lon) for lon, lat in route["geometry"]["coordinates"]]
    legs = route["legs"]
    sizes = [len(leg["annotation"]["distance"]) for leg in legs]
    complete = 1 + sum(sizes) == len(coords)
    start, total = 0, 0.
    for i, leg in enumerate(legs):
        end = start + sizes[i]
        metres = leg["distance"]
        if i == len(legs) - 1:
            end, metres = len(coords) - 1, route["distance"] - total
        elif not complete:
            # Some routers omit the duplicate coordinate of a zero-length edge at a pin.
            pin = answer["waypoints"][i + 1]["location"][::-1]
            end = min(range(start, len(coords)), key=lambda j: _distance(coords[j], pin))
        yield Leg(coords[start:end + 1], metres)
        total += metres
        start = end


def _lap(legs):
    """Validate joined legs with one timing mark per actual pin, including the seam. Pure."""
    annotations, coords = [], [legs[0].coords[0]]
    for leg in legs:
        coords.extend(leg.coords[1:])
        lengths = [_distance(a, b) for a, b in pairwise(leg.coords)]
        annotations.append({"distance": leg.metres, "annotation": {"nodes": list(map(_key, leg.coords)), "distance": lengths}})
    pins = [coords[0], *(leg.coords[-1] for leg in legs)]
    return circuitlap.lap({
        "waypoints": [{"location": p[::-1]} for p in pins],
        "routes": [{"distance": sum(leg.metres for leg in legs), "legs": annotations,
                    "geometry": {"coordinates": [p[::-1] for p in coords]}}],
    })


def _adjacent(course, here, coords, *, incoming=False):
    """Match the edge at a join, starting at its shared pin, even if a pin splits a road."""
    origin = course.coords[here]
    prior = next((p for p in coords[1:] if _key(p) != _key(coords[0])), None)
    if prior is None:
        return None
    x, y = raceway._xy(prior, origin)
    def alignment(node):
        dx, dy = raceway._xy(course.coords[node], origin)
        return (x * dx + y * dy) / math.hypot(dx, dy)
    # Exclude an outgoing edge back along the approach, even if the approach
    # itself was only possible against a one-way direction on a custom leg.
    edges = course._neighbours(here, incoming=incoming)
    closest = max(edges, key=alignment, default=None)
    if closest is not None and alignment(closest) > math.cos(math.radians(HEADING_TOLERANCE)) * math.hypot(x, y):
        return closest
    return None


def _continues(course, incoming, here, there):
    """Stay on the selected street through splits and its crossing, or on the raceway. Pure."""
    edge = course.street_edges.get(tuple(sorted((here, there))))
    if not edge or not incoming:
        return bool(edge) == bool(incoming)
    street, next_way = course.ways[incoming[0]], course.ways[edge[0]]
    if next_way["kind"] == "crosswalk" or street["kind"] == "crosswalk":
        return True
    return not street["name"] or not next_way["name"] or street["name"] == next_way["name"]


def _exit(course, path, target, pin):
    """Continue off a pedestrian street or raceway only as far as a first road junction."""
    start = path[-1]
    incoming = course.street_edges.get(tuple(sorted(path[-2:])))
    queue, best, parents = [(0., 0., start)], {start: 0.}, {}
    while queue:
        _, metres, here = heapq.heappop(queue)
        if best[here] != metres:
            continue
        # Both endpoints of this connection are ordinary. The preceding custom
        # graph also contains reverse edges, which do not apply to this exit.
        edges = course._directed(here)
        if here in course.road_nodes:
            nodes = [here]
            while nodes[-1] != start:
                nodes.append(parents[nodes[-1]])
            nodes.reverse()
            course.remember(nodes)
            return Leg(*course.route(nodes))
        for there, length in edges.items():
            if here == start and there == path[-2]:
                continue
            if not _continues(course, incoming, here, there):
                continue
            distance = metres + length
            if distance < best.get(there, math.inf):
                best[there], parents[there] = distance, here
                remaining = _distance(course.coords[there], target)
                heapq.heappush(queue, (distance + remaining, distance, there))
    raise circuitlap.NoLap(f"No road exit after pin {pin}. Move the pin or add a custom pin on the way out")


class Course:
    """Consecutive ordinary and custom runs with the correct grid and run-out at either end."""

    def __init__(self, ordinary, extend):
        self.ordinary, self.road_extend = ordinary, extend
        self.groups, self.legs = [], []
        self.first = self.last = None

    def _append(self, legs, graph=None, path=None):
        """Keep the original pin positions and the graph for extensions at the ends."""
        if self.legs:
            prev = self.legs[-1].coords[-1]
            legs[0].coords = _join([prev], legs[0].coords, len(self.legs) + 1)
        self.last = (graph, path) if graph else None
        if not self.legs:
            self.first = self.last
        self.legs.extend(legs)

    def custom(self, source, pins, closing=False):
        """Route a run of pairs that each touch at least one custom pin."""
        first = len(self.legs) + 1
        start_on = None
        if self.legs and not closing:
            pins = [self.legs[-1].coords[-1], *pins[1:]]
            start_on = "raceway" if self.last else "road"
        graph = mixedrouting.MixedCourse(source, pins, True, True, custom_from=first, start_on=start_on)
        self._mapped(graph, closing)

    def _mapped(self, graph, closing=False):
        """Follow a custom connection or a raceway run in the direction of arrival."""
        previous = _adjacent(graph, graph.pins[0], self.legs[-1].coords[::-1]) if self.legs else None
        seam = _adjacent(graph, graph.pins[-1], self.legs[0].coords, incoming=True) if closing else None
        path, legs = graph.pins[:1], []
        for i, end in enumerate(graph.pins[1:], len(self.legs) + 2):
            step = graph._leg(path[-1], end, previous, seam)
            if step is None:
                raise circuitlap.NoLap(f"No road connection to pin {1 if closing else i} without a U-turn")
            if len(step) < 2:
                raise circuitlap.NoLap(f"Move pin {i} away from the previous pin")
            path.extend(step[1:])
            previous = step[-2]
            legs.append(Leg(*graph.route(step)))
        graph.remember(path)
        self.groups.append(graph)
        self._append(legs, graph, path)

    def _racing_line(self, graph):
        """Append the ordinary raceway router's legs and keep its course for extensions."""
        path, steps = graph.path()
        self._append([Leg(*graph.route(step)) for step in steps], graph, path)

    def normal(self, pins, closing=False):
        """Route an ordinary pin run from its last shared point or the first exit after it."""
        lead = None
        if self.last and isinstance(self.last[0], mixedrouting.MixedCourse):
            course, path = self.last
            # The next road exit can be a whole lap beyond the next pin. Keep the
            # racing line up to the last raceway pin even if a later pin is on a road.
            if racing := course.raceway_prefix(pins[1:]):
                self._mapped(racing)
                if len(racing.pins) == len(pins):
                    return
                pins = pins[len(racing.pins) - 1:]
                course, path = self.last
            course.open_roads()
            lead = _exit(course, path, pins[1], len(self.legs) + 1)
            if len(lead.coords) > 1 and _key(lead.coords[-1]) == _key(pins[1]):
                self._append([lead])
                if len(pins) == 2:
                    return
                pins = [lead.coords[-1], *pins[2:]]
                lead = None
            else:
                pins = [lead.coords[-1], *pins[1:]]
        previous = self.legs[-1].coords if self.legs else []
        if lead and len(lead.coords) > 1:
            previous = lead.coords
        answer, graph = self.ordinary(tuple(pins), previous, closing)
        if graph and (not lead or len(lead.coords) == 1):
            self._racing_line(graph)
            return
        legs = list(_ordinary_legs(answer))
        if lead:
            legs[0].coords = _join(lead.coords, legs[0].coords, len(self.legs) + 1)
            legs[0].metres += lead.metres
        self._append(legs)

    @property
    def streets(self):
        """Collect all selected pedestrian portions including the approach and run-out. Pure."""
        return mixedrouting.sections(self.groups)

    def route(self, path):
        """Coordinates and metres for the joined legs. Pure."""
        return [path[0].coords[0], *(p for leg in path for p in leg.coords[1:])], sum(leg.metres for leg in path)

    def extend(self, path, metres):
        """Follow the last leg's own network beyond the finish."""
        if self.last:
            graph, nodes = self.last
            return graph.extend(nodes, metres)
        return self.road_extend(self.route(path)[0], metres)

    def approach(self, path, short_m, long_m):
        """Use the starting road or track to place the gate and grid."""
        if self.first:
            graph, nodes = self.first
            return graph.approach(nodes, short_m, long_m)
        coords = self.route(path)[0]
        short = self.road_extend(coords[::-1], short_m, incoming=True)
        further = self.road_extend([coords[0], *short], long_m - short_m, incoming=True) if short else []
        return short, further


def solve(points, cache, custom_pins, closed, ordinary, extend):
    """Use the same endpoint rule between successive pins and across a circuit's seam."""
    course = Course(ordinary, extend)
    custom = set(custom_pins)

    def selected(end):
        start = end - 1 if end > 1 else len(points)
        return start in custom or end in custom

    with mixedrouting.road_data(cache) as source:
        for use_custom, group in groupby(range(2, len(points) + 1), selected):
            indexes = list(group)
            pins = points[indexes[0] - 2:indexes[-1]]
            if use_custom:
                course.custom(source, pins)
            else:
                course.normal(pins)
        start, end = course.legs[0].coords[0], course.legs[-1].coords[-1]
        if closed and _key(end) != _key(start):
            if selected(1):
                course.custom(source, [end, start], closing=True)
            else:
                course.normal([end, start], closing=True)
            _check_snap(start, course.legs[-1].coords[-1], 1)
        # A first custom leg can start at a more precise map vertex than OSRM returns.
        # Preserve that vertex both on automatic closure and on a repeated start pin.
        if closed or _key(end) == _key(start):
            course.legs[-1].coords[-1] = start
        for graph in course.groups:
            graph.source = None
    return course, _lap(course.legs) if closed else course.legs
