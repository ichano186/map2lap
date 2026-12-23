import {worlds} from "../../designCatalog";
import {areaField,type Area} from "../brush/area";
import {facesOf} from "../brush/faces";
import type {Vec} from "../curves";
import {pitSide,pitWidth} from "../designCourse";
import {smooth} from "../landscape";
import {roadMesh,STRIPS} from "../pavement";
import type {Ribbon,Row} from "../road";
import {BANK_RUN,COVER,DECK,HEADROOM} from "../bridges";
import {edgeField,link,type GroundPoint} from "../terrainField";
import type {Beside} from "./roads";
import {finish,type Slices} from "./slices";
import type {Works} from "./works";
import {boxOf,carve,facesNear,FLOATS,GROUND,groundOf,readingGround,inside,MOST,PICTURE,Pieces,plates,Raster,upright,type Cover,type Part,type Quad} from "./cutting";

/** Land beside a road that changed its height runs back to its old level over three times the change, and over at least this much. */
const RUNOUT=3, SHORTEST=6;
/** Nothing farther than this from the road follows it. */
const REACH=120;
/** The land is measured this far inside the edge. Right at the edge a wall or a bank can begin already. */
const INSIDE=.4;
/** Corners this close to the edge are the edge. */
const EDGE=.02;
/** From this width in metres on, a strip beside the road ends on land of its own. */
const SHOULDER=1;
/** The outline of painted ground is walked in steps of this many metres. */
const STEP=16;
/** The walls of a design's tunnel stand up to this many metres beside the road. */
const VAULT=5;
/** One picture of the asphalt covers this many metres, as on the bridges of a build. */
const ASPHALT_M=4;

/** hidden: by mesh number, the triangles that made room. pieces: what is left of them beside the road, in place. painted: those that the brush
 * gave another surface, named after it. rise: how far the land at a
 * place and height moves to meet the road. carry: the same for something that stands there. level: the height of the land at a place then,
 * nearest to a height. moves: whether any land in a box on the plan can rise or sink. taken: whether the road or a strip needs the land at a place. near: whether it can at all, for a box on the plan. */
export interface Bed {hidden:Map<number,Set<number>>; pieces:Cover[]; painted:Cover[]; rise:Rise; carry:Rise; level:(x:number,z:number,h:number)=>number|null;
  taken:(x:number,z:number)=>boolean; moves:(x0:number,x1:number,z0:number,z1:number)=>boolean; near:(x0:number,x1:number,z0:number,z1:number)=>boolean}
export type Rise=(x:number,z:number,h:number)=>number;
/** Nothing is built: the land stays. */
export const UNTOUCHED:Bed={hidden:new Map(),pieces:[],painted:[],rise:()=>0,carry:()=>0,level:()=>null,taken:()=>false,moves:()=>false,near:()=>false};

/** A piece of road on the plan with the box around it. */
interface Plate {quad:Quad; box:[number,number,number,number]}
/** What a drawing does to finished land besides laying its road: ground painted with the brush, and a landform that raises or lowers it. */
export interface Shaping {paint?:readonly Area[]; hills?:(x:number,z:number)=>number}

/** The opened road where a row was: how far beside it the row lies now, and its height and slope. */
export interface Was {off:number; h:number; slope:number}

/** Below a bridge and above a tunnel the land gives way at 1:2 and runs out between these distances in metres, so a hillside is not dug off. */
const GIVES=[12,40] as const;

/** Single measurements that jump out are dropped, and the rest is evened over some rows. Pure. */
function calm(values:number[]) {
  const around=(all:number[],i:number,n:number)=>all.slice(Math.max(0,i-n),i+n+1);
  const middle=values.map((_,i)=>{ const some=around(values,i,4).sort((a,b)=>a-b); return some[some.length>>1]; });
  return middle.map((_,i)=>{ const some=around(middle,i,2); return some.reduce((a,b)=>a+b,0)/some.length; });
}

/** How far a place is from the edge of the nearest other road around bridges and tunnels, and the height of the land there. One that crosses
 * them has to give way itself. Pure. */
function otherRoads(all:readonly Beside[],near:Raster<true>,over:(x:number,z:number)=>boolean,land:ReturnType<typeof groundOf>,level:(x:number,z:number)=>number) {
  const close=all.filter(({a,b})=>near.touches(Math.min(a.x,b.x),Math.max(a.x,b.x),Math.min(a.y,b.y),Math.max(a.y,b.y)));
  const crossing=new Set(close.filter(({a,b})=>over((a.x+b.x)/2,(a.y+b.y)/2)).map(p=>p.road)), cells=new Raster<Beside & {h:number}>(8), reach=GIVES[1];
  for (const piece of close) {
    const {road,a,b,half}=piece, x=(a.x+b.x)/2, z=(a.y+b.y)/2, h=crossing.has(road) ? null : land(x,z,level(x,z));
    if (h) cells.add({...piece,h:h.y},Math.min(a.x,b.x)-half-reach,Math.max(a.x,b.x)+half+reach,Math.min(a.y,b.y)-half-reach,Math.max(a.y,b.y)+half+reach);
  }
  const pieces=close.filter(p=>!crossing.has(p.road));
  return {pieces,at:(x:number,z:number)=>{
    let d=Infinity, h=0;
    for (const p of cells.at(x,x,z,z)) {
      const ux=p.b.x-p.a.x, uy=p.b.y-p.a.y, t=Math.min(1,Math.max(0,((x-p.a.x)*ux+(z-p.a.y)*uy)/(ux*ux+uy*uy || 1))), off=Math.hypot(x-p.a.x-t*ux,z-p.a.y-t*uy)-p.half;
      if (off<d) { d=off; h=p.h; }
    }
    return {d,h};
  }};
}

/** The corners of all triangles that lie on one of these pieces of road, by place. Finished land reaches across the edge of a road, so a bank
 * or a pit that moves a corner beside it would bend the asphalt. Pure. */
function* cornersOn(parts:readonly Part[],roads:readonly Quad[]):Slices<Set<string>> {
  const cells=new Raster<Plate>(8), out=new Set<string>();
  for (const quad of roads) { const box=boxOf(quad); cells.add({quad,box},...box); }
  for (const part of parts) if (GROUND.test(part.name)) for (const face of facesNear(part,cells)) {
    yield;
    const {vertices:v,indices}=part, all=[0,1,2].map(j=>[...v.subarray(indices[face*3+j]*FLOATS,indices[face*3+j]*FLOATS+3)]), [x0,x1,z0,z1]=boxOf(all.map(([x,,y])=>({x,y})));
    if (![...cells.at(x0,x1,z0,z1)].some(({quad})=>carve(all,quad)[0].length)) continue;
    for (const [x,,z] of all) out.add(x+","+z);
  }
  return out;
}

/** Cut a road into finished land. The land ends exactly at the outside of the road and its strips, meets them at their height and runs back
 * to its old level beside them. It opens at the ends of a tunnel, covers its tube and leaves room below a bridge, as on a drawn track.
 * was: the old road at a row, if the land lies beside it. That already rises as far as the road does. others: the other roads of the map. Pure. */
export const layRoad=(...all:Parameters<typeof layingRoad>):Bed=>finish(layingRoad(...all));
/** The same in slices. */
export function* layingRoad(parts:readonly Part[],{side,bare,grounds}:Pick<Works,"side"|"bare"|"grounds">,was:(row:Row)=>Was|null=()=>null,others:readonly Beside[]=[],{paint,hills}:Shaping={}):Slices<Bed> {
  const {driving,points,mouth,deck,tube,verges,course}=side, {guide:rows}=driving, hidden=new Map<number,Set<number>>(), pieces=new Pieces(), painted=new Pieces();
  const near=new Raster<true>(8), cells=new Raster<Plate>(8), brushed=new Raster<Plate & {fill:string}>(8), old=new Raster<Plate>(8), levelled=new Raster<true>(32), stands=new Raster<Plate>(8);
  const open=(l:GroundPoint,r:GroundPoint,m:GroundPoint,q:GroundPoint,to=cells)=>{
    const [a,b,c,d]=[l,r,m,q].map(({x,z})=>({x,y:z}));
    for (const quad of plates(a,b,c,d)) {
      const box=boxOf(quad);
      to.add({quad,box},...box);
      if (to===cells) near.add(true,...box);
    }
  };
  rows.forEach((_,i)=>{ if (!bare[i]) open(points[2*i],points[2*i+1],points[2*i+2],points[2*i+3]); });
  for (const opening of mouth?.openings ?? []) for (let i=2;i<opening.length;i+=2) open(opening[i-2],opening[i-1],opening[i],opening[i+1]);
  // The brush reaches a little under the road. Where the road stays as it was built, that is no ground to paint.
  if (paint?.length) rows.forEach((_,i)=>{ if (bare[i] && grounds[i]) open(driving.points[2*i],driving.points[2*i+1],driving.points[2*i+2],driving.points[2*i+3],old); });
  for (const area of paint ?? []) for (const [a,b,c] of facesOf(area)) {
    const quad=upright([a,b,c,c]);
    if (!quad) continue;
    const box=boxOf(quad);
    brushed.add({quad,box,fill:area.fill},...box);
    near.add(true,...box);
    if (!area.drape) levelled.add(true,...box);
  }
  // A tunnel of the design stands over the road and beside it. Open structures leave room for what is there.
  const vaults=course?.spans.length && worlds[course.world].structures.type!=="shipyard" ? course.spans : [];
  for (const {from,to} of vaults) for (let i=1;i<rows.length;i++) {
    if (rows[i].s<from || rows[i-1].s>to) continue;
    const [a,b]=[i-1,i].map(k=>{ const {x,y,left}=rows[k], half=Math.hypot(left.x-x,left.y-y), u=(left.x-x)*(1+VAULT/half), v=(left.y-y)*(1+VAULT/half); return [{x:x+u,z:y+v,h:0},{x:x-u,z:y-v,h:0}]; });
    open(a[0],a[1],b[0],b[1],stands);
  }
  const edges=side.outline(points,bare);
  if (!edges.length && !deck && !tube && !paint?.length && !hills && !vaults.length) return UNTOUCHED;
  // The land gives way around bridges and tunnels too.
  const reach=GIVES[1];
  if (deck || tube) rows.forEach(({x,y},i)=>{ if (driving.off?.[i] || driving.off?.[i-1]) near.add(true,x-reach,x+reach,y-reach,y+reach); });
  const flat=paint?.filter(area=>!area.drape) ?? [], plane=flat.length ? areaField(flat) : undefined;
  for (const {loops} of flat) for (const loop of loops) {
    // A box around every few points of the outline, so a stroke along the whole road does not take in all the land between its ends.
    let last:Vec|undefined;
    for (const p of loop) {
      if (last && Math.hypot(p.x-last.x,p.y-last.y)<STEP) continue;
      last=p;
      const box=[p.x-reach-STEP,p.x+reach+STEP,p.y-reach-STEP,p.y+reach+STEP] as const;
      near.add(true,...box);
      levelled.add(true,...box);
    }
  }
  yield;
  const land=yield* readingGround(parts,near), field=edgeField(edges);
  const onLand=(i:number)=>!bare[i] || i>0 && !bare[i-1];
  // How far the road lies above the land at each edge point. A wall or an embankment can stand right there, so measurements jump.
  const measured=[0,1].map(k=>calm(rows.map((row,i)=>{
    const {x,z,h}=points[2*i+k], dx=row.x-x, dz=row.y-z, d=Math.hypot(dx,dz) || 1, t=Math.min(1,INSIDE/d), at=h+(row.h-h)*t;
    const hit=onLand(i) ? land(x+dx*t,z+dz*t,at) : null;
    return hit ? at-hit.y : 0;
  })));
  // On its old place the road has risen by exactly what its height says.
  const known=rows.map((row,i)=>onLand(i) ? was(row) : null), lifted=new Map<GroundPoint,GroundPoint>();
  points.forEach((point,i)=>{
    const {x,z}=point, row=rows[i>>1], old=known[i>>1], own=measured[i&1][i>>1], edge=driving.points[i];
    if (!old) { lifted.set(point,{x,z,h:own}); return; }
    const half=Math.hypot(row.x-edge.x,row.y-edge.z), pit=course?.pit && (i&1)===pitSide(course.pit) ? pitWidth(course.pit,row.s) : 0;
    const share=smooth(Math.min(1,Math.max(old.off/half,(verges?.rows[i].outer ?? 0)/SHOULDER,pit/SHOULDER)));
    lifted.set(point,{x,z,h:own*share+(edge.h-old.h-(i&1 ? -1 : 1)*old.slope*half)*(1-share)});
  });
  yield;
  const lift=(p:GroundPoint)=>{
    let up=lifted.get(p);
    if (!up) { const hit=land(p.x,p.z,p.h); lifted.set(p,up={x:p.x,z:p.z,h:hit ? p.h-hit.y : 0}); }
    return up;
  };
  const raised=edges.map(({a,b,row})=>link(lift(a),lift(b),row)), change=edgeField(raised);
  // Farther away than the highest change runs out nothing has to be measured.
  const far=Math.min(REACH,raised.reduce((most,{a,b})=>Math.max(most,RUNOUT*Math.abs(a.h),RUNOUT*Math.abs(b.h)),SHORTEST)), around=new Raster<true>(32);
  for (const {a,b} of edges) around.add(true,Math.min(a.x,b.x)-far,Math.max(a.x,b.x)+far,Math.min(a.z,b.z)-far,Math.max(a.z,b.z)+far);
  const beside=(x:number,z:number)=>{
    if (!around.touches(x,x,z,z)) return 0;
    const {d,h}=change(x,z,true,far), run=Math.min(REACH,Math.max(SHORTEST,RUNOUT*Math.abs(h)));
    return d>=run ? 0 : d<=0 ? h : h*(1-smooth(d/run));
  };
  // No bank rises or falls steeper than this from a road on the ground, whoever built it.
  const roads=deck || tube || plane ? edgeField(side.outline(points,grounds.map(on=>!on))) : field;
  const lean=tube ? Math.max(...rows.map((r,i)=>driving.tunnel?.[i] ? Math.abs(r.rise) : 0)) : 0;
  const beneath=(x:number,z:number)=>(tube?.(x,z).d ?? 1)<0 || (deck?.(x,z).d ?? 1)<0;
  const built=deck || tube ? otherRoads(others,near,beneath,land,(x,z)=>roads(x,z).h) : undefined;
  const asphalt:Quad[]=[];
  if (built) {
    const lay=(...corners:[Vec,Vec,Vec,Vec])=>{ for (const quad of plates(...corners)) if (near.touches(...boxOf(quad))) asphalt.push(quad); };
    rows.forEach((_,i)=>{ if (bare[i] && grounds[i]) { const [a,b,c,d]=[0,1,2,3].map(k=>{ const {x,z}=driving.points[2*i+k]; return {x,y:z}; }); lay(a,b,c,d); } });
    for (const {a,b,half} of built.pieces) {
      const dx=b.x-a.x, dy=b.y-a.y, f=half/(Math.hypot(dx,dy) || 1), side=(p:Vec,way:number)=>({x:p.x-dy*f*way,y:p.y+dx*f*way});
      lay(side(a,1),side(a,-1),side(b,1),side(b,-1));
    }
  }
  yield;
  const held=yield* cornersOn(parts,asphalt);
  /** Painted ground lies level with the road unless it is draped over the land, and the land runs back to its height beside it. */
  const smoothed=(x:number,z:number,h:number)=>{
    if (!levelled.touches(x,x,z,z)) return h;
    const {d}=plane!(x,z), road=d<reach ? roads(x,z,true) : null;
    if (!road || road.d<=0 || road.d===Infinity) return h;
    return road.h+(h-road.h)*smooth(Math.min(1,Math.max(0,d)/Math.min(reach,Math.max(SHORTEST,RUNOUT*Math.abs(road.h-h)))));
  };
  const rise:Rise=(x,z,h)=>{
    const up=beside(x,z)+(hills?.(x,z) ?? 0);
    if (!deck && !tube || !near.touches(x,x,z,z)) return plane ? smoothed(x,z,h+up)-h : up;
    let at=h+up;
    const give=(d:number,to:number)=>{ at+=(to-at)*(1-smooth(Math.min(1,Math.max(0,(d-GIVES[0])/(GIVES[1]-GIVES[0]))))); };
    const under=tube?.(x,z), over=deck?.(x,z), {d,h:road}=roads(x,z), bank=d/BANK_RUN, other=built!.at(x,z), side=other.d/BANK_RUN;
    // A road itself and what is painted on it stay where they are.
    if (d<=0 || other.d<=0 || held.has(x+","+z) && !beneath(x,z)) return up;
    if (under && under.d<GIVES[1]) give(under.d,Math.max(at,Math.min(under.h+COVER+lean-Math.max(0,under.d)/2,road+bank,other.h+side)));
    if (over && over.d<GIVES[1]) give(over.d,Math.min(at,Math.max(over.h-DECK-HEADROOM+Math.max(0,over.d)/2,road-bank,other.h-side)));
    return (plane ? smoothed(x,z,at) : at)-h;
  };
  const corner=(c:number[])=>{
    const out=c.slice(), {d,h}=field(c[0],c[2]);
    out[1]=Math.abs(d)<EDGE ? h : c[1]+rise(c[0],c[2],c[1]);
    return out;
  };
  for (const [mesh,part] of parts.entries()) {
    const {name,material,vertices,indices}=part;
    if (!GROUND.test(name)) continue;
    for (const face of facesNear(part,near)) {
      yield;
      const [a,b,c]=[0,1,2].map(j=>indices[face*3+j]*FLOATS), v=vertices;
      const x0=Math.min(v[a],v[b],v[c]), x1=Math.max(v[a],v[b],v[c]), z0=Math.min(v[a+2],v[b+2],v[c+2]), z1=Math.max(v[a+2],v[b+2],v[c+2]);
      const meeting=<T extends Plate>(all:Raster<T>)=>[...all.at(x0,x1,z0,z1)].filter(({box:[left,right,back,front]})=>left<x1 && right>x0 && back<z1 && front>z0);
      const quads=meeting(cells), strokes=paint?.length ? meeting(brushed) : [];
      if (!quads.length && !strokes.length) continue;
      let rest=[[a,b,c].map(i=>[...v.subarray(i,i+FLOATS)])], cut=false;
      for (const {quad} of quads) rest=rest.flatMap(polygon=>{
        const [within,around]=carve(polygon,quad);
        if (within.length) cut=true;
        return around;
      });
      const kept:number[][][]=[];
      if (strokes.length) for (const {quad} of meeting(old)) rest=rest.flatMap(polygon=>{
        const [within,around]=carve(polygon,quad);
        if (within.length) kept.push(within);
        return around;
      });
      for (const {quad,fill} of strokes) rest=rest.flatMap(polygon=>{
        const [within,around]=carve(polygon,quad);
        if (within.length) { cut=true; painted.lay("painted_"+fill,0,mesh,within.map(corner)); }
        return around;
      });
      if (!cut) continue;
      if (!hidden.has(mesh)) hidden.set(mesh,new Set());
      hidden.get(mesh)!.add(face);
      for (const polygon of [...kept,...rest]) pieces.lay(name,material,mesh,polygon.map(corner));
    }
  }
  const level=(x:number,z:number,h:number)=>{ const hit=land(x,z,h-beside(x,z)); return hit && hit.y+rise(x,z,hit.y); };
  const holds=(all:Raster<Plate>,x:number,z:number)=>{ for (const {quad} of all.under(x,z)) if (inside(quad,x,z)) return true; return false; };
  const beds=yield* pieces.joining("_beside");
  return {hidden,pieces:beds,painted:painted.meshes(""),rise,level,
    moves:(...box)=>!!hills || around.touches(...box) || (!!deck || !!tube || !!plane) && near.touches(...box),
    near:(...box)=>cells.touches(...box) || brushed.touches(...box) || stands.touches(...box),
    taken:(x,z)=>holds(cells,x,z) || holds(brushed,x,z) || holds(stands,x,z),
    // What stands on the land follows it from its foot. Only around bridges, tunnels and levelled ground does that depend on its height.
    carry:deck || tube || plane ? (x,z,h)=>rise(x,z,near.touches(x,x,z,z) ? land(x,z,h)?.y ?? h : h) : rise};
}

/** Where the asphalt at a station takes its picture from, as a share of the width from the left edge to the right: a place on the old road,
 * and the material of the ground tile painted there. */
export type Look=(s:number)=>{material:number; at:(share:number)=>Vec}|null;

/** Whether the build stays as it is between two neighbouring rows, so that no asphalt is needed. */
export type Kept=(a:Row,b:Row)=>boolean;

/** The asphalt itself, in meshes that AC can carry a car on. It looks as the ground under the old road does, or, where look knows none, as the
 * track's own bridges. material: theirs. like: the mesh that it takes its other settings from. Pure. */
export function pave(surface:Ribbon,material:number,like:number,kept:Kept=()=>false,look:Look=()=>null):Cover[] {
  // Where the build stays only the piece beside new asphalt needs its fine rows: they give the seam its slope.
  const pieces=surface.parts.flatMap(({rows,gap})=>rows.slice(1).map((b,j)=>({a:rows[j],stays:gap || kept(rows[j],b)}))), idle=new Set<Row>();
  pieces.forEach(({a,stays},i)=>{ if (stays && (pieces.at(i-1)!.stays) && (pieces[i+1] ?? pieces[0]).stays) idle.add(a); });
  if (pieces.every(p=>p.stays)) return [];
  const {position,normal,ends,stations}=roadMesh(surface,undefined,undefined,a=>idle.has(a)), columns=STRIPS+1, most=Math.floor(MOST/(2*STRIPS)), out:Cover[]=[];
  let vertices:number[]=[], indices:number[]=[], start=0;
  const close=(of:number)=>{
    if (indices.length) out.push({name:"1ROAD_ground_studio_"+out.length,material:of,like,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)});
    vertices=[]; indices=[];
  };
  const write=(row:number,seen:ReturnType<Look>)=>{
    for (let j=0;j<columns;j++) {
      const p=(row*columns+j)*3, a=row*columns+Math.max(0,j-1), b=row*columns+Math.min(STRIPS,j+1);
      const across:Vec={x:position[b*3]-position[a*3],y:position[b*3+2]-position[a*3+2]}, d=Math.hypot(across.x,across.y) || 1;
      const from=seen?.at(j/STRIPS), u=from ? from.x*PICTURE : position[p]/ASPHALT_M, v=from ? from.y*PICTURE : position[p+2]/ASPHALT_M;
      vertices.push(position[p],position[p+1],position[p+2],normal[p],normal[p+1],normal[p+2],u,v,across.x/d,0,across.y/d);
    }
  };
  let now=material;
  surface.parts.forEach(({rows,gap},i)=>{
    const end=ends[i];
    let open=false, k=0;
    for (let row=start;row<end-1 && !gap;row++) {
      const middle=(stations[row]+stations[row+1])/2;
      // The mesh has all rows of the guide and more between them. Each piece belongs to the stretch it lies in, as the cut in the land does.
      while (k<rows.length-2 && rows[k+1].s<=middle) k++;
      if (kept(rows[k],rows[k+1])) { open=false; continue; }
      const of=look(middle)?.material ?? material;
      if (of!==now || indices.length/3+2*STRIPS>most*2*STRIPS) { close(now); open=false; now=of; }
      // Both ends of a piece need a picture, or the piece would run from one into the other.
      const ends=[look(stations[row]),look(stations[row+1])], seen=of!==material;
      if (!open) { write(row,seen ? ends[0] : null); open=true; }
      write(row+1,seen ? ends[1] : null);
      const b=vertices.length/FLOATS-columns, a=b-columns;
      for (let j=0;j<STRIPS;j++) indices.push(a+j,a+j+1,b+j,b+j,a+j+1,b+j+1);
    }
    start=end;
  });
  close(now);
  return out;
}
