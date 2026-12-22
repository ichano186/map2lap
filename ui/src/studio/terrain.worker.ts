import {apron} from "./designCourse";
import {fitted,type Shell} from "./designShells";
import type {FastDesign} from "./fastDesign";
import type {TerrainSettings} from "./landscape";
import type {RoadGuide} from "./road";
import {previewCapacity, scenery} from "./scenery";
import {previewLayers} from "./sceneryBatches";
import {modelParts,type Kit,type ModelBank,type Part} from "./model";
import {shapeTerrain, terrainSites, type TerrainSites} from "./terrain";
import {panorama} from "./terrainPalette";
import {layerWeights,normals,type RoadTile,type TerrainSkin} from "./terrainSkin";
import {workerKit,type StudioPacks} from "./workerKit";

const library=workerKit<Kit>();

export interface TerrainJob {surface?:RoadGuide; settings:TerrainSettings; memoryGb:number; design?:FastDesign}
export type TerrainMesh = ReturnType<typeof shapeTerrain>;
export type TerrainResult = TerrainMesh & ReturnType<typeof previewLayers> & {
  models:ModelBank; reset:boolean; skin?:TerrainSkin; road?:RoadTile; sky?:string; scans:Record<string,ImageBitmap>;
  weights?:Float32Array; normal?:Float32Array; shells?:Shell[]; lane?:ReturnType<typeof apron>};

let sites:TerrainSites | undefined;
let cached:{key:string;mesh:TerrainMesh;weights?:Float32Array;normal?:Float32Array}|undefined;
const sentModels=new Set<string>(),sentSheets=new Set<string>();
let world:FastDesign["world"]|undefined;

async function generate({surface,settings,memoryGb,design}:TerrainJob) {
  const kit=await library();
  const {models:bank,ground,roads,shells:sections}=kit;
  // A new design can release all textures and GPU buffers of the previous one.
  const reset=world!==design?.world;
  if (reset) {
    sentModels.clear();
    sentSheets.clear();
    world=design?.world;
  }
  if (surface) sites=terrainSites(surface,settings.width,design);
  const course=sites!.course;
  const shells=surface ? fitted(course,sections) : undefined;
  const lane=course?.pit ? apron(course.guide,course.pit) : undefined;
  const road=design && roads?.[design.world];
  const skin=design && ground?.[design.world];
  // Shuffling the objects, density or roadside must not recarve a mountain pass.
  const key=JSON.stringify([settings,!!skin?.cliff,skin?.layers.length]);
  if (surface || cached?.key!==key) {
    const mesh=shapeTerrain(sites!,settings,!!skin?.cliff);
    const normal=skin ? normals(mesh.positions,mesh.triangles.subarray(0,mesh.bedStart)) : undefined;
    const weights=normal && skin?.layers.length===4 ? layerWeights(mesh,normal,settings.seed) : undefined;
    cached={mesh,normal,weights,key};
  }
  const {mesh,normal,weights}=cached;
  // Geometry-dependent switches have already been applied by terrainSites. Keep all other
  // layers ready for local visibility changes, including those hidden in a reopened layout.
  const items=design ? scenery(sites!,mesh,{...design,hidden:undefined},bank,previewCapacity(memoryGb,sites!,mesh,skin,road)) : [];
  const {packet,shadows,layers}=previewLayers(items,bank,sites!.bounds);
  const models:ModelBank={};
  const sky=panorama(design?.world);
  const needed=new Set<string>();
  const request=(key?:string)=>{
    if (key && key!=="lens" && !key.startsWith("title_") && !sentSheets.has(key)) needed.add(key);
  };
  request(sky);
  if (lane) { request("pit"); request("pit_nm"); }
  request(road?.texture);
  request(road?.normal);
  for (const tile of skin?.layers ?? []) { request(tile.texture); request(tile.normal); }
  request(skin?.cliff?.texture);
  request(skin?.cliff?.normal);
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
  for (const {key} of packet.batches) if (!sentModels.has(key)) {
    const parts=modelParts(kit,key);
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
  self.postMessage({...mesh,packet,shadows,layers,models,reset,skin,road,sky,lane,scans,shells,weights,normal} satisfies TerrainResult,{transfer});
}

self.onmessage=({data}:MessageEvent<TerrainJob|StudioPacks>)=>{
  if ("models" in data) { library(data); return; }
  generate(data).catch(()=>self.postMessage(null));
};
