import {terrainSampler} from "../scenery";
import type {Area} from "../brush/area";
import type {footprint} from "../footprint";
import {placeOf,TILE,type Relief} from "../sculpt/relief";
import {faceEdges,splitFace,upward,type Face} from "../surfaceClip";
import {splitPatterns} from "../terrainCliffs";
import {distanceTo,edgeField,link,type Edge,type Field,type GroundPoint} from "../terrainField";
import {readTile,type HeightMap,type HeightTile} from "./map";
import {paintCuts,paintEdges} from "./outlines";
import {heightTriangles} from "./triangles";
import {wallSlices} from "./wall";
import {extent,reach,reuse,updateDistances,type Bed,type Inputs,type Piece} from "./reuse";
import {mesh,type Assembled} from "./tileMesh";

// The compressed tiles are immutable. Subsequent strokes on the same drawing use the
// decoded base, including after a switch back from a generated landscape.
const decoded=new WeakMap<HeightMap,HeightTile[]>();
function samples(map:HeightMap) {
  let tiles=decoded.get(map);
  if (!tiles) { tiles=map.tiles.map(readTile); decoded.set(map,tiles); }
  return tiles;
}

type HeightAt=(x:number,z:number)=>number|null;
const cover=new WeakMap<HeightMap,HeightAt>();
/** Sample the unchanged surface before cutting any tunnel mouths. Only tiles
 * that contain a tunnel need a triangle index. A stroke never changes the survey. Pure. */
export function surveyedHeight(map:HeightMap):HeightAt {
  const prior=cover.get(map);
  if (prior) return prior;
  const tiles=samples(map).map(tile=>{
    const {x0,x1,z0,z1}=extent(tile);
    let at:HeightAt|undefined;
    return (x:number,z:number)=>{
      if (x<x0 || x>x1 || z<z0 || z>z1) return null;
      if (!at) {
        const {position,indices}=heightTriangles(tile);
        at=terrainSampler({positions:position,triangles:indices});
      }
      return at(x,z);
    };
  });
  const sample=(x:number,z:number)=>{
    for (const tile of tiles) {
      const h=tile(x,z);
      if (h!==null) return h;
    }
    return null;
  };
  cover.set(map,sample);
  return sample;
}

interface History {input:Inputs; data:Assembled & {pieces:Piece[]}}
const cache=new WeakMap<HeightMap,History>();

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
export function measuredGround(map:HeightMap,bed:Bed,edges:Edge[],nearest:Field,sculpt?:Relief,limit?:ReturnType<typeof footprint>,paint?:Area[],covers:Face[]=[]) {
  const previous=cache.get(map),outlines=paintEdges(paint);
  const {input,all,keep,roads}=reuse(previous?.input,bed,edges,nearest,sculpt,limit,outlines);
  if (previous && all) return previous.data;
  const tiles=samples(map),out=mesh(tiles,bed,edges.length*2),near=faceEdges(edges);
  const roadDistance=distanceTo(nearest);
  const pieces:Piece[]=[];
  // The cut removes the driving floor, or a gap left by an earlier portal.
  // Fill that space with ordinary soil belonging to the neighbouring tile.
  const remaining=new Set(covers);
  let piece:Piece;
  const corners=limit?.corners.map(p=>({...p,h:0}));
  const ring=corners?.map((p,i)=>link(p,corners[(i+1)%corners.length]));
  const margin=ring && edgeField(ring),boundary=ring && faceEdges(ring);
  const refine=sculpt && refinement(sculpt);
  const half=(a:GroundPoint,b:GroundPoint)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2,h:(a.h+b.h)/2});
  const secondary=new Map<string,number>();
  const vertex=(p:GroundPoint,cut:boolean|"cover")=>{
    const key=p.x+","+p.z+","+p.h+(cut ? "c" : "");
    let k=secondary.get(key);
    if (k===undefined) {
      const {d,h}=nearest(p.x,p.z);
      // A cut already belongs to one particular edge. At a cliff the other bank
      // can be just as near in plan, several metres above this one.
      k=out.point(p.x,p.z,!cut && Math.abs(d)<1e-7 ? h : p.h,cut==="cover" ? Math.abs(d) : Math.max(0,d));
      secondary.set(key,k);
      (piece.added ??= new Map()).set(key,k);
    } else if (k<piece.from) (piece.shared ??= new Map()).set(k,key);
    return k;
  };
  const paintAt=outlines.length ? paintCuts(outlines,out,vertex) : undefined;
  let triangle=out.triangle;
  const emit=([a,b,c]:Face,g:number,cut:boolean|"cover"=false)=>triangle(vertex(a,cut),vertex(b,cut),vertex(c,cut),g);
  const inside=([a,b,c]:Face,field:Field)=>field((a.x+b.x+c.x)/3,(a.z+b.z+c.z)/3).d<0;
  function road(face:Face,g:number) {
    const nearby=near(face),parts=splitFace(face,nearby);
    if (parts) for (const part of parts.outside) emit(upward(part),g,true);
    else {
      const wall=nearby.length && wallSlices(face,nearby);
      if (wall) {
        for (const part of wall) if (!inside(part,nearest)) emit(part,g,true);
      } else if (!inside(face,nearest)) emit(face,g);
    }
  }
  function cut(face:Face,g:number,cover=false) {
    if (refine) {
      const v=face.slice();
      let mask=0;
      for (let i=0;i<3;i++) {
        const a=face[i],b=face[(i+1)%3];
        if (refine(a,b)) { v[3+i]=half(a,b); mask|=1<<i; }
      }
      if (mask) {
        const t=splitPatterns[mask];
        for (let k=0;k<t.length;k+=3) cut([v[t[k]],v[t[k+1]],v[t[k+2]]],g,cover);
        return;
      }
    }
    if (cover) {
      // The surface over a cut has the same brush samples as the rest of the
      // ground. Here their distance is inward from the surrounding banks.
      emit(upward(face),g,"cover");
      return;
    }
    if (boundary && margin) {
      const parts=splitFace(face,boundary(face),true);
      if (parts) { for (const part of parts.inside) road(part,g); return; }
      if (!inside(face,margin)) return;
    }
    road(face,g);
  }
  for (const [j,tile] of tiles.entries()) {
    const last=previous?.data.pieces[j];
    const box=last?.extent ?? extent(tile),cover:Face[]=[];
    for (const face of remaining) {
      const [a,b,c]=face,x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3;
      if (x>=box.x0 && x<=box.x1 && z>=box.z0 && z<=box.z1) {
        cover.push(face);
        remaining.delete(face);
      }
    }
    if (previous && last) {
      const unchanged=keep(last);
      const updated=!unchanged && !paintAt && !margin && !sculpt
        ? updateDistances(last,previous.data.coords,previous.data.distances,roads,roadDistance) : undefined;
      const copy=(unchanged || updated) && out.append(previous.data,last,secondary,updated);
      if (copy) {
        if (updated) copy.reach=reach(last.extent,nearest);
        pieces.push(copy);
        out.end(j,copy);
        continue;
      }
    }
    piece=out.start(box,reach(box,nearest));
    if (paintAt) triangle=paintAt(box);
    let longest=triangle===out.triangle ? 0 : Infinity;
    const {position:p,indices:t,grip}=heightTriangles(tile);
    const ix=new Uint32Array(p.length/3),distance=new Float32Array(ix.length).fill(NaN);
    const at=(i:number)=>({x:p[i*3],z:p[i*3+2],h:p[i*3+1]});
    const d=(i:number)=>Number.isNaN(distance[i]) ? distance[i]=roadDistance(p[i*3],p[i*3+2]) : distance[i];
    const add=(i:number)=>ix[i] || (ix[i]=out.point(p[3*i],p[3*i+2],p[3*i+1],Math.max(0,d(i)))+1);
    for (let k=0;k<t.length;k+=3) {
      const a=t[k],b=t[k+1],c=t[k+2],g=grip[k/3],x=p[3*a],z=p[3*a+2];
      // The entire face is on one side if even its farthest point cannot reach the edge.
      const span=Math.max(Math.abs(p[3*b]-x)+Math.abs(p[3*b+2]-z),Math.abs(p[3*c]-x)+Math.abs(p[3*c+2]-z));
      const outer=margin ? margin(x,z).d : -Infinity;
      if (outer>span || d(a)<-span) { longest=Infinity; continue; }
      if (outer<-span && d(a)>span &&
          (!refine || !(refine(at(a),at(b)) || refine(at(b),at(c)) || refine(at(c),at(a))))) {
        longest=Math.max(longest,span);
        triangle(add(a)-1,add(b)-1,add(c)-1,g);
      } else {
        longest=Infinity;
        cut([at(a),at(b),at(c)],g);
      }
    }
    for (const face of cover) cut(face,0,true);
    if (!cover.length && longest<Infinity) piece.span=longest;
    out.end(j,piece);
    pieces.push(piece);
  }
  const data={...out.finish(),pieces};
  cache.set(map,{input,data});
  return data;
}
