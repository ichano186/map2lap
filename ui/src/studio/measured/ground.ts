import type {footprint} from "../footprint";
import {longer} from "../sculpt/finer";
import {placeOf,TILE,type Relief} from "../sculpt/relief";
import {faceEdges,splitFace,type Face} from "../surfaceClip";
import {splitPatterns} from "../terrainCliffs";
import {edgeField,link,type Edge,type Field,type GroundPoint} from "../terrainField";
import {readTile,type HeightMap,type HeightTile} from "./map";
import {heightTriangles} from "./triangles";
import {wallSlices} from "./wall";

interface Bed {
  coords:number[];edgeHeight:number[];distances:number[];indices:number[];bed:number;
}

// The compressed tiles are immutable. Subsequent strokes on the same drawing use the
// decoded base, including after a switch back from a generated landscape.
const decoded=new WeakMap<HeightMap,HeightTile[]>();
function samples(map:HeightMap) {
  let tiles=decoded.get(map);
  if (!tiles) { tiles=map.tiles.map(readTile); decoded.set(map,tiles); }
  return tiles;
}

/** Storage for a tile set with a small, unknown number of additional road and brush cuts. */
function mesh(tiles:HeightTile[],bed:Bed,reserve:number) {
  const capacity=tiles.reduce((n,t)=>n+t.values.length+t.edges.length/3,bed.distances.length+reserve);
  const faces=tiles.reduce((n,t)=>n+2*t.faces.length+t.triangles.length/3,bed.indices.length/3+2*reserve);
  let coords=new Float64Array(2*capacity),distances=new Float32Array(capacity),edgeHeight=new Float32Array(capacity);
  let triangles=new Uint32Array(3*faces),grip=new Uint8Array(faces);
  const bounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
  const tileEnds=new Uint32Array(tiles.length);
  let n=0,f=0;
  const point=(x:number,z:number,h:number,d:number)=>{
    if (n===distances.length) {
      const size=n+Math.max(1,n>>1);
      coords=longer(coords,2*size); distances=longer(distances,size); edgeHeight=longer(edgeHeight,size);
    }
    bounds.x0=Math.min(bounds.x0,x); bounds.z0=Math.min(bounds.z0,z);
    bounds.x1=Math.max(bounds.x1,x); bounds.z1=Math.max(bounds.z1,z);
    coords[2*n]=x; coords[2*n+1]=z; edgeHeight[n]=h; distances[n]=d;
    return n++;
  };
  const triangle=(a:number,b:number,c:number,g:number)=>{
    if (f===grip.length) {
      const size=f+Math.max(1,f>>1);
      triangles=longer(triangles,3*size); grip=longer(grip,size);
    }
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
  return {point,triangle,finish,end:(i:number)=>{ tileEnds[i]=3*f; }};
}

/** Only subdivide where a one-metre sculpt sample can affect the surface. The
 * decision is per edge, so neighbours on either side take the same midpoint. Pure. */
function refinement(sculpt:Relief) {
  const rows=new Map<number,Set<number>>();
  for (const key of Object.keys(sculpt.tiles)) {
    const [x,z]=placeOf(key);
    if (!rows.has(z/TILE)) rows.set(z/TILE,new Set());
    rows.get(z/TILE)!.add(x/TILE);
  }
  return (a:GroundPoint,b:GroundPoint)=>{
    if (Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))<=1) return false;
    for (let j=Math.floor((Math.min(a.z,b.z)-1)/TILE);j*TILE<=Math.max(a.z,b.z)+1;j++) {
      const row=rows.get(j);
      if (row) for (let i=Math.floor((Math.min(a.x,b.x)-1)/TILE);i*TILE<=Math.max(a.x,b.x)+1;i++) if (row.has(i)) return true;
    }
    return false;
  };
}

/** Native terrain sites from the measured base. Retain all original planes and tyre
 * surfaces. Only the current drawing's footprint removes ground from the map. Pure. */
export function measuredGround(map:HeightMap,bed:Bed,edges:Edge[],nearest:Field,sculpt?:Relief,limit?:ReturnType<typeof footprint>) {
  const tiles=samples(map),out=mesh(tiles,bed,edges.length*2),near=faceEdges(edges);
  const corners=limit?.corners.map(p=>({...p,h:0}));
  const ring=corners?.map((p,i)=>link(p,corners[(i+1)%corners.length]));
  const margin=ring && edgeField(ring),boundary=ring && faceEdges(ring);
  const refine=sculpt && refinement(sculpt);
  const half=(a:GroundPoint,b:GroundPoint)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2,h:(a.h+b.h)/2});
  const secondary=new Map<string,number>();
  const vertex=(p:GroundPoint,cut:boolean)=>{
    const key=p.x+","+p.z+","+p.h+(cut ? "c" : "");
    let k=secondary.get(key);
    if (k===undefined) {
      const {d,h}=nearest(p.x,p.z);
      // A cut already belongs to one particular edge. At a cliff the other bank
      // can be just as near in plan, several metres above this one.
      k=out.point(p.x,p.z,!cut && Math.abs(d)<1e-7 ? h : p.h,Math.max(0,d));
      secondary.set(key,k);
    }
    return k;
  };
  const emit=([a,b,c]:Face,g:number,cut=false)=>out.triangle(vertex(a,cut),vertex(b,cut),vertex(c,cut),g);
  function clipped([a,b,c]:Face,g:number) {
    // A bend and both intersections may share a line in plan but not in height.
    // Use the winding at the actual precision of the position buffer on both sides.
    const r=Math.fround,x=r(a.x),z=r(a.z);
    const turn=(r(b.z)-z)*(r(c.x)-x)-(r(b.x)-x)*(r(c.z)-z);
    if (turn<0) emit([a,c,b],g,true);
    else emit([a,b,c],g,true);
  }
  const inside=([a,b,c]:Face,field:Field)=>field((a.x+b.x+c.x)/3,(a.z+b.z+c.z)/3).d<0;
  function road(face:Face,g:number) {
    const nearby=near(face),parts=splitFace(face,nearby);
    if (parts) for (const part of parts.outside) clipped(part,g);
    else {
      const wall=nearby.length && wallSlices(face,nearby);
      if (wall) {
        for (const part of wall) if (!inside(part,nearest)) emit(part,g,true);
      } else if (!inside(face,nearest)) emit(face,g);
    }
  }
  function cut(face:Face,g:number) {
    if (refine) {
      const v=face.slice();
      let mask=0;
      for (let i=0;i<3;i++) {
        const a=face[i],b=face[(i+1)%3];
        if (refine(a,b)) { v[3+i]=half(a,b); mask|=1<<i; }
      }
      if (mask) {
        const t=splitPatterns[mask];
        for (let k=0;k<t.length;k+=3) cut([v[t[k]],v[t[k+1]],v[t[k+2]]],g);
        return;
      }
    }
    if (boundary && margin) {
      const parts=splitFace(face,boundary(face),true);
      if (parts) { for (const part of parts.inside) road(part,g); return; }
      if (!inside(face,margin)) return;
    }
    road(face,g);
  }
  for (const [j,tile] of tiles.entries()) {
    const {position:p,indices:t,grip}=heightTriangles(tile);
    const ix=new Uint32Array(p.length/3),distance=new Float32Array(ix.length).fill(NaN);
    const at=(i:number)=>({x:p[i*3],z:p[i*3+2],h:p[i*3+1]});
    const d=(i:number)=>Number.isNaN(distance[i]) ? distance[i]=nearest(p[i*3],p[i*3+2]).d : distance[i];
    const add=(i:number)=>ix[i] || (ix[i]=out.point(p[3*i],p[3*i+2],p[3*i+1],Math.max(0,d(i)))+1);
    for (let k=0;k<t.length;k+=3) {
      const a=t[k],b=t[k+1],c=t[k+2],g=grip[k/3],x=p[3*a],z=p[3*a+2];
      // The entire face is on one side if even its farthest point cannot reach the edge.
      const span=Math.max(Math.abs(p[3*b]-x)+Math.abs(p[3*b+2]-z),Math.abs(p[3*c]-x)+Math.abs(p[3*c+2]-z));
      const outer=margin ? margin(x,z).d : -Infinity;
      if (outer>span || d(a)<-span) continue;
      if (outer<-span && d(a)>span &&
          (!refine || !(refine(at(a),at(b)) || refine(at(b),at(c)) || refine(at(c),at(a))))) {
        out.triangle(add(a)-1,add(b)-1,add(c)-1,g);
      } else cut([at(a),at(b),at(c)],g);
    }
    out.end(j);
  }
  return out.finish();
}
