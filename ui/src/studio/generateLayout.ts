import {bridgeOver, COVER, crossings, DECK, HEADROOM, reachOver, TUBE, VERGE, type Crossing} from "./bridges";
import {RAMP} from "./decks";
import {ribbon} from "./road";
import {angle, distance, minus, mix, mul, plus, project, right, sectionAt, unit, type Route, type Vec} from "./curves";
import {USUAL_LANES, blank, trace, type Knot, type Layout, type Structure} from "./layout";
import {profile, setLevel} from "./profile";
import {placementRandom} from "./scenerySites";
import {GRID, joinedPit, startRoom, startShape} from "./startPit";
import type {ElevationProfile} from "../types";

export interface GeneratorOptions {
  closed:boolean;
  length:number;
  width:number;
  lanes?:number; // the usual number without it
  style:"fast"|"balanced"|"technical";
  corners?:number;
  crossing?:"auto"|"none"|Structure;
  grade:number;
  hills?:number;
  /** The way a route runs. Hills go up and down alike without it, as they do on every circuit. */
  trend?:"up"|"down";
  /** Maximum grade in percent of the short stretches against the trend. None without it. */
  counter?:number;
  seed:number;
}

export const DEFAULT_TRACK:GeneratorOptions={closed:true,length:4200,width:12,style:"balanced",grade:6,hills:3,seed:1};
/** The grades of the song routes (`_profile` in track/songroute.py). Those with a trend are for routes only. */
const PROFILES:Record<ElevationProfile,Pick<GeneratorOptions,"grade"|"trend"|"counter">>={
  mountain:{grade:16,trend:"up",counter:4},
  downhill:{grade:12,trend:"down",counter:4},
  alpine:{grade:12},
  extreme:{grade:18},
  flat:{grade:1},
};

/** The settings of a song track's elevation profile, or nothing where a lap would not end at the height of its start.
 * A hill per 1.4 km leaves some 700 m from crest to dip, so that even 18% does not throw the car off a short track. Pure. */
export function elevationOf(name:ElevationProfile,{closed,length}:Pick<GeneratorOptions,"closed"|"length">) {
  const {grade,trend,counter}=PROFILES[name];
  if(closed && trend) return;
  return {grade,trend,counter,hills:Math.min(8,Math.max(1,Math.round(length/1400)))};
}

// Below about 170 m per bend, a 20 m hairpin, its braking zone and the grid compete for space.
export const maxCorners=(length:number)=>Math.min(40,Math.floor(length/170));
// Neighbouring LCG seeds have almost the same first draw. Spread adjacent variations
// through the style's range and keep their shape independent of manual overrides.
function variation(seed:number) {
  const roll=placementRandom(19*seed+149);
  return {count:roll(),crossing:roll()};
}

/** Number of arcs for this variation, unless pinned by hand. Pure. */
export function cornerCount({style,length,corners,seed}:GeneratorOptions) {
  const max=maxCorners(length);
  if(corners!==undefined) return Math.min(max,corners);
  // Typical distance between bends, including the bend itself. Allow a quarter
  // either way so a fast course can still have a busy infield.
  const typical=length/{fast:420,balanced:300,technical:205}[style];
  const low=Math.max(6,Math.min(max-2,Math.round(typical*.75)));
  const high=Math.min(max,Math.max(low+2,Math.round(typical*1.25)));
  return low+Math.floor(variation(seed).count*(high-low+1));
}

function crossingChoice({seed,grade,crossing="auto"}:GeneratorOptions) {
  if(!grade || crossing==="none") return;
  if(crossing!=="auto") return crossing;
  // Roughly one lap or stage in three has two levels, split evenly by structure.
  const pick=variation(seed).crossing;
  return pick<.18 ? "bridge" : pick<.36 ? "tunnel" : undefined;
}

type Roll=()=>number;

/** A few long legs establish the outline. Two diagonals reserved for a crossing
 * stay straight as the loops on either side grow. The first leg always heads east. */
function outline(options:GeneratorOptions,crossed:boolean,roll:Roll) {
  const {closed,length}=options;
  const side=roll()<.5 ? -1 : 1;
  const point=(x:number,y:number)=>({x:1+x,y:y ? side*y : 0});
  // On a short lap the grid takes up a larger fraction of the perimeter.
  const grid=closed ? 1.4+roll()*2+3*(2000/length)**2 : 1;
  const points=[point(-grid,0),point(0,0)];
  if(crossed){
    const w=1.6+roll()*.9,h=1.7+roll()*.8;
    points.push(point(w,h),point(w+1+roll()*1.8,h*(.2+.6*roll())),point(w,0),point(0,h));
    if(!closed) points.push(point(-1-roll()*2,h+roll()*2),point(-2-roll()*3,h+2+roll()*2));
  } else if(closed){
    const depth=1+roll()*3,reach=roll()*2.5;
    points.push(point(reach,depth*(.2+.6*roll())),point(reach-roll()*grid,depth),
      point(-grid+roll()*grid*.6,depth*(.45+roll())),point(-grid-roll()*2,depth*.5));
  } else {
    // Let stages double back along a valley, describe a broad arc or head across it.
    const delta=(roll()-.5)*2.6;
    let heading=.3+roll();
    for(let i=0;i<5;i++){
      const leg=1+roll()*2;
      points.push(plus(points.at(-1)!,{x:leg*Math.cos(heading),y:side*leg*Math.sin(heading)}));
      heading+=delta+(roll()-.5)*1.6;
    }
  }
  return points;
}

/** Add bends to the longer legs first. A small deflection makes a sweeper, a
 * large one makes a dogleg. Reject a nearly straight join before it costs a retry. */
function develop(options:GeneratorOptions,n:number,crossed:boolean,roll:Roll,roughness:number) {
  const points=outline(options,crossed,roll), {closed}=options;
  const reserved=new Set(crossed ? [points[1],points[4]] : []);
  const count=n+(closed ? 0 : 2);
  for(let tries=0;points.length<count && tries<count*5;tries++){
    const m=points.length;
    let i=0,longest=0;
    for(let j=1;j<(closed ? m : m-1);j++){
      if(reserved.has(points[j])) continue;
      const weight=distance(points[j],points[(j+1)%m])*(.55+roll());
      if(weight>longest){longest=weight;i=j;}
    }
    const a=points[i],b=points[(i+1)%m];
    const bend=(roll()<.5 ? -1 : 1)*(.07+roughness*roll()*.43);
    const p=plus(mix(a,b,.32+roll()*.36),mul(right(minus(b,a)),bend));
    if(Math.abs(angle(minus(a,points[i-1]),minus(p,a)))<5) continue;
    if((closed || i+2<m) && Math.abs(angle(minus(b,p),minus(points[(i+2)%m],b)))<5) continue;
    points.splice(i+1,0,p);
  }
  return points;
}

/** Sweep around a centre in angular order so the return leg never cuts the outward one.
 * Reserve the long chord for the grid. */
function circuit(n:number,roll:Roll,roughness:number) {
  const aspect=1.05+roll()*.65,side=roll()<.5 ? -1 : 1;
  const points=[{x:-.86*aspect,y:.58},{x:.86*aspect,y:.58}];
  // Reduce the radial excursions on short angular steps so adjacent bends have room to turn.
  const amplitude=roughness*Math.min(.56,7/n);
  for(let i=1;i<n-1;i++){
    const a=.59-(Math.PI+1.18)*(i+(roll()-.5)*.54)/(n-1);
    const radius=1+(roll()*2-1)*amplitude;
    points.push({x:aspect*radius*Math.cos(a),y:Math.min(.5,radius*Math.sin(a))});
  }
  return points.map(p=>({x:p.x,y:p.y*side}));
}

/** Accumulate forward legs of varying length. Staying within a quarter turn of the main
 * heading prevents even a tight sequence of switchbacks from folding across itself. */
function route(n:number,roll:Roll,roughness:number) {
  const points=[{x:0,y:0},{x:1,y:0}];
  let side=roll()<.5 ? -1 : 1;
  for(let i=1;i<=n;i++){
    // Sometimes split a sweep into two turns with a short diagonal between them.
    const linked=i<n-1 && roll()<.33*roughness;
    const turn=i===n ? 0 : side*(.28+roll()*.98*roughness);
    if(linked) {
      const halfway=turn*.42,arm=.4+roll()*.32;
      points.push(plus(points.at(-1)!,{x:arm*Math.cos(halfway),y:arm*Math.sin(halfway)}));
      i++;
    }
    const leg=.65+roll()*.85;
    points.push(plus(points.at(-1)!,{x:leg*Math.cos(turn),y:leg*Math.sin(turn)}));
    side*=-1;
  }
  return points;
}

// The grid, the boxes beside the line and both ends of the pit lane fit on the start straight.
const {behind:BEHIND,ahead:AHEAD}=startRoom(GRID);
// A route has its whole start area on the first leg. The line of a lap divides the straight.
const straightOf=(closed:boolean)=>closed ? AHEAD : BEHIND+AHEAD;
/** Level road before the end: the grid of a lap, or the braking area of a route in metres. */
const levelEnd=(closed:boolean)=>closed ? BEHIND : 60;

/** Round each polygon vertex with a circle tangent to both legs. Leave some straight
 * between consecutive turns, then scale the exact arc lengths and straights together. */
function round(points:Vec[],options:GeneratorOptions,roll:Roll) {
  const {closed,length,width,style}=options, n=points.length, straight=straightOf(closed);
  const prev=(i:number)=>points[(i+n-1)%n],next=(i:number)=>points[(i+1)%n];
  const rest=points.slice(1).reduce((sum,p,i)=>sum+(i+2<n || closed ? distance(p,next(i+1)) : 0),0);
  // Size the first leg separately on routes. The two end points of a lap share a straight.
  if(!closed) {
    // Allow half of the first bend's outgoing leg for the arc trimmed off the straight.
    const extra=distance(points[1],points[2])/2;
    points[0]={x:1-(extra*length+rest*straight)/(length-straight),y:0};
  }
  const first=distance(points[0],points[1]);
  const metres=length/(rest+first);
  const reserve=(straight+(closed ? BEHIND : 0))/metres;
  if(closed && first<=reserve) return;
  // Keep the full road and both verges clear of non-neighbouring legs. The
  // deliberate crossing is in the middle of two long straights, away from vertices.
  for(let i=0;i<(closed ? n : n-1);i++){
    for(const p of points) if(p!==points[i] && p!==next(i) &&
      project(p,points[i],next(i)).distance*metres<width+2*VERGE) return;
  }
  const nodes:Knot[]=[];
  const put=(p:Vec,sweep?:number)=>nodes.push({...p,id:nodes.length+1,curve:sweep ? {kind:"arc",sweep} : {kind:"line"}});
  if(!closed) put(points[0]);
  for(let i=closed ? 0 : 1;i<(closed ? n : n-1);i++){
    const p=points[i],incoming=minus(p,prev(i)),outgoing=minus(next(i),p);
    const sweep=angle(incoming,outgoing);
    if(Math.abs(sweep)<4) return; // A slight drift would count as a corner but feel like a straight.
    const tangent=Math.tan(Math.abs(sweep)*Math.PI/360);
    const available=Math.min(distance(p,prev(i)),distance(p,next(i)));
    const share={fast:.44,balanced:.34,technical:.25}[style]*(.8+.35*roll());
    // A 20 m centreline radius leaves at least 12 m on the inside of a 16 m road.
    const need=20*tangent/metres;
    const cap=Math.min(.46*available,closed && i<2 ? (first-reserve)/2 : Infinity);
    if(need>cap) return;
    const trim=Math.min(cap,Math.max(need,share*available));
    put(minus(p,mul(unit(incoming),trim)),sweep);
    put(plus(p,mul(unit(outgoing),trim)));
  }
  if(closed) {
    // Begin partway along the straight, with the last bend ending behind the grid.
    const [entry,exit]=nodes.splice(0,2);
    nodes.push(entry,exit);
    nodes.unshift({...exit,id:nodes.length+1,x:exit.x+BEHIND/metres});
  } else put(points.at(-1)!);
  const plan:Layout={...blank(),name:(closed ? "Circuit " : "Route ")+options.seed,closed,width,nodes,nextId:nodes.length+1,...options.lanes && options.lanes!==USUAL_LANES && {paving:{lanes:options.lanes}}};
  const scale=length/trace(plan).length;
  const origin=nodes[0];
  plan.nodes=nodes.map(p=>({...p,...mul(minus(p,origin),scale)}));
  return plan;
}

const trendOf=({closed,trend}:GeneratorOptions)=>closed || !trend ? 0 : trend==="up" ? 1 : -1;
/** Mean slope of a cubic between two level marks. It is 1.5 times as steep in its middle. */
const meanSlope=(grade:number)=>grade/150;
type Mark=readonly [s:number,h:number];

/** Follow the trend from one level mark to another, with a short counter grade in every kilometre if there is one.
 * Returns the marks behind the first. Pure. */
function follow(from:number,to:number,h:number,options:GeneratorOptions,roll:Roll):Mark[] {
  const {grade,counter}=options,sign=trendOf(options);
  if(!counter) return [[to,h+sign*(to-from)*meanSlope(grade)]];
  const count=Math.max(1,Math.round((to-from)/1000)),size=(to-from)/count;
  return Array.from({length:count},(_,k)=>{
    const s=from+k*size,run=size*(.7+.1*roll());
    const top=h+sign*run*meanSlope(grade);
    h=top-sign*(size-run)*meanSlope(counter);
    return [[s+run,top],[s+size,h]] as const;
  }).flat();
}

/** Marks of crests and dips that each come near the maximum grade and end at the height of the start. Pure. */
function rolling(start:number,end:number,{grade,hills=3}:GeneratorOptions,roll:Roll):Mark[] {
  const count=2*hills;
  // Shift each crest and dip by up to a quarter of its interval. Even a pair
  // shifted towards each other retains half an interval for the change in grade.
  const at=Array.from({length:count+1},(_,k)=>start+(end-start)*(k===0 || k===count ? k : k+(roll()-.5)*.5)/count);
  const rise=at.slice(1).map((s,k)=>(s-at[k])*(.8+.2*roll()));
  const total=(odd:number)=>rise.reduce((sum,d,k)=>k%2===odd ? sum+d : sum,0);
  // The longer way, up or down, gets gentler until both cancel out.
  const sums=[total(0),total(1)],both=Math.min(...sums);
  const steepest=Math.max(...rise.map((d,k)=>d*both/sums[k%2]/(at[k+1]-at[k])));
  let h=0;
  return at.map((s,k)=>{
    if(k) h+=(k%2 ? 1 : -1)*rise[k-1]*both/sums[(k-1)%2]*meanSlope(grade)/steepest;
    return [s,k===count ? 0 : h] as const;
  });
}

/** A route that changes its gradient about once per half kilometre without ever going the other way. Pure. */
function steady(start:number,end:number,options:GeneratorOptions,roll:Roll):Mark[] {
  const count=2*Math.max(1,Math.round((end-start)/1000));
  let h=0;
  return Array.from({length:count+1},(_,k)=>{
    if(k) h+=trendOf(options)*(k%2 ? 1 : .55+.25*roll());
    return [start+(end-start)*k/count,h] as const;
  });
}

/** Set the marks, given in any order. Behind the furthest one a route stays at its height. Pure. */
function setMarks(plan:Layout,road:Route,marks:readonly Mark[]) {
  for(const [s,h] of marks){
    const {i,t}=sectionAt(road,s);
    plan=setLevel(plan,i,t,h);
  }
  const [,finish]=marks.reduce((last,mark)=>mark[0]>last[0] ? mark : last);
  return finish ? setLevel(plan,plan.nodes.length-1,0,finish) : plan;
}

/** Grade the road between the level grid and the braking area at the finish. */
function elevate(plan:Layout,options:GeneratorOptions) {
  const {grade,seed,counter}=options;
  if(!grade) return plan;
  const road=trace(plan),roll=placementRandom(seed+73);
  const start=road.sections[0].length,end=road.length-levelEnd(plan.closed);
  if(!trendOf(options)) return setMarks(plan,road,rolling(start,end,options,roll));
  if(counter) return setMarks(plan,road,[[start,0],...follow(start,end,0,options,roll)]);
  // Marks along a steady trend are not level, so only the finished profile tells its steepest place.
  plan=setMarks(plan,road,steady(start,end,options,roll));
  const peak=Math.max(...profile(plan,road).spans.map(s=>Math.max(s.climb,-s.descent)));
  return {...plan,levels:plan.levels.map(mark=>({...mark,h:mark.h*grade/(100*peak)}))};
}

/** Two level passes linked by ramps. A cubic between horizontal ends peaks at
 * 1.5 times its mean slope. Reserve that run before fitting any other hills. Pure. */
function separate(plan:Layout,road:Route,pass:Crossing,kind:Structure,options:GeneratorOptions) {
  const {grade,seed,hills=3}=options,trend=trendOf(options);
  const [first,second]=[pass.upper,pass.lower].sort((a,b)=>a.s-b.s);
  const roll=placementRandom(seed+73);
  // Half a metre of margin above Studio's minimum free height or soil cover.
  const gap=(kind==="bridge" ? DECK+HEADROOM : TUBE+COVER)+.5;
  const raised=trend ? trend>0 : roll()<.5;
  const span={upper:raised ? second : first,lower:raised ? first : second,gap};
  const reach=reachOver(plan,span,road);
  // Cut only a straight. A cut through a bend would split a requested corner in two.
  for(const p of [first,second]){
    const part=road.sections[p.section];
    if(plan.nodes[p.section].curve.kind!=="line" || Math.min(p.s-part.s,part.s+part.length-p.s)<reach+1) return;
  }
  const start=road.sections[0].length,end=road.length-levelEnd(plan.closed);
  const a=first.s-reach,b=first.s+reach,c=second.s-reach,d=second.s+reach;
  // A ramp gains only some seven metres. At 18% it would be so short that a car takes off on its crest at 100 km/h.
  const slope=meanSlope(grade),run=gap/meanSlope(Math.min(grade,RAMP));
  if(a<=start || c-b<run || end-d<(trend ? 0 : run)) return;
  const marks:Mark[]=[[start,0]];
  if(trend) marks.push(...follow(start,a,0,options,roll));
  else marks.push([a,0]);
  const low=marks.at(-1)![1],high=low+(raised ? gap : -gap);
  marks.push([b,low],[c,high],[d,high]);
  if(trend) marks.push(...(end>d ? follow(d,end,high,options,roll) : []));
  else {
    marks.push([c-run,0],[d+run,0],[end,0]);
    // Each additional hill uses the largest remaining stretch of level ground.
    const windows=[[start,a],[b,c-run],[d+run,end]].map(([from,to])=>({from,length:to-from,count:0}));
    const space=(w:typeof windows[number])=>w.length/(w.count+1);
    for(let i=1;i<hills;i++) windows.sort((x,y)=>space(y)-space(x))[0].count++;
    for(const {from,length,count} of windows){
      if(!count) continue;
      const size=length/count;
      for(let j=0;j<count;j++){
        if(j) marks.push([from+j*size,0]);
        marks.push([from+(j+.5)*size,(raised ? 1 : -1)*size*slope*(.4+.1*roll())]);
      }
    }
  }
  return bridgeOver(setMarks(plan,road,marks),span,road,kind)?.plan;
}

/** Lay the grid and the pits of a new track as its author would, so that everything stays editable. They stand on the right, or on the left where
 * another part of the road comes too close. Null where neither side has room. Pure. */
function equip(plan:Layout) {
  const ready:Layout={...plan,grid:plan.closed ? GRID : {...GRID,laid:true}},road=trace(ready),height=profile(ready,road);
  for(const side of ["right","left"] as const){
    const made=joinedPit(ready,side);
    if(!startShape(made,road,height)!.problems.length) return made;
  }
  return null;
}

/** Make a new drawing in metres from the requested road and variation. Pure. */
export function generateLayout(options:GeneratorOptions):Layout {
  const roll=placementRandom(options.seed),n=cornerCount(options);
  const crossing=crossingChoice(options);
  const target=n+(options.closed ? 0 : 2);
  for(let attempt=0;attempt<80;attempt++){
    const roughness=1-attempt/100;
    const points=develop(options,n,!!crossing,roll,roughness);
    if(points.length!==target) continue;
    const plan=round(points,options,roll);
    if(!plan) continue;
    const road=trace(plan);
    const passes=crossings(ribbon(plan,road,profile(plan,road)));
    if(!crossing && !passes.length){
      const made=equip(elevate(plan,options));
      if(made) return made;
    }
    if(crossing && passes.length===1){
      const built=separate(plan,road,passes[0],crossing,options);
      const made=built && equip(built);
      if(made) return made;
    }
  }
  // With no room for both ramps, retry the same variation without a crossing.
  if(crossing) return generateLayout({...options,crossing:"none"});
  for(let attempt=0;attempt<80;attempt++){
    const roughness=Math.max(.15,1-attempt/60);
    const points=(options.closed ? circuit : route)(n,roll,roughness);
    const plan=round(points,options,roll),made=plan && equip(elevate(plan,options));
    if(made) return made;
  }
  // Dense grids can reject every irregular outline. Equal angles around the remaining
  // circle keep all 40 bends above four degrees and leave a long chord for the grid.
  const half=.85+roll()*.1;
  const regular=Array.from({length:n},(_,i)=>{
    const a=half+((i+n-1)%n)*(2*Math.PI-2*half)/(n-1);
    return {x:Math.sin(a),y:Math.cos(a)};
  });
  const points=options.closed ? regular : route(n,()=>.5,0);
  const plan=elevate(round(points,options,roll)!,options);
  return equip(plan) ?? plan;
}
