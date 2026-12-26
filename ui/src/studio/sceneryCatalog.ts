import {jungle,ocean,redwood} from "./songRules.json";
import {boats,coastalPlants} from "./coast";
import {BARRIERS,barrierModel} from "./dress";
import {gates,pits,tijuca,worldIds,worlds,type Kind,type SongDesign} from "../designCatalog";

export type {Kind};
export interface ModelSize {
  /** Width is already baked into the editable mesh. TreeFX applies it at each foot. */
  tree?: {name:string; width:number};
  size: [number,number,number];
  bottom: number;
  origin?: [number,number,number];
  middle?: number[]; // centre of its box, where that is not above the foot
}
export type ModelSizes=Record<string,ModelSize>;
export interface Layer {
  kind:Kind;
  spacing:number;
  keys:string[];
  scale:number;
}

/** Expand each material role in authored order. Song runoff uses these same counts. Pure. */
export function runoffKeys(world:SongDesign,role:string,count:number) {
  return Array.from({length:count},(_,i)=>"runoff:"+world+"_"+role+"_"+(i+1));
}

export function railOptions(world:SongDesign) {
  const {rail,roadsideRail,barriers,firstBarrier=0}=worlds[world];
  if (!barriers) return [[roadsideRail ?? rail!]];
  // A seeded Studio layout can start with the other style than the Song generator.
  return [firstBarrier,1-firstBarrier].map(i=>[1,2,3,"cap"].map(n=>"barriers:"+world+"_"+barriers[i]+"_"+n));
}

/** The layer order seeds placement, including the repeated entries that weight a model. Pure. */
function scenery(world:SongDesign) {
  const {lamp,layers}=worlds[world];
  return {rail:railOptions(world)[0][0],lamp,
    layers:layers.map(({kind,spacing,scale=1,models,runoff}):Layer=>({
      kind,spacing,scale,keys:models ?? Object.entries(runoff).flatMap(([role,[count]])=>runoffKeys(world,role,count)),
    }))};
}
export const SCENERY=Object.fromEntries(worldIds.map(id=>[id,scenery(id)])) as Record<SongDesign,ReturnType<typeof scenery>>;

/** Daylight streets use their own material. Broad landscape barriers would
 * block the access roads, so Song fits a narrow beam around each taper. Pure. */
export function accessRail(world:SongDesign) {
  const rail=worlds[world].rail;
  return rail && (rail.startsWith("streets:") || world==="grandprix") ? rail : "rail_panel";
}

/** The two broadleaf scans are already in the Alpine kit. All other species
 * use their original TreeFX names for the kit, the switches and export. Pure. */
export const treeKey=(role:string)=>"tree/"+role.replace(/^alpine_/,"");
export function forestModels(world:SongDesign) {
  if (world==="redwood") return [...redwood.trunks.map(role=>"redwood:"+role),
    treeKey(String(redwood.nearFir[0])),"redwood:arch","redwood:archb","tree/redwood_crown"];
  if (world==="jungle") return jungle.map(({role})=>"jungle:"+role);
  if (world==="favelas") return [...tijuca.canopy,...tijuca.understory].map(([role])=>treeKey(role));
  if (world==="morocco") return ["atlas_date","atlas_dateb","olive","acacia","dry_shrub"].map(treeKey);
  return coastalPlants(world).map(p=>treeKey(p.role));
}

export function railModel(key:string,world:SongDesign) {
  if ((world==="touge" || world==="grandprix") && worlds[world].structures.models?.includes(key)) return true;
  if (BARRIERS.some(([kind])=>barrierModel(kind,world)===key)) return true;
  return key===SCENERY[world].rail || key===accessRail(world) || key.startsWith("barriers:");
}

export const stopModels=new Set(Object.values(redwood.stops).flat().map(([role])=>"redwood_life:"+role));

/** Collect the same dependencies for the offline packer, preview and exporter. Pure. */
export function worldModels(world:SongDesign) {
  const {structures,gate,pit,stand,assemblies}=worlds[world];
  const {garage,side,wall,work,teams}=pits[pit];
  const {lamp,layers}=SCENERY[world];
  const keys=new Set([...railOptions(world).flat(),accessRail(world),...BARRIERS.map(([kind])=>barrierModel(kind,world)),...gates[gate].models,garage,wall,
    ...structures.models ?? [],...structures.lamps ?? [],...Object.values(assemblies ?? {}).flat(),
    ...layers.flatMap(l=>l.keys)]);
  for (const {key} of structures.crossings ?? []) keys.add(key);
  for (const roles of [structures.crowns,structures.roofs,structures.equipment]) {
    if (roles) for (const role of roles) keys.add("wasteland:"+role);
  }
  teams?.forEach((stand,i)=>{
    keys.add(stand);
    if (i) keys.add(garage+i);
  });
  for (const key of [side,work,stand,lamp]) if (key) keys.add(key);
  if (world==="ocean") for (const {role} of ocean) keys.add("ocean:"+role);
  if (world==="morocco") keys.add("medina:boat");
  if (world==="redwood") for (const key of stopModels) keys.add(key);
  for (const key of boats(world)) keys.add(key);
  for (const key of forestModels(world)) keys.add(key);
  return keys;
}
