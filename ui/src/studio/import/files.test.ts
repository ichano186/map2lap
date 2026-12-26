import {afterEach,expect,test} from "bun:test";
import {kn5} from "../export/kn5";
import {MAX_FILE} from "../project";
import {readKn5} from "./kn5Read";
import {blank} from "../layout";
import {openBlueprint} from "../files/blueprint";
import {drawingOf,type TrackSource} from "./files";

const real=globalThis.fetch;
afterEach(()=>{ globalThis.fetch=real; });

const scenery="1".repeat(64), ground="2".repeat(64);
const project=(resources?:Record<string,string>)=>new Blob([JSON.stringify({...blank(),resources})]);
const source=(file:Blob):TrackSource=>({name:"studio_hill",files:new Map([["data/studio.m2l.json",file]]),objects:{}});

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

test("a missing scenery pack asks for the Blueprint ZIP instead of falling back to a new import",async()=>{
  const reads=library([ground]), file=project({scenery,ground});
  await expect(drawingOf(source(file))).rejects.toThrow(/Blueprint file \(\.m2l\.zip\)/);
  expect(reads.sort()).toEqual([scenery,ground]);
  await expect(openBlueprint(file)).rejects.toThrow(/\.m2l\.zip/);
});

test("an installed or loose blueprint can open on Studio ground if only its pictures are absent",async()=>{
  const road="3".repeat(64),reads=library([scenery,road]), file=project({scenery,ground,road});
  let warned=0;
  const missing=()=>warned++;
  expect((await drawingOf(source(file),missing))?.resources).toEqual({scenery,road});
  expect(reads.sort()).toEqual([scenery,ground,road]);
  expect((await openBlueprint(file,undefined,missing)).resources).toEqual({scenery,road});
  expect(await openBlueprint(project({ground}),undefined,missing)).toEqual(blank());
  expect(warned).toBe(3);
  expect(await drawingOf(source(project({road})),missing)).toEqual({...blank(),resources:{road}});
  await expect(openBlueprint(project({ground,road:ground}),undefined,missing)).rejects.toThrow(/\.m2l\.zip/);
  await expect(openBlueprint(project({ground,scenery:"4".repeat(64)}),undefined,missing)).rejects.toThrow(/\.m2l\.zip/);
  expect(warned).toBe(3);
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

test("a linked file cannot discard a separate copy, resources or a mismatched reference",async()=>{
  const land={track:"hill",road:"3/ab"};
  for (const older of [{land:{...land,copy:"old"}},{land,resources:{scenery}},{land,source:"other"},{source:"hill"}]) {
    const file=new Blob([JSON.stringify({...blank(),...older})]);
    await expect(openBlueprint(file)).rejects.toThrow(/older blueprint/i);
  }
  const unsafe=new Blob([JSON.stringify({...blank(),land:{...land,track:"../hill"}})]);
  await expect(openBlueprint(unsafe)).rejects.toThrow(/blueprint/);
});

test("a KN5 written by Studio reads back with its geometry in place",async()=>{
  const material={name:"road",colour:[1,1,1]} as never;
  const part={position:new Float32Array([0,1,2,3,4,5,6,7,8]),normal:new Float32Array([0,1,0,0,1,0,0,1,0]),uv:new Float32Array(6),
    indices:new Uint32Array([0,1,2]),material};
  const file=new Blob([kn5([{name:"1ROAD_a",parts:[part]}] as never,new Map([["solid_255_255_255",new Uint8Array([1,2,3])]]))]);
  const read=await readKn5(file), [mesh]=read.meshes;
  expect(mesh.vertices).toBe(3);
  expect(read.textures[0].size).toBe(3);
  expect(read.materials[mesh.material].diffuse).toBe(read.textures[0].name);
  expect([...new Float32Array(read.body.slice(mesh.at-read.bodyAt,mesh.at-read.bodyAt+12))]).toEqual([0,1,2]);
});

test("a track that was drawn in Studio opens as its own drawing, unless its files were changed since",async()=>{
  const drawn={version:1,name:"Ridge",closed:false,width:9,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"auto"}},{id:2,x:90,y:0,curve:{kind:"auto"}}]};
  const source=(files:Record<string,string>):TrackSource=>({name:"m2l_studio_ridge",objects:{},files:new Map(Object.entries(files).map(([path,text])=>[path,new Blob([text])]))});
  const path="data/studio.m2l.json", text=JSON.stringify(drawn);
  expect(await drawingOf(source({[path]:text}))).toMatchObject({name:"Ridge",width:9});
  // One that came from an installed track carries land that its drawing does not describe.
  expect(await drawingOf(source({[path]:JSON.stringify({...drawn,source:"hill"})}))).toBeNull();
  expect(await drawingOf(source({[path]:text,"data/map2lap_editor/edits.json":"{}"}))).toBeNull();
  expect(await drawingOf(source({[path]:"{}"}))).toBeNull();
  expect(await drawingOf(source({}))).toBeNull();
  // The installed file can have been replaced by anything. Check its size before asking for the bytes.
  const large=source({[path]:text}), original=large.files.get(path)!;
  let read=false;
  large.files.set(path,{size:MAX_FILE+1,slice:()=>original,arrayBuffer:()=>{ read=true; return original.arrayBuffer(); }});
  expect(await drawingOf(large)).toBeNull();
  expect(read).toBe(false);
});
