import {acFolder, slug} from "./export/archive";
import {assetto, type AcFiles} from "./export/assetto";
import {glb} from "./export/glb";
import {board} from "./designSigns";
import {dressScene, trackScene, type Dressing, type Kit, type Textures} from "./export/scene";
import {attachScene} from "./objects/initial";
import {attachPictures} from "./ground/pictures";
import {attachRoad} from "./measured/roadPictures";
import {compressed, leavesOf} from "./export/dds";
import {finishes, textures} from "./export/textures";
import {planted} from "./export/trees";
import {dressed, type Dress} from "./export/dress";
import type {Layout} from "./layout";
import {projectFile} from "./project";
import {admit, type Guest} from "./objects/glbModel";
import type {Mesh, Paint} from "./model";
import {startWorker} from "./startWorker";
import type {Team} from "./team";
import {workerKit,type StudioPacks} from "./workerKit";

const library=workerKit<Kit & AcFiles>();
/** painted: the textures of the brush, which lie in the Library and not in the packs. helper: the built source of helper.worker.ts.
 * cores: how many of those may work at once. */
export interface ExportJob {plan:Layout; format:"ac"|"glb"; memoryGb:number; painted?:Kit["paints"]; helper?:string; cores?:number}
/** Models of the library that the author placed. They come before the job that needs them. */
export interface GuestJob {guests:Guest[]}
export type ExportMessage={label:string; value:number} | {error:string} | {file:Blob; name:string; count:number; warning?:string};

/** The pictures of a few materials: ready to draw, or as the files that a KN5 holds. */
export interface PaintJob {paints:Paint[]; drawn:boolean}
export type PaintResult={scans:Record<string,ImageBitmap>} | {files:Textures; warning?:string} | {error:string};

/** The design of an opened track: what stands on its land, ready for the files that the page writes. */
export interface DressJob {dressing:Dressing; title:string; memoryGb:number}
export type DressResult=Dress | {error:string};

async function dress({dressing,title,memoryGb}:DressJob) {
  const kit=await library(), made=await dressed(dressing,title,kit,memoryGb);
  self.postMessage(made satisfies DressResult);
}

/** An opened track for Blender. meshes, images: of the track itself. shells: what Studio built along its road. signals: it has start lights. */
export interface BlendJob {blend:{meshes:Mesh[]; images:Textures; shells:Mesh[]}; dressing:Dressing|null; signals:boolean; title:string; memoryGb:number}
export type BlendResult={file:Blob; count:number} | {error:string};

async function blend({blend:{meshes,images,shells},dressing,signals,title,memoryGb}:BlendJob) {
  const kit=await library(), {meshes:placed,count}=dressing ? dressScene(dressing,kit,memoryGb,"glb") : {meshes:[],count:0};
  const own=[...shells,...placed.filter(m=>!signals || !m.name.startsWith("KS_START_LIGHT_"))];
  const all=await finishes(own.flatMap(m=>m.parts),kit,false,images,key=>board(key,title));
  self.postMessage({file:glb({plan:{name:title},meshes:[...meshes,...own]},all),count} satisfies BlendResult);
}

async function pictures({paints,drawn}:PaintJob) {
  const kit=await library();
  if (!drawn) {
    const {images:files,warning}=await compressed(await finishes(paints.map(material=>({material})),kit,true),leavesOf(paints.map(material=>({material}))));
    self.postMessage({files,warning} satisfies PaintResult);
    return;
  }
  const keys=[...new Set(paints.flatMap(p=>[p.source ?? p.texture,p.normalMap]).filter(key=>key!==undefined))];
  const scans=Object.fromEntries(await Promise.all(keys.map(async key=>[key,await createImageBitmap(kit.sheets[key],{premultiplyAlpha:"none"})] as const)));
  self.postMessage({scans} satisfies PaintResult,{transfer:Object.values(scans)});
}

/** Export uses its own worker so it can be cancelled independently of the preview. */
async function build({plan,format,memoryGb,painted,helper,cores=1}:ExportJob) {
  const project=format==="ac" ? projectFile(plan) : null;
  const kit={...await library(),paints:painted};
  await Promise.all([attachScene(kit,plan.resources?.scenery),attachPictures(kit,plan.resources?.ground)]);
  await attachRoad(kit,plan.resources?.road,plan.fastDesign,plan.paving);
  const progress=(label:string,value:number)=>self.postMessage({label,value} satisfies ExportMessage);
  progress("Building road and landscape",.08);
  const team:Team={start:()=>startWorker("/src/studio/helper.worker.js",helper),cores};
  const scene=trackScene(plan,kit,memoryGb,format);
  progress("Preparing textures",.34);
  const plants=format==="ac" ? await planted(scene.meshes.filter(m=>m.matrices),kit.models) : undefined;
  // TreeFX brings the pictures of its plants.
  const shown=plants ? {...scene,meshes:[...scene.meshes.filter(m=>!m.matrices),...plants.rest]} : scene;
  const drawn=await textures(shown,kit,format==="ac",done=>progress("Preparing textures",.34+.16*done),team);
  if (format==="ac") progress("Compressing textures",.5);
  const {images,warning}=format==="ac" ? await compressed(drawn,leavesOf(shown.meshes.flatMap(m=>m.parts))) : {images:drawn};
  progress(format==="ac" ? "Packing Assetto Corsa files" : "Writing Blender scene",.68);
  const name=format==="ac" ? acFolder(plan.name) : slug(plan.name);
  const file=project ? await assetto(scene,images,kit,name,project,team,plants) : glb(scene,images);
  self.postMessage({file,name:name+(format==="ac" ? ".zip" : ".glb"),count:scene.count,warning:[warning,plants?.warning].filter(Boolean).join(" ") || undefined} satisfies ExportMessage);
}

let ready:Promise<unknown>=Promise.resolve();
async function welcome(guests:Guest[]) {
  const kit=await library();
  for (const guest of guests) {
    try { await admit(kit,guest); } catch { throw new Error("The object "+guest.name+" could not be read. Import it again or delete it before exporting."); }
  }
}

self.onmessage=({data}:MessageEvent<ExportJob|PaintJob|DressJob|BlendJob|GuestJob|StudioPacks>)=>{
  if ("models" in data) { library(data); return; }
  if ("guests" in data) { ready=welcome(data.guests); ready.catch(()=>{}); return; }
  ready.then(()=>"blend" in data ? blend(data) : "paints" in data ? pictures(data) : "dressing" in data ? dress(data) : build(data)).catch(e=>self.postMessage({error:e instanceof Error ? e.message : "Could not export this blueprint."}));
};
