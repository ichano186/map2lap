import {pack,unpack} from "./packet";
import {validPaving} from "../ground/pavingMask";
import {directions,support} from "../footprint";
import type {GroundPoint} from "../terrainField";

/** Surveyed ground in the blueprint. Each tile stands on its own and survives a round trip
 * without rounding the heights to the centimetres used for hand shaping. */
export interface HeightMap {tiles:string[]; paving?:string[]}

/** Physical surface at a wheel contact. Independent of what is painted over it.
 * The low nibble selects faces, then two bits per half of the cell hold its tyre surface.
 * Zero is the ordinary grass of an unpainted drawing, including older height maps. */
export const GRIP=["grass","road","gravel"] as const;
export type Grip=0|1|2;
export const gripShift=(face:number)=>face&5 ? 4 : 6;

/** Samples at whole metres. step: distance between the stored samples. Intermediate metres
 * on a plane need no separate value. faces: the occupied halves of a cell, 1 and 2 along
 * the NE–SW diagonal, 4 and 8 along NW–SE. Edges between samples and irregular ground
 * (for example rock beside a portal) use extra xyz points and their own triangles. */
export interface HeightTile {
  x:number; z:number; step:number; across:number; down:number;
  values:Float32Array; faces:Uint8Array;
  edges:Float32Array; triangles:Uint32Array; edgeGrip?:Uint8Array;
}

// No single tile needs to hold a whole drawing. Limit allocations even on truncated input.
const MAX_BYTES=8*1024*1024, HEADER=8, VERSION=2;
const invalid=()=>new Error("Choose a valid Track Studio height map.");
const real=(n:number)=>Number.isFinite(n) && Math.abs(n)<=1e7;
function check({x,z,step,across,down,values,faces,edges,triangles,edgeGrip}:HeightTile) {
  if (!real(x) || !real(z) || !Number.isInteger(step) || step<1 || !Number.isInteger(across) || !Number.isInteger(down)
      || across<0 || down<0 || (across===0)!==(down===0) || (across ? (across+1)*(down+1) : 0)!==values.length
      || across*down!==faces.length || edges.length%3 || triangles.length%3 || !(faces.length || triangles.length)) throw invalid();
  for (let i=0;i<values.length;i++) if (!real(values[i])) throw invalid();
  for (let i=0;i<edges.length;i++) if (!real(edges[i])) throw invalid();
  for (let i=0;i<triangles.length;i++) if (triangles[i]>=edges.length/3) throw invalid();
  if (edgeGrip && (edgeGrip.length!==triangles.length/3 || edgeGrip.some(g=>g>=GRIP.length))) throw invalid();
  for (let i=0;i<faces.length;i++) {
    const cell=faces[i], mask=cell&15, a=(cell>>4)&3,b=cell>>6;
    if ((mask&3 && mask&12) || a>=GRIP.length || b>=GRIP.length ||
        (a && !(mask&5)) || (b && !(mask&10))) throw invalid();
  }
}

/** Store a tile as a checked, compressed block. The eight 32-bit words give the origin,
 * grid shape, edge and triangle sizes and the format version. Pure. */
export function encodeTile(tile:HeightTile) {
  check(tile);
  const {x,z,step,across,down,values,faces,edges,triangles,edgeGrip}=tile;
  const length=4*(HEADER+values.length+edges.length+triangles.length)+faces.length+triangles.length/3;
  if (length>MAX_BYTES) throw invalid();
  const raw=new Uint8Array(length);
  new Float32Array(raw.buffer,0,2).set([x,z]);
  new Uint32Array(raw.buffer,8,6).set([step,across,down,edges.length,triangles.length,VERSION]);
  new Float32Array(raw.buffer,HEADER*4,values.length).set(values);
  new Float32Array(raw.buffer,(HEADER+values.length)*4,edges.length).set(edges);
  new Uint32Array(raw.buffer,(HEADER+values.length+edges.length)*4,triangles.length).set(triangles);
  if (edgeGrip) raw.set(edgeGrip,length-faces.length-edgeGrip.length);
  raw.set(faces,length-faces.length);
  return pack(raw);
}

/** Read one independent piece of the terrain. Pure. */
export function readTile(text:string):HeightTile {
  const data=unpack(text,HEADER*4,MAX_BYTES,invalid),length=data.length;
  const [x,z]=new Float32Array(data.buffer,0,2);
  const [step,across,down,vertices,count,version]=new Uint32Array(data.buffer,8,6);
  const n=across ? (across+1)*(down+1) : 0;
  const extras=version===2 ? count/3 : 0;
  if ((version!==1 && version!==2) || (HEADER+n+vertices+count)*4+across*down+extras!==length) throw invalid();
  const edgeGrip=data.subarray(length-across*down-extras,length-across*down);
  const tile={x,z,step,across,down,values:new Float32Array(data.buffer,HEADER*4,n),
    faces:data.subarray(length-across*down),
    ...edgeGrip.some(Boolean) && {edgeGrip},
    edges:new Float32Array(data.buffer,(HEADER+n)*4,vertices),
    triangles:new Uint32Array(data.buffer,(HEADER+n+vertices)*4,count)};
  check(tile);
  return tile;
}

/** The most distant vertex on each side of the footprint. In a row of grid cells each
 * triangle touches both rows of points, so only the first and last occupied cells can extend it. */
function extend(reach:Float64Array,{across,down,x,z,step,faces,edges,triangles}:HeightTile) {
  const point=(u:number,v:number)=>{
    for (let i=0;i<reach.length;i++) reach[i]=Math.max(reach[i],directions[i].x*u+directions[i].z*v);
  };
  for (let row=0;row<down;row++) {
    let left=0,right=across-1;
    while (left<=right && !faces[row*across+left]) left++;
    if (left>right) continue;
    while (!faces[row*across+right]) right--;
    const a=faces[row*across+left],b=faces[row*across+right],near=z+row*step;
    point(x+(left+(a&13 ? 0 : 1))*step,near);
    point(x+(left+(a&11 ? 0 : 1))*step,near+step);
    point(x+(right+(b&7 ? 1 : 0))*step,near);
    point(x+(right+(b&14 ? 1 : 0))*step,near+step);
  }
  const used=new Uint8Array(edges.length/3);
  for (const i of triangles) if (!used[i]) { used[i]=1; point(edges[3*i],edges[3*i+2]); }
}

const checked=new WeakMap<HeightMap,Float64Array>();
/** A blueprint may be externally edited. Check each immutable survey once, before replacing the open project. */
export function validHeightMap(map:HeightMap) {
  if (!map || !Array.isArray(map.tiles) || !map.tiles.length) return false;
  if (checked.has(map)) return true;
  if (map.paving!==undefined && !validPaving(map.paving)) return false;
  const reach=new Float64Array(directions.length).fill(-Infinity);
  try {
    let size=0;
    for (const tile of map.tiles) {
      const data=readTile(tile);
      size+=data.values.buffer.byteLength;
      // The decoded survey must also fit alongside the preview in one worker.
      if (size>512*1024*1024) return false;
      extend(reach,data);
    }
  } catch { return false; }
  checked.set(map,reach);
  return true;
}

/** Greatest outward extent of the full terrain relative to the current road, in whole metres. Pure. */
export function measuredWidth(map:HeightMap,points:GroundPoint[]) {
  if (!points.length || !validHeightMap(map)) return 0;
  const reach=checked.get(map)!;
  return Math.round(Math.max(0,...support(points).map((edge,i)=>reach[i]-edge)));
}

/** Allow stored widths up to the span of the survey, including if the road moves off its edge. Pure. */
export function widthLimit(map:HeightMap,anchor?:{x:number;y:number}) {
  if (!validHeightMap(map)) return 0;
  const reach=checked.get(map)!,half=reach.length/2;
  let span=0;
  for (let i=0;i<reach.length;i++) {
    const {x,z}=directions[i];
    span=Math.max(span,reach[i]+reach[(i+half)%reach.length],reach[i]-(anchor ? x*anchor.x+z*anchor.y : 0));
  }
  return Math.ceil(span);
}

/** Elevation on the actual facet at x,z, including a cut that passes between two metres.
 * A grid boundary may only have a face on its other side. Pure. */
export function atMetre(tile:HeightTile,x:number,z:number):number|undefined {
  const {step,across,down,values:v,edges:p,triangles:t}=tile;
  const u=(x-tile.x)/step, w=(z-tile.z)/step;
  for (let j=Math.max(0,Math.ceil(w)-1);j<=Math.min(down-1,w);j++) for (let i=Math.max(0,Math.ceil(u)-1);i<=Math.min(across-1,u);i++) {
    const mask=tile.faces[j*across+i], dx=u-i,dz=w-j, a=j*(across+1)+i,c=a+across+1;
    if (mask&1 && dx+dz<=1) return v[a]*(1-dx-dz)+v[a+1]*dx+v[c]*dz;
    if (mask&2 && dx+dz>=1) return v[c+1]*(dx+dz-1)+v[c]*(1-dx)+v[a+1]*(1-dz);
    if (mask&4 && dx>=dz) return v[a]*(1-dx)+v[a+1]*(dx-dz)+v[c+1]*dz;
    if (mask&8 && dx<=dz) return v[a]*(1-dz)+v[c]*(dz-dx)+v[c+1]*dx;
  }
  for (let k=0;k<t.length;k+=3) {
    const a=3*t[k],b=3*t[k+1],c=3*t[k+2];
    const ax=p[a],az=p[a+2],dx=p[b]-ax,dz=p[b+2]-az,ex=p[c]-ax,ez=p[c+2]-az;
    const det=dx*ez-ex*dz;
    if (!det) continue;
    const s=((x-ax)*ez-(z-az)*ex)/det, r=(dx*(z-az)-dz*(x-ax))/det;
    if (s>=0 && r>=0 && s+r<=1) return p[a+1]*(1-s-r)+p[b+1]*s+p[c+1]*r;
  }
}
