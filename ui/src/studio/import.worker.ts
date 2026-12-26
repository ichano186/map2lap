import {toBlueprint} from "./import/blueprint";
import {drawingOf,installedTrack} from "./import/files";
import {songDrawing} from "./import/song";
import type {Progress,Request} from "./import/open";

const send=(event:Progress)=>self.postMessage(event);
self.onmessage=async({data:{name,title,memoryGb,previous}}:MessageEvent<Request>)=>{
  try {
    const source=await installedTrack(name);
    if (previous) {
      send({layout:await toBlueprint(source,{memoryGb,previous}),installed:false});
      return;
    }
    let missingGround=false;
    const own=await drawingOf(source,()=>{ missingGround=true; });
    const layout=own ?? await songDrawing(source) ??
      await toBlueprint(source,{name:title,memoryGb,preview:preview=>send({preview})});
    send({layout,installed:!!own,missingGround});
  } catch (error) {
    send({error:error instanceof Error ? error.message : "The track could not be read."});
  }
};
