import {curveAt, sectionAt, type Route} from "../curves";
import {crossSection, isLap, type Layout, type TrackShape} from "../layout";
import type {Elevation} from "../profile";
import type {Row} from "../road";

/** Beyond this distance from the road's centre nothing follows an edit. */
export const REACH = 120;
/** The verge beside the asphalt keeps its height to the road, so no step opens at the edge. */
const VERGE = 1.5;
/** Ground runs back to its old place over three times the change: at most a 1:2 slope where the blend is steepest. */
const RUNOUT = 3, MIN_RUNOUT = 12;
const STEP = 2;
/** Distances of rows differ by no more than this in metres where they mean the same place. */
const ROUNDED = 1e-3;

/** terrain, fastDesign: what the drawing puts on the opened land and beside its road. */
export interface Course {plan:TrackShape & Pick<Layout,"land"|"terrain"|"fastDesign"|"looks">; road:Route; elevation:Elevation}

/** Rows along the road, every two metres: plan x, height, plan y, the unit normal to the right, half the width, the cross slope, and the width
 * of the strips that an edit laid along the left and the right edge. */
export interface Frame {rows:Float64Array; count:number; step:number; length:number; lap:boolean}

export const ROW = 9;

/** Sample a course at the given stations. The normal is averaged across joints so a kinked line never tears the ground.
 * gone: rows without road. The road beside them ends there, so its direction never looks across the gap. Pure. */
function rowsAt({plan,road,elevation}:Course,stations:number[],gone?:Set<number>) {
  const n=stations.length, rows=new Float64Array(n*ROW), places=stations.map(s=>sectionAt(road,s)), beside=(i:number,k:number)=>places[k<0 || k>=n || gone?.has(k) ? i : k].position;
  for (let i=0;i<n;i++) {
    const {i:section,t,position:p}=places[i];
    let a=beside(i,i-1), b=beside(i,i+1);
    if (a===b) { a=sectionAt(road,Math.max(0,stations[i]-.5)).position; b=sectionAt(road,Math.min(road.length,stations[i]+.5)).position; }
    const d=Math.hypot(b.x-a.x,b.y-a.y) || 1, {width,bank}=crossSection(plan,section,t);
    // Rows count along the opened road. Where that is driven the other way now, its left edge is the right one.
    const way=curveAt(road.sections[section],t).direction, turn=way.x*(b.x-a.x)+way.y*(b.y-a.y)<0 ? -1 : 1;
    rows.set([p.x,elevation.at(stations[i]).height,p.y,-(b.y-a.y)/d,(b.x-a.x)/d,width/2,turn*Math.tan(bank*Math.PI/180)],i*ROW);
  }
  return rows;
}

export function frameOf(course:Course):Frame {
  const {road}=course, count=Math.max(2,Math.ceil(road.length/STEP)+1), step=road.length/(count-1);
  return {rows:rowsAt(course,Array.from({length:count},(_,i)=>i*step)),count,step,length:road.length,lap:isLap(course.plan)};
}

/** Old road that is still there: from where to where along the opened track, and the places of both along the edited course. On a road
 * that is driven the other way now the second place comes before the first. */
type Span=[from:number,to:number,at:number,end:number];

/** The stretches of the opened track that the edited course still leads over, by their old distance. The rows of its bands know that
 * distance; what another shape has replaced lies evenly between them, as long as the road goes on in the same direction there. Pure. */
function readSpans(frame:Frame,{plan,road}:Course):Span[] {
  const {length,lap}=frame;
  /** A place on a band: old distance, new distance, which band, and whether road leads there from the one before. */
  interface Anchor {old:number; now:number; band:number; joined:boolean}
  const anchors:Anchor[]=[], ways:number[][]=[];
  /** The way from one old distance to another, over the start of a lap where that is the shorter one. */
  const step=(a:number,b:number)=>{ const d=b-a; return lap && Math.abs(d)>length/2 ? d-Math.sign(d)*length : d; };
  let joined=true;
  road.sections.forEach((part,i)=>{
    if (plan.nodes[i].gap) { joined=false; return; }
    if (!("line" in part)) return;
    const own:Anchor[]=part.line.rows.flatMap(([,,,origin],k)=>origin===null ? [] : [{old:origin,now:part.s+part.line.s[k],band:ways.length,joined:true}]);
    if (own.length<2) return;
    own[0].joined=joined;
    joined=true;
    ways.push([own[0],own.at(-2)!].map((a,k)=>Math.sign(step(a.old,(k ? own.at(-1)! : own[1]).old))));
    anchors.push(...own);
  });
  if (anchors.length<2) return [];
  const closed=isLap(plan);
  if (closed) anchors.push({...anchors[0],now:anchors[0].now+road.length,joined});
  const spans:Span[]=[];
  for (let i=1;i<anchors.length;i++) {
    const a=anchors[i-1], b=anchors[i], {old:from,now:at}=a, {old:to,now:end}=b;
    if (!b.joined) continue;
    let d=step(from,to);
    if (a.band!==b.band || i===anchors.length-1 && closed) {
      const way=ways[a.band][1];
      if (way!==ways[b.band][0]) continue;
      // Between two bands a lap can lead on by more than half its length.
      if (lap) { d=way*(((way*(to-from))%length+length)%length); if (Math.abs(d)>length-.5) d=0; }
      else if (Math.sign(d)===-way) continue;
    }
    if (!d) continue;
    // The rows round their distances, so the last one can lie a little past the end.
    if (d>0 && from+d<=length+ROUNDED) spans.push([from,Math.min(length,from+d),at,end]);
    else if (d<0 && from+d>=-ROUNDED) spans.push([Math.max(0,from+d),from,end,at]);
    else {
      // Over the old start of a lap, wherever the road begins now.
      const first=d>0 ? length-from : from, seam=at+(end-at)*first/Math.abs(d);
      if (first>0) spans.push(d>0 ? [from,length,at,seam] : [0,from,seam,at]);
      if (Math.abs(d)>first) spans.push(d>0 ? [0,to,seam,end] : [to,length,end,seam]);
    }
  }
  return spans.sort((a,b)=>a[0]-b[0]);
}

/** One edit asks for the same answer several times, and each time that takes a walk along the whole track. */
function once<T>(read:(frame:Frame,course:Course)=>T) {
  const known=new WeakMap<Course,{frame:Frame; value:T}>();
  return (frame:Frame,course:Course)=>{
    let has=known.get(course);
    if (has?.frame!==frame) known.set(course,has={frame,value:read(frame,course)});
    return has!.value;
  };
}
const spansOf=once<readonly Span[]>(readSpans);

/** Where every imported row lies on the edited course. Where the road is gone the ground stays as it was. Pure. */
export const moved=(frame:Frame,course:Course)=>movedRows(frame,course).slice();
const movedRows=once((frame:Frame,course:Course)=>{
  const spans=spansOf(frame,course), {length}=course.road;
  if (!spans.length) return frame.rows.slice();
  let k=0;
  const gone=new Set<number>();
  const stations=Array.from({length:frame.count},(_,i)=>{
    const s=i*frame.step;
    while (k<spans.length-1 && s>spans[k][1]) k++;
    const [from,to,at,end]=spans[k];
    if (s<from-.01 || s>to+.01) gone.add(i);
    const now=at+Math.min(1,Math.max(0,(s-from)/(to-from || 1)))*(end-at);
    return Math.max(0,Math.min(length,now>length+1e-9 ? now-length : now));
  });
  const rows=rowsAt(course,stations,gone);
  for (const i of gone) rows.set(frame.rows.subarray(i*ROW,(i+1)*ROW),i*ROW);
  return rows;
});

/** The stretches of the opened track that are no road any more, by their old distance. Pure. */
export function missing(frame:Frame,course:Course) {
  const out:[number,number][]=[];
  let end=0;
  for (const [from,to] of [...spansOf(frame,course),[frame.length,frame.length]]) {
    if (from-end>.05) out.push([end,from]);
    end=Math.max(end,to);
  }
  return out;
}

/** Tells whether any row from one to another differs between two states of the road, or one beside them. Pure. */
export function rowsBetween(a:Float64Array,b:Float64Array) {
  const n=a.length/ROW, before=new Uint32Array(n+1);
  for (let i=0;i<n;i++) {
    let same=true;
    for (let c=i*ROW;same && c<(i+1)*ROW;c++) same=Math.abs(a[c]-b[c])<1e-6;
    before[i+1]=before[i]+Number(!same);
  }
  return (first:number,last:number)=>last>=first && before[Math.min(n,Math.ceil(last)+2)]>before[Math.max(0,Math.floor(first)-1)];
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

/** The stretches where the road no longer covers its old place, by their old distance: it lies more than a hand's breadth beside it or
 * became narrower. Pure. */
export function strayed({rows,step}:Frame,to:Float64Array) {
  const out:[number,number][]=[];
  for (let i=0;i<rows.length;i+=ROW) {
    if (Math.hypot(to[i]-rows[i],to[i+2]-rows[i+2])<.25 && to[i+5]>rows[i+5]-.1) continue;
    const s=i/ROW*step, last=out.at(-1);
    if (last && s-last[1]<1.5*step) last[1]=s;
    else out.push([s,s]);
  }
  return out;
}

/** Finds for a station of an edited road the station of the opened one that it was. own: false on new road. That goes back along the opened
 * road from where it joins it, and back again at the end, so its look continues without a seam. turn: -1 where the road is driven the
 * other way now, so that left is right. Without any opened road left it goes along the whole old one. Pure. */
export function origins(frame:Frame,edited:Course) {
  const start=(s:Span)=>Math.min(s[2],s[3]), end=(s:Span)=>Math.max(s[2],s[3]), way=(s:Span)=>s[3]<s[2] ? -1 : 1;
  const spans=[...spansOf(frame,edited)].sort((a,b)=>start(a)-start(b)), {length}=frame;
  const turned=(s:number)=>{ const w=((s%(2*length))+2*length)%(2*length); return w>length ? 2*length-w : w; };
  let k=0;
  return (now:number):{s:number; own:boolean; turn:number}=>{
    if (!spans.length) return {s:turned(now),own:false,turn:1};
    while (k>0 && now<start(spans[k])) k--;
    while (k<spans.length-1 && now>end(spans[k])+.01) k++;
    const span=spans[k], [from,to,at,till]=span;
    if (now>=start(span)-.01 && now<=end(span)+.01) return {s:from+(to-from)*Math.min(1,Math.max(0,(now-at)/(till-at || 1))),own:true,turn:way(span)};
    const before=now<start(span) ? spans[k-1] : span, near=before ?? span, turn=way(near);
    // Where the road stands at the near end of that stretch, and from there back over it.
    const edge=before ? near[turn>0 ? 1 : 0] : near[turn>0 ? 0 : 1], off=before ? now-end(near) : start(near)-now;
    return {s:turned(before ? edge-turn*off : edge+turn*off),own:false,turn};
  };
}

/** Finds the place of the opened road along the edited one, or null where that road is gone. Pure. */
export function stations(frame:Frame,course:Course) {
  const spans=spansOf(frame,course), {length}=course.road;
  return (old:number)=>{
    // The first one that does not end before it. A long track has thousands, and every row asks.
    let low=0, high=spans.length;
    while (low<high) { const mid=(low+high)>>1; if (spans[mid][1]+.01<old) low=mid+1; else high=mid; }
    const span=spans[low];
    if (!span || old<span[0]-.01) return null;
    const [from,to,at,end]=span, s=at+Math.min(1,Math.max(0,(old-from)/(to-from || 1)))*(end-at);
    return {s:s>length+1e-9 ? s-length : s};
  };
}

/** Whether the edited road still begins and ends where the opened one did, driven the same way. Otherwise the start and the finish
 * have to be set anew: behind the old start of a route, cars stand on land that does not go along with the road. A lap that became a route, or the other way round, has neither of the old ones. Pure. */
export function ends(frame:Frame,course:Course) {
  const {length}=course.road, same=isLap(course.plan)===frame.lap, from=origins(frame,course), now=movedRows(frame,course);
  if (!length) return {start:true,finish:true};
  const at=(now:number,then:number)=>{ const {s,own,turn}=from(now); return same && own && turn>0 && Math.abs(s-then)<.05; };
  const still=(row:number)=>frame.lap || [0,1,2,3,4].every(c=>Math.abs(now[row*ROW+c]-frame.rows[row*ROW+c])<.05);
  return {start:at(0,0) && still(0),finish:at(length,frame.length) && still(frame.count-1)};
}

/** Compares the rows of an edited road with the opened one: how far along that a row lay and how far beside it, its height and slope there,
 * and whether it still is the same place, height, direction, width and slope to within a centimetre. The rows know their old distance, so
 * a road that comes back over itself is never taken for its other direction. Null where the row was no road of the opened track. Pure. */
export function comparison(frame:Frame,opened:Course,edited:Course) {
  const was=origins(frame,edited), {plan,road,elevation}=opened;
  return ({x,y,s:now,left,right,h,crossSlope}:Row)=>{
    const old=was(now);
    if (!old.own) return null;
    let s=Math.min(road.length,Math.max(0,old.s)), hit=sectionAt(road,s), way=curveAt(road.sections[hit.i],hit.t).direction;
    // Sideways only: along the road a rounded distance may be off by a little.
    s=Math.min(road.length,Math.max(0,s+(x-hit.position.x)*way.x+(y-hit.position.y)*way.y));
    hit=sectionAt(road,s); way=curveAt(road.sections[hit.i],hit.t).direction;
    const {width,bank}=crossSection(plan,hit.i,hit.t), wide=Math.hypot(right.x-left.x,right.y-left.y), off=Math.hypot(x-hit.position.x,y-hit.position.y);
    const height=elevation.at(s).height, slope=old.turn*Math.tan(bank*Math.PI/180);
    return {s,off,h:height,slope,same:off<.01 && Math.abs(h-height)<.01 && Math.abs(wide-width)<.02 && Math.abs(crossSlope-slope)<.001 && Math.abs((right.x-left.x)*way.x+(right.y-left.y)*way.y)<.05*wide};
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
  // Asphalt stretches to its new width. What lies beside it keeps its distance to the edge, or to the strip there.
  const w0=lerp(from,5), w1=lerp(to,5), strip=off<w0 ? 0 : lerp(to,side<0 ? 7 : 8), wide=side*(off<w0 ? off*w1/w0 : off+w1-w0+strip);
  const lean=(at:number,w:number,rows:Float64Array)=>-Math.max(-w,Math.min(w,at))*lerp(rows,6);
  const dx=lerp(to,0)-lerp(from,0)+wide*lerp(to,3)-across*lerp(from,3);
  const dy=lerp(to,1)-lerp(from,1)+lean(wide,w1+strip,to)-lean(across,w0,from);
  const dz=lerp(to,2)-lerp(from,2)+wide*lerp(to,4)-across*lerp(from,4);
  const change=Math.max(Math.abs(dy),Math.hypot(dx,dz));
  if (change<1e-4) return false;
  const edge=Math.max(half,w0), u=(distance-edge-VERGE)/Math.min(REACH-edge-VERGE,Math.max(MIN_RUNOUT,RUNOUT*change));
  if (u>=1) return false;
  const weight=u<=0 ? 1 : 1-u*u*(3-2*u);
  out[0]=dx*weight; out[1]=dy*weight; out[2]=dz*weight;
  return true;
}

/** Enter the strips beside the edited road into its moved rows. widths: left and right at a station, in driving direction. Pure otherwise. */
export function layStrips(frame:Frame,course:Course,rows:Float64Array,widths:(s:number)=>[number,number]) {
  const now=stations(frame,course), old=origins(frame,course);
  for (let i=0;i<frame.count;i++) {
    const at=now(i*frame.step);
    if (!at) continue;
    const [left,right]=widths(at.s), turned=old(at.s).turn<0;
    rows[i*ROW+7]=turned ? right : left;
    rows[i*ROW+8]=turned ? left : right;
  }
}
