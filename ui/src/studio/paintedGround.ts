import {worlds,type SongDesign} from "../designCatalog";
import type {Shell} from "./designShells";
import type {EdgeSurface} from "./edges";
import {fringe} from "./fringe";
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

/** Take the painted triangles out of the land and give them the surface that the brush chose. The land already has the outlines as edges, so
 * both sides share their vertices. A strip of its own frays out over the ground outside. Every surface is a mesh of its own, since its name decides the grip in Assetto Corsa. Pure. */
export function liftPaint(land:ShapedLand,{paint,course}:TerrainSites,skin?:TerrainSkin,normal?:Float32Array):{land:Pick<ShapedLand,"triangles"|"cliffStart"|"bedStart"|"grip"|"tileEnds">;meshes:Shell[]} {
  const {positions:p,triangles:t,cliffStart,bedStart}=land;
  if (!paint) return {land:{triangles:t,cliffStart,bedStart,grip:land.grip,tileEnds:land.tileEnds},meshes:[]};
  const tileEnds=land.tileEnds?.slice();
  let tile=0;
  const grip=land.grip && new Uint8Array(land.grip.length);
  // Those of the whole land, so the light goes on across the edge without a line.
  const light=normal ?? normals(p,t.subarray(0,bedStart));
  const rest:number[]=[],types=[...new Set(paint.areas.map(a=>a.fill))],own:number[][]=types.map(()=>[]);
  let cliffs=0;
  for (let i=0;i<t.length;i+=3) {
    if (tileEnds) while (tileEnds[tile]===i) tileEnds[tile++]=rest.length;
    if (i===cliffStart) cliffs=rest.length;
    const [a,b,c]=[t[i],t[i+1],t[i+2]],{on}=i<bedStart ? paint.at((p[3*a]+p[3*b]+p[3*c])/3,(p[3*a+2]+p[3*b+2]+p[3*c+2])/3) : {on:-1};
    if (on<0 && i<bedStart && grip) grip[rest.length/3]=land.grip![i/3];
    (on<0 ? rest : own[types.indexOf(paint.areas[on].fill)]).push(a,b,c);
  }
  const taken=own.reduce((sum,list)=>sum+list.length,0);
  if (tileEnds) tileEnds.fill(bedStart-taken,tile);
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
    const rim=course?.world==="space" ? undefined : fringe(p,light,own[k],rest.slice(0,cliffStart===t.length ? undefined : cliffs || undefined),type,material,[u,v]);
    return [brushShell(type,{position,indices,normal:Float32Array.from(used.flatMap(i=>[light[3*i],light[3*i+1],light[3*i+2]])),uv:Float32Array.from(used.flatMap(i=>[p[3*i]/u,p[3*i+2]/v])),material}),...rim ? [rim] : []];
  });
  return {land:{triangles:Uint32Array.from(rest),cliffStart:cliffStart===t.length ? rest.length : cliffs,bedStart:bedStart-taken,
    grip:grip?.subarray(0,(bedStart-taken)/3),tileEnds},meshes};
}
