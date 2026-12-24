import {isLap} from "../layout";
import type {Ribbon,Row} from "../road";
import {origins,type Course,type Frame} from "./deform";

/** Two roads are the same if their middle, height, width and cross slope differ by less than this, in metres. A row beside a cut also turns
 * a little, because it takes its direction from its neighbours. Its edges may move along the road by the second value. */
const APART=.002, TURNED=.1;
/** Places along the opened track may differ by this much, in metres: its rows round their distances. */
const ALONG=.05;

/** What was built last: its drawing and the road of it. */
export interface Built {course:Course; surface:Ribbon}

const settings=({course:{plan:{terrain,fastDesign,looks}},surface:{paint}}:Built)=>JSON.stringify([terrain,fastDesign,looks?.gate,looks?.pit,looks?.stand,paint]);
const placeOf=({x,y,left,right,h,rise}:Row)=>[x,y,h,rise,Math.hypot(right.x-left.x,right.y-left.y),left.x,left.y,right.x,right.y];

/** Whether every row of a road lies on another one, with the same strips, bridges, tunnels and gaps there, and was the same place of the opened track. */
function liesOn(a:Built,b:Built,frame:Frame) {
  const under=b.surface.parts.flatMap(part=>part.rows.slice(1).map((to,j)=>({part,from:part.rows[j],to}))), edges=new Map<object,string>();
  const text=(part:Ribbon["parts"][number])=>{ let t=edges.get(part); if (t===undefined) edges.set(part,t=JSON.stringify([part.gap,part.bridge,part.tunnel,part.clear,part.edges])); return t; };
  const was=origins(frame,a.course), then=origins(frame,b.course);
  let k=0;
  if (!under.length) return !a.surface.parts.length;
  return a.surface.parts.every(part=>part.rows.every((row,j)=>{
    const next=part.rows[j+1], middle=next && (row.s+next.s)/2;
    while (k<under.length-1 && under[k].to.s<row.s-1e-6) k++;
    const {from,to}=under[k], t=Math.min(1,Math.max(0,(row.s-from.s)/(to.s-from.s || 1))), p=placeOf(from), q=placeOf(to);
    if (Math.abs(from.s+t*(to.s-from.s)-row.s)>APART || !placeOf(row).every((v,c)=>Math.abs(p[c]+(q[c]-p[c])*t-v)<(c<5 ? APART : TURNED))) return false;
    if (middle===undefined) return true;
    let i=k;
    while (i<under.length-1 && under[i].to.s<middle) i++;
    const old=was(middle), now=then(middle);
    return text(part)===text(under[i].part) && old.own===now.own && old.turn===now.turn && Math.abs(old.s-now.s)<ALONG;
  }));
}

/** Whether an edit left the road and all that is built for it as they are: a cut, a joined piece or another point on it. Pure. */
export function sameRoad(a:Built,b:Built,frame:Frame) {
  return isLap(a.course.plan)===isLap(b.course.plan) && Math.abs(a.surface.road.length-b.surface.road.length)<APART && settings(a)===settings(b)
    && liesOn(a,b,frame) && liesOn(b,a,frame);
}
