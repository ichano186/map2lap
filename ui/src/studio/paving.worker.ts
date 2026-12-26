import {trace} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";
import {previewRoad, type drawingRequest} from "./previewRoad";

/** Sample a drawing and send the finished arrays to the renderer without a second copy. */
self.onmessage=({data:{plan,extraStations,grid}}:MessageEvent<ReturnType<typeof drawingRequest>>)=>{
  const road=trace(plan);
  const surface={...ribbon(plan,road,profile(plan,road),extraStations),grid};
  const mesh=previewRoad(surface);
  const buffers=new Set<ArrayBuffer>();
  const collect=(value:unknown)=>{
    if (ArrayBuffer.isView(value)) buffers.add(value.buffer as ArrayBuffer);
    else if (value && typeof value==="object") for (const child of Object.values(value)) collect(child);
  };
  collect(mesh);
  self.postMessage(mesh,{transfer:[...buffers]});
};
