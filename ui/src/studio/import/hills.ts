import {reliefAt,smooth,type TerrainSettings} from "../landscape";
import {clamp} from "../curves";

/** A box on the plan: its x, then its z. */
export type Box=readonly [x0:number,x1:number,z0:number,z1:number];
/** Distances are measured on a raster of this many metres, coarser where the land is large. */
const CELL=4, MOST_CELLS=2e6;

/** Metres from every raster point to the nearest box, in steps along and across the cells. Pure. */
function distances(boxes:Iterable<Box>,left:number,back:number,w:number,h:number,cell:number) {
  const out=new Float32Array(w*h).fill(Infinity);
  for (const [x0,x1,z0,z1] of boxes) {
    const i0=Math.max(0,Math.floor((x0-left)/cell)), i1=Math.min(w-1,Math.ceil((x1-left)/cell)), j1=Math.min(h-1,Math.ceil((z1-back)/cell));
    for (let j=Math.max(0,Math.floor((z0-back)/cell));j<=j1;j++) if (i0<=i1) out.fill(0,j*w+i0,j*w+i1+1);
  }
  const straight=cell, across=cell*Math.SQRT2;
  const pass=(k:number,i:number,s:number)=>{
    let d=out[k];
    if (s<0 ? i>0 : i<w-1) d=Math.min(d,out[k+s]+straight);
    const row=k+s*w;
    if (row>=0 && row<out.length) {
      d=Math.min(d,out[row]+straight);
      if (i>0) d=Math.min(d,out[row-1]+across);
      if (i<w-1) d=Math.min(d,out[row+1]+across);
    }
    out[k]=d;
  };
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) pass(j*w+i,i,-1);
  for (let j=h-1;j>=0;j--) for (let i=w-1;i>=0;i--) pass(j*w+i,i,1);
  return out;
}

/** The landform that a drawing puts on finished land: how far the land rises or falls at a place. It lies within the set width of the road and
 * leaves alone what is built: the road, other roads, houses and water, with the set blend around them. Undefined for flat, which is the land
 * as it is. road, built: boxes over them. Pure. */
export function hillsOf(settings:TerrainSettings,road:readonly Box[],built:Iterable<Box>):((x:number,z:number)=>number)|undefined {
  const {form,relief,width,blend}=settings;
  if (form==="flat" || !relief || !road.length) return;
  let left=Infinity, right=-Infinity, back=Infinity, front=-Infinity;
  for (const [x0,x1,z0,z1] of road) { left=Math.min(left,x0); right=Math.max(right,x1); back=Math.min(back,z0); front=Math.max(front,z1); }
  left-=width; right+=width; back-=width; front+=width;
  const cell=Math.max(CELL,Math.sqrt((right-left)*(front-back)/MOST_CELLS)), w=Math.ceil((right-left)/cell)+1, h=Math.ceil((front-back)/cell)+1;
  const near=distances(road,left,back,w,h,cell), free=distances(built,left,back,w,h,cell);
  // Between two raster points a height is mixed from both, so the first cells beside anything built stay level.
  const share=near.map((d,k)=>smooth(clamp((Math.min(d,free[k])-2*cell)/blend,0,1))*smooth(clamp((width-d)/blend,0,1)));
  return (x,z)=>{
    const u=(x-left)/cell, v=(z-back)/cell, i=Math.floor(u), j=Math.floor(v);
    if (i<0 || j<0 || i>=w-1 || j>=h-1) return 0;
    const k=j*w+i, f=u-i, g=v-j, on=(share[k]*(1-f)+share[k+1]*f)*(1-g)+(share[k+w]*(1-f)+share[k+w+1]*f)*g;
    return on ? on*reliefAt(x,z,settings) : 0;
  };
}
