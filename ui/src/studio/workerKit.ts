/** Both workers receive handles to the same compressed catalog and the same original textures. */
export interface StudioPacks {models:Blob; textures:Blob}

async function unpack<T>({models,textures}:StudioPacks):Promise<T> {
  const response=new Response(models.stream().pipeThrough(new DecompressionStream("gzip")));
  const kit=await response.json();
  const offsets:Record<string,[number,number]>=kit.sheets;
  kit.sheets=Object.fromEntries(Object.entries(offsets).map(([name,[start,end]])=>
    [name,textures.slice(start,end,"image/webp")]));
  return kit;
}

export function workerKit<T>() {
  let data:Promise<T>;
  return (packs?:StudioPacks)=>{
    if (packs) data=unpack<T>(packs);
    return data;
  };
}
