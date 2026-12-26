import type {Side} from "./edges";
import {projectGate} from "./looks";
import type {DesignLayer} from "./fastDesign";
import {dimensions,hasSpans,pits as kits,stands,worlds,type SongDesign} from "../designCatalog";
import {clamp} from "./curves";
import {smooth} from "./landscape";
import type {RoadGuide,Row} from "./road";
import type {GroundPoint} from "./terrainField";
import {normals} from "./terrainSkin";
import rules from "./songRules.json";
import type {Shell} from "./designShells";

type Vec=[number,number,number];
type Nearest=(x:number,z:number)=>{d:number;h:number};
/** Whether a place on the road lies on a bridge, in a tunnel or close to one. */
export type Blocked=(x:number,z:number)=>boolean;
const plan=({x,z}:{x:number;z:number}):[number,number]=>[x,z];
/** The paved ground of the boxes beside the road. side: right without one. square: placed by the author. It has its full width from end to end, and
 * the pit lane has ways of its own. Without it the ground tapers into the road at both ends. round: the length of a lap, where the boxes may
 * stand on both sides of its first point, so start can lie below zero. */
export interface Pit {centre:number; start:number; end:number; slots:number; side?:Side; square?:boolean; round?:number}
export interface Span {from:number; to:number; bays:number}
export type Course=ReturnType<typeof designCourse>;
export type Frame=ReturnType<typeof roadAt>;
const cross=([x,y,z]:Vec,[u,v,w]:Vec):Vec=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=(x:number,y:number,z:number):Vec=>{
  const n=Math.hypot(x,y,z)||1;
  return [x/n,y/n,z/n];
};

/** Start row of the interval containing a station in metres. Pure. */
export function rowBefore(rows:Row[],s:number) {
  let i=0,j=rows.length-1;
  while (j>i+1) {
    const m=(i+j)>>1;
    if (rows[m].s<=s) i=m; else j=m;
  }
  return i;
}

/** The shared road frame at a layout station, in metres. Local +X is right, -Z is forward. Pure. */
export function roadAt(rows:Row[],s:number) {
  const i=rowBefore(rows,s),j=i+1;
  const a=rows[i],b=rows[j],t=clamp((s-a.s)/(b.s-a.s || 1),0,1);
  const mix=(l:number,r:number)=>l+(r-l)*t;
  const x=mix(a.x,b.x),z=mix(a.y,b.y),h=mix(a.h,b.h);
  const dx=mix(a.right.x,b.right.x)-x,dz=mix(a.right.y,b.right.y)-z,rise=mix(a.rise,b.rise);
  const half=Math.hypot(dx,rise,dz);
  const right=unit(dx,-rise,dz);
  const up=unit(...cross(right,[b.x-a.x,b.h-a.h,b.y-a.y]));
  const forward=cross(up,right);
  const at=(out=0,height=0):GroundPoint=>({
    x:x+out*right[0]+height*up[0],h:h+out*right[1]+height*up[1],z:z+out*right[2]+height*up[2],
  });
  return {x,z,h,right,up,forward,half,at,s,row:i,t};
}

/** Match the Song pit bays, apron and cubic approach taper in track/songpit.py. */
export const BAY=dimensions.garageBay, APRON=23.5;
const MOUTH=dimensions.pitTaper;

/** The road needs a row this close to each end of square ground, in metres, so its corners are upright. */
export const CORNER=.02;
/** 0 for the left edge of the road and 1 for the right one, as in the rows of the verges. Pure. */
export const pitSide=(pit:Pit)=>pit.side==="left" ? 0 : 1;
/** A station of the road counted on from the boxes, also across the first point of a lap. Pure. */
const along=({centre,round}:Pit,s:number)=>round ? s-round*Math.round((s-centre)/round) : s;
/** Whether a station lies beside the boxes, or closer to them than a margin in metres. Pure. */
export function besidePit(pit:Pit|undefined,station:number,margin=0) {
  if (!pit) return false;
  const s=along(pit,station);
  return s>=pit.start-margin && s<=pit.end+margin;
}
/** Metres along the road from the middle of the boxes. Pure. */
export const pitDistance=(pit:Pit,s:number)=>Math.abs(along(pit,s)-pit.centre);
/** The road beside the boxes. The station may lie before the first point of a lap. Pure. */
export const pitAt=(rows:Row[],{round}:Pit,s:number)=>roadAt(rows,round ? (s%round+round)%round : s);

export function pitWidth(pit:Pit,station:number) {
  const s=along(pit,station);
  if (pit.square) return s>=pit.start-1e-6 && s<=pit.end+1e-6 ? APRON : 0;
  return APRON*smooth(clamp(Math.min(s-pit.start,pit.end-s)/MOUTH,0,1));
}
/** The same for a structure over the road, which widens evenly before square ground too. Pure. */
export function pitRoom(pit:Pit|undefined,station:number) {
  if (!pit?.square) return pit ? pitWidth(pit,station) : 0;
  const s=along(pit,station);
  return APRON*smooth(clamp(1+Math.min(s-pit.start,pit.end-s)/MOUTH,0,1));
}

/** The outside seam of the extra asphalt. Both the terrain and the apron call this. Pure. */
export function pitEdge(pit:Pit,row:Row) {
  const {x,y,h}=row,right=pitSide(pit),edge=right ? row.right : row.left,rise=right ? row.rise : -row.rise;
  const dx=edge.x-x,dz=edge.y-y;
  const t=pitWidth(pit,row.s)/(Math.hypot(dx,dz,rise)||1);
  return {x:edge.x+dx*t,h:h-rise*(1+t),z:edge.y+dz*t};
}

/** Reserve the whole site, including both mouths. Check returning roads midway and at the far wall. Pure. */
function room(f:Frame,nearest:Nearest,side:number,width:number) {
  for (const d of [width*.5,width]) {
    const p=f.at(side*(f.half+d));
    if (nearest(p.x,p.z).d<d*.8) return false;
  }
  return true;
}

/** A straight working apron near the grid. A strong bank or bend would send parked cars downhill
 * or open seams between the garage bays. Leave the existing grid start on constrained layouts. Pure. */
function pitSite(guide:Row[],nearest:Nearest,slots:number,start:number,blocked?:Blocked):Pit|undefined {
  const length=guide.at(-1)!.s,span=slots*BAY+2*MOUTH;
  // Sample more closely than a car length. A neighbouring lane must never cross the access.
  let begin=start+12,prev=roadAt(guide,begin);
  for (let s=begin+4;s<=length-12;s+=4) {
    const f=roadAt(guide,s);
    const turn=Math.hypot(f.right[0]-prev.right[0],f.right[2]-prev.right[2]);
    const suitable=turn<4/220 && Math.abs(f.right[1])<.055 && Math.abs(f.forward[1])<.06 &&
      Math.abs(f.right[1]-prev.right[1])<.004 && Math.abs(f.half-prev.half)<.25 &&
      room(f,nearest,1,APRON+3) && !blocked?.(f.x,f.z);
    if (!suitable) begin=s+4;
    prev=f;
    if (s-begin>=span) return {start:begin,end:begin+span,centre:begin+span*.5,slots};
  }
}

/** Same rib spacing and 100 m minimum bend radius as songstructures.tunnel_spans. Studio
 * ends at its authored finish, with no synthetic braking road beyond it. Pure. */
function tunnels(guide:Row[],nearest:Nearest,pit:Pit|undefined,detailed:boolean,blocked?:Blocked) {
  const length=guide.at(-1)!.s,spans:Span[]=[];
  const rules=dimensions.tunnel;
  const n=Math.ceil(length/rules.bay),step=(length-4)/n;
  // The mouth of the vault extends beyond its first rib. As in the Song
  // portal layout, keep two additional ribs on both sides clear of returns.
  const clear=detailed ? Array.from({length:n+1},(_,i)=>{
    const f=roadAt(guide,2+i*step);
    return room(f,nearest,-1,12) && room(f,nearest,1,12);
  }) : undefined;
  let from=-1,bays=0,after=rules.approach;
  function flush() {
    if (bays>=rules.minBays) {
      const to=from+bays*step;
      spans.push({from,to,bays});
      after=to+rules.gap;
    }
    from=-1; bays=0;
  }
  for (let i=0;i<=n;i++) {
    const s=2+i*step;
    const nearPit=besidePit(pit,s,rules.pitClearance);
    if (s<after || s>length-rules.exit || nearPit || blocked?.(...plan(roadAt(guide,s))) ||
        clear && clear.slice(Math.max(0,i-2),i+3).includes(false)) { flush(); continue; }
    const a=roadAt(guide,s-step/2),b=roadAt(guide,s+step/2);
    const rate=Math.hypot(...b.right.map((v,k)=>v-a.right[k]))/step;
    // Keep at least the 12 m road-side reserve clear of other legs and switchbacks.
    if (rate>=1/rules.minRadius || ![a,b].every(f=>room(f,nearest,-1,12) && room(f,nearest,1,12))) { flush(); continue; }
    if (from<0) from=s;
    else if (++bays===rules.maxBays) flush();
  }
  flush();
  return spans;
}

export function gridSlots(length:number,closed:boolean) {
  return Math.min(6,Math.max(1,Math.floor(length/(closed ? 16 : 48))));
}

/** Determine eligible infrastructure before cutting the terrain. Independent of plant density. Pure. */
export function designCourse(guide:Row[],open:boolean,nearest:Nearest,world:SongDesign,hidden:DesignLayer[]=[],detailed=false,blocked?:Blocked,tunnel?:boolean[],{line,pits,looks}:Pick<RoadGuide,"line"|"pits"|"looks">={}) {
  const length=guide.at(-1)!.s,slots=gridSlots(length,!open),start=line?.start ?? (open ? slots*8 : 0);
  // Pits of the author are part of the road, so they stay when the design hides its own.
  const own=pits===undefined ? undefined : pits?.yard ?? null;
  const pit=own===undefined ? pitSite(guide,nearest,slots,start,blocked) : own ?? undefined;
  // Space uses these stations for open shipyards. Ocean has a continuous pressure hull.
  const intervals=hasSpans(worlds[world].structures.type);
  // Keep the pit reservation when choosing tunnel stations so hiding a pit never moves a tunnel.
  const covered=!hidden.includes("tunnels"),signed=!hidden.includes("gates");
  const recipe=worlds[world],gate=looks?.gate ?? recipe.gate,look=looks?.pit ?? recipe.pit;
  const spans=covered && intervals ? tunnels(guide,nearest,pit,detailed,blocked) : [];
  return {guide,open,world,start,finish:line?.finish ?? (open ? length-4 : length),pit:hidden.includes("pits") && !own ? undefined : pit,
    gate:signed && gate!=="none" ? gate : undefined,kit:!hidden.includes("pits") && look!=="none" ? kits[look] : undefined,stand:hidden.includes("pits") ? undefined : looks?.stand ? stands[looks.stand] : recipe.stand,
    spans,covered,signed,detailed,blocked,tunnel,barriers:!hidden.includes("barriers")};
}

/** What a drawing has at its start and its pits without a design: the gates, the garages and the pit wall of Grand Prix, on the pits of the author
 * only, and the grandstand if they chose one. Nothing else belongs to it, so the land around does not change. Pure. */
export function bareCourse(guide:Row[],open:boolean,nearest:Nearest,blocked:Blocked|undefined,tunnel:boolean[]|undefined,surface:RoadGuide):Course {
  const course=designCourse(guide,open,nearest,"grandprix",["tunnels","barriers","lights"],false,blocked,tunnel,{...surface,pits:surface.pits ?? null});
  return {...course,gate:projectGate(surface.looks) ? undefined : course.gate,stand:surface.looks?.stand && course.stand};
}

/** Where the grandstand goes: across the road from the middle of the boxes, 5 m beside the asphalt. samples: places below it, as metres along the road
 * from its middle and across. Null where another leg of the road or the pit lane is too close. size: its length and depth. Pure. */
export function standSite({guide,pit}:Pick<Course,"guide"|"pit">,nearest:(x:number,z:number)=>{d:number},[w,d]:readonly [number,number]) {
  if (!pit) return null;
  const right=!!pitSide(pit),f=pitAt(guide,pit,pit.centre),out=(right ? -1 : 1)*(f.half+5+d/2);
  const at=(along:number,across:number)=>{ const p=f.at(out+across); return {x:p.x+along*f.forward[0],z:p.z+along*f.forward[2],h:p.h+along*f.forward[1]}; };
  const samples=Array.from({length:27},(_,i)=>at((Math.floor(i/3)-4)*w/8,(i%3-1)*d/2));
  return samples.some(p=>nearest(p.x,p.z).d<3) ? null : {f,out,reverse:right,at,samples};
}

/** The rows beside the boxes with their stations counted on from them, and one more row at each end. Pure. */
function pitRows(guide:Row[],pit:Pit) {
  // A lap has its first and last row at the same place.
  const last=guide.length-1,n=pit.round ? last : guide.length,rows=guide.slice(0,n).map(row=>({...row,s:along(pit,row.s)})).sort((a,b)=>a.s-b.s);
  const first=rows.findIndex(r=>r.s>pit.start-1e-6 && pitWidth(pit,r.s)>0)-1;
  let end=rows.findIndex((r,i)=>i>first+1 && pitWidth(pit,r.s)<=0);
  if (end<0) end=rows.length-1;
  return rows.slice(Math.max(0,first),end+1);
}

/** A separate driveable strip between the original pavement and reserved terrain. Taper both
 * ends down to a single vertex so there is no coincident asphalt or gap at either mouth. Pure. */
export function apron(guide:Row[],pit:Pit) {
  const rows=pitRows(guide,pit),first=0,last=rows.length-1,right=pitSide(pit),sign=right ? 1 : -1;
  const points:number[]=[],tex:number[]=[],faces:number[]=[],axes:number[]=[];
  // Eight across keeps the working lane cells no wider than the three-metre outer terrain chords.
  const columns=8;
  let prior=0,single=false;
  for (let i=first;i<=last;i++) {
    const row=rows[i],outer=pitEdge(pit,row),width=pitWidth(pit,row.s),edge=right ? row.right : row.left,level=row.h-sign*row.rise;
    // At the very end of a route square ground has no row beyond it.
    const begin=points.length/3, count=width<=0 ? 1 : columns+1;
    for (let j=0;j<count;j++) {
      const u=j/columns;
      points.push(edge.x+(outer.x-edge.x)*u,level+(outer.h-level)*u,edge.y+(outer.z-edge.y)*u);
      axes.push(edge.x-row.x,-sign*row.rise,edge.y-row.y);
      // Match songalpinepaving.lay. The gutter shifts with the narrowing access.
      tex.push((u*width+rules.pitLines[0]*(1-width/APRON))/APRON,(pit.centre-row.s)/(4*BAY));
    }
    if (i!==first) for (let j=0;j<columns;j++) {
      const a=single ? prior : prior+j,b=count===1 ? begin : begin+j;
      const face=(p:number,q:number,r:number)=>right ? faces.push(p,q,r) : faces.push(p,r,q);
      if (!single) face(a,a+1,b);
      if (count>1) face(b,single ? a : a+1,b+1);
    }
    prior=begin; single=count===1;
  }
  const position=new Float32Array(points),indices=new Uint32Array(faces);
  const normal=normals(position,indices), tangent=new Float32Array(axes.length/3*4);
  for (let k=0;k<axes.length;k+=3) {
    const n=normal.subarray(k,k+3);
    const dot=n[0]*axes[k]+n[1]*axes[k+1]+n[2]*axes[k+2];
    const axis=unit(axes[k]-dot*n[0],axes[k+1]-dot*n[1],axes[k+2]-dot*n[2]);
    tangent.set([...axis,-sign],k/3*4);
  }
  return {position,indices,normal,tangent,uv:new Float32Array(tex)};
}

/** Painted lines follow the banked apron, not a second driving surface. Keep
 * the Song inlet, ten dashes at each mouth and the 6.5 cm working lines. Pure. */
export function pitPaint({guide,pit,world}:Course):Shell|undefined {
  if (!pit || pit.square) return;
  const {start,end}=pit;
  const material={name:"Pit markings",colour:[.94,.91,.77,1],
    emissive:worlds[world].road.material==="cassette" ? [.68,.65,.58] : undefined};
  function paint(dashes:boolean) {
    const points:number[]=[],faces:number[]=[],tex:number[]=[];
    function strip(a:number,b:number,n:number,offset:(t:number,f:Frame)=>number) {
      for (let i=0;i<=n;i++) {
        const t=i/n,f=roadAt(guide,a+(b-a)*t),d=f.half+offset(t,f),k=points.length/3;
        for (const sign of [-1,1]) {
          const p=f.at(d+sign*rules.paint/2,.03);
          points.push(p.x,p.h,p.z);
          tex.push((sign+1)/2,t);
        }
        if (i<n) faces.push(k,k+1,k+2,k+2,k+1,k+3);
      }
    }
    for (const exit of [false,true]) {
      const from=exit ? end-MOUTH : start;
      if (dashes) for (let j=1;j<21;j+=2) {
        strip(from+j*rules.dash,from+(j+1)*rules.dash,1,()=>.11);
      } else {
        strip(from,from+MOUTH,64,(t,f)=>{
          const edge=-f.half*rules.edgeStrip/2;
          return edge+(rules.pitLines[0]-edge)*smooth(exit ? 1-t : t);
        });
      }
    }
    const position=Float32Array.from(points),indices=Uint32Array.from(faces);
    return {position,indices,normal:normals(position,indices),uv:Float32Array.from(tex),material};
  }
  return {name:"studio_access_paint",collision:false,parts:[paint(false),paint(true)]};
}
