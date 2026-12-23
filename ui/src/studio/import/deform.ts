import {sectionAt, type Route} from "../curves";
import {crossSection, type TrackShape} from "../layout";
import type {Elevation} from "../profile";

/** Beyond this distance from the road's centre nothing follows an edit. */
export const REACH = 120;
/** The verge beside the asphalt keeps its height to the road, so no step opens at the edge. */
const VERGE = 1.5;
/** Ground runs back to its old place over three times the change: at most a 1:2 slope where the blend is steepest. */
const RUNOUT = 3, MIN_RUNOUT = 12;
const STEP = 2;

export interface Course {plan:TrackShape; road:Route; elevation:Elevation}

/** Rows along the road, every two metres: plan x, height, plan y, the unit normal to the right, half the width and the cross slope. */
export interface Frame {rows:Float64Array; count:number; step:number; length:number; lap:boolean}

export const ROW = 7;

/** Sample a course at the given stations. The normal is averaged across joints so a kinked line never tears the ground.
 * gone: rows without road. The road beside them ends there, so its direction never looks across the gap. Pure. */
function rowsAt({plan,road,elevation}:Course,stations:number[],gone?:Set<number>) {
  const n=stations.length, rows=new Float64Array(n*ROW), places=stations.map(s=>sectionAt(road,s)), beside=(i:number,k:number)=>places[k<0 || k>=n || gone?.has(k) ? i : k].position;
  for (let i=0;i<n;i++) {
    const {i:section,t,position:p}=places[i];
    let a=beside(i,i-1), b=beside(i,i+1);
    if (a===b) { a=sectionAt(road,Math.max(0,stations[i]-.5)).position; b=sectionAt(road,Math.min(road.length,stations[i]+.5)).position; }
    const d=Math.hypot(b.x-a.x,b.y-a.y) || 1, {width,bank}=crossSection(plan,section,t);
    rows.set([p.x,elevation.at(stations[i]).height,p.y,-(b.y-a.y)/d,(b.x-a.x)/d,width/2,Math.tan(bank*Math.PI/180)],i*ROW);
  }
  return rows;
}

export function frameOf(course:Course):Frame {
  const {road}=course, count=Math.max(2,Math.ceil(road.length/STEP)+1), step=road.length/(count-1);
  return {rows:rowsAt(course,Array.from({length:count},(_,i)=>i*step)),count,step,length:road.length,lap:course.plan.closed};
}

/** Old road that is still there: from where to where along the opened track, and along the edited course. */
type Span=[from:number,to:number,at:number,end:number];

/** The stretches of the opened track that the edited course still leads over, by their old distance. The rows of its bands know that
 * distance; what another shape has replaced lies evenly between them. Null without any imported road. Pure. */
function spansOf(frame:Frame,{plan,road}:Course):Span[]|null {
  // Old distance, new distance, and whether road leads there from the one before.
  const anchors:[number,number,boolean][]=[];
  let joined=true;
  road.sections.forEach((part,i)=>{
    if (plan.nodes[i].gap) { joined=false; return; }
    if (!("line" in part)) return;
    part.line.rows.forEach(([,,,origin],k)=>{
      if (origin===null) return;
      anchors.push([origin,part.s+part.line.s[k],joined]);
      joined=true;
    });
  });
  if (anchors.length<2) return null;
  if (plan.closed) anchors.push([anchors[0][0],anchors[0][1]+road.length,joined]);
  const spans:Span[]=[];
  for (let i=1;i<anchors.length;i++) {
    const [from,at]=anchors[i-1], [to,end,on]=anchors[i];
    if (!on) continue;
    if (to>=from) { if (to>from) spans.push([from,to,at,end]); continue; }
    // Past the old start of a lap, wherever the road begins now.
    if (!frame.lap) continue;
    const seam=at+(end-at)*(frame.length-from)/(frame.length-from+to || 1);
    if (frame.length>from) spans.push([from,frame.length,at,seam]);
    if (to>0) spans.push([0,to,seam,end]);
  }
  return spans.sort((a,b)=>a[0]-b[0]);
}

/** Where every imported row lies on the edited course. Where the road is gone the ground stays as it was. Null without any imported road. Pure. */
export function moved(frame:Frame,course:Course) {
  const spans=spansOf(frame,course), {length}=course.road;
  if (!spans) return null;
  let k=0;
  const gone=new Set<number>();
  const stations=Array.from({length:frame.count},(_,i)=>{
    const s=i*frame.step;
    while (k<spans.length-1 && s>spans[k][1]) k++;
    const [from,to,at,end]=spans[k] ?? [0,0,0,0];
    if (!spans.length || s<from-.01 || s>to+.01) gone.add(i);
    const now=at+Math.min(1,Math.max(0,(s-from)/(to-from || 1)))*(end-at);
    return Math.max(0,Math.min(length,now>length+1e-9 ? now-length : now));
  });
  const rows=rowsAt(course,stations,gone);
  for (const i of gone) rows.set(frame.rows.subarray(i*ROW,(i+1)*ROW),i*ROW);
  return rows;
}

/** The stretches of the opened track that are no road any more, by their old distance. Pure. */
export function missing(frame:Frame,course:Course) {
  const out:[number,number][]=[];
  let end=0;
  for (const [from,to] of [...spansOf(frame,course) ?? [],[frame.length,frame.length]]) {
    if (from-end>.05) out.push([end,from]);
    end=Math.max(end,to);
  }
  return out;
}

/** First and last row that differ between two states of the road, null if none does. Pure. */
export function changedRows(a:Float64Array,b:Float64Array):[number,number]|null {
  let first=0, last=a.length-1;
  while (first<=last && Math.abs(a[first]-b[first])<1e-6) first++;
  while (last>=first && Math.abs(a[last]-b[last])<1e-6) last--;
  return first>last ? null : [Math.floor(first/ROW),Math.floor(last/ROW)];
}

/** Nearest road row for points anywhere near the course, from a four metre raster. */
export function locator({rows,count}:Frame) {
  const cell=4, near=new Map<number,number>(), best=new Map<number,number>();
  const key=(i:number,j:number)=>(i+32768)*65536+j+32768;
  const reach=Math.ceil(REACH/cell)+1;
  for (let k=0;k<count;k+=2) {
    const x=rows[k*ROW], z=rows[k*ROW+2], i0=Math.floor(x/cell), j0=Math.floor(z/cell);
    for (let i=i0-reach;i<=i0+reach;i++) for (let j=j0-reach;j<=j0+reach;j++) {
      const d=((i+.5)*cell-x)**2+((j+.5)*cell-z)**2, at=key(i,j);
      if (d<(best.get(at) ?? Infinity)) { best.set(at,d); near.set(at,k); }
    }
  }
  best.clear();
  /** [fractional row, distance to the centre line], or null out of reach. */
  return (x:number,z:number):[number,number]|null=>{
    const start=near.get(key(Math.floor(x/cell),Math.floor(z/cell)));
    if (start===undefined) return null;
    let d=Infinity, row=0;
    for (let k=Math.max(0,start-4);k<Math.min(count-1,start+4);k++) {
      const ax=rows[k*ROW], az=rows[k*ROW+2], bx=rows[(k+1)*ROW]-ax, bz=rows[(k+1)*ROW+2]-az;
      const t=Math.min(1,Math.max(0,((x-ax)*bx+(z-az)*bz)/(bx*bx+bz*bz || 1)));
      const e=Math.hypot(x-ax-t*bx,z-az-t*bz);
      if (e<d) { d=e; row=k+t; }
    }
    return d<=REACH ? [row,d] : null;
  };
}

/** How far a point moves with the road: rigidly with its cross section on the asphalt and verge, then fading out.
    from, to: the rows before and after the edit; row, distance: the locator's; half: half the road's width.
    Writes x, height, z into out. False when it stays. Pure otherwise. */
export function shift(from:Float64Array,to:Float64Array,row:number,distance:number,x:number,z:number,half:number,out:number[]) {
  const k=Math.min(Math.floor(row),from.length/ROW-2)*ROW, t=row-k/ROW;
  const lerp=(rows:Float64Array,c:number)=>rows[k+c]*(1-t)+rows[k+ROW+c]*t;
  // The offset along the normal turns with the road; beyond the road's ends the rest is carried along unturned.
  const across=(x-lerp(from,0))*lerp(from,3)+(z-lerp(from,2))*lerp(from,4), side=Math.sign(across), off=Math.abs(across);
  // Asphalt stretches to its new width. What lies beside it keeps its distance to the edge.
  const w0=lerp(from,5), w1=lerp(to,5), wide=side*(off<w0 ? off*w1/w0 : off+w1-w0);
  const lean=(at:number,w:number,rows:Float64Array)=>-Math.max(-w,Math.min(w,at))*lerp(rows,6);
  const dx=lerp(to,0)-lerp(from,0)+wide*lerp(to,3)-across*lerp(from,3);
  const dy=lerp(to,1)-lerp(from,1)+lean(wide,w1,to)-lean(across,w0,from);
  const dz=lerp(to,2)-lerp(from,2)+wide*lerp(to,4)-across*lerp(from,4);
  const change=Math.max(Math.abs(dy),Math.hypot(dx,dz));
  if (change<1e-4) return false;
  const u=(distance-half-VERGE)/Math.min(REACH-half-VERGE,Math.max(MIN_RUNOUT,RUNOUT*change));
  if (u>=1) return false;
  const weight=u<=0 ? 1 : 1-u*u*(3-2*u);
  out[0]=dx*weight; out[1]=dy*weight; out[2]=dz*weight;
  return true;
}
