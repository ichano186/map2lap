import {clamp,mul,plus,right,type Route,type Vec} from "./curves";
import {stationOf} from "./brush/strokes";
import {BAY,gridSlots} from "./designCourse";
import type {Layout} from "./layout";
import type {framesOf,Grid} from "./startPit";

export const columnsOf = ({columns = 2}: Grid) => columns;
/** Metres from one place to the next. The places of a row are set back evenly, so each car sees past the one beside it. Pure. */
export const stepOf = (grid: Grid) => grid.gap/columnsOf(grid);
/** Length of a grid from the line to behind the last car. Pure. */
export const lengthOf = (grid: Grid) => grid.places ? Math.max(...grid.places.cars.map(c=>c.back))+BEHIND : (grid.slots-1)*stepOf(grid)+2*BEHIND;
/** The first car stands this far behind the line, as in the export. */
export const BEHIND = 4;

/** A laid-out start belongs to the circuit while its road survives. A grid or the
 * yard beside the line can straddle the lap seam. Ordinary routes and laps with
 * no chosen start or boxes still open at the deleted section. Pure. */
export function keepsStart(plan:Layout,road:Route,i:number) {
  const pit=plan.pit!=="none" && plan.pit,grid=plan.grid;
  if (!grid && !pit) return false;
  const {length}=road,part=road.sections[i],line=grid?.places?.start.at ?? 0;
  const hits=(from:number,to=from)=>[-length,0,length].some(shift=>
    part.s<=to+shift && part.s+part.length>from+shift);
  if (hits(line-(grid ? lengthOf(grid) : 0),line)) return false;
  if (!pit) return true;
  const middle=pit.place ? stationOf(plan,road,pit.place) : 0;
  const half=(pit.count ?? grid?.slots ?? gridSlots(length,true))*BAY/2;
  if (middle!==null && hits(middle-half,middle+half)) return false;
  return ![pit.entry,pit.exit].some(({on})=>on && on.node===plan.nodes[i].id);
}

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
