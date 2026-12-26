import type {Layout} from "../layout";
import type {Linked} from "./reference";

export interface Opened {layout:Layout; installed:boolean; missingGround?:boolean}
export type Progress={prepare:MessagePort}|{preview:Layout}|Opened|{error:string};
export interface Request {name:string; title?:string; memoryGb?:number; previous?:Linked}

/** Reading the local files, surveying and packing stay off the UI thread. The worker
 * has no part in editing, undo, or writing the resulting drawing. */
export function openInstalled(request:Request,signal:AbortSignal=new AbortController().signal,preview?:(layout:Layout)=>void,prepare?:(port:MessagePort)=>void):Promise<Opened> {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker("/src/studio/import.worker.js",{type:"module"});
    const stop=()=>{
      worker.onmessage=null;
      signal.removeEventListener("abort",cancel);
      worker.terminate();
    };
    const cancel=()=>{ stop(); reject(signal.reason); };
    signal.addEventListener("abort",cancel,{once:true});
    worker.onmessage=({data}:MessageEvent<Progress>)=>{
      if ("prepare" in data) {
        if (prepare) prepare(data.prepare);
        else data.prepare.close();
        return;
      }
      if ("preview" in data) { preview?.(data.preview); return; }
      stop();
      if ("error" in data) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror=({message})=>{ stop(); reject(new Error(message || "Could not read the installed track.")); };
    worker.postMessage(request);
  });
}
