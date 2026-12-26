import type {FastDesign} from "../fastDesign";
import type {Kit} from "../model";
import type {HeightChange,Placement} from "../scenery";
import type {TerrainSites} from "../terrain";
import {POSE_SIZE,readScenery,scenePlacement,type SceneResource} from "./sceneryResource";
import {newAsphalt,occupied} from "./clearance";

interface Distribution {
  id:string;
  source:SceneResource;
  items:Placement[];
}
const distributions=new WeakMap<Kit,Distribution>();

/** Load the project's models once per worker. Moved objects keep using them under another design. */
export async function attachScene(kit:Kit,id?:string,read=readScenery) {
  const previous=distributions.get(kit);
  if (previous?.id===id) return;
  const source=id && await read(id);
  if (previous) {
    // Shared library models can still be in use by hand-placed objects.
    for (const {key,id} of previous.source.refs) if (key===id) delete kit.models[key];
    for (const key of Object.keys(previous.source.sheets)) if (key.startsWith("project/")) delete kit.sheets[key];
    distributions.delete(kit);
  }
  if (!id || !source) return;
  Object.assign(kit.models,source.models);
  Object.assign(kit.sheets,source.sheets);
  const items=Array.from(source.keys,(n,i)=>({...scenePlacement(source,i),ref:source.refs[n].id}));
  distributions.set(kit,{id,source,items});
}

/** Keep the original depth of roots and foundations, including tilted placements. Pure. */
function lifted(p:Placement,change:HeightChange) {
  const delta=change(p.x,p.z);
  if (!delta) return p;
  const next={...p,h:p.h+delta};
  if (p.pose) {
    next.pose=p.pose.slice();
    next.pose[13]+=delta;
  }
  return next;
}

/** Use the saved distribution until a Fast Design supplies one. Road furniture remains independent. Pure. */
export function initialScenery(kit:Kit,id:string|undefined,design:FastDesign|undefined,placed:Placement[],change?:HeightChange,sites?:TerrainSites) {
  if (!id || design) return placed;
  const saved=distributions.get(kit);
  if (!saved || saved.id!==id) throw new Error("The Blueprint's scenery is missing.");
  const {road,poses,keys,refs}=saved.source;
  const limit=sites?.limit,blocked=sites && newAsphalt(sites,road);
  const items=change || limit || blocked ? saved.items.map((p,i)=>{
    if (limit && !limit.inside(p.x,p.z,0)) return {...p,hidden:true};
    const item=change ? lifted(p,change) : p;
    if (!blocked || refs[keys[i]].role || !kit.models[p.key]) return item;
    const k=POSE_SIZE*i;
    return occupied(item,kit.models[p.key],blocked,poses[k+5],poses[k+6]) ? {...item,hidden:true} : item;
  }) : saved.items;
  return placed.length ? items.concat(placed) : items;
}
