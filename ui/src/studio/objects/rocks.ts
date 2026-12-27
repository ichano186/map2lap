import type {Kit} from "../model";
import type {Placement} from "../scenery";
import type {ModelSizes} from "../sceneryCatalog";
import type {TerrainSites} from "../terrain";
import type {CutRoad} from "./carve";
import {asphalt,tunnelHeights} from "./clearance";
import {fitPlacement} from "./conform";

const tunnels=new WeakMap<TerrainSites,CutRoad>();
/** The support test uses the road proper. Cut the wider tube the lining covers,
 * including both shoulders and any separate pit lanes below ground. */
export function rockTunnels(sites:TerrainSites):CutRoad|undefined {
  if (!sites.tunnel && !sites.lanes.some(l=>l.tunnel)) return;
  const cached=tunnels.get(sites);
  if (cached) return cached;
  const ceiling=tunnelHeights(sites);
  if (!ceiling.size) return;
  const points=sites.verges?.outer ?? sites.points,lanes=sites.lanes.map(l=>({...l,own:l.verges?.outer ?? l.own}));
  const outline={points,lanes,tunnel:sites.tunnel,clear:sites.clear};
  for (const [v,h] of tunnelHeights(outline)) ceiling.set(v,h);
  const road:CutRoad={current:asphalt(outline,undefined,ceiling),ceiling,fresh:()=>true};
  tunnels.set(sites,road);
  return road;
}

/** Fast Design has finished placing the stones. Fit each instance independently
 * so a buried foot never changes another copy of a shared model. */
export function guardRocks(items:Placement[],sites:TerrainSites,bank:ModelSizes) {
  const tubes=rockTunnels(sites);
  if (!tubes) return;
  for (let i=0;i<items.length;i++) {
    const p=items[i];
    if (p.layer!=="rocks" || p.hidden) continue;
    const model=bank[p.key] as Kit["models"][string];
    if (!(model?.ready?.length || model?.parts?.length)) continue;
    const fitted=fitPlacement(model,p,i,undefined,undefined,tubes);
    if (fitted!==p) items[i]={...fitted,ref:p.key};
  }
}
