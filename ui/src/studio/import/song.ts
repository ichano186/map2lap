import {worlds,type SongDesign} from "../../designCatalog";
import type {BandRow} from "../band";
import {chooseWorld,setGeneration} from "../landscape";
import {distance,minus,unit,type Vec} from "../curves";
import {USUAL_LANES,WIDTH,type Knot,type Layout} from "../layout";
import {readText,type TrackSource} from "./files";
import {readKn5,STRIDE} from "./kn5Read";
import {calmHeights,distances,routeOf} from "./line";

const FLOATS=STRIDE/Float32Array.BYTES_PER_ELEMENT;

/** The asphalt of a song's road, without the shoulders beside it. Tracks from before the racing deck call it a ride. */
const DECK=/^1ROAD_(deck_music|music_ride)(_\d+)?$/;
/** Metres to either side of the line in which the road is looked for: more than half of the widest one, six lanes of five metres. */
const BESIDE=24;
/** Squares in metres that tell a small triangle which cross sections it can meet. Older decks also have larger ones, which ask all around. */
const SQUARE=4;
/** Two pieces of road side by side belong together when they meet this closely, in metres across and in height. */
const JOINT=.05, STEP=.5;
/** Lanes in metres: of a Circuit, and of a Route or a Highway (songcourse.CIRCUIT_LANE and ROUTE_LANE). */
const CIRCUIT_LANE=5, ROUTE_LANE=4;
/** A stretch with its own number of lanes is at least this long, in metres. A road that opens two lanes at once is three wide for a moment. */
const SHORTEST=20;
/** The steepest cross slope that a drawing can hold, as for a road from the map. */
const STEEPEST=.12;

interface Across {width:number; height:number; slope:number}

/** The road at each point of its line: how wide it is, its height in the middle, and its cross slope, positive where the left edge is the higher
 * one. NaN where there is none. decks: vertices and triangles of the asphalt. first: the height at the start, which tells the road from another
 * one above or below it. Pure. */
export function acrossRoad(decks:readonly {vertices:Float32Array;indices:Uint16Array}[],line:Vec[],first:number):Across[] {
  const cells=new Map<number,number[]>(), cuts=line.map(():number[][]=>[]), key=(x:number,y:number)=>x*1e6+y;
  const ways=line.map((_,i)=>unit(minus(line[Math.min(line.length-1,i+1)],line[Math.max(0,i-1)])));
  const px=line.map(p=>p.x), py=line.map(p=>p.y), wx=ways.map(w=>w.x), wy=ways.map(w=>w.y);
  line.forEach((p,i)=>{
    const at=key(Math.floor(p.x/BESIDE),Math.floor(p.y/BESIDE)), cell=cells.get(at);
    if (cell) cell.push(i); else cells.set(at,[i]);
  });
  const around=(x:number,y:number)=>[-1,0,1].flatMap(i=>[-1,0,1].flatMap(j=>cells.get(key(Math.floor(x/BESIDE)+i,Math.floor(y/BESIDE)+j)) ?? []));
  /** The points whose cross section can go through a triangle that has a corner in this square and no side longer than the square. */
  const near=new Map<number,number[]>(), within=(cx:number,cy:number)=>{
    const at=key(cx,cy), x=(cx+.5)*SQUARE, y=(cy+.5)*SQUARE;
    let all=near.get(at);
    if (!all) near.set(at,all=around(x,y).filter(n=>Math.abs((x-px[n])*wx[n]+(y-py[n])*wy[n])<=SQUARE*(Math.SQRT2+Math.SQRT1_2)));
    return all;
  };
  // A new song has millions of triangles, so this loop makes no arrays before it has found one that a cross section goes through.
  for (const {vertices:v,indices} of decks) {
    let cx=NaN, cy=NaN, close:number[]=[];
    for (let k=0;k<indices.length;k+=3) {
      const a=indices[k]*FLOATS, b=indices[k+1]*FLOATS, c=indices[k+2]*FLOATS, x=Math.floor(v[a]/SQUARE), y=Math.floor(v[a+2]/SQUARE);
      const small=Math.max(Math.abs(v[b]-v[a]),Math.abs(v[b+2]-v[a+2]),Math.abs(v[c]-v[a]),Math.abs(v[c+2]-v[a+2]))<=SQUARE;
      if (small && (x!==cx || y!==cy)) close=within(cx=x,cy=y);
      for (const n of small ? close : around(v[a],v[a+2])) {
        const p=(v[a]-px[n])*wx[n]+(v[a+2]-py[n])*wy[n], q=(v[b]-px[n])*wx[n]+(v[b+2]-py[n])*wy[n], r=(v[c]-px[n])*wx[n]+(v[c+2]-py[n])*wy[n];
        if (p>0 && q>0 && r>0 || p<0 && q<0 && r<0) continue;
        // Where the cross section enters and leaves this triangle: metres to the right, and the height there.
        const ends:number[][]=[];
        for (const [from,to,s,t] of [[a,b,p,q],[b,c,q,r],[c,a,r,p]]) {
          if (s===t || s*t>0) continue;
          const u=s/(s-t), at=(d:number)=>v[from+d]+u*(v[to+d]-v[from+d]);
          ends.push([(at(2)-py[n])*wx[n]-(at(0)-px[n])*wy[n],at(1)]);
        }
        if (ends.length<2) continue;
        ends.sort((a,b)=>a[0]-b[0]);
        cuts[n].push([...ends[0],...ends.at(-1)!]);
      }
    }
  }
  let last=first;
  return cuts.map(pieces=>{
    const middle=pieces.filter(([from,,to])=>from<=JOINT && to>=-JOINT).map(([from,a,to,b])=>to-from>1e-6 ? a+(b-a)*Math.max(0,Math.min(1,-from/(to-from))) : a);
    if (!middle.length) return {width:NaN,height:NaN,slope:NaN};
    const height=last=middle.reduce((a,b)=>Math.abs(b-last)<Math.abs(a-last) ? b : a);
    let left=[0,height], right=[0,height];
    pieces.sort((a,b)=>a[0]-b[0]);
    for (const [from,a,to,b] of pieces) if (to>right[0] && from<=right[0]+JOINT && Math.abs((to-from>1e-6 ? a+(b-a)*Math.max(0,(right[0]-from)/(to-from)) : a)-right[1])<STEP) right=[to,b];
    pieces.sort((a,b)=>b[2]-a[2]);
    for (const [from,a,to,b] of pieces) if (from<left[0] && to>=left[0]-JOINT && Math.abs((to-from>1e-6 ? a+(b-a)*Math.min(1,(left[0]-from)/(to-from)) : b)-left[1])<STEP) left=[from,a];
    const width=right[0]-left[0];
    return {width,height,slope:width>0 ? (left[1]-right[1])/width : NaN};
  });
}

/** How wide one lane is: whichever of the two widths that song roads have fits the road better. closed decides where both fit. Pure. */
export function laneWidth(widths:readonly number[],closed:boolean) {
  const miss=(lane:number)=>widths.reduce((sum,w)=>sum+Math.abs(w/lane-Math.round(w/lane)),0)/(widths.length || 1);
  const circuit=miss(CIRCUIT_LANE), route=miss(ROUTE_LANE);
  return Math.abs(circuit-route)<.01 ? closed ? CIRCUIT_LANE : ROUTE_LANE : circuit<route ? CIRCUIT_LANE : ROUTE_LANE;
}

/** The stretches with a whole number of lanes, by their first and last row. Between two of them lanes open or close. Pure. */
export function laneRuns(widths:readonly number[],lane:number,s:readonly number[]) {
  const runs:{from:number;to:number;lanes:number}[]=[];
  widths.forEach((w,i)=>{
    const lanes=Math.max(1,Math.round(w/lane)), last=runs.at(-1);
    if (Math.abs(w-lanes*lane)>.05) return;
    if (last?.lanes===lanes && last.to===i-1) last.to=i;
    else runs.push({from:i,to:i,lanes});
  });
  const long=runs.filter(r=>s[r.to]-s[r.from]>=SHORTEST), joined:typeof runs=[];
  for (const run of long) {
    const last=joined.at(-1);
    if (last?.lanes===run.lanes) last.to=run.to;
    else joined.push({...run});
  }
  return joined;
}

/** The road of a song track as a drawing in the world that the song has. Its land and scenery are Studio's own, so every tool works on it as
 * on any drawing. The music stays with the song track. Null for any other track. */
export async function songDrawing({name,files}:TrackSource):Promise<Layout|null> {
  const ui=JSON.parse((await readText(files.get("ui/ui_track.json"))).replace(/^\uFEFF/,"") || "{}") as Record<string,unknown>;
  if (!Object.keys(ui).some(key=>key.startsWith("map2lap_music_"))) return null;
  const main=files.get(name+".kn5"), mapped=routeOf(await readText(files.get("data/map2lap_route.txt"))), closed=ui.run==="free";
  if (!main || mapped.length<3) throw new Error("This song track has no saved road.");
  const {meshes,points,body,bodyAt}=await readKn5(main,DECK);
  if (!meshes.length) throw new Error("The road of this song track was not found in its KN5 file.");
  const decks=meshes.map(m=>({vertices:new Float32Array(body.slice(m.at-bodyAt,m.at-bodyAt+m.vertices*STRIDE)),
    indices:new Uint16Array(body.slice(m.indexAt-bodyAt,m.indexAt-bodyAt+m.indices*2))}));
  const line=closed && distance(mapped[0],mapped.at(-1)!)>.01 ? [...mapped,mapped[0]] : mapped, s=distances(line);
  const found=acrossRoad(decks,line,points.find(p=>p.name==="AC_START_0")?.matrix[13] ?? 0);
  const heights=calmHeights(found.map(f=>f.height),s,closed), slopes=calmHeights(found.map(f=>f.slope),s,closed);
  // Not smoothed: lanes open within a few metres, and their width is exact.
  let known=found.find(f=>f.width>0)?.width;
  if (!heights || !slopes || !known) throw new Error("The road of this song track does not lie on its saved route.");
  const widths=found.map(f=>known=Math.min(WIDTH[1],Math.max(WIDTH[0],f.width>0 ? f.width : known!)));
  const lane=laneWidth(widths,closed), runs=laneRuns(widths,lane,s), usual=usualLanes(runs,s);
  const round=(v:number,digits:number)=>Number(v.toFixed(digits));
  const rows=line.map((p,i):BandRow=>[round(p.x,3),round(p.y,3),round(heights[i],3),round(s[i],5),round(widths[i],3),
    round(Math.max(-STEEPEST,Math.min(STEEPEST,slopes[i])),5)]);
  const world=ui.map2lap_music_world as SongDesign;
  return {version:1,name:String(ui.name ?? name).slice(0,120),closed,width:usual*lane,levels:[],...knots(rows,runs,closed),
    ...usual!==USUAL_LANES && {paving:{lanes:usual}},...Object.hasOwn(worlds,world) && {fastDesign:setGeneration(chooseWorld(undefined,world),true)}};
}

/** The number of lanes that most of the road has. Pure. */
function usualLanes(runs:ReturnType<typeof laneRuns>,s:readonly number[]) {
  const metres=new Map<number,number>();
  for (const {from,to,lanes} of runs) metres.set(lanes,(metres.get(lanes) ?? 0)+s[to]-s[from]);
  return [...metres].sort((a,b)=>b[1]-a[1])[0]?.[0] ?? USUAL_LANES;
}

/** The road as bands, with a point wherever lanes begin or end to open or close. Pure. */
function knots(rows:BandRow[],runs:ReturnType<typeof laneRuns>,closed:boolean):{nodes:Knot[];nextId:number} {
  const last=rows.length-1, at=([x,y]:BandRow)=>({x,y});
  const cuts=runs.length>1 ? runs.flatMap(({from,to,lanes},i)=>[{row:i ? from : 0,lanes},{row:i<runs.length-1 ? to : last,lanes}]) : [{row:0,lanes:undefined},{row:last,lanes:undefined}];
  // The direction at a point, the same on both sides of it. A lap goes on past its first row.
  const way=(row:number)=>unit(minus(at(rows[row<last ? row+1 : closed ? 1 : last]),at(rows[row ? row-1 : closed ? last-1 : 0])));
  const nodes=cuts.slice(0,-1).map(({row,lanes},i):Knot=>({...at(rows[row]),id:i+1,...lanes!==undefined && {lanes},
    curve:{kind:"band",rows:rows.slice(row,cuts[i+1].row+1),ends:[way(row),way(cuts[i+1].row)]}}));
  if (closed) return {nodes,nextId:nodes.length+1};
  const {lanes}=cuts.at(-1)!;
  return {nodes:[...nodes,{...at(rows[last]),id:nodes.length+1,...lanes!==undefined && {lanes},curve:{kind:"auto"}}],nextId:nodes.length+2};
}
