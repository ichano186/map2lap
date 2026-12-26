import {expect,test} from "bun:test";
import {terrainStart} from "./terrainStart";
import {add,blank,trace} from "./layout";
import {profile} from "./profile";
import {ribbon,terrainGuide} from "./road";
import {DEFAULT_TERRAIN} from "./landscape";
import {landNet} from "./landNet";
import type {TerrainResult} from "./terrain.worker";

function fixture() {
  const transfers:MessagePort[]=[];
  let stopped=0;
  const create=()=>({
    terminate:()=>stopped++,
    postMessage:({prepare}:{prepare:MessagePort},sent:MessagePort[])=>{
      expect(sent).toEqual([prepare]);
      transfers.push(prepare);
    },
  }) as unknown as Worker;
  const start=terrainStart(create);
  const port={} as MessagePort;
  return {start,port,received:transfers,stopped:()=>stopped};
}

test("a prepared worker only passes to the drawing that completed, once",()=>{
  const {start,port,received,stopped}=fixture(),map={tiles:["a"]};
  start.prepare(port);
  expect(received).toEqual([port]);
  expect(start.take(map)).toBeUndefined();
  start.keep(map);
  expect(start.take({tiles:["b"]})).toBeUndefined();
  const worker=start.take(map);
  expect(worker).toBeDefined();
  expect(start.take(map)).toBeUndefined();
  start.cancel();
  expect(stopped()).toBe(0);
});

test("cancel, failure or a different opening drops any unclaimed worker",()=>{
  const {start,port,stopped}=fixture();
  start.prepare(port);
  start.cancel();
  expect(stopped()).toBe(1);
  start.prepare(port);
  start.keep(undefined);
  expect(stopped()).toBe(2);
  start.prepare(port);
  start.prepare(port);
  expect(stopped()).toBe(3);
  start.cancel();
  expect(stopped()).toBe(4);
});

test("a point moved while the first land rises only sends the replacement mesh to the page",async()=>{
  function job(ticket:number,end:number) {
    const plan=add(blank(),[{x:0,y:0},{x:end,y:0}]),road=trace(plan);
    const surface=terrainGuide(ribbon(plan,road,profile(plan,road)));
    const settings=DEFAULT_TERRAIN,{grid}=landNet(surface,settings.width)!;
    return {ticket,settings,surface,memoryGb:8,net:{grid,turn:ticket}};
  }
  const worker=new Worker(new URL("./terrain.worker.ts",import.meta.url).href);
  try {
    const frames:string[]=[];
    const result=await new Promise<TerrainResult>((resolve,reject)=>{
      worker.onerror=reject;
      worker.onmessage=({data})=>{
        if (!data) { reject(new Error("preview failed")); return; }
        if ("risen" in data) {
          frames.push("rise "+data.turn);
          if (data.turn===1) worker.postMessage({cancelTerrain:1});
        } else if ("skipped" in data) {
          frames.push("skip");
          worker.postMessage(job(2,450));
        } else resolve(data);
      };
      worker.postMessage({models:[],texts:new Blob(['{"models":{}}']),textures:new Blob(),sheets:{}});
      worker.postMessage(job(1,160));
    });
    expect(frames).toEqual(["rise 1","skip","rise 2"]);
    expect(result.reset).toBe(true);
    expect("positions" in result && result.positions.some((n,i)=>!(i%3) && n>=450)).toBe(true);
  } finally { worker.terminate(); }
});

test("rapid ground replacements, a cached redraw and retry use the right surface for the author's tree",async()=>{
  const worker=new Worker(new URL("./terrain.worker.ts",import.meta.url).href);
  const plan=add(blank(),[{x:0,y:0},{x:120,y:0}]),road=trace(plan);
  const job=(ticket:number,h:number)=>{
    const surface=terrainGuide(ribbon(plan,road,profile(plan,road)));
    for (const part of surface.parts) for (const row of part.rows) row.h=h;
    return {ticket,settings:DEFAULT_TERRAIN,surface,memoryGb:8};
  };
  try {
    const events:(string|number)[]=[];
    const done=new Promise<void>((resolve,reject)=>{
      worker.onerror=reject;
      worker.onmessage=({data})=>{
        if (!data) events.push("error");
        else if (data.own) events.push(data.own.poses[1]);
        else events.push(data.verges ? "new" : "cached");
        if (events.length===8) resolve();
      };
    });
    const texts=new Blob([JSON.stringify({models:{oak:{size:[4,7,4],bottom:0,parts:[],tree:{name:"oak",width:1}}}})]);
    worker.postMessage({models:[],texts,textures:new Blob(),sheets:{}});
    worker.postMessage(job(1,0));
    worker.postMessage({objects:{models:[{id:"oak",name:"Oak"}],rows:[[1,0,45,13,0,0,1]]},guests:[],turn:1});
    worker.postMessage(job(2,8));
    worker.postMessage({ticket:3,settings:DEFAULT_TERRAIN,memoryGb:8});
    worker.postMessage({...job(4,4),heightMap:{tiles:["invalid"]}});
    worker.postMessage({...job(5,0),heightMap:null});
    await done;
    const start=Number(events[1]);
    // The ground slopes away from the road, but follows its eight-metre lift.
    expect(events).toEqual(["new",start,"new",expect.closeTo(start+8,5),"cached","error","new",start]);
  } finally { worker.terminate(); }
});
