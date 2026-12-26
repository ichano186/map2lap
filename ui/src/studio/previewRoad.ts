import {isLap, type TrackShape} from "./layout";
import {EXTRA_PREVIEW_ROWS, guideMesh, roadMesh, rowWidth, STRIPS} from "./pavement";
import type {Ribbon,RoadGuide} from "./road";

/** Match Three's box-centred sphere while the finished road is still in the worker.
 * The first draw can otherwise walk several million vertices on the UI thread. Pure. */
function roadBounds(v:Float32Array) {
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for (let k=0;k<v.length;k+=3) for (let i=0;i<3;i++) {
    min[i]=Math.min(min[i],v[k+i]);
    max[i]=Math.max(max[i],v[k+i]);
  }
  const [x,y,z]=min.map((a,i)=>v.length ? (a+max[i])/2 : 0);
  let radius2=0;
  for (let k=0;k<v.length;k+=3) {
    const dx=v[k]-x,dy=v[k+1]-y,dz=v[k+2]-z;
    radius2=Math.max(radius2,dx*dx+dy*dy+dz*dz);
  }
  return {min,max,radius:Math.sqrt(radius2)};
}

/** Rebuild the same samples in a worker. The land, objects and undo history stay in the view. Pure. */
export function drawingRequest({plan,extraStations,grid}:Ribbon & RoadGuide) {
  const {nodes,levels,width,closed,paving,datum,strokes}=plan;
  return {plan:{nodes,levels,width,closed,paving,datum,strokes} satisfies TrackShape,extraStations,grid};
}

/** The road grid and its texture coordinates. Measurements and the gaps use the same rows
 * for the immediate drawing and the finished pavement. Pure. */
export function previewRoad(surface:Ribbon,extra=EXTRA_PREVIEW_ROWS) {
  const road:ReturnType<typeof roadMesh>=extra ? roadMesh(surface,extra) : guideMesh(surface);
  const {position,uv,indices,stations,ends,split,facets}=road;
  const count=facets?.uv.length ?? uv.length;
  const metres=new Float32Array(count),lanes=split && new Float32Array(count);
  if (facets) for (let i=0;i<facets.stations.length;i++) {
    metres[2*i]=facets.metres[i];
    metres[2*i+1]=facets.stations[i];
    if (lanes && facets.lanes) {
      lanes[2*i]=facets.lanes[i];
      lanes[2*i+1]=facets.stations[i];
    }
  }
  else for (let row=0,k=0;row<stations.length;row++) {
    const wide=rowWidth(position,row);
    for (let j=0;j<=STRIPS;j++) {
      metres[k]=(j/STRIPS-.5)*wide;
      metres[k+1]=stations[row];
      if (lanes && split) {
        lanes[k]=j/STRIPS*split[2*row+1]-split[2*row];
        lanes[k+1]=stations[row];
      }
      k+=2;
    }
  }
  // The paving of a design counts faces by their row. Collapse those of a gap instead of taking them out.
  let first=0;
  const gone=surface.parts.map(({gap},i)=>{
    const from=first;
    first+=6*STRIPS*(ends[i]-(i ? ends[i-1] : 0)-1);
    if (gap) indices.fill(0,from,first);
    return !!gap;
  });
  return {...road,metres,lanes,gone,lap:isLap(surface.plan),bounds:roadBounds(facets?.position ?? position)};
}

export type PreviewRoad=ReturnType<typeof previewRoad>;

/** Keep one job in flight and just the latest request behind it. A failed worker falls back
 * to the same full grid on the page. */
export function previewQueue(create:()=>Worker,install:(surface:Ribbon,mesh:PreviewRoad)=>void) {
  let worker:Worker|undefined, running:Ribbon|undefined, latest:Ribbon|undefined, failed=false;
  const stop=()=>{
    if (worker) {
      worker.onmessage=worker.onmessageerror=worker.onerror=null;
      worker.terminate();
      worker=undefined;
    }
    running=undefined;
  };
  const fallback=()=>{
    stop();
    failed=true;
    if (latest) install(latest,previewRoad(latest));
  };
  const begin=()=>{
    if (!latest || running) return;
    if (failed) return fallback();
    try {
      if (!worker) {
        worker=create();
        worker.onerror=e=>{ e.preventDefault(); fallback(); };
        worker.onmessageerror=fallback;
        worker.onmessage=({data}:MessageEvent<PreviewRoad>)=>{
          const done=running;
          running=undefined;
          if (done && done===latest) install(done,data);
          else begin();
        };
      }
      running=latest;
      worker.postMessage(drawingRequest(latest));
    } catch { fallback(); }
  };
  return {
    request(surface:Ribbon) { latest=surface; begin(); },
    clear() { latest=undefined; },
    dispose() { latest=undefined; stop(); }
  };
}
