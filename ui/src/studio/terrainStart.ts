import {studioWorker} from "./offline";
import type {Resources} from "./files/resources";
import type {HeightMap} from "./measured/map";
import type {RoadGuide} from "./road";

declare const STUDIO_TERRAIN_WORKER:string;

export type TerrainPart={heightMap:HeightMap;surface:RoadGuide}|{resources:Resources};
export const terrainWorker=()=>studioWorker("terrain",typeof STUDIO_TERRAIN_WORKER==="undefined" ? undefined : STUDIO_TERRAIN_WORKER);

/** One worker in waiting per open operation. Only the matching completed Blueprint can take it. */
export function terrainStart(create=terrainWorker) {
  let worker:Worker|undefined;
  let map:HeightMap|undefined;
  function cancel() {
    if (worker) { worker.onerror=null; worker.terminate(); }
    worker=undefined;
    map=undefined;
  }
  return {
    cancel,
    prepare(port:MessagePort) {
      cancel();
      try {
        worker=create();
        worker.onerror=cancel;
        worker.postMessage({prepare:port},[port]);
      } catch { port.close(); cancel(); }
    },
    keep(value?:HeightMap) {
      if (!value) cancel();
      else map=value;
    },
    take(value?:HeightMap) {
      if (value && value===map && worker) {
        const ready=worker;
        ready.onerror=null;
        worker=undefined;
        map=undefined;
        return ready;
      }
    },
  };
}
