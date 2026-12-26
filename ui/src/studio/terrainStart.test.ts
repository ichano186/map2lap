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
