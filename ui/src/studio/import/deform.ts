import {sectionAt, type Route} from "../curves";
import {crossSection, type Layout} from "../layout";
import type {Elevation} from "../profile";

/** Beyond this distance from the road's centre nothing follows an edit. */
export const REACH = 120;
/** The verge beside the asphalt keeps its height to the road, so no step opens at the edge. */
const VERGE = 1.5;
/** Ground runs back to its old place over three times the change: at most a 1:2 slope where the blend is steepest. */
const RUNOUT = 3, MIN_RUNOUT = 12;
const STEP = 2;

export interface Course {plan:Layout; road:Route; elevation:Elevation}

/** Rows along the road, every two metres: plan x, height, plan y, the unit normal to the right, half the width and the cross slope. */
export interface Frame {rows:Float64Array; count:number; step:number; length:number}

const ROW = 7;

/** Sample a course at the given stations. The normal is averaged across joints so a kinked line never tears the ground. Pure. */
function rowsAt({plan,road,elevation}:Course,stations:number[]) {
  const n=stations.length, rows=new Float64Array(n*ROW), places=stations.map(s=>sectionAt(road,s));
  for (let i=0;i<n;i++) {
    const {i:section,t,position:p}=places[i], a=places[Math.max(0,i-1)].position, b=places[Math.min(n-1,i+1)].position, d=Math.hypot(b.x-a.x,b.y-a.y) || 1;
    const {width,bank}=crossSection(plan,section,t);
    rows.set([p.x,elevation.at(stations[i]).height,p.y,-(b.y-a.y)/d,(b.x-a.x)/d,width/2,Math.tan(bank*Math.PI/180)],i*ROW);
  }
  return rows;
}

export function frameOf(course:Course):Frame {
  const {road}=course, count=Math.max(2,Math.ceil(road.length/STEP)+1), step=road.length/(count-1);
  return {rows:rowsAt(course,Array.from({length:count},(_,i)=>i*step)),count,step,length:road.length};
}

/** Where every imported row lies on the edited course. The rows of its bands know their old distance. What another shape has
 * replaced stretches evenly between them, and where the road is gone the ground stays as it was. Null without any imported road. Pure. */
export function moved(frame:Frame,course:Course) {
  const {plan,road}=course, lap=plan.closed;
  // Old distance, new distance, and whether road leads there from the one before.
  let anchors:[number,number,boolean][]=[], joined=true;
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
  if (lap) {
    // The lap may start elsewhere now. Begin with the place where it started before, and close the round.
    const seam=anchors.findIndex(([origin],i)=>i>0 && origin<anchors[i-1][0]);
    if (seam>0) anchors=[...anchors.slice(seam),...anchors.slice(0,seam).map(([o,s,on]):typeof anchors[number]=>[o,s+road.length,on])];
    anchors.push([anchors[0][0]+frame.length,anchors[0][1]+road.length,joined]);
  }
  let k=0;
  const gone:number[]=[];
  const stations=Array.from({length:frame.count},(_,i)=>{
    let s=i*frame.step;
    if (lap && s<anchors[0][0]) s+=frame.length;
    if (s<anchors[k][0]) k=0;
    while (k<anchors.length-2 && s>anchors[k+1][0]) k++;
    const [a,from]=anchors[k], [b,to,on]=anchors[k+1];
    if (!on || s<a-.01 || s>b+.01) gone.push(i);
    const at=from+Math.min(1,Math.max(0,(s-a)/(b-a || 1)))*(to-from);
    return Math.max(0,Math.min(road.length,at>road.length+1e-9 ? at-road.length : at));
  });
  const rows=rowsAt(course,stations);
  for (const i of gone) rows.set(frame.rows.subarray(i*ROW,(i+1)*ROW),i*ROW);
  return rows;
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
