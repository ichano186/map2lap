import {get} from "../api";
import type {AssetGroups} from "../types";
import {startWorker} from "./startWorker";
import type {Ground} from "./landscape";
import type {StudioPacks} from "./workerKit";
import type {GroundNames, StudioSources} from "../../tools/studioPacks";

declare const STUDIO_PACKS:StudioSources;
/** Which file holds each picture, and the pictures of the grounds with the metres they cover across and along. */
interface Index {sheets:Record<string,string>; grounds:Record<Ground,GroundNames>}
let packs:StudioPacks|undefined, grounds:Index["grounds"]|undefined;
let preparing:Promise<void>|undefined;

async function load(url:string) {
  const response=await fetch(url);
  // Git leaves the models out (too large); a release loads them after its start.
  if (response.status===404) throw new Error("The Track Studio models are missing. In a Git clone, run \"bun run build\" in ui/.");
  if (!response.ok) throw new Error("Could not load Track Studio models.");
  return response.blob();
}

/** All pictures in one blob and the place of each in it: slices keep unused worlds compressed. files: the file of each picture. */
export async function joinPictures(files:Record<string,string>,read:(file:string)=>Promise<Blob>) {
  const names=[...new Set(Object.values(files))], blobs=await Promise.all(names.map(read)), places=new Map<string,[number,number]>();
  let offset=0;
  names.forEach((name,i)=>{ places.set(name,[offset,offset+=blobs[i].size]); });
  return {textures:new Blob(blobs),sheets:Object.fromEntries(Object.entries(files).map(([name,file])=>[name,places.get(file)!]))};
}

/** Wait while the server still loads the models from GitHub (src/app/assetloader.py); asking makes them the next to load. */
async function modelsThere(pause=1000) {
  while ((await get<AssetGroups>("/api/assets?want=studio"))?.groups?.studio?.ready===false) await new Promise(ok=>setTimeout(ok,pause));
}

async function fetchKit(pause?:number) {
  await modelsThere(pause);
  // `bun run dev` has no built names.
  const sources=typeof STUDIO_PACKS==="undefined" ? await (await load("/studio-packs.json")).text().then(text=>JSON.parse(text) as StudioSources) : STUDIO_PACKS;
  const file=(name:string)=>load("/studio/"+name);
  const index=file(sources.index).then(async blob=>JSON.parse(await blob.text()) as Index);
  const [models,texts,{grounds:names},pictures]=await Promise.all([Promise.all(sources.models.map(file)),load("/"+sources.texts),index,
    index.then(({sheets})=>joinPictures(sheets,file))]);
  packs={models,texts,...pictures};
  grounds=names;
}

/** Cache the packs once for offline use. The main thread never unpacks a model or image. pause: ms between two looks at the server. */
export function prepareStudio(pause?:number) {
  return preparing ??= fetchKit(pause).catch(error=>{ preparing=undefined; throw error; });
}

/** The pictures of one of the grounds that Studio brings itself. */
export function groundPictures(ground:Ground) {
  if (!packs || !grounds) throw new Error("Track Studio models have not loaded.");
  const {colour,normal,repeat}=grounds[ground],{textures,sheets}=packs,cut=(name:string)=>textures.slice(...sheets[name],"image/webp");
  return {repeat,colour:cut(colour),normal:normal ? cut(normal) : undefined};
}

export function studioWorker(kind:"terrain"|"export",source?:string) {
  if (!packs) throw new Error("Track Studio models have not loaded.");
  const worker=startWorker("/src/studio/"+kind+".worker.js",source);
  worker.postMessage(packs);
  return worker;
}
