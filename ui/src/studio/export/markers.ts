import {BAY,besidePit,gridSlots,pitAt,pitSide,pitWidth,roadAt,type Pit} from "../designCourse";
import {BOX} from "../startPit";
import {STRIPS} from "../pavement";
import type {PitWay} from "../pitWays";
import type {RoadGuide,Row} from "../road";
import type {GridSpot,PlacedGrid} from "../grid";
import type {Scene} from "./scene";

export interface Marker {name:string; matrix:number[]}
type Vec=[number,number,number];
const cross=([x,y,z]:Vec,[u,v,w]:Vec):Vec=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=(v:Vec):Vec=>{
  const n=Math.hypot(...v);
  if (!n) throw new Error("The start or a timing gate is on a folded section. Move the surrounding points apart.");
  return [v[0]/n,v[1]/n,v[2]/n];
};
const difference=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];

/** Sample the actual deck so spawn and timing frames follow both the grade and bank. Pure. */
export function frame({position:p,stations:s}:Scene["deck"],metres:number) {
  let a=0,b=s.length-1;
  while (b-a>1) {
    const mid=(a+b)>>1;
    if (s[mid]<metres) a=mid; else b=mid;
  }
  while (s[b]===s[a] && b+1<s.length) b++;
  const t=(metres-s[a])/(s[b]-s[a] || 1);
  function point(row:number,column:number):Vec {
    const k=3*(row*(STRIPS+1)+column);
    return [p[k],p[k+1],p[k+2]];
  }
  function at(column:number):Vec {
    const start=point(a,column), delta=difference(point(b,column),start);
    return [start[0]+t*delta[0],start[1]+t*delta[1],start[2]+t*delta[2]];
  }
  const left=at(0),right=at(STRIPS),centre=at(STRIPS/2);
  const forward=unit(difference(point(b,STRIPS/2),point(a,STRIPS/2)));
  const across=difference(right,left),up=unit(cross(across,forward)),side=cross(up,forward);
  // AC's local +Z looks along the course. Lift spawns 15 cm above the surface like song tracks.
  function node(name:string,offset:number):Marker {
    const pos=centre.map((v,i)=>v+offset*across[i]+.15*up[i]);
    return {name,matrix:[...side,0,...up,0,...forward,0,...pos,1]};
  }
  function surface(fraction:number) {
    const column=Math.max(0,Math.min(STRIPS,(fraction+.5)*STRIPS));
    const j=Math.min(STRIPS-1,Math.floor(column));
    const start=at(j),delta=difference(at(j+1),start);
    return start.map((v,i)=>v+(column-j)*delta[i]);
  }
  return {node,width:Math.hypot(...across),surface,up};
}

/** The lane solver follows the saved route polyline through staggered starts. Even the
 * sideways component of a normal lift on a bank can put a guide outside its 2 cm tolerance. */
function centreGuide(guide:Marker,rows:Row[],s:number) {
  const j=Math.max(1,rows.findIndex(row=>row.s>=s)), a=rows[j-1], b=rows[j];
  const t=(s-a.s)/(b.s-a.s || 1);
  guide.matrix[12]=a.x+(b.x-a.x)*t;
  guide.matrix[14]=a.y+(b.y-a.y)*t;
  return guide;
}

/** Individually placed cars and gates stand level and face along their saved heading. Pure. */
function placed(name:string,{x,y,h,direction:d}:GridSpot):Marker {
  return {name,matrix:[d.y,0,-d.x,0,0,1,0,0,d.x,0,d.y,0,x,h,y,1]};
}

/** A timing gate catches every car on its line, so it does not reach out to a pit lane that runs further away than this in metres. */
const NEAR=60;
/** Metres from the middle of the road to the two ends of a timing gate. Beside the pits it reaches over the boxes and the lane, or a lap through
 * the pits would not count. Pure. */
function gateReach(rows:Row[],s:number,yard?:Pit,ways:PitWay[]=[]) {
  const {x,z,half,right:[rx,,rz],forward:[fx,,fz]}=roadAt(rows,s), reach=[half,half];
  if (yard && besidePit(yard,s)) reach[pitSide(yard)]+=pitWidth(yard,s);
  for (const way of ways) way.rows.forEach((b,i)=>{
    const a=way.rows[i-1], along=(p:{x:number;y:number})=>(p.x-x)*fx+(p.y-z)*fz;
    if (!a || along(a)>0 || along(b)<=0) return;
    for (const p of [b.left,b.right]) {
      const out=(p.x-x)*rx+(p.y-z)*rz;
      if (Math.abs(out)<NEAR) reach[out>0 ? 1 : 0]=Math.max(reach[out>0 ? 1 : 0],Math.abs(out));
    }
  });
  return reach;
}

/** Allow a five-metre car and three metres of space per slot. On stages keep the grid
 * and a short run-out inside the authored pavement, reducing the grid for short routes. A grid of the author
 * stands as it was set. In pits of the author every car has its box, but only where it also gets out. Pure. */
export function markers({deck,closed,surface,course}:Scene) {
  const length=deck.stations.at(-1)!;
  if (length<16) throw new Error("Assetto Corsa needs at least 16 m for a car and two timing gates.");
  const {grid:own,line,pits}=surface as RoadGuide;
  const places=own?.places;
  const start=places?.start.s ?? (closed ? length : own && line ? line.start : gridSlots(length,closed)*8);
  const finish=places?.finish?.s ?? (closed ? start : length-4);
  // A grid that is longer than its road, which the plan reports, gets only the places with road under them.
  const slots=places?.cars.length ?? (own ? Math.max(1,Math.min(own.slots,Math.floor((start-2*own.first)/own.step+1e-6)+1)) : gridSlots(length,closed));
  const rows=surface.parts.flatMap(({rows},i)=>i ? rows.slice(1) : rows);
  const nodes:Marker[]=[], grid:{s:number;offset:number;width:number}[]=[];
  for (let i=0;i<slots;i++) {
    const car=places?.cars[i],s=car?.s ?? (own ? start-own.first-i*own.step : start-4-i*8);
    const {node,width}=frame(deck,s);
    // Without a pit lane each pit shares its corresponding grid slot, as on a mapped route.
    const offset=car?.offset ?? (own ? (i%own.columns+.5)/own.columns-.5 : width>=5.2 ? (i%2 ? 1 : -1)*(width+2.6)/(6*width) : 0);
    grid.push({s,offset,width});
    const spot=(name:string)=>car ? placed(name+i,car) : node(name+i,offset);
    const pit=spot("AC_PIT_");
    const yard=pits ? pits.yard : course?.pit;
    if (yard && (!pits || pits.open) && i<yard.slots) {
      // The stop is 12 m from the race edge, centred on the Song pit paving. The first car stands next to the way out.
      const f=pitAt(rows,yard,yard.centre+BAY*((yard.slots-1)/2-i));
      const p=f.at((pitSide(yard) ? 1 : -1)*(f.half+BOX),.15);
      pit.matrix=[...f.right.map(v=>-v),0,...f.up,0,...f.forward,0,p.x,p.h,p.z,1];
    }
    nodes.push(spot("AC_START_"),pit,centreGuide(node("M2_GRID_"+i,0),rows,s));
  }
  nodes.push(places?.solo ? placed("AC_HOTLAP_START_0",places.solo) : frame(deck,start-4).node("AC_HOTLAP_START_0",0));
  function gate(name:string,s:number) {
    const {node,width}=frame(deck,s), [left,right]=gateReach(rows,s,pits===undefined ? course?.pit : pits?.yard,pits?.ways);
    nodes.push(node(name+"_L",-left/width),node(name+"_R",right/width));
  }
  if (places) {
    const line=(name:string,p:PlacedGrid["start"])=>nodes.push(placed(name+"_L",p.left),placed(name+"_R",p.right));
    line(closed ? "AC_TIME_0" : "AC_AB_START",places.start);
    if (!closed && places.finish) line("AC_AB_FINISH",places.finish);
    places.splits.forEach((g,i)=>line("AC_TIME_"+(i+1),g));
  } else if (closed) {
    for (let i=0;i<3;i++) gate("AC_TIME_"+i,length*i/3);
  } else {
    gate("AC_AB_START",start);
    gate("AC_AB_FINISH",finish);
  }
  return {nodes,slots,start,finish,grid,rows};
}
