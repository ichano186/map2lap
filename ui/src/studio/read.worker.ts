import type {Reply} from "./files/read";
import {handoff} from "./measured/checked";
import {decode} from "./project";

/** Unpack and check a locally saved drawing. A file cannot supply the checks. */
self.onmessage=async({data}:MessageEvent<Blob>)=>{
  try {
    const {message,transfer}=handoff({layout:decode(await data.text())});
    self.postMessage(message satisfies Reply,{transfer});
  } catch (error) { self.postMessage({error:(error as Error).message} satisfies Reply); }
};
