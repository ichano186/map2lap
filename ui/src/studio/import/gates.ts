import {curveAt,sectionAt} from "../curves";
import {markers,frame as deckAt,type Marker} from "../export/markers";
import type {Course as DesignCourse} from "../designCourse";
import {crossSection,isLap} from "../layout";
import {roadMesh} from "../pavement";
import type {Ribbon,RoadGuide} from "../road";
import {ends,stations,type Course,type Frame,type locator} from "./deform";

const START=/^(AC_(START|PIT)_\d+|M2_GRID_\d+|AC_HOTLAP_START_0|AC_(AB_START|TIME_0)_[LR])$/, FINISH=/^AC_AB_FINISH_[LR]$/, BETWEEN=/^AC_TIME_[12]_[LR]$/;
const PIT=/^AC_PIT_/, GATE=/^(?:nocol|\d*WALL)_gate_[a-z]+_(start|circuit|finish)/, BOX=/^nocol_grid_(\d+)/;
/** Painted boxes lie this far over the asphalt, and Studio lifts a starting car this far. */
const PAINT=.03, LIFT=.15;
/** Shorter than this a road has no room for a car and two lines. */
const SHORTEST=16;

/** Writes the new place of a corner into out. */
export interface Move {to:(x:number,y:number,z:number,out:number[])=>void; yaw:number}
/** moves: by mesh number, the gates and grid boxes that stand elsewhere now. gone: those without a place. marks: starting slots and timing
 * lines, made from the ones of the track. */
export interface Gates {moves:Map<number,Move>; gone:Set<number>; marks:(own:Marker[])=>Marker[]}

/** The road surface at a station, as a frame: its middle, driving direction, grade, cross slope and half the width. */
function standAt({plan,road,elevation}:Course,s:number) {
  const {i,t,position}=sectionAt(road,s), {direction}=curveAt(road.sections[i],t), {height,grade}=elevation.at(s), {width,bank}=crossSection(plan,i,t);
  return {x:position.x,z:position.y,h:height,fx:direction.x,fz:direction.y,grade,slope:Math.tan(bank*Math.PI/180),half:width/2};
}
type Stand=ReturnType<typeof standAt>;

/** Carry what stands on one place of the road to another: its height over the asphalt stays, and its distance to the edge. Pure. */
function carry(a:Stand,b:Stand,lift=(y:number,along:number,off:number)=>y-(a.h+a.grade*along-a.slope*off)):Move {
  return {yaw:Math.atan2(b.fz,b.fx)-Math.atan2(a.fz,a.fx),to:(x,y,z,out)=>{
    const dx=x-a.x, dz=z-a.z, along=dx*a.fx+dz*a.fz, off=-dx*a.fz+dz*a.fx, wide=Math.abs(off);
    const o=Math.sign(off)*(wide<a.half ? wide*b.half/a.half : wide+b.half-a.half);
    out[0]=b.x+along*b.fx-o*b.fz;
    out[1]=b.h+b.grade*along-b.slope*o+lift(y,along,off);
    out[2]=b.z+along*b.fz+o*b.fx;
  }};
}

/** The frame of a starting slot. Its height is that of the matrix. */
function slotAt(m:number[],half:number,lift:number):Stand {
  const d=Math.hypot(m[8],m[10]) || 1, fx=m[8]/d, fz=m[10]/d, across=-m[0]*fz+m[2]*fx;
  return {x:m[12],z:m[14],h:m[13]-lift,fx,fz,grade:m[9]/d,slope:across ? -m[1]/across : 0,half};
}

interface Own {names:readonly string[]; corners:(mesh:number)=>Float32Array; points:readonly Marker[]; opened:Course; frame:Frame; find:ReturnType<typeof locator>}

/** The places of the track's own timing lines along the opened road. */
function linesOf({points,frame,find}:Pick<Own,"points"|"frame"|"find">) {
  const own=new Map(points.map(p=>[p.name,p.matrix]));
  const station=(line:string)=>{
    const [l,r]=["_L","_R"].map(side=>own.get(line+side)), hit=l && r && find((l[12]+r[12])/2,(l[14]+r[14])/2);
    return hit ? Math.min(frame.length,hit[0]*frame.step) : null;
  };
  return {start:station(frame.lap ? "AC_TIME_0" : "AC_AB_START") ?? 0,finish:station("AC_AB_FINISH") ?? frame.length};
}

/** Where start and finish lie along the edited road, so that a design puts its gates there. Undefined where the road begins or ends elsewhere
 * now: its lines are those of a drawn road then. Pure. */
export function timingOf(track:Pick<Own,"points"|"frame"|"find">,course:Course):RoadGuide["line"] {
  const {frame}=track, kept=ends(frame,course), closed=isLap(course.plan), {length}=course.road;
  if (!length || !kept.start || !kept.finish && !closed) return undefined;
  const from=linesOf(track), at=stations(frame,course), start=at(from.start), finish=at(from.finish);
  if (!start || !closed && !finish) return undefined;
  return {start:start.s,finish:closed ? length : finish!.s};
}

/** Start, grid, timing lines and gates of an opened track where its road begins or ends elsewhere now. They stand as on every road drawn in
 * Studio, and look as the track's own. A design puts its own gates in their place and the cars into its pit lane. names, corners: of its meshes. Pure. */
export function regate(track:Own,course:Course,surface:Ribbon,design?:DesignCourse):Gates {
  const {names,points,opened,frame}=track, kept=ends(frame,course), {length}=course.road, closed=isLap(course.plan);
  const own=new Map(points.map(p=>[p.name,p.matrix])), startNames=kept.start ? null : START;
  const make=()=>{
    const deck=roadMesh(surface), made=markers({deck,closed,surface,course:design} as Parameters<typeof markers>[0]);
    // Routes of a build are timed twice on the way as well.
    if (!closed && own.has("AC_TIME_1_L")) for (const i of [1,2]) for (const [side,at] of [["L",-.5],["R",.5]] as const)
      made.nodes.push(deckAt(deck,deck.stations.at(-1)!*i/3).node("AC_TIME_"+i+"_"+side,at));
    return made;
  };
  const ours=(name:string)=>!!startNames?.test(name) || !kept.finish && FINISH.test(name) || BETWEEN.test(name);
  const marks=(moved:Marker[])=>{
    const all=new Map(make().nodes.map(n=>[n.name,n])), made=new Map([...all].filter(([name])=>ours(name)));
    const there=moved.flatMap(p=>{ if (!ours(p.name)) return [design?.pit && PIT.test(p.name) && all.get(p.name) || p]; const next=made.get(p.name); made.delete(p.name); return next ? [next] : []; });
    return [...there,...made.values()];
  };
  const same=kept.start && kept.finish, moves=new Map<number,Move>(), gone=new Set<number>(), made=length>=SHORTEST && !same ? make() : null;
  const placed=new Map(made?.nodes.map(n=>[n.name,n.matrix]));
  const from=linesOf(track);
  const nowAt=stations(frame,course);
  names.forEach((name,i)=>{
    const [,gate]=GATE.exec(name) ?? [], [,box]=BOX.exec(name) ?? [], side=gate==="finish" ? "finish" : "start";
    if (!gate && !box) return;
    if (gate && design?.gates) { gone.add(i); return; }
    if (kept[side]) {
      // The road can have become wider or have moved under a gate that stays.
      const now=length>0 && nowAt(from[side]);
      if (gate && now) {
        const a=standAt(opened,from[side]), b=standAt(course,now.s);
        if ((Object.keys(a) as (keyof Stand)[]).some(k=>Math.abs(a[k]-b[k])>1e-3)) moves.set(i,carry(a,b));
      }
      return;
    }
    if (gate && made && !(side==="finish" && closed)) moves.set(i,carry(standAt(opened,from[side]),standAt(course,side==="finish" ? made.finish : closed ? 0 : made.start)));
    else {
      const a=box && own.get("AC_START_"+box), b=box && placed.get("AC_START_"+box);
      if (!a || !b) { gone.add(i); return; }
      const v=track.corners(i), was=slotAt(a,1,0), level=(y:number,along:number,off:number)=>y-(was.h+was.grade*along-was.slope*off);
      let low=Infinity;
      for (let k=0;k<v.length;k+=11) { const dx=v[k]-was.x, dz=v[k+2]-was.z; low=Math.min(low,level(v[k+1],dx*was.fx+dz*was.fz,-dx*was.fz+dz*was.fx)); }
      moves.set(i,carry(was,slotAt(b,1,LIFT),(y,along,off)=>level(y,along,off)-low+PAINT));
    }
  });
  return {moves,gone,marks:same && !design?.pit ? own=>own : marks};
}

/** The driven line of an edited road: the middle of its rows. Pure. */
export const middleOf=({parts}:Ribbon)=>parts.flatMap(({rows},i)=>(i ? rows.slice(1) : rows).map(({x,y})=>({x,y})));
