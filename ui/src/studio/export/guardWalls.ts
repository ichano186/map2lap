import {GUARD_TOE,type GuardLink} from "../streetEquipment";
import type {Paint,Part} from "../model";

/** Two longitudinal contact lines per beam at the visible faces. Keep the
 * 12 cm toe buried, with no end caps for a wheel to snag at a pit taper. Pure. */
function corners({x,h,z,across,up,rise,half,height}:GuardLink["a"]) {
  const centre=[x,h,z],values:number[]=[];
  for (const sign of [-1,1]) for (const lift of [-GUARD_TOE,(height+.02)*rise]) {
    for (let k=0;k<3;k++) values.push(centre[k]+sign*half*across[k]+lift*up[k]);
  }
  return values;
}

/** Round adjacent chord midpoints as in songrails.rounded_wall. A glancing
 * wheel follows a common tangent even through a curved entry or exit. Pure. */
function rounded(path:GuardLink["a"][]) {
  const rows=path.map(corners),result=[rows[0]];
  const mid=rows.slice(1).map((b,i)=>b.map((v,k)=>(v+rows[i][k])/2));
  for (let i=1;i<rows.length-1;i++) {
    const row=rows[i],a=mid[i-1],b=mid[i];
    const x=row[0]-a[0],z=row[2]-a[2],u=b[0]-row[0],v=b[2]-row[2];
    const bend=Math.abs(Math.atan2(x*v-z*u,x*u+z*v));
    const steps=Math.max(1,Math.min(6,Math.ceil(bend/(.8*Math.PI/180))));
    for (let j=0;j<steps;j++) {
      const t=j/steps;
      result.push(row.map((p,k)=>p+(a[k]-p)*(1-t)**2+(b[k]-p)*t*t));
    }
  }
  result.push(mid.at(-1)!,rows.at(-1)!);
  return result;
}

/** Original placement order is still available before cell batching. Only
 * consecutive panels sharing a foot can contribute to one wall. Pure. */
export function guardWalls(links:GuardLink[],material:Paint):Part {
  const points:number[]=[],faces:number[]=[];
  for (let i=0;i<links.length;) {
    const path=[links[i].a,links[i++].b];
    while (i<links.length && links[i].a===path.at(-1)) path.push(links[i++].b);
    const rows=rounded(path);
    for (let j=0;j<rows.length;j++) {
      const start=points.length/3;
      points.push(...rows[j]);
      if (!j) continue;
      for (const a of [start-4,start-2]) {
        const b=a+1,c=a+4,d=c+1;
        faces.push(a,b,c,c,b,a,b,d,c,c,d,b);
      }
    }
  }
  const position=Float32Array.from(points);
  return {position,indices:Uint32Array.from(faces),normal:new Float32Array(points.length),
    uv:new Float32Array(points.length/3*2),material};
}
