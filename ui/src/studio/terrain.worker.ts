import {coastalWater} from "./harbour";
import {fitted,type Shell} from "./designShells";
import type {DesignLayer,FastDesign} from "./fastDesign";
import {reflectionLights} from "./glints";
import type {TerrainOptions} from "./landscape";
import type {RoadGuide} from "./road";
import {openedGround} from "./import/placing";
import type {Floor,Surroundings} from "./import/surroundings";
import {placedDesign, previewCapacity, sceneryPreview, type Ground} from "./scenery";
import {packScenery,previewLayers,shadowField} from "./sceneryBatches";
import {modelParts,type Kit,type ModelBank,type Part} from "./model";
import {pitSurface, shapeTerrain, terrainSites, type TerrainSites} from "./terrain";
import {panorama} from "./terrainPalette";
import type {RoadTile,TerrainSkin} from "./terrainSkin";
import {workerKit,type StudioPacks} from "./workerKit";
import type {OwnObjects} from "../editor/scene/studioObjects";
import {admit,guestKey,type Guest} from "./objects/glbModel";
import type {Objects} from "./objects/objects";
import {objectPlacer} from "./objects/place";

const library=workerKit<Kit>();

/** opened: the land of an installed track, when it changed. on: whether the drawing lies on one. */
export interface TerrainJob {on?:boolean; opened?:Surroundings; surface?:RoadGuide; settings:TerrainOptions; memoryGb:number; design?:FastDesign}
/** The author's objects. guests: their models, once each. turn: counts the requests. floor: the land of an opened track below them, when it changed. */
export interface ObjectJob {objects:Objects|undefined; guests:Guest[]; turn:number; floor?:Floor}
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
let own:Pick<ObjectJob,"objects"|"turn">|undefined, floor:Floor|undefined, placer:{mesh:Ground;place:ReturnType<typeof objectPlacer>}|undefined;
const sentOwn=new Set<string>(), sentPictures=new Set<string>();

/** Stand the author's objects on the finished land. They have models and pictures of their own, which outlive a change of the design. */
async function placeOwn() {
  if (!own || !cached) return;
  const kit=await library(), {mesh}=cached, objects=own.objects ?? {models:[],rows:[]};
  if (placer?.mesh!==mesh) placer={mesh,place:objectPlacer(sites!,mesh,kit.models,land && floor)};
  const {items,poses,hidden}=placer.place(objects), packet=packScenery(items,kit.models), names=objects.models.map(m=>guestKey(m.id));
  const shade=land ? undefined : shadowField(items,sites!.bounds).pixels, models:ModelBank={}, shapes:OwnObjects["shapes"]={}, scans:OwnObjects["scans"]={}, needed=new Set<string>();
  const ids=Int32Array.from(objects.rows,r=>r[0]), transfer:Transferable[]=[ids.buffer,poses.buffer,hidden.buffer,...packet.batches.map(b=>b.matrices.buffer)];
  if (shade) transfer.push(shade.buffer);
  for (const key of new Set([...names,...packet.batches.map(b=>b.key)])) if (!sentOwn.has(key)) {
    const parts=modelParts(kit,key,"preview");
    for (const {position,normal,uv,indices,material:{texture}} of parts) {
      if (texture && !sentPictures.has(texture)) needed.add(texture);
      transfer.push(position.buffer,normal.buffer,uv.buffer,indices.buffer);
    }
    models[key]={parts};
    if (key) { const {size,middle,bottom}=kit.models[key]; shapes[key]={size,middle,bottom}; }
    sentOwn.add(key);
  }
  await Promise.all([...needed].map(async name=>{
    scans[name]=await createImageBitmap(kit.sheets[name],{premultiplyAlpha:"none"});
    transfer.push(scans[name]);
    sentPictures.add(name);
  }));
  self.postMessage({own:{turn:own.turn,ids,keys:objects.rows.map(r=>r[1]),names,poses,hidden,packet,shade,models,shapes,scans} satisfies OwnObjects},{transfer});
}

async function furnish({objects,guests,turn,floor:below}:ObjectJob) {
  const kit=await library();
  if (below) { floor=below; placer=undefined; }
  for (const guest of guests) {
    // A model that cannot be read stands there as a box, like one that is gone.
    try { await admit(kit,guest); } catch { await admit(kit,{...guest,glb:undefined}); }
    sentOwn.delete(guestKey(guest.id));
    placer=undefined;
  }
  own={objects,turn};
  await placeOwn();
}

async function generate({on,opened,surface,settings,memoryGb,design}:TerrainJob) {
  const kit=await library();
  const {models:bank,ground,roads,shells:sections}=kit;
  // A new design can release all textures and GPU buffers of the previous one.
  const reset=world!==design?.world;
  if (reset) {
    sentModels.clear();
    sentSheets.clear();
    world=design?.world;
  }
  if (opened || !on) land=opened;
  if (surface) sites=terrainSites(surface,settings.width,design);
  const {course,facilities,streets}=sites!;
  const shells=surface ? fitted(facilities,sections) : undefined;
  const lane=pitSurface(sites!);
  const road=design && roads?.[design.world];
  const skin=design && ground?.[design.world];
  // Shuffling the objects, density or roadside must not recarve a mountain pass.
  const key=JSON.stringify([settings,!!skin?.cliff,skin?.layers.length]);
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
  const placed=placedDesign(sites!,design);
  const items=placed ? cached.preview({...placed,hidden:undefined},previewCapacity(memoryGb,sites!,mesh,skin,road)) : [];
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
  for (const {parts} of verges ?? []) for (const {material} of parts) {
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
  for (const key of Object.keys(models)) sentModels.add(key);
  for (const key of needed) sentSheets.add(key);
  // The page draws finished land itself.
  const shaped={...mesh}, none=new Uint32Array();
  delete shaped.opened;
  const drawn:typeof shaped=land ? {...shaped,positions:new Float32Array(),distances:new Float32Array(),triangles:none,verges:[]} : shaped;
  self.postMessage({...drawn,streets,verges,packet,shadows,layers,models,reset,skin,road,sky,lane,scans,shells,sources} satisfies TerrainResult,{transfer});
  if (previous!==cached) await placeOwn();
}

let last:Promise<unknown>=Promise.resolve();
self.onmessage=({data}:MessageEvent<TerrainJob|ObjectJob|StudioPacks>)=>{
  if ("models" in data) { library(data); return; }
  // One after the other: the objects stand on the land that was asked for before them.
  last=last.then(()=>"guests" in data ? furnish(data) : generate(data)).catch(()=>self.postMessage(null));
};
