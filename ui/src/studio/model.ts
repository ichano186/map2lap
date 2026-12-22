import {unzlibSync} from "fflate";
import {normals,type GroundKit,type RoadKit,type SurfaceTile} from "./terrainSkin";
import type {ModelSize} from "./sceneryCatalog";
import type {ShellKit} from "./designShells";
import type {InstanceCell} from "./sceneryBatches";

export interface Kit {
  models:Record<string,ModelSize & {parts:PackedPart[]}>;
  sheets:Record<string,Blob>;
  ground?:GroundKit;
  roads?:RoadKit;
  shells?:ShellKit;
}

export type ModelBank=Record<string,{parts:Part[]}>;

export interface Paint {
  name:string; colour?:number[]; texture?:string; cutout?:boolean; transparent?:boolean; normalMap?:string; wet?:boolean; emissive?:number[];
  layers?:{width:number;height:number;tiles:SurfaceTile[]};
}
export interface Part {
  position:Float32Array; normal:Float32Array; uv:Float32Array; indices:Uint32Array; material:Paint;
  tangent?:Float32Array; weights?:Float32Array; tint?:Uint8Array;
}
export interface Mesh {name:string; parts:Part[]; matrices?:Float32Array; cells?:InstanceCell[]; barrier?:boolean; collision?:boolean}
export interface PackedPart extends Paint {vertices:number; data:string}
export function decodeBytes(data:string) {
  const raw=atob(data), bytes=new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  return bytes;
}

/** Decode the original indexed geometry only for models in this layout. Pure. */
export function decode({data,vertices,...material}:PackedPart):Part {
  const bytes=unzlibSync(decodeBytes(data));
  const floats=new Float32Array(bytes.buffer,bytes.byteOffset,vertices*8);
  const position=new Float32Array(vertices*3), normal=new Float32Array(vertices*3), uv=new Float32Array(vertices*2);
  for (let i=0;i<vertices;i++) {
    for (let j=0;j<3;j++) {
      position[3*i+j]=floats[8*i+j];
      normal[3*i+j]=floats[8*i+3+j];
    }
    uv[2*i]=floats[8*i+6];
    uv[2*i+1]=floats[8*i+7];
  }
  const indices=new Uint32Array(bytes.buffer,bytes.byteOffset+vertices*32,(bytes.byteLength-vertices*32)/4);
  return {position,normal,uv,indices,material};
}

/** Fast Design places a centred unit box under hillside houses with a shallow foundation. Pure. */
function podium():Part {
  const position=Float32Array.from([-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1],x=>x/2);
  const indices=Uint32Array.of(0,2,1,0,3,2, 4,5,6,4,6,7, 0,4,7,0,7,3, 1,2,6,1,6,5, 0,1,5,0,5,4, 3,7,6,3,6,2);
  return {position,indices,normal:normals(position,indices),uv:new Float32Array(16),
    material:{name:"Foundation",colour:[.26,.23,.21,1]}};
}

/** Preview, Blender and AC use one original indexed mesh and material set per model. Pure. */
export function modelParts(kit:Kit,key:string) {
  if (!key) return [podium()];
  const parts=kit.models[key].parts.map(decode);
  if (key==="alpine_grandstand") for (const part of parts) {
    if (part.material.name==="banner") part.material={name:"Grandstand",texture:"title_stand"};
  }
  return parts;
}
