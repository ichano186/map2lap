import {facetWriter,readFacet,type Facet,type Origin} from "./shapeParts";
import type {Paint,Part} from "../model";
import type {SceneModel} from "./sceneryResource";

type View=Float32Array|Uint32Array|Uint8Array|Int32Array|Uint16Array;
const bytes=(v:View)=>new Uint8Array(v.buffer,v.byteOffset,v.byteLength);

/** Shortlist potential matches. Only matching every byte, including the sign of a zero, permits sharing. Pure. */
function bucket(v:View) {
  const b=bytes(v), step=Math.max(1,b.length>>5);
  let hash=b.length;
  for (let i=0;i<b.length;i+=step) hash=Math.imul(hash^b[i],16777619);
  return hash;
}
function equal(a:View,b:View) {
  if (a===b) return true;
  if (a.byteLength!==b.byteLength) return false;
  const x=bytes(a),y=bytes(b);
  for (let i=0;i<x.length;i++) if (x[i]!==y[i]) return false;
  return true;
}

const columns=(p:Part)=>[p.position,p.normal,p.uv,p.indices] as const;
const groups=({parts,hulls}:SceneModel)=>[parts,hulls?.wall,hulls?.kerb,hulls?.gravel];

/** Merge only exact local copies. Two different finishes, hulls or variants remain separately editable. */
export function uniqueModels(models:SceneModel[]) {
  const seen=new Map<string,number[]>();
  return (model:SceneModel)=>{
    const meta={...model,parts:undefined,hulls:undefined};
    const key=JSON.stringify([meta,...groups(model).map(list=>list?.map(p=>[p.material,p.tint,p.grip,p.tangent,p.weights,p.walls,...columns(p).map(bucket)]))]);
    const choices=seen.get(key) ?? [];
    for (const id of choices) {
      const other=groups(models[id]);
      if (groups(model).every((list,i)=>!list || list.every((p,k)=>{
        const target=columns(other[i]![k]);
        return columns(p).every((a,j)=>equal(a,target[j]));
      }))) return id;
    }
    const index=models.push(model)-1;
    choices.push(index);
    seen.set(key,choices);
    return index;
  };
}

export type Piece=[a:number,b:number,c:number,d:number,material:number];
type Field=[block:number,offset:number,bytes:number];
export interface Shapes {fields:Field[];facets:Facet[]}

// Limit the largest allocation while unpacking many small models. A larger column gets its own block.
const BLOCK=8*1024**2;
const broken=()=>new Error("This blueprint has damaged scenery.");

/** Place each unique column once in a bank of aligned blocks. Shapes may share any subset of columns. */
export function shapeWriter() {
  const fields:Field[]=[], blocks:Blob[]=[], seen=new Map<number,number[]>(), values:View[]=[];
  let group:BlobPart[]=[], length=0;
  const flush=()=>{ if (length) blocks.push(new Blob(group)); group=[]; length=0; };
  function store(data:View) {
    const hash=bucket(data), possible=seen.get(hash) ?? [];
    for (const index of possible) if (equal(values[index],data)) return index;
    const size=data.byteLength, padding=(4-(size%4))%4;
    if (length+size+padding>BLOCK) flush();
    const id=fields.push([blocks.length,length,size])-1;
    group.push(data as ArrayBufferView<ArrayBuffer>);
    if (padding) group.push(new Uint8Array(padding));
    length+=size+padding;
    values.push(data);
    possible.push(id);
    seen.set(hash,possible);
    return id;
  }
  const encode=facetWriter(store),facets:Facet[]=[],saved=new WeakMap<Part,Piece>();
  function write(p:Part,m:number,origin?:Origin,family=""):Piece {
    const old=saved.get(p);
    if (old) return old;
    const facet=origin && encode(p,origin,family);
    const piece:Piece=facet ? [-1,facets.push(facet)-1,0,0,m] : [store(p.position),store(p.normal),store(p.uv),store(p.indices),m];
    saved.set(p,piece);
    return piece;
  }
  function finish() { flush(); return {blocks,shapes:{fields,facets}}; }
  return {write,finish};
}

/** Decode common typed columns once. Models keep views into the resource blocks. */
export function shapeReader({fields,facets}:Shapes,buffers:ArrayBuffer[]) {
  const shared=new Map<string,View>(), expanded=new Map<number,ReturnType<typeof readFacet>>();
  if (!Array.isArray(fields) || !Array.isArray(facets)) throw broken();
  function load<T extends View>(id:number,Type:{new (b:ArrayBuffer,offset:number,length:number):T;BYTES_PER_ELEMENT:number;name:string}) {
    if (!Number.isSafeInteger(id) || !Array.isArray(fields[id])) throw broken();
    const [block,offset,length]=fields[id], b=buffers[block], size=Type.BYTES_PER_ELEMENT;
    if (!b || ![block,offset,length].every(Number.isSafeInteger) || offset<0 || offset%4 || length<=0 || length%size || offset+length>b.byteLength) throw broken();
    const key=Type.name+id;
    if (!shared.has(key)) shared.set(key,new Type(b,offset,length/size));
    return shared.get(key) as T;
  }
  return ([a,b,c,d]:Piece,material:Paint):Part=>{
    if (a===-1) {
      if (!Number.isSafeInteger(b) || !facets[b]) throw broken();
      if (!expanded.has(b)) expanded.set(b,readFacet(facets[b],load));
      return {...expanded.get(b)!,material};
    }
    const position=load(a,Float32Array),normal=load(b,Float32Array),uv=load(c,Float32Array),indices=load(d,Uint32Array);
    if (position.length%3 || normal.length!==position.length || uv.length*3!==position.length*2 || indices.length%3) throw broken();
    return {position,normal,uv,indices,material};
  };
}
