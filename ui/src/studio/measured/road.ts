import {GRIP} from "./map";
import {pack,unpack} from "./packet";

/** The surface between two numbered rows. A band can have several pieces after a join.
 * Unmeasured stretches between pieces use the road's ordinary banked plane. */
export interface RoadPiece {from:number; to:number; data:string; paint?:string}

/** Material numbers are one-based indexes in the road palette. The same image
 * can be shared with the terrain, but its UVs travel with the pavement vertices. */
export interface RoadPicture {uv:Float32Array; materials:Uint16Array}

/** Triples of fractional row relative to the piece, share across the road (left = 0),
 * and height above the banked plane. Keep doubles until the mesh is written: rounding
 * the row of a near-vertical facet can move a wheel contact by metres. */
export interface RoadFacets {
  vertices:Float64Array; indices:Uint32Array; grip:Uint8Array; picture?:RoadPicture;
  /** Visible markings may overhang the rim. They never define a driving layer. */
  paint?:RoadFacets;
}
const HEADER=16,PLAIN=1,PICTURED=2;
// One piece covers a kilometre of road. Eight MiB allows over 200,000 vertices
// and their triangles while bounding allocations on malformed blueprints.
const MAX_BYTES=8*1024*1024;
const invalid=()=>new Error("Choose a valid Track Studio road surface.");
const known=new WeakMap<RoadPiece,{data:string;paint?:string;span:number;facets:RoadFacets}>();

function check(span:number,{vertices:v,indices:t,grip,picture}:RoadFacets,paint:boolean) {
  if (!Number.isInteger(span) || span<1 || !v.length || v.length%3 || !grip.length || t.length!==3*grip.length) throw invalid();
  // The paint layer can reach the virtual half-width column on either side.
  const extra=paint ? .5 : 0;
  for (let i=0;i<v.length;i+=3) {
    if (!(v[i]>=0 && v[i]<=span && v[i+1]>=-extra && v[i+1]<=1+extra && Math.abs(v[i+2])<=1e7)) throw invalid();
  }
  for (const i of t) if (i>=v.length/3) throw invalid();
  for (const g of grip) if (g>=GRIP.length) throw invalid();
  if (picture) {
    if (picture.uv.length!==v.length/3*2 || picture.materials.length!==grip.length) throw invalid();
    for (const u of picture.uv) if (!Number.isFinite(u)) throw invalid();
    for (const m of picture.materials) if (!m) throw invalid();
  }
}

/** Write the geometry of one stretch. The header stores version, row span and vertex and face counts. Pure. */
function packet(span:number,facets:RoadFacets,paint=false):string {
  const {vertices,indices,grip,picture}=facets,n=vertices.length/3,T=n<=65536 ? Uint16Array : Uint32Array;
  check(span,facets,paint);
  const uv=HEADER+vertices.byteLength,at=uv+(picture?.uv.byteLength ?? 0),materials=at+indices.length*T.BYTES_PER_ELEMENT;
  const length=materials+(picture?.materials.byteLength ?? 0)+grip.length;
  if (length>MAX_BYTES) throw invalid();
  const raw=new Uint8Array(length);
  new Uint32Array(raw.buffer,0,4).set([picture ? PICTURED : PLAIN,span,n,grip.length]);
  new Float64Array(raw.buffer,HEADER,vertices.length).set(vertices);
  if (picture) {
    new Float32Array(raw.buffer,uv,picture.uv.length).set(picture.uv);
    new Uint16Array(raw.buffer,materials,picture.materials.length).set(picture.materials);
  }
  new T(raw.buffer,at,indices.length).set(indices);
  raw.set(grip,length-grip.length);
  return pack(raw);
}

/** Each layer has the same local coordinates. Version 1 drawings without pictures remain valid. Pure. */
export function packRoad(from:number,to:number,facets:RoadFacets):RoadPiece {
  const part:RoadPiece={from,to,data:packet(to-from,facets)};
  if (facets.paint) {
    if (!facets.picture || !facets.paint.picture || facets.paint.paint) throw invalid();
    part.paint=packet(to-from,facets.paint,true);
  }
  return part;
}

function decode(data:string,span:number,paint=false):RoadFacets {
  const raw=unpack(data,HEADER,MAX_BYTES,invalid),[version,rows,n,faces]=new Uint32Array(raw.buffer,0,4);
  const painted=version===PICTURED,uv=HEADER+n*24,at=uv+(painted ? n*8 : 0),T=n<=65536 ? Uint16Array : Uint32Array;
  const materials=at+faces*3*T.BYTES_PER_ELEMENT;
  if ((!painted && version!==PLAIN) || rows!==span || materials+faces*(painted ? 3 : 1)!==raw.length) throw invalid();
  const index=new T(raw.buffer,at,faces*3);
  const facets:RoadFacets={vertices:new Float64Array(raw.buffer,HEADER,n*3),
    indices:index instanceof Uint32Array ? index : Uint32Array.from(index),grip:raw.subarray(raw.length-faces)};
  if (painted) facets.picture={uv:new Float32Array(raw.buffer,uv,n*2),materials:new Uint16Array(raw.buffer,materials,faces)};
  check(span,facets,paint);
  return facets;
}

/** Decode and check each immutable piece once. Pure. */
export function readRoad(piece:RoadPiece):RoadFacets {
  const {data,paint,from,to}=piece,span=to-from,old=known.get(piece);
  if (old && old.data===data && old.paint===paint && old.span===span) return old.facets;
  const facets=decode(data,span);
  if (paint!==undefined) {
    if (!facets.picture || typeof paint!=="string") throw invalid();
    facets.paint=decode(paint,span,true);
    if (!facets.paint.picture) throw invalid();
  }
  known.set(piece,{data,paint,span,facets});
  return facets;
}

/** Pieces in road order may touch but never cover the same span. Pure. */
export function validRoad(surface:RoadPiece[]|undefined,last:number) {
  if (surface===undefined) return true;
  if (!Array.isArray(surface) || !surface.length) return false;
  let end=0;
  try {
    for (const part of surface) {
      if (!Number.isInteger(part.from) || part.from<end || part.to>last) return false;
      readRoad(part);
      end=part.to;
    }
  } catch { return false; }
  return true;
}
