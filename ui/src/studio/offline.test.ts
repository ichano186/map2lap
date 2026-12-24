import {afterAll, afterEach, expect, spyOn, test} from "bun:test";
import {groundPictures,prepareStudio} from "./offline";

const fetched=spyOn(globalThis,"fetch");
afterEach(()=>fetched.mockReset());
afterAll(()=>fetched.mockRestore());

test("a Git clone without the generated packs is told to build them",async ()=>{
  fetched.mockImplementation((async ()=>new Response("",{status:404})) as unknown as typeof fetch);
  await expect(prepareStudio()).rejects.toThrow("bun run build");
});

test("a server error is not reported as a missing build",async ()=>{
  fetched.mockImplementation((async ()=>new Response("",{status:500})) as unknown as typeof fetch);
  await expect(prepareStudio()).rejects.toThrow("Could not load Track Studio models.");
});

test("Track Studio waits while its models still load, then opens by itself",async ()=>{
  const asked:string[]=[];
  let looks=0;
  const file=(text:string)=>new Response(text);
  fetched.mockImplementation((async (url:string)=>{
    asked.push(url);
    if (url.startsWith("/api/assets")) return Response.json({groups:{studio:{title:"Track Studio",ready:++looks>2,percent:45}},error:null});
    if (url==="/studio-packs.json") return Response.json({models:["world-a.bin"],index:"index-b.json",texts:"studio-texts-c.json"});
    if (url==="/studio/index-b.json") return Response.json({sheets:{grass:"picture-d.webp",lawn:"picture-d.webp",stone:"picture-e.webp"},
      grounds:{meadow:{colour:"stone",normal:"lawn",repeat:[4,2]}}});
    return file(({"/studio/picture-d.webp":"green","/studio/picture-e.webp":"grey"} as Record<string,string>)[url] ?? "pack");
  }) as unknown as typeof fetch);
  await prepareStudio(1);
  expect(asked.slice(0,4)).toEqual(["/api/assets?want=studio","/api/assets?want=studio","/api/assets?want=studio","/studio-packs.json"]);
  expect(asked.filter(url=>url==="/studio/picture-d.webp")).toHaveLength(1);
  const {colour,normal,repeat}=groundPictures("meadow" as never);
  expect(await colour.text()).toBe("grey");
  expect(await normal!.text()).toBe("green");
  expect(repeat).toEqual([4,2]);
});
