/** Socket-local animation and colour shared by the preview, glTF and the trusted CSP script.
 * Periods divide the 24-second Blender clip. Rotations use a pivot so the bearing stays fixed. */
export type Motion=[axis:number,period:number,turns:number,swing:number,bob:number,drift:number,
  pivotA:number,pivotB:number,linkage:0|1|2];
export type Light=[height:number,r:number,g:number,b:number,range:number];
export interface Effect {motion?:Motion;light?:Light}
const fan:Motion=[2,1,2,0,0,0,0,.643,0];
const neon:Light=[.25,1.8,2.7,4,26];
const warm:Light=[5.7,3.8,2.1,.9,24];

function motion(key:string):Motion|undefined {
  if (key==="jet:rotor") return [2,1,2,0,0,0,0,.8184,0];
  if (key==="glacier:rotor") return [2,1,2,0,0,0,0,.73,0];
  if (key==="fan:spinner" || key.endsWith(":rotor")) return fan;
  if (key==="alpine_balloon") return [1,24,0,.13,2.8,4,0,0,0];
  if (key==="alpine_glider" || key==="alpine_buzzard") return [2,12,0,.22,1.4,11,0,0,0];
  if (key==="mycelium:medusa") return [1,12,0,.24,2.6,.6,0,0,0];
  if (key==="polar:dish") return [1,24,1,0,0,0,0,0,0];
  if (key==="orbital:wheel") return [2,24,1,0,0,0,0,0,0];
  if (key==="orbital:carrier") return [1,24,0,.03,.45,0,0,0,0];
  if (key==="orbit/station") return [1,24,0,.19,4,20,0,0,0];
  if (key==="orbital:debris" || key==="orbital:geode" || key.startsWith("orbit/rock"))
    return [1,24,1,0,0,0,0,0,0];
  // songdesert.PIVOTS minus the centres of the separate authored parts, in the XY plane.
  if (key==="wasteland:crank") return [2,8,1,0,0,0,.235,.64,0];
  if (key==="wasteland:beam") return [2,8,0,0,0,0,-.5075,2.015,1];
  if (key==="wasteland:link") return [2,8,0,0,0,0,0,0,2];
  if (key==="ocean:bubble") return [1,6,0,.21,2.8,.4,0,0,0];
  if (/^ocean:(whale|shark|turtle|manta|hammerhead|octopus|mola|barracuda|bannerfish|shoal|tang|sardine)$/.test(key))
    return [1,12,0,.19,1.6,key==="ocean:whale" ? 11 : 5,0,0,0];
}

/** Heights relative to the actual mount. Light only the lamps near the camera. Pure. */
function light(key:string):Light|undefined {
  if (key==="sodium") return [7.6,4.4,2.2,.72,28];
  if (key==="streets:medina_post" || key==="streets:rio_post") return warm;
  if (key==="medina:lantern" || key==="streets:sconce") return [1,2.4,1.25,.4,13];
  if (key==="streets:work" || key==="wasteland:glass") return [0,3.1,2.35,1.6,21];
  if (key==="pitlane:pair" || key==="alpine_pitlane:pair") return [3.7,2.5,2.1,1.6,16];
  if (key==="wasteland:flare") return [20,6.1,1.5,.4,26];
  if (key==="lamp_wing" || key==="lamp_twin") return neon;
  if (key==="tunnel_lit:glass") return [0,1.8,2.7,4,26];
  if (key==="glacier:mount") return [0,1.7,3.1,4,26];
  if (key==="jet:case") return [.48,2.1,1.8,3.2,19];
}

export function effect(key:string):Effect|undefined {
  const m=motion(key),l=light(key);
  if (m || l) return {...(m && {motion:m}),...(l && {light:l})};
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
