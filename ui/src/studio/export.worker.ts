import {assetto, type AcFiles} from "./export/assetto";
import {glb} from "./export/glb";
import {trackScene, type Kit} from "./export/scene";
import {textures} from "./export/textures";
import type {Layout} from "./layout";
import {workerKit,type StudioPacks} from "./workerKit";

const library=workerKit<Kit & AcFiles>();
export interface ExportJob {plan:Layout; format:"ac"|"glb"; memoryGb:number}
export type ExportMessage={label:string; value:number} | {error:string} | {file:Blob; name:string; count:number};

/** Export uses its own worker so it can be cancelled independently of the preview. */
async function build({plan,format,memoryGb}:ExportJob) {
  const kit=await library();
  const slug=plan.name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g,"_").slice(0,48).replace(/^_+|_+$/g,"") || "track";
  const progress=(label:string,value:number)=>self.postMessage({label,value} satisfies ExportMessage);
  progress("Building road and landscape",.08);
  const scene=trackScene(plan,kit,memoryGb,format);
  progress("Preparing textures",.34);
  const images=await textures(scene,kit,format==="ac");
  progress(format==="ac" ? "Packing Assetto Corsa files" : "Writing Blender scene",.68);
  const name=format==="ac" ? "m2l_studio_"+slug : slug;
  const file=format==="ac" ? await assetto(scene,images,kit,name) : glb(scene,images);
  self.postMessage({file,name:name+(format==="ac" ? ".zip" : ".glb"),count:scene.count} satisfies ExportMessage);
}

self.onmessage=({data}:MessageEvent<ExportJob|StudioPacks>)=>{
  if ("models" in data) { library(data); return; }
  build(data).catch(e=>self.postMessage({error:e instanceof Error ? e.message : "Could not export this layout."}));
};
