"""Where a race track needs room: corners, the width of the run-off and the gravel in it. All dimensions in metres.

The numbers follow ten Kunos circuits, measured across the road every five metres
(docs/superpowers/specs/2026-12-23-grand-prix-design.md)."""
from typing import NamedTuple

import numpy as np

from track import songorbit, songpit, songscenery, songwear

# A GT car: 290 km/h at most, 1.5 g sideways, 1.2 g under braking, 5 m/s2 out of slow corners.
TOP, GRIP, BRAKING, PULL = 80., 14.7, 12., 5.
# Wider bends are taken flat out and keep the grass of a straight. A shorter one is a kink in the line.
RADIUS, SHORTEST = 300., 20.
# How far back a car reaches the speed at which it arrives.
APPROACH = 300.
# Grass between road and guardrail: along straights, and inside a corner where the free ground allows it.
STRAIGHT, INSIDE = (4., 12.), (8., 30.)
# The outside of a fast bend, metres more for each km/h lost under braking, and the widest bed.
FAST, PER_KMH, WIDEST = 25., .25, 60.
# Share of the free ground between two legs of the track that both may use up to the barrier. The rest is a service road.
SHARE = .85
# Metres of width per metre of road. The barrier runs on while the road turns away, and returns at a shallow angle
# (16 degrees), so that a car slides along it.
OPENING, CLOSING = .5, 1/3.5
# Grass beside the shoulder, where a wheel may stray without throwing stones, and grass in front of the barrier.
STRIP, FAR_STRIP = 2., 1.5
# Straights change their width over this distance, longer than a pit straight's garages are apart from its exit.
STRETCH = (150., 320.)


class Corner(NamedTuple):
    """One bend: deck metres of its start and end, inside -1 left or 1 right, speeds in m/s."""
    start: float
    end: float
    inside: int
    approach: float
    slowest: float


class Runoff(NamedTuple):
    """width: metres from shoulder to barrier per deck row and (left, right). trap: inner and outer edge of the gravel
    per row and side, equal where there is none."""
    width: np.ndarray
    trap: np.ndarray
    corners: list


def speeds(distance, signed):
    """Speed of a GT car per row in m/s from the signed curvature. Pure."""
    step = np.diff(distance)
    fast = np.minimum(TOP, np.sqrt(GRIP/np.maximum(abs(signed), 1e-6)))
    for i, s in enumerate(step):
        fast[i+1] = min(fast[i+1], np.sqrt(fast[i]**2+2*s*PULL*(1-(fast[i]/TOP)**2)))
    for i in range(len(step)-1, -1, -1):
        fast[i] = min(fast[i], np.sqrt(fast[i+1]**2+2*step[i]*BRAKING))
    return fast


def corners(distance, signed):
    """The bends a driver brakes or lifts for. Pure."""
    speed = speeds(distance, signed)
    result = []
    for start, end, inside in songwear.bends(distance, signed, RADIUS, SHORTEST):
        before = (distance >= start-APPROACH) & (distance <= start)
        result.append(Corner(start, end, inside, float(speed[before].max()),
                             float(speed[(distance >= start) & (distance <= end)].min())))
    return result


def reach(corner):
    """Metres of run-off outside a corner: more for each km/h that a car has to lose. Pure."""
    return min(WIDEST, FAST+PER_KMH*3.6*max(0., corner.approach-corner.slowest))


def _bump(distance, first, last, height):
    """height between first and last, opening before and closing behind it. Pure."""
    return np.maximum(0., height-OPENING*np.maximum(0., first-distance)-CLOSING*np.maximum(0., distance-last))


def _limited(distance, width):
    """The widest line under width that opens and closes no faster than OPENING. Pure."""
    slope = OPENING*distance
    return np.minimum(np.minimum.accumulate(width-slope)+slope, np.minimum.accumulate((width+slope)[::-1])[::-1]-slope)


def _smooth(distance, values, metres=10.):
    """values averaged over metres to both sides. Pure."""
    even = np.arange(distance[0], distance[-1]+1.)
    count = 2*int(metres)+1
    kernel = np.hanning(count+2)[1:-1]
    level = np.convolve(np.pad(np.interp(even, distance, values), count//2, mode="edge"), kernel/kernel.sum(), "valid")
    return np.interp(distance, even, level)


def _grass(length, rng, circuit):
    """(stations, widths) along a straight's guardrail, near in places and further away in others. Pure."""
    at = [0.]
    while at[-1]+STRETCH[1] < length:
        at.append(at[-1]+rng.uniform(*STRETCH))
    values = rng.uniform(*STRAIGHT, len(at)+1)
    if circuit:
        values[-1] = values[0]
    return np.r_[at, length], values


def _lap(deck, circuit):
    """Rows of the deck with the lap's other end added on both sides, their metres and the index of row 0. Pure."""
    rows = np.arange(len(deck.distance))
    if not circuit:
        return rows, deck.distance, 0
    length = deck.distance[-1]
    # Far enough for a corner's braking zone, its approach and the end of its gravel.
    extra = min(len(rows)-1, int(np.searchsorted(deck.distance, min(length/2, 2*APPROACH))))
    index = np.r_[rows[-1-extra:-1], rows, rows[1:extra+1]]
    lap = np.r_[np.full(extra, -length), np.zeros(len(rows)), np.full(extra, length)]
    return index, deck.distance[index]+lap, extra


def plan(pit, free, seed):
    """The Runoff beside a road. free: metres of free ground beyond both shoulders per deck row. Pure."""
    deck, count = pit.deck, len(pit.deck.distance)
    index, distance, first = _lap(deck, pit.circuit)
    # A closed lap starts again where it ends: lay the rows end to end so that a bend at the seam stays whole.
    centre = deck.centre[index]
    signed = songwear.curvature(distance, centre, deck.right[index])
    found = corners(distance, signed)
    length = deck.distance[-1]
    width, bed = np.empty((len(index), 2)), np.zeros((len(index), 2))
    rng = songorbit._random(seed, "grandprix/runoff")
    room = np.broadcast_to(free, (count, 2))[index]
    inside = [rng.uniform(*INSIDE) for _ in range(len(found))]
    for side, sign in enumerate((-1, 1)):
        base = np.interp(distance % length if pit.circuit else distance, *_grass(length, rng, pit.circuit))
        if pit.circuit:
            base[distance == length] = base[distance == 0.]
        for corner, grass in zip(found, inside):
            if corner.inside == sign:
                base = np.maximum(base, _bump(distance, corner.start, corner.end, grass))
            else:
                bed[:, side] = np.maximum(bed[:, side], _bump(distance, .5*(corner.start+corner.end), corner.end,
                                                               reach(corner)))
        wide = np.minimum(_smooth(distance, np.maximum(base, bed[:, side])), room[:, side])
        width[:, side] = _limited(distance, wide)
        # Gravel fills the wedge and ends in a point where the wedge meets the grass of the straight.
        bed[:, side] = np.clip(1.4*(_smooth(distance, bed[:, side])-STRAIGHT[1]), 0.,
                               np.maximum(0., width[:, side]-STRIP-FAR_STRIP))
    width, bed = width[first:first+count], bed[first:first+count]
    # The apron brings its own strip, and nothing but tarmac leads into it.
    apron = pit.width(deck.distance)/23.5
    width[:, 1] += apron*(songscenery.FIELD-width[:, 1])
    bed[:, 1] *= np.clip((abs(pit.offset(deck.distance))-songpit.ACCESS_END)/30., 0., 1.)
    inner = np.minimum(STRIP, width)
    lap = [c for c in found if not pit.circuit or 0. <= c.start < length]
    return Runoff(width, np.stack((inner, inner+bed), axis=2), lap)
