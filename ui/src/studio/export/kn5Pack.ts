import type {TrackFile} from "../import/files";

/** A track file taken apart: what a drawn track is built into and an installed one is converted into. Both are written from here.
 * root: the name of the node above all others. */
export interface Kn5Track {root:string; textures:PackedTexture[]; materials:PackedMaterial[]; meshes:PackedMesh[]; points:PackedPoint[]}
/** data stays where it is, an installed track's pictures on the disk, until the file is written. */
export interface PackedTexture {name:string; data:TrackFile|Uint8Array}
/** values: the ten floats that a KN5 stores per property: one number, two, three and four. */
export interface PackedMaterial {name:string; shader:string; blend:number; alphaTest:boolean; depth:number;
  props:{name:string; values:number[]}[]; maps:{name:string; slot:number; texture:string}[]}
/** vertices: position 3, normal 3, UV 2 and tangent 3 each. sphere: centre and radius. */
export interface PackedMesh {name:string; vertices:Float32Array; indices:Uint16Array; material:number; sphere:number[];
  active:boolean; shadows:boolean; visible:boolean; transparent:boolean; renderable:boolean; layer:number; lodIn:number; lodOut:number}
export interface PackedPoint {name:string; matrix:number[]}

const utf8=new TextEncoder();
/** Small fields are gathered into pieces of about this many bytes. */
const PIECE=8<<20;
const IDENTITY=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];

/** Gathers small fields, so that a track with thousands of meshes does not become as many tiny pieces. */
class Fields {
  private bytes=new Uint8Array(1<<16);
  private view=new DataView(this.bytes.buffer);
  private at=0;
  private room(n:number) {
    if (this.at+n>this.bytes.length) {
      const old=this.bytes;
      this.bytes=new Uint8Array(Math.max(2*old.length,this.at+n));
      this.bytes.set(old);
      this.view=new DataView(this.bytes.buffer);
    }
    const at=this.at;
    this.at+=n;
    return at;
  }
  int(...values:number[]) { for (const v of values) { const at=this.room(4); this.view.setInt32(at,v,true); } }
  float(values:readonly number[]) { for (const v of values) { const at=this.room(4); this.view.setFloat32(at,v,true); } }
  flags(...values:(number|boolean)[]) { for (const v of values) { const at=this.room(1); this.bytes[at]=Number(v); } }
  raw(data:Uint8Array) { const at=this.room(data.length); this.bytes.set(data,at); }
  text(value:string) { const data=utf8.encode(value); this.int(data.length); this.raw(data); }
  get size() { return this.at; }
  take() { const out=this.bytes.slice(0,this.at); this.at=0; return out; }
}
const bytesOf=(a:Float32Array|Uint16Array)=>new Uint8Array(a.buffer as ArrayBuffer,a.byteOffset,a.byteLength);

/** Write a KN5 as a row of pieces, with the pictures of an installed track as the files they still lie in. Nothing is joined here, so
 * the size of a track is not bound to one array of the browser. Pure. */
export function* kn5Pieces({root,textures,materials,meshes,points}:Kn5Track):Generator<Uint8Array<ArrayBuffer>|TrackFile> {
  const out=new Fields();
  function base(kind:number,name:string,children:number,active:boolean) { out.int(kind); out.text(name); out.int(children); out.flags(active); }
  function placed(name:string,children:number,matrix:readonly number[]) { base(1,name,children,true); out.float(matrix); }
  out.raw(utf8.encode("sc6969"));
  out.int(6,0,textures.length);
  for (const {name,data} of textures) {
    const size=data instanceof Uint8Array ? data.length : data.size;
    out.int(1); out.text(name); out.int(size);
    if (data instanceof Uint8Array) out.raw(data);
    else { yield out.take(); yield data; }
    if (out.size>PIECE) yield out.take();
  }
  out.int(materials.length);
  for (const {name,shader,blend,alphaTest,depth,props,maps} of materials) {
    out.text(name); out.text(shader); out.flags(blend,alphaTest); out.int(depth);
    out.int(props.length);
    for (const p of props) { out.text(p.name); out.float(p.values); }
    out.int(maps.length);
    for (const m of maps) { out.text(m.name); out.int(m.slot); out.text(m.texture); }
  }
  placed(root,points.length+meshes.length,IDENTITY);
  for (const m of meshes) {
    base(2,m.name,0,m.active);
    out.flags(m.shadows,m.visible,m.transparent);
    out.int(m.vertices.length/11); out.raw(bytesOf(m.vertices));
    out.int(m.indices.length); out.raw(bytesOf(m.indices));
    out.int(m.material,m.layer); out.float([m.lodIn,m.lodOut,...m.sphere]); out.flags(m.renderable);
    if (out.size>PIECE) yield out.take();
  }
  // Start places and gates come last, as in the builds of Map2Lap.
  for (const {name,matrix} of points) placed(name,0,matrix);
  if (out.size) yield out.take();
}

/** How many bytes the pieces of a track make up. Pure. */
export function kn5Size({root,textures,materials,meshes,points}:Kn5Track) {
  const text=(s:string)=>4+utf8.encode(s).length, sum=<T,>(list:T[],size:(v:T)=>number)=>list.reduce((n,v)=>n+size(v),0);
  return 22+sum(textures,t=>8+text(t.name)+(t.data instanceof Uint8Array ? t.data.length : t.data.size))
    +sum(materials,m=>text(m.name)+text(m.shader)+14+sum(m.props,p=>text(p.name)+40)+sum(m.maps,t=>text(t.name)+4+text(t.texture)))
    +(4+text(root)+5+64)+sum(points,p=>4+text(p.name)+5+64)
    +sum(meshes,m=>4+text(m.name)+5+3+4+m.vertices.byteLength+4+m.indices.byteLength+8+8+16+1);
}
