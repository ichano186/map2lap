import {clamp, indexAt, station, type Route} from "./curves";
import {isLap, type Layout, type Level, type TrackShape} from "./layout";

export interface HeightKey extends Level {s: number}

/** Keep an elevation mark independent of the number of plan points. Pure. */
export function setLevel(plan: Layout, i: number, t: number, h: number): Layout {
  const end = t >= 1, node = plan.nodes[end ? (i+1) % plan.nodes.length : i].id;
  const key = {node, t:end ? 0 : t, h};
  return {...plan, levels:[...plan.levels.filter(k => k.node !== node || k.t !== key.t), key]};
}

export function dropLevel(plan: Layout, key: Level): Layout {
  return {...plan, levels:plan.levels.filter(k => k.node !== key.node || k.t !== key.t)};
}

/** At least this much road follows a height mark on a band, in metres, and this much for every metre of change: 5 % of grade at most. */
const REACH = 60, SPREAD = 30;

/** Heights and grades that the bands of a road bring along. Between two bands the road leads from one height to the other. */
interface Base {s: number[]; h: number[]; inside: boolean[]; length: number; lap: boolean; drawn?: Set<number>}
const NO_BASE = {height: 0, grade: 0};
const bases = new WeakMap<Route, Base | null>();
function baseOf(road: Route, lap: boolean) {
  let base = bases.get(road);
  if (base === undefined) {
    const s: number[] = [], h: number[] = [], inside: boolean[] = [];
    for (const part of road.sections) if ("line" in part) {
      const {line} = part, again = s.length > 0 && Math.abs(s.at(-1)!-part.s) < 1e-9 && Math.abs(h.at(-1)!-line.rows[0][2]) < 1e-9;
      if (again) inside[inside.length-1] = true;
      for (let i = again ? 1 : 0; i<line.rows.length; i++) { s.push(part.s+line.s[i]); h.push(line.rows[i][2]); inside.push(i < line.rows.length-1); }
    }
    base = s.length ? {s, h, inside, length: road.length, lap} : null;
    bases.set(road, base);
  }
  return base;
}
/** The same road with the height marks beside its bands. There they do not change a given height but are the only ones. Pure. */
function withMarks(base: Base, marks: {s: number; h: number}[]): Base {
  const {s, h, inside, length, lap} = base, n = s.length;
  const free = marks.filter(m => m.s >= 0 && m.s <= length && !(lap && m.s === length)).filter(m => {
    let i = n-1;
    while (i >= 0 && s[i] > m.s+1e-6) i--;
    return !(i >= 0 && (inside[i] || m.s-s[i] < 1e-6)) && !(i+1 < n && s[i+1]-m.s < 1e-6);
  });
  if (!free.length) return base;
  const all = [...s.map((at, i) => ({s: at, h: h[i], inside: inside[i], drawn: false})), ...free.map(m => ({s: m.s, h: m.h, inside: false, drawn: true}))]
    .sort((a, b) => a.s-b.s);
  return {s: all.map(p => p.s), h: all.map(p => p.h), inside: all.map(p => p.inside), length, lap,
    drawn: new Set(all.flatMap((p, i) => p.drawn ? [i] : []))};
}
function baseAt(base: Base | null, at: number): {height: number; grade: number} {
  if (!base) return NO_BASE;
  const {s, h, inside, length, lap, drawn} = base, n = s.length, rise = (i: number) => (h[i+1]-h[i])/(s[i+1]-s[i] || 1);
  let i = -1, hi = n;
  while (hi > i+1) { const mid = (i+hi) >> 1; if (s[mid] <= at) i = mid; else hi = mid; }
  if (i >= 0 && i < n-1 && inside[i]) return {height: h[i]+rise(i)*(at-s[i]), grade: rise(i)};
  if (i === n-1 && !drawn?.has(i) && at-s[i] < 1e-9) return {height: h[i], grade: inside[i-1] ? rise(i-1) : 0};
  // Outside the bands: the end of the one before, and the start of the one behind.
  const a = i < 0 ? lap ? n-1 : -1 : i, b = i+1 < n ? i+1 : lap ? 0 : -1;
  if (a < 0 || b < 0) return {height: h[Math.max(a, b)], grade: 0};
  const from = i < 0 ? s[a]-length : s[a], to = i+1 < n ? s[b] : s[b]+length, span = to-from || 1, secant = (h[b]-h[a])/span;
  // No steeper at its ends than keeps the way in between free of further hills.
  const calm = (grade: number) => grade*secant <= 0 ? 0 : Math.sign(secant)*Math.min(Math.abs(grade), 3*Math.abs(secant));
  // At a mark the road goes on in the same direction, and is level at a summit or dip.
  const beside = (k: number, way: number) => {
    const j = k+way, to = lap ? (j+n)%n : j;
    return to < 0 || to >= n ? secant : (h[to]-h[k])/((s[to]-s[k]+(j < 0 ? -length : j >= n ? length : 0)) || 1);
  };
  const m = drawn?.has(a) ? slope(beside(a, -1), secant) : calm(a && inside[a-1] ? rise(a-1) : 0);
  const k = drawn?.has(b) ? slope(secant, beside(b, 1)) : calm(inside[b] ? rise(b) : 0), t = (at-from)/span;
  const c = m+k-2*secant, d = 3*secant-2*m-k;
  return {height: h[a]+span*t*((c*t+d)*t+m), grade: (3*c*t+2*d)*t+m};
}

function heightKeys(plan: TrackShape, road: Route, base: Base | null) {
  const keys: HeightKey[] = [];
  if (!road.length) return keys;
  const indices = new Map(plan.nodes.map((node, i) => [node.id, i]));
  const first = plan.nodes[0].id, last = plan.nodes.at(-1)!.id;
  for (const mark of plan.levels) {
    const part = road.sections[indices.get(mark.node)!];
    // Keep marks on the closing stretch dormant while a circuit is open.
    if (!part && mark.t) continue;
    keys.push({...mark, s:part ? station(part, mark.t) : road.length});
  }
  const datum = isLap(plan) && plan.datum ? plan.datum : first;
  if (!keys.some(k => k.node===datum && !k.t)) {
    const {s} = road.sections[indices.get(datum)!];
    keys.push({s,node:datum,t:0,h:baseAt(base,s).height});
  }
  keys.sort((a,b) => a.s-b.s);
  if (isLap(plan)) keys.push({...keys[0], s:keys[0].s+road.length});
  else if (keys.at(-1)!.s !== road.length) keys.push({s:road.length, node:last, t:0, h:baseAt(base,road.length).height});
  return keys;
}

/** Give the marks on a band back the road's own height some way off, unless the next mark comes first. Heights are changes here. Pure. */
function fading(changes: HeightKey[]) {
  const reach = ({h}: HeightKey) => Math.abs(h) < 1e-9 ? 0 : Math.max(REACH, SPREAD*Math.abs(h));
  return changes.flatMap((a, i) => {
    const b = changes[i+1], before = reach(a), after = b ? reach(b) : 0;
    if (!b || before+after >= b.s-a.s) return [a];
    const zero = (s: number): HeightKey => ({s, node:-1, t:0, h:0});
    return [a, ...before ? [zero(a.s+before)] : [], ...after ? [zero(b.s-after)] : []];
  });
}

/** Harmonic slopes keep each interval monotone, with zero grade at a summit or dip. Pure. */
function slope(a: number, b: number) {
  return a*b <= 0 ? 0 : 2*a*b / (a+b);
}

/** Elevation and instantaneous grade over horizontal travel, with a continuous seam for laps. On bands the marks change the heights
 * that the road has there. Pure. */
export function profile(plan: TrackShape, road: Route) {
  const given = baseOf(road, isLap(plan)), indices = new Map(plan.nodes.map((node, i) => [node.id, i]));
  const own = given && withMarks(given, plan.levels.flatMap(mark => {
    const part = road.sections[indices.get(mark.node)!];
    return !part && mark.t ? [] : [{s: part ? station(part, mark.t) : road.length, h: mark.h}];
  }));
  const base = (s: number) => baseAt(own, s).height, wrapped = (s: number) => s > road.length ? s-road.length : s;
  const marks = heightKeys(plan, road, own);
  const keys = own ? fading(marks.map(k => ({...k, h:k.h-base(wrapped(k.s))}))) : marks;
  const secants = keys.slice(1).map((b, i) => (b.h - keys[i].h) / (b.s - keys[i].s || 1));
  const seam = slope(secants[0], secants.at(-1)!);
  const slopes = keys.map((_, i) => {
    if (i === 0 || i === keys.length-1) return isLap(plan) ? seam : secants[i === 0 ? 0 : i-1];
    return slope(secants[i-1], secants[i]);
  });
  const cubics = secants.map((secant,i) => ({
    a:slopes[i]+slopes[i+1]-2*secant,
    b:3*secant-2*slopes[i]-slopes[i+1],
  }));
  const at = (s: number) => {
    if (keys.length<2) return {height:0, grade:0};
    const under = baseAt(own, s);
    // An interval can cross a moved timing line. Unwrap it without inserting a new tangent constraint there.
    if (s<keys[0].s) s+=road.length;
    const i = Math.min(indexAt(keys,s),keys.length-2), left = keys[i], end = keys[i+1];
    if (s>=end.s) return {height:under.height+end.h, grade:under.grade+slopes[i+1]};
    const length = end.s-left.s || 1;
    const t = clamp((s-left.s)/length,0,1), {a,b} = cubics[i];
    return {height:under.height+left.h+length*t*((a*t+b)*t+slopes[i]), grade:under.grade+(3*a*t+2*b)*t+slopes[i]};
  };
  const real = own ? keys.map(k => ({...k, h:k.h+base(wrapped(k.s))})) : keys;
  /** Middles of the pieces between the rows of all bands, and the same every two metres beside them. */
  const pieces = () => own ? road.sections.flatMap(part => part.samples.slice(1).map((p, i) => (p.s+part.samples[i].s)/2)) : [];
  // Real climb and descent between two marks. A cubic is steepest at an end or where its grade turns.
  const steepness = () => {
    const spans = cubics.map(({a,b},i) => {
      const t = -b/(3*a), grades = own ? [] : [0,slopes[i],slopes[i+1]];
      if (!own && t>0 && t<1) grades.push((3*a*t+2*b)*t+slopes[i]);
      return {from:keys[i].s, to:keys[i+1].s, climb:Math.max(0,...grades), descent:Math.min(0,...grades)};
    });
    for (const s of pieces()) {
      const {grade} = at(s), span = spans[Math.min(indexAt(keys, s<keys[0].s ? s+road.length : s), spans.length-1)];
      span.climb = Math.max(span.climb, grade);
      span.descent = Math.min(span.descent, grade);
    }
    return spans;
  };
  let markers = real.filter(k => k.node >= 0);
  if (keys[0]?.s) {
    const start = {node:plan.nodes[0].id, t:0, s:0, h:at(0).height};
    markers = [start,...markers.slice(0,-1),{...start,s:road.length}];
  }
  // Sample the height marks and every interior grade extremum, including short crests between plan samples.
  const stations = markers.map(k=>k.s);
  cubics.forEach(({a,b},i)=>{
    const t = -b/(3*a);
    if (t>0 && t<1) stations.push(wrapped(keys[i].s + (keys[i+1].s-keys[i].s)*t));
  });
  const sum = () => {
    let ascent=0, descent=0;
    // Monotone intervals have no unrecorded rises or dips. Include the return to the start on a lap. A band has hills between its marks.
    const heights = own ? [0,...pieces(),road.length].map(s=>at(s).height) : keys.map(k=>k.h);
    for (let i=1; i<heights.length; i++) {
      const dh = heights[i]-heights[i-1];
      if (dh>0) ascent+=dh;
      else descent-=dh;
    }
    return {ascent,descent};
  };
  /** The marks, and the lowest and the highest place of the bands. */
  const outermost = () => {
    let low: HeightKey | undefined, high: HeightKey | undefined;
    for (const s of pieces()) {
      const h = at(s).height;
      if (!low || h<low.h) low={node:-1,t:0,s,h};
      if (!high || h>high.h) high={node:-1,t:0,s,h};
    }
    return low && high ? [...markers,low,high] : markers;
  };
  const once = <T,>(make:()=>T) => { let value:{made:T}|undefined; return () => (value??={made:make()}).made; };
  const spans = once(steepness), climbs = once(sum), extremes = once(outermost);
  return {keys:markers,knots:real,stations:stations.sort((a,b)=>a-b),at,base,
    get spans() { return spans(); }, get extremes() { return extremes(); },
    get ascent() { return climbs().ascent; }, get descent() { return climbs().descent; }};
}

export type Elevation = ReturnType<typeof profile>;
