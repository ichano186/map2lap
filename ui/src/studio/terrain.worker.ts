import type {FastDesign} from "./fastDesign";
import type {TerrainSettings} from "./landscape";
import type {RoadGuide} from "./road";
import {previewCapacity, scenery} from "./scenery";
import {packScenery, shadowField, type SceneryPacket} from "./sceneryBatches";
import type {ModelBank} from "./sceneryCatalog";
import {shapeTerrain, terrainSites, type TerrainSites} from "./terrain";

declare const STUDIO_SONG_MODELS:{models:ModelBank;sheets:Record<string,string>};

export interface TerrainJob {surface?:RoadGuide; settings:TerrainSettings; memoryGb:number; design?:FastDesign}
export type TerrainMesh = ReturnType<typeof shapeTerrain>;
export type TerrainResult = TerrainMesh & {packet:SceneryPacket; shadows:ReturnType<typeof shadowField>;
  models:ModelBank; sheets:Record<string,ImageBitmap>};

let sites:TerrainSites | undefined;
const {models:bank,sheets:encoded}=STUDIO_SONG_MODELS, sent=new Set<string>();
async function generate({surface,settings,memoryGb,design}:TerrainJob) {
  if (surface) sites=terrainSites(surface,settings.width);
  const mesh=shapeTerrain(sites!,settings);
  const items=design ? scenery(sites!,mesh,design,bank,previewCapacity(memoryGb,sites!,mesh)) : [];
  const packet=packScenery(items,bank);
  const shadows=shadowField(items,sites!.bounds);
  const models:ModelBank={};
  const sheets:Record<string,ImageBitmap>={};
  for (const {key} of packet.batches) {
    if (!key || sent.has(key)) continue;
    models[key]=bank[key];
    sent.add(key);
    const sheet=bank[key].sheet;
    if (sheet && !sent.has(sheet)) {
      sent.add(sheet);
      const bytes=Uint8Array.from(atob(encoded[sheet]),c=>c.charCodeAt(0));
      try { sheets[sheet]=await createImageBitmap(new Blob([bytes],{type:"image/webp"}),{premultiplyAlpha:"none"}); }
      catch { /* The packed face colours also work without a WebP decoder. */ }
    }
  }
  // Keep the triangulation in the worker for height-only edits.
  const transfer=[mesh.positions.buffer,shadows.pixels.buffer,...Object.values(sheets),...packet.batches.map(b=>b.matrices.buffer)];
  self.postMessage({...mesh,packet,shadows,models,sheets} satisfies TerrainResult,{transfer});
}

self.onmessage=({data}:MessageEvent<TerrainJob>)=>{
  generate(data).catch(()=>self.postMessage(null));
};
