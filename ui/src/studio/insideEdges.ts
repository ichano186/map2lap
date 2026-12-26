import {distance,mix,type Vec} from "./curves";
import type {Fold,Row} from "./road";

type Side="left"|"right";
// The finest longitudinal spacing on a crest or a change of bank, in metres.
export const FINE_PITCH=.10;
const area=(a:Vec,b:Vec,c:Vec)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const height=(r:Row,side:Side)=>r.rim?.[side] ?? (side==="left" ? r.h+r.rise : r.h-r.rise);

/** Whether the inside edge turns past a cross section, even where an abrupt change of
 * heading over a very short chord leaves both sampled radii greater than half the width. Pure. */
function turned(a:Row,b:Row,side:Side) {
  const u=a[side],v=b[side],sign=side==="right" ? 1 : -1;
  if (u===v) return false;
  let tolerance=0;
  if (a.rim || b.rim) {
    // At a join a tiny remnant of the loop can reverse when subdivided for AC and
    // rounded to float32. Allow one last-place error per fine step at this location.
    const steps=Math.ceil(Math.hypot(distance(a,b),b.h-a.h)/FINE_PITCH);
    tolerance=2**-23*(Math.abs(u.x)+Math.abs(u.y))*steps*distance(u,a);
  }
  return sign*area(u,v,a)>-tolerance || sign*area(u,v,b)>-tolerance;
}

/** The intersection of the two approaches on the inside of a turn. Pure. */
function cross(a:Row,b:Row,c:Row,d:Row,side:Side) {
  const p=a[side],q=b[side],r=c[side],s=d[side];
  const start=area(p,q,r),div=start-area(p,q,s);
  if (!div) return;
  const u=area(r,s,p)/-div,t=start/div;
  if (u<0 || u>1 || t<0 || t>1) return;
  const first=(1-u)*height(a,side)+u*height(b,side);
  const last=(1-t)*height(c,side)+t*height(d,side);
  return {point:mix(p,q,u),h:(first+last)/2};
}

/** Find the loop on the offset edge, stopping at four half widths on either side:
 * enough for a 150° street corner, without cutting across a different turn of a switchback. Pure. */
function loop(at:(k:number)=>Row,low:number,high:number,i:number,side:Side,ends:Set<Row>) {
  const a=at(i-1),b=at(i),reach=4*Math.max(distance(a,a[side]),distance(b,b[side]));
  for (let from=i-1;from>low && distance(a,at(from))<=reach;from--) {
    for (let to=i;to<high && distance(b,at(to))<=reach;to++) {
      const joint=cross(at(from-1),at(from),at(to),at(to+1),side);
      if (joint) return {from,to,...joint};
    }
  }
  // Two very close rows can overlap without the approaches intersecting.
  // Let their inside ends meet, keeping earlier joins together.
  let from=i-1,to=i;
  while (from>low && at(from-1)[side]===a[side]) from--;
  while (to<high && at(to+1)[side]===b[side]) to++;
  // Keep the exact transverse edge of a skewed abutment at a section joint.
  for (let k=from;k<=to;k++) if (ends.has(at(k))) return {from,to,point:at(k)[side],h:height(at(k),side)};
  const t=(to-i+1)/(to-from+1);
  return {from,to,point:mix(a[side],b[side],t),h:(1-t)*height(a,side)+t*height(b,side)};
}

type Part={rows:Row[];foldsAt?:Fold[];folds?:boolean};

/** At a shared inside point, follow the triangles from one approach to the other.
 * The outermost strip has zero area at the tip of a fan. An actual fold remains
 * when any ray goes backwards or the sweep reaches the first approach again. Pure. */
function closedFan(at:(i:number)=>Row,from:number,to:number,side:Side) {
  const p=at(from)[side],sign=side==="right" ? 1 : -1;
  let prev=at(from-1)[side],sweep=0;
  for (let i=from;i<=to+1;i++) {
    const next=i>to ? at(i)[side] : at(i);
    const turn=sign*area(p,prev,next);
    if (turn<=0) return false;
    sweep+=Math.atan2(turn,(prev.x-p.x)*(next.x-p.x)+(prev.y-p.y)*(next.y-p.y));
    prev=next;
  }
  return sweep<2*Math.PI;
}

/** Mark only the tight turns for which both approaches really meet. A loop with no
 * remaining inside edge, and a fold at a free end, have no closed fan. */
function joinedTurns(parts:Part[],at:(i:number)=>Row,last:number,lap:boolean) {
  if (!parts.some(p=>p.folds)) return;
  const fans=new Map<Vec,boolean>();
  for (const side of ["left","right"] as const) for (let i=0;i<last;i++) {
    const p=at(i)[side];
    if (at(i+1)[side]!==p || (lap || i>0) && at(i-1)[side]===p) continue;
    let j=i+1;
    while ((lap || j<last) && at(j+1)[side]===p) j++;
    fans.set(p,(lap || i>0 && j<last) && closedFan(at,i,j,side));
    i=j;
  }
  for (const part of parts) {
    if (!part.foldsAt) continue;
    let i=0;
    for (const fold of part.foldsAt) {
      while (i<part.rows.length && part.rows[i].s<fold.from) i++;
      let joined=false,broken=false;
      for (;i<part.rows.length && part.rows[i].s<=fold.to;i++) {
        const row=part.rows[i],left=fans.get(row.left),right=fans.get(row.right);
        if (left || right) joined=true;
        if (left===false || right===false) broken=true;
      }
      if (joined && !broken) fold.joined=true;
    }
    part.folds=part.foldsAt.some(f=>!f.joined);
  }
}

/** Fan the new guide rows into one inside corner. Keep the centre line, outer edge and the
 * author's measurements untouched. Neighbouring sections have separate copies of the shared row. */
export function joinInside(parts:Part[],lap:boolean) {
  if (!parts.some(({rows})=>rows.some((r,i)=>i && (turned(rows[i-1],r,"left") || turned(rows[i-1],r,"right"))))) return;
  const rows:Row[]=[], ends=new Set<Row>();
  for (const part of parts) {
    for (let i=rows.length ? 1 : 0;i<part.rows.length;i++) rows.push(part.rows[i]);
    ends.add(part.rows.at(-1)!);
  }
  ends.add(rows[0]);
  const last=rows.length-1, at=(i:number)=>rows[lap ? (i+last)%last : i];
  for (const side of ["left","right"] as const) {
    for (let i=1;i<=last;i++) {
      if (!turned(at(i-1),at(i),side)) continue;
      const half=Math.floor(last/2);
      const {from,to,point,h}=loop(at,lap ? i-half : 0,lap ? i+half-1 : last,i,side,ends);
      for (let k=from;k<=to;k++) {
        const row=at(k);
        row[side]=point;
        (row.rim ??= {left:row.h+row.rise,right:row.h-row.rise})[side]=h;
      }
      i=Math.max(0,from-1);
    }
  }
  function copy(a:Row,b:Row) {
    if (a.rim) { b.rim={...a.rim}; b.left=a.left; b.right=a.right; }
  }
  if (lap) copy(rows[0],rows[last]);
  for (let i=1;i<parts.length;i++) copy(parts[i-1].rows.at(-1)!,parts[i].rows[0]);
  joinedTurns(parts,at,last,lap);
}
