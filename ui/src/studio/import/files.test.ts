import {afterEach,expect,test} from "bun:test";
import {blank} from "../layout";
import {openBlueprint} from "../files/blueprint";
import {drawingOf,type TrackSource} from "./files";

const real=globalThis.fetch;
afterEach(()=>{ globalThis.fetch=real; });

const scenery="1".repeat(64), ground="2".repeat(64);
const project=(resources?:Record<string,string>)=>new Blob([JSON.stringify({...blank(),resources})]);
const source=(file:Blob):TrackSource=>({name:"studio_hill",files:new Map([["data/studio.m2l.json",file]]),objects:{},handedOn:new Set()});

function library(ids:string[]) {
  const reads:string[]=[];
  globalThis.fetch=(async (url:string,options:RequestInit)=>{
    const id=/\/api\/studio\/resources\/([a-f0-9]{64})\/status$/.exec(url)?.[1];
    if (!id || options.cache!=="no-store") throw new Error("Expected an uncached status request.");
    reads.push(id);
    return ids.includes(id) ? Response.json({size:450000000}) : Response.json({error:"Not found"},{status:404});
  }) as unknown as typeof fetch;
  return reads;
}

test("a missing pack asks for the Blueprint ZIP instead of falling back to a new import",async()=>{
  const reads=library([scenery]), file=project({scenery,ground});
  await expect(drawingOf(source(file))).rejects.toThrow(/Blueprint file \(\.m2l\.zip\)/);
  expect(reads.sort()).toEqual([scenery,ground]);
  await expect(openBlueprint(file)).rejects.toThrow(/\.m2l\.zip/);
});

test("opening an installed road checks each pack once and does not fetch any model or picture",async()=>{
  const reads=library([scenery,ground]);
  expect(await drawingOf(source(project()))).toEqual(blank());
  expect(reads).toEqual([]);
  const resources={scenery,ground:scenery};
  expect((await drawingOf(source(project(resources))))?.resources).toEqual(resources);
  expect(reads).toEqual([scenery]);
});

test("a library error is distinct from a missing pack",async()=>{
  globalThis.fetch=(async ()=>Response.json({error:"Library unavailable"},{status:500})) as unknown as typeof fetch;
  await expect(drawingOf(source(project({ground})))).rejects.toThrow("Library unavailable");
});
