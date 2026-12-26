import {bandLine, joinBands, type BandRow} from "./band";
import type {Anchor} from "./brush/strokes";
import {joined} from "./cut";
import {clamp, curveAt, distance, nearest, point, sectionAt, station, type Route, type Section, type Vec} from "./curves";
import {STUB, blank, cornerOf, crossSection, explicit, isLap, levelFraction, moveAnchors, next, split, splitAt, trace, type Knot, type Layout} from "./layout";
import {profile} from "./profile";

/** Sliding changes the boundary of two neighbouring road sections. A corner's two tangencies move
 * together with its apex. At the lap start a negative distance runs back along the closing section. Pure. */
export function boundaryRange(plan:Layout,road:Route,i:number) {
  const prev=i ? i-1 : isLap(plan) ? plan.nodes.length-1 : -1;
  const a=road.sections[prev],b=road.sections[i];
  if (!a || !b || a===b || plan.nodes[prev].gap || plan.nodes[i].gap || cornerOf(plan,i)>=0) return null;
  const min=b.s-a.length+STUB,max=b.s+b.length-STUB;
  return max>min ? {prev,min,max} : null;
}

/** Closest station to the pointer on one of the two sections, even when another road crosses. Pure. */
export function boundaryAt(road:Route,i:number,at:Vec) {
  const a=road.sections.at(i-1)!,b=road.sections[i],u=nearest(a,at),v=nearest(b,at);
  return distance(point(a,u),at)<distance(point(b,v),at) ? station(a,u)-(i ? 0 : road.length) : station(b,v);
}

/** Rejoin an exact subdivision. Unlike Merge, sliding a cut may never replace two different bends
 * by one approximate curve. Retain the drawing's rows when no one curve describes both. Pure. */
function united(plan:Layout,road:Route,prev:number,i:number) {
  const a=road.sections[prev],b=road.sections[i],first=plan.nodes[prev],middle=plan.nodes[i];
  if (!("line" in a || "line" in b)) {
    const {curve,t}=joined(a,b,first.curve,middle.curve);
    const whole=explicit(curve,a.a,b.b);
    // Sample both sides to reject a cubic that only has the correct ends and tangent directions.
    if (whole && [0,.25,.5,.75,1].every(u=>distance(point(a,u),point(whole,u*t))<1e-6 &&
      distance(point(b,u),point(whole,t+(1-t)*u))<1e-6)) return curve;
  }
  const base="line" in a && "line" in b ? undefined : profile(plan,road).base;
  const measured=(part:Section)=>{
    if ("line" in part) return part.line;
    // Width and banking entered at the joint move with it. Baking them into the old rows would
    // leave a second widening behind, even after the author clears the point's own settings.
    const rows=part.samples.map(({x,y,s}):BandRow=>[x,y,base!(s),null]);
    return bandLine({kind:"band",rows,ends:[curveAt(part,0).direction,curveAt(part,1).direction]},part.a,part.b);
  };
  return joinBands(measured(a),measured(b));
}

/** A cut in a taper has interpolated settings. Recalculate only those that still agree with the
 * original transition. An explicit width, bank or lane count belongs to the moving point. Pure. */
function interpolated(whole:Layout,t:number,middle:Knot,boundary:Knot) {
  const old=crossSection(whole,0,t), lanes=splitAt(whole,0,t);
  const same=(a:number,b?:number)=>b!==undefined && Math.abs(a-b)<1e-6;
  return {
    width:same(old.width,middle.width) ? boundary.width : middle.width,
    bank:same(old.bank,middle.bank) ? boundary.bank : middle.bank,
    lanes:Array.isArray(middle.lanes) && middle.lanes.every((v,k)=>same(v,lanes[k])) ? boundary.lanes : middle.lanes,
    taper:boundary.taper
  };
}

/** Reassign anchors by distance, not nearest position. A pit entry on a flyover must stay on that
 * level. Both point IDs survive this edit, so the usual tracking of inserted/deleted IDs is idle. Pure. */
function relocate(plan:Layout,road:Route,prev:number,i:number,pair:Route) {
  const a=road.sections[prev],b=road.sections[i],ids=[plan.nodes[prev].id,plan.nodes[i].id];
  const shift=<A extends Anchor>(anchor:A):A=>{
    const {node,t}=anchor;
    if (node!==ids[0] && node!==ids[1]) return anchor;
    const s=node===ids[0] ? station(a,t)-a.s : a.length+station(b,t)-b.s;
    const pos=sectionAt(pair,s);
    return {...anchor,node:ids[pos.i],t:levelFraction(pos.t)};
  };
  let marks=plan.levels;
  // The lap has an implicit height at its original start. Leave that height behind as a mark
  // when its point slides away, or the whole profile would move with the timing line.
  if (isLap(plan) && marks.length && (plan.datum ?? plan.nodes[0].id)===ids[1] && !marks.some(m=>m.datum)) {
    const key=marks.find(m=>m.node===ids[1] && !m.t);
    marks=key ? marks.map(m=>m===key ? {...m,datum:true} : m) :
      [...marks,{node:ids[1],t:0,h:profile(plan,road).at(b.s).height,datum:true}];
  }
  return moveAnchors(plan,shift,marks);
}

/** Slide an existing section boundary to a distance along the road. Cut a temporary two-point path
 * so a lap keeps its order and each side keeps its structure, shoulders and barriers. Pure. */
export function slideBoundary(plan:Layout,road:Route,i:number,metres:number):Layout {
  const range=boundaryRange(plan,road,i);
  if (!range || !Number.isFinite(metres)) return plan;
  const {prev,min,max}=range, move=clamp(metres,min,max)-road.sections[i].s;
  if (Math.abs(move)<1e-6) return plan;
  const first=plan.nodes[prev], middle=plan.nodes[i], end=plan.nodes[next(plan,i)];
  const curve=united(plan,road,prev,i), taper=first.taper && middle.taper && first.taper[1]===middle.taper[0] ?
    [first.taper[0],middle.taper[1]] as [number,number] : undefined;
  const plain=({x,y,id}:Knot)=>({x,y,id});
  const whole:Layout={...blank(),width:plan.width,paving:plan.paving,nextId:middle.id,
    nodes:[{...taper ? first : plain(first),curve,taper},{...taper ? end : plain(end),curve:{kind:"auto"}}]};
  const joinedRoad=trace(whole), before=road.sections[prev].length;
  const at=sectionAt(joinedRoad,before+move);
  const pair=split(whole,0,at.t), [start,boundary]=pair.nodes;
  if (pair.nodes.length!==3) return plan;
  const nodes=plan.nodes.slice();
  nodes[prev]={...first,curve:start.curve,...taper && {taper:start.taper}};
  nodes[i]={...middle,x:boundary.x,y:boundary.y,curve:boundary.curve,
    ...taper && interpolated(whole,sectionAt(joinedRoad,before).t,middle,boundary)};
  return {...plan,nodes,...relocate(plan,road,prev,i,trace(pair))};
}
