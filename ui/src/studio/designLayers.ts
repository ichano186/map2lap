import type {SongDesign} from "../musicSettings";
import {LAYER_NAMES,type DesignLayer} from "./fastDesign";
import {railOptions,SCENERY,type Kind} from "./sceneryCatalog";

const defaults:Record<Kind,DesignLayer>={
  front:"buildings",building:"buildings",grove:"vegetation",pasture:"animals",stone:"rocks",air:"aircraft",verge:"props",
};

/** Placement rules describe which sites a model can use. A cactus can grow on scree and
 * the floating asteroids use the same aerial placement as the ships. Group by subject. Pure. */
function subject(key:string,kind:Kind):DesignLayer {
  if (key==="alpine_buzzard" || key==="mycelium:medusa") return "animals";
  if (/^(orbit\/rock|orbital:(debris|geode)|runoff:\w+_(boulders?|rock|chunks|serac|slabs|pumice|crystal|shards)_)/.test(key))
    return "rocks";
  if (/^(medina:aloe|souk:(agave|oleander|broom)|wasteland:thorn|mycelium:(lantern|frond|tendrils|veil))$/.test(key))
    return "vegetation";
  if (/^runoff:\w+_(moss|mushrooms|pods|cactus|tumbleweed|bamboo|banana|ferns|leaves|roots|anemone|coral|sponges)_/.test(key))
    return "vegetation";
  if (key.startsWith("ocean:")) {
    if (/:(kelp|coral|sponge|seagrass)$/.test(key)) return "vegetation";
    if (/:(spire|buttress)$/.test(key)) return "rocks";
    if (kind==="air" && key!=="ocean:bubble") return "animals";
    return "props";
  }
  if (key==="polar:freighter") return "props";
  if (key==="polar:geyser") return "rocks";
  return defaults[kind];
}

export function designLayers(world:SongDesign) {
  const {layers,lamp}=SCENERY[world];
  const models=new Map<string,DesignLayer>();
  for (const {kind,keys} of layers) for (const key of keys) models.set(key,subject(key,kind));
  const groups=new Set(models.values());
  const scenery=(Object.keys(LAYER_NAMES) as DesignLayer[]).filter(layer=>groups.has(layer));
  const roadside:DesignLayer[]=["barriers","gates","pits"];
  if (lamp || world==="space") roadside.push("lights");
  if (["city","space","ice","lava","desert","jungle","ocean"].includes(world)) roadside.push("tunnels");
  return {scenery,roadside,models};
}

export function layerLabel(world:SongDesign,layer:DesignLayer) {
  if (layer==="tunnels") {
    if (world==="space") return "Shipyards";
    if (world==="jungle") return "Bridges";
    if (world==="ocean") return "Aquarium";
    if (world==="city") return "Tunnels & bridges";
  }
  if (world==="space" && layer==="aircraft") return "Spacecraft";
  if (world==="space" && layer==="rocks") return "Asteroids";
  if (world==="ocean" && layer==="pits") return "Pits";
  if ((world==="ocean" || world==="alien" || world==="space") && layer==="buildings") return "Structures";
  return LAYER_NAMES[layer];
}

export function modelLayers(world:SongDesign) {
  const {models}=designLayers(world);
  for (const key of railOptions(world).flat()) models.set(key,"barriers");
  const lamp=SCENERY[world].lamp;
  if (lamp) models.set(lamp,"lights");
  return models;
}
