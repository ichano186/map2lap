import {clamp} from "./curves";
import type {Shell} from "./designShells";
import type {EdgeSurface} from "./edges";
import {smooth} from "./landscape";
import type {Paint} from "./model";
import {grains,SIDE} from "./rockEdge";

/** How many metres each runoff frays out over the ground beside it. Cars and rain carry loose stones and seed about that far, while asphalt only crumbles. */
export const FRINGE:Record<EdgeSurface,number>={gravel:1.4,grass:1,asphalt:.35};
/** The strip begins this far inside the runoff and fades in there, so its scan has no seam to that of the runoff. */
export const INNER=.3;
/** Above the ground, as the lines on the road. Its triangles are not those of the land. */
const LIFT=.03;
/** Longest piece along the edge, so the strip follows the land. */
const STEP=1;
const CELL=4;
// A fringe sample looks up faces in its whole square. Include its full span on each axis.
export const FRINGE_REACH=Math.max(INNER,...Object.values(FRINGE))+CELL;

/** The height and the direction of these faces at a place, or undefined beside them. at: the places that will be asked for. Pure. */
function surface(p:Float32Array,n:Float32Array,lists:readonly ArrayLike<number>[],at:readonly (readonly [number,number])[]) {
  const key=(i:number,j:number)=>i*65536+j,cells=new Map<number,number[]>();
  for (const [x,z] of at) cells.set(key(Math.floor(x/CELL),Math.floor(z/CELL)),[]);
  for (const t of lists) for (let f=0;f<t.length;f+=3) {
    const a=3*t[f],b=3*t[f+1],c=3*t[f+2];
    const i0=Math.floor(Math.min(p[a],p[b],p[c])/CELL),i1=Math.floor(Math.max(p[a],p[b],p[c])/CELL);
    const j0=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])/CELL),j1=Math.floor(Math.max(p[a+2],p[b+2],p[c+2])/CELL);
    for (let i=i0;i<=i1;i++) for (let j=j0;j<=j1;j++) cells.get(key(i,j))?.push(a,b,c);
  }
  return (x:number,z:number)=>{
    const near=cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL))) ?? [];
    for (let k=0;k<near.length;k+=3) {
      const [a,b,c]=[near[k],near[k+1],near[k+2]],ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2],area=ux*vz-uz*vx;
      if (Math.abs(area)<1e-9) continue;
      const u=((x-p[a])*vz-(z-p[a+2])*vx)/area,v=(ux*(z-p[a+2])-uz*(x-p[a]))/area;
      if (u>-1e-4 && v>-1e-4 && u+v<1+1e-4) return [p[a+1],n[a],n[a+1],n[a+2]].map((q,m)=>q+u*((m ? n[b+m-1] : p[b+1])-q)+v*((m ? n[c+m-1] : p[c+1])-q));
    }
    return undefined;
  };
}

/** The edges between the runoff and the land as lines, with the runoff on the same side of all. Pure. */
function borders(own:ArrayLike<number>,rest:readonly Uint32Array[]) {
  const key=(a:number,b:number)=>a*2**26+b,land=new Set<number>(),mine=new Set<number>(),next=new Map<number,number>(),ends=new Set<number>();
  for (let f=0;f<own.length;f++) mine.add(own[f]);
  // Only faces at the runoff matter, which are few.
  for (const part of rest) for (let f=0;f<part.length;f+=3) for (let k=0;k<3;k++) {
    const a=part[f+k],b=part[f+(k+1)%3];
    if (mine.has(a) && mine.has(b)) land.add(key(a,b));
  }
  for (let f=0;f<own.length;f+=3) for (let k=0;k<3;k++) {
    const a=own[f+k],b=own[f+(k+1)%3];
    if (land.has(key(b,a))) { next.set(a,b); ends.add(b); }
  }
  const lines:number[][]=[];
  // Open lines from their start first. What is left then are loops.
  for (const first of [...[...next.keys()].filter(a=>!ends.has(a)),...next.keys()]) {
    const line=[first];
    for (let a=first,b=next.get(a);b!==undefined;b=next.get(a)) { next.delete(a); line.push(a=b); }
    if (line.length>1) lines.push(line);
  }
  return lines;
}

/** A strip along the edge of a painted runoff that shows its scan with a ragged rim over the ground outside. p, n: the points of the land and their
 * normals, so the strip has the light of what lies under it. own: the
 * faces of the runoff. rest: nearby runs of open ground in original face order. metres: how much one picture covers. Pure. */
export function fringe(p:Float32Array,n:Float32Array,own:ArrayLike<number>,rest:readonly Uint32Array[],type:EdgeSurface,material:Paint,metres:readonly [number,number]):Shell|undefined {
  const width=FRINGE[type],across=[-INNER,0,width/2,width],wide=across.length;
  const rows:{x:number;z:number;u:number;v:number;s:number;on:boolean}[]=[];
  for (const line of borders(own,rest)) {
    const loop=line[0]===line.at(-1),points:{x:number;z:number}[]=[];
    line.forEach((b,i)=>{
      if (i) {
        const a=line[i-1],dx=p[3*b]-p[3*a],dz=p[3*b+2]-p[3*a+2],parts=Math.ceil(Math.hypot(dx,dz)/STEP);
        for (let k=1;k<parts;k++) points.push({x:p[3*a]+dx*k/parts,z:p[3*a+2]+dz*k/parts});
      }
      points.push({x:p[3*b],z:p[3*b+2]});
    });
    let s=0;
    points.forEach((q,i)=>{
      const last=points.length-1,before=points[i ? i-1 : loop ? last-1 : 0],after=points[i<last ? i+1 : loop ? 1 : last];
      const dx=after.x-before.x,dz=after.z-before.z,length=Math.hypot(dx,dz) || 1;
      if (i) s+=Math.hypot(q.x-points[i-1].x,q.z-points[i-1].z);
      rows.push({...q,u:-dz/length,v:dx/length,s,on:i>0});
    });
  }
  if (!rows.length) return;
  // Every face runs the same way round, so the outside is on the same side of every edge. One face tells which.
  const [a,b,c]=[3*own[0],3*own[1],3*own[2]],turn=Math.sign((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]));
  const place=({x,z,u,v}:typeof rows[number],off:number)=>[x-turn*u*off,z-turn*v*off] as const;
  const at=rows.flatMap(row=>across.map(off=>place(row,off))),ground=surface(p,n,[own,...rest],at);
  const position=new Float32Array(3*at.length),normal=new Float32Array(3*at.length),uv=new Float32Array(2*at.length),there=at.map(([x,z],i)=>{
    const under=ground(x,z),[h,...up]=under ?? [0,0,1,0],length=Math.hypot(...up) || 1;
    position.set([x,h+LIFT,z],3*i);
    normal.set(up.map(v=>v/length),3*i);
    uv.set([(across[i%wide]+INNER)/(width+INNER),rows[Math.floor(i/wide)].s/metres[1]],2*i);
    return !!under;
  });
  const indices:number[]=[];
  rows.forEach(({on},r)=>{
    if (on) for (let k=0;k<wide-1;k++) {
      const i=(r-1)*wide+k,j=r*wide+k;
      // Beside the land lie the road, a wall or the end of the terrain.
      if (there[i] && there[j] && there[i+1] && there[j+1]) indices.push(i,i+1,j,j,i+1,j+1);
    }
  });
  if (!indices.length) return;
    return {name:"fringe_"+type,collision:false,fringe:true,parts:[{position,indices:Uint32Array.from(indices),normal,uv,
    material:{...material,name:"fringe_"+type,texture:material.texture+"_fringe",source:material.source ?? material.texture,normalMap:undefined,transparent:true,fringe:{width,metres}}}]};
}

/** Sizes of the lobes in metres, from tongues down to single stones, and how much each counts. */
const LOBES=[[.9,.4],[.25,.27],[.06,.33]] as const;
/** The picture of a fringe: a piece of the scan as wide as the strip, that ends in lobes and repeats along the edge. The colour stays where nothing
 * shows, else the smaller copies for the distance would get a dark rim. Pure. */
export function frayed(scan:{data:Uint8ClampedArray;width:number;height:number},{width,metres:[u,v]}:NonNullable<Paint["fringe"]>) {
  const whole=(px:number)=>Math.max(4,4*Math.round(px/4)),w=whole(scan.width*(width+INNER)/u),h=whole(scan.height),data=new Uint8ClampedArray(4*w*h);
  const noise=(x:number,y:number)=>LOBES.reduce((sum,[size,weight],k)=>{
    const turns=Math.max(1,Math.round(v/size)),a=x/size,b=y*turns,i=Math.floor(a),j=Math.floor(b),s=smooth(a-i),t=smooth(b-j);
    const at=(c:number,d:number)=>grains[((d%turns+37*k)&(SIDE-1))*SIDE+((c+91*k)&(SIDE-1))]/255;
    return sum+weight*((at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t);
  },0);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const off=(i+.5)/w*(width+INNER)-INNER,from=4*(Math.min(scan.height-1,Math.floor(j*scan.height/h))*scan.width+i%scan.width),to=4*(j*w+i);
    const end=clamp(.5+1.4*(noise(off,(j+.5)/h)-.5),.12,.9);
    const share=off<0 ? smooth((off+INNER)/INNER) : smooth(clamp((end-off/width+.09)/.18,0,1));
    data.set(scan.data.subarray(from,from+3),to);
    data[to+3]=Math.round(255*share);
  }
  return {data,width:w,height:h};
}

/** The same from a sheet of the packs. */
export async function frayedSheet(sheet:Blob,look:NonNullable<Paint["fringe"]>) {
  const image=await createImageBitmap(sheet),g=new OffscreenCanvas(image.width,image.height).getContext("2d",{willReadFrequently:true})!;
  g.drawImage(image,0,0);
  image.close();
  return frayed(g.getImageData(0,0,g.canvas.width,g.canvas.height),look);
}
