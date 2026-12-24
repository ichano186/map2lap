import {fetchGuests} from "../objects/modelStore";
import type {Objects} from "../objects/objects";
import type {BlendJob,BlendResult,DressJob,DressResult,GuestJob,PaintJob,PaintResult} from "../export.worker";
import type {Dress} from "../export/dress";
import type {Dressing} from "../export/scene";
import type {Paint} from "../model";
import {studioWorker} from "../offline";

declare const STUDIO_EXPORT_WORKER:string;

/** Hands out the pictures of Studio's own materials, and everything that a design adds to a track. They lie packed in one large file that only a worker opens, at the first question. */
export function paintShop() {
  let warning:string|undefined, worker:Worker|undefined, last:Promise<unknown>=Promise.resolve();
  function ask<Result extends object>(job:PaintJob|DressJob|BlendJob,transfer:Transferable[]=[],objects?:Objects) {
    const answer=last.then(()=>fetchGuests(objects)).then(guests=>new Promise<Result>((resolve,reject)=>{
      worker ??= studioWorker("export",typeof STUDIO_EXPORT_WORKER==="undefined" ? undefined : STUDIO_EXPORT_WORKER);
      worker.onmessage=({data}:MessageEvent<PaintResult|DressResult|BlendResult>)=>{
        if ("error" in data) return reject(new Error(data.error));
        if ("warning" in data) warning ??= data.warning;
        resolve(data as Result);
      };
      worker.onerror=()=>reject(new Error("The pictures of the road edges could not be read."));
      if (guests.length) worker.postMessage({guests} satisfies GuestJob);
      worker.postMessage(job,transfer);
    }));
    last=answer.catch(()=>{});
    return answer;
  }
  return {
    get warning() { return warning; },
    scans:async(paints:Paint[])=>(await ask<Extract<PaintResult,{scans:unknown}>>({paints,drawn:true})).scans,
    files:async(paints:Paint[])=>(await ask<Extract<PaintResult,{files:unknown}>>({paints,drawn:false})).files,
    dress:(dressing:Dressing,title:string,memoryGb:number)=>ask<Dress>({dressing,title,memoryGb},[],dressing.objects),
    blend(job:BlendJob) {
      const {meshes,images}=job.blend, arrays=[...meshes.flatMap(({parts,matrices})=>[...parts.flatMap(p=>[p.position,p.normal,p.uv,p.indices]),...matrices ? [matrices] : []]),...images.values()];
      return ask<Exclude<BlendResult,{error:string}>>(job,[...new Set(arrays.map(a=>a.buffer))],job.dressing?.objects);
    },
    close() { worker?.terminate(); worker=undefined; },
  };
}
