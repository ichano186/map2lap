import {bandHeading, onBand, type Band, type BandLine} from "./band";

/** Layout coordinates are metres in plan, +x right, +y down (the AC XZ plane). */
export interface Vec {x: number; y: number}
export type Curve =
  | {kind: "auto" | "line"}
  | {kind: "bezier"; out: Vec; in: Vec} // offsets from the two endpoints
  | {kind: "arc"; sweep: number; fit?: ArcFit} // with a fit it follows its neighbours
  | {kind: "corner"; at: Vec; radius: number} // where the two legs meet, radius of the inside road edge
  | {kind: "spiral"; sweep: number; ratio: number} // signed degrees, radius multiplier per 90 degrees
  | Band; // a line of its own, as an opened track has
/** How an arc meets its neighbours. With the directions at both ends it takes two radii, whose tangent lengths have this ratio.
 * The Studio looks for the best ratio itself until the author pulls the arc or cuts it. */
export interface ArcFit {ratio: number; ends?: [Vec, Vec]; pulled?: true}
export const PHI = (1 + Math.sqrt(5)) / 2;
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
export const plus = (a: Vec, b: Vec) => ({x: a.x + b.x, y: a.y + b.y});
export const minus = (a: Vec, b: Vec) => ({x: a.x - b.x, y: a.y - b.y});
export const mul = (v: Vec, k: number) => ({x: v.x * k, y: v.y * k});
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
export const norm = (v: Vec) => Math.hypot(v.x, v.y);
export const unit = (v: Vec) => mul(v, 1 / (norm(v) || 1));
export const mix = (a: Vec, b: Vec, t: number) => plus(a, mul(minus(b, a), t));
export const right = (v: Vec) => ({x: -v.y, y: v.x});
export const distance = (a: Vec, b: Vec) => norm(minus(a, b));

interface Cubic {a: Vec; b: Vec; c: Vec; d: Vec}
interface Spiral {a: Vec; b: Vec; pole: Vec; arm: Vec; turn: number; growth: number}
/** Two circles that share their direction at the join. The parameter runs evenly along the road, with the join at `at`. */
export interface Biarc {a: Vec; b: Vec; join: Vec; first: Spiral; second: Spiral; at: number}
/** Its parameter runs evenly along the road. */
export interface Banded {a: Vec; b: Vec; line: BandLine}
export type Geometry = Cubic | Spiral | Biarc | Banded;
export interface Sample extends Vec {t: number; s: number}
export type Section = Geometry & {s: number; length: number; samples: Sample[]};
export interface Route {sections: Section[]; length: number}

/** With the endpoints fixed, solve for the pole of z(t) = pole + arm * exp((growth + i turn) t).
 * A zero growth is a circle. Positive turns go right in screen coordinates. Pure. */
export function spiral(a: Vec, b: Vec, sweep: number, ratio: number): Spiral {
  const turn = sweep * Math.PI / 180;
  const growth = Math.log(ratio) * Math.abs(sweep) / 90;
  const chord = minus(b, a), x = Math.exp(growth) * Math.cos(turn) - 1, y = Math.exp(growth) * Math.sin(turn);
  const arm = mul({x: chord.x * x + chord.y * y, y: chord.y * x - chord.x * y}, 1 / (x*x + y*y));
  return {a, b, arm, pole: minus(a, arm), turn, growth};
}

// Below this turn in degrees a circle is drawn as an almost straight one. Its sagitta stays under a micrometre per metre.
const FLAT = 1e-4;
const circle = (a: Vec, b: Vec, sweep: number) => spiral(a, b, Math.abs(sweep) < FLAT ? FLAT : sweep, 1);

/** Two circles from a to b that leave along `from` and arrive along `to`. Each has equal tangents from its ends to where they
 * cross, and `ratio` divides the first length by the second. Of the two solutions the shorter road wins. Pure. */
export function biarc(a: Vec, b: Vec, from: Vec, to: Vec, ratio: number): Biarc {
  const chord = minus(b, a), square = dot(chord, chord);
  const bend = 2*ratio*(1-dot(from, to)), along = dot(chord, plus(mul(from, ratio), to));
  const root = Math.sqrt(Math.max(0, along*along+bend*square));
  const joins = [along+root, along-root].map(q => square/q).filter(d => d && Number.isFinite(d))
    .map(d => mul(plus(plus(a, mul(from, ratio*d)), mul(minus(b, mul(to, d)), ratio)), 1/(1+ratio)));
  let best: Biarc | undefined, shortest = Infinity;
  // Parallel ends straight across the chord have no finite tangents. Two half circles meet on the chord.
  for (const join of joins.length ? joins : [mix(a, b, ratio/(1+ratio))]) {
    // A circle leaves its chord by half its turn.
    const first = circle(a, join, 2*angle(from, minus(join, a))), second = circle(join, b, 2*angle(minus(b, join), to));
    const start = arcLength(first, 1), length = start+arcLength(second, 1);
    if (!best || length < shortest) {
      shortest = length;
      best = {a, b, join, first, second, at: length ? start/length : .5};
    }
  }
  return best!;
}

/** The circle of a two-radius arc at t, and the place on it. Pure. */
const half = (g: Biarc, t: number): [Spiral, number] =>
  t < g.at ? [g.first, t/g.at] : [g.second, g.at < 1 ? (t-g.at)/(1-g.at) : 1];
/** Signed turn of an arc in degrees. Pure. */
export const sweepOf = (g: Spiral | Biarc) => ("join" in g ? g.first.turn+g.second.turn : g.turn)*180/Math.PI;

/** Point on any curve. Pure. */
export function point(g: Geometry, t: number): Vec {
  if (t <= 0) return {x:g.a.x, y:g.a.y};
  if (t >= 1) return {x:g.b.x, y:g.b.y};
  if ("line" in g) { const {x, y} = onBand(g.line, t); return {x, y}; }
  if ("join" in g) return point(...half(g, t));
  if ("pole" in g) {
    const angle = g.turn*t;
    return plus(g.pole, mul(plus(mul(g.arm, Math.cos(angle)), mul(right(g.arm), Math.sin(angle))), Math.exp(g.growth*t)));
  }
  const u = 1-t;
  return plus(plus(mul(g.a, u**3), mul(g.c, 3*t*u*u)), plus(mul(g.d, 3*u*t*t), mul(g.b, t**3)));
}

/** Travel direction and local radius of curvature. Pure. */
export function curveAt(g: Geometry, t: number): {direction: Vec; radius: number; skew?:number} {
  if ("line" in g) { const {direction, turn, skew} = bandHeading(g.line, t); return {direction, radius: turn ? 1/Math.abs(turn) : Infinity,skew}; }
  if ("join" in g) return curveAt(...half(g, t));
  if ("pole" in g) {
    const arm = minus(point(g, t), g.pole);
    return {direction: unit(plus(mul(arm, g.growth), mul(right(arm), g.turn))),
      radius: norm(arm) * Math.hypot(1, g.growth/g.turn)};
  }
  const first = minus(g.c, g.a), mid = minus(g.d, g.c), last = minus(g.b, g.d);
  const left = mix(first, mid, t), end = mix(mid, last, t);
  const d = mul(mix(left, end, t), 3), dd = mul(minus(end, left), 6);
  const cross = Math.abs(dot(right(d), dd));
  return {direction: unit(norm(d) ? d : minus(g.b, g.a)), radius: cross ? norm(d)**3 / cross : Infinity};
}

/** Control points for a cubic. Pure. */
export function handlePair(g: Geometry): [Vec, Vec] | null {
  if ("line" in g && g.line.bend) return [plus(g.a,g.line.bend.out),plus(g.b,g.line.bend.in)];
  return "c" in g ? [g.c, g.d] : null;
}

/** Whether the author can drag a pair of cubic control points on this shape. Pure. */
export const manual = (curve:Curve) => curve.kind==="bezier" || curve.kind==="band" && !!curve.bend;

/** Arc length up to t on a spiral, including a constant radius, and on two circles. Pure. */
function arcLength(g: Spiral | Biarc, t: number): number {
  if ("join" in g) return t*(arcLength(g.first, 1)+arcLength(g.second, 1));
  const speed = norm(g.arm) * Math.hypot(g.turn, g.growth);
  return speed * (g.growth ? Math.expm1(g.growth*t)/g.growth : t);
}

/** Shared polyline for drawing, picking, the profile and 3D. Pure. */
export function sample(g: Geometry, s: number, limit: number): Section {
  if ("line" in g) {
    const {rows, s: own, length} = g.line;
    // Every row counts. Cuts and height marks lie between them as well.
    return {...g, s, length, samples: rows.map(([x, y], i) => ({x, y, t: length ? own[i]/length : 0, s: s+own[i]}))};
  }
  const round = "pole" in g || "join" in g;
  const bound = round ? arcLength(g, 1) : distance(g.a, g.c) + distance(g.c, g.d) + distance(g.d, g.b);
  // The maximum cubic chord error is bounded by max |p''| / (8 * steps²).
  // Aim for 2.5 cm, under one pixel at the closest plan zoom. A spiral gets a sample per degree.
  const second = round ? 0 : 6*Math.max(norm(minus(minus(g.a,g.c),minus(g.c,g.d))),
    norm(minus(minus(g.b,g.d),minus(g.d,g.c))));
  const detail = "join" in g ? (Math.abs(g.first.turn)+Math.abs(g.second.turn))*180/Math.PI :
    "turn" in g ? Math.abs(g.turn)*180/Math.PI : Math.sqrt(second/(8*.025));
  const steps = clamp(Math.ceil(Math.max(bound/3,detail)),16,limit);
  const samples: Sample[] = [];
  let length = 0;
  for (let i=0; i<=steps; i++) {
    const t = i/steps, p = point(g, t);
    if (round) length = arcLength(g, t);
    else if (i) length += distance(samples[i-1], p);
    samples.push({...p, t, s: s + length});
  }
  return {...g, s, length, samples};
}

/** Distance from the start of the layout for parameter t on a section. Pure. */
export function station(part: Section, t: number) {
  if ("line" in part) return part.s + part.length*t;
  if ("pole" in part || "join" in part) return part.s + arcLength(part, t);
  const x = t * (part.samples.length-1), i = clamp(Math.floor(x), 0, part.samples.length-2);
  return part.samples[i].s + (part.samples[i+1].s - part.samples[i].s) * (x-i);
}

/** Index of the last sample starting on or before distance s. Pure. */
export function indexAt(values: readonly {s: number}[], s: number) {
  let lo = 0, hi = values.length;
  while (hi > lo+1) {
    const mid = (lo+hi) >> 1;
    if (values[mid].s <= s) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Section, parameter and plan position at distance s on a non-empty route. Pure. */
export function sectionAt(route: Route, s: number) {
  const i = indexAt(route.sections, s), part = route.sections[i];
  const k = Math.min(indexAt(part.samples, s), part.samples.length - 2);
  const a = part.samples[k], b = part.samples[k+1];
  let t = a.t + (b.t - a.t) * clamp((s - a.s) / (b.s - a.s || 1), 0, 1);
  if ("pole" in part && part.growth && part.length) {
    const fraction = clamp((s-part.s)/part.length,0,1);
    t = fraction===1 ? 1 : Math.log1p(fraction*Math.expm1(part.growth))/part.growth;
  }
  return {i, t, position: point(part, t)};
}

/** Closest point on a chord for hit testing and freehand simplification. Pure. */
export function project(p: Vec, a: Vec, b: Vec) {
  const segment = minus(b, a);
  const t = clamp(dot(minus(p, a), segment) / (dot(segment, segment) || 1), 0, 1);
  return {t, distance: distance(p, mix(a, b, t))};
}

/** Nearest curve sample interval to a mouse position on the selected section. Pure. */
export function nearest(part: Section, p: Vec) {
  let best = Infinity, at = 0;
  for (let k=1; k<part.samples.length; k++) {
    const a = part.samples[k-1], b = part.samples[k], hit = project(p, a, b);
    if (hit.distance < best) {
      best = hit.distance;
      at = a.t + (b.t-a.t)*hit.t;
    }
  }
  return at;
}

/** Signed angle between two directions in screen coordinates. Pure. */
export function angle(a: Vec, b: Vec) {
  return Math.atan2(dot(right(a),b),dot(a,b))*180/Math.PI;
}

/** Start a circular or spiral replacement at the bend's total heading change.
 * A straight has no preferred bend, so offer a quarter turn. Pure. */
export function suggestedSweep(part: Section) {
  if ("turn" in part || "join" in part) return sweepOf(part);
  let previous = curveAt(part,0).direction, turn = 0, deviation = 0;
  for (const {t} of part.samples) {
    const dir = curveAt(part,t).direction;
    const change = angle(previous,dir);
    deviation+=Math.abs(change);
    turn+=change;
    previous=dir;
  }
  if (deviation<1e-6) return 90;
  return (turn<0 ? -1 : 1)*clamp(Math.round(Math.abs(turn)),1,330);
}

/** A circle through a, the dragged position and b sweeps twice the turn between the two chords.
 * For a logarithmic spiral also solve for the new parameter at the cursor with the factor held fixed. Pure. */
export function sweepThrough(a: Vec, b: Vec, target: Vec, ratio: number, t: number, old: number) {
  const turn = 2*angle(minus(target,a),minus(b,target));
  const sign = Math.abs(turn)<1e-8 ? Math.sign(old) : Math.sign(turn);
  const bounded = (v:number) => sign*clamp(sign*v,1,330);
  let sweep = bounded(turn);
  if (ratio===1 || Math.abs(turn)<1) return sweep;
  let best = sweep, error = Infinity;
  for (let i=0; i<8; i++) {
    const at = (u:number, degrees:number) => point(spiral(a,b,degrees,ratio),u);
    const p = at(t,sweep), delta = minus(target,p);
    if (norm(delta)<error) { best=sweep; error=norm(delta); }
    if (error<1e-5) break;
    const du = mul(minus(at(t+.00001,sweep),p),1e5);
    const ds = mul(minus(at(t,sweep+.001),p),1000);
    const det = dot(right(du),ds);
    if (Math.abs(det)<1e-10) break;
    t=clamp(t+dot(right(delta),ds)/det,.0001,.9999);
    sweep=bounded(sweep+dot(right(du),delta)/det);
  }
  return best;
}
