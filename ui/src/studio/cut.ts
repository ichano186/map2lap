import {point, station, type Route, type Vec} from "./curves";
import {isLap, next, split, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {settleCorners} from "./corners";

/** A place on the road, as a fraction of one section. */
export interface Spot {section: number; t: number}
// A mark this close to a point in metres means the point. It would otherwise leave a stub of road behind.
const SNAP = 1;

const at = (road: Route, {section, t}: Spot) => station(road.sections[section], t);
/** A route is always cut in driving order. On a lap the order says which side goes. Pure. */
const ordered = (plan: Layout, road: Route, a: Spot, b: Spot) => !isLap(plan) && at(road, a) > at(road, b) ? [b, a] : [a, b];

/** The road from one mark forward to the other, for the plan and the length shown. Pure. */
export function stretch(plan: Layout, road: Route, from: Spot, to: Spot) {
  const [a, b] = ordered(plan, road, from, to), start = at(road, a), end = at(road, b);
  const wraps = end < start, points: Vec[] = [point(road.sections[a.section], a.t)];
  const samples = road.sections.flatMap(part => part.samples);
  if (wraps) points.push(...samples.filter(p => p.s > start), ...samples.filter(p => p.s < end));
  else points.push(...samples.filter(p => p.s > start && p.s < end));
  points.push(point(road.sections[b.section], b.t));
  return {points, length: end-start+(wraps ? road.length : 0)};
}

/** What removing this stretch leaves: a shorter route, a route to be joined, or a lap that can be opened or joined. Pure. */
export function cutKind(plan: Layout, from: Spot, to: Spot): "trim" | "join" | "lap" {
  if (isLap(plan)) return "lap";
  const road = trace(plan), [a, b] = ordered(plan, road, from, to);
  return at(road, a) < SNAP || at(road, b) > road.length-SNAP ? "trim" : "join";
}

/** Put a point at a mark without changing the road, or take the one already there. Pure. */
function mark(plan: Layout, {section, t}: Spot) {
  const part = trace(plan).sections[section], s = station(part, t)-part.s;
  if (s < SNAP) return {plan, id: plan.nodes[section].id};
  if (part.length-s < SNAP) return {plan, id: plan.nodes[next(plan, section)].id};
  return {plan: split(plan, section, t), id: plan.nextId};
}

/** Remove the road from one mark forward to the other. On a lap, join keeps it closed and otherwise it becomes a route that
 * starts behind the cut. Null if nothing would be cut or no road would remain. Pure. */
export function cut(plan: Layout, from: Spot, to: Spot, join: boolean): Layout | null {
  const road = trace(plan), lap = isLap(plan), [a, b] = ordered(plan, road, from, to);
  const heights = profile(plan, road), start = heights.at(at(road, a)).height, end = heights.at(at(road, b)).height;
  const first = mark(plan, a), added = first.plan !== plan;
  // The first mark may have divided the section or moved the index of the second one.
  const later = !added || b.section < a.section ? b : b.section > a.section ? {section: b.section+1, t: b.t} :
    b.t > a.t ? {section: b.section+1, t: (b.t-a.t)/(1-a.t)} : {section: b.section, t: b.t/a.t};
  const second = mark(first.plan, later), marked = second.plan;
  if (first.id === second.id) return null;
  const n = marked.nodes.length, i = marked.nodes.findIndex(p => p.id === first.id), j = marked.nodes.findIndex(p => p.id === second.id);
  // Points left on the road, from the end of the cut round to its beginning.
  const kept = new Set<number>();
  if (lap) for (let k = j; ; k = (k+1)%n) { kept.add(k); if (k === i) break; }
  else marked.nodes.forEach((_, k) => { if (k <= i && i > 0 || k >= j && j < n-1) kept.add(k); });
  if (kept.size < 2) return null;
  const closed = lap && join && kept.size >= 3;
  if (lap && join && !closed) return null;
  const order = lap && !join ? [...kept] : [...kept].sort((x, y) => x-y);
  // The cut section belongs to its first point. The point itself stays.
  const nodes = order.map(k => k === i ? {...marked.nodes[k], curve: {kind: "auto" as const}} : marked.nodes[k]);
  const ids = new Set(nodes.map(p => p.id));
  let result: Layout = {...marked, closed, nodes, datum: marked.datum !== undefined && ids.has(marked.datum) ? marked.datum : undefined,
    levels: marked.levels.filter(k => ids.has(k.node) && !(k.node === first.id && k.t))};
  // An open end without a height falls to zero, and a new neighbour changes the slope. Pin the height the road had there.
  if (plan.levels.length) for (const [id, h] of [[first.id, start], [second.id, end]] as const) {
    const k = result.nodes.findIndex(p => p.id === id);
    if (k >= 0) result = setLevel(result, k, 0, h);
  }
  return settleCorners(result);
}
