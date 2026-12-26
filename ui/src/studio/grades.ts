import {zeroBand, type BandRow} from "./band";
import {sectionAt, station, type Route} from "./curves";
import {isLap, trace, type Layout} from "./layout";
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
function around(plan: Layout, {knots, lockedSpans}: Elevation, node: number, t: number, limit: number) {
  const spans = lockedSpans(limit/100);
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
    return around(draft, profile(draft, road), node, at, limit);
  };
  const former = profile(plan,road), s = road.sections[i] ? station(road.sections[i],t) : road.length;
  // The old height is an exact starting point when only lifting a mark, or putting the first mark on a hill.
  // A search over the full height of a mountain could otherwise move an untouched point merely by rounding.
  const known = key?.s===s ? key.h : !plan.levels.length ? former.at(s).height : undefined;
  const current = key ? around(plan,former,key.node,key.t,limit) : known===undefined ? 0 : worst(known);
  const cap = Math.max(limit/100,current)+1e-9;
  if (known===h || worst(h) <= cap) return h;
  let calm = known, allowed = cap;
  if (calm===undefined) {
    // A horizontally moved mark may have no legal height. Start at the gentlest one in its new neighbourhood.
    const heights = profile(base,road).knots.map(k=>k.h);
    let low = Math.min(h,...heights), high = Math.max(h,...heights);
    for (let k=0; k<50 && high-low > .001; k++) {
      const a = low+(high-low)/3, b = high-(high-low)/3;
      if (worst(a) <= worst(b)) high = b; else low = a;
    }
    calm = (low+high)/2;
    allowed = Math.max(cap,worst(calm));
  }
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

/** Reset the road itself and every authored mark, including ones on an open circuit's closing section. Pure. */
export function resetHeights(plan: Layout): Layout {
  const nodes=plan.nodes.map(node=>{
    const curve=node.curve.kind==="band" ? zeroBand(node.curve) : node.curve;
    return curve===node.curve ? node : {...node,curve};
  });
  return {...plan,nodes,levels:plan.levels.map(k=>({...k,h:0}))};
}

/** Limit the actual heights where the road has hills between its marks. Between rows the rise is linear.
 * On an adjoining cubic the grade at its middle can reach one and a half times the mean. Pure. */
function flattenRows(plan:Layout, road:Route, first:Elevation, most:number):Layout {
  const ring=isLap(plan), stations=new Map<number,number>();
  for (const part of road.sections) if ("line" in part) {
    part.line.s.forEach((s,i,line)=>stations.set(part.s+s,i+1<line.length ? most : most/1.5));
  }
  for (const {s} of first.keys) {
    if (!stations.has(s) && !("line" in road.sections[sectionAt(road,s).i])) stations.set(s,most/1.5);
  }
  const places=[...stations.keys()].sort((a,b)=>a-b);
  const steps=places.slice(1).map((s,i)=>(s-places[i])*stations.get(places[i])!);
  if (ring) places.pop();
  const heights=places.map(s=>first.at(s).height), bounded=spread(heights,steps,ring), shift=heights[0]-bounded[0];
  places.forEach((s,i)=>stations.set(s,bounded[i]+shift));
  if (ring) stations.set(road.length,heights[0]);
  const nodes=plan.nodes.map((node,i)=>{
    const {curve}=node, part=road.sections[i];
    if (curve.kind!=="band" || !part || !("line" in part)) return node;
    const rows=curve.rows.map(([x,y,,...rest],k):BandRow=>[x,y,stations.get(part.s+part.line.s[k])!,...rest]);
    return {...node,curve:{...curve,rows}};
  });
  // A mark between rows stays on the straight grade between them. Applying its old offset again would bring back the hill.
  const base=profile({...plan,nodes,levels:[]},trace({...plan,nodes})).base;
  const at=new Map(first.keys.map(k=>[k.node+"/"+k.t,stations.get(k.s) ?? base(k.s)]));
  const levels=plan.levels.map(k=>({...k,h:at.get(k.node+"/"+k.t) ?? k.h}));
  return {...plan,nodes,levels};
}

/** Move the height marks as little as it takes to bring the whole road under a limit in percent. The start keeps its height, and
 * so does every mark away from a steep place. Pure. */
export function flatten(plan: Layout, road: Route, limit: number): Layout {
  const first = profile(plan, road), ring = isLap(plan);
  if (!isSteep(first, limit)) return plan;
  if (first.hasRelief) return flattenRows(plan,road,first,limit/100);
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

/** Raise the whole road by so many metres at its start and at its end, and by a steady share in between, so its hills stay. A band keeps
 * its heights in its rows, where a mark would only change the road near it. Pure. */
export function moveHeights(plan: Layout, road: Route, start: number, end: number): Layout {
  const by = (s: number) => start+(end-start)*s/(road.length || 1);
  const {knots,hasRelief,drawnEnds} = profile(plan, road);
  const nodes = !hasRelief ? plan.nodes : plan.nodes.map((node, i) => {
    const {curve} = node, part = road.sections[i];
    if (curve.kind !== "band" || !part || !("line" in part)) return node;
    const {s} = part.line;
    return {...node, curve: {...curve, rows: curve.rows.map((row, k) => [row[0], row[1], row[2]+by(part.s+s[k]), ...row.slice(3)] as unknown as BandRow)}};
  });
  const at = new Map(knots.filter(k => k.node >= 0 && k.s <= road.length).map(k => [k.node+"/"+k.t, k]));
  const levels = plan.levels.map(level => {
    const id = level.node+"/"+level.t, known = at.get(id);
    at.delete(id);
    return {...level, h: level.h+by(known?.s ?? 0)};
  });
  // A drawn end defaults to zero even beside measured hills. It needs a mark
  // to move with the rest of the road, as no row holds its new height.
  for (const {node, t, s, h} of at.values()) {
    if (!hasRelief || drawnEnds.includes(s)) levels.push({node, t, h: h+by(s)});
  }
  return {...plan, nodes, levels};
}

/** Height for one end of the road, as metres to raise it by, that keeps a locked grade. The other end rises by `other`. Pure. */
export function holdClimb(plan: Layout, road: Route, other: number, wanted: number, atStart = false) {
  if (plan.maxGrade===undefined) return wanted;
  // A steady climb adds the same grade to every interval. A steep interval can be improved but never steepened.
  if (!isLap(plan) && !plan.levels.length && road.length && road.sections.every(p=>"line" in p)) {
    const sign=atStart ? -1 : 1, limit=plan.maxGrade/100, by=sign*(wanted-other);
    let lift=by;
    for (const {line:{rows,s}} of road.sections) for (let i=1;i<rows.length;i++) {
      const length=s[i]-s[i-1];
      if (!length) continue;
      const grade=(rows[i][2]-rows[i-1][2])/length;
      const cap=Math.max(limit,Math.abs(grade));
      lift=Math.max((-cap-grade)*road.length,Math.min((cap-grade)*road.length,lift));
    }
    return lift===by ? wanted : other+sign*lift;
  }
  return holdMove(plan,road,other,wanted,by=>atStart ? moveHeights(plan,road,by,other) : moveHeights(plan,road,other,by));
}

/** The most of a wanted move in metres that keeps a locked grade, counted from one that changes no grade. A road that is too steep already
 * may stay as steep as it is. `move` makes the layout, or null where it cannot. Pure. */
export function holdMove(plan: Layout, road: Route, none: number, wanted: number, move: (by: number) => Layout | null): number {
  const {maxGrade} = plan;
  if (maxGrade === undefined) return wanted;
  const worst = (by: number) => {
    const moved = move(by);
    if (!moved) return Infinity;
    // A changed line carries its own heights. The old route still has those from before the move.
    const shape = moved.nodes.some((node, i) => node.curve.kind==="band" && node.curve!==plan.nodes[i]?.curve) ? trace(moved) : road;
    return Math.max(0, ...profile(moved, shape).spans.map(steep));
  };
  // Without a climb of its own the road is as it was.
  const cap = Math.max(maxGrade/100+TOLERANCE/2, worst(none));
  if (worst(wanted) <= cap) return wanted;
  let good = none, bad = wanted;
  for (let k = 0; k < 14; k++) {
    const middle = (good+bad)/2;
    if (worst(middle) <= cap) good = middle; else bad = middle;
  }
  return good;
}
