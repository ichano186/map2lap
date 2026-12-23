import type {Ribbon,Row} from "../road";
import {FLOATS,Pieces,type Corner,type Cover,type Part} from "./cutting";
import type {Kept} from "./roadbed";
import {finish,type Slices} from "./slices";
import {ROW,type Frame,type locator,type origins} from "./deform";

/** What lies flat on the asphalt: lines, the dirt at its edges, starting boxes. It is laid this far above it, in metres, as in a build. */
export const FLAT=/^nocol_(road|grid)/, FLAT_M=.012;
/** Paint that reaches farther than this past the asphalt belongs to another road. */
const BESIDE=3;
/** A triangle whose corners lie farther apart along the road, in metres, was read at two passes of a road that comes back beside itself. */
const LONGEST=60;

/** A triangle in the road's own measure: its corners have the row along the opened road in place of x and the metres to the right of its
 * middle in place of z. */
interface Flat {mesh:number; face:number; corners:Corner[]; from:number; to:number}
export interface Lines {parts:readonly Part[]; byRow:Flat[][]}

/** Read what is painted on the opened road, once for all edits. Pure. */
export function readLines(parts:readonly Part[],{rows,count,step}:Frame,find:ReturnType<typeof locator>):Lines {
  const byRow:Flat[][]=Array.from({length:count},()=>[]);
  parts.forEach(({name,vertices:v,indices},mesh)=>{
    if (!FLAT.test(name)) return;
    for (let k=0;k<indices.length;k+=3) {
      const corners:Corner[]=[];
      for (let j=0;j<3;j++) {
        const at=indices[k+j]*FLOATS, hit=find(v[at],v[at+2]);
        if (!hit) break;
        const i=Math.min(Math.floor(hit[0]),count-2)*ROW, t=hit[0]-i/ROW, mix=(c:number)=>rows[i+c]*(1-t)+rows[i+ROW+c]*t;
        if (hit[1]>mix(5)+BESIDE) break;
        const corner=[...v.subarray(at,at+FLOATS)];
        corner[0]=hit[0];
        corner[2]=(v[at]-mix(0))*mix(3)+(v[at+2]-mix(2))*mix(4);
        corners.push(corner);
      }
      if (corners.length<3) continue;
      const along=corners.map(c=>c[0]), from=Math.min(...along), to=Math.max(...along);
      if ((to-from)*step>LONGEST) continue;
      const flat={mesh,face:k/3,corners,from,to};
      for (let i=Math.floor(from);i<=Math.min(count-1,Math.floor(to));i++) byRow[i].push(flat);
    }
  });
  return {parts,byRow};
}

/** The part of a polygon between two rows. Pure. */
function between(polygon:Corner[],from:number,to:number) {
  for (const [at,side] of [[from,1],[to,-1]] as const) {
    const out:Corner[]=[];
    polygon.forEach((p,i)=>{
      const q=polygon[(i+1)%polygon.length], a=(p[0]-at)*side, b=(q[0]-at)*side;
      if (a>=0) out.push(p);
      if (a*b<0) out.push(p.map((n,k)=>n+(q[k]-n)*a/(a-b)));
    });
    polygon=out;
  }
  return polygon;
}

/** Lay the lines of the opened road onto the edited one, piece by piece, so that none dips into a crest. New road gets those of the road it
 * continues. kept: pieces where the road still is what was built.
 * skip: meshes that are placed in another way. level: the height of the land beside the road.
 * hidden: by mesh number, the triangles they take the place of. Pure. */
export const relayLines=(...all:Parameters<typeof relayingLines>)=>finish(relayingLines(...all));
/** The same in slices. */
export function* relayingLines({parts,byRow}:Lines,surface:Ribbon,frame:Frame,was:ReturnType<typeof origins>,kept:Kept,level:(x:number,z:number,h:number,a:Row,b:Row)=>number|null,skip:(mesh:number)=>boolean=()=>false):Slices<{hidden:Map<number,Set<number>>; covers:Cover[]}> {
  interface Cell {a:Row; b:Row; from:number; to:number; same:boolean; turn:number}
  const cells:Cell[]=[], hidden=new Map<number,Set<number>>(), pieces=new Pieces(), {step,count}=frame;
  for (const {rows,gap} of surface.parts) {
    if (gap) continue;
    for (let j=1;j<rows.length;j++) {
      const a=rows[j-1], b=rows[j], length=b.s-a.s, inset=Math.min(.001,length/4), p=was(a.s+inset), q=was(b.s-inset);
      if (!p || !q || length<1e-6) continue;
      const way=(q.s-p.s)/(length-2*inset), cell={a,b,from:(p.s-way*inset)/step,to:(q.s+way*inset)/step,same:kept(a,b),turn:p.turn};
      // Where old road was joined to other old road, the piece between them has no lines of its own.
      if (Math.abs(way)>2 || Math.abs(way)<.5) continue;
      cells.push(cell);
    }
  }
  // Rows of the frame lie between those of the road. One stays if pieces that stay cover all of it.
  const covered=new Float64Array(count);
  for (const {from,to,same} of cells) if (same) {
    const low=Math.min(from,to), high=Math.max(from,to);
    for (let i=Math.max(0,Math.floor(low));i<=Math.min(count-1,Math.floor(high));i++) covered[i]+=Math.max(0,Math.min(high,i+1)-Math.max(low,i));
  }
  const lost=new Set<Flat>();
  byRow.forEach((flats,i)=>{ if (i<count-1 && covered[i]<.98) for (const flat of flats) if (flat.to>i+.01 && flat.from<i+.99 && !skip(flat.mesh)) lost.add(flat); });
  for (const {mesh,face} of lost) { if (!hidden.has(mesh)) hidden.set(mesh,new Set()); hidden.get(mesh)!.add(face); }
  if (!lost.size && cells.every(c=>c.same)) return {hidden,covers:[]};

  for (const {a,b,from,to,same,turn} of cells) {
    yield;
    const low=Math.min(from,to), high=Math.max(from,to), done=new Set<Flat>();
    for (let i=Math.max(0,Math.floor(low));i<=Math.min(count-1,Math.floor(high));i++) for (const flat of byRow[i]) {
      // Beside a changed piece only what was taken out has to come back.
      if (done.has(flat) || same && !lost.has(flat) || skip(flat.mesh)) continue;
      done.add(flat);
      const polygon=between(flat.corners,low,high);
      if (polygon.length<3) continue;
      const {name,material}=parts[flat.mesh];
      const laid=polygon.map(c=>{
        const t=Math.min(1,Math.max(0,(c[0]-from)/(to-from))), mix=(v:number,w:number)=>v+(w-v)*t, k=Math.min(Math.floor(c[0]),count-2)*ROW, u=c[0]-k/ROW;
        const rx=mix(a.right.x-a.x,b.right.x-b.x), ry=mix(a.right.y-a.y,b.right.y-b.y), half=Math.hypot(rx,ry) || 1, old=frame.rows[k+5]*(1-u)+frame.rows[k+ROW+5]*u;
        const off=Math.abs(c[2]), wide=turn*Math.sign(c[2])*(off<old ? off*half/old : off+half-old), out=c.slice();
        out[0]=mix(a.x,b.x)+rx/half*wide;
        out[2]=mix(a.y,b.y)+ry/half*wide;
        const edge=Math.max(-1,Math.min(1,wide/half)), asphalt=mix(a.h,b.h)-edge*mix(a.rise,b.rise);
        // Where the ground stays, so does the height of what lies on it.
        if (!same) out[1]=FLAT_M+(Math.abs(wide)<=half+.01 ? asphalt : level(out[0],out[2],asphalt,a,b) ?? asphalt);
        return out;
      });
      // Mirrored lines would face down.
      pieces.lay(name,material,flat.mesh,(to<from)!==(turn<0) ? laid.reverse() : laid);
    }
  }
  return {hidden,covers:yield* pieces.joining("_studio")};
}
