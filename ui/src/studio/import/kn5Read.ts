import type {PackedMaterial, PackedMesh} from "../export/kn5Pack";
import type {TrackFile} from "./files";

/** A KN5 file read in the browser: where each part lies, without decoding its textures. Offsets are bytes from the file's start. */
export interface Kn5Mesh extends Omit<PackedMesh,"vertices"|"indices"> {at:number; vertices:number; indices:number; indexAt:number; radiusAt:number; matrix:null}
export interface Kn5Texture {name:string; at:number; size:number}
export interface Kn5Material extends PackedMaterial {diffuse:string|null}
/** A placed node without geometry (start grid, gates). at: its 16 floats. */
export interface Kn5Point {name:string; at:number; matrix:number[]}
export interface Kn5 {root:string; textures:Kn5Texture[]; materials:Kn5Material[]; meshes:Kn5Mesh[]; points:Kn5Point[]; body:ArrayBuffer; bodyAt:number}

/** position 3, normal 3, UV 2, tangent 3: 11 floats. */
export const STRIDE = 44;
const utf8 = new TextDecoder();

class Cursor {
  at=0;
  constructor(readonly view:DataView,private readonly base:number) {}
  get offset() { return this.base+this.at; }
  int() { const v=this.view.getInt32(this.at,true); this.at+=4; return v; }
  byte() { return this.view.getUint8(this.at++); }
  float() { const v=this.view.getFloat32(this.at,true); this.at+=4; return v; }
  text() {
    const n=this.int();
    if (n<0 || n>65536) throw new Error("This KN5 file is damaged.");
    const s=utf8.decode(new Uint8Array(this.view.buffer,this.view.byteOffset+this.at,n));
    this.at+=n;
    return s;
  }
}

/** Texture names and places come first; hop over their pixels so a long track never loads them at once. */
async function textureTable(file:TrackFile) {
  const head=new DataView(await file.slice(0,18).arrayBuffer());
  if (utf8.decode(new Uint8Array(head.buffer,0,6))!=="sc6969") throw new Error("This is not a KN5 file.");
  let at=10+(head.getInt32(6,true)>5 ? 4 : 0);
  const count=head.getInt32(at,true), textures:Kn5Texture[]=[];
  at+=4;
  for (let i=0;i<count;i++) {
    // A name is at most a file name long, so one small slice holds the whole entry's header.
    const c=new Cursor(new DataView(await file.slice(at,at+1024).arrayBuffer()),at);
    c.int();
    const name=c.text(), size=c.int();
    textures.push({name,at:c.offset,size});
    at=c.offset+size;
  }
  return {textures,at};
}

function materials(c:Cursor) {
  return Array.from({length:c.int()},():Kn5Material=>{
    const name=c.text(), shader=c.text();
    const blend=c.byte(), alphaTest=c.byte()===1;
    const depth=c.int();
    const props=Array.from({length:c.int()},()=>({name:c.text(),values:Array.from({length:10},()=>c.float())}));
    const maps=Array.from({length:c.int()},()=>({name:c.text(),slot:c.int(),texture:c.text()}));
    return {name,shader,blend,alphaTest,depth,props,maps,diffuse:maps.find(m=>m.name==="txDiffuse")?.texture ?? null};
  });
}

/** Read the tables and all geometry of a track file. Map2Lap builds hold every mesh in the world's frame; a mesh below a
    moved parent (Kunos tracks) is refused, since its vertices would land in the wrong place. only: read the meshes with such names and pass over
    the others, wherever they hang. */
export async function readKn5(file:TrackFile,only?:RegExp):Promise<Kn5> {
  const {textures,at}=await textureTable(file);
  const body=await file.slice(at).arrayBuffer(), c=new Cursor(new DataView(body),at);
  const found=materials(c), meshes:Kn5Mesh[]=[], points:Kn5Point[]=[];
  const node=(moved:boolean)=>{
    const kind=c.int(), name=c.text(), children=c.int();
    const active=c.byte()===1;
    if (kind===1) {
      const from=c.offset, matrix=Array.from({length:16},()=>c.float());
      if (children) moved ||= matrix.some((v,i)=>v!==(i%5 ? 0 : 1));
      else points.push({name,at:from,matrix});
    } else if (kind===2) {
      const wanted=!only || only.test(name);
      if (moved && wanted) throw new Error("This track uses nested placements, which Track Studio cannot read yet.");
      const shadows=c.byte()===1, visible=c.byte()===1, transparent=c.byte()===1;
      const vertices=c.int(), from=c.offset;
      c.at+=vertices*STRIDE;
      const indices=c.int(), indexAt=c.offset;
      c.at+=indices*2;
      const material=c.int(), layer=c.int(), lodIn=c.float(), lodOut=c.float(), centre=[c.float(),c.float(),c.float()], radiusAt=c.offset;
      const sphere=[...centre,c.float()], renderable=c.byte()===1;
      if (wanted) meshes.push({name,material,at:from,vertices,indices,indexAt,radiusAt,matrix:null,layer,lodIn,lodOut,sphere,active,shadows,visible,transparent,renderable});
    } else throw new Error("This track contains animated geometry, which Track Studio cannot read yet.");
    for (let i=0;i<children;i++) node(moved);
  };
  // The first node stands above all others. Look at its name before walking down from it.
  const start=c.at;
  c.int();
  const root=c.text();
  c.at=start;
  node(false);
  return {root,textures,materials:found,meshes,points,body,bodyAt:at};
}
