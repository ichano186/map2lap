import {worlds} from "../designCatalog";
import {ease} from "./alpine";
import type {GeneratedTerrain} from "./landscape";
import type {Landscape} from "./scenery";

export type Site={x:number;z:number;yaw:number};
export interface WorldScene extends Landscape {
  sky:Landscape["reserve"];
  settings:Pick<GeneratedTerrain,"form"|"width"|"seed"|"scale"|"relief">;
  roll:()=>number;
  left:()=>number;
}

/** Jitter one site per cell, alternating the two flanks so a dense stand cannot take the whole budget.
 * A sparse preview still covers the full area. Allow several candidates per tree on steep or bare ground. */
export function* treeGrid({sites,design,roll}:Pick<WorldScene,"sites"|"design"|"roll">,spacing:number,candidates:number,full:()=>boolean) {
  const {x0,x1,z0,z1}=sites.bounds;
  const pitch=Math.max(spacing/Math.sqrt(design.density/100),Math.sqrt((x1-x0)*(z1-z0)/candidates));
  const nx=Math.ceil((x1-x0)/pitch),nz=Math.ceil((z1-z0)/pitch);
  for (let i=0;i<nx*nz && !full();i++) {
    const row=Math.floor(i/nx),j=row%2 ? nz-(row+1)/2 : row/2;
    yield {x:x0+(i%nx+roll())*pitch,z:z0+(j+roll())*pitch,pitch};
  }
}

/** Each independently seeded group owns its sequence of layout samples. Pure. */
export function placementRandom(seed:number) {
  let state=Math.imul(seed,0x9e3779b1);
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}

/** Give each group room even in a memory-constrained preview. Hidden models still
 * occupy a place so changing visibility keeps the rest of the scene fixed. Pure. */
export function quota(scene:WorldScene,fraction:number) {
  const capacity=scene.left();
  if (!Number.isFinite(capacity)) return scene;
  const keep=Math.floor(capacity*(1-fraction));
  return {...scene,left:()=>scene.left()-keep};
}

export const pick=<T>(roll:()=>number,choices:readonly T[])=>choices[Math.floor(roll()*choices.length)];

/** Fit a rigid shop to the street chord, skipping folded inside edges.
 * Keep enough pavement between the shop and the road for the lamp and railing. Pure. */
export function frontage(lane:WorldScene["lanes"][number],start:number,width:number,offset:number) {
  const end=start+width;
  if (end>=lane.length) return;
  const a=lane.at(start,0),b=lane.at(end,0),m=lane.at(start+width/2,0);
  const dx=b.x-a.x,dz=b.z-a.z;
  if (Math.hypot(dx,dz)<.9*width) return;
  let yaw=Math.atan2(-dz,dx);
  if (Math.cos(yaw-m.yaw)<0) yaw+=Math.PI;
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2,c=Math.cos(yaw),s=Math.sin(yaw);
  // A shop faces the outer kerb, even where an entered strip widens
  // under one end of the facade.
  const d=offset+Math.max(a.rim,m.rim,b.rim)+Math.max(0,(m.x-x)*s+(m.z-z)*c);
  return {x:x+s*d,z:z+c*d,yaw};
}

/** Sample the corners and side midpoints of the actual rotated footprint. Tall buildings
 * often fit on a narrow terrace that would fail a test on the whole bounding circle. Pure. */
export function range(ground:Landscape["ground"],x:number,z:number,h:number,w:number,d:number,yaw:number,
                      pitch=Infinity,clear?:(x:number,z:number)=>boolean) {
  let low=h,high=h;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const cols=Math.max(1,Math.ceil(w/pitch)),rows=Math.max(1,Math.ceil(d/pitch));
  for (let i=-cols;i<=cols;i++) for (let j=-rows;j<=rows;j++) {
    if (i && j && Math.abs(i)!==cols && Math.abs(j)!==rows) continue;
    const a=i*w/cols,b=j*d/rows;
    if (!a && !b) continue;
    const u=x+c*a+s*b,v=z-s*a+c*b;
    if (clear && !clear(u,v)) return null;
    const y=ground(u,v);
    if (y===null) return null;
    low=Math.min(low,y);
    high=Math.max(high,y);
  }
  return {low,high};
}

/** Sample at the scale of a house so stones on the hillside cannot turn a whole row. Pure. */
export function downhill({ground}:WorldScene,{x,z,yaw}:Site) {
  const a=ground(x+5,z),b=ground(x-5,z),c=ground(x,z+5),d=ground(x,z-5);
  if (a===null || b===null || c===null || d===null) return yaw;
  return Math.hypot(a-b,c-d)>1 ? Math.atan2(a-b,c-d) : yaw;
}

/** How far a house may go into a slope. wall: metres of its base below the floor, less a tenth that stays underground.
 * sink: metres of the ground floor that the hill may cover. Pure. */
export function burial({size:[,height],bottom}:{size:number[];bottom:number},scale:number) {
  const wall=Math.max(0,-bottom*scale-.1);
  // A city podium reaches two floors. The deep morro houses can lose up to
  // 1.6 m of their ground floor against the hill, narrow shopfronts much less.
  return {wall,sink:Math.min(1.6,wall*.2,(height+bottom)*scale*.3)};
}

/** How far a small thing beside the road may stand off a slope: a stall, a sign, a parked car, a stone.
 * wall: metres of its own plinth that may show at the low corner. dig: metres that the hill may cover at the high one.
 * A step of 35 cm still looks like one, and covers a car up to its hubs. Low things keep half their height. Pure. */
export function footing({size:[,height],bottom}:{size:number[];bottom:number},scale:number) {
  return {wall:Math.min(.35,Math.max(0,-bottom*scale-.1)),dig:Math.min(.35,(height+bottom)*scale*.5)};
}

/** Whether a design levels its sites with concrete. All others go into the slope: a bare slab under a car or a cabin looks like a mistake. */
const onConcrete=({settings}:WorldScene)=>worlds[settings.form].terrain.foundations==="concrete";

/** Set one small thing on the ground where the slope allows it. Pure outside the scene. */
export function settle(scene:WorldScene,key:string,{x,z,yaw}:Site,scale:number) {
  const {bank,ground,reserve,add}=scene,{size:[width,,depth],bottom}=bank[key],h=ground(x,z);
  if (h===null) return false;
  const pad=range(ground,x,z,h,width*scale/2,depth*scale/2,yaw),radius=.5*Math.hypot(width,depth)*scale;
  if (!pad) return false;
  const rise=pad.high-pad.low,item={x,z,yaw,scale,key,shade:radius};
  if (onConcrete(scene)) {
    if (rise>Math.max(1.9,-bottom*scale*.75) || !reserve(x,z,radius)) return false;
    add({...item,h:pad.high,foundation:rise> -bottom*scale ? rise+.3 : undefined});
    return true;
  }
  const {wall,dig}=footing(bank[key],scale);
  if (rise>wall+dig || !reserve(x,z,radius)) return false;
  add({...item,h:Math.max(pad.high-dig,Math.min(h,pad.low+wall))});
  return true;
}

/** Sink the authored foundation into the uphill side. Leave a tenth of a metre
 * of wall underground on the low side. dig: metres that the hill may cover of a model without a deep base. */
export function house(scene:WorldScene,key:string,{x,z,yaw}:Site,scale=1,dig=0) {
  const {bank,ground,reserve,sites,add}=scene,concrete=onConcrete(scene);
  if (scene.left()<=0) return false;
  const {size:[w,,d]}=bank[key],width=w*scale/2,depth=d*scale/2;
  const radius=Math.hypot(width,depth);
  const h=ground(x,z);
  if (h===null) return false;
  const margin=sites.nearest(x,z).d-2;
  if (margin<Math.min(width,depth)) return false;
  // Half a terrain cell resolves local breaks along a wall. Only near the street
  // or another leg do we also have to check the individual corners for clearance.
  // The deep brick walls of the Morro can span a break in the hillside. As
  // in songbairros, sample at least seven locations across their foundations.
  const pitch=key.startsWith("favelas:morro") ? Math.min(width/3,depth/3,2.5) : 2.5;
  const pad=range(ground,x,z,h,width,depth,yaw,pitch,margin<radius ? (u,v)=>sites.nearest(u,v).d>=2 : undefined);
  if (!pad) return false;
  const {wall,sink}=burial(bank[key],scale),rise=pad.high-pad.low,cover=Math.max(sink,dig);
  if (rise>(concrete ? Math.min(8,.46*radius) : wall+cover+.04)) return false;
  if (!reserve(x,z,radius,{w:width,d:depth,c:Math.cos(yaw),s:Math.sin(yaw)})) return false;
  const base=concrete ? pad.high : Math.max(pad.high-cover,Math.min(pad.low+wall,h+.15));
  add({x,z,key,yaw,scale,h:base,shade:radius,foundation:concrete && rise>.01 ? rise+.3 : undefined});
  return true;
}

/** Test a group of plots along the two banks against the nearest part of the full
 * layout. A bend can put the opposite lane much closer than the sampled bank.
 * place: whether a plot is used up, by a plant or by a share that leaves it empty. A refusal of the ground is tried again elsewhere. */
export function band(scene:WorldScene,low:number,high:number,count:number,place:(p:Site,d:number)=>boolean) {
  const {roll,lanes,settings,sites}=scene;
  high=Math.min(high,settings.width);
  if (low>=high || count<=0) return;
  let left=count;
  // Try several slopes per site, but stop searching bounded, unsuitable terrain.
  for (let i=0;i<count*12 && left>0 && scene.left()>0;i++) {
    const lane=lanes[i%2];
    const p=lane.at(lane.length*roll(),low+(high-low)*roll());
    const {d}=sites.nearest(p.x,p.z);
    if (d>=low && d<=high && place(p,d)) left--;
  }
}

/** The share of a forest that is left at d metres beside the road. It loses the share lost within over metres from start on. Pure. */
export const kept=(d:number,[start,over,lost]:number[])=>1-lost*ease((d-start)/over);

/** Scale whole-lap populations down on small layouts. Longer roads keep the Song
 * maximum per role. At low density even single landmarks thin out. Pure. */
export function population({design,lanes,roll}:WorldScene,count:number) {
  const length=(lanes[0].length+lanes[1].length)/2;
  // 3.5 km is the length of one landscape group in songorbit.
  return Math.floor(Math.min(1,Math.max(.15,length/3500))*count*design.density/100+roll());
}

/** Plants can touch at the crown while the roots need solid, separate ground.
 * The slope comes from the triangle at the trunk, including around rock faces. */
export function plant(scene:WorldScene,key:string,{x,z}:Site,scale:number,maxSlope:number,share=1) {
  const {ground,bank,sites,reserve,add,roll}=scene;
  const soil={rock:0,meadow:0,forest:0,slope:0},h=ground(x,z,soil);
  if (h===null || soil.slope>maxSlope || soil.rock>.14) return false;
  const [w,,d]=bank[key].size,r=Math.max(w,d)*scale/2;
  // The wide street maples face upper floors and overpass wings on all sides.
  // Reserve the entire rotating crown here. In woodland, crowns can overlap.
  const space=scene.settings.form==="city" ? Math.hypot(w,d)*scale/2 : .44*r;
  if (sites.nearest(x,z).d<Math.max(space,r)+2) return false;
  if (share<1 && roll()>=share) return true;
  if (!reserve(x,z,space)) return false;
  add({x,z,key,h:h-.06,scale,yaw:roll()*Math.PI*2,shade:r*.84});
  return true;
}
