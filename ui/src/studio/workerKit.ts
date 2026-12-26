/** Both workers receive handles to the same compressed files and the same original textures (tools/studioPacks.ts). */
export interface StudioPacks {models:Blob[]; texts:Blob; textures:Blob; sheets:Record<string,[number,number]>}

type Part=Record<string,unknown>;

/** Add the entries of part to all: two files can hold models, or effects. Pure but for all. */
function merge(all:Part,part:Part) {
  for (const [key,value] of Object.entries(part)) {
    const known=all[key];
    if (known && typeof known==="object") merge(known as Part,value as Part);
    else all[key]=value;
  }
}

async function unpack<T>({models,texts,textures,sheets}:StudioPacks):Promise<T> {
  const kit:Part={sheets:Object.fromEntries(Object.entries(sheets).map(([name,[start,end]])=>[name,textures.slice(start,end,"image/webp")]))};
  // One after the other: unpacked, they take several times their size.
  for (const pack of models) merge(kit,await new Response(pack.stream().pipeThrough(new DecompressionStream("gzip"))).json());
  merge(kit,JSON.parse(await texts.text()));
  return kit as T;
}

export function workerKit<T>() {
  let data:Promise<T>,held:StudioPacks|undefined;
  function read(packs=held) {
    if (packs) {
      held=undefined;
      data=unpack<T>(packs);
    }
    return data;
  }
  // The terrain worker can cut the ground without unpacking a single model.
  return Object.assign(read,{hold(packs:StudioPacks) { held=packs; }});
}
