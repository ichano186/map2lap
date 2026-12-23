import {pitWidth} from "../designCourse";
import type {FastDesign} from "../fastDesign";
import {CLEAR,type RoadGuide,type Row} from "../road";
import {roadside,type Roadside} from "../terrain";
import type {comparison} from "./deform";
import type {Stretch} from "./roads";

/** A place this close to the end of a bridge or tunnel of the track, in metres, still belongs to it. */
const JOINT=.5;

/** What has to be built along an edited road. The lists have an entry per row of its guide, for the piece from there to the next row.
 * kept: the build stays there as it is, or there is no road. bare: the land is not cut, below a bridge, above a tunnel and where the build
 * stays. piece: where a row of the road begins one, its place in the lists. grounds: road that lies on the land, whoever built it. gone: where the opened road has to make room, by its old distance. */
export interface Works {side:Roadside; kept:boolean[]; bare:boolean[]; grounds:boolean[]; piece:Map<Row,number>; gone:[number,number][]}

/** Compare the drawing with what the track has: road that lies as before, on the same bridge or in the same tunnel, stays as it was built.
 * Everything else is built like on a drawn track. was: the old place of a row. own: the track's bridges and tunnels. design: may put a pit lane beside the road. Pure. */
export function worksOf(surface:RoadGuide,was:ReturnType<typeof comparison>,own:readonly Stretch[],design?:FastDesign):Works {
  const old=new Map<Row,ReturnType<typeof was>>(), before=(row:Row)=>{ if (!old.has(row)) old.set(row,was(row)); return old.get(row)!; };
  const {parts}=surface, kindOf=(i:number)=>parts[i].bridge ? "bridge" : parts[i].tunnel ? "tunnel" : undefined;
  const stays=parts.map(({rows,edges,clear},i)=>{
    const kind=kindOf(i);
    // A tunnel with a height of its own is no longer the one that was built.
    return !!kind && !edges && clear===CLEAR && rows.every(row=>{
      const at=before(row);
      return !!at && at.off<.5 && own.some(([from,to,has])=>has===kind && at.s>=from-JOINT && at.s<=to+JOINT);
    });
  });
  // A bridge that is one for the driver is built as one, so no seam or portal stands in its middle.
  const first=parts[0]?.rows[0], last=parts.at(-1)?.rows.at(-1), lap=!!first && Math.hypot(first.x-last!.x,first.y-last!.y)<.01;
  for (let again=true;again;) {
    again=false;
    parts.forEach((_,i)=>{
      const j=i+1<parts.length ? i+1 : lap ? 0 : i;
      if (!kindOf(i) || kindOf(i)!==kindOf(j) || stays[i]===stays[j]) return;
      stays[i]=stays[j]=false;
      again=true;
    });
  }
  const side=roadside({...surface,parts:parts.map((part,i)=>stays[i] ? {...part,bridge:false,tunnel:false} : part)},0,design,surface);
  const {guide}=side.driving, n=guide.length, kept:boolean[]=[], bare:boolean[]=[], grounds:boolean[]=[], gone:[number,number][]=[], piece=new Map<Row,number>();
  const strips=(i:number)=>!!side.verges && [2*i,2*i+1,2*i+2,2*i+3].some(k=>side.verges!.rows[k].outer>1e-3) ||
    !!side.course?.pit && [guide[i],guide[i+1]].some(row=>pitWidth(side.course!.pit!,row.s)>0);
  parts.forEach(({rows,gap},i)=>{
    const kind=kindOf(i);
    for (let j=1;j<rows.length;j++) {
      const a=before(rows[j-1]), b=before(rows[j]), at=a && b && (a.s+b.s)/2, k=kept.length;
      const over=at!==null && own.some(([from,to])=>at>from && at<to), same=!!a?.same || !!b?.same;
      const stay=gap || stays[i] || !kind && same && !over && !strips(k);
      piece.set(rows[j-1],k);
      kept.push(stay);
      bare.push(stay || !!kind);
      grounds.push(!gap && !kind);
      if (stay || a===null || b===null || !kind && !over) continue;
      const from=Math.min(a.s,b.s), to=Math.max(a.s,b.s), prior=gone.at(-1);
      // Over the start of a lap both places lie at different ends of the old road.
      if (to-from>50) continue;
      if (prior && from<=prior[1]+.05 && to>=prior[0]-.05) { prior[0]=Math.min(prior[0],from); prior[1]=Math.max(prior[1],to); }
      else gone.push([from,to]);
    }
  });
  for (const list of [kept,bare]) while (list.length<n) list.push(true);
  while (grounds.length<n) grounds.push(false);
  return {side,kept,bare,grounds,piece,gone};
}
