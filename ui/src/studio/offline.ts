import {startWorker} from "./startWorker";
import type {Ground} from "./landscape";
import type {StudioPacks} from "./workerKit";

/** Where the pictures of a ground lie in the pack of the textures, and how many metres it covers across and along. */
export interface PackedGround {colour:[number,number]; normal?:[number,number]; repeat:[number,number]}
declare const STUDIO_PACKS:Record<keyof StudioPacks|"grounds",string[]>;
let packs:StudioPacks|undefined, grounds:Record<Ground,PackedGround>|undefined;
let preparing:Promise<void>|undefined;

/** One pack from its parts in order. */
async function fetchPack(sources:string[]) {
  return new Blob(await Promise.all(sources.map(async source=>{
    const response=await fetch(source);
    // Git leaves the packs out (too large); releases contain them.
    if (response.status===404) throw new Error("The Track Studio models are missing. In a Git clone, run \"bun run build\" in ui/.");
    if (!response.ok) throw new Error("Could not load Track Studio models.");
    return response.blob();
  })));
}

/** Cache the packs once for offline use. The main thread never unpacks a model or image. */
export function prepareStudio() {
  const sources=typeof STUDIO_PACKS==="undefined" ?
    {models:["/studio-models.bin"],textures:["/studio-textures.bin"],grounds:["/studio-grounds.bin"]} : STUDIO_PACKS;
  return preparing ??= Promise.all([fetchPack(sources.models),fetchPack(sources.textures),fetchPack(sources.grounds).then(async pack=>JSON.parse(await pack.text()))])
    .then(([models,textures,index])=>{ packs={models,textures}; grounds=index; })
    .catch(error=>{ preparing=undefined; throw error; });
}

/** The pictures of one of the grounds that Studio brings itself. */
export function groundPictures(ground:Ground) {
  if (!packs || !grounds) throw new Error("Track Studio models have not loaded.");
  const {colour,normal,repeat}=grounds[ground],{textures}=packs,cut=([from,to]:[number,number])=>textures.slice(from,to,"image/webp");
  return {repeat,colour:cut(colour),normal:normal && cut(normal)};
}

export function studioWorker(kind:"terrain"|"export",source?:string) {
  if (!packs) throw new Error("Track Studio models have not loaded.");
  const worker=startWorker("/src/studio/"+kind+".worker.js",source);
  worker.postMessage(packs);
  return worker;
}
