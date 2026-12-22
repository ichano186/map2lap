import {angle, biarc, clamp, curveAt, distance, minus, mul, point, plus, sweepOf, type ArcFit, type Curve, type Section, type Vec} from "./curves";
import {settleCorners} from "./corners";
import {applyCurve, count, dragCurve, explicit, isLap, next, trace, type Layout} from "./layout";

type Arc = Extract<Curve, {kind: "arc"}>;
type Ends = [Vec | null, Vec | null];
// The two radii of an arc may differ as far as this allows. Beyond it one of them is only a kink with a name.
const RATIO = [.02, 50] as const;
// The larger part of a circle has no join that two circles below 180 degrees could share.
const HALF = 85;

/** Directions that the neighbours prescribe at both ends of a section. Null beside an automatic one, a gap and at the end of a
 * route, which all leave the arc free. Pure. */
function prescribed(plan: Layout, i: number): Ends {
  const read = (k: number, t: number) => {
    const node = k >= 0 && k < count(plan) && k !== i ? plan.nodes[k] : undefined;
    const part = node && !node.gap && explicit(node.curve, node, plan.nodes[next(plan, k)]);
    return part ? curveAt(part, t).direction : null;
  };
  return [read(i ? i-1 : isLap(plan) ? plan.nodes.length-1 : -1, 1), read(isLap(plan) ? next(plan, i) : i+1, 0)];
}

/** The number stays inside the range of the angle field. An S has no angle of its own. */
const shown = (sweep: number, old: number) => (sweep || old) < 0 ? -clamp(-sweep, 1, 330) : clamp(sweep, 1, 330);
const near = (a: Vec, b: Vec) => distance(a, b) < 1e-9;

/** Try values of ln(ratio) and refine around the best one. The start wins a tie. Pure. */
function search(start: number, limit: number, cost: (x: number) => number) {
  const step = limit/20;
  let best = start, least = cost(start)*.999-1e-9;
  const visit = (x: number) => {
    const value = Math.abs(x) <= limit ? cost(x) : Infinity;
    if (value < least) { best = x; least = value; }
  };
  for (let k=-20; k<=20; k++) visit(k*step);
  for (let width=step/2; width>1e-5; width/=2) for (const x of [best-width, best+width]) visit(x);
  return best;
}

/** The ratio that keeps the tighter of the two radii as wide as possible. Pure. */
function widest(a: Vec, b: Vec, ends: [Vec, Vec]) {
  return Math.exp(search(0, 2, x => {
    const part = biarc(a, b, ...ends, Math.exp(x));
    return 1/Math.min(curveAt(part, 0).radius, curveAt(part, 1).radius);
  }));
}

/** Arc of a section for the given directions: both make two radii, one sets the angle of a single circle. Pure. */
function fitted(plan: Layout, i: number, curve: Arc, [from, to]: Ends, pulled?: number): Arc {
  const a = plan.nodes[i], b = plan.nodes[next(plan, i)], chord = minus(b, a);
  if (from && to) {
    const ends: [Vec, Vec] = [from, to], fit: ArcFit = pulled ? {ratio: pulled, ends, pulled: true} : {ratio: widest(a, b, ends), ends};
    return {kind: "arc", sweep: shown(sweepOf(biarc(a, b, ...ends, fit.ratio)), curve.sweep), fit};
  }
  const sweep = from ? 2*angle(from, chord) : to ? 2*angle(chord, to) : curve.sweep;
  return {kind: "arc", sweep: shown(sweep, curve.sweep), fit: {ratio: 1}};
}

/** Let an arc follow its neighbours, which keep their shape. Pure. */
export function fitArc(plan: Layout, i: number): Layout {
  const {curve} = plan.nodes[i];
  return curve.kind === "arc" ? applyCurve(plan, i, fitted(plan, i, curve, prescribed(plan, i))) : plan;
}

/** Bring every following arc back to its neighbours. An end that became free keeps its direction. Pure. */
function settleArcs(plan: Layout): Layout {
  let result = plan;
  for (let i=0; i<count(result); i++) {
    const {curve, gap} = result.nodes[i];
    if (curve.kind !== "arc" || !curve.fit || gap) continue;
    const {ratio, ends, pulled} = curve.fit, own = prescribed(result, i);
    if (!own[0] && !own[1]) continue;
    const next = fitted(result, i, curve, ends ? [own[0] ?? ends[0], own[1] ?? ends[1]] : own, pulled && ratio);
    const wanted = next.fit?.ends;
    // The search ends on a value that a reversed or reloaded track may miss by a hair.
    const close = !wanted || Math.abs(Math.log(next.fit!.ratio/ratio)) < 1e-3;
    const same = close && Math.abs(next.sweep-curve.sweep) < (wanted ? .1 : 1e-7) && !wanted === !ends && (!wanted || !ends || near(wanted[0], ends[0]) && near(wanted[1], ends[1]));
    if (!same) result = applyCurve(result, i, next);
  }
  return result;
}

/** Everything that follows from an edit: corners back on their legs, arcs back to their neighbours. Returns the same project if
 * nothing moved. Pure. */
export function settle(plan: Layout): Layout {
  let result = plan;
  // A corner moves the end of an arc, which can turn the next one. Both agree after a few rounds.
  for (let pass=0; pass<8; pass++) {
    const before = result;
    result = settleArcs(settleCorners(result));
    if (result === before) break;
  }
  return result;
}

/** Whether a bend starts and ends on different radii. Pure. */
export const twoRadii = (shape: Curve, part: Section) => shape.kind === "spiral" || shape.kind === "arc" && "join" in part
  && Math.abs(curveAt(part, 0).radius/curveAt(part, 1).radius-1) > .005;

/** Direction in which a circle arrives that leaves along a direction and ends at a place. Pure. */
function arrival(from: Vec, chord: Vec) {
  const turn = 2*angle(from, chord)*Math.PI/180, side = {x: -from.y, y: from.x};
  return plus(mul(from, Math.cos(turn)), mul(side, Math.sin(turn)));
}

/** Two circles through a join, leaving along a fixed direction. The rest follows. Null where one would exceed a half circle. */
function through(a: Vec, b: Vec, from: Vec, join: Vec): {to: Vec; ratio: number} | null {
  const middle = arrival(from, minus(join, a)), one = angle(from, minus(join, a)), two = angle(middle, minus(b, join));
  const tangent = (chord: Vec, degrees: number) => distance(chord, {x: 0, y: 0})/2/Math.cos(degrees*Math.PI/180);
  const ratio = tangent(minus(join, a), one)/tangent(minus(b, join), two);
  return Math.max(Math.abs(one), Math.abs(two)) < HALF && ratio > RATIO[0] && ratio < RATIO[1] ?
    {to: arrival(middle, minus(b, join)), ratio} : null;
}

/** Pull an arc without breaking a joint to a fixed neighbour. With one free end the join of two circles follows the pointer.
 * Between two fixed ends it can only slide along, which makes one part tighter and the other wider. Pure. */
export function dragArc(plan: Layout, i: number, t: number, delta: Vec, g: Section = trace(plan).sections[i]): Layout {
  const {curve} = plan.nodes[i];
  if (curve.kind !== "arc" || !delta.x && !delta.y) return plan;
  const own = prescribed(plan, i);
  if (!curve.fit || !own[0] && !own[1]) return dragCurve(plan, i, t, delta, true, g);
  const a = plan.nodes[i], b = plan.nodes[next(plan, i)];
  if (own[0] && own[1]) {
    const target = plus("join" in g ? g.join : point(g, t), delta), ends: [Vec, Vec] = [own[0], own[1]];
    const ratio = search(Math.log(curve.fit.ratio), Math.log(RATIO[1]), x => distance(biarc(a, b, ...ends, Math.exp(x)).join, target));
    return applyCurve(plan, i, fitted(plan, i, curve, own, Math.exp(ratio)));
  }
  // Solve an arc with a free start from its far end.
  const back = !own[0], from = back ? mul(own[1]!, -1) : own[0]!;
  const solve = (join: Vec) => back ? through(b, a, from, join) : through(a, b, from, join);
  const grabbed = "join" in g ? g.join : solve(point(g, t)) ? point(g, t) : point(g, .5);
  let low = 0, found = solve(plus(grabbed, delta));
  // Past the last possible place the road stays there.
  if (!found) for (let k=0, high=1; k<24; k++) {
    const middle = (low+high)/2, fit = solve(plus(grabbed, mul(delta, middle)));
    if (fit) { found = fit; low = middle; } else high = middle;
  }
  if (!found) return plan;
  const ends: Ends = back ? [mul(found.to, -1), own[1]] : [own[0], found.to];
  return applyCurve(plan, i, fitted(plan, i, curve, ends, back ? 1/found.ratio : found.ratio));
}
