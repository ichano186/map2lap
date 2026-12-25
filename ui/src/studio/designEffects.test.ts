import {test,expect} from "bun:test";
import {effect,lampPlaces,motionAt,animate} from "./designEffects";
import {stands,worldIds,worlds} from "../designCatalog";
import {writeRegions} from "./export/assetto";
import {glb} from "./export/glb";
import {trackScene} from "./export/scene";
import {add,blank} from "./layout";

test("moving objects return to their Blender sockets while fixed items have no per-frame work",()=>{
  for (const key of ["tree/ash","alpine_farmhouse","lava:scoria","pitwall"]) expect(effect(key)).toBeUndefined();
  for (const key of ["alpine_balloon","alpine_glider","alpine_buzzard","mycelium:medusa","ocean:manta",
    "fan:spinner","glacier:rotor","jet:rotor","orbital:wheel","orbit/rock2","wasteland:beam","polar:dish"]) {
    const m=effect(key)!.motion!;
    const start=motionAt(m,0),end=motionAt(m,24);
    const mid=motionAt(m,.17);
    expect(mid).not.toEqual(start);
    expect(start.position).toEqual([0,0,0]);
    for (let i=0;i<3;i++) expect(end.position[i]).toBeCloseTo(start.position[i],5);
    expect(Math.abs(end.rotation[3])).toBeCloseTo(1,5);
    expect(Math.hypot(...mid.rotation)).toBeCloseTo(1,5);
  }
  const base=Float32Array.of(0,0,1.5,0, 0,1,0,0, -2,0,0,0, 15,21,30,1);
  const target=new Float32Array(16);
  animate(effect("fan:spinner")!.motion!,base,0,target,0,.17);
  expect([...target]).not.toEqual([...base]);
  expect(target[12]).toBeCloseTo(15,4);
  animate(effect("fan:spinner")!.motion!,base,0,target,0,24);
  expect([...target].map(v=>Math.round(v*100))).toEqual([...base].map(v=>Math.round(v*100)));
});

test("the Desert pump rod meets the eccentric and walking beam throughout the cycle",()=>{
  const beam=effect("wasteland:beam")!.motion!,crank=effect("wasteland:crank")!.motion!;
  const link=effect("wasteland:link")!.motion!;
  for (let i=0;i<80;i++) {
    const t=i*.1,b=motionAt(beam,t),c=motionAt(crank,t),r=motionAt(link,t);
    const x=-3.2+r.position[0],y=2.3+r.position[1];
    // Both fixed bearings must survive re-centring and rotation of the original models.
    expect(b.position[0]-.5075*b.c-2.015*b.s).toBeCloseTo(-.5075,5);
    expect(b.position[1]-.5075*b.s+2.015*b.c).toBeCloseTo(2.015,5);
    expect(c.position[0]+.235*c.c-.64*c.s).toBeCloseTo(.235,5);
    expect(c.position[1]+.235*c.s+.64*c.c).toBeCloseTo(.64,5);
    expect(x).toBeCloseTo(-4.15+.95*c.c,5);
    expect(y).toBeCloseTo(2.3+.95*c.s,5);
    expect(x-3.4*r.s).toBeCloseTo(-3.2*b.c,5);
    expect(y+3.4*r.c).toBeCloseTo(5.7-3.2*b.s,5);
  }
});

test("Blender keeps the pump rod within one millimetre of its bearing between keyframes",async ()=>{
  const scene=trackScene(add({...blank(),looks:{gate:"none",pit:"none"}},[{x:0,y:0},{x:120,y:0}]),{sheets:{},models:{}},2);
  const matrices=Float32Array.from({length:16},(_,i)=>i%5===0 ? 1 : 0);
  scene.meshes.push({name:"wasteland:link",parts:scene.meshes[0].parts,matrices});
  const data=await glb(scene,new Map()).arrayBuffer(),n=new DataView(data).getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,n)));
  const anim=doc.animations[0],sampler=anim.samplers[anim.channels[0].sampler];
  const view=doc.bufferViews[doc.accessors[sampler.output].bufferView];
  const p=new Float32Array(data,28+n+view.byteOffset,view.byteLength/4);
  // glTF linearly interpolates translation along the chord between samples.
  for (let i=3;i<p.length;i+=3) {
    const radius=Math.hypot(.95+(p[i-3]+p[i])/2,(p[i-2]+p[i+1])/2);
    expect(Math.abs(.95-radius)).toBeLessThan(.001);
  }
});

test("AC visibility cells and Blender keep linked meshes and the same motion and lights",async ()=>{
  const scene=trackScene(add({...blank(),looks:{gate:"none",pit:"none"}},[{x:0,y:0},{x:120,y:0}]),{sheets:{},models:{}},2);
  const matrices=Float32Array.from({length:32},(_,i)=>i%16%5===0 ? 1 : 0);
  const cells=[{start:0,count:2,x:0,h:0,z:0,radius:20,extent:12}];
  const models=["fan:spinner","sodium"].map(name=>({name,parts:scene.meshes[0].parts,matrices,cells}));
  scene.meshes.push(...models);
  const files=new Map<string,string>();
  writeRegions(models,(path,s)=>files.set(path,s));
  const [rotors,lamps]=JSON.parse(files.get("extension/map2lap_studio_1.json")!);
  expect(rotors[6].motion).toEqual(effect("fan:spinner")!.motion);
  expect(lamps[6].light).toEqual(effect("sodium")!.light);
  const bytes=glb(scene,new Map());
  const n=new DataView(await bytes.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await bytes.slice(20,20+n).text());
  expect(doc.meshes.length).toBe(4);
  expect(doc.animations[0].channels.length).toBeGreaterThanOrEqual(2);
  expect(doc.extensions.KHR_lights_punctual.lights.length).toBe(1);
  for (const {target} of doc.animations[0].channels) {
    expect(doc.nodes[target.node].matrix).toBeUndefined();
    expect(doc.nodes[target.node].mesh).toBe(2);
    expect(doc.scenes[0].nodes.includes(target.node)).toBe(false);
  }
});

const own=worldIds.map(world=>worlds[world].stand!).filter(key=>/^(medina|amalfi|halong|norway|redwood|touge)_grandstand$/.test(key));

test("every lamp of a design's grandstand lights its rows, in AC and in Blender",async ()=>{
  expect(own.length).toBe(6);
  for (const key of own) {
    expect(Object.values(stands) as string[]).toContain(key);
    const fx=effect(key)!,places=lampPlaces(fx);
    expect(places.length,key).toBeGreaterThanOrEqual(10);
    // Over both wings, above the heads of the spectators.
    expect(Math.min(...places.map(p=>p[0])),key).toBeLessThan(-18);
    expect(Math.max(...places.map(p=>p[0])),key).toBeGreaterThan(18);
    expect(Math.min(...places.map(p=>p[1])),key).toBeGreaterThan(3);
  }
  // A model whose glass has no measured place hangs one lamp above its middle.
  expect(lampPlaces(effect("jet:case")!)).toEqual([[0,effect("jet:case")!.light![0],0]]);
  const scene=trackScene(add({...blank(),looks:{gate:"none",pit:"none"}},[{x:0,y:0},{x:120,y:0}]),{sheets:{},models:{}},2);
  const matrices=Float32Array.from({length:16},(_,i)=>i%5===0 ? 1 : 0);
  scene.meshes.push({name:own[0],parts:scene.meshes[0].parts,matrices});
  const bytes=glb(scene,new Map()),n=new DataView(await bytes.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await bytes.slice(20,20+n).text());
  const lit=doc.nodes.filter((node:{extensions?:object})=>node.extensions).map((node:{translation:number[]})=>node.translation);
  expect(lit).toEqual(lampPlaces(effect(own[0])!));
  expect(doc.extensions.KHR_lights_punctual.lights.length).toBe(1);
});

test("the original northern lights follow the Norwegian sea level and the actual layout bounds",async ()=>{
  const {worldFiles}=await import("./export/environment");
  const {worldDefaults}=await import("./landscape");
  const {setLevel}=await import("./profile");
  const road=setLevel(add(blank(),[{x:0,y:0},{x:1600,y:0}]),0,.5,-18);
  const effects={worlds:{norway:{config:"sky",assets:{},surfaces:"contact"}},assets:{contact:btoa("")}};
  for (const enabled of [true,false]) {
    const generated={...worldDefaults("norway"),enabled};
    const plan={...road,fastDesign:{world:"norway" as const,seed:1,roadside:false,density:0,generated}};
    const scene=trackScene(plan,{models:{},sheets:{}},2);
    const files=new Map<string,Uint8Array|string>();
    worldFiles(scene,effects,"",(name,data)=>files.set(name,data),"");
    const sky=JSON.parse(String(files.get("extension/map2lap_norwaysky.json")));
    const {x0,z0,x1,z1}=scene.bounds;
    expect(sky.bounds).toEqual([x0,z0,x1,z1]);
    expect(sky.fathoms).toBe(14);
    expect(sky.sea).toBeCloseTo(-23);
    if (enabled) expect(sky.sea).toBeCloseTo(scene.meshes.find(m=>m.name==="norway_sea")!.parts[0].position[1]);
  }
});

test("the selected design carries its own inward sky, trusted scripts and layout-dependent sources",async ()=>{
  const {backdrop,worldFiles}=await import("./export/environment");
  const {worldModels}=await import("./sceneryCatalog");
  const {kn5}=await import("./export/kn5");
  const models:import("./export/scene").Kit["models"]={};
  const base=add(blank(),[{x:0,y:0},{x:1600,y:0}]);
  for (const world of ["alpine","space","jungle","ocean","desert","lava"] as const) {
    for (const key of worldModels(world)) models[key]={parts:[],size:[4,3,2],bottom:0};
    const plan={...base,fastDesign:{world,seed:1,roadside:true,density:10}};
    const scene=trackScene(plan,{models,sheets:{}},2);
    const files=new Map<string,Uint8Array|string>();
    const config="custom lighting";
    const assets={"map2lap_glow.lua":"abc"};
    const effects={worlds:{[world]:{config,assets,surfaces:"contact"}},assets:{abc:btoa("glow"),contact:btoa("sand.wav")}};
    worldFiles(scene,effects,"base\n",(name,data)=>files.set(name,data),"default");
    expect(new TextDecoder().decode(files.get("data/surfaces.ini") as Uint8Array)).toBe("sand.wav");
    expect(files.get("extension/ext_config.ini")).toBe("base\n"+config);
    expect(new TextDecoder().decode(files.get("extension/map2lap_glow.lua") as Uint8Array)).toBe("glow");
    if (world==="jungle") {
      const centres=String(files.get("extension/map2lap_fireflies.csv")).split("\n");
      expect(centres.length).toBeGreaterThan(5);
      expect(centres.length).toBeLessThanOrEqual(Math.ceil(1600/29));
    }
    if (world==="ocean" || world==="jungle") {
      const off=trackScene({...plan,fastDesign:{...plan.fastDesign,hidden:["tunnels","vegetation"]}},{models,sheets:{}},2);
      const sources=new Map<string,Uint8Array|string>();
      worldFiles(off,effects,"",(key,value)=>sources.set(key,value),"default");
      if (world==="ocean") expect(sources.get("extension/map2lap_drips.json")).toBe("[]");
      else expect(sources.get("extension/map2lap_fireflies.csv")).toBe("");
    }
    if (world==="desert") {
      const csv=String(files.get("extension/map2lap_desert.csv"));
      expect(csv).toContain("flare,");
      const scree=scene.meshes.find(m=>m.name==="wasteland:scree")!.matrices!;
      expect(csv).toContain(Array.from(scree.slice(12,15),v=>v.toFixed(4)).join(","));
    }
    if (world==="space") expect(String(files.get("extension/map2lap_boundary.csv"))).toContain("\n\n");
    if (world==="ocean") expect(JSON.parse(String(files.get("extension/map2lap_drips.json"))).length).toBeGreaterThan(5);
    const sky=backdrop(scene);
    if (world==="alpine") { expect(sky).toBeUndefined(); continue; }
    expect(sky?.name).toBe(world==="ocean" ? "nocol_aquarium_water" : "nocol_music_sky");
    const {position:p,normal:n}=sky!.parts[0];
    for (let i=0;i<p.length;i+=9) {
      expect((p[i]-800)*n[i]+p[i+1]*n[i+1]+p[i+2]*n[i+2]).toBeLessThan(0);
    }
    const tex=new Map([[sky!.parts[0].material.texture!,Uint8Array.of(1)]]);
    const file=kn5([sky!],tex);
    const bytes=Buffer.from(file);
    expect(bytes.includes(sky!.name+"_0")).toBe(false);
    expect(bytes.includes(sky!.name)).toBe(true);
  }
});
