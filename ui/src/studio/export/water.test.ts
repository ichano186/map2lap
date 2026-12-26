import {expect,test} from "bun:test";
import type {Mesh,Part} from "../model";
import {packScene,decodeScenery} from "../objects/sceneryResource";
import {previewKeys} from "../pictures";
import {convertKn5} from "../import/convert";
import type {TrackSource} from "../import/files";
import {readKn5} from "../import/kn5Read";
import {collectScenery} from "../import/sceneObjects";
import {kn5,kn5Track} from "./kn5";
import {waterOf} from "./water";

const surface=(kind?:"water"|"foam"):Part=>({
  material:kind ? {name:kind,texture:kind+".png",flow:{kind,waves:"waves"}} : {name:"stone"},
  position:Float32Array.of(0,0,0,2,0,0,0,0,2),normal:Float32Array.of(0,1,0,0,1,0,0,1,0),
  uv:Float32Array.of(-.5,.1,1,0,0,1), indices:Uint32Array.of(0,2,1),
});
const matrices=Float32Array.of(0,0,-1,0,0,1,0,0,1,0,0,0,20,7,30,1);
const files=Object.fromEntries(["water","foam"].flatMap(kind=>["ini","lua"].map(ext=>["extension/studio_"+kind+"."+ext,kind+ext])));
const sheets=Object.fromEntries(["water.png","foam.png","waves"].map(name=>[name,new Blob([name],{type:"image/png"})]));

test("a water model keeps both pictures in the independent project and ignores source scripts",async()=>{
  const models=["water","foam"].map((kind,i)=>({name:"nocol_"+kind+"_0_0",parts:[surface(i ? "foam":"water")]}));
  const file=new Blob([kn5(models,new Map([["water.png",Uint8Array.of(1,2)],["foam.png",Uint8Array.of(3,4)]]))]);
  const kn=await readKn5(file);
  kn.materials[0].name="water";
  kn.materials[1].name="foam";
  const mesh=convertKn5(kn,file).meshes.map(({vertices,indices,renderable},i)=>({source:kn.meshes[i],vertices,indices,shown:renderable}));
  const source:TrackSource={name:"Lake",files:new Map([
    ["Lake.kn5",file],["extension/water_anim.lua",new Blob(["untrusted"])],["extension/foam_anim.lua",new Blob(["untrusted"])],
    ["extension/water_waves.png",sheets.waves]]),handedOn:new Set(),objects:{}};
  const blob=packScene(await collectScenery(source,kn,mesh));
  source.files.clear();
  const scene=await decodeScenery("c".repeat(64),blob);
  const parts=scene.models[scene.refs[0].key].ready!;
  expect(parts.map(p=>p.material.flow?.kind)).toEqual(["water","foam"]);
  expect(parts[0].material.flow!.waves).toBe(parts[1].material.flow!.waves);
  expect(Object.keys(scene.sheets)).toHaveLength(3);
  for (const {material} of parts) {
    expect(previewKeys(material)).toContain(material.flow!.waves);
    expect(await scene.sheets[material.flow!.waves].text()).toBe("waves");
  }
  expect(await blob.text()).not.toContain("untrusted");
});

test("AC displays the original UVs at the edited pose, with separate water and shore visibility",async()=>{
  const water=surface("water"),foam=surface("foam"),stone=surface();
  const river:Mesh={name:"River",parts:[water,foam],matrices};
  const bank:Mesh={name:"Bank",parts:[stone],matrices};
  const result=waterOf([river,bank]);
  expect(result.rest).toEqual([bank]);
  const packed=kn5Track(result.surfaces(),new Map());
  expect(packed.meshes).toHaveLength(2);
  for (const [i,m] of packed.meshes.entries()) {
    expect(m.name.startsWith(i?"nocol_studio_foam_":"nocol_studio_water_")).toBe(true);
    expect(m.shadows).toBe(false);
    expect(m.lodOut-m.sphere[3]).toBeCloseTo(i?400:6000);
    expect(Array.from(m.vertices.slice(0,3))).toEqual([20,7,30]);
    expect(Array.from(m.vertices.slice(11,14))).toEqual([22,7,30]);
    expect(Array.from(m.vertices.slice(22,25))).toEqual([20,7,28]);
    expect(m.vertices.slice(6,8)).toEqual(water.uv.slice(0,2));
  }
  expect(Array.from(water.position.slice(0,3))).toEqual([0,0,0]);
  const sent=new Map<string,string|Uint8Array>();
  const config=await result.write({sheets,files},(path,data)=>sent.set(path,data));
  expect(config).toBe("waterinifoamini");
  expect(sent.size).toBe(5);
  for (const kind of ["water","foam"]) expect(sent.get("extension/studio_"+kind+".lua")).toBe(kind+"lua");
  expect(new TextDecoder().decode(sent.get("extension/studio_waves.png") as Uint8Array)).toBe("waves");
  await expect(result.write({sheets:{},files},()=>{})).rejects.toThrow();
});

test("a dry project needs no water files and a mixed model keeps its ordinary pieces",async()=>{
  const dry:Mesh={name:"Pier",parts:[surface()],matrices};
  const result=waterOf([dry]);
  expect(result.rest[0]).toBe(dry);
  expect([...result.surfaces()]).toHaveLength(0);
  expect(await result.write({files:{}},()=>{throw new Error("unexpected file");})).toBe("");
  const mixed=waterOf([{...dry,parts:[...dry.parts,surface("foam")]}]);
  expect(mixed.rest).toEqual([dry]);
  expect(await mixed.write({files,sheets},()=>{})).toBe("foamini");
  expect([...mixed.surfaces()]).toHaveLength(1);
});

test("the level of a water tile crossing zero height round-trips exactly",async()=>{
  const river=surface("water");
  river.position[1]=-1.1;
  river.position[4]=river.position[7]=3.009;
  const file=new Blob([kn5([{name:"nocol_water_0_0",parts:[river]}],new Map([["water.png",Uint8Array.of(1,2)]]))]);
  const kn=await readKn5(file);
  kn.materials[0].name="water";
  const mesh=convertKn5(kn,file).meshes.map(({vertices,indices,renderable},i)=>({source:kn.meshes[i],vertices,indices,shown:renderable}));
  const source:TrackSource={name:"Lake",files:new Map([
    ["Lake.kn5",file],["extension/water_anim.lua",new Blob([])],["extension/water_waves.png",sheets.waves]]),handedOn:new Set(),objects:{}};
  const scene=await collectScenery(source,kn,mesh);
  const local=scene.models[0].parts![0];
  expect(Math.fround(scene.poses[1]+local.position[4])).toBe(river.position[4]);
});
