import {unzipSync} from "fflate";
import type {Vec} from "../curves";
import {WIDTH} from "../project";
import type {TrackFile} from "./files";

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
