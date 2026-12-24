import {clamp} from "./curves";
import {smooth} from "./landscape";

/** Land without a design turns to rock between these angles, about where that of a design does (terrainSkin.ts). Grass and soil do not hold on steeper ground. */
const GRASS=34,ROCK=46;
/** Side of the picture of noise, in pixels. */
export const SIDE=256;
/** The noise that the land's shader reads from a picture and the export from here, so rock ends at the same places in both. Pure. */
export const grains=(()=>{
  const values=new Uint8Array(SIDE*SIDE);
  let state=42;
  for (let i=0;i<values.length;i++) {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    values[i]=state>>>24;
  }
  return values;
})();
/** Metres that the picture covers, once for tongues of ten metres and once for their ragged rim, and how much each counts. */
const WAVES=[[2560,.65],[710,.35]] as const;
/** How far the noise moves the border, as a part of the way from grass to rock, and half the width of the border itself. */
const RAGGED=.5,HALF=.15;

/** As the graphics card reads the picture: between the middles of four pixels, repeating. */
function grain(x:number,z:number,metres:number) {
  const u=x/metres*SIDE-.5,v=z/metres*SIDE-.5,i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;
  const at=(a:number,b:number)=>grains[(b&(SIDE-1))*SIDE+(a&(SIDE-1))]/255;
  return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t;
}
/** How much rock shows at a place. steep: 0 where it is grass for certain, 1 where it is rock for certain. Pure. */
export function rockShare(steep:number,x:number,z:number) {
  const noise=WAVES.reduce((sum,[metres,weight])=>sum+weight*grain(x,z,metres),0);
  return smooth(clamp((steep+RAGGED*(noise-.5)-.5+HALF)/(2*HALF),0,1));
}
const float=(v:number)=>v.toFixed(4);
/** The same for the shader of the land, which has the noise as `detail`. */
export const ROCK_SHADER=`
      float rockShare(float steep,vec2 at) {
        float noise=${WAVES.map(([metres,weight])=>`${float(weight)}*texture2D(detail,at/${float(metres)}).r`).join("+")};
        return smoothstep(${float(.5-HALF)},${float(.5+HALF)},steep+${float(RAGGED)}*(noise-.5));
      }`;

/** How steep the land is at each vertex, from grass to rock. The angles are evened out with the neighbours first. Else the border would follow the
 * triangles in teeth, and a single steep face would be rock on its own. normal: smooth ones. t: the faces on the ground. Pure. */
export function steepness(normal:Float32Array,t:Uint32Array,count:number) {
  let angle=Float32Array.from({length:count},(_,i)=>Math.acos(clamp(normal[3*i+1],-1,1))*180/Math.PI);
  for (let round=0;round<3;round++) {
    const sum=new Float32Array(count),near=new Uint16Array(count);
    for (let i=0;i<t.length;i+=3) for (let k=0;k<3;k++) {
      const a=t[i+k];
      sum[a]+=angle[t[i+(k+1)%3]]+angle[t[i+(k+2)%3]];
      near[a]+=2;
    }
    angle=angle.map((v,i)=>near[i] ? .4*v+.6*sum[i]/near[i] : v);
  }
  return angle.map(v=>clamp((v-GRASS)/(ROCK-GRASS),0,1));
}
