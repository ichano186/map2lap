import {pack,unpack} from "../measured/packet";
import type {Raster} from "./strokes";

/** Ground colour follows the visible outline, independently of tyre grip. Rows of a 256 m square
 * store covered horizontal intervals [a,b) in the source image's own pixels, west to east. */
const TILE=256,VERSION=1,HEADER=8;
interface Tile {x:number; z:number; size:number; rows:Uint32Array; edges:Uint16Array}
const invalid=()=>new Error("Invalid paving mask");
const key=(x:number,z:number)=>x*2**21+z;
const checked=new WeakMap<readonly string[],Map<number,Tile>>();

/** Convert a square opacity image at the given world origin to blueprint ground paint. Pure. */
export function encodePaving(x:number,z:number,size:number,alpha:Uint8Array) {
  if (alpha.length!==size*size) throw invalid();
  const words:number[]=[];
  let any=false;
  for (let j=0;j<size;j++) {
    const from=words.push(0);
    let active=false;
    for (let i=0,k=j*size;i<size;i++,k++) {
      if ((alpha[k]>=128)===active) continue;
      active=!active;
      words.push(i);
    }
    if (active) words.push(size);
    words[from-1]=words.length-from;
    if (words.length>from) any=true;
  }
  if (!any) return;
  const raw=new Uint16Array(HEADER+words.length);
  new Int32Array(raw.buffer,0,4).set([VERSION,x,z,size]);
  raw.set(words,HEADER);
  return pack(new Uint8Array(raw.buffer));
}

function decode(paving:readonly string[]) {
  const cached=checked.get(paving);
  if (cached) return cached;
  const tiles=new Map<number,Tile>();
  let bytes=0;
  // Keep the 1 m preview texture below 128 MiB even on externally edited blueprints.
  if (!Array.isArray(paving) || paving.length>2000) throw invalid();
  for (const text of paving) {
    const raw=unpack(text,HEADER*2,8*1024*1024,invalid);
    bytes+=raw.length;
    if (bytes>128*1024*1024) throw invalid();
    const [version,x,z,size]=new Int32Array(raw.buffer,0,4);
    if (version!==VERSION || x%TILE || z%TILE || Math.abs(x)>2**26 || Math.abs(z)>2**26 ||
        size<1 || size>8192 || tiles.has(key(x,z))) throw invalid();
    const edges=new Uint16Array(raw.buffer),rows=new Uint32Array(size+1);
    let at=HEADER;
    for (let j=0;j<size;j++) {
      const count=edges[at++];
      if (count%2 || at+count>edges.length) throw invalid();
      rows[j]=at;
      for (let a=-1,end=at+count;at<end;at++) {
        if (edges[at]<=a || edges[at]>size) throw invalid();
        a=edges[at];
      }
    }
    if (at!==edges.length) throw invalid();
    rows[size]=at+1;
    tiles.set(key(x,z),{x,z,size,edges,rows});
  }
  checked.set(paving,tiles);
  return tiles;
}

export function validPaving(paving:readonly string[]) {
  try {decode(paving);return true;} catch {return false;}
}

/** Look up the base colour at a world position, before user brush strokes. Pure. */
export function pavingAt(paving:readonly string[]) {
  const tiles=decode(paving);
  return (x:number,z:number)=>{
    const tile=tiles.get(key(Math.floor(x/TILE)*TILE,Math.floor(z/TILE)*TILE));
    if (!tile) return 0;
    const {size,rows,edges}=tile, j=Math.floor((z-tile.z)*size/TILE),u=(x-tile.x)*size/TILE;
    let a=rows[j],b=rows[j+1]-1;
    while (a<b) {
      const k=(a+b)>>>1;
      if (edges[k]<=u) a=k+1;
      else b=k;
    }
    return (a-rows[j])&1;
  };
}

/** One R8 layer per nonempty tile. The 1-based index is in row-major world order. The first
 * and last texels are a gutter around both endpoints of the included 256 m square. */
export interface PavingAtlas {
  index:Uint16Array; left:number; top:number; across:number; down:number; size:number; tiles:Uint8Array;
}
const atlases=new WeakMap<readonly string[],PavingAtlas>();
const SCALE=96, REACH=128/SCALE;

/** Squared distance to filled and unfilled runs, including the neighbours' runs across each seam. */
function distanceLayer(source:Map<number,Tile>,tile:Tile,target:Uint8Array,size:number,inside:Float32Array,outside:Float32Array) {
  const step=TILE/(size-3);
  function rect(dst:Float32Array,x0:number,z0:number,x1:number,z1:number) {
    const l=Math.max(0,Math.ceil((x0-REACH)/step)+1),r=Math.min(size-1,Math.floor((x1+REACH)/step)+1);
    if (r<l) return;
    const a=Math.max(0,Math.ceil((z0-REACH)/step)+1),b=Math.min(size-1,Math.floor((z1+REACH)/step)+1);
    for (let j=a;j<=b;j++) {
      const z=step*(j-1),dz=Math.max(0,z-z1,z0-z);
      for (let i=l,k=j*size+l;i<=r;i++,k++) {
        const x=step*(i-1),dx=Math.max(0,x-x1,x0-x),d=dz*dz+dx*dx;
        if (dst[k]>d) dst[k]=d;
      }
    }
  }
  inside.fill(REACH**2);
  outside.fill(REACH**2);
  for (let dz=-TILE;dz<=TILE;dz+=TILE) for (let dx=-TILE;dx<=TILE;dx+=TILE) {
    const part=source.get(key(tile.x+dx,tile.z+dz));
    if (!part) {
      rect(outside,dx,dz,dx+TILE,dz+TILE);
      continue;
    }
    const {rows,edges}=part,pixel=TILE/part.size;
    const first=Math.max(0,Math.floor((-step-REACH-dz)/pixel)),last=Math.min(part.size,Math.ceil((TILE+step+REACH-dz)/pixel));
    for (let j=first;j<last;j++) {
      const z=dz+pixel*j;
      if (rows[j]+1===rows[j+1]) {
        while (j+1<last && rows[j+1]+1===rows[j+2]) j++;
        rect(outside,dx,z,dx+TILE,dz+pixel*(j+1));
        continue;
      }
      let prev=dx;
      for (let k=rows[j];k<rows[j+1]-1;k+=2) {
        const x0=dx+pixel*edges[k],x1=dx+pixel*edges[k+1];
        if (x0>prev) rect(outside,prev,z,x0,z+pixel);
        rect(inside,x0,z,x1,z+pixel);
        prev=x1;
      }
      if (prev<dx+TILE) rect(outside,prev,z,dx+TILE,z+pixel);
    }
  }
  for (let k=0;k<target.length;k++) {
    const value=128+SCALE*(Math.sqrt(outside[k])-Math.sqrt(inside[k]));
    target[k]=Math.max(0,Math.min(255,Math.round(value)));
  }
}

/** The signed distance interpolates sub-metre edges, even where an opacity mask would alias. Pure. */
export function pavingAtlas(paving:readonly string[]):PavingAtlas|undefined {
  if (!paving.length) return;
  const cached=atlases.get(paving);
  if (cached?.tiles.length && cached.index.length) return cached;
  const source=decode(paving),list=[...source.values()];
  const x=list.map(t=>t.x),z=list.map(t=>t.z),left=Math.min(...x),top=Math.min(...z);
  const across=1+(Math.max(...x)-left)/TILE,down=1+(Math.max(...z)-top)/TILE;
  if (across*down>1024*1024) throw invalid();
  // Sample small areas twice as finely within a 16 MiB texture budget.
  const size=source.size*515**2<=16*1024*1024 ? 515 : 259,layer=size*size;
  const tiles=new Uint8Array(layer*source.size),index=new Uint16Array(across*down);
  const inside=new Float32Array(layer),outside=new Float32Array(layer);
  list.forEach((tile,n)=>{
    index[((tile.z-top)*across+tile.x-left)/TILE]=1+n;
    distanceLayer(source,tile,tiles.subarray(n*layer,(n+1)*layer),size,inside,outside);
  });
  const atlas={index,left,top,across,down,size,tiles};
  atlases.set(paving,atlas);
  return atlas;
}

/** Call mark for the brush cells under the original coverage. A cell can be touched by several spans. */
export function pavingCells(paving:readonly string[],step:number,mark:(i:number,j:number)=>void) {
  for (const {x,z,size,rows,edges} of decode(paving).values()) {
    const pixel=TILE/size;
    for (let j=0;j<size;j++) for (let e=rows[j];e<rows[j+1]-1;e+=2) {
      const a=Math.floor((x+pixel*edges[e])/step),b=Math.ceil((x+pixel*edges[e+1])/step);
      const m=Math.ceil((z+pixel*(j+1))/step);
      for (let l=Math.floor((z+pixel*j)/step);l<m;l++) for (let k=a;k<b;k++) mark(k,l);
    }
  }
}

/** The covered fraction of each export pixel. Area-filter the source spans directly, so the
 * AC paint mask keeps sub-metre edges and thin streets independently of the preview scale. Pure. */
export function pavingPixels(paving:readonly string[],{x,z,w,h,dx,dz}:Raster) {
  const source=decode(paving),x1=x+w*dx,z1=z+h*dz;
  let shares:Float32Array|undefined;
  for (let top=Math.floor(z/TILE)*TILE;top<z1;top+=TILE) for (let left=Math.floor(x/TILE)*TILE;left<x1;left+=TILE) {
    const tile=source.get(key(left,top));
    if (!tile) continue;
    const {size,rows,edges}=tile,pixel=TILE/size;
    const first=Math.max(0,Math.floor((z-top)/pixel)),last=Math.min(size,Math.ceil((z1-top)/pixel));
    for (let j=first;j<last;j++) {
      const a=Math.max(0,(top+pixel*j-z)/dz),b=Math.min(h,(top+pixel*(j+1)-z)/dz);
      for (let e=rows[j];e<rows[j+1]-1;e+=2) {
        const l=Math.max(0,(left+pixel*edges[e]-x)/dx),r=Math.min(w,(left+pixel*edges[e+1]-x)/dx);
        if (l>=r) continue;
        shares ??= new Float32Array(w*h);
        for (let row=Math.floor(a);row<b;row++) {
          const height=Math.min(row+1,b)-Math.max(row,a);
          for (let i=Math.floor(l);i<r;i++) shares[row*w+i]+=height*(Math.min(i+1,r)-Math.max(i,l));
        }
      }
    }
  }
  return shares;
}
