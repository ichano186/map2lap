import {reading} from "../files/reading";
import type {Layout} from "../layout";
import {receive,type Checked} from "../measured/checked";
import type {Linked} from "./reference";

export interface Opened {layout:Layout; installed:boolean; missingGround?:boolean}
export type Progress={prepare:MessagePort}|{preview:Layout}|Checked<Opened>|{error:string};
export interface Request {name:string; title?:string; memoryGb?:number; previous?:Linked}

/** Reading the local files, surveying and packing stay off the UI thread. The worker
 * has no part in editing, undo, or writing the resulting drawing. */
export function openInstalled(request:Request,signal?:AbortSignal,preview?:(layout:Layout)=>void,prepare?:(port:MessagePort)=>void):Promise<Opened> {
  const create=()=>new Worker("/src/studio/import.worker.js",{type:"module"});
  return reading<Progress,Opened>(create,request,signal,event=>{
    if ("prepare" in event) {
      if (prepare) prepare(event.prepare);
      else event.prepare.close();
      return;
    }
    if ("preview" in event) { preview?.(event.preview); return; }
    if ("error" in event) throw new Error(event.error);
    return receive(event);
  });
}
