import {checkedTile,rememberTile,type ReliefTile} from "../sculpt/relief";
import type {Layout} from "../layout";
import type {HeightMap} from "./map";
import type {RoadFacets,RoadPiece} from "./road";

export const extents=new WeakMap<HeightMap,Float64Array>();
const roads=new WeakMap<RoadPiece,{data:string;paint?:string;span:number;facets:RoadFacets}>();

export function checkedRoad(piece:RoadPiece) {
  const old=roads.get(piece);
  if (old && old.data===piece.data && old.paint===piece.paint && old.span===piece.to-piece.from) return old.facets;
}

export function rememberRoad(piece:RoadPiece,facets:RoadFacets) {
  roads.set(piece,{data:piece.data,paint:piece.paint,span:piece.to-piece.from,facets});
}

interface Checks {extent?:Float64Array; roads:Map<RoadPiece,RoadFacets>; sculpt:Map<ReliefTile,string>}
export type Checked<T> = T & {checks:Checks};

/** Last message from a reader. Send the results of normal validation alongside the
 * drawing. Structured clone preserves the identity of each key in the same message.
 * Only the road needs its decoded faces on the page. Ground tiles stay packed. */
export function handoff<T extends {layout:Layout}>(result:T) {
  const {heightMap,nodes,sculpt}=result.layout, transfers=new Set<ArrayBuffer>();
  const checks:Checks={extent:heightMap && extents.get(heightMap),roads:new Map(),sculpt:new Map()};
  const take=(faces:RoadFacets)=>{
    // Grip and pictures share the vertex buffer. Small indices were widened into a second one.
    transfers.add(faces.vertices.buffer as ArrayBuffer);
    transfers.add(faces.indices.buffer as ArrayBuffer);
    if (faces.paint) take(faces.paint);
  };
  for (const {curve} of nodes) if (curve.kind==="band") {
    const {surface,trimmed}=curve;
    for (const pieces of [surface,trimmed?.start?.hidden?.surface,trimmed?.end?.hidden?.surface]) {
      for (const piece of pieces ?? []) {
        const faces=checkedRoad(piece);
        if (!faces) continue;
        checks.roads.set(piece,faces);
        roads.delete(piece);
        take(faces);
      }
    }
  }
  if (sculpt) for (const tile of Object.values(sculpt.tiles)) {
    transfers.add(tile.d.buffer as ArrayBuffer);
    transfers.add(tile.w.buffer as ArrayBuffer);
    const text=checkedTile(tile);
    if (text!==undefined) checks.sculpt.set(tile,text);
  }
  return {message:{...result,checks},transfer:[...transfers]};
}

/** Only for messages from our own workers. File fields are never read as checks. */
export function receive<T extends {layout:Layout}>({checks,...result}:Checked<T>) {
  if (checks.extent && result.layout.heightMap) extents.set(result.layout.heightMap,checks.extent);
  for (const [piece,faces] of checks.roads) rememberRoad(piece,faces);
  for (const [tile,text] of checks.sculpt) rememberTile(tile,text);
  return result;
}
