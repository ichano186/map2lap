import type {Route} from "./curves";
import {isLap, type Layout} from "./layout";
import {dropLevel, profile, setLevel, type Elevation, type HeightKey} from "./profile";
import type {Ribbon} from "./road";

/** Steepest grade that the lock allows, in percent. Steeper than 40 is a ramp and no road. */
export const GRADE = [1, 40] as const;
export const GRADE_START = 10;
// Two hundredths of a percent are rounding, not a hill.
const TOLERANCE = 2e-4;

type Span = Elevation["spans"][number];
const steep = (span: Span) => Math.max(span.climb, -span.descent);

/** Whether a grade as a fraction is over the limit in percent. Pure. */
export const over = (grade: number, limit?: number) => limit !== undefined && Math.abs(grade) > limit/100+TOLERANCE;
/** Whether any place of the profile is over the limit. Pure. */
export const isSteep = ({spans}: Pick<Elevation, "spans">, limit?: number) => spans.some(span => over(steep(span), limit));

/** Steepest place of the road that is really there. Null on a level road. Pure. */
export function steepest(surface: Ribbon) {
  let best = {s: 0, grade: 0};
  for (const {gap, rows} of surface.parts) if (!gap) for (const {s, grade} of rows) if (Math.abs(grade) > Math.abs(best.grade)) best = {s, grade};
  return best.grade ? best : null;
}

/** Steepest grade that a mark takes part in. Its height changes the slope at both neighbours, and so the spans behind them too. */
function around(plan: Layout, {knots, spans}: Elevation, node: number, t: number) {
  const k = knots.findIndex(key => key.node === node && key.t === t), n = spans.length;
  return Math.max(...[k-2, k-1, k, k+1].map(i => isLap(plan) ? (i+n)%n : i).map(i => spans[i] ? steep(spans[i]) : 0));
}

/** Height for a new or moved mark that keeps the road within the limit in percent. A place that is too steep already may stay as
 * steep as it is, so it can be improved step by step. Without a limit the wanted height holds. Pure. */
export function holdLevel(plan: Layout, road: Route, limit: number | undefined, {i, t, h}: {i: number; t: number; h: number}, key?: HeightKey): number {
  if (limit === undefined || !road.length) return h;
  const base = key ? dropLevel(plan, key) : plan;
  const worst = (height: number) => {
    const draft = setLevel(base, i, t, height), {node, t: at} = draft.levels.at(-1)!;
    return around(draft, profile(draft, road), node, at);
  };
  const cap = Math.max(limit/100, key ? around(plan, profile(plan, road), key.node, key.t) : 0)+1e-9;
  if (worst(h) <= cap) return h;
  // Find the gentlest height first. From there the road only gets steeper towards the wanted one.
  const heights = profile(base, road).knots.map(k => k.h);
  let low = Math.min(h, ...heights), high = Math.max(h, ...heights);
  for (let k=0; k<50 && high-low > .001; k++) {
    const a = low+(high-low)/3, b = high-(high-low)/3;
    if (worst(a) <= worst(b)) high = b; else low = a;
  }
  const calm = (low+high)/2, allowed = Math.max(cap, worst(calm));
  let good = calm, bad = h;
  for (let k=0; k<30 && Math.abs(bad-good) > .001; k++) {
    const middle = (good+bad)/2;
    if (worst(middle) <= allowed) good = middle; else bad = middle;
  }
  // Decimetres, as the mouse sets them, on the gentle side.
  const round = (h > calm ? Math.floor(good*10) : Math.ceil(good*10))/10;
  return (round-calm)*(good-round) >= 0 ? round : good;
}

/** Heights closest to the given ones whose steps stay within bounds. Peaks sink and valleys rise by the same amount. Pure. */
function spread(heights: number[], steps: number[], ring: boolean) {
  const n = heights.length, low = heights.slice(), high = heights.slice();
  const link = (a: number, b: number, step: number) => {
    low[b] = Math.min(low[b], low[a]+step);
    high[b] = Math.max(high[b], high[a]-step);
  };
  // On a lap the second round carries the first one across the timing line.
  for (let round=0; round < (ring ? 2 : 1); round++) {
    for (let i=0; i<steps.length; i++) link(i, (i+1)%n, steps[i]);
  }
  for (let round=0; round < (ring ? 2 : 1); round++) {
    for (let i=steps.length-1; i>=0; i--) link((i+1)%n, i, steps[i]);
  }
  return low.map((v, i) => (v+high[i])/2);
}

/** Move the height marks as little as it takes to bring the whole road under a limit in percent. The start keeps its height, and
 * so does every mark away from a steep place. Pure. */
export function flatten(plan: Layout, road: Route, limit: number): Layout {
  const first = profile(plan, road), ring = isLap(plan);
  if (!isSteep(first, limit)) return plan;
  // A lap repeats its first mark at the end.
  const marks = ring ? first.knots.slice(0, -1) : first.knots, most = limit/100;
  const lengths = first.spans.map(({from, to}) => to-from), steps = lengths.map(length => length*most);
  let result = plan;
  for (let k=0; k<80; k++) {
    const heights = spread(marks.map(m => m.h), steps, ring), shift = marks[0].h-heights[0];
    const levels = plan.levels.slice();
    marks.forEach((mark, i) => {
      const h = heights[i]+shift;
      if (Math.abs(h-mark.h) < .005) return;
      const at = levels.findIndex(key => key.node === mark.node && key.t === mark.t);
      if (at < 0) levels.push({node: mark.node, t: mark.t, h}); else levels[at] = {...levels[at], h};
    });
    result = {...plan, levels};
    const next = profile(result, road);
    if (!isSteep(next, limit)) break;
    // The road swings into a climb, which makes its middle up to one and a half times as steep as height over distance.
    next.spans.forEach((span, i) => {
      if (steep(span) <= most) return;
      const rise = Math.abs(next.knots[i+1].h-next.knots[i].h);
      steps[i] = Math.max(lengths[i]*most/1.5, Math.min(steps[i], rise)*most/steep(span)*.998);
    });
  }
  return result;
}
