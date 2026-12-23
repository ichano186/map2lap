import {curveAt, distance, minus, mul, plus, unit, type Vec} from "./curves";
import {cornerOf, cornerTurn, count, explicit, isLap, next, patch, type Knot, type Layout} from "./layout";

/** Inside radius of an ordinary street corner in metres. */
export const CORNER_RADIUS = 6;
// Below five degrees there is no corner to see. Past 150 the legs run back beside each other and the road overlaps itself.
const TURN = [5, 150] as const;
// The two ends stay apart even when the author drags the apex into line with its neighbours.
const MIN_ARM = .25;

interface Leg {far: Vec; room: number; heading: (near: Vec) => Vec}

/** The section before or after a corner, reaching towards its apex. A straight or automatic neighbour aims at the apex, an
 * explicit curve keeps its own end direction. Pure. */
function leg(plan: Layout, k: number, incoming: boolean, at: Vec): Leg | null {
  if (k < 0 || k >= count(plan)) return null;
  const {curve} = plan.nodes[k], j = incoming ? k : next(plan, k);
  const other = cornerOf(plan, j), shape = other >= 0 ? plan.nodes[other].curve : undefined;
  const shared = shape?.kind === "corner";
  const far: Vec = plan.nodes[j], target = shared ? shape.at : far;
  // Two corners divide the road between them. Next to a plain point keep a short piece of the leg.
  const room = distance(at, target) * (shared ? .5 : .95);
  const chord = unit(incoming ? minus(at, target) : minus(target, at));
  return {far, room, heading: near => {
    if (curve.kind === "line" || curve.kind === "auto" || curve.kind === "corner") return chord;
    const part = explicit(curve, incoming ? far : near, incoming ? near : far);
    return part ? curveAt(part, incoming ? 1 : 0).direction : chord;
  }};
}

/** Ends of the corner at index i. An arc's end direction depends on where it ends, so repeat until both agree. Pure. */
function solve(plan: Layout, i: number) {
  const {curve, width} = plan.nodes[i], j = next(plan, i), n = plan.nodes.length;
  if (curve.kind !== "corner") return null;
  const {at} = curve;
  const before = leg(plan, i ? i-1 : isLap(plan) ? n-1 : -1, true, at), after = leg(plan, j, false, at);
  if (!before || !after) return null;
  const half = Math.max(width ?? plan.width, plan.nodes[j].width ?? plan.width)/2;
  const limit = Math.min(before.room, after.room);
  let a = at, b = at, turn = 0, arm = 0;
  for (let k=0; k<60; k++) {
    // Both end points start at the apex, where every leg already has its approximate direction.
    const u = before.heading(a), v = after.heading(b);
    turn = Math.abs(cornerTurn({x:0,y:0}, u, plus(u, v)));
    arm = Math.min(limit, Math.max(MIN_ARM, (curve.radius+half)*Math.tan(Math.min(turn, 179)*Math.PI/360)));
    const start = minus(at, mul(u, arm)), end = plus(at, mul(v, arm));
    const moved = Math.max(distance(a, start), distance(b, end));
    a = start; b = end;
    if (moved < 1e-9) break;
  }
  const used = arm/Math.tan(turn*Math.PI/360)-half;
  const reduced = used < curve.radius-.01;
  return {a, b, turn, at, reduced, radius: reduced ? used : curve.radius};
}

/** The corner that a point belongs to, with the inside radius its legs leave room for. Pure. */
export function cornerInfo(plan: Layout, i: number) {
  const index = cornerOf(plan, i), fit = index < 0 ? null : solve(plan, index);
  return fit && {index, ...fit};
}

/** Put both ends of every corner back on its legs after any edit. Returns the same project if nothing moved. Pure. */
export function settleCorners(plan: Layout): Layout {
  let result = plan;
  // One pass settles corners between straights. A curve joining two corners moves a little when either end does.
  for (let pass=0; pass<8; pass++) {
    const before = result;
    for (let i=0; i<count(result); i++) {
      const fit = result.nodes[i].curve.kind === "corner" && solve(result, i);
      if (!fit) continue;
      for (const [k, {x, y}] of [[i, fit.a], [next(result, i), fit.b]] as const) {
        if (distance(result.nodes[k], {x, y}) > 1e-6) result = patch(result, k, {x, y});
      }
    }
    if (result === before) break;
  }
  return result;
}

/** Replace a point by a corner, or return null where the road cannot turn that way. Pure. */
export function makeCorner(plan: Layout, i: number, radius = CORNER_RADIUS): Layout | null {
  const point = plan.nodes[i];
  if (!point || cornerOf(plan, i) >= 0 || point.gap || plan.nodes.at(i-1)!.gap) return null;
  // Its legs would have to shorten the road that a band stores.
  if ([point, plan.nodes.at(i-1)!].some(p => p.curve.kind === "band")) return null;
  const second: Knot = {...point, id: plan.nextId};
  const nodes = plan.nodes.slice();
  nodes.splice(i, 1, {...point, curve: {kind: "corner", at: {x: point.x, y: point.y}, radius}}, second);
  // Heights along the outgoing section keep their place on it. The one at the point itself stays at the entry.
  const levels = plan.levels.map(k => k.node === point.id && k.t ? {...k, node: second.id} : k);
  const draft = {...plan, nodes, levels, nextId: plan.nextId+1};
  const fit = solve(draft, i);
  return fit && fit.turn >= TURN[0] && fit.turn <= TURN[1] ? settleCorners(draft) : null;
}

export function setCornerRadius(plan: Layout, i: number, radius: number): Layout {
  const index = cornerOf(plan, i), curve = plan.nodes[index]?.curve;
  return curve?.kind === "corner" ? settleCorners(patch(plan, index, {curve: {...curve, radius}})) : plan;
}
