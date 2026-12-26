import {afterEach,expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {unzipSync,zipSync} from "fflate";
import {blank} from "../layout";
import {projectFile} from "../project";
import {packResource} from "./resources";
import {blueprintFile,fileName,openBlueprint} from "./blueprint";

const real=globalThis.fetch;
afterEach(()=>{ globalThis.fetch=real; });
const bytes=async (file:Blob)=>new Uint8Array(await file.arrayBuffer());
const key=async (file:Blob)=>createHash("sha256").update(await bytes(file)).digest("hex");
const drawing={...blank(),name:"Río / montaña"};
const scenery=packResource({name:"Cabin"},[new Blob(["model"])]);
const ground=packResource({name:"Snow"},[new Blob([new Uint8Array(5*1024**2+1),"picture"])]);
const resources={scenery:await key(scenery),ground:await key(ground)};
const plan={...drawing,resources};

function library() {
  const packs=new Map([[resources.scenery,scenery],[resources.ground,ground]]);
  const reads:string[]=[], writes:string[]=[];
  globalThis.fetch=(async (url:string,options:RequestInit)=>{
    if (options.method==="POST") {
      const pack=options.body as Blob, id=await key(pack);
      writes.push(id);
      if (new Headers(options.headers).get("X-Studio-Resource")!==id) return new Response(null,{status:400});
      return Response.json({id});
    }
    const id=url.split("/").at(-1)!;
    reads.push(id);
    return packs.has(id) ? new Response(packs.get(id)) : new Response(null,{status:404});
  }) as unknown as typeof fetch;
  return {packs,reads,writes};
}

test("plain blueprints are unchanged and require no server",async ()=>{
  const {reads,writes}=library(), file=await blueprintFile(drawing);
  expect(fileName(drawing)).toBe("Río  montaña.m2l.json");
  expect(file.type.split(";")[0]).toBe("application/json");
  expect(await bytes(file)).toEqual(projectFile(drawing));
  expect(await openBlueprint(file)).toEqual(drawing);
  expect([reads,writes]).toEqual([[],[]]);
});

test("a portable blueprint contains the exact JSON and both packs, read back under their expected digests",async ()=>{
  const {packs,reads,writes}=library(), file=await blueprintFile(plan);
  expect(fileName(plan)).toBe("Río  montaña.m2l.zip");
  expect(file.type).toBe("application/zip");
  const parts=unzipSync(await bytes(file));
  expect(Object.keys(parts).sort()).toEqual(["blueprint.m2l.json","resources/"+resources.scenery,"resources/"+resources.ground].sort());
  expect(parts["blueprint.m2l.json"]).toEqual(projectFile(plan));
  for (const [hash,blob] of packs) expect(parts["resources/"+hash]).toEqual(await bytes(blob));
  packs.clear();
  expect(await openBlueprint(file)).toEqual(plan);
  expect(reads.sort()).toEqual(Object.values(resources).sort());
  expect(writes.sort()).toEqual(reads);
});

test("each resource occurs once and a missing pack prevents exporting an incomplete file",async ()=>{
  const {packs,reads,writes}=library(), shared={...drawing,resources:{scenery:resources.scenery,ground:resources.scenery}};
  const file=await blueprintFile(shared);
  expect(await openBlueprint(file)).toEqual(shared);
  expect(reads).toEqual([resources.scenery]);
  expect(writes).toEqual(reads);
  packs.clear();
  await expect(blueprintFile(plan)).rejects.toThrow();
});

test("the server must accept the requested hash, even for an intact ZIP with valid CRCs",async ()=>{
  const {packs,writes}=library();
  packs.set(resources.scenery,packResource({name:"Other"},[new Blob(["model"])]));
  const file=await blueprintFile({...drawing,resources:{scenery:resources.scenery}});
  await expect(openBlueprint(file)).rejects.toThrow();
  expect(writes).toHaveLength(1);
  expect(writes[0]).not.toBe(resources.scenery);
});

test("reject damaged payloads, unlisted paths and incomplete archives before posting any pack",async ()=>{
  const {writes}=library(), file=await blueprintFile(plan), data=await bytes(file);
  const parts=unzipSync(data);
  const damaged=data.slice();
  const at=Buffer.from(damaged.buffer).indexOf("Snow");
  expect(at).toBeGreaterThan(0);
  damaged[at]^=1;
  const extra=(path:string)=>new Blob([zipSync({...parts,[path]:new Uint8Array([0])},{level:0})]);
  for (const bad of [new Blob([damaged]),file.slice(0,-1),new Blob([file,"x"]),extra("../file"),extra("resources/"+"a".repeat(64)),
      new Blob([zipSync({"blueprint.m2l.json":projectFile(plan)})])]) {
    await expect(openBlueprint(bad)).rejects.toThrow();
  }
  const stopped=AbortSignal.abort();
  await expect(openBlueprint(file,stopped)).rejects.toThrow();
  expect(writes).toHaveLength(0);
});
