import {gates,worlds,type SongDesign} from "../designCatalog";
import {boats} from "./coast";
import {LAYER_NAMES,SCENERY_NAMES,type DesignLayer,type SceneryLayer} from "./fastDesign";
import {accessRail,forestModels,railOptions,runoffKeys,SCENERY,stopModels,type Kind} from "./sceneryCatalog";

const defaults:Record<Kind,DesignLayer>={
  front:"buildings",building:"buildings",grove:"vegetation",pasture:"animals",stone:"rocks",air:"aircraft",verge:"props",
};

/** Group by subject independently of placement. A cactus on a rocky slope is still vegetation. Pure. */
export function designLayers(world:SongDesign) {
  const {layers,lamp,structures,subjects}=worlds[world];
  const models=new Map<string,DesignLayer>();
  for (const {kind,models:keys,runoff} of layers) {
    if (keys) for (const key of keys) models.set(key,defaults[kind]);
    else for (const [role,[count,subject]] of Object.entries(runoff)) {
      for (const key of runoffKeys(world,role,count)) models.set(key,subject);
    }
  }
  for (const [layer,keys] of Object.entries(subjects ?? {})) {
    for (const key of keys) models.set(key,layer as DesignLayer);
  }
  for (const key of forestModels(world)) models.set(key,"vegetation");
  if (world==="redwood") for (const key of stopModels) if (!models.has(key)) models.set(key,"props");
  if (world==="morocco") models.set("medina:boat","props");
  for (const key of boats(world)) models.set(key,"props");
  const groups=new Set(models.values());
  const scenery=(Object.keys(SCENERY_NAMES) as SceneryLayer[]).filter(layer=>groups.has(layer));
  const roadside:DesignLayer[]=["barriers","gates","pits"];
  if (lamp || structures.lamps?.length) roadside.push("lights");
  if (structures.type!=="none") roadside.push("tunnels");
  return {scenery,roadside,models};
}

export function layerLabel(world:SongDesign,layer:DesignLayer) {
  return worlds[world].labels?.[layer] ?? LAYER_NAMES[layer];
}

export function modelLayers(world:SongDesign) {
  const {models}=designLayers(world);
  models.set(accessRail(world),"barriers");
  for (const key of railOptions(world).flat()) models.set(key,"barriers");
  if (world==="touge" || world==="grandprix") for (const key of worlds[world].structures.models!) models.set(key,"barriers");
  if (world==="grandprix") for (const key of gates[worlds[world].gate].models) models.set(key,"gates");
  for (const {key} of worlds[world].structures.crossings ?? []) models.set(key,"gates");
  const lamp=SCENERY[world].lamp;
  if (lamp) models.set(lamp,"lights");
  return models;
}
