import {afterEach,expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {unzipSync,zipSync} from "fflate";
import {blank} from "../layout";
import {addObjects} from "../objects/objects";
import {projectFile} from "../project";
import {packResource,withoutGroundPictures} from "./resources";
import {blueprintFile,fileName,openBlueprint} from "./blueprint";
import {makeZip,readZip} from "./blueprintZip";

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

test("a stored Blueprint from before DEFLATE opens with its original directory",async ()=>{
  const zip="UEsDBBQAAAAAAAAAIQBmq5tNYQAAAGEAAAASAAAAYmx1ZXByaW50Lm0ybC5qc29ueyJ2ZXJzaW9uIjoxLCJuYW1lIjoiVW50aXRsZWQgdHJhY2si"+
    "LCJjbG9zZWQiOmZhbHNlLCJ3aWR0aCI6MTAsIm5leHRJZCI6MSwibm9kZXMiOltdLCJsZXZlbHMiOltdfVBLAQIUABQAAAAAAAAAIQBmq5tNYQAA"+
    "AGEAAAASAAAAAAAAAAAAAAAAAAAAAABibHVlcHJpbnQubTJsLmpzb25QSwUGAAAAAAEAAQBAAAAAkQAAAAAA";
  expect(await openBlueprint(new Blob([Buffer.from(zip,"base64")]))).toEqual(blank());
});

test("a portable blueprint contains the exact JSON and both packs, read back under their expected digests",async ()=>{
  const {packs,reads,writes}=library(), file=await blueprintFile(plan);
  expect(fileName(plan)).toBe("Río  montaña.m2l.zip");
  expect(file.type).toBe("application/zip");
  const parts=unzipSync(await bytes(file));
  expect(file.size).toBeLessThan(ground.size/5);
  expect(new DataView(await file.slice(0,30).arrayBuffer()).getUint16(8,true)).toBe(8);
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

test("the road pack travels with its ground pictures and is restored under its own digest",async ()=>{
  const {packs,reads,writes}=library();
  const material=packResource({name:"Street"},[new Blob(["lines"])]),road=await key(material);
  packs.set(road,material);
  const measured={...plan,resources:{...resources,road}}, file=await blueprintFile(measured);
  packs.clear();
  expect(await openBlueprint(file)).toEqual(measured);
  expect(reads.sort()).toEqual(Object.values(measured.resources).sort());
  expect(writes.sort()).toEqual(reads);
});

test("leaving pictures out of a download keeps the local blueprint and never reads the images",async ()=>{
  const {packs,reads}=library();
  const asphalt=packResource({name:"Asphalt"},[]),road=await key(asphalt);
  packs.set(road,asphalt);
  const local={...plan,resources:{...resources,road}},download=withoutGroundPictures(local);
  const file=await blueprintFile(download);
  expect(local.resources).toEqual({...resources,road});
  expect(reads.sort()).toEqual([road,resources.scenery].sort());
  const parts=unzipSync(await bytes(file));
  expect(parts["resources/"+resources.ground]).toBeUndefined();
  expect(Buffer.from(parts["blueprint.m2l.json"])).toEqual(Buffer.from(projectFile(download)));
  expect(download.resources).toEqual({road,scenery:resources.scenery});
  expect(await openBlueprint(file,undefined,()=>{throw new Error("Intentional omission");})).toEqual(download);
  const bare=withoutGroundPictures({...drawing,resources:{ground:resources.ground}});
  expect(fileName(bare)).toEndWith(".m2l.json");
  expect(await openBlueprint(await blueprintFile(bare))).toEqual(drawing);
});

test("a ZIP missing only the picture entry opens with a warning and verifies its other packs",async ()=>{
  const {writes}=library();
  const json=new Blob([projectFile(plan)]);
  const zip=await makeZip(new Map([["blueprint.m2l.json",json],["resources/"+resources.scenery,scenery]]));
  let warned=0;
  const missing=()=>warned++;
  expect(await openBlueprint(zip,undefined,missing)).toEqual({...drawing,resources:{scenery:resources.scenery}});
  expect(writes).toEqual([resources.scenery]);
  expect(warned).toBe(1);
  const broken=await makeZip(new Map([["blueprint.m2l.json",json]]));
  await expect(openBlueprint(broken,undefined,missing)).rejects.toThrow();
  await expect(openBlueprint(zip.slice(0,-1),undefined,missing)).rejects.toThrow();
  expect(warned).toBe(1);
  expect(writes).toEqual([resources.scenery]);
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
  const at=30+"blueprint.m2l.json".length+2;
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

const custom="3".repeat(64), supplied="4".repeat(64);
const pose={x:22,y:40,turn:27,raise:.5,scale:2};
const withModels=(id:string)=>addObjects(drawing,{id,name:"Cabin"},[pose,{...pose,x:60}])!;
const glb=new Blob(["owned geometry"]);

function models() {
  const scene=packResource({format:"scenery",version:1,items:[{library:custom},{library:supplied},{library:"map2lap/birch"},{}]},[]);
  const requests:string[]=[],uploads:string[]=[],received:string[]=[];
  globalThis.fetch=(async (url:string,options:RequestInit={})=>{
    const body=options.body;
    if (url.startsWith("/api/studio/resources")) {
      if (body) return Response.json({id:await key(body as Blob)});
      return new Response(scene);
    }
    if (url==="/api/library/models/shipped") return Response.json([supplied]);
    if (url.startsWith("/api/library/model-imports?")) {
      uploads.push(await (body as Blob).text());
      return Response.json({token:await key(body as Blob)});
    }
    if (url==="/api/library/models") {
      const {restore_id}=JSON.parse(body as string);
      received.push(restore_id);
      return Response.json({model:{id:restore_id}});
    }
    requests.push(url);
    if (url==="/api/library/models/"+custom+"/original") return new Response(glb);
    if (url==="/api/library/models/"+custom)
      return Response.json({id:custom,name:"Cabin",category:"building",anchor:[1,2,3],schema:1,kind:"model",
        model:{file:"original/model.glb",filename:"cabin.glb",sha256:await key(glb),bytes:glb.size}});
    return new Response(null,{status:404});
  }) as unknown as typeof fetch;
  return {scene,requests,uploads,received};
}

test("shipped objects with names or package hashes and design parts stay references in plain JSON",async ()=>{
  const {requests}=models();
  for (const id of ["map2lap/birch",supplied,"alpine_hut|floor"]) {
    const plan=withModels(id), file=await blueprintFile(plan);
    expect(fileName(plan,file)).toEndWith(".m2l.json");
    expect(await bytes(file)).toEqual(projectFile(plan));
  }
  expect(requests).toEqual([]);
});

test("the same custom model in hand placements and scenery travels once even when either is absent",async ()=>{
  for (const mode of ["hand","scene","both"]) {
    const {requests,uploads,received,scene}=models();
    const plan={...mode==="scene" ? drawing : withModels(custom),...mode!=="hand" && {resources:{scenery:await key(scene)}}};
    const file=await blueprintFile(plan),contents=unzipSync(await bytes(file));
    expect(file.type).toBe("application/zip");
    expect(Object.keys(contents).filter(path=>path.startsWith("models/"))).toEqual(["models/"+custom+".json","models/"+custom+".glb"]);
    expect(contents["models/"+custom+".glb"]).toEqual(await bytes(glb));
    expect(requests).toEqual(["/api/library/models/"+custom,"/api/library/models/"+custom+"/original"]);
    expect(await openBlueprint(file)).toEqual(plan);
    expect(uploads).toEqual(["owned geometry"]);
    expect(received).toEqual([custom]);
  }
});

test("a missing own model fails the export, an interrupted ZIP never imports a partial model",async ()=>{
  const {uploads}=models();
  await expect(blueprintFile(withModels("9".repeat(64)))).rejects.toThrow();
  const zip=await blueprintFile(withModels(custom));
  await expect(openBlueprint(zip.slice(0,-3))).rejects.toThrow();
  expect(uploads).toHaveLength(0);
});

test("a package with a substituted model card or unexpected file path is rejected before upload",async ()=>{
  const {uploads}=models();
  const files=unzipSync(await bytes(await blueprintFile(withModels(custom))));
  const path="models/"+custom+".json",card=JSON.parse(new TextDecoder().decode(files[path]));
  for (const altered of [{...card,id:"0".repeat(64)},{...card,model:{...card.model,file:"../bad.glb"}},
    {...card,model:{...card.model,filename:"bad/asset.glb"}}]) {
    const parts=new Map(Object.entries(files).map(([name,data])=>[name,new Blob([name===path ? JSON.stringify(altered) : data])]));
    await expect(openBlueprint(await makeZip(parts))).rejects.toThrow();
  }
  expect(uploads).toHaveLength(0);
});

test("an archive cannot inflate more bytes than declared or exceed the per-entry limit",async ()=>{
  library();
  const zip=await blueprintFile(plan), data=await bytes(zip),view=new DataView(data.buffer);
  const name="blueprint.m2l.json",index=30+name.length+view.getUint32(18,true);
  const file=await readZip(zip);
  await expect(file!.take(name,5)).rejects.toThrow();
  view.setUint32(index+22,1,true);
  const changed=await readZip(new Blob([data]));
  await changed!.take(name);
  const first=Object.values(resources).sort()[0];
  await expect(changed!.take("resources/"+first)).rejects.toThrow();
});
