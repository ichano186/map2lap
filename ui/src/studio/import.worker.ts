import {toBlueprint} from "./import/blueprint";
import {drawingOf,installedTrack} from "./import/files";
import {songDrawing} from "./import/song";
import type {TerrainPart} from "./terrainStart";
import type {Progress,Request} from "./import/open";

const send=(event:Progress)=>self.postMessage(event);
self.onmessage=async({data:{name,title,memoryGb,previous}}:MessageEvent<Request>)=>{
  // Send the measured land and stored file IDs directly to the preview worker.
  // Routing the arrays through the page would copy every mountain twice.
  let port:MessagePort|undefined;
  function prepare(part:TerrainPart) {
    if (!port) {
      const {port1,port2}=new MessageChannel();
      port=port1;
      self.postMessage({prepare:port2} satisfies Progress,{transfer:[port2]});
    }
    port.postMessage(part);
  }
  try {
    const source=await installedTrack(name);
    if (previous) {
      send({layout:await toBlueprint(source,{memoryGb,previous}),installed:false});
      return;
    }
    let missingGround=false;
    const own=await drawingOf(source,()=>{ missingGround=true; });
    const layout=own ?? await songDrawing(source) ??
      await toBlueprint(source,{name:title,memoryGb,preview:preview=>send({preview}),prepare});
    send({layout,installed:!!own,missingGround});
  } catch (error) {
    send({error:error instanceof Error ? error.message : "The track could not be read."});
  } finally { port?.close(); }
};
