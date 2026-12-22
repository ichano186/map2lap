import type {StudioPacks} from "./workerKit";

declare const STUDIO_PACKS:Record<keyof StudioPacks,string[]>;
let packs:StudioPacks|undefined;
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

/** Cache the two packs once for offline use. The main thread never unpacks a model or image. */
export function prepareStudio() {
  const sources=typeof STUDIO_PACKS==="undefined" ?
    {models:["/studio-models.bin"],textures:["/studio-textures.bin"]} : STUDIO_PACKS;
  return preparing ??= Promise.all([fetchPack(sources.models),fetchPack(sources.textures)])
    .then(([models,textures])=>{ packs={models,textures}; })
    .catch(error=>{ preparing=undefined; throw error; });
}

export function studioWorker(kind:"terrain"|"export",source?:string) {
  if (!packs) throw new Error("Track Studio models have not loaded.");
  const url=source ? URL.createObjectURL(new Blob([source],{type:"text/javascript"})) : "/src/studio/"+kind+".worker.js";
  try {
    const worker=new Worker(url,{type:"module"});
    worker.postMessage(packs);
    return worker;
  } finally { if (source) URL.revokeObjectURL(url); }
}
