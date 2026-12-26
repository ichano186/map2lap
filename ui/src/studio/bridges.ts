import {clamp, curveAt, sectionAt, station, type Route} from "./curves";
import {cut} from "./cut";
import {isLap, trace, without, type Knot, type Layout, type Structure} from "./layout";
import {CLEAR, type Ribbon, type Row} from "./road";

/** Metres from the road surface of a bridge to the underside of its girder. */
export const DECK = 1.2;
/** Free height over the road below in metres, as on public roads. A truck is 4 m high. */
export const HEADROOM = 4.5;
/** The ground beside a bridge falls one metre in this many, so an approach bank needs as much room. */
export const BANK_RUN = 1.5;
/** Metres of roof over the free height of a tunnel. */
export const ROOF = .5;
/** Metres from the road surface in a tunnel of the usual height to the top of its roof. */
export const TUBE = CLEAR+ROOF;
/** Free heights that a tunnel can have in metres. Below the least a truck does not fit. */
export const CLEARS = [HEADROOM, 15] as const;
/** Least depth of the ground over a tunnel in metres. */
export const COVER = .5;
/** Verge in metres beside the lower road that the ends of a bridge keep free. */
export const VERGE = 4;

export interface Pass {section: number; t: number; s: number; h: number}
/** Two stretches of the road at one place. Missing metres are negative while there is room to spare. `buried` tells that the lower road
 * is in a tunnel, `depth` the metres missing for one, `rise` what the tilt of both roads takes, and `bridged` that a bridge or a tunnel separates both levels. */
export interface Crossing {upper: Pass; lower: Pass; gap: number; rise: number; missing: number; depth: number; bridged: boolean; buried: boolean}

/** Lay a section on the ground (undefined) or on a structure. Pure. */
export function setStructure(plan: Layout, i: number, structure: Structure | undefined): Layout {
  return {...plan, nodes: plan.nodes.map((node, k): Knot => {
    if (k !== i) return node;
    const free = structure === "tunnel" ? node : without(node, "clear");
    return structure ? {...free, structure} : without(free, "structure");
  })};
}

const box = (rows: Row[]) => rows.reduce((b, {x, y}) => ({x0: Math.min(b.x0, x), x1: Math.max(b.x1, x), y0: Math.min(b.y0, y), y1: Math.max(b.y1, y)}),
  {x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity});
type Box = ReturnType<typeof box>;
const apart = (a: Box, b: Box) => a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1;

/** Every place where the centre line passes over itself, in driving order of the earlier pass. Pure. */
export function crossings({parts, plan, road}: Pick<Ribbon, "parts" | "plan" | "road">): Crossing[] {
  // Runs of a few rows prune long sections before single chords are compared.
  const RUN = 16, runs: {section: number; rows: Row[]; box: Box}[] = [];
  parts.forEach(({rows, gap}, section) => {
    if (!gap) for (let i = 0; i < rows.length-1; i += RUN) {
      const own = rows.slice(i, i+RUN+1);
      runs.push({section, rows: own, box: box(own)});
    }
  });
  const found: Crossing[] = [];
  const place = (a: Row, b: Row, u: number): Pass & {rise: number} => {
    const s = a.s+(b.s-a.s)*u, {i, t} = sectionAt(road, s);
    return {section: i, t, s, h: a.h+(b.h-a.h)*u, rise: Math.abs(a.rise+(b.rise-a.rise)*u)};
  };
  runs.forEach((one, k) => {
    for (let m = k; m < runs.length; m++) {
      const two = runs[m];
      if (apart(one.box, two.box)) continue;
      for (let i = 1; i < one.rows.length; i++) for (let j = m === k ? i+2 : 1; j < two.rows.length; j++) {
        const a = one.rows[i-1], b = one.rows[i], c = two.rows[j-1], d = two.rows[j];
        // Most pairs in the same run lie next to one another along a road. Disjoint chords cannot cross.
        if (Math.max(a.x,b.x)<Math.min(c.x,d.x) || Math.max(c.x,d.x)<Math.min(a.x,b.x) ||
            Math.max(a.y,b.y)<Math.min(c.y,d.y) || Math.max(c.y,d.y)<Math.min(a.y,b.y)) continue;
        const x = b.x-a.x, y = b.y-a.y, p = d.x-c.x, q = d.y-c.y, det = x*q-y*p;
        // Successive chords of a straight differ from parallel only by rounding.
        if (!det || Math.abs(det) < 1e-6*Math.hypot(x, y)*Math.hypot(p, q)) continue;
        const u = ((c.x-a.x)*q-(c.y-a.y)*p)/det, v = ((c.x-a.x)*y-(c.y-a.y)*x)/det;
        // Half open, so a crossing exactly on a shared row counts once.
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        const first = place(a, b, u), second = place(c, d, v), along = Math.abs(second.s-first.s);
        // Neighbouring sections touch at their joint, and a lap at the timing line.
        if (Math.min(along, isLap(plan) ? road.length-along : Infinity) < 1) continue;
        const [upper, lower] = first.h > second.h ? [first, second] : [second, first];
        const gap = upper.h-lower.h, rise = upper.rise+lower.rise, short = rise-gap, tube = parts[lower.section].clear+ROOF, depth = tube+COVER+short;
        const over = parts[upper.section].bridge, buried = parts[lower.section].tunnel;
        // A deck lies right on the roof of a tunnel. A road on the ground, or a second tunnel, needs earth in between.
        const missing = !buried ? DECK+HEADROOM+short : over ? tube+DECK+short : depth;
        found.push({upper, lower, gap, rise, missing, depth, bridged: over || buried, buried});
      }
    }
  });
  return found;
}

/** Metres from a crossing to each end of a bridge or tunnel that also spans the verges and the bank of the other road. Pure. */
export function reachOver(plan: Layout, {upper, lower, gap}: Pick<Crossing, "upper" | "lower" | "gap">, road: Route) {
  const direction = (p: Pass) => curveAt(road.sections[p.section], p.t).direction, a = direction(upper), b = direction(lower);
  // Very flat crossings would ask for an endless bridge. Below 15 degrees the ends stay where they are for 15.
  const sine = Math.max(.26, Math.abs(a.x*b.y-a.y*b.x)), cosine = Math.abs(a.x*b.x+a.y*b.y);
  const width = Math.max(plan.width, ...plan.nodes.map(p => p.width ?? 0))/2;
  return Math.min((width+VERGE+width*cosine)/sine+BANK_RUN*gap, road.length*.4);
}

/** Put the upper road of a crossing on a bridge, or the lower one in a tunnel, that also spans the verges and the bank of the other
 * road. Cuts the road at both ends without moving it. Null where the road is too short for that. Pure. */
export function bridgeOver(plan: Layout, {upper, lower, gap}: Pick<Crossing, "upper" | "lower" | "gap">, road: Route = trace(plan),
  structure: Structure = "bridge"): {plan: Layout; section: number} | null {
  const own = structure === "tunnel" ? lower : upper;
  const reach = reachOver(plan, {upper, lower, gap}, road), lap = isLap(plan), {length} = road;
  let result = plan;
  for (const end of [own.s+reach, own.s-reach]) {
    const s = lap ? (end+length)%length : end;
    if (s <= 0 || s >= length) continue;
    // Cutting keeps the length of the road, so both stations stay valid.
    const now = trace(result), {i, t} = sectionAt(now, s);
    result = cut(result, i, t, now) ?? result;
  }
  const now = trace(result), {i: section} = sectionAt(now, clamp(own.s, 0, length));
  const near = (s: number) => { const d = Math.abs(s-own.s); return Math.min(d, lap ? length-d : Infinity) < reach; };
  now.sections.forEach((part, i) => {
    if (!result.nodes[i].gap && (i === section || near(station(part, .5)))) result = setStructure(result, i, structure);
  });
  return result === plan ? null : {plan: result, section};
}
