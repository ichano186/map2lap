import {GRIP} from "./map";
import {pack,unpack} from "./packet";

/** The surface between two numbered rows. A band can have several pieces after a join.
 * Unmeasured stretches between pieces use the road's ordinary banked plane. */
export interface RoadPiece {from:number; to:number; data:string}

/** Triples of fractional row relative to the piece, share across the road (left = 0),
 * and height above the banked plane. Keep doubles until the mesh is written: rounding
 * the row of a near-vertical facet can move a wheel contact by metres. */
export interface RoadFacets {vertices:Float64Array; indices:Uint32Array; grip:Uint8Array}
const HEADER=16,VERSION=1;
// One piece covers a kilometre of road. Eight MiB allows over 200,000 vertices
// and their triangles while bounding allocations on malformed blueprints.
const MAX_BYTES=8*1024*1024;
const invalid=()=>new Error("Choose a valid Track Studio road surface.");
const known=new WeakMap<RoadPiece,{data:string;span:number;facets:RoadFacets}>();

function check(span:number,{vertices:v,indices:t,grip}:RoadFacets) {
  if (!Number.isInteger(span) || span<1 || !v.length || v.length%3 || !grip.length || t.length!==3*grip.length) throw invalid();
  for (let i=0;i<v.length;i+=3) {
    if (!(v[i]>=0 && v[i]<=span && v[i+1]>=0 && v[i+1]<=1 && Math.abs(v[i+2])<=1e7)) throw invalid();
  }
  for (const i of t) if (i>=v.length/3) throw invalid();
  for (const g of grip) if (g>=GRIP.length) throw invalid();
}

/** Write the geometry of one stretch. The header stores version, row span and vertex and face counts. Pure. */
export function packRoad(from:number,to:number,facets:RoadFacets):RoadPiece {
  const {vertices,indices,grip}=facets,n=vertices.length/3,T=n<=65536 ? Uint16Array : Uint32Array;
  check(to-from,facets);
  const at=HEADER+vertices.byteLength,length=at+indices.length*T.BYTES_PER_ELEMENT+grip.length;
  if (length>MAX_BYTES) throw invalid();
  const raw=new Uint8Array(length);
  new Uint32Array(raw.buffer,0,4).set([VERSION,to-from,n,grip.length]);
  new Float64Array(raw.buffer,HEADER,vertices.length).set(vertices);
  new T(raw.buffer,at,indices.length).set(indices);
  raw.set(grip,length-grip.length);
  return {from,to,data:pack(raw)};
}

/** Decode and check each immutable piece once. Pure. */
export function readRoad(piece:RoadPiece):RoadFacets {
  const {data,from,to}=piece,span=to-from,old=known.get(piece);
  if (old && old.data===data && old.span===span) return old.facets;
  const raw=unpack(data,HEADER,MAX_BYTES,invalid),[version,rows,n,faces]=new Uint32Array(raw.buffer,0,4);
  const at=HEADER+n*24,T=n<=65536 ? Uint16Array : Uint32Array;
  if (version!==VERSION || rows!==span || at+faces*(3*T.BYTES_PER_ELEMENT+1)!==raw.length) throw invalid();
  const index=new T(raw.buffer,at,faces*3);
  const facets={vertices:new Float64Array(raw.buffer,HEADER,n*3),
    indices:index instanceof Uint32Array ? index : Uint32Array.from(index),grip:raw.subarray(raw.length-faces)};
  check(span,facets);
  known.set(piece,{data,span,facets});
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
