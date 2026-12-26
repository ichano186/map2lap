import {clamp,mul,plus,right,type Vec} from "./curves";
import type {framesOf} from "./startPit";

/** A placement on the road: lateral fraction of the full width, metres ahead and above
 * the banked deck, and facing angle in radians relative to the road. */
export interface GridPose {offset:number; along:number; lift:number; turn:number}
interface Slot extends GridPose {back:number}
export interface GridGate {at:number; left:GridPose; right:GridPose}
/** A timing stripe or painted starting bracket. Each vertex holds lateral distance,
 * metres ahead, height above the bank and UV. Stripes scale with the full road
 * width, brackets stay the same size about the car. */
export interface GridPrint {owner:"start"|"finish"|number; material:number; vertices:number[]; indices:number[]}
/** A grid with individual placements. The line and finish are measured in metres from
 * the respective ends, split lines in fractions of the road, cars back from the line. */
export interface GridPlaces {
  start:GridGate;
  finish?:GridGate;
  splits:GridGate[];
  cars:Slot[];
  solo?:Slot;
  prints?:GridPrint[];
}

const finite=(v:number)=>Number.isFinite(v) && Math.abs(v)<=1e7;
const pose=(p:GridPose)=>!!p && [p.offset,p.along,p.lift,p.turn].every(finite);
const slot=(p:Slot)=>pose(p) && finite(p.back);
const gate=(g:GridGate)=>!!g && finite(g.at) && g.at>=0 && pose(g.left) && pose(g.right);

function validPrint(print:GridPrint,slots:number) {
  if (!print || !Array.isArray(print.vertices) || !Array.isArray(print.indices)) return false;
  const {owner,material,vertices,indices}=print, count=vertices.length/5;
  return (owner==="start" || owner==="finish" || Number.isInteger(owner) && owner>=0 && owner<slots) &&
    Number.isInteger(material) && material>0 && material<=65535 && Number.isInteger(count) && count>0 && count<=65535 &&
    vertices.every(finite) && !!indices.length && !(indices.length%3) && indices.every(i=>Number.isInteger(i) && i>=0 && i<count);
}

/** The individual grid matches the chosen number of cars and AC's two splits. Pure. */
export function validPlaces(p:GridPlaces,slots:number) {
  return !!p && gate(p.start) && (p.finish===undefined || gate(p.finish)) &&
    Array.isArray(p.splits) && p.splits.length<=2 && p.splits.every(g=>gate(g) && g.at<=1) &&
    Array.isArray(p.cars) && p.cars.length===slots && p.cars.every(slot) && (p.solo===undefined || slot(p.solo)) &&
    (p.prints===undefined || Array.isArray(p.prints) && p.prints.every(m=>validPrint(m,slots)));
}

/** Move every place with the current layout. Only the relative values are saved. Pure. */
export function placeGrid(p:GridPlaces,line:number,length:number,frame:ReturnType<typeof framesOf>) {
  const place=(s:number,{offset,along,lift,turn}:GridPose)=>{
    const f=frame(s), width=2*f.half, point=f.at(offset*width,along);
    const direction=plus(mul(f.direction,Math.cos(turn)),mul(right(f.direction),Math.sin(turn)));
    return {...point,h:point.h+lift,direction,s:f.s,offset,width};
  };
  const gate=(g:GridGate,s:number)=>({s,left:place(s,g.left),right:place(s,g.right)});
  const slot=(p:Slot)=>place(line-p.back,p);
  const finish=p.finish && gate(p.finish,clamp(length-p.finish.at,0,length)),cars=p.cars.map(slot);
  const prints=p.prints?.map(({owner,vertices:v,indices,material})=>{
    const car=typeof owner==="number" ? cars[owner] : undefined;
    const f=frame(car?.s ?? (owner==="finish" && finish ? finish.s : line));
    const position=new Float32Array(v.length/5*3),uv=new Float32Array(v.length/5*2);
    for (let k=0,j=0;k<v.length;k+=5,j++) {
      const out=car ? car.offset*car.width+v[k] : 2*f.half*v[k], at=f.at(out,v[k+1]);
      position[3*j]=at.x; position[3*j+1]=at.h+v[k+2]; position[3*j+2]=at.y;
      uv[2*j]=v[k+3]; uv[2*j+1]=v[k+4];
    }
    return {owner,section:f.i,position,uv,material,indices:Uint32Array.from(indices)};
  });
  return {start:gate(p.start,line),finish,splits:p.splits.map(g=>gate(g,length*g.at)),cars,solo:p.solo && slot(p.solo),prints};
}

export type PlacedGrid=ReturnType<typeof placeGrid>;
export type GridSpot=PlacedGrid["cars"][number];

/** Corners of one footprint in driving direction. Pure. */
export function spotBox(car:GridSpot,frame:ReturnType<typeof framesOf>,width:number,length:number) {
  const f=frame(car.s);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
    const d:Vec=plus(mul(right(car.direction),u*width/2),mul(car.direction,v*length/2));
    const dx=car.x+d.x,dy=car.y+d.y,centre=f.at(0),x=dx-centre.x,y=dy-centre.y;
    return f.at(-x*f.direction.y+y*f.direction.x,x*f.direction.x+y*f.direction.y);
  });
}
