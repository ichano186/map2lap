import {sectionAt, type Route} from "../curves";
import type {Layout} from "../layout";
import type {Elevation} from "../profile";

/** Beyond this distance from the road's centre nothing follows an edit. */
export const REACH = 120;
/** The verge beside the asphalt keeps its height to the road, so no step opens at the edge. */
const VERGE = 1.5;
/** Ground runs back to its old place over three times the change: at most a 1:2 slope where the blend is steepest. */
const RUNOUT = 3, MIN_RUNOUT = 12;
const STEP = 2;

export interface Course {plan:Layout; road:Route; elevation:Elevation}

/** The imported road as it was: rows of plan x, height, plan y and the unit normal to the right, every two metres. */
export interface Frame {rows:Float64Array; count:number; step:number; stations:number[]; ids:number[]; length:number}

const ROW = 5;

/** Sample a course at the given stations. The normal is averaged across joints so a kinked line never tears the ground. Pure. */
function rowsAt({road,elevation}:Course,stations:number[]) {
  const n=stations.length, rows=new Float64Array(n*ROW), places=stations.map(s=>sectionAt(road,s).position);
  for (let i=0;i<n;i++) {
    const a=places[Math.max(0,i-1)], b=places[Math.min(n-1,i+1)], d=Math.hypot(b.x-a.x,b.y-a.y) || 1;
    rows.set([places[i].x,elevation.at(stations[i]).height,places[i].y,-(b.y-a.y)/d,(b.x-a.x)/d],i*ROW);
  }
  return rows;
}

export function frameOf(course:Course):Frame {
  const {road,plan}=course, count=Math.max(2,Math.ceil(road.length/STEP)+1), step=road.length/(count-1);
  return {rows:rowsAt(course,Array.from({length:count},(_,i)=>i*step)),count,step,length:road.length,
    stations:[...road.sections.map(s=>s.s),road.length],ids:plan.nodes.map(p=>p.id)};
}

/** Where each imported station lies on the edited course: surviving points keep their place and what lies between two of
    them stretches evenly. Null when fewer than two of the imported points are left. Pure. */
export function moved(frame:Frame,course:Course) {
  const now=new Map(course.plan.nodes.map((p,i)=>[p.id,course.road.sections[i]?.s ?? course.road.length]));
  const anchors:[number,number][]=[];
  frame.ids.forEach((id,i)=>{
    const s=now.get(id);
    if (s!==undefined && (!anchors.length || s>anchors.at(-1)![1])) anchors.push([frame.stations[i],s]);
  });
  if (course.plan.closed && anchors.length) anchors.push([frame.length,course.road.length]);
  if (anchors.length<2) return null;
  let k=0;
  const stations=Array.from({length:frame.count},(_,i)=>{
    const s=i*frame.step;
    while (k<anchors.length-2 && s>anchors[k+1][0]) k++;
    const [a,from]=anchors[k], [b,to]=anchors[k+1];
    return Math.min(course.road.length,Math.max(0,from+(s-a)/(b-a)*(to-from)));
  });
  return rowsAt(course,stations);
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
      const ax=rows[k*ROW], az=rows[k*ROW+2], bx=rows[k*ROW+5]-ax, bz=rows[k*ROW+7]-az;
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
  const across=(x-lerp(from,0))*lerp(from,3)+(z-lerp(from,2))*lerp(from,4);
  const dx=lerp(to,0)-lerp(from,0)+across*(lerp(to,3)-lerp(from,3));
  const dy=lerp(to,1)-lerp(from,1);
  const dz=lerp(to,2)-lerp(from,2)+across*(lerp(to,4)-lerp(from,4));
  const change=Math.max(Math.abs(dy),Math.hypot(dx,dz));
  if (change<1e-4) return false;
  const u=(distance-half-VERGE)/Math.min(REACH-half-VERGE,Math.max(MIN_RUNOUT,RUNOUT*change));
  if (u>=1) return false;
  const weight=u<=0 ? 1 : 1-u*u*(3-2*u);
  out[0]=dx*weight; out[1]=dy*weight; out[2]=dz*weight;
  return true;
}
