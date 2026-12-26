import {expect, test} from "bun:test";
import {add, blank, patch, trace} from "./layout";
import {profile, setLevel} from "./profile";
import {ribbon} from "./road";
import {EXTRA_PREVIEW_ROWS, roadMesh} from "./pavement";
import {drawingRequest, previewQueue, previewRoad, type PreviewRoad} from "./previewRoad";
import {packRoad} from "./measured/road";
import {framesOf} from "./startPit";
import {placeGrid} from "./grid";

function road() {
  const plan=patch(add(blank(),[{x:0,y:0},{x:120,y:20},{x:240,y:10}]),1,{width:9,bank:6,lanes:3});
  const drawing=setLevel(plan,1,.6,12), path=trace(drawing);
  return ribbon(drawing,path,profile(drawing,path),[2.159,9.487,155.7]);
}

test("the immediate guide yields to the original measured faces, markings and grid in a real worker",async()=>{
  const rows=[0,5,10].map(x=>[x,0,120+x,null,8,0] as const);
  const surface=packRoad(0,2,{vertices:Float64Array.of(0,0,0, 0,1,-2.523491987654, 2,0,0, 2,1,-1.75),
    indices:Uint32Array.of(0,1,2, 2,1,3),grip:Uint8Array.of(1,2),
    picture:{uv:Float32Array.of(0,0,0,1,1,0,1,1),materials:Uint16Array.of(3,4)}});
  const plan=patch(add(blank(),[{x:0,y:0},{x:10,y:0}]),0,{curve:{kind:"band",rows,surface:[surface]}});
  const path=trace(plan),level=profile(plan,path),position={along:0,turn:0,offset:0,lift:0};
  const places=placeGrid({start:{at:5,left:position,right:position},splits:[],cars:[],prints:[{owner:"start",material:1,
    vertices:[0,0,0,0,0,.5,0,0,.5,0,0,.2,0,0,1],indices:[0,1,2]}]},5,path.length,framesOf(plan,path,level));
  const guide={...ribbon(plan,path,level,[3.2]),grid:{slots:0,first:1,step:8,columns:1,places}};
  const expected=roadMesh(guide,EXTRA_PREVIEW_ROWS),direct=previewRoad(guide,0);
  expect(direct.facets).toBeUndefined();
  expect(direct.stations).toHaveLength(4);
  expect(expected.facets?.prints).toHaveLength(1);
  const worker=new Worker(new URL("./paving.worker.ts",import.meta.url).href);
  try {
    const full=await new Promise<PreviewRoad>((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=reject;
      worker.postMessage(drawingRequest(guide));
    });
    expect(full.position).toEqual(expected.position);
    expect(full.facets).toEqual(expected.facets!);
    expect(full.bounds.min[1]).toBeCloseTo(120-2.523491987654,4);
  } finally { worker.terminate(); }
});

test("the road worker lays the same asphalt, including pit stations, banking and a change of lanes",async()=>{
  const surface=road(), expected=roadMesh(surface,EXTRA_PREVIEW_ROWS);
  const worker=new Worker(new URL("./paving.worker.ts",import.meta.url).href);
  try {
    const made=await new Promise<PreviewRoad>((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=reject;
      worker.postMessage(drawingRequest(surface));
    });
    for (const k of ["position","normal","uv","indices","stations","ends"] as const) {
      expect(made[k]).toEqual(expected[k]);
    }
    expect(made.split).toEqual(expected.split!);
    expect(made.metres.length).toBe(made.uv.length);
    expect(made.lanes?.length).toBe(made.uv.length);
    expect(made.bounds).toBeDefined();
    expect(made.bounds).toEqual(previewRoad(surface).bounds);
  } finally { worker.terminate(); }
});

test("an unreadable reply falls back to the latest drawing and disposes the worker",()=>{
  const worker={postMessage(){},terminate(){},onmessageerror:null} as unknown as Worker;
  const a=road(),b=road(),installed:unknown[]=[];
  const queue=previewQueue(()=>worker,(surface,mesh)=>installed.push([surface,mesh.stations.length]));
  queue.request(a);
  queue.request(b);
  worker.onmessageerror?.(new MessageEvent("messageerror"));
  expect(installed).toEqual([[b,roadMesh(b,EXTRA_PREVIEW_ROWS).stations.length]]);
  expect(worker.onmessage).toBeNull();
  expect(worker.onerror).toBeNull();
  queue.dispose();
});

test("dragging many points keeps only the last pending drawing and releases the worker on close",()=>{
  const sent:unknown[]=[], installed:unknown[]=[];
  let closed=false;
  const worker={postMessage:(input:unknown)=>sent.push(input),terminate(){ closed=true; },
    onmessage:null as null|((e:{data:PreviewRoad})=>void),onerror:null};
  const queue=previewQueue(()=>worker as unknown as Worker,s=>installed.push(s));
  const a=road(),b=road(),c=road();
  queue.request(a);
  queue.request(b);
  queue.request(c);
  expect(sent).toHaveLength(1);
  worker.onmessage!({data:{} as PreviewRoad});
  expect(sent).toHaveLength(2);
  expect(installed).toHaveLength(0);
  worker.onmessage!({data:{} as PreviewRoad});
  expect(installed).toHaveLength(1);
  expect(installed[0]).toBe(c);
  queue.request(a);
  queue.clear();
  worker.onmessage!({data:{} as PreviewRoad});
  expect(installed).toHaveLength(1);
  queue.dispose();
  expect(closed).toBe(true);
});
