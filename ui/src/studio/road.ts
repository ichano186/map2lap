import {curveAt, dot, minus, mul, plus, right, sectionAt, unit, type Sample, type Route, type Vec} from "./curves";
import {crossSection, isLap, type TrackShape} from "./layout";
import type {Elevation} from "./profile";

export interface Row extends Vec {
  s: number;
  left: Vec;
  right: Vec;
  h: number;
  rise: number;
  grade: number;
  crossSlope: number;
}

/** One shared strip for both views. Positive banking raises the left edge in driving direction.
 * Join different explicit curves on their bisector so neighbouring sections share the same end row. Pure. */
export function ribbon(plan: TrackShape, road: Route, profile: Elevation) {
  let length = 0, maxGrade = 0;
  const {sections} = road;
  const extra = new Map<number,Sample[]>();
  for (const s of profile.stations) {
    if (s<=0 || s>=road.length) continue;
    const {i,t,position} = sectionAt(road,s);
    if (t<=0 || t>=1) continue;
    if (!extra.has(i)) extra.set(i,[]);
    extra.get(i)!.push({...position,t,s});
  }
  const parts = sections.map((part, i) => {
    let radius = Infinity, folds = false, tight = false, prev: Row | undefined;
    const inserts = extra.get(i);
    const samples = inserts ? [...part.samples,...inserts].sort((a,b)=>a.s-b.s)
      .filter((p,j,all)=>!j || p.s!==all[j-1].s) : part.samples;
    const rows = samples.map((p): Row => {
      const curve = curveAt(part,p.t), {width,bank} = crossSection(plan,i,p.t);
      radius = Math.min(radius,curve.radius);
      if (curve.radius <= width/2) folds = tight = true;
      let normal = right(curve.direction);
      if (p.t === 0 || p.t === 1) {
        const k = i + (p.t ? 1 : -1);
        const adjacent = sections[isLap(plan) ? (k+sections.length)%sections.length : k];
        if (adjacent) {
          const other = curveAt(adjacent,1-p.t).direction;
          const bisector = unit(plus(other,curve.direction));
          normal = right(bisector);
          // A cusp folds back on itself. Keep the edges finite and mark the join for the author.
          if (dot(other,curve.direction) < 0) tight = true;
        }
      }
      const offset = mul(normal,width/2), {height:h, grade} = profile.at(p.s);
      const crossSlope = Math.tan(bank*Math.PI/180);
      const row = {...p, left:minus(p,offset), right:plus(p,offset), h, grade, crossSlope, rise:crossSlope*width/2};
      if (prev) length += Math.hypot(p.s-prev.s, h-prev.h);
      prev = row;
      maxGrade = Math.max(maxGrade,Math.abs(grade));
      return row;
    });
    // The rows of a gap keep the course and its heights continuous. Nothing is drawn or reported there.
    if (plan.nodes[i].gap) return {rows, radius, folds:false, tooTight:false, edges:undefined, gap:true, bridge:false, tunnel:false};
    return {rows, radius, folds, tooTight:tight, edges:plan.nodes[i].edges, gap:false, bridge:plan.nodes[i].structure==="bridge",
      tunnel:plan.nodes[i].structure==="tunnel"};
  });
  return {parts,length,maxGrade,plan,road};
}

export type Ribbon = ReturnType<typeof ribbon>;
export type RoadGuide = Pick<Ribbon,"parts"|"length">;
