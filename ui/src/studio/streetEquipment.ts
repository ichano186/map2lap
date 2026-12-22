import {dimensions} from "../designCatalog";
import {clamp} from "./curves";
import {roadAt,type Course,type Frame} from "./designCourse";
import {occupied} from "./designStructures";
import {smooth} from "./landscape";
import type {Landscape,Placement} from "./scenery";
import {accessRail,railOptions,SCENERY} from "./sceneryCatalog";
import {placementRandom} from "./scenerySites";
import rules from "./songRules.json";
import type {GroundPoint} from "./terrainField";
import {atRow,type VergeRow} from "./vergePlan";

interface Foot extends GroundPoint {up:number[];across:number[];rise:number;half:number;height:number}
export interface GuardLink {a:Foot;b:Foot}

/** Interpolate the actual outside of the pit and its shoulder chords, including
 * both narrowing access roads. Positive offsets always point away from traffic. Pure. */
function socket({sites}:Landscape,f:Frame,side:number,offset:(r:VergeRow)=>number) {
  const verges=sites.sockets!;
  const k=2*f.row+side;
  const point=(r:VergeRow)=>atRow(r,offset(r));
  const a=point(verges.rows[k]),b=point(verges.rows[k+2]);
  return {x:a.x+(b.x-a.x)*f.t,z:a.z+(b.z-a.z)*f.t,h:a.h+(b.h-a.h)*f.t};
}

/** Equal intervals between fixed portal ribs. Leave one rib free for the
 * portal frame and alternate the City arms so their warm pools meet. Pure. */
function cityLights({guide,spans}:Course) {
  const result:number[]=[];
  let start=0;
  function row(end:number) {
    const n=Math.ceil((end-start)/36);
    for (let j=1;j<n;j++) {
      const s=start+(end-start)*j/n;
      if (s-start>=dimensions.tunnel.bay && end-s>=dimensions.tunnel.bay) result.push(s);
    }
  }
  for (const span of spans) { row(span.from); start=span.to; }
  row(guide.at(-1)!.s);
  return result;
}

function posts(scene:Landscape,put:(p:Placement)=>void,standWidth:number) {
  const {sites,ground,bank,design}=scene,course=sites.course!;
  const {world,guide,pit}=course,key=SCENERY[world].lamp;
  if (!key) return;
  const length=guide.at(-1)!.s,roll=placementRandom(design.seed+351);
  function post(s:number,side:number,offset:number) {
    if (occupied(course,s,side,4)) return;
    if (sites.forest.some(z=>s>=z.start-6 && s<=z.end+6)) return;
    const f=roadAt(guide,s),p=socket(scene,f,side,r=>r.rim+offset);
    // A lamp is taller than the road over it, and has no foundation on a deck.
    if (course.blocked?.(f.x,f.z)) return;
    const h=ground(p.x,p.z);
    if (h===null || sites.nearest(p.x,p.z).d<rules.shoulder) return;
    const sign=side ? 1 : -1,angle=Math.atan2(sign*f.right[0],sign*f.right[2]);
    // The local X axis of the sodium arm projects into the road. Its pivot
    // is at the shoe, 1.76 m from the centre of the model's bounding box.
    const yaw=angle-(world==="city" ? Math.PI/2 : 0),c=Math.cos(yaw),v=Math.sin(yaw);
    const [a,b,d]=bank[key!].origin ?? [0,0,0];
    const x=p.x+a*c+d*v,z=p.z-a*v+d*c;
    scene.reserve(p.x,p.z,.32,undefined,true);
    put({key:key!,x,z,h:h+b,yaw,scale:1});
  }
  if (world==="city") {
    const half=standWidth/2+1;
    cityLights(course).forEach((s,i)=>{
      if (pit && Math.abs(s-pit.centre)<half) return;
      const side=pit && s>=pit.start-2 && s<=pit.end+2 ? 0 : i%2;
      post(s,side,.54);
    });
  } else for (const side of [0,1]) {
    // Rio's staggered 20–32 m poles leave a 45 cm shoe clear of the kerb.
    for (let s=3+22*roll();s<length-2;s+=20+12*roll()) post(s,side,world==="favelas" ? .49 : .73);
  }
}

/** An instanced panel joins two posts in 3D. Share its end points with the
 * continuous AC envelope. Bank and vertical taper are separate from length. Pure. */
function panel(key:string,a:Foot,b:Foot,side:number,length:number,origin:number):Placement {
  const sign=side ? 1 : -1;
  const axis=[b.x-a.x,b.h-a.h,b.z-a.z].map(v=>sign*v/length);
  const up=a.up.map((v,i)=>(v*a.rise+b.up[i]*b.rise)*.5);
  const across=a.across.map((v,i)=>sign*(v+b.across[i])*.5);
  const x=(a.x+b.x)*.5+up[0]*origin,h=(a.h+b.h)*.5+up[1]*origin,z=(a.z+b.z)*.5+up[2]*origin;
  return {x,h,z,key,yaw:Math.atan2(-axis[2],axis[0]),scale:1,guard:{a,b},
    pose:[...axis,0,...up,0,...across,0,x,h,z,1]};
}

/** Both sides change style at the same stations. Song leaves a full
 * 300–1000 m run between changes and keeps the pit clear. Studio can start
 * right beside the pit, so also allow the first change after the exit. Pure. */
function sections({guide,world,pit}:Course,seed:number) {
  const length=guide.at(-1)!.s,options=railOptions(world),roll=placementRandom(seed);
  const result=[];
  let start=0,kind=Math.floor(roll()*options.length);
  while (options.length>1 && length-start>1000) {
    let end=start+300+roll()*Math.min(700,length-start-600);
    if (pit && end>=pit.start-rules.panelCap && end<=pit.end+rules.panelCap) end=pit.end+rules.panelCap;
    if (end>length-300) break;
    result.push({start,end,style:options[kind]});
    start=end;
    kind=(kind+1)%options.length;
  }
  result.push({start,end:length,style:options[kind]});
  return result;
}

/** Reserve an uninterrupted row for each access arm. Regular modules run
 * along the outside of the runoff, never in the first metre of asphalt. */
function rails(scene:Landscape,side:number,put:(p:Placement,fixed?:boolean)=>void,standWidth:number) {
  const {sites,bank,ground,design}=scene,course=sites.course!;
  const {guide,pit,world}=course;
  if (world==="city" && sites.verges?.auto) return; // the concrete parapet already has both faces
  const roll=placementRandom(design.seed+side*339);
  const length=guide.at(-1)!.s,urban=world==="favelas" || world==="morocco";
  const rowAt=(s:number)=>sites.sockets!.rows[2*roadAt(guide,s).row+side],edgeAt=(s:number)=>rowAt(s).edge;
  // A rail along the road would shut off the painted ground behind it.
  const open=(s:number)=>{
    const {rows}=sites.sockets!,k=2*roadAt(guide,s).row+side;
    return rows[k].covered || !!rows[k+2]?.covered;
  };
  function run(start:number,end:number,style:string[],access:boolean,previous?:Foot) {
    const {size:[w,h,d],bottom,origin}=bank[style[0]];
    const cap=style.length>1 ? Math.min(rules.panelCap,bank[style[3]].size[0]) : 0;
    const from=start+(start>0 ? cap : 0),to=end-(end<length ? cap : 0);
    const count=Math.max(1,Math.round((to-from)/(cap ? rules.panelBay : w)));
    function post(s:number):Foot|undefined {
      if (!access && occupied(course,s,side,w*.55)) return;
      const f=roadAt(guide,s),own=edgeAt(s);
      if (!access && (own?.barrier===false || rowAt(s).bridge || rowAt(s).tunnel || open(s))) return;
      const p=socket(scene,f,side,r=>{
        // An entered strip can end at the road. Its rail still needs room for the posts.
        if (own && !access) return Math.max(r.rim-Math.max(rules.inset,d/2)*r.cosine,d/2+.55);
        if (access || world==="ocean" || world==="space") return Math.max(0,r.shoulder-rules.inset*r.cosine);
        const outer=r.rim-Math.max(rules.inset,d/2)*r.cosine;
        if (side || !standWidth || !pit) return outer;
        // The seating begins five metres off the road. Ease in over one
        // pit approach so a beam never passes through a grandstand column.
        const gap=Math.abs(s-pit.centre)-standWidth/2-w;
        const inner=Math.min(outer,(4-d/2)*r.cosine);
        return inner+(outer-inner)*smooth(clamp(gap/dimensions.pitTaper,0,1));
      });
      const y=ground(p.x,p.z);
      if (y===null || sites.road(p.x,p.z).d<d/2+.5) return;
      const edge=Math.min(s-start,end-s);
      const rise=access ? .02+.98*smooth(clamp(edge/rules.ramp,0,1)) : 1;
      return {...p,h:y-.02,up:f.up,across:f.right,rise,half:d/2,height:h+bottom+(origin?.[1] ?? 0)};
    }
    let a=previous ?? post(start);
    function join(station:number,key:string,pitch:number) {
      const b=post(station);
      if (a && b) {
        const span=Math.hypot(b.x-a.x,b.z-a.z);
        const mid=sites.road((a.x+b.x)/2,(a.z+b.z)/2);
        // An inner return can fold an offset line back on itself. Leave
        // a real gap instead of stretching a panel across the other lane.
        if (span>pitch*.42 && span<pitch*1.65 && mid.d>d/2+.4) {
          put(panel(key,a,b,side,bank[key].size[0],bank[key].origin?.[1] ?? 0),!access && !!edgeAt(station-pitch/2)?.barrier);
        }
      }
      a=b;
    }
    if (start<from) join(from,style[3],cap);
    for (let j=1;j<=count;j++) {
      const key=cap ? style[Math.floor(3*roll())] : style[0];
      join(from+j*(to-from)/count,key,(to-from)/count);
    }
    if (to<end) join(end,style[3],cap);
    return a;
  }
  if (pit && side) {
    const beam=[accessRail(world)];
    run(pit.start,pit.start+dimensions.pitTaper,beam,true);
    run(pit.end-dimensions.pitTaper,pit.end,beam,true);
  }
  if (urban && sites.verges?.auto) return; // The public pavement is protected by its own wall.
  let previous:Foot|undefined;
  for (const {start,end,style} of sections(course,design.seed)) previous=run(start,end,style,false,previous);
}

export function streetEquipment(scene:Landscape,budget:number,standWidth:number) {
  /** A barrier that the author entered stays when the design hides its own. */
  function put(p:Placement,fixed=false) {
    if (budget<=0) return;
    if (p.guard) {
      const {a,b}=p.guard;
      const w=Math.hypot(b.x-a.x,b.z-a.z)/2;
      scene.reserve(p.x,p.z,Math.hypot(w,a.half),{w,d:a.half,c:Math.cos(p.yaw),s:Math.sin(p.yaw)},true);
    }
    scene.add(p,fixed);
    budget--;
  }
  posts(scene,put,standWidth);
  rails(scene,0,put,standWidth);
  rails(scene,1,put,standWidth);
}
