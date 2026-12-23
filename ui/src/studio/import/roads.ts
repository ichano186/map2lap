import {unzipSync} from "fflate";
import type {Vec} from "../curves";
import {bandLine,cutBand,type Band} from "../band";
import type {Knot,Layout,Structure} from "../layout";
import {WIDTH} from "../project";
import type {TrackFile} from "./files";

/** Bridges closer together than this, in metres, are one, and a shorter one than SHORT_M is a culvert under the road. */
const JOINED_M=3, SHORT_M=3;

/** A road of the map as the build read it: its line on the plan, its built width, and the stretches that lie on another level as shares of its length. */
export interface MappedRoad {line:Vec[]; width:number; levels:[number,number,string][]}

/** The roads with a built width that the tiles of an installed track were made from. */
export async function mappedRoads(files:Map<string,TrackFile>) {
  const roads:MappedRoad[]=[], seen=new Set<string>();
  for (const [path,file] of files) {
    if (!/^data\/map2lap_editor\/.*\.zip$/.test(path)) continue;
    const tile=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>f.name==="tile.json"})["tile.json"];
    for (const f of JSON.parse(new TextDecoder().decode(tile)).features) {
      if (f.layer!=="roads" || !f.spec?.width || seen.has(f.id)) continue;
      seen.add(f.id);
      roads.push({line:f.geometry[0].map(([x,y]:number[])=>({x,y})),width:f.spec.width,levels:f.level_ranges ?? []});
    }
  }
  return roads;
}

/** The mapped width of the road under the route: the median over the route of the nearest road's built width. Pure. */
export function widthOf(roads:MappedRoad[],route:Vec[]) {
  const widths:number[]=[];
  for (let i=1;i<route.length;i+=Math.max(1,Math.floor(route.length/200))) {
    const x=(route[i-1].x+route[i].x)/2, y=(route[i-1].y+route[i].y)/2;
    let best=4, width=0;
    for (const road of roads) for (let k=1;k<road.line.length;k++) {
      const {x:ax,y:ay}=road.line[k-1], bx=road.line[k].x-ax, by=road.line[k].y-ay;
      const t=Math.min(1,Math.max(0,((x-ax)*bx+(y-ay)*by)/(bx*bx+by*by || 1))), d=Math.hypot(x-ax-t*bx,y-ay-t*by);
      if (d<best) { best=d; width=road.width; }
    }
    if (width) widths.push(width);
  }
  widths.sort((a,b)=>a-b);
  return Math.min(WIDTH[1],Math.max(WIDTH[0],widths[widths.length>>1] ?? 7));
}

/** The built width of the mapped road that each point of a line lies on. Null beside every road, and where the line turns from one
 * into another. Pure. */
export function widthsAlong(roads:MappedRoad[],line:Vec[]):(number|null)[] {
  const near=2.5, along=Math.cos(25*Math.PI/180);
  return line.map((p,i)=>{
    const a=line[Math.max(0,i-1)], b=line[Math.min(line.length-1,i+1)], dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy) || 1;
    let best=near, width:number|null=null;
    for (const road of roads) for (let k=1;k<road.line.length;k++) {
      const {x,y}=road.line[k-1], ux=road.line[k].x-x, uy=road.line[k].y-y, l=Math.hypot(ux,uy);
      if (Math.min(Math.abs(p.x-x),Math.abs(p.x-x-ux))>l+near || !l || Math.abs(ux*dx+uy*dy)<along*l*d) continue;
      const t=Math.min(1,Math.max(0,((p.x-x)*ux+(p.y-y)*uy)/(l*l))), off=Math.hypot(p.x-x-t*ux,p.y-y-t*uy);
      if (off<best) { best=off; width=road.width; }
    }
    return width;
  });
}

/** From where to where along the opened road, and what it runs on there. */
export type Stretch=[from:number,to:number,kind:Structure];

/** The stretches of the opened road on a bridge or in a tunnel, by their distance along it, in order. find: the nearest row of a place
 * and how far it is. Pure. */
export function structuresAlong(roads:MappedRoad[],rows:Float64Array,width:number,step:number,find:(x:number,z:number)=>[number,number]|null) {
  const out:Stretch[]=[], along=Math.cos(25*Math.PI/180);
  for (const {line,levels} of roads) {
    if (!levels.length) continue;
    const lengths=line.slice(1).map((p,i)=>Math.hypot(p.x-line[i].x,p.y-line[i].y)), whole=lengths.reduce((a,b)=>a+b,0) || 1;
    let before=0;
    lengths.forEach((length,i)=>{
      const from=before/whole, to=(before+length)/whole, ux=(line[i+1].x-line[i].x)/(length || 1), uy=(line[i+1].y-line[i].y)/(length || 1);
      before+=length;
      for (const [a,b,level] of levels) for (let s=Math.max(a,from)*whole;s<=Math.min(b,to)*whole;s+=1) {
        const d=s-from*whole, hit=find(line[i].x+ux*d,line[i].y+uy*d);
        if (!hit || hit[1]>2.5) continue;
        const r=Math.round(hit[0])*width;
        if (Math.abs(ux*rows[r+4]-uy*rows[r+3])<along) continue;
        const at=hit[0]*step, last=out.at(-1), kind=level==="tunnel" ? "tunnel" : "bridge";
        if (last && last[2]===kind && at>=last[0]-2 && at<=last[1]+2) { last[0]=Math.min(last[0],at); last[1]=Math.max(last[1],at); }
        else out.push([at,at,kind]);
      }
    });
  }
  // Two mapped roads can carry one bridge, and a short piece of land between two of them is no road of its own.
  return out.sort((a,b)=>a[0]-b[0]).reduce<Stretch[]>((all,[from,to,kind])=>{
    const last=all.at(-1);
    if (last && from<=last[1]+JOINED_M) {
      if (last[2]===kind) { last[1]=Math.max(last[1],to); return all; }
      from=last[1];
    }
    if (to-from>=SHORT_M) all.push([from,to,kind]);
    return all;
  },[]);
}

/** The opened road, a single band, with its bridges and tunnels as sections of their own. No row moves. Pure. */
export function withStructures(plan:Layout,stretches:readonly Stretch[]):Layout {
  const [start]=plan.nodes, end=plan.nodes[1] ?? start, nodes:Knot[]=[];
  let {nextId}=plan, rest=start.curve as Band, at=0, point:Knot=start;
  /** End the current section at a distance along the road. Closer than a metre to its beginning or the end of the road it stays whole. */
  const cut=(s:number)=>{
    const [first,last]=[rest.rows[0],rest.rows.at(-1)!], line=bandLine(rest,{x:first[0],y:first[1]},{x:last[0],y:last[1]}), t=(s-at)/line.length;
    if (s-at<1 || line.length-(s-at)<1) return false;
    const [before,after]=cutBand(line,t), [x,y]=after.rows[0];
    nodes.push({...point,curve:before});
    point={id:nextId++,x,y,curve:after};
    rest=after;
    at=s;
    return true;
  };
  for (const [from,to,structure] of stretches) {
    cut(from);
    point={...point,structure};
    // One that leads to the end of the road ends there.
    if (!cut(to)) break;
  }
  nodes.push({...point,curve:rest});
  return {...plan,nextId,nodes:plan.closed ? nodes : [...nodes,end]};
}

/** A short piece of a mapped road on the ground. road: tells the pieces of one road from those of another. */
export interface Beside {road:number; a:Vec; b:Vec; half:number}

/** The mapped roads on the ground without the opened one, in pieces. The road that leads on behind its ends is among them. Pure. */
export function besideRoads(roads:readonly MappedRoad[],rows:Float64Array,width:number,find:(x:number,z:number)=>[number,number]|null):Beside[] {
  const along=Math.cos(25*Math.PI/180);
  return roads.flatMap(({line,width:wide,levels},road)=>{
    const lengths=line.slice(1).map((p,i)=>Math.hypot(p.x-line[i].x,p.y-line[i].y)), whole=lengths.reduce((a,b)=>a+b,0) || 1, out:Beside[]=[];
    let before=0;
    lengths.forEach((length,i)=>{
      const {x,y}=line[i], ux=(line[i+1].x-x)/(length || 1), uy=(line[i+1].y-y)/(length || 1), n=Math.ceil(length/4);
      for (let k=0;k<n;k++) {
        const from=length*k/n, to=length*(k+1)/n, mid=(from+to)/2, share=(before+mid)/whole, hit=find(x+ux*mid,y+uy*mid), r=hit ? Math.round(hit[0])*width : 0;
        if (levels.some(([a,b])=>share>=a && share<=b) || hit && hit[1]<2.5 && Math.abs(ux*rows[r+4]-uy*rows[r+3])>along) continue;
        out.push({road,a:{x:x+ux*from,y:y+uy*from},b:{x:x+ux*to,y:y+uy*to},half:wide/2});
      }
      before+=length;
    });
    return out;
  });
}
