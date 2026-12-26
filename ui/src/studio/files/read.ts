import type {Layout} from "../layout";
import {receive,type Checked} from "../measured/checked";
import {checkProjectSize,decode} from "../project";
import {startWorker} from "../startWorker";
import {reading} from "./reading";

declare const STUDIO_READ_WORKER:string;
const reader=()=>startWorker("/src/studio/read.worker.js",typeof STUDIO_READ_WORKER==="undefined" ? undefined : STUDIO_READ_WORKER);
export type Reply=Checked<{layout:Layout}>|{error:string};
export class InvalidBlueprint extends Error {}

/** A file, including the JSON member of a ZIP or a draft on disk. A Blob crosses
 * threads without a copy of the text. Small drawings take less time than starting
 * another worker. Both paths use the full file decoder. */
export async function decodeFile(file:Blob,signal?:AbortSignal,create=reader) {
  signal?.throwIfAborted();
  checkProjectSize(file.size);
  if (file.size<256*1024) {
    const text=await file.text();
    signal?.throwIfAborted();
    try { return decode(text); }
    catch (error) { throw new InvalidBlueprint((error as Error).message); }
  }
  return reading<Reply,Layout>(create,file,signal,event=>{
    if ("error" in event) throw new InvalidBlueprint(event.error);
    return receive(event).layout;
  });
}
