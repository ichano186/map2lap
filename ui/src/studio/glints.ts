import {socketPoint} from "./designEffects";
import {glassAt} from "./designShells";
import type {Course} from "./designCourse";
import type {Mesh} from "./model";
import {bulbs,signs} from "./songRules.json";

/** Project actual lamps, signs and glass onto the same frames used in the model library. Pure. */
export function reflectionLights(meshes:Mesh[],course?:Course) {
  const lights:number[][]=[];
  const emit=(p:number[],colour:number[])=>lights.push([...p,...colour].map(v=>Math.round(v*1000)/1000));
  for (const {name,matrices:m,parts,reflections} of meshes) {
    if (reflections) for (const [x,y,z,...tint] of reflections) emit([x,y,z],tint.length ? tint : [.41,.81,1]);
    if (!m) continue;
    function place(p:number[],c:number[]) {
      for (let k=0;k<m!.length;k+=16) emit(socketPoint(m!,k,p),c);
    }
    const sign=(signs as Record<string,number[]>)[name];
    if (sign) place(sign,sign.slice(3));
    const lamps=(bulbs as Record<string,number[]>)[name] ?? [];
    for (let i=0;i<lamps.length;i+=3) place(lamps.slice(i,i+3),name==="sodium" ? [1,.51,.18] : [1,.69,.39]);
    if (name==="tunnel_lit:glass") {
      const {position:p}=parts[0];
      for (const side of [-1,1]) {
        const centre=[0,0,0];
        let n=0;
        for (let k=0;k<p.length;k+=3) if (p[k]*side>0) {
          for (let i=0;i<3;i++) centre[i]+=p[k+i];
          n++;
        }
        if (n) place(centre.map(v=>v/n),[.7,.84,1]);
      }
    }
  }
  if (course?.covered && course.world==="ocean") {
    // Sample the two low inserts and crown on the actual banked aquarium rings.
    const length=course.guide.at(-1)!.s,bays=Math.max(1,Math.round(length/32));
    for (const a of [Math.PI/8,Math.PI/2,7*Math.PI/8]) for (let i=0;i<bays;i++) {
      const p=glassAt(course,(i+.5)*length/bays,20.646*Math.cos(a),6+14.146*Math.sin(a));
      emit([p.x,p.h,p.z],[.09,.83,1.15]);
    }
  }
  return lights;
}

/** RGB24 offsets and RGB16 positions for the original map2lap_wet.hlsl.
 * The two passes keep input order without allocating a list per empty grid square. Pure. */
export function glints(lights:number[][]) {
  let x0=0,x1=0,z0=0,z1=0,low=0,high=0;
  for (let i=0;i<lights.length;i++) {
    const [x,y,z]=lights[i];
    x0=i ? Math.min(x0,x) : x; x1=i ? Math.max(x1,x) : x;
    z0=i ? Math.min(z0,z) : z; z1=i ? Math.max(z1,z) : z;
    low=i ? Math.min(low,y) : y; high=i ? Math.max(high,y) : y;
  }
  // Match songwet.glints. 38 m covers a reflection at half intensity plus
  // the far pavement. Cap the grid at about 2048 cells on very long stages.
  const step=Math.max(24,Math.ceil(Math.max(x1-x0,z1-z0)/2048)),reach=38,span=Math.max(1,high-low);
  const radius=Math.ceil(reach/step);
  function visit(fn:(x:number,z:number,p:number[])=>void) {
    for (const p of lights) {
      const a=Math.floor(p[0]/step),b=Math.floor(p[2]/step);
      for (let x=a-radius;x<=a+radius;x++) for (let z=b-radius;z<=b+radius;z++) {
        const dx=Math.max(0,Math.abs(p[0]-(x+.5)*step)-step/2);
        const dz=Math.max(0,Math.abs(p[2]-(z+.5)*step)-step/2);
        if (dx*dx+dz*dz<=reach*reach) fn(x,z,p);
      }
    }
  }
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  if (!lights.length) left=top=right=bottom=0;
  visit((x,z)=>{
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,z); bottom=Math.max(bottom,z);
  });
  const width=right-left+1,height=bottom-top+1,offsets=new Uint32Array(width*height+1);
  const key=(x:number,z:number)=>x-left+(z-top)*width;
  visit((x,z)=>{ offsets[key(x,z)+1]+=3; });
  offsets[0]=offsets.length;
  for (let i=1;i<offsets.length;i++) offsets[i]+=offsets[i-1];
  if (offsets.at(-1)!>=2**24) throw new Error("Too many wet road lights for one track.");
  const rows=Math.ceil(offsets.at(-1)!/2048),pixels=new Uint8Array(2048*rows*3);
  offsets.forEach((v,i)=>{
    pixels[3*i]=v; pixels[3*i+1]=v>>>8; pixels[3*i+2]=v>>>16;
  });
  // numpy.rint rounds exact half steps to the nearest even integer.
  const round=(n:number)=>n%2===.5 ? Math.floor(n) : Math.round(n);
  visit((x,z,p)=>{
    const i=key(x,z),k=offsets[i]*3;
    offsets[i]+=3;
    const d=step+2*reach;
    const xyz=[(p[0]-x*step+reach)/d,(p[1]-low)/span,(p[2]-z*step+reach)/d];
    for (let j=0;j<3;j++) {
      const v=round(xyz[j]*65535);
      pixels[k+j]=v; pixels[k+3+j]=v>>>8;
      pixels[k+6+j]=round(Math.min(1,Math.max(0,p[j+3]))*255);
    }
  });
  return {grid:[left*step,top*step,width,height],size:[step,reach,low,span],pixels,rows};
}
