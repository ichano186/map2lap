import type {Scene} from "./export/scene";
import {rowWidth,STRIPS} from "./pavement";

/** The lanes of CSP's Traffic Planner, as track/songtraffic.py writes them for song tracks. songDivider: so many lanes from the left are oncoming if the driver wants that.
 * songOpen, songMerge: the lane beside the start and the end of one that opens and closes on the way. */
export interface Traffic {lanes:{id:number;name:string;role:1;points:number[][];loop:boolean;params?:{songOpen?:number;songMerge?:number}}[]; intersections:[]; areas:[]; songDivider:number;
  rules:{laneRoles:{name:string;priority:number;speedLimit:number}[]}}

/** Metres: a traffic car is two wide and needs some air to the next lane. */
const NARROW=2.4;
/** CSP lays a cubic through the points. Eight metres are enough on a straight, a hairpin needs them closer. Metres and radians. */
const FAR=8,NEAR=3,TURN=.15;
/** A car needs so much air to the edge that moves inwards where a lane closes. Metres from the middle of its lane. */
const CLEAR=1.5;
/** The traffic mode moves cars only between paths that lie this far apart, in metres. Beyond, a lane ends like the road. */
const BESIDE=[2.6,5.9] as const;
/** Shorter pieces have no room for a car to appear and to leave. Metres. */
const SHORT=48;

/** The rows of the deck through which a lane goes, from first to last. Pure. */
function knots({position:p,stations:s}:Scene["deck"],first:number,last:number) {
  const stride=3*(STRIPS+1),middle=3*STRIPS/2,kept=[first];
  const heading=(r:number)=>{ const a=r*stride+middle,b=a+stride; return Math.atan2(p[b+2]-p[a+2],p[b]-p[a]); };
  let from=heading(first),before=first;
  for (let r=first+1;r<last;r++) {
    // Two sections share the place where they meet, so its second row has no direction from the first.
    if (s[r+1]-s[r]<1e-4) continue;
    const at=s[kept.at(-1)!],turned=Math.abs(Math.atan2(Math.sin(heading(r)-from),Math.cos(heading(r)-from)));
    if (s[r]-at>FAR || turned>TURN && s[r]-at>=NEAR) {
      const row=s[r]-at>FAR && before>kept.at(-1)! ? before : r;
      kept.push(row);
      from=heading(row);
    }
    before=r;
  }
  if (kept.length>1 && s[last]-s[kept.at(-1)!]<1) kept.pop();
  return [...kept,last];
}

/** One path in the middle of each lane, in the way of the road. It pauses where the road has a gap or gets too narrow, and where its lane closes. There
 * the cars move over to the next lane towards the middle. Undefined: no lane has room for a car. Pure. */
export function traffic({deck,surface,closed}:Pick<Scene,"deck"|"surface"|"closed">):Traffic|undefined {
  const {position:p,stations:s,ends,split}=deck,size=s.length,open=new Uint8Array(size),wide=new Float32Array(size);
  const left=(r:number)=>split?.[2*r] ?? 1,all=(r:number)=>split?.[2*r+1] ?? 2;
  for (let r=0,part=0;r<size;r++) {
    while (r>=ends[part]) part++;
    wide[r]=rowWidth(p,r)/all(r);
    open[r]=Number(!surface.parts[part].gap && wide[r]>=NARROW);
  }
  /** Where the middle of lane k ahead lies, in lanes from the left edge. Both directions share the last one, so the way ahead moves to its middle. */
  const middleOf=(k:number,r:number)=>left(r)+k+.5-(k===0 && all(r)<2 ? (2-all(r))/2 : 0);
  /** Whether lane k ahead of the middle has room at a row. */
  const fits=(k:number,r:number)=>{
    if (!open[r]) return false;
    const middle=middleOf(k,r);
    return Math.min(middle,all(r)-middle)*wide[r]>=Math.min(CLEAR,wide[r]/2-.01);
  };
  type Run={k:number;spans:[number,number][];loop:boolean};
  const runs:Run[]=[],most={left:0,right:0};
  for (let r=0;r<size;r++) { most.left=Math.max(most.left,left(r)); most.right=Math.max(most.right,all(r)-left(r)); }
  for (let k=-Math.ceil(most.left);k<Math.ceil(most.right);k++) {
    const spans:[number,number][]=[];
    for (let r=0,start=-1;r<size;r++) {
      if (fits(k,r)) { if (start<0) start=r; if (r===size-1) spans.push([start,r]); }
      else if (start>=0) { spans.push([start,r-1]); start=-1; }
    }
    const whole=closed && spans.length===1 && spans[0][0]===0 && spans[0][1]===size-1;
    // On a lap a lane goes on across the timing line, which is both the first and the last row.
    const across=closed && spans.length>1 && spans[0][0]===0 && spans.at(-1)![1]===size-1;
    const own:Run[]=(across ? spans.slice(1,-1) : spans).map(span=>({k,spans:[span],loop:whole}));
    if (across) own.push({k,spans:[spans.at(-1)!,spans[0]],loop:false});
    runs.push(...own.filter(({spans})=>spans.reduce((n,[a,b])=>n+s[b]-s[a],0)>=SHORT));
  }
  if (!runs.length) return;
  const panels=[...new Set(runs.map(run=>run.k))],holds=({spans}:Run,r:number)=>spans.some(([a,b])=>r>=a && r<=b);
  /** The lane into which cars move where this one ends at a row, and next is the row beyond. */
  const beside=(k:number,r:number,next:number)=>{
    if (next<0 || next>=size || !open[next] || wide[r]<BESIDE[0] || wide[r]>BESIDE[1]) return;
    const id=runs.findIndex(run=>run.k===(k<0 ? k+1 : k-1) && holds(run,r))+1;
    return id || undefined;
  };
  const lanes=runs.map(({k,spans,loop},i):Traffic["lanes"][number]=>{
    const rows=spans.flatMap(([a,b],j)=>knots(deck,a,b).slice(j ? 1 : 0)),id=i+1,first=spans[0][0],last=spans.at(-1)![1];
    const points=(loop ? rows.slice(0,-1) : rows).map(r=>{
      const column=middleOf(k,r)/all(r)*STRIPS,c=Math.min(STRIPS-1,Math.floor(column)),f=column-c,a=3*(r*(STRIPS+1)+c);
      return [0,1,2].map(q=>Number((p[a+q]*(1-f)+p[a+3+q]*f).toFixed(4)));
    });
    const songOpen=loop ? undefined : beside(k,first,first-1),songMerge=loop ? undefined : beside(k,last,last+1);
    return {id,name:`Lane ${panels.indexOf(k)+1} (${id})`,role:1,points,loop,...(songOpen || songMerge) && {params:{...songOpen && {songOpen},...songMerge && {songMerge}}}};
  });
  return {lanes,intersections:[],areas:[],songDivider:panels.filter(k=>k<0).length,rules:{laneRoles:[{name:"Road",priority:0,speedLimit:110}]}};
}
