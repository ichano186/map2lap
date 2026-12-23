import {crossings} from "./bridges";
import {fitArc, settle} from "./arcs";
import {angle, curveAt, minus, mul, norm, type Curve, type Route} from "./curves";
import {applyCurve, count, handles, isLap, next, trace, type Layout, type TrackShape} from "./layout";
import {profile} from "./profile";
import {ribbon, type Ribbon} from "./road";
import type {StartProblem} from "./startPit";

export type Problem = StartProblem | {kind: "gap"; section: number} | {kind: "kink"; point: number} | {kind: "fold"; section: number}
  // A crossing in one level, or a bridge or tunnel without enough height between both roads. The section is the upper one.
  | {kind: "crossing"; section: number; t: number; other: number; missing: number; depth: number; bridged: boolean; buried: boolean};
type Crossed = Extract<Problem, {kind: "crossing"}>;
// Rounding of the heights at a bridge that was set to the exact limit, in metres.
const SLACK = .01;
// One degree is a step of 17 cm in ten metres. A driver feels more than that in the steering.
const KINK = 1;

const previous = (plan: TrackShape, i: number) => i ? i-1 : isLap(plan) ? plan.nodes.length-1 : -1;

/** Heading change in degrees where two sections meet at a point. Zero at the ends of a route. Pure. */
export function jointAngle(plan: TrackShape, i: number, road: Route = trace(plan)) {
  const before = road.sections[previous(plan, i)], after = road.sections[i];
  return before && after ? angle(curveAt(before, 1).direction, curveAt(after, 0).direction) : 0;
}

/** Points where the road changes direction without a curve. The ends of a gap do not count. Pure. */
export function kinks(plan: TrackShape, road: Route = trace(plan)) {
  return plan.nodes.map((_, i) => i).filter(i => !plan.nodes[i].gap && !plan.nodes[previous(plan, i)]?.gap && Math.abs(jointAngle(plan, i, road)) > KINK);
}

/** Everything the author should look at, in driving order within each kind. A fold that a kink causes is not repeated. Pure. */
export function problems(plan: TrackShape, road: Route, surface: Ribbon): Problem[] {
  return [...road.sections.flatMap((_, section) => plan.nodes[section].gap ? [{kind: "gap" as const, section}] : []),
    ...kinks(plan, road).map(point => ({kind: "kink" as const, point})),
    ...surface.parts.flatMap(({folds}, section) => folds ? [{kind: "fold" as const, section}] : []),
    // Bands are roads that exist. Where one passes itself there is a junction, or a bridge whose heights are those of the ground.
    ...crossings(surface).filter(c => [c.upper, c.lower].some(({section}) => plan.nodes[section].curve.kind !== "band") && (!c.bridged || c.missing > SLACK)).map(({upper, lower, missing, depth, bridged, buried}): Crossed =>
      ({kind: "crossing", section: upper.section, t: upper.t, other: lower.section, missing, depth, bridged, buried}))];
}

/** The problems of a layout on its own. Pure. */
export function troubles(plan: Layout) {
  const road = trace(plan);
  return problems(plan, road, ribbon(plan, road, profile(plan, road)));
}

/** Make the road continue through a point. A neighbouring arc adapts first, otherwise the longer section bends. Each suggestion must
 * solve this joint without causing a new problem. Null where neither works. Pure. */
export function smoothJoint(plan: Layout, i: number): Layout | null {
  const road = trace(plan), k = previous(plan, i);
  if (Math.abs(jointAngle(plan, i, road)) <= KINK) return null;
  const before = road.sections[k], after = road.sections[i];
  const incoming = curveAt(before, 1).direction, outgoing = curveAt(after, 0).direction;
  const drafts: Layout[] = [];
  for (const section of [i, k]) if (plan.nodes[section].curve.kind === "arc") drafts.push(settle(fitArc(plan, section)));
  const bend = (section: number) => {
    const {kind} = plan.nodes[section].curve;
    if (kind === "corner" || kind === "band") return;
    const curve = handles(road.sections[section]);
    const shape: Curve = section === i ? {...curve, out: mul(incoming, norm(curve.out))} : {...curve, in: mul(outgoing, -norm(curve.in))};
    drafts.push(settle(applyCurve(plan, section, shape)));
  };
  for (const section of before.length >= after.length ? [k, i] : [i, k]) bend(section);
  const old = troubles(plan).length;
  return drafts.find(draft => {
    const left = troubles(draft);
    return left.length < old && !left.some(p => p.kind === "kink" && p.point === i);
  }) ?? null;
}

/** Points whose turn a corner could take over from a folded section. The sharper end comes first. Pure. */
export function foldEnds(plan: Layout, section: number) {
  const bend = (i: number) => {
    const p = plan.nodes[previous(plan, i)], q = plan.nodes[i], r = i < count(plan) ? plan.nodes[next(plan, i)] : undefined;
    return p && r ? Math.abs(angle(minus(q, p), minus(r, q))) : 0;
  };
  return [section, next(plan, section)].sort((a, b) => bend(b)-bend(a));
}
