import {worlds} from "../designCatalog";
import {clamp} from "./curves";
import {roadAt,type Course} from "./designCourse";
import {smooth} from "./landscape";
import rules from "./songRules.json";
import type {GroundPoint,edgeField} from "./terrainField";

type Nearest=ReturnType<typeof edgeField>;
export type VergePlan=ReturnType<typeof vergePlan>;
export type VergeRow=VergePlan["rows"][number];

/** Market fronts, the width of the stone pavement and the sheltered bay share
 * the same quarters even when the two kerbs have different lengths. Pure. */
export function markets(length:number,count=Math.max(1,Math.round(length/1620))) {
  const span=length/count,street=Math.min(720,.72*span,Math.max(230,.39*span));
  return Array.from({length:count},(_,i)=>{
    const start=i*span+(span-street)/2;
    return {start,end:start+street,approach:i*span};
  });
}

/** Signed curvature over one 10 m window. Use distances along the guide so an
 * extra elevation key cannot turn a small kink into a racing bend. Pure. */
export function curvature(guide:Course["guide"]) {
  return guide.map(({s})=>{
    const a=roadAt(guide,s-5).right,b=roadAt(guide,s+5).right;
    return Math.atan2(a[0]*b[2]-a[2]*b[0],a[0]*b[0]+a[2]*b[2])/10;
  });
}

function racingKerbs(course:Course) {
  const {guide,open,world,pit,spans}=course,n=guide.length,length=guide[n-1].s;
  const mask=new Uint8Array(n);
  if (open || world==="city" || world==="favelas" || world==="morocco" || world in rules.coasts || world==="redwood" || world==="touge" || world==="space") return mask;
  const bends=curvature(guide);
  const clear=(s:number)=>s>course.start+12 && s<length-12 && !(pit && s>=pit.start && s<=pit.end) &&
    !spans.some(({from,to})=>s>=from-20 && s<=to+20);
  // As in songmars.kerbs, clip short wiggles, paint the apex and the exit on
  // the other side. The last two car lengths remain clear after a bend.
  for (let a=0;a<n;) {
    if (Math.abs(bends[a])<=1/rules.bendRadius) { a++; continue; }
    let b=a,peak=0,total=0;
    while (b<n && Math.abs(bends[b])>1/rules.bendRadius) {
      peak=Math.max(peak,Math.abs(bends[b]));
      total+=bends[b++];
    }
    const end=guide[b-1].s,span=end-guide[a].s;
    if (span>=10) {
      const side=total<0 ? 1 : 2;
      for (let i=a;i<n && guide[i].s<=end+10;i++) if (clear(guide[i].s)) {
        if (i<b && bends[i]*Math.sign(total)>=.75*peak) mask[i]|=side;
        if (guide[i].s>=end-span/4) mask[i]|=3-side;
      }
    }
    a=b;
  }
  return mask;
}

/** The quay narrows between towns, the Rio sidewalk at forest clearings.
 * Pit garages use the additional apron and never share it with a sidewalk. Pure. */
type Zone={start:number;end:number};
function profile(course:Course,s:number,zones:Zone[]) {
  const {world}=course;
  if (world==="touge") return {field:rules.touge.gutter,walk:rules.touge.shelf,rise:0};
  if (world==="redwood") return {field:rules.redwood.verge,walk:0,rise:0};
  if (world==="favelas") {
    // Keep a broad landing at the houses, a narrow coping in a clearing.
    const gap=Math.max(0,...zones.map(z=>Math.min(s-z.start,z.end-s)));
    const forest=smooth(clamp((gap-4)/6,0,1));
    return {field:rules.gutter+1.55*smooth(clamp(gap/30,0,1)),walk:5.72-5.22*forest,rise:.57*forest};
  }
  if (world==="morocco") {
    const gap=Math.min(...zones.map(z=>Math.max(z.start-s,s-z.end)));
    return {field:2+(rules.field-2)*smooth(clamp(gap/55,0,1)),walk:.34+6*smooth(clamp((9-gap)/8,0,1)),rise:0};
  }
  // The concrete city deck has no gravel. Jungle stilt houses need an
  // unobstructed strip immediately beyond the village's five-metre verge.
  if (world==="city") return {field:0,walk:.9,rise:0};
  if (world==="space") return {field:0,walk:0,rise:0};
  return {field:world==="jungle" ? 5 : rules.field,walk:0,rise:0};
}

/** Limit the width to our own bank. At a taper a perpendicular is shorter than
 * the cross section, so compare against the projection of the two adjoining
 * chords. Keep a little real terrain between the two verges of a hairpin. Pure. */
function clearance(p:GroundPoint,dx:number,dz:number,span:number,projection:number,nearest:Nearest) {
  if (projection<.1) return 0;
  let low=0,high=span;
  for (let i=0;i<9;i++) {
    const r=i ? (low+high)*.5 : high;
    if (nearest(p.x+dx*r,p.z+dz*r).d>=r*projection*.995) {
      if (!i) return span;
      low=r;
    } else high=r;
  }
  return .93*low;
}

/** Offset each paired road edge exactly once. Converging cross sections must
 * stop before they cross, even where an inner hairpin has no neighbouring road.
 * Both the triangulation boundary and all fitted strips reuse these rows. Pure. */
export function vergePlan(course:Course,points:GroundPoint[],nearest:Nearest,forest:Zone[]) {
  const {guide,world,open}=course;
  const n=guide.length,last=n-1,length=guide[last].s;
  const kerbs=racingKerbs(course),zones=world==="favelas" ? forest : markets(length);
  const rows=points.map((p,k)=>{
    const i=k>>1,side=k&1,op=points[k^1],s=guide[i].s;
    const dx=p.x-op.x,dz=p.z-op.z,dh=p.h-op.h;
    const width=Math.hypot(dx,dz)||1,ux=dx/width,uz=dz/width;
    const cosine=width/(Math.hypot(width,dh)||1),slope=dh/width;
    const {field,walk,rise}=profile(course,s,zones);
    const full=(rules.shoulder+field)*cosine+walk;
    let projection=1;
    for (const j of [i-1,i+1]) {
      if (j<0 || j>last) continue;
      const q=points[2*j+side],x=q.x-p.x,z=q.z-p.z;
      const across=(x*uz-z*ux)*(side ? 1 : -1)*Math.sign(j-i);
      projection=Math.min(projection,across/(Math.hypot(x,z)||1));
    }
    const limit=clearance(p,ux,uz,full,projection,nearest);
    return {p,ux,uz,s,side,field,walk,rise,cosine,slope,limit,kerb:!!(kerbs[i]&(1<<side)),
      shoulder:0,rim:0,cap:0,outer:0,lift:0};
  });
  for (let k=2;k<rows.length;k++) {
    const a=rows[k-2],b=rows[k],sign=b.side ? 1 : -1;
    const bend=(a.ux*b.uz-a.uz*b.ux)*sign;
    if (bend<=0) continue;
    const dx=b.p.x-a.p.x,dz=b.p.z-a.p.z;
    // Keep one fifth of the smaller chord at the tip of a tight inner bend.
    a.limit=Math.min(a.limit,.8*Math.max(0,sign*(dx*b.uz-dz*b.ux))/bend);
    b.limit=Math.min(b.limit,.8*Math.max(0,sign*(dx*a.uz-dz*a.ux))/bend);
  }
  function seam() {
    if (!open) for (const i of [0,1]) {
      const a=rows[i],b=rows[2*last+i];
      a.limit=b.limit=Math.min(a.limit,b.limit);
    }
  }
  // A 1:3 taper gives the driver time to see the verge run out. Propagate
  // across the start line on a lap, including a pinch at the very last knot.
  for (let pass=0;pass<(open ? 1 : 2);pass++) {
    seam();
    for (let i=2;i<rows.length;i++) {
      const a=rows[i-2],b=rows[i];
      b.limit=Math.min(b.limit,a.limit+(b.s-a.s)/3);
    }
    for (let i=rows.length-3;i>=0;i--) {
      const a=rows[i],b=rows[i+2];
      a.limit=Math.min(a.limit,b.limit+(b.s-a.s)/3);
    }
  }
  seam();
  const outer=rows.map(r=>{
    r.shoulder=Math.min(r.limit,rules.shoulder*r.cosine);
    r.rim=Math.min(r.limit,r.shoulder+r.field*r.cosine);
    r.outer=Math.min(r.limit,r.rim+r.walk);
    r.cap=Math.min(r.outer,r.rim+(world==="morocco" ? .34 : world==="city" ? .24 : .19));
    r.lift=clamp((r.outer-r.rim)/.19,0,1);
    return atRow(r,r.outer);
  });
  const {road}=worlds[world];
  return {world,rows,outer,family:road.shoulder ?? road.material,barriers:course.barriers};
}

/** A bank continues over the shoulder and runoff. The footway is level across its width. Pure. */
export function atRow(r:{p:GroundPoint;ux:number;uz:number;rim:number;slope:number},d:number,lift=0) {
  return {x:r.p.x+r.ux*d,z:r.p.z+r.uz*d,h:r.p.h+Math.min(r.rim,d)*r.slope+lift};
}
