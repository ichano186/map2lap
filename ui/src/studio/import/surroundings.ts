import type {Ribbon} from "../road";
import type {ObjectRow} from "../objects/objects";
import {FLOATS,GROUND,facesNear,Raster,type Part} from "./cutting";
import type {Box} from "./hills";
import type {Placed} from "./removal";
import type {Beside} from "./roads";
import {finish,type Slices} from "./slices";

/** The finished land as the design of a drawing sees it: the ground its objects stand on, the water where none do, and the places that are
 * taken by what the track already has. taken: per place its middle x, z, half its length and depth, and the direction of its length; a round
 * one has no length. All in plain arrays, since a worker places the objects. */
export interface Surroundings extends Floor {taken:Float32Array}
/** Some land of an opened track with the water on it. */
export interface Floor {positions:Float32Array; triangles:Uint32Array; water:{positions:Float32Array; triangles:Uint32Array}}
/** How many numbers a taken place has. */
export const PLACE=6;
/** Something that stands on its own, with the room it needs around its middle in metres. */
export type Loose=readonly [x:number,z:number,r:number];

const WATER=/^nocol_(water|foam)/, RAILS=/^nocol_guardrail/, DECK=/^(nocol_deck|\d*ROAD_deck)/;
/** They hang in the air, and what stands below them is not in their way. */
const HANGS=/^(power line|cableway)$/;
/** They bend or rise with the land. Everything else that was built needs it level. */
const FOLLOWS=/^(power line|power pole|cableway|fence|rock|road sign|house sign|street furniture)$/;
/** An object longer than this is no solid block, so each of its pieces counts by itself. */
const SOLID_M=30, HOUSE=/^(house|gas station)$/;
/** New asphalt of the opened road carries no objects. */
const PAVED=/^1ROAD_ground_studio_/;

const box=(v:Float32Array,...corners:number[]):[number,number,number,number]=>corners.reduce<[number,number,number,number]>((b,i)=>
  [Math.min(b[0],v[i]),Math.max(b[1],v[i]),Math.min(b[2],v[i+2]),Math.max(b[3],v[i+2])],[Infinity,-Infinity,Infinity,-Infinity]);
const around=(all:Box[]):Box=>all.reduce<Box>((a,b)=>[Math.min(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[3],b[3])],[Infinity,-Infinity,Infinity,-Infinity]);
const boxesOf=({vertices:v,indices}:Part,from=0,end=indices.length/3)=>{
  const out:Box[]=[];
  for (let k=from*3;k<end*3;k+=3) if (indices[k]!==indices[k+1]) out.push(box(v,indices[k]*FLOATS,indices[k+1]*FLOATS,indices[k+2]*FLOATS));
  return out;
};

/** An object as the boxes it covers: one, or one per piece of a long one. */
function objectBoxes(parts:readonly Part[],{kind,faces}:Placed):Box[] {
  const all=faces.flatMap(([mesh,from,count])=>boxesOf(parts[mesh],from,from+count));
  if (!all.length) return [];
  const whole=around(all);
  return HOUSE.test(kind) || Math.hypot(whole[1]-whole[0],whole[3]-whole[2])<=SOLID_M ? [whole] : all;
}

/** The road as boxes a few metres long, however far its rows lie apart. Pure. */
export function roadBoxes({parts}:Pick<Ribbon,"parts">):Box[] {
  return parts.flatMap(({rows})=>rows.slice(1).flatMap((b,i)=>{
    const a=rows[i], n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/4)), half=Math.max(Math.hypot(a.left.x-a.x,a.left.y-a.y),Math.hypot(b.left.x-b.x,b.left.y-b.y));
    return Array.from({length:n},(_,k):Box=>{
      const [x0,x1]=[k,k+1].map(j=>a.x+(b.x-a.x)*j/n), [y0,y1]=[k,k+1].map(j=>a.y+(b.y-a.y)*j/n);
      return [Math.min(x0,x1)-half,Math.max(x0,x1)+half,Math.min(y0,y1)-half,Math.max(y0,y1)+half];
    });
  }));
}
const besideBox=({a,b,half}:Beside):Box=>[Math.min(a.x,b.x)-half,Math.max(a.x,b.x)+half,Math.min(a.y,b.y)-half,Math.max(a.y,b.y)+half];

/** What keeps the land level under it: houses, walls, water, bridges and the other roads. Pure. */
export function builtBoxes(parts:readonly Part[],objects:readonly Placed[],others:readonly Beside[]):Box[] {
  return [...objects.filter(o=>!FOLLOWS.test(o.kind)).flatMap(o=>objectBoxes(parts,o)),
    ...parts.filter(p=>WATER.test(p.name) || DECK.test(p.name)).flatMap(p=>boxesOf(p)),...others.map(besideBox)];
}

/** The triangles of some meshes near a raster's cells, joined. */
function* joined(parts:readonly Part[],near:Raster<true>):Slices<{positions:Float32Array; triangles:Uint32Array}> {
  const picked:{part:Part; faces:number[]}[]=[];
  for (const part of parts) {
    const faces=facesNear(part,near);
    if (faces.length) picked.push({part,faces});
    yield;
  }
  const positions=new Float32Array(picked.reduce((n,{part})=>n+part.vertices.length/FLOATS*3,0)), triangles=new Uint32Array(picked.reduce((n,{faces})=>n+faces.length*3,0));
  let first=0, k=0;
  for (const {part:{vertices:v,indices},faces} of picked) {
    const n=v.length/FLOATS;
    for (let i=0;i<n;i++) for (let c=0;c<3;c++) positions[3*(first+i)+c]=v[i*FLOATS+c];
    for (const face of faces) for (let j=0;j<3;j++) triangles[k++]=first+indices[face*3+j];
    first+=n;
    yield;
  }
  return {positions,triangles};
}

/** Read the land within a width of the road as it lies now. parts: all meshes, those of the track first. loose: trees and parked cars. Pure. */
export const surroundingsOf=(...all:Parameters<typeof surveying>)=>finish(surveying(...all));
/** The same in slices. */
export function* surveying(parts:readonly Part[],road:readonly Box[],width:number,objects:readonly Placed[],others:readonly Beside[],loose:readonly Loose[]):Slices<Surroundings> {
  const near=new Raster<true>(32);
  for (const [x0,x1,z0,z1] of road) near.add(true,x0-width,x1+width,z0-width,z1+width);
  const taken=yield* taking(near,parts,objects,others,loose);
  return {...yield* joined(parts.filter(p=>GROUND.test(p.name) && !PAVED.test(p.name)),near),water:yield* joined(parts.filter(p=>WATER.test(p.name)),near),taken};
}
/** What the track already has near a raster's cells. */
function* taking(near:Raster<true>,parts:readonly Part[],objects:readonly Placed[],others:readonly Beside[],loose:readonly Loose[]):Slices<Float32Array> {
  const taken:number[]=[];
  const block=([x0,x1,z0,z1]:Box)=>{ if (near.touches(x0,x1,z0,z1)) taken.push((x0+x1)/2,(z0+z1)/2,(x1-x0)/2+.2,(z1-z0)/2+.2,1,0); };
  for (const o of objects) if (!HANGS.test(o.kind)) { objectBoxes(parts,o).forEach(block); yield; }
  for (const p of parts) if (RAILS.test(p.name)) { boxesOf(p).forEach(block); yield; }
  for (const {a,b,half} of others) {
    const dx=b.x-a.x, dz=b.y-a.y, length=Math.hypot(dx,dz) || 1, x=(a.x+b.x)/2, z=(a.y+b.y)/2;
    if (near.touches(x,x,z,z)) taken.push(x,z,length/2+.2,half+1,dx/length,-dz/length);
  }
  for (const [x,z,r] of loose) if (near.touches(x,x,z,z)) taken.push(x,z,0,r,1,0);
  return Float32Array.from(taken);
}

/** Metres around the foot of an object in which its land is read: the corners of a hall of 80 by 80 m lie 57 m from its middle. A corner
 * beyond has no say in how deep the foundation goes. */
const FLOOR_M=60, CELL=32;
/** Where the author's objects stand, as cells with the number of cells around each that their size needs. */
export type FloorSpots=ReadonlySet<number>;
/** known: the places read before. They are given back while no object has left them, so dragging one rarely reads the land again. Pure. */
export function floorSpots(rows:readonly ObjectRow[],known?:FloorSpots):FloorSpots {
  const spots=new Set<number>();
  for (const [,,x,z,,,scale] of rows) spots.add(((Math.floor(x/CELL)+32768)*65536+Math.floor(z/CELL)+32768)*64+Math.ceil(FLOOR_M*Math.max(1,scale)/CELL));
  return known && [...spots].every(s=>known.has(s)) ? known : spots;
}
/** Read the land below the author's objects. They may stand anywhere on an opened track, on its other roads as well, while a design keeps to the
 * width beside the road and to open ground. parts: all meshes. Pure. */
export const flooring=(parts:readonly Part[],spots:FloorSpots)=>floorIn(parts,cellsOf(spots));
/** The same around the group brush, with what the track already has there, since a plant is never put into a house. Pure. */
export function* brushing(parts:readonly Part[],spots:FloorSpots,objects:readonly Placed[],others:readonly Beside[],loose:readonly Loose[]):Slices<Surroundings> {
  const near=cellsOf(spots);
  return {...yield* floorIn(parts,near),taken:yield* taking(near,parts,objects,others,loose)};
}
function cellsOf(spots:FloorSpots) {
  const near=new Raster<true>(CELL), filled=new Set<number>();
  for (const spot of spots) {
    const n=spot%64, cell=Math.floor(spot/64), i=Math.floor(cell/65536)-32768, j=cell%65536-32768;
    for (let a=i-n;a<=i+n;a++) for (let b=j-n;b<=j+n;b++) {
      const key=(a+32768)*65536+b+32768;
      if (filled.has(key)) continue;
      filled.add(key);
      near.add(true,a*CELL,a*CELL,b*CELL,b*CELL);
    }
  }
  return near;
}
function* floorIn(parts:readonly Part[],near:Raster<true>):Slices<Floor> {
  return {...yield* joined(parts.filter(p=>GROUND.test(p.name)),near),water:yield* joined(parts.filter(p=>WATER.test(p.name)),near)};
}
