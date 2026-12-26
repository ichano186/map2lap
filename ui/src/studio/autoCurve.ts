import {clamp, curveAt, distance, type Geometry, type Vec} from "./curves";

/** Metres that stay free inside the tightest bend. As much as the smallest street corner has. */
export const INSIDE = 2;
const STEPS = 20;

/** The smallest radius along a curve. Pure. */
export function smallest(g: Geometry) {
  if ("line" in g) {
    // Its turn interpolates between measured rows. A tight place can lie between two samples of the usual cubic test.
    let sharpest=0;
    for (const turn of g.line.turn) sharpest=Math.max(sharpest,Math.abs(turn));
    return sharpest ? 1/sharpest : Infinity;
  }
  let radius = Infinity;
  for (let k=0; k<=2*STEPS; k++) radius = Math.min(radius, curveAt(g, k/2/STEPS).radius);
  return radius;
}

/** An automatic curve between two points and the radius that it needs. */
export interface Span {i: number; j: number; need: number}
type Arms = [out: number, into: number];
interface Fit {turns: Map<number, number>; arms: Map<number, Arms>}
const turned = ({x, y}: Vec, by: number) => ({x: x*Math.cos(by)-y*Math.sin(by), y: x*Math.sin(by)+y*Math.cos(by)});

/** How far a cubic from the origin to a chord misses its radius. Plain numbers, since the search below asks many thousand
 * times. `worst` is 0 where the curve has room everywhere. Pure. */
function lack(cx: number, cy: number, need: number, ax: number, ay: number, bx: number, by: number) {
  // Differences of the four control points. Factors of the derivatives cancel down to 2/3.
  const mx = cx-bx-ax, my = cy-by-ay, px = mx-ax, py = my-ay, qx = bx-mx, qy = by-my;
  let sum = 0, worst = 0;
  for (let k=0; k<=STEPS; k++) {
    const t = k/STEPS, u = 1-t;
    const dx = u*u*ax+2*u*t*mx+t*t*bx, dy = u*u*ay+2*u*t*my+t*t*by, ex = u*px+t*qx, ey = u*py+t*qy;
    const speed = dx*dx+dy*dy, miss = need*2/3*Math.abs(dx*ey-dy*ex)/(speed*Math.sqrt(speed)+1e-12)-1;
    if (miss > 0) { sum += miss*miss; if (miss > worst) worst = miss; }
  }
  return {sum, worst};
}

/** Turn directions and stretch control arms by as little as gives every curve of one group its room. Pure. */
function search(nodes: readonly Vec[], tangents: readonly Vec[], spans: Span[], movable: number[]): Fit {
  const heading = new Map(spans.flatMap(({i, j}) => [i, j]).map(i => [i, Math.atan2(tangents[i].y, tangents[i].x)]));
  const turns = new Map(movable.map(i => [i, 0])), stretch = spans.map((): Arms => [0, 0]);
  const chords = spans.map(({i, j}) => distance(nodes[i], nodes[j]));
  const cost = (k: number) => {
    const {i, j, need} = spans[k], [out, into] = stretch[k], a = turns.get(i) ?? 0, b = turns.get(j) ?? 0;
    const from = heading.get(i)!+a, to = heading.get(j)!+b, first = chords[k]/3*Math.exp(out), last = chords[k]/3*Math.exp(into);
    const {sum, worst} = lack(nodes[j].x-nodes[i].x, nodes[j].y-nodes[i].y, need,
      first*Math.cos(from), first*Math.sin(from), last*Math.cos(to), last*Math.sin(to));
    return 40*sum/STEPS+20*worst*worst+.05*(a*a+b*b+out*out+into*into);
  };
  const values = [
    ...movable.map(i => ({touched: spans.flatMap((s, k) => s.i === i || s.j === i ? [k] : []), limit: 1.6,
      get: () => turns.get(i)!, set: (v: number) => { turns.set(i, v); }})),
    ...spans.flatMap((_, k) => [0, 1].map(end => ({touched: [k], limit: 1.4,
      get: () => stretch[k][end], set: (v: number) => { stretch[k][end] = v; }}))),
  ];
  // One value at a time. The steps start small: a larger one can land in another solution, and the road would jump
  // while its author moves a point by a few centimetres.
  for (let step=.05; step>.0005; step*=.6) for (let round=0; round<25; round++) {
    let moved = false;
    for (const {touched, limit, get, set} of values) {
      const start = get();
      let best = start, least = 0;
      for (const k of touched) least += cost(k);
      for (const v of [start-step, start+step]) {
        set(clamp(v, -limit, limit));
        let value = 0;
        for (const k of touched) value += cost(k);
        if (value < least-1e-9) { best = get(); least = value; }
      }
      set(best);
      moved ||= best !== start;
    }
    if (!moved) break;
  }
  return {turns, arms: new Map(spans.map(({i}, k) => [i, [chords[k]/3*Math.exp(stretch[k][0]), chords[k]/3*Math.exp(stretch[k][1])]]))};
}

// Every view and check traces the same layout again, and an edit leaves most bends alone. Remember the latest fits.
const known = new Map<string, Fit>();
const KEEP = 512;
// A bend has a few points. A longer row of tight curves is the tremor of a hand, and no direction helps there.
const GROUP = 32;
function fit(nodes: readonly Vec[], tangents: readonly Vec[], spans: Span[], movable: number[]): Fit {
  const key = spans.map(({i, j, need}) => [i, j, need, nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y,
    tangents[i].x, tangents[i].y, tangents[j].x, tangents[j].y].join()).join(";")+"|"+movable.join();
  let result = known.get(key);
  if (!result) {
    if (known.size >= KEEP) known.delete(known.keys().next().value!);
    known.set(key, result = search(nodes, tangents, spans, movable));
  }
  return result;
}

/** Give automatic curves the room that the road needs. Where one is tighter than that, its points turn their direction and its
 * control arms change length, as little as it takes. All other curves stay exactly as they were. `free` tells the points
 * whose direction no straight, arc or handle prescribes. Changes `tangents` and returns the new arms by section. */
export function makeRoom(nodes: readonly Vec[], tangents: Vec[], spans: Span[], free: (i: number) => boolean): Map<number, Arms> {
  const arms = new Map<number, Arms>();
  const real = spans.filter(({i, j}) => distance(nodes[i], nodes[j]) > 1e-6);
  const tight = real.filter(({i, j, need}) => {
    const a = nodes[i], b = nodes[j], u = tangents[i], v = tangents[j], arm = distance(a, b)/3;
    return lack(b.x-a.x, b.y-a.y, need, u.x*arm, u.y*arm, v.x*arm, v.y*arm).worst > 0;
  });
  if (!tight.length) return arms;
  // Neighbours share a direction with the tight curves, so they are part of the search.
  const near = new Set(tight.flatMap(({i, j}) => [i, j]).filter(free));
  const group = [...new Set([...tight, ...real.filter(({i, j}) => near.has(i) || near.has(j))])].sort((a, b) => a.i-b.i);
  // Bends that share no turning point have nothing to do with each other.
  while (group.length) {
    const own = [group.shift()!];
    for (let k=0; k<own.length; k++) for (let m=group.length-1; m>=0; m--) {
      const a = own[k], b = group[m];
      if ([a.i, a.j].some(i => near.has(i) && (i === b.i || i === b.j))) own.push(...group.splice(m, 1));
    }
    if (own.length > GROUP) continue;
    own.sort((a, b) => a.i-b.i);
    const movable = [...new Set(own.flatMap(({i, j}) => [i, j]).filter(i => near.has(i)))];
    const result = fit(nodes, tangents, own, movable);
    for (const [i, by] of result.turns) tangents[i] = turned(tangents[i], by);
    for (const [i, pair] of result.arms) arms.set(i, pair);
  }
  return arms;
}
