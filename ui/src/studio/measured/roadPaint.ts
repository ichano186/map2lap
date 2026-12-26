import type {RoadFaces} from "./roadMesh";
import {parted} from "../layout";

interface Paint {position:number[]; normal:number[]; indices:number[]}
interface Line {
  side?:number; lane:number; a:number; b:number; period?:number; on?:number;
  clearance:number; lift:number;
}
interface Point {s:number; d:number; x:number; y:number; z:number; nx:number; ny:number; nz:number}

/** Whether a face has a paintable top. On an upright seam the two ends of the same
 * wall can differ by one float32 rounding step. Bound the cross-product error in XZ
 * so a rendered stripe cannot turn down such a wall. Pure. */
function top(p:ArrayLike<number>,a:number,b:number,c:number) {
  const dx=p[b]-p[a],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ez=p[c+2]-p[a+2];
  const ulp=Math.max(Math.abs(p[a]),Math.abs(p[a+2]),Math.abs(p[b]),Math.abs(p[b+2]),Math.abs(p[c]),Math.abs(p[c+2]))*2**-23;
  return ex*dz-dx*ez>ulp*(Math.abs(dx)+Math.abs(dz)+Math.abs(ex)+Math.abs(ez));
}

/** Clip a strip in station and transverse metres, carrying the actual pavement height
 * across its diagonal. The regular guide alone could span a drop between two rows. Pure. */
function clip(points:Point[],key:"s"|"d",limit:number,after:boolean) {
  if (!points.length) return points;
  const kept:Point[]=[];
  let a=points.at(-1)!;
  for (const b of points) {
    const da=a[key]-limit,db=b[key]-limit;
    if (da*db<0) {
      const u=da/(da-db),v=1-u;
      kept.push({s:a.s*v+b.s*u,d:a.d*v+b.d*u,x:a.x*v+b.x*u,y:a.y*v+b.y*u,z:a.z*v+b.z*u,
        nx:a.nx*v+b.nx*u,ny:a.ny*v+b.ny*u,nz:a.nz*v+b.nz*u});
    }
    if (after ? db>=0 : db<=0) kept.push(b);
    a=b;
  }
  return kept;
}

/** Project Studio's normal lane layout and dash pattern onto every affected triangle.
 * The lift is vertical so that an abrupt cross slope cannot slide a line off its edge. */
export function paintLine(out:Paint,faces:RoadFaces,{side,lane,a,b,period,on,clearance,lift}:Line,gone?:readonly boolean[]) {
  const {indices:t,stations:s,position:p,normal:n,metres,widths,lanes,laneWidths,ends}=faces;
  const distance=new Float32Array(s.length);
  for (let i=0;i<s.length;i++) {
    if (side!==undefined) distance[i]=metres[i]+(.5-side)*widths[i];
    else if (laneWidths && lanes) {
      const d=(lanes[i]-lane)*laneWidths[i],left=widths[i]/2+metres[i]-d;
      const clear=Math.min(left,widths[i]-left)>clearance;
      distance[i]=clear && (lane || parted([left/laneWidths[i],widths[i]/laneWidths[i]])) ? d : NaN;
    } else distance[i]=metres[i];
  }
  const point=(i:number):Point=>({s:s[i],d:distance[i],x:p[3*i],y:p[3*i+1],z:p[3*i+2],nx:n[3*i],ny:n[3*i+1],nz:n[3*i+2]});
  const known=new Map<number,number>(),positions=out.position;
  // Neighbouring road faces intersect a stripe at the same float32 point. Share
  // that vertex in AC and the viewer. Check all coordinates at a hash collision.
  function vertex({x,y,z,nx,ny,nz}:Point) {
    const u=Math.fround(x),v=Math.fround(y+lift),w=Math.fround(z),key=u+Math.SQRT2*w;
    const old=known.get(key);
    if (old!==undefined && positions[3*old]===u && positions[3*old+1]===v && positions[3*old+2]===w) return old;
    const id=positions.length/3,scale=1/(Math.hypot(nx,ny,nz) || 1);
    positions.push(u,v,w);
    out.normal.push(nx*scale,ny*scale,nz*scale);
    known.set(key,id);
    return id;
  }
  function draw(polygon:Point[]) {
    if (polygon.length<3) return;
    const a=3*vertex(polygon[0]);
    let b=3*vertex(polygon[1]);
    for (let i=2;i<polygon.length;i++) {
      const c=3*vertex(polygon[i]);
      if (top(positions,a,b,c)) out.indices.push(a/3,b/3,c/3);
      b=c;
    }
  }
  let section=0;
  for (let k=0;k<t.length;k+=3) {
    const i=t[k],j=t[k+1],m=t[k+2];
    while (i>=ends[section]) section++;
    if (gone?.[section]) continue;
    const min=Math.min(distance[i],distance[j],distance[m]),max=Math.max(distance[i],distance[j],distance[m]);
    if (!(min<b && max>a)) continue;
    if (!top(p,3*i,3*j,3*m)) continue;
    const start=Math.min(s[i],s[j],s[m]),end=Math.max(s[i],s[j],s[m]);
    const first=period && Math.floor(start/period);
    if (period && start>=first!*period+on! && end<=(first!+1)*period) continue;
    let polygon=[point(i),point(j),point(m)];
    if (min<a) polygon=clip(polygon,"d",a,true);
    if (max>b) polygon=clip(polygon,"d",b,false);
    if (!period) draw(polygon);
    else for (let r=first!;r*period<end;r++) {
      const from=r*period,to=from+on!;
      if (start<to) draw(clip(clip(polygon,"s",from,true),"s",to,false));
    }
  }
}
