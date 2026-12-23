import {finish,type Slices} from "./slices";
import type {Vec} from "../curves";
import {STRIDE} from "./kn5Read";

export const FLOATS=STRIDE/4;
/** A KN5 counts vertices in 16 bits, and on a mesh with more triangles than that AC loses the contact of the wheels. */
export const MOST=65535;
export const GROUND=/^\d*(ROAD|GRASS|GRAVEL)_ground/;
/** A mesh as far as the cutting of ground looks at it. */
export interface Part {name:string; material:number; vertices:Float32Array; indices:Uint16Array}
/** New ground. like: the mesh that it takes its other settings from. */
export interface Cover extends Part {like:number}

/** The picture of a ground tile lies at the world's phase: this much of it per metre (UV_SCALE of track/groundmaterial.py), a tile is 256 m wide. */
const TILE=256;
export const PICTURE=.96875/TILE;
/** The name of the ground tile at a place, and as its material is called. Pure. */
export const tileAt=(x:number,z:number)=>"ground_"+Math.floor(x/TILE)+"_"+Math.floor(-z/TILE);
/** The materials of the ground tiles by that name. Pure. */
export const groundPictures=(materials:readonly string[])=>new Map(materials.flatMap((name,i)=>/^ground_-?\d+_-?\d+$/.test(name) ? [[name,i] as const] : []));

export type Corner=number[];
export type Quad=[Vec,Vec,Vec,Vec];

/** Buckets of a square raster over the plan. */
export class Raster<T> {
  private readonly cells=new Map<number,T[]>();
  constructor(private readonly size:number) {}
  add(item:T,x0:number,x1:number,z0:number,z1:number) {
    const c=this.size, i1=Math.floor(x1/c), j0=Math.floor(z0/c), j1=Math.floor(z1/c);
    for (let i=Math.floor(x0/c);i<=i1;i++) for (let j=j0;j<=j1;j++) {
      const key=(i+32768)*65536+j+32768, has=this.cells.get(key);
      if (has) has.push(item); else this.cells.set(key,[item]);
    }
  }
  /** What was added where a point lies. */
  under(x:number,z:number):readonly T[] { return this.cells.get((Math.floor(x/this.size)+32768)*65536+Math.floor(z/this.size)+32768) ?? []; }
  at(x0:number,x1=x0,z0=0,z1=z0):Iterable<T> {
    const c=this.size, i0=Math.floor(x0/c), i1=Math.floor(x1/c), j0=Math.floor(z0/c), j1=Math.floor(z1/c);
    if (i0===i1 && j0===j1) return this.under(x0,z0);
    const out=new Set<T>();
    for (let i=i0;i<=i1;i++) for (let j=j0;j<=j1;j++) for (const item of this.cells.get((i+32768)*65536+j+32768) ?? []) out.add(item);
    return out;
  }
  touches(x0:number,x1:number,z0:number,z1:number) {
    const c=this.size, i0=Math.floor(x0/c), i1=Math.floor(x1/c), j0=Math.floor(z0/c), j1=Math.floor(z1/c);
    // A box around half the track has far more cells than were ever filled.
    if ((i1-i0+1)*(j1-j0+1)>this.cells.size) {
      for (const key of this.cells.keys()) { const i=Math.floor(key/65536)-32768, j=key%65536-32768; if (i>=i0 && i<=i1 && j>=j0 && j<=j1) return true; }
      return false;
    }
    for (let i=i0;i<=i1;i++) for (let j=j0;j<=j1;j++) if (this.cells.has((i+32768)*65536+j+32768)) return true;
    return false;
  }
}

export const boxOf=(points:readonly {x:number; y:number}[]):[number,number,number,number]=>
  [Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x)),Math.min(...points.map(p=>p.y)),Math.max(...points.map(p=>p.y))];
const cross=(a:Vec,b:Vec,x:number,y:number)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
/** The quad running round so that its inside is left of every side, or null where it is folded or empty. */
export function upright(q:Quad):Quad|null {
  const turns=q.map((p,i)=>cross(p,q[(i+1)%4],q[(i+2)%4].x,q[(i+2)%4].y));
  if (turns.every(t=>t>=-1e-9) && turns.some(t=>t>1e-6)) return q;
  if (turns.every(t=>t<=1e-9) && turns.some(t=>t<-1e-6)) return [q[3],q[2],q[1],q[0]];
  return null;
}
/** The areas between two neighbouring rows of road, from their left and right ends. Where the inner edge of a sharp bend folds back, the
 * rows cross each other. The asphalt is a triangle on either side of that place then. Pure. */
export function plates(l:Vec,r:Vec,q:Vec,m:Vec):Quad[] {
  const whole=upright([l,r,m,q]);
  if (whole) return [whole];
  const [a,b,c,d]=[cross(l,r,q.x,q.y),cross(l,r,m.x,m.y),cross(q,m,l.x,l.y),cross(q,m,r.x,r.y)], t=a/(a-b);
  const triangles:Quad[]=a*b<0 && c*d<0 ? (x=>[[l,q,x,x],[r,m,x,x]] as Quad[])({x:q.x+t*(m.x-q.x),y:q.y+t*(m.y-q.y)}) : [[l,r,q,q],[r,m,q,q]];
  return triangles.map(upright).filter(p=>p!==null);
}
export const inside=(q:Quad,x:number,y:number)=>q.every((p,i)=>cross(p,q[(i+1)%4],x,y)>=0);

/** Divide a polygon at the line a to b: what lies left of it, and the rest. Every value of a corner is carried along the edge. */
function split(polygon:Corner[],a:Vec,b:Vec):[Corner[],Corner[]] {
  const d=Math.hypot(b.x-a.x,b.y-a.y) || 1, side=polygon.map(p=>{ const v=cross(a,b,p[0],p[2])/d; return Math.abs(v)<1e-4 ? 0 : v; });
  if (side.every(v=>v>=0)) return [polygon,[]];
  if (side.every(v=>v<=0)) return [[],polygon];
  const left:Corner[]=[], right:Corner[]=[];
  polygon.forEach((p,i)=>{
    const j=(i+1)%polygon.length, q=polygon[j], v=side[i], w=side[j];
    if (v>=0) left.push(p);
    if (v<=0) right.push(p);
    if (v*w<0) { const t=v/(v-w), m=p.map((n,k)=>n+(q[k]-n)*t); left.push(m); right.push(m); }
  });
  return [left,right];
}
/** The part of a polygon inside a quad, and the pieces around it. */
export function carve(polygon:Corner[],quad:Quad):[Corner[],Corner[][]] {
  const rest:Corner[][]=[];
  let now=polygon;
  for (let i=0;i<4 && now.length;i++) {
    const [left,right]=split(now,quad[i],quad[(i+1)%4]);
    if (right.length>2) rest.push(right);
    now=left;
  }
  return now.length>2 ? [now,rest] : [[],[polygon]];
}

const bounds=new WeakMap<Float32Array,[number,number,number,number]>();
/** The numbers of a mesh's triangles near a raster's cells, those left empty by a cut not among them. A tile far away costs one look. Pure. */
export function facesNear({vertices:v,indices}:Part,near:Pick<Raster<unknown>,"touches">) {
  const out:number[]=[];
  let whole=bounds.get(v);
  if (!whole) {
    whole=[Infinity,-Infinity,Infinity,-Infinity];
    for (let i=0;i<v.length;i+=FLOATS) {
      whole[0]=Math.min(whole[0],v[i]); whole[1]=Math.max(whole[1],v[i]); whole[2]=Math.min(whole[2],v[i+2]); whole[3]=Math.max(whole[3],v[i+2]);
    }
    bounds.set(v,whole);
  }
  if (!v.length || !near.touches(...whole)) return out;
  for (let k=0;k<indices.length;k+=3) {
    if (indices[k]===indices[k+1]) continue;
    const a=indices[k]*FLOATS, b=indices[k+1]*FLOATS, c=indices[k+2]*FLOATS;
    if (near.touches(Math.min(v[a],v[b],v[c]),Math.max(v[a],v[b],v[c]),Math.min(v[a+2],v[b+2],v[c+2]),Math.max(v[a+2],v[b+2],v[c+2]))) out.push(k/3);
  }
  return out;
}

/** Asks for the ground at a place: its height and mesh, the level nearest to a height if there are several. near: where it will be asked. Pure. */
export const groundOf=(parts:readonly Part[],near:Raster<true>)=>finish(readingGround(parts,near));
/** The same in slices. */
export function* readingGround(parts:readonly Part[],near:Raster<true>):Slices<(x:number,z:number,h:number)=>{mesh:number; y:number}|null> {
  // Triangles are small beside a road, and most questions are asked there.
  const land=new Raster<{mesh:number; v:Float32Array; a:number; b:number; c:number}>(2);
  for (const [mesh,part] of parts.entries()) {
    if (!GROUND.test(part.name)) continue;
    yield;
    for (const face of facesNear(part,near)) {
      const {vertices:v,indices}=part, a=indices[face*3]*FLOATS, b=indices[face*3+1]*FLOATS, c=indices[face*3+2]*FLOATS;
      land.add({mesh,v,a,b,c},Math.min(v[a],v[b],v[c]),Math.max(v[a],v[b],v[c]),Math.min(v[a+2],v[b+2],v[c+2]),Math.max(v[a+2],v[b+2],v[c+2]));
    }
  }
  return (x:number,z:number,h:number)=>{
    let best=Infinity, found:{mesh:number; y:number}|null=null;
    for (const {mesh,v,a,b,c} of land.under(x,z)) {
      const ax=v[a], az=v[a+2], bx=v[b]-ax, bz=v[b+2]-az, cx=v[c]-ax, cz=v[c+2]-az, area=bx*cz-cx*bz;
      if (Math.abs(area)<1e-9) continue;
      const s=((x-ax)*cz-cx*(z-az))/area, t=(bx*(z-az)-(x-ax)*bz)/area;
      if (s<-1e-4 || t<-1e-4 || s+t>1.0002) continue;
      const y=v[a+1]+s*(v[b+1]-v[a+1])+t*(v[c+1]-v[a+1]), gap=Math.abs(y-h);
      if (gap<best) { best=gap; found={mesh,y}; }
    }
    return found;
  };
}

/** Collects polygons of new ground and makes meshes of them, at most 65535 vertices and triangles each. */
export class Pieces {
  private readonly groups=new Map<string,{name:string; material:number; like:number; polygons:Corner[][]}>();
  lay(name:string,material:number,like:number,polygon:Corner[]) {
    const key=name+"/"+material;
    if (!this.groups.has(key)) this.groups.set(key,{name,material,like,polygons:[]});
    this.groups.get(key)!.polygons.push(polygon);
  }
  meshes(ending:string) { return finish(this.joining(ending)); }
  /** The same in slices. */
  *joining(ending:string):Slices<Cover[]> {
    const seen=new Set<string>();
    const covers:Cover[]=[];
    for (const {name,material,like,polygons} of this.groups.values()) {
      let corners:number[]=[], indices:number[]=[], known=new Map<number,number[]>();
      const close=()=>{
        if (!indices.length) return;
        let k=0, title=name+ending;
        while (seen.has(title)) title=name+ending+ ++k;
        seen.add(title);
        covers.push({name:title,material,like,vertices:new Float32Array(corners),indices:new Uint16Array(indices)});
        corners=[]; indices=[]; known=new Map();
      };
      for (const polygon of polygons) {
        yield;
        if (corners.length/FLOATS+polygon.length>MOST || indices.length/3+polygon.length>MOST) close();
        const ids=polygon.map(c=>{
          let key=0;
          for (const n of c) key=Math.imul(key^Math.round(n*1e4),0x01000193);
          const same=known.get(key), has=same?.find(id=>c.every((n,k)=>Math.round(n*1e4)===Math.round(corners[id*FLOATS+k]*1e4)));
          if (has!==undefined) return has;
          const id=corners.length/FLOATS;
          for (const n of c) corners.push(n);
          if (same) same.push(id); else known.set(key,[id]);
          return id;
        });
        for (let i=2;i<ids.length;i++) if (ids[0]!==ids[i-1] && ids[i-1]!==ids[i] && ids[0]!==ids[i]) indices.push(ids[0],ids[i-1],ids[i]);
      }
      close();
    }
    return covers;
  }
}
