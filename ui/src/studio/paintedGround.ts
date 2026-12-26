import {worlds,type SongDesign} from "../designCatalog";
import type {Shell} from "./designShells";
import type {EdgeSurface} from "./edges";
import {fringe,FRINGE_REACH} from "./fringe";
import {BLOCK,blocks} from "./sculpt/finer";
import type {Bounds} from "./terrainField";
import rules from "./songRules.json";
import type {TerrainSites} from "./terrain";
import type {ShapedLand} from "./terrainCliffs";
import {normals,type TerrainSkin} from "./terrainSkin";
import {asphalt,ground} from "./verges";

/** The finish of ground that the brush painted, and how many metres its picture covers along x and z. Pure. */
export function brushFinish(type:EdgeSurface,world?:SongDesign,skin?:TerrainSkin) {
  const look=world && worlds[world].road;
  const {paint:material,repeat}=type==="asphalt" ? {paint:asphalt(look ? look.shoulder ?? look.material : "alpine"),repeat:0} : ground(type,{world},skin);
  return {material,metres:repeat ? [repeat,repeat] as const : [rules.shoulder,3.6] as const};
}
/** Its mesh. The name decides the grip in Assetto Corsa. Pure. */
export const brushShell=(type:EdgeSurface,part:Shell["parts"][number]):Shell=>({name:"painted_"+type,collision:false,paintable:true,surface:type==="asphalt" ? "road" : type,parts:[part]});

/** Copy unpainted runs in face order, shifting every material and picture boundary
 * by exactly the number of indices removed before it. Pure. */
function unpainted({triangles:t,grip:g,cliffStart,bedStart,tileEnds}:ShapedLand,taken:number[]) {
  const triangles=new Uint32Array(t.length-taken.length*3),grip=g && new Uint8Array(g.length-taken.length);
  let from=0,to=0;
  function keep(end:number) {
    if (from<end) {
      triangles.set(t.subarray(from,end),to);
      if (grip) grip.set(g!.subarray(from/3,end/3),to/3);
      to+=end-from;
    }
    from=end+3;
  }
  for (const index of taken) keep(index);
  keep(t.length);
  function offset(index:number) {
    let a=0,b=taken.length;
    while (a<b) {
      const m=(a+b)>>>1;
      if (taken[m]<index) a=m+1; else b=m;
    }
    return index-3*a;
  }
  return {offset,land:{triangles,grip,cliffStart:offset(cliffStart),bedStart:offset(bedStart),tileEnds:tileEnds?.map(offset)}};
}

/** Group the actual displayed faces, including any reordered or refined cliffs.
 * Only blocks meeting a painted loop can contain a painted centre. Pure. */
function finishes({positions:p,triangles:t,bedStart}:ShapedLand,paint:NonNullable<TerrainSites["paint"]>) {
  const types=[...new Set(paint.areas.map(a=>a.fill))],own:number[][]=types.map(()=>[]),taken:number[]=[];
  const regions=paint.areas.flatMap(a=>a.loops.map(loop=>{
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for (const {x,y} of loop) {
      x0=Math.min(x0,x); x1=Math.max(x1,x);
      z0=Math.min(z0,y); z1=Math.max(z1,y);
    }
    return {x0,x1,z0,z1};
  }));
  const edges=regions.map(()=>({x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity}));
  const boxes=blocks(p,t);
  function visit(areas:Bounds[],end:number,margin:number,run:(first:number,last:number)=>void) {
    for (let first=0,j=0;first<end;first+=3*BLOCK,j+=4) {
      if (areas.some(r=>boxes[j]<=r.x1+margin && boxes[j+2]>=r.x0-margin && boxes[j+1]<=r.z1+margin && boxes[j+3]>=r.z0-margin)) {
        run(first,Math.min(first+3*BLOCK,end));
      }
    }
  }
  visit(regions,bedStart,0,(first,end)=>{
    for (let i=first;i<end;i+=3) {
      const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
      const x=(p[a]+p[b]+p[c])/3,z=(p[a+2]+p[b+2]+p[c+2])/3;
      const k=regions.findIndex(r=>x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1);
      if (k<0) continue;
      const {on}=paint.at(x,z);
      if (on<0) continue;
      taken.push(i);
      own[types.indexOf(paint.areas[on].fill)].push(t[i],t[i+1],t[i+2]);
      // A coarse face can reach well past the painted outline. Its entire edge
      // belongs to the fringe, even where it meets the next block or tile.
      const r=edges[k];
      r.x0=Math.min(r.x0,p[a],p[b],p[c]); r.x1=Math.max(r.x1,p[a],p[b],p[c]);
      r.z0=Math.min(r.z0,p[a+2],p[b+2],p[c+2]); r.z1=Math.max(r.z1,p[a+2],p[b+2],p[c+2]);
    }
  });
  return {types,own,taken,visit,edges};
}

/** Take the painted triangles out of the land and give them the surface that the brush chose. The land already has the outlines as edges, so
 * both sides share their vertices. A strip of its own frays out over the ground outside. Every surface is a mesh of its own, since its name decides the grip in Assetto Corsa. Pure. */
export function liftPaint(land:ShapedLand,{paint,course}:TerrainSites,skin?:TerrainSkin,normal?:Float32Array):{land:Pick<ShapedLand,"triangles"|"cliffStart"|"bedStart"|"grip"|"tileEnds">;meshes:Shell[]} {
  const {positions:p,triangles:t,cliffStart,bedStart}=land;
  const parts=paint && finishes(land,paint);
  if (!parts?.taken.length) return {land:{triangles:t,cliffStart,bedStart,grip:land.grip,tileEnds:land.tileEnds},meshes:[]};
  const {types,own,taken,visit,edges}=parts;
  const rest=unpainted(land,taken);
  const nearby:Uint32Array[]=[];
  if (course?.world!=="space") visit(edges,rest.land.cliffStart ? cliffStart : t.length,FRINGE_REACH,(first,end)=>{
    nearby.push(rest.land.triangles.subarray(rest.offset(first),rest.offset(end)));
  });
  // Those of the whole land, so the light goes on across the edge without a line.
  const light=normal ?? normals(p,t.subarray(0,bedStart));
  const meshes=types.flatMap((fill,k):Shell[]=>{
    if (!own[k].length) return [];
    const type=fill as EdgeSurface,map=new Map<number,number>(),used:number[]=[];
    const indices=Uint32Array.from(own[k],i=>{
      let j=map.get(i);
      if (j===undefined) { map.set(i,j=used.length); used.push(i); }
      return j;
    });
    const position=Float32Array.from(used.flatMap(i=>[p[3*i],p[3*i+1],p[3*i+2]]));
    const {material,metres:[u,v]}=brushFinish(type,course?.world,skin);
    const rim=course?.world==="space" ? undefined : fringe(p,light,own[k],nearby,type,material,[u,v]);
    return [brushShell(type,{position,indices,normal:Float32Array.from(used.flatMap(i=>[light[3*i],light[3*i+1],light[3*i+2]])),uv:Float32Array.from(used.flatMap(i=>[p[3*i]/u,p[3*i+2]/v])),material}),...rim ? [rim] : []];
  });
  return {land:rest.land,meshes};
}
