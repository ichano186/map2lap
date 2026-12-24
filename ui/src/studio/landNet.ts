import {footprint} from "./footprint";
import type {RoadGuide} from "./road";
import {edgeField,roadBoundary} from "./terrainField";

/** A square lattice over the plan: its corner, the metres between two lines and the number of points along x and z. */
export interface NetGrid {x0:number; z0:number; step:number; nx:number; nz:number}

/** About this many cells lie along the longer side. Enough to tell the hills, and still a net and no carpet from afar. */
const ALONG=76;

/** The net that stands in for the land while the worker makes it: known at once, from the road and the width of the land alone.
 * distance: metres to the road. level: a height that runs smoothly between the nearest stretches of road. cells: two triangles for
 * each cell on the land. Undefined without a road. Pure. */
export function landNet(surface:RoadGuide,width:number) {
  const {points,edges}=roadBoundary(surface);
  if (!edges.length) return;
  const {bounds:{x0:left,z0:near,x1:right,z1:far},inside}=footprint(points,width), field=edgeField(edges);
  const step=Math.max(4,Math.max(right-left,far-near)/ALONG), x0=Math.floor(left/step)*step, z0=Math.floor(near/step)*step;
  const nx=Math.ceil((right-x0)/step)+1, nz=Math.ceil((far-z0)/step)+1, grid:NetGrid={x0,z0,step,nx,nz};
  const stride=2*Math.ceil(points.length/2/160), marks=points.filter((_,i)=>i%stride===0);
  const distance=new Float32Array(nx*nz), level=new Float32Array(nx*nz), on=new Uint8Array(nx*nz);
  for (let i=0;i<nx*nz;i++) {
    const x=x0+i%nx*step, z=z0+Math.floor(i/nx)*step;
    distance[i]=Math.max(0,field(x,z).d);
    on[i]=Number(inside(x,z));
    let sum=0, share=0;
    for (const p of marks) {
      const w=1/((p.x-x)**2+(p.z-z)**2+step*step)**1.5;
      sum+=w*p.h;
      share+=w;
    }
    level[i]=sum/share;
  }
  const cells:number[]=[];
  for (let j=0;j<nz-1;j++) for (let i=0;i<nx-1;i++) {
    const a=j*nx+i, b=a+1, c=a+nx, d=c+1;
    if (on[a] && on[b] && on[c] && on[d]) cells.push(a,c,b,b,c,d);
  }
  return {grid,distance,level,cells:Uint32Array.from(cells)};
}
export type LandNet=NonNullable<ReturnType<typeof landNet>>;

/** Height of the finished land at every point of a net, NaN beside it. Goes through the triangles once, which is quicker than an index
 * for a few thousand points. Pure. */
export function netHeights({positions:p,triangles}:{positions:Float32Array; triangles:Uint32Array},{x0,z0,step,nx,nz}:NetGrid) {
  const heights=new Float32Array(nx*nz).fill(NaN);
  for (let t=0;t<triangles.length;t+=3) {
    const a=3*triangles[t], b=3*triangles[t+1], c=3*triangles[t+2];
    const ax=p[a],az=p[a+2],bx=p[b],bz=p[b+2],cx=p[c],cz=p[c+2];
    const from=Math.max(0,Math.ceil((Math.min(ax,bx,cx)-x0)/step)), to=Math.min(nx-1,Math.floor((Math.max(ax,bx,cx)-x0)/step));
    if (from>to) continue;
    const first=Math.max(0,Math.ceil((Math.min(az,bz,cz)-z0)/step)), last=Math.min(nz-1,Math.floor((Math.max(az,bz,cz)-z0)/step));
    const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
    if (!det) continue;
    for (let j=first;j<=last;j++) for (let i=from;i<=to;i++) {
      const x=x0+i*step-ax, z=z0+j*step-az;
      const v=(x*(cz-az)-z*(cx-ax))/det, w=((bx-ax)*z-(bz-az)*x)/det;
      if (v<-1e-6 || w<-1e-6 || v+w>1+1e-6) continue;
      const h=p[a+1]+v*(p[b+1]-p[a+1])+w*(p[c+1]-p[a+1]), k=j*nx+i;
      // The bed of the road lies below the land that carries it.
      if (!(heights[k]>=h)) heights[k]=h;
    }
  }
  return heights;
}
