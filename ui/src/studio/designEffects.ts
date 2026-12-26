import {glassHeads} from "../editor/scene/glow";
import type {Part} from "./model";
import {modelEffects} from "../designCatalog";
import {bulbs} from "./songRules.json";

/** Socket-local animation and colour shared by the preview, glTF and the trusted CSP script.
 * Periods divide the 24-second Blender clip. Rotations use a pivot so the bearing stays fixed. */
export type Motion=[axis:number,period:number,turns:number,swing:number,bob:number,drift:number,
  pivotA:number,pivotB:number,linkage:0|1|2];
export type Light=[height:number,r:number,g:number,b:number,range:number];
/** offset: the lamps' own places as x, y, z after each other. A street lamp has one, a grandstand many. */
export interface Effect {motion?:Motion;light?:Light;offset?:number[];night?:boolean}
// The same model keeps its mounting point, animation and light in every world.
const effects=new Map<string,Effect>();
for (const {models,...fx} of modelEffects) for (const key of models) {
  const offset=(bulbs as Record<string,number[]>)[key];
  effects.set(key,offset ? {...fx,offset} as Effect : fx as Effect);
}

/** Project the local socket through all three authored axes. Pure. */
export function socketPoint(m:Float32Array,k:number,[x,y,z]:number[]) {
  const at=(i:number)=>m[k+i+12]+x*m[k+i]+y*m[k+i+4]+z*m[k+i+8];
  return [at(0),at(1),at(2)];
}

/** Keep authored sockets. A lamp model can also define its own light by its glass, as in scenery/lamps.py. Pure. */
export function effect(key:string,parts?:Part[]):Effect|undefined {
  const own=effects.get(key);
  if (own || !parts) return own;
  const offset:number[]=[];
  for (const {indices,position,material} of parts) if (material.night?.kind==="lamp") {
    const heads=glassHeads(indices,(i,axis)=>position[3*i+axis]);
    // The bulb sits 10 cm below its lens, casting warm light 25 m along the road.
    for (const [x,h,z] of heads) offset.push(x,h-.1,z);
  }
  if (offset.length) return {light:[0,6,6*.82,6*.6,25],offset,night:true};
}

/** Where the lamps of a model hang in its own metres. Without places of their own there is one above its middle. Pure. */
export function lampPlaces({light,offset}:Effect) {
  if (!light) return [];
  if (!offset) return [[0,light[0],0]];
  return Array.from({length:offset.length/3},(_,i)=>offset.slice(3*i,3*i+3));
}

/** Right-handed local rotation, translation and glTF quaternion at elapsed seconds. Pure. */
export function motionAt(m:Motion,time:number) {
  const [axis,period,turns,swing,bob,drift,pivotA,pivotB,linkage]=m;
  const phase=2*Math.PI*(time%period)/period;
  let angle=phase*turns+Math.sin(phase)*swing;
  const position=[drift*Math.sin(phase),bob*Math.sin(2*phase),0];
  if (linkage && phase) {
    // Intersect the 3.2 m beam arm and 3.4 m rod at the current 0.95 m crank eccentric.
    const x=-4.15+.95*Math.cos(phase),y=2.3+.95*Math.sin(phase),d=Math.hypot(x,5.7-y);
    const beam=Math.atan2(5.7-y,-x)-Math.acos((d*d+3.2**2-3.4**2)/(6.4*d));
    if (linkage===1) angle=beam;
    else {
      angle=Math.atan2(x+3.2*Math.cos(beam),5.7-y-3.2*Math.sin(beam));
      position[0]=x+3.2;
      position[1]=y-2.3;
    }
  }
  const c=Math.cos(angle),s=Math.sin(angle);
  const a=(axis+1)%3,b=(axis+2)%3;
  position[a]+=pivotA*(1-c)+pivotB*s;
  position[b]+=pivotB*(1-c)-pivotA*s;
  const rotation=[0,0,0,Math.cos(angle/2)];
  rotation[axis]=Math.sin(angle/2);
  return {a,b,c,s,position,rotation};
}

/** Compose from the immutable base on every frame. Scaling stays in the socket's coordinates. */
export function animate(m:Motion,base:Float32Array,i:number,out:Float32Array,j:number,time:number) {
  const {a,b,c,s,position:p}=motionAt(m,time);
  out.set(base.subarray(i,i+16),j);
  for (let k=0;k<3;k++) {
    const u=base[i+4*a+k],v=base[i+4*b+k];
    out[j+4*a+k]=c*u+s*v;
    out[j+4*b+k]=c*v-s*u;
    out[j+12+k]+=p[0]*base[i+k]+p[1]*base[i+4+k]+p[2]*base[i+8+k];
  }
}
