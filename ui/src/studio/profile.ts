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

function heightKeys(plan: TrackShape, road: Route) {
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
    keys.push({s:road.sections[indices.get(datum)!].s,node:datum,t:0,h:0});
  }
  keys.sort((a,b) => a.s-b.s);
  if (isLap(plan)) keys.push({...keys[0], s:keys[0].s+road.length});
  else if (keys.at(-1)!.s !== road.length) keys.push({s:road.length, node:last, t:0, h:0});
  return keys;
}

/** Harmonic slopes keep each interval monotone, with zero grade at a summit or dip. Pure. */
function slope(a: number, b: number) {
  return a*b <= 0 ? 0 : 2*a*b / (a+b);
}

/** Elevation and instantaneous grade over horizontal travel, with a continuous seam for laps. Pure. */
export function profile(plan: TrackShape, road: Route) {
  const keys = heightKeys(plan, road);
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
  // Real climb and descent between two marks. A cubic is steepest at an end or where its grade turns.
  const spans = cubics.map(({a,b},i) => {
    const t = -b/(3*a), grades = [0,slopes[i],slopes[i+1]];
    if (t>0 && t<1) grades.push((3*a*t+2*b)*t+slopes[i]);
    return {from:keys[i].s, to:keys[i+1].s, climb:Math.max(...grades), descent:Math.min(...grades)};
  });
  const at = (s: number) => {
    if (keys.length<2) return {height:0, grade:0};
    // An interval can cross a moved timing line. Unwrap it without inserting a new tangent constraint there.
    if (s<keys[0].s) s+=road.length;
    const i = Math.min(indexAt(keys,s),keys.length-2), left = keys[i], end = keys[i+1];
    if (s>=end.s) return {height:end.h, grade:slopes[i+1]};
    const length = end.s-left.s || 1;
    const t = clamp((s-left.s)/length,0,1), {a,b} = cubics[i];
    return {height:left.h+length*t*((a*t+b)*t+slopes[i]), grade:(3*a*t+2*b)*t+slopes[i]};
  };
  let markers = keys;
  if (keys[0]?.s) {
    const start = {node:plan.nodes[0].id, t:0, s:0, h:at(0).height};
    markers = [start,...keys.slice(0,-1),{...start,s:road.length}];
  }
  // Sample the height marks and every interior grade extremum, including short crests between plan samples.
  const stations = markers.map(k=>k.s);
  cubics.forEach(({a,b},i)=>{
    const t = -b/(3*a);
    if (t>0 && t<1) {
      const s = keys[i].s + (keys[i+1].s-keys[i].s)*t;
      stations.push(s>road.length ? s-road.length : s);
    }
  });
  // Monotone intervals have no unrecorded rises or dips. Include the return to the start on a lap.
  let ascent=0, descent=0;
  for (let i=1; i<keys.length; i++) {
    const dh = keys[i].h-keys[i-1].h;
    if (dh>0) ascent+=dh;
    else descent-=dh;
  }
  return {keys:markers,knots:keys,spans,stations:stations.sort((a,b)=>a-b),ascent,descent,at};
}

export type Elevation = ReturnType<typeof profile>;
