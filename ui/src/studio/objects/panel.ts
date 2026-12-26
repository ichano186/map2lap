import {worldIds} from "../../designCatalog";
import type {Placement} from "../scenery";
import {railModel,worldModels} from "../sceneryCatalog";
import type {GuardLink} from "../streetEquipment";
import {frame} from "./frame";

// Three fitted axes, then position, up, cross direction, taper and dimensions for each post.
// Keep these in local metres. The ordinary object controls supply every subsequent transform.
const AXES=9,POST=12;
let keys:Set<string>|undefined;
export function validPanel(key:string,panel:number[]) {
  keys ??= new Set(worldIds.flatMap(world=>[...worldModels(world)].filter(k=>railModel(k,world))));
  if (!keys.has(key) || panel.length!==AXES+2*POST || !panel.every(v=>Number.isFinite(v) && Math.abs(v)<=1e7)) return false;
  const [a,b,c,d,e,f,g,h,i]=panel;
  if (!(a*(e*i-f*h)+b*(f*g-d*i)+c*(d*h-e*g))) return false;
  for (const k of [AXES,AXES+POST]) {
    const [rise,half,height]=panel.slice(k+9,k+POST);
    if (rise<0 || rise>1 || half<=0 || height<=0) return false;
  }
  return true;
}

/** Preserve the actual pitch, stretch and bank, including the narrow end of a pit taper. Pure. */
export function panelOf({x,h,z,yaw,pose,guard}:Placement) {
  if (!pose || !guard) return;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const local=(u:number,v:number,w:number)=>[c*u-s*w,v,s*u+c*w];
  const direction=(v:number[],k=0)=>local(v[k],v[k+1],v[k+2]);
  const post=(p:GuardLink["a"])=>[...local(p.x-x,p.h-h,p.z-z),...direction(p.up),...direction(p.across),p.rise,p.half,p.height];
  return [...direction(pose),...direction(pose,4),...direction(pose,8),...post(guard.a),...post(guard.b)];
}

function vector(m:number[],v:number[],k:number) {
  return [0,1,2].map(j=>m[j]*v[k]+m[j+3]*v[k+1]+m[j+6]*v[k+2]);
}

/** The fitted frame before uniform scaling, in the same column order as a scene matrix. Pure. */
export const panelAxes=(axes:number[],panel:number[])=>[...vector(axes,panel,0),...vector(axes,panel,3),...vector(axes,panel,6)];

/** Move the two physical contacts with the visible element, independently of adjacent elements. Pure. */
export function fittedPanel(p:Placement,panel:number[],tilt:number,lean:number):Placement {
  const m=frame(p.yaw,tilt,lean).map(v=>v*p.scale);
  const post=(k:number):GuardLink["a"]=>{
    const [x,h,z]=vector(m,panel,k);
    return {x:x+p.x,h:h+p.h,z:z+p.z,up:vector(m,panel,k+3),across:vector(m,panel,k+6),rise:panel[k+9],half:panel[k+10],height:panel[k+11]};
  };
  return {...p,pose:[...vector(m,panel,0),0,...vector(m,panel,3),0,...vector(m,panel,6),0,p.x,p.h,p.z,1],
    guard:{a:post(AXES),b:post(AXES+POST)}};
}
