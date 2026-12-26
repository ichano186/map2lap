import {bandLine, onBand, ownSection, trimApproach, wholeApproach} from "./band";
import {angle, curveAt, distance, dot, minus, mul, plus, right, unit, type Vec} from "./curves";
import {cornerOf, cornerTurn, count, explicit, isLap, leavesSection, levelFraction, moveAnchors, next, patch, sectionAtPoint, type Knot, type Layout} from "./layout";

/** Inside radius of an ordinary street corner in metres. */
export const CORNER_RADIUS = 6;
// Below five degrees there is no corner to see. Past 150 the legs run back beside each other and the road overlaps itself.
const TURN = [5, 150] as const;
export const cornerTurnFits=(degrees:number,hairpin=false)=>degrees>=TURN[0] && (hairpin ? degrees<180 : degrees<=TURN[1]);
// The two ends stay apart even when the author drags the apex into line with its neighbours.
const MIN_ARM = .25;

interface Tangent {p:Vec; u:Vec; half:number}

/** The tangents at two road samples meet at a distance of radius × tan(turn/2)
 * from each end of the circle. Return how far both cuts still need to move. Pure. */
export function tangentStep(from:Tangent,to:Tangent,radius:number,hairpin=false,limit?:(at:Vec)=>number) {
  const sweep=angle(from.u,to.u);
  if (!cornerTurnFits(Math.abs(sweep),hairpin)) return null;
  const chord=minus(to.p,from.p), den=dot(right(from.u),to.u);
  const before=dot(right(chord),to.u)/den, after=dot(right(from.u),chord)/den;
  const wanted=(Math.max(from.half,to.half)+radius)*Math.tan(Math.abs(sweep)*Math.PI/360);
  const arm=limit ? Math.min(limit(plus(from.p,mul(from.u,before))),Math.max(MIN_ARM,wanted)) : wanted;
  return {sweep,at:plus(from.p,mul(from.u,arm)),before:before-arm,after:arm-after};
}

interface Leg {far: Vec; room: number; heading: (near: Vec) => Vec}

/** The section before or after a corner, reaching towards its apex. A straight or automatic neighbour aims at the apex, an
 * explicit curve keeps its own end direction. Pure. */
function leg(plan: Layout, k: number, incoming: boolean, at: Vec): Leg | null {
  if (k < 0 || k >= count(plan)) return null;
  const {curve} = plan.nodes[k], j = incoming ? k : next(plan, k);
  const other = cornerOf(plan, j), shape = other >= 0 ? plan.nodes[other].curve : undefined;
  const shared = shape?.kind === "corner";
  const far: Vec = plan.nodes[j], target = shared ? shape.at : far;
  // A measured street already stops at the other corner's tangency. Dividing the distance
  // between the two apexes equally would pull its rows when the two radii differ.
  const measured=curve.kind==="band" && curve.ends;
  // Keep the usual 5% stub on a plain leg. An existing measured contact has already
  // left room on the road itself, even when the remaining piece is shorter than that.
  const room = measured ? Math.max(distance(at,plan.nodes[incoming ? next(plan,k) : k]),distance(at,far)*.95)
    : distance(at,target)*(shared ? .5 : .95);
  const chord = unit(incoming ? minus(at, target) : minus(target, at));
  return {far, room, heading: near => {
    if (curve.kind === "line" || curve.kind === "auto" || curve.kind === "corner") return chord;
    const part = explicit(curve, incoming ? far : near, incoming ? near : far);
    return part ? curveAt(part, incoming ? 1 : 0).direction : chord;
  }};
}

/** Ends of the corner at index i. An arc's end direction depends on where it ends, so repeat until both agree. Pure. */
function solve(plan: Layout, i: number) {
  const {curve} = plan.nodes[i], j = next(plan, i), n = plan.nodes.length;
  if (curve.kind !== "corner") return null;
  const {at} = curve;
  const before = leg(plan, i ? i-1 : isLap(plan) ? n-1 : -1, true, at), after = leg(plan, j, false, at);
  if (!before || !after) return null;
  const half = Math.max(sectionAtPoint(plan,i).width,sectionAtPoint(plan,j).width)/2;
  const limit = Math.min(before.room, after.room);
  let a = at, b = at, turn = 0, arm = 0;
  for (let k=0; k<60; k++) {
    // Both end points start at the apex, where every leg already has its approximate direction.
    const u = before.heading(a), v = after.heading(b);
    turn = Math.abs(cornerTurn({x:0,y:0}, u, plus(u, v)));
    arm = Math.min(limit, Math.max(MIN_ARM, (curve.radius+half)*Math.tan(Math.min(turn, 179)*Math.PI/360)));
    const start = minus(at, mul(u, arm)), end = plus(at, mul(v, arm));
    const moved = Math.max(distance(a, start), distance(b, end));
    a = start; b = end;
    if (moved < 1e-9) break;
  }
  const used = arm/Math.tan(turn*Math.PI/360)-half;
  const reduced = used < curve.radius-.01;
  return {a, b, turn, at, reduced, radius: reduced ? used : curve.radius};
}

/** The corner that a point belongs to, with the inside radius its legs leave room for. Pure. */
export function cornerInfo(plan: Layout, i: number) {
  const index = cornerOf(plan, i), fit = index < 0 ? null : solve(plan, index);
  return fit && {index, ...fit};
}

/** Put both ends of every corner back on its legs after any edit. Returns the same project if nothing moved. Pure. */
export function settleCorners(plan: Layout): Layout {
  let result = plan;
  // One pass settles corners between straights. A curve joining two corners moves a little when either end does.
  for (let pass=0; pass<8; pass++) {
    const before = result;
    for (let i=0; i<count(result); i++) {
      const fit = result.nodes[i].curve.kind === "corner" && solve(result, i);
      if (!fit) continue;
      for (const [k, {x, y}] of [[i, fit.a], [next(result, i), fit.b]] as const) {
        if (distance(result.nodes[k], {x, y}) > 1e-6) result = patch(result, k, {x, y});
      }
    }
    if (result === before) break;
  }
  return result;
}

/** Replace a point by a corner, or return null where the road cannot turn that way. Pure. */
export function makeCorner(plan: Layout, i: number, radius = CORNER_RADIUS): Layout | null {
  const point = plan.nodes[i];
  if (!point || cornerOf(plan, i) >= 0 || point.gap || plan.nodes.at(i-1)!.gap) return null;
  const second: Knot = {...point, id: plan.nextId};
  const nodes = plan.nodes.slice();
  nodes.splice(i, 1, {...point, curve: {kind: "corner", at: {x: point.x, y: point.y}, radius}}, second);
  // Heights along the outgoing section keep their place on it. The one at the point itself stays at the entry.
  const levels = plan.levels.map(k => k.node === point.id && k.t ? {...k, node: second.id} : k);
  const draft = {...plan, nodes, levels, nextId: plan.nextId+1};
  const fit = solve(draft, i);
  return fit && cornerTurnFits(fit.turn) ? settleCorners(draft) : null;
}

/** On a measured approach, a larger corner takes road up to the new tangency.
 * A smaller one extends the tangent into the former arc. Its new end has no
 * station of its own on the opened track. Pure. */
function measuredLeg(plan:Layout,i:number,incoming:boolean) {
  const node=plan.nodes[i], other=plan.nodes[next(plan,i)], {curve}=node;
  if (node.gap || curve.kind!=="band" || !curve.ends) return null;
  const live=bandLine(curve,node,other), line=wholeApproach(curve,live,incoming), {length}=line;
  const tip=incoming ? other : node;
  const read=(cut:number)=>{
    const t=incoming ? 1-cut/length : cut/length;
    const {x,y,direction:u}=onBand(line,t);
    const p=cut>=0 ? {x,y} : plus({x,y},mul(u,incoming ? -cut : cut));
    const own=ownSection(line,t)?.width;
    const width=tip.width ?? (tip.lanes===undefined ? node.span?.width ?? own : undefined) ?? sectionAtPoint(plan,incoming ? next(plan,i) : i).width;
    return {p,u,half:width/2};
  };
  const far=incoming ? i : next(plan,i), shared=isLap(plan) || far>0 && far<count(plan);
  const fits=(cut:number)=>!shared || leavesSection(length-cut,live.length);
  return {line,live,read,shared,fits,trim:(cut:number,p:Vec)=>trimApproach(curve,line,incoming,cut,p)};
}

type Approach=NonNullable<ReturnType<typeof measuredLeg>>;

/** Keep marks on the road they belong to. Include the consumed ends of both
 * bands in the corner's share so shrinking after a reload reverses the move. Pure. */
function keepPlaces(plan:Layout,a:number,i:number,j:number,before:Approach,after:Approach,left:number,right:number) {
  if (!plan.levels.length && !plan.strokes?.length && (!plan.pit || plan.pit==="none")) return plan;
  const [start,bend,end]=[a,i,j].map(k=>plan.nodes[k].id);
  const old=before.live.length, entry=before.line.length-left;
  // Measure from the two fixed ends. The chord of the original corner gives the
  // same reference after a reload, independently of the radius in use now.
  const chord=distance(before.read(0).p,after.read(0).p);
  const length=before.line.length+chord+after.line.length-Math.min(left,0)-Math.min(right,0);
  const exit=length-after.live.length, finish=length-after.line.length+right;
  return {...plan,...moveAnchors(plan,anchor=>{
    const {node,t}=anchor;
    if (node!==start && node!==bend && node!==end) return anchor;
    const s=node===start ? t*old : node===end ? exit+t*after.live.length : old+t*(exit-old);
    if (s<entry) return {...anchor,node:start,t:levelFraction(s/entry)};
    if (s>=finish) return {...anchor,node:end,t:levelFraction((s-finish)/(length-finish))};
    return {...anchor,node:bend,t:levelFraction((s-entry)/(finish-entry))};
  })};
}

/** Start with a half step. On a tight bend the tangent can move nearly as
 * fast as the cut. Use the secant of two improving or bracketing estimates,
 * bounding extrapolation so a bad estimate cannot jump to the next bend. Pure. */
function nextCut() {
  let previous=0,error=0;
  return (at:number,move:number)=>{
    const scale=(at-previous)/(error-move);
    const step=move*(scale>0 ? Math.min(2,scale) : .5);
    previous=at; error=move;
    return at+step;
  };
}

/** Fit the new circle to the two measured approaches. Dragging their ends instead
 * would shift heights and stations over at least sixty metres on long streets. Pure. */
function resizeMeasured(plan:Layout,i:number,radius:number) {
  const a=i ? i-1 : plan.nodes.length-1, j=next(plan,i);
  if (a===j || !i && !isLap(plan) || j>=count(plan)) return null;
  const before=measuredLeg(plan,a,true), after=measuredLeg(plan,j,false);
  if (!before || !after) return null;
  // Limit a free end as usual. At a shared point the measured length is the limit.
  // Capping a radius there would let it grow, pulling rows, on a later slide of that point.
  const limit=(at:Vec)=>Math.min(before.shared ? Infinity : leg(plan,a,true,at)!.room,
    after.shared ? Infinity : leg(plan,j,false,at)!.room);
  const entry=nextCut(), exit=nextCut();
  let left=0,right=0;
  for (let k=0;k<60;k++) {
    if (left>=before.line.length || right>=after.line.length) return plan;
    const from=before.read(left), to=after.read(right), step=tangentStep(from,to,radius,false,limit);
    if (!step) return plan;
    if (Math.max(Math.abs(step.before),Math.abs(step.after))<1e-8) {
      if (!before.fits(left) || !after.fits(right)) return plan;
      const curve={kind:"corner" as const,at:step.at,radius};
      let done=patch(plan,a,{curve:before.trim(left,from.p)});
      done=patch(done,i,{...from.p,curve});
      done=patch(done,j,{...to.p,curve:after.trim(right,to.p)});
      return keepPlaces(done,a,i,j,before,after,left,right);
    }
    left=entry(left,-step.before);
    right=exit(right,step.after);
  }
  // With no common tangency, keep the previous corner and both measured streets.
  return plan;
}

/** Change the inside radius at either end of a corner. Pure. */
export function setCornerRadius(plan: Layout, i: number, radius: number): Layout {
  const index = cornerOf(plan, i), curve = plan.nodes[index]?.curve;
  if (curve?.kind!=="corner" || curve.radius===radius) return plan;
  return settleCorners(resizeMeasured(plan,index,radius) ?? patch(plan,index,{curve:{...curve,radius}}));
}
