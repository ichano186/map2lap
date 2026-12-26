import {longer} from "../sculpt/finer";
import type {Bounds} from "../terrainField";
import type {HeightTile} from "./map";
import type {Bed,Piece} from "./reuse";

const empty=()=>({x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity});
function include(bounds:Bounds,part:Bounds) {
  bounds.x0=Math.min(bounds.x0,part.x0); bounds.x1=Math.max(bounds.x1,part.x1);
  bounds.z0=Math.min(bounds.z0,part.z0); bounds.z1=Math.max(bounds.z1,part.z1);
}
export interface Assembled {
  bounds:Bounds; tileEnds:Uint32Array; coords:Float64Array; edgeHeight:Float32Array; distances:Float32Array;
  base:Float32Array; triangles:Uint32Array; grip:Uint8Array; bedStart:number; rim:Uint32Array;
}

/** Storage for a tile set with a small, unknown number of additional road and brush cuts. */
export function mesh(tiles:HeightTile[],bed:Bed,reserve:number) {
  const capacity=tiles.reduce((n,t)=>n+t.values.length+t.edges.length/3,bed.distances.length+reserve);
  const faces=tiles.reduce((n,t)=>n+2*t.faces.length+t.triangles.length/3,bed.indices.length/3+2*reserve);
  let coords=new Float64Array(2*capacity),distances=new Float32Array(capacity),edgeHeight=new Float32Array(capacity);
  let triangles=new Uint32Array(3*faces),grip=new Uint8Array(faces);
  const bounds=empty();
  let local=bounds;
  const tileEnds=new Uint32Array(tiles.length);
  let n=0,f=0;
  function room(vertices:number,faces:number) {
    if (vertices>distances.length) {
      const size=Math.max(vertices,distances.length+(distances.length>>1));
      coords=longer(coords,2*size); distances=longer(distances,size); edgeHeight=longer(edgeHeight,size);
    }
    if (faces>grip.length) {
      const size=Math.max(faces,grip.length+(grip.length>>1));
      triangles=longer(triangles,3*size); grip=longer(grip,size);
    }
  }
  const point=(x:number,z:number,h:number,d:number)=>{
    if (n===distances.length) room(n+1,f);
    local.x0=Math.min(local.x0,x); local.z0=Math.min(local.z0,z);
    local.x1=Math.max(local.x1,x); local.z1=Math.max(local.z1,z);
    coords[2*n]=x; coords[2*n+1]=z; edgeHeight[n]=h; distances[n]=d;
    return n++;
  };
  const triangle=(a:number,b:number,c:number,g:number)=>{
    if (f===grip.length) room(n,f+1);
    triangles[3*f]=a; triangles[3*f+1]=b; triangles[3*f+2]=c; grip[f++]=g;
  };
  const copy=(i:number)=>point(bed.coords[2*i],bed.coords[2*i+1],bed.edgeHeight[i],bed.distances[i]);
  // The first points belong to the guide, pit, portals and verges. Their indices are
  // shared with the shells. Only the preview bed moves past the measured ground.
  for (let i=0;i<bed.bed;i++) copy(i);
  const finish=()=>{
    const offset=n-bed.bed, shift=(v:number)=>v>=bed.bed ? v+offset : v,bedStart=3*f;
    for (let i=bed.bed;i<bed.distances.length;i++) copy(i);
    const t=bed.indices;
    for (let i=0;i<t.length;i+=3) triangle(shift(t[i]),shift(t[i+1]),shift(t[i+2]),0);
    const heights=edgeHeight.subarray(0,n);
    return {bounds,tileEnds,coords:coords.subarray(0,2*n),distances:distances.subarray(0,n),edgeHeight:heights,base:heights,
      triangles:triangles.subarray(0,3*f),grip:grip.subarray(0,bedStart/3),bedStart,rim:new Uint32Array()};
  };
  function start(extent:Bounds,reach:number):Piece {
    local=empty();
    return {from:n,to:n,first:3*f,end:3*f,extent,reach,bounds:local};
  }
  function end(i:number,piece:Piece) {
    piece.to=n;
    tileEnds[i]=piece.end=3*f;
    include(bounds,piece.bounds);
    local=bounds;
  }
  /** Copy just the contiguous ranges from the preceding result. A new cut can move
   * their indices. Rebind the few shared vertices by name or recut this tile if
   * the preceding tile no longer provides exactly the same boundary. */
  function append(previous:Assembled,part:Piece,secondary:Map<string,number>,updated?:Float32Array) {
    const {from,to,first,end,added,shared}=part;
    if (added) for (const key of added.keys()) if (secondary.has(key)) return;
    if (shared) for (const key of shared.values()) if (!secondary.has(key)) return;
    const dn=n-from,length=to-from,count=(end-first)/3;
    room(n+length,f+count);
    const copy:Piece={...part,from:n,first:3*f};
    coords.set(previous.coords.subarray(2*from,2*to),2*n);
    // Clearance above a tunnel depends on the distance to the road as well
    // as on the mesh. Only retain the range identity if both are unchanged.
    if (updated) copy.bounds={...part.bounds};
    distances.set(updated ?? previous.distances.subarray(from,to),n);
    edgeHeight.set(previous.edgeHeight.subarray(from,to),n);
    grip.set(previous.grip.subarray(first/3,end/3),f);
    if (!dn && !shared) triangles.set(previous.triangles.subarray(first,end),3*f);
    else {
      const offset=3*f-first;
      for (let k=first;k<end;k++) {
        const old=previous.triangles[k];
        triangles[k+offset]=old>=from ? old+dn : secondary.get(shared!.get(old)!)!;
      }
    }
    if (shared) {
      copy.shared=new Map();
      for (const key of shared.values()) copy.shared.set(secondary.get(key)!,key);
    }
    if (added) {
      if (dn) copy.added=new Map();
      for (const [key,index] of added) {
        secondary.set(key,index+dn);
        if (dn) copy.added!.set(key,index+dn);
      }
    }
    n+=length;
    f+=count;
    return copy;
  }
  // Clip against the same Float32 contact points the preview and export see.
  const at=(i:number)=>({x:Math.fround(coords[2*i]),z:Math.fround(coords[2*i+1]),h:edgeHeight[i]});
  return {point,triangle,finish,start,end,append,at};
}
