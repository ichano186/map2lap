import {validColour} from "./landscape";
import type {FastDesign} from "./fastDesign";
import type {Kit,Part} from "./model";
import {STRIPS} from "./pavement";
import {channels,parsed,tinted} from "./terrainPalette";
import type {RoadTile} from "./terrainSkin";

/** What the road can be paved with. The grip stays that of asphalt. */
export const PAVES=["asphalt","dark","racing","bleached","patched","cracked","concrete","setts","gravel","dirt"] as const;
export type Pave=typeof PAVES[number];
/** The mean colour of each scan. */
const means:Record<Pave,number>={asphalt:0x5a5956,dark:0x3b3b39,racing:0x474747,bleached:0x696459,patched:0x615c52,cracked:0x565553,concrete:0x716d62,
  setts:0x6a645b,gravel:0x8e877a,dirt:0x79684d};
const EDGES=["none","solid","dashed"] as const,CENTRES=["none","dashed","solid","double"] as const,COLOURS=["white","yellow"] as const;
export interface RoadLines {edge:typeof EDGES[number]; centre:typeof CENTRES[number]; edgeColour:typeof COLOURS[number]; centreColour:typeof COLOURS[number]}
export const DEFAULT_LINES:RoadLines={edge:"solid",centre:"dashed",edgeColour:"white",centreColour:"white"};
const BARE:readonly Pave[]=["setts","gravel","dirt"];
/** The lines that show: those that the author chose, else what is usual on the surface. Pure. */
export const linesOf=({surface="asphalt",lines}:RoadLook={}):RoadLines=>lines ?? (BARE.includes(surface) ? {...DEFAULT_LINES,edge:"none",centre:"none"} : DEFAULT_LINES);
/** surface: without it a design paves the road and paints its lines, and without a design it is asphalt. colour: tints the surface. */
export interface RoadLook {surface?:Pave; colour?:`#${string}`; lines?:RoadLines}

/** Pure. */
export const validLook=(look:RoadLook)=>!!look && typeof look==="object" && (look.surface===undefined || PAVES.includes(look.surface)) && (look.colour===undefined || validColour(look.colour)) &&
  (look.lines===undefined || !!look.lines && EDGES.includes(look.lines.edge) && CENTRES.includes(look.lines.centre) && COLOURS.includes(look.lines.edgeColour) && COLOURS.includes(look.lines.centreColour));
/** Whether the surface and lines of the author show, not those of a design. Pure. */
export const ownRoad=(design:FastDesign|undefined,look:RoadLook|undefined)=>!design || !!look?.surface;
/** The colour of the road from afar. Pure. */
export const roadColour=({surface="asphalt",colour}:RoadLook={})=>colour ? parsed(colour) : means[surface];

/** The scan of the road. A design still decides whether it is wet and what its pit lane looks like. Pure. */
export function roadTile({surfaces,roads}:Pick<Kit,"surfaces"|"roads">,design:FastDesign|undefined,look:RoadLook|undefined):RoadTile|undefined {
  const theirs=design && roads?.[design.world];
  if (!ownRoad(design,look)) return theirs;
  const pave=look?.surface ?? "asphalt",tile=surfaces?.[pave];
  return tile && {...tinted(tile,means[pave],look?.colour),mean:channels(means[pave]),wet:theirs?.wet,pit:theirs?.pit};
}

/** Metres: the width of a line, from the edge of the road to it, and between the two of a double one. As the lines of the pit lane (pitWays.ts). */
const LINE=.16,INSET=.18,APART=.14;
/** Below the starting places and the start line, which lie three centimetres high and may cross it. */
const LIFT=.02;
/** Metres painted and metres from one dash to the next. */
const DASH={centre:[4,12],edge:[3,6]} as const;
/** How far a line may leave the road between two of its points, and how long it may go on without one. Metres. */
const SAG=.004,REACH=8;
const paints={white:{name:"White line",colour:[.80,.80,.78,1]},yellow:{name:"Yellow line",colour:[.73,.35,.025,1]}};

/** The rows that a line needs: most of the road's rows lie on a straight between their neighbours. Pure. */
function needed(p:Float32Array,first:number,end:number,s:Float32Array) {
  const columns=[0,STRIPS/2,STRIPS],kept=[first],stride=3*(STRIPS+1);
  const fits=(a:number,b:number)=>{
    for (let r=a+1;r<b;r++) for (const j of columns) {
      const t=(s[r]-s[a])/(s[b]-s[a] || 1);
      let off=0;
      for (let k=0;k<3;k++) { const c=3*j+k; off+=(p[r*stride+c]-p[a*stride+c]-t*(p[b*stride+c]-p[a*stride+c]))**2; }
      if (off>SAG**2) return false;
    }
    return true;
  };
  for (let r=first+1;r<end;r++) {
    const from=kept.at(-1)!;
    if (r===end-1) kept.push(r);
    else if (s[r+1]-s[from]>REACH || !fits(from,r+1)) kept.push(r);
  }
  return kept;
}

/** The painted lines of the road, one part per colour. lap: the road has no ends, so the dashes come out even. gone: the sections that are not drawn. Pure. */
export function lineStrips({position:p,normal:n,stations:s,ends}:{position:Float32Array;normal:Float32Array;stations:Float32Array;ends:readonly number[]},
                           {edge,centre,edgeColour,centreColour}:RoadLines,lap=false,gone?:readonly boolean[]):Part[] {
  const stride=3*(STRIPS+1),length=s.length ? s[s.length-1] : 0;
  const lists=new Map<RoadLines["edgeColour"],{position:number[];normal:number[];indices:number[]}>();
  /** One row across a line, from a to b metres off the middle (or off an edge), at a share t between two rows. */
  function row(out:{position:number[];normal:number[]},i:number,j:number,t:number,side:number,a:number,b:number) {
    const at=(data:Float32Array,column:number,k:number)=>data[i*stride+3*column+k]*(1-t)+data[j*stride+3*column+k]*t;
    const wide=Math.hypot(at(p,STRIPS,0)-at(p,0,0),at(p,STRIPS,2)-at(p,0,2)) || 1;
    for (const v of [a,b]) {
      const u=Math.max(0,Math.min(STRIPS-1e-6,((side<0 ? v : side>0 ? wide+v : wide/2+v)/wide)*STRIPS)),c=Math.floor(u),f=u-c;
      const up=[0,1,2].map(k=>at(n,c,k)*(1-f)+at(n,c+1,k)*f),size=Math.hypot(...up) || 1;
      for (let k=0;k<3;k++) {
        out.position.push(at(p,c,k)*(1-f)+at(p,c+1,k)*f+up[k]/size*LIFT);
        out.normal.push(up[k]/size);
      }
    }
  }
  const sections=ends.map((end,k)=>({end,first:k ? ends[k-1] : 0,gone:gone?.[k]})).filter(q=>!q.gone && q.end-q.first>1).map(q=>needed(p,q.first,q.end,s));
  function lay(colour:RoadLines["edgeColour"],side:number,a:number,b:number,dash?:readonly [number,number]) {
    if (!lists.has(colour)) lists.set(colour,{position:[],normal:[],indices:[]});
    const out=lists.get(colour)!,period=dash && (lap ? length/Math.max(1,Math.round(length/dash[1])) : dash[1]),on=dash && period!*dash[0]/dash[1];
    for (const rows of sections) {
      let open=false;
      const put=(i:number,j:number,t:number)=>{
        const k=out.position.length/3;
        row(out,i,j,t,side,a,b);
        if (open) out.indices.push(k-2,k-1,k,k,k-1,k+1);
        open=true;
      };
      for (let r=1;r<rows.length;r++) {
        const [i,j]=[rows[r-1],rows[r]],from=s[i],to=s[j],span=to-from;
        if (span<=0) continue;
        if (!period) { if (!open) put(i,j,0); put(i,j,1); continue; }
        for (let q=Math.floor(from/period);q*period<to;q++) {
          const start=Math.max(from,q*period),stop=Math.min(to,q*period+on!);
          if (stop-start<1e-4) continue;
          // A dash that began before this row goes on.
          if (start>from || !open) { open=false; put(i,j,(start-from)/span); }
          put(i,j,(stop-from)/span);
          if (stop<to) open=false;
        }
      }
    }
  }
  if (edge!=="none") for (const side of [-1,1]) {
    const dash=edge==="dashed" ? DASH.edge : undefined;
    if (side<0) lay(edgeColour,side,INSET,INSET+LINE,dash);
    else lay(edgeColour,side,-INSET-LINE,-INSET,dash);
  }
  if (centre==="double") for (const a of [-APART/2-LINE,APART/2]) lay(centreColour,0,a,a+LINE);
  else if (centre!=="none") lay(centreColour,0,-LINE/2,LINE/2,centre==="dashed" ? DASH.centre : undefined);
  return [...lists].filter(([,q])=>q.indices.length).map(([colour,{position,normal,indices}])=>({position:Float32Array.from(position),normal:Float32Array.from(normal),
    indices:Uint32Array.from(indices),uv:new Float32Array(position.length/3*2),material:paints[colour]}));
}
