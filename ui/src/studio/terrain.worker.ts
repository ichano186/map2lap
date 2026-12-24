import {coastalWater} from "./harbour";
import {fitted,type Shell} from "./designShells";
import type {DesignLayer,FastDesign} from "./fastDesign";
import {reflectionLights} from "./glints";
import {frayedSheet} from "./fringe";
import type {TerrainOptions} from "./landscape";
import type {RoadGuide} from "./road";
import {roadTile,type RoadLook} from "./roadLook";
import {openedGround} from "./import/placing";
import type {Surroundings} from "./import/surroundings";
import {previewCapacity, sceneryPreview, type Ground} from "./scenery";
import {previewLayers} from "./sceneryBatches";
import {modelParts,type Kit,type ModelBank,type Paint,type Part} from "./model";
import type {Relief} from "./sculpt/relief";
import {pitSurface, shapeTerrain, terrainSites, type TerrainSites} from "./terrain";
import {landSkin,panorama} from "./terrainPalette";
import type {RoadTile,TerrainSkin} from "./terrainSkin";
import {workerKit,type StudioPacks} from "./workerKit";

const library=workerKit<Kit>();

/** surface and sculpt: only together, when one of them changed. opened: the land of an installed track, when it changed. on: whether the drawing lies on one. */
export interface TerrainJob {on?:boolean; opened?:Surroundings; surface?:RoadGuide; settings:TerrainOptions; memoryGb:number; design?:FastDesign; sculpt?:Relief; paving?:RoadLook}
export type TerrainMesh = Omit<Ground,"verges"|"opened"> & {verges?:Shell[]};
export type TerrainResult = TerrainMesh & ReturnType<typeof previewLayers> & {
  sources:{layer?:DesignLayer;lights:number[][]}[];
  models:ModelBank; reset:boolean; skin?:TerrainSkin; road?:RoadTile; sky?:string; scans:Record<string,ImageBitmap>;
  shells?:Shell[]; lane?:ReturnType<typeof pitSurface>; streets?:TerrainSites["streets"]};

let sites:TerrainSites | undefined;
let land:Surroundings | undefined;
let cached:{key:string;mesh:Ground;preview:ReturnType<typeof sceneryPreview>}|undefined;
const sentModels=new Set<string>(),sentSheets=new Set<string>();
let world:FastDesign["world"]|undefined;
let fixedLights:number[][]=[];

async function generate({on,opened,surface,settings,memoryGb,design,sculpt,paving}:TerrainJob) {
  const kit=await library();
  const {models:bank,ground,shells:sections}=kit;
  // A new design can release all textures and GPU buffers of the previous one.
  const reset=world!==design?.world;
  if (reset) {
    sentModels.clear();
    sentSheets.clear();
    world=design?.world;
  }
  if (opened || !on) land=opened;
  if (surface) sites=terrainSites(surface,settings.width,design,sculpt);
  const {course,streets}=sites!;
  const shells=surface ? fitted(course,sections) : undefined;
  const lane=pitSurface(sites!);
  // An opened track brings its own road, on which only a design can lay another.
  const road=land ? design && kit.roads?.[design.world] : roadTile(kit,design,paving);
  const skin=design || !land ? landSkin(ground,design,settings) : undefined;
  // Shuffling the objects, density or roadside must not recarve a mountain pass, and neither must a colour.
  const key=JSON.stringify([{...settings,cover:undefined,cliff:undefined},!!skin?.cliff,skin?.layers.length]);
  const previous=cached;
  if (surface || opened || cached?.key!==key) {
    const mesh=land ? openedGround(sites!,land) : shapeTerrain(sites!,settings,skin);
    cached={mesh,key,preview:sceneryPreview(sites!,mesh,bank)};
  }
  const {mesh}=cached;
  const verges=previous!==cached && !land ? mesh.verges.map(v=>mesh.bay?.open && v.name==="morocco_bay_open"
    ? coastalWater(mesh.bay,mesh) : v) : undefined;
  // Geometry-dependent switches have already been applied by terrainSites. Keep all other
  // layers ready for local visibility changes, including those hidden in a reopened layout.
  const items=design ? cached.preview({...design,hidden:undefined},previewCapacity(memoryGb,sites!,mesh,skin,road)) : [];
  const {packet,shadows,layers}=previewLayers(items,bank,sites!.bounds);
  if (shells) fixedLights=reflectionLights(shells,course);
  const sources:TerrainResult["sources"]=fixedLights.length ? [{layer:"tunnels",lights:fixedLights}] : [];
  // Lamps in a tunnel of the layout belong to the road, whatever layers the design shows.
  const lamps=reflectionLights(mesh.verges.filter(v=>v.reflections));
  if (lamps.length) sources.push({lights:lamps});
  for (const {key:name,layer,matrices} of packet.batches) {
    const parts=name==="tunnel_lit:glass" ? modelParts(kit,name) : [];
    const lights=reflectionLights([{name,matrices,parts}]);
    if (lights.length) sources.push({layer,lights});
  }
  const models:ModelBank={};
  const sky=panorama(design?.world);
  const needed=new Set<string>();
  const request=(key?:string)=>{
    if (key && key!=="lens" && !key.startsWith("title_") && !sentSheets.has(key)) needed.add(key);
  };
  request(sky);
  if (lane) {
    const pit=road?.pit ?? "pit";
    request(pit); request(pit+"_nm");
  }
  request(road?.texture);
  request(road?.normal);
  if (streets) for (const tile of road?.variants ?? []) { request(tile.texture); request(tile.normal); }
  // Finished land keeps its own pictures.
  if (!land) {
    for (const tile of skin?.layers ?? []) { request(tile.texture); request(tile.normal); }
    request(skin?.base?.texture);
    request(skin?.base?.normal);
    request(skin?.cliff?.texture);
    request(skin?.cliff?.normal);
  }
  // Only new meshes and their original full-sized sheets cross to the renderer. The placement
  // matrices and masks change with a layer switch, the model data is shared across edits.
  const transfer:Transferable[]=[shadows.pixels.buffer,...packet.batches.map(b=>b.matrices.buffer)];
  for (const layer of layers) if (layer.shade) transfer.push(layer.shade.buffer);
  function geometry(parts:Part[]) {
    for (const {position,normal,uv,indices,material} of parts) {
      request(material.texture);
      request(material.normalMap);
      transfer.push(position.buffer,normal.buffer,uv.buffer,indices.buffer);
    }
  }
  for (const {parts} of shells ?? []) geometry(parts);
  // The cached strips support future placements. Copy only on a terrain
  // change and keep the worker's buffers attached when posting the result.
  const frays=new Map<string,Paint>();
  for (const {parts} of verges ?? []) for (const {material} of parts) {
    if (material.fringe) {
      if (!sentSheets.has(material.texture!)) frays.set(material.texture!,material);
      continue;
    }
    request(material.texture);
    request(material.normalMap);
  }
  for (const {key} of packet.batches) if (!sentModels.has(key)) {
    const parts=modelParts(kit,key,"preview");
    geometry(parts);
    models[key]={parts};
  }
  const scans:Record<string,ImageBitmap>={};
  await Promise.all([...needed].map(async name=>{
    const bitmap=await createImageBitmap(kit.sheets[name],{
      premultiplyAlpha:"none",imageOrientation:name===sky ? "flipY" : "none",
    });
    scans[name]=bitmap;
    transfer.push(bitmap);
  }));
  await Promise.all([...frays].map(async ([name,{source,fringe}])=>{
    const {data,width,height}=await frayedSheet(kit.sheets[source!],fringe!);
    transfer.push(scans[name]=await createImageBitmap(new ImageData(data,width,height),{premultiplyAlpha:"none"}));
    sentSheets.add(name);
  }));
  for (const key of Object.keys(models)) sentModels.add(key);
  for (const key of needed) sentSheets.add(key);
  // The page draws finished land itself.
  const shaped={...mesh}, none=new Uint32Array();
  delete shaped.opened;
  const drawn:typeof shaped=land ? {...shaped,positions:new Float32Array(),distances:new Float32Array(),triangles:none,verges:[]} : shaped;
  self.postMessage({...drawn,streets,verges,packet,shadows,layers,models,reset,skin,road,sky,lane,scans,shells,sources} satisfies TerrainResult,{transfer});
}

self.onmessage=({data}:MessageEvent<TerrainJob|StudioPacks>)=>{
  if ("models" in data) { library(data); return; }
  generate(data).catch(()=>self.postMessage(null));
};
