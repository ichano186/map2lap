import {expect, test} from "bun:test";
import {unzlibSync,zlibSync} from "fflate";
import {add, blank, patch, trace} from "../layout";
import {setLevel, profile} from "../profile";
import {ribbon} from "../road";
import {pavement, STRIPS} from "../pavement";
import {worlds} from "../../designCatalog";
import {worldModels} from "../sceneryCatalog";
import {DEFAULT_TERRAIN,worldDefaults,type CliffSettings,type Cover} from "../landscape";
import {backdrop} from "./environment";
import {trackScene,type Kit} from "./scene";
import {glb} from "./glb";
import {markings} from "./markings";
import {markers} from "./markers";
import {kn5, splitMesh} from "./kn5";
import {writeRegions} from "./assetto";
import {guardWalls} from "./guardWalls";
import {modelParts} from "../model";
import {rockShare} from "../rockEdge";
import type {GroundStroke} from "../ground/strokes";
import type {Part} from "../model";
import {groundGrid} from "../ground/pieces";
import {dyed} from "../terrainPalette";
import {textures as textureFiles} from "./textures";

// Only the road and its land. The start and the pits have tests of their own.
const roadOnly=()=>({...blank(),looks:{gate:"none" as const,pit:"none" as const}});
const plan=setLevel(patch(add(roadOnly(),[{x:0,y:0},{x:500,y:0},{x:1000,y:0}]),1,{bank:6}),1,0,20);
const kit={models:{},sheets:{}};
const png=new Uint8Array([137,80,78,71]);
const textures=new Map([["road",png],["ground",png]]);

test("the editable GLB uses window panes, while AC draws its own shared night template",()=>{
  const vertices=3*64,raw=new ArrayBuffer(vertices*36);
  const points=new Float32Array(raw,0,vertices*8),indices=new Uint32Array(raw,vertices*32);
  for (let i=0;i<vertices;i++) { points[8*i+6]=Math.floor(i/3)+.2; indices[i]=i; }
  const windows={id:1,name:"Night windows",windows:{grid:false,share:90},vertices,
    data:btoa(String.fromCharCode(...zlibSync(new Uint8Array(raw))))};
  const bank:Kit={models:{"medina:rose":{size:[6,8,7],bottom:-4,parts:[],windows}},sheets:{}};
  const panes=modelParts(bank,"medina:rose","glb");
  expect(panes.length).toBeGreaterThan(0);
  expect(panes[0].material.emissive![0]).toBeGreaterThan(.5);
  const selected=panes.reduce((sum,p)=>sum+p.indices.length,0);
  windows.windows={grid:true,share:118};
  const lanterns=modelParts(bank,"medina:rose","glb");
  expect(lanterns.reduce((sum,p)=>sum+p.indices.length,0)).toBeGreaterThan(selected);
  expect(lanterns.some(p=>p.material.name==="Cool windows")).toBe(true);
  expect(selected).toBeGreaterThan(9);
  expect(selected).toBeLessThan(vertices);
  expect(modelParts(bank,"medina:rose","ac")).toHaveLength(0);
  expect(modelParts(bank,"medina:rose","preview")[0].indices.length).toBe(vertices);
});

test("GLB preserves the original colour ratio and power of bright emission",async ()=>{
  const scene=trackScene(plan,kit,2);
  scene.meshes[0].parts[0].material.emissive=[.5,2,4];
  const file=glb(scene,textures);
  const length=new DataView(await file.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await file.slice(20,20+length).text());
  expect(doc.materials[0].emissiveFactor).toEqual([.125,.5,1]);
  expect(doc.materials[0].extensions.KHR_materials_emissive_strength.emissiveStrength).toBe(4);
  expect(doc.extensionsUsed).toContain("KHR_materials_emissive_strength");
});

test("rail contacts follow both smooth faces, never bridge a break and stay double-sided across splits",()=>{
  const post=(x:number,z:number,rise=1)=>({x,h:0,z,half:.22,height:.86,up:[0,1,0],across:[0,0,1],rise});
  const a=post(0,0,.02),b=post(4,0),c=post(8,.32),d=post(40,0),e=post(44,0);
  const {indices:t,position:p}=guardWalls([{a,b},{a:b,b:c},{a:d,b:e}],{name:"Contact"});
  expect(p.length/12).toBeGreaterThan(6);
  expect(p[1]).toBeCloseTo(-.1);
  expect(p[4]).toBeCloseTo(.88*.02);
  expect(p[2]).toBeCloseTo(-.22);
  expect(p[8]).toBeCloseTo(.22);
  expect(t.length%24).toBe(0);
  for (let i=0;i<t.length;i+=6) {
    expect(t.slice(i,i+3)).toEqual(t.slice(i+3,i+6).reverse());
    const x=[0,1,2].map(j=>p[3*t[i+j]]);
    expect(Math.max(...x)-Math.min(...x)).toBeLessThan(5);
  }
});

test("Rio switches from asphalt to repairs and granite at a full row without moving or losing a single face",()=>{
  const design={world:"favelas" as const,generated:worldDefaults("favelas"),seed:1,density:0,roadside:false};
  const surfaces=["favelas_road","favelas_repair","favelas_setts"].map(texture=>
    ({texture,normal:texture+"_nm",metres:32,wet:true}));
  const roads={favelas:{...surfaces[0],variants:surfaces.slice(1)}};
  const layout={...plan,looks:undefined,fastDesign:design};
  const {deck,meshes}=trackScene(layout,{...kit,roads},4);
  const parts=meshes[0].parts;
  expect(new Set(parts.map(p=>p.material.texture))).toEqual(new Set(surfaces.map(s=>s.texture)));
  expect(parts[0].material.texture).toBe("favelas_road");
  expect(parts.at(-1)!.material.texture).toBe("favelas_road");
  let k=0;
  for (const part of parts) {
    expect(part.indices.length%(6*STRIPS)).toBe(0);
    expect(part.material.normalMap).toBe(part.material.texture+"_nm");
    const offset=deck.indices[k];
    expect(offset%(STRIPS+1)).toBe(0);
    expect(part.indices.every((v,i)=>v+offset===deck.indices[k+i])).toBe(true);
    expect(part.position).toEqual(deck.position.subarray(offset*3,offset*3+part.position.length));
    expect(part.normal).toEqual(deck.normal.subarray(offset*3,offset*3+part.normal.length));
    expect(part.uv).toEqual(deck.uv.subarray(offset*2,offset*2+part.uv.length));
    k+=part.indices.length;
  }
  expect(k).toBe(deck.indices.length);
  const glb=trackScene(layout,{...kit,roads},4,"glb");
  expect(glb.meshes[0].parts.map(p=>p.material)).toEqual(parts.map(p=>p.material));
  expect(trackScene({...layout,fastDesign:{...design,generated:undefined}},{...kit,roads},4).meshes[0].parts).toHaveLength(1);
});

test("the Space sky surrounds the belt, and AC and Blender get the same non-colliding deck hull",()=>{
  const models:Kit["models"]={};
  for (const key of worldModels("space")) models[key]={size:[30,30,30],bottom:-15,parts:[]};
  const design={world:"space" as const,generated:{...worldDefaults("space"),scale:1500},seed:1,density:100,roadside:false};
  const route=add({...blank(),fastDesign:design},[{x:-100,y:0},{x:100,y:0}]);
  const ac=trackScene(route,{models,sheets:{}},2),blender=trackScene(route,{models,sheets:{}},2,"glb");
  const hull=ac.meshes.find(m=>m.name==="Deck hull");
  expect(hull?.collision).toBe(false);
  expect(blender.meshes.find(m=>m.name==="Deck hull")).toEqual(hull!);
  const sky=backdrop(ac)!.parts[0],radius=sky.position[1];
  const cells=ac.meshes.filter(m=>m.name.startsWith("orbit/")).flatMap(m=>m.cells ?? []);
  expect(cells.length).toBeGreaterThan(10);
  expect(cells.every(c=>Math.hypot(c.x,c.h,c.z)+c.radius<radius)).toBe(true);
  const ranges:number[][]=[];
  writeRegions(ac.meshes.filter(m=>m.name.startsWith("orbit/")),(name,s)=>{
    if (name.includes("studio_")) ranges.push(...JSON.parse(s));
  });
  expect(ranges.length).toBe(cells.length);
  expect(ranges.every(([,x,h,z,range])=>Math.hypot(x,h,z)<range)).toBe(true);
  const kept=trackScene({...route,fastDesign:{...design,generated:undefined}},{models,sheets:{}},2);
  expect(kept.meshes.some(m=>m.name==="Deck hull")).toBe(false);
  const shell=backdrop(kept)!.parts[0],distant=kept.meshes.filter(m=>m.name.startsWith("orbit/")).flatMap(m=>m.cells ?? []);
  expect(distant.length).toBeGreaterThan(10);
  expect(distant.every(c=>Math.hypot(c.x,c.h,c.z)+c.radius<shell.position[1])).toBe(true);
  expect(distant.every(c=>c.minRange!>Math.hypot(c.x,c.h,c.z))).toBe(true);
});

test("Desert keeps the original sand beside the tinted dunes in AC and Blender",()=>{
  const generated={...worldDefaults("desert"),width:250};
  const fastDesign={world:"desert" as const,generated,seed:1,density:0,roadside:true};
  const layout=add({...blank(),fastDesign},[{x:0,y:0},{x:240,y:0}]);
  const bank:Kit={models:{},sheets:{},ground:{desert:{layers:[{texture:"desert_soil",metres:16}]}}};
  for (const key of worldModels("desert")) bank.models[key]={parts:[],size:[4,3,2],bottom:0};
  for (const format of ["ac","glb"] as const) {
    const scene=trackScene(layout,bank,2,format);
    const terrain=scene.meshes[1],strip=scene.meshes.find(m=>m.name==="runoff_left")!;
    expect(terrain.surface).toBe("gravel");
    expect(strip.surface).toBe("gravel");
    const soil=terrain.parts[0],sand=strip.parts[0].material;
    expect(soil.tint).toBeDefined();
    expect(sand.texture).not.toBe(soil.material.layers?.tiles[0].texture ?? soil.material.texture);
    expect(sand.source).toBe("desert_soil");
  }
  const manual=trackScene({...layout,fastDesign:{...fastDesign,generated:undefined}},bank,2);
  expect(manual.meshes[1].surface).toBe("grass");
});

test("the Ocean colour field feeds AC's diffuse layer and follows the original detail scan into Blender",async ()=>{
  const fastDesign={world:"ocean" as const,generated:{...worldDefaults("ocean"),width:350},seed:1,density:0,roadside:false};
  const layout=add({...blank(),fastDesign},[{x:0,y:0},{x:200,y:0}]);
  const bank={...kit,ground:{ocean:{layers:[{texture:"ocean_soil",metres:16}]}}};
  const ac=trackScene(layout,bank,2),blender=trackScene(layout,bank,2,"glb");
  const a=ac.meshes[1].parts[0],b=blender.meshes[1].parts[0];
  expect(a.tint?.length).toEqual(a.position.length/3*4);
  expect(b.tint?.length).toEqual(b.position.length/3*4);
  expect(b.material.texture).toBe("ocean_soil");
  for (let i=0;i<a.indices.length;i+=389) {
    const k=4*a.indices[i],l=4*b.indices[i];
    expect(b.tint!.subarray(l,l+4)).toEqual(a.tint!.subarray(k,k+4));
  }
  const bytes=glb(blender,new Map([...textures,["ocean_soil",png]]));
  const n=new DataView(await bytes.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await bytes.slice(20,20+n).text());
  const {COLOR_0,POSITION}=doc.meshes[1].primitives[0].attributes;
  expect(doc.accessors[COLOR_0]).toMatchObject({count:doc.accessors[POSITION].count,type:"VEC3"});
});

test("an eligible Studio layout has six separate AC pit spawns on a drivable apron in both exports",()=>{
  const models:Kit["models"]={};
  for (const key of worldModels("alpine")) models[key]={size:[4,3,2],bottom:0,parts:[]};
  const straight=add(blank(),[{x:0,y:0},{x:1500,y:0}]);
  const design={world:"alpine" as const,seed:1,density:0,roadside:true};
  const make=(roadside:boolean,format:"ac"|"glb")=>trackScene({...straight,fastDesign:{...design,roadside}},
    {...kit,models},2,format);
  const scene=make(true,"ac"),glb=make(true,"glb"),plain=make(false,"ac");
  const apron=scene.meshes.find(m=>m.name==="Pit lane");
  expect(apron?.parts[0].indices.length).toBeGreaterThan(100);
  expect(glb.meshes.find(m=>m.name==="Pit lane")?.parts[0].position).toEqual(apron!.parts[0].position);
  expect(scene.deck.position).toEqual(plain.deck.position);
  expect(plain.meshes.find(m=>m.name==="Pit lane")).toBeUndefined();
  const pits=markers(scene).nodes.filter(n=>n.name.startsWith("AC_PIT_"));
  expect(pits.length).toBe(6);
  for (const [i,{matrix:m}] of pits.entries()) {
    expect(m[14]).toBeCloseTo(17);
    expect(m[13]).toBeCloseTo(.15);
    if (i) expect(pits[i-1].matrix[12]-m[12]).toBeCloseTo(9.6);
  }
  expect(markers(scene).grid).toEqual(markers(plain).grid);
});

test("the selected road atlas repeats in road metres without changing the driving surface",()=>{
  const design={world:"favelas" as const,seed:1,density:0,roadside:false};
  const street={texture:"favelas",normal:"favelas_nm",metres:32,wet:true};
  const original=trackScene(plan,kit,2);
  const built=trackScene({...plan,fastDesign:design,looks:{gate:"none",pit:"none"}},{...kit,roads:{favelas:street}},2);
  const [asphalt]=built.meshes[0].parts;
  expect(asphalt.material.texture).toBe("favelas");
  expect(asphalt.material.normalMap).toBe("favelas_nm");
  expect(asphalt.material.wet).toBe(true);
  expect(asphalt.uv.at(-1)).toBeCloseTo(built.deck.stations.at(-1)!/32,4);
  expect(asphalt.position).toEqual(original.deck.position);
  expect(asphalt.indices).toEqual(original.deck.indices);
  expect(asphalt.tangent?.length).toBe(asphalt.position.length/3*4);
});

test("the AC terrain mask preserves meadow RGB even with no forest in the alpha channel",async ()=>{
  const {maskPng}=await import("./mask");
  const rgba=Uint8Array.of(255,0,0,0, 0,127,128,0, 0,0,0,255, 3,4,5,243);
  const bytes=maskPng(2,2,rgba);
  expect([...bytes.slice(0,8)]).toEqual([137,80,78,71,13,10,26,10]);
  // One IDAT, each unfiltered row starts with a zero byte.
  const length=new DataView(bytes.buffer).getUint32(33);
  expect(unzlibSync(bytes.subarray(41,41+length))).toEqual(Uint8Array.of(0,...rgba.slice(0,8),0,...rgba.slice(8)));
});

test("Fast Design exports layered ground and upright rock while retaining the same deck and terrain in Blender",async ()=>{
  const layers=[3,36,7,4].map((metres,i)=>({texture:"layer"+i,normal:"bump"+i,metres}));
  const cliff={texture:"rock",normal:"rock_nm",metres:34};
  const bank={...kit,ground:{alpine:{layers,cliff}}};
  const layout={...add(blank(),[{x:0,y:0},{x:160,y:0}]),
    terrain:{form:"ridges" as const,width:78,scale:70,relief:90,blend:40,seed:1},
    fastDesign:{world:"alpine" as const,seed:1,density:0,roadside:false}};
  const ac=trackScene(layout,bank,2,"ac"), blender=trackScene(layout,bank,2,"glb");
  const [ground,stone]=ac.meshes[1].parts;
  expect(ground.material.layers?.tiles).toEqual(layers);
  expect(stone.material.texture).toBe("rock");
  expect(stone.material.normalMap).toBe("rock_nm");
  expect(stone.indices.length).toBeGreaterThan(0);
  expect(stone.uv.every((v,i)=>!(i%2) || Math.abs(v*34+stone.position[3*(i>>1)+1])<.001)).toBe(true);
  const images=new Map([...textures,["ground_mask",png] as const]);
  for (const tile of [...layers,cliff]) {
    images.set(tile.texture,png);
    images.set(tile.normal,png);
  }
  const bytes=kn5([{...ac.meshes[1],name:"1GRASS_studio"}],images);
  const text=new TextDecoder().decode(bytes);
  for (const s of ["ksMultilayer_objsp_nm4","txMask","txDetailA","txNormalR","ksPerPixelNM","studio_rock_nm.png"]) {
    expect(text.includes(s)).toBe(true);
  }
  expect(blender.meshes[0].parts[0].position).toEqual(ac.meshes[0].parts[0].position);
  const parts=blender.meshes[1].parts;
  expect(parts.reduce((n,p)=>n+p.indices.length,0)).toBe(ground.indices.length+stone.indices.length);
  expect(parts.some(p=>p.material.texture==="layer0")).toBe(true);
  expect(parts.some(p=>p.material.texture==="rock")).toBe(true);
  expect(parts.every(p=>p.indices.every(i=>i<p.position.length/3))).toBe(true);
  const file=glb(blender,images);
  const length=new DataView(await file.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await file.slice(20,20+length).text());
  for (const primitive of doc.meshes[1].primitives) {
    expect(doc.materials[primitive.material].normalTexture.index).toBeGreaterThanOrEqual(0);
    expect(primitive.attributes.TANGENT).toBeDefined();
  }
});

test("the exported road keeps the uncapped driving grid and the terrain has no collision layer underneath",()=>{
  const {meshes}=trackScene(plan,kit,2);
  const road=trace(plan);
  const deck=pavement(ribbon(plan,road,profile(plan,road)));
  const [asphalt,land]=meshes.map(m=>m.parts[0]);
  expect(asphalt.position).toEqual(deck.position);
  expect(asphalt.indices.length).toEqual((deck.stations.length-2)*16*6);
  expect(asphalt.normal[1]).toBeGreaterThan(.9);
  expect(land.indices.every(i=>Math.abs(land.position[3*i+2])>=5 ||
    land.position[3*i]<=0 || land.position[3*i]>=1000)).toBe(true);
  expect(land.normal.every((x,i)=>Number.isFinite(x) && (i%3!==1 || x>=0))).toBe(true);
  expect(()=>trackScene(blank(),kit,2)).toThrow(/road/i);
});

test("GLB aligns binary views and preserves a shared mesh across independent node transforms",async ()=>{
  const scene=trackScene(plan,kit,2);
  const matrices=Float32Array.from([1,0,0,0,0,1,0,0,0,0,1,0,4,0,6,1, 1,0,0,0,0,1,0,0,0,0,1,0,10,0,4,1]);
  scene.meshes.push({name:"Tree",parts:scene.meshes[1].parts,matrices});
  const file=glb(scene,textures);
  const header=new DataView(await file.arrayBuffer());
  expect(header.getUint32(4,true)).toBe(2);
  expect(header.getUint32(8,true)).toBe(file.size);
  const length=header.getUint32(12,true);
  const doc=JSON.parse(await file.slice(20,20+length).text());
  expect(doc.meshes.length).toBe(3);
  expect(doc.nodes.slice(-2).map((n:{mesh:number})=>n.mesh)).toEqual([2,2]);
  expect(doc.nodes.at(-1).matrix[12]).toBe(10);
  expect(doc.buffers[0].byteLength).toBe(file.size-28-length);
  for (const view of doc.bufferViews) {
    expect(view.byteOffset%4).toBe(0);
    expect(view.byteOffset+view.byteLength).toBeLessThanOrEqual(doc.buffers[0].byteLength);
  }
  expect(doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION].max[1]).toBeGreaterThan(20);
});

test("the AC road memory setting counts actual pavement rows instead of assuming ten per metre",()=>{
  const straight=add(roadOnly(),[{x:0,y:0},{x:100,y:0}]);
  const {deck}=trackScene(straight,kit,2);
  const bytes=Object.values(deck).reduce<number>((n,t)=>n+(ArrayBuffer.isView(t) ? t.byteLength : 0),0);
  // Two working copies alongside the road while its AC meshes are split and packed.
  expect(()=>trackScene(straight,kit,3*bytes/1024**3)).not.toThrow();
  expect(()=>trackScene(straight,kit,3*(bytes-1)/1024**3)).toThrow("export memory budget");
});

test("AC splits between asphalt rows before either vertex or collision face IDs overflow",()=>{
  const scene=trackScene(plan,kit,2);
  const road=scene.meshes[0].parts[0];
  const chunks=[...splitMesh(road,"1ROAD_studio")];
  expect(chunks.length).toBeGreaterThan(1);
  let k=0;
  for (const {vertices,indices} of chunks) {
    expect(vertices.length/11).toBeLessThanOrEqual(65535);
    expect(indices.length/3).toBeLessThanOrEqual(65535);
    expect(indices.length%(6*STRIPS)).toBe(0);
    expect(indices.every(i=>{
      const j=road.indices[k++];
      return i<vertices.length/11 && [0,1,2].every(d=>vertices[i*11+d]===road.position[j*3+d]);
    })).toBe(true);
  }
  expect(k).toBe(road.indices.length);
  const points=markers(scene);
  const file=kn5([{name:"1ROAD_studio",parts:[road]}],textures,points.nodes);
  expect(new TextDecoder().decode(file.subarray(0,6))).toEqual("sc6969");
});

test("highly shared terrain and barriers respect the face limit without splitting visual scenery",()=>{
  const part=trackScene(plan,kit,2).meshes[1].parts[0];
  const indices=new Uint32Array(65536*3);
  for (let i=0;i<indices.length;i++) indices[i]=i%3;
  for (const name of ["1GRASS_studio","1WALL_studio","nocol_studio_0"]) {
    const sizes=[...splitMesh({...part,indices},name)].map(chunk=>chunk.indices.length/3);
    expect(sizes).toEqual(name.startsWith("nocol_") ? [65536] : name.startsWith("1WALL_") ? [65532,4] : [65535,1]);
  }
});

test("swept glass stays transparent in Blender and generates a separate two-sided AC collider",async ()=>{
  const models:Kit["models"]={};
  for (const key of worldModels("ocean")) models[key]={size:[4,3,2],bottom:0,parts:[]};
  const source=new ArrayBuffer(4*32+24);
  new Float32Array(source,0,32).set([
    -21,0,0,0,1,0,0,1, 21,0,0,0,1,0,0,0,
    -21,0,-32,0,1,0,1,1, 21,0,-32,0,1,0,1,0,
  ]);
  new Uint32Array(source,128,6).set([0,2,1,1,2,3]);
  const pane={name:"pane",texture:"pane",transparent:true,vertices:4,
    data:btoa(String.fromCharCode(...zlibSync(new Uint8Array(source))))};
  const shells={"aquarium:pane":[pane],"aquarium:ring":[]};
  const base=add(blank(),[{x:0,y:0},{x:160,y:0}]);
  const design={world:"ocean" as const,seed:1,density:0,roadside:true};
  const make=(roadside:boolean)=>trackScene({...base,fastDesign:{...design,roadside}},{models,sheets:{},shells},2);
  const scene=make(true),glass=scene.meshes.find(m=>m.name.startsWith("aquarium_pane"));
  expect(!!glass).toBe(true);
  const open=trackScene({...base,fastDesign:{...design,hidden:["tunnels","gates"]}},{models,sheets:{},shells},2);
  expect(open.meshes.some(m=>/^(aquarium|oceanpass:reefarch|oceanpass:rockgate|jet:|KS_START_LIGHT)/.test(m.name))).toBe(false);
  expect(open.meshes.some(m=>m.name==="rail_panel")).toBe(true);
  expect(make(false).meshes.some(m=>m.name.startsWith("aquarium_pane"))).toBe(false);
  const images=new Map([...textures,["pane",png] as const]);
  const file=glb(scene,images);
  const length=new DataView(await file.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await file.slice(20,20+length).text());
  expect(doc.materials.find((p:{name:string})=>p.name==="pane").alphaMode).toBe("BLEND");
  const {shellWalls}=await import("./assetto");
  const walls=shellWalls(scene.meshes,scene.meshes[0].parts[0].material);
  expect(walls).toHaveLength(1);
  expect(walls[0].position).toBe(glass!.parts[0].position);
  expect(walls[0].indices.length).toBe(2*glass!.parts[0].indices.length);
  expect(walls[0].indices.slice(0,6)).toEqual(Uint32Array.of(0,2,1,1,2,0));
  const data=kn5([{...glass!,name:"nocol_aquarium_pane"}],images);
  const key="ksPerPixel",marker=Buffer.from(data).indexOf(key);
  expect(data[marker+key.length]).toBe(1);
});

test("start lamps are independent AC signals, start boards sit in front of the grid and only routes get finish boards",()=>{
  for (const world of ["alpine","favelas","morocco","grandprix","space"] as const) {
    const models:Kit["models"]={};
    for (const key of worldModels(world)) models[key]={size:[4,3,2],bottom:0,parts:[]};
    const plan=add(blank(),[{x:0,y:0},{x:500,y:0},{x:500,y:300},{x:0,y:300}]);
    for (const closed of [true,false]) {
      const scene=trackScene({...plan,closed,fastDesign:{world,seed:1,roadside:true,density:0}},{models,sheets:{}},2);
      const boards=scene.meshes.filter(m=>m.parts[0]?.material.texture?.startsWith("title_"));
      expect(boards.length).toBe(closed ? 1 : 2);
      expect(boards[0].parts[0].material.texture).toBe("title_start_"+worlds[world].gate);
      if (!closed) {
        expect(boards[0].parts[0].position[0]).toBeGreaterThan(scene.course!.start+13);
        expect(boards[1].parts[0].material.texture).toBe("title_finish_"+worlds[world].gate);
      }
      const lamps=scene.meshes.filter(m=>m.name.startsWith("KS_START_LIGHT_"));
      expect(lamps.map(m=>m.name)).toEqual(Array.from({length:6},(_,i)=>"KS_START_LIGHT_"+i));
      expect(new Set(lamps.map(m=>m.parts[0].material)).size).toBe(6);
      if (world==="grandprix") {
        for (const lamp of lamps) {
          expect(lamp.parts).toHaveLength(1);
          // Both lenses share one AC node. Each ring has 24 vertices.
          expect(lamp.parts[0].position).toHaveLength(2*24*3);
          expect(lamp.parts[0].indices).toHaveLength(2*22*3);
        }
      }
      const bytes=Buffer.from(kn5(lamps,new Map([["lens",png]])));
      expect(bytes.includes("KS_START_LIGHT_0_")).toBe(false);
      for (const lamp of lamps) expect(bytes.includes(lamp.name)).toBe(true);
    }
  }
});

test("route slots sit behind the start gate and follow the rise, lap markers span the bank",()=>{
  const stage=markers(trackScene(plan,kit,2));
  const frame=(name:string)=>stage.nodes.find(n=>n.name===name)!.matrix;
  expect(stage.slots).toBeGreaterThan(1);
  expect(frame("AC_PIT_"+(stage.slots-1))[12]).toBeGreaterThan(2);
  expect(frame("AC_START_0")[12]).toBeLessThan(frame("AC_AB_START_L")[12]);
  expect(frame("AC_HOTLAP_START_0")[8]).toBeGreaterThan(.95);
  expect(frame("AC_AB_FINISH_R")[14]).toBeGreaterThan(frame("AC_AB_FINISH_L")[14]);
  const lap=patch(add({...roadOnly(),closed:true},[{x:0,y:0},{x:200,y:0},{x:200,y:200},{x:0,y:200}]),0,{bank:8});
  const circuit=markers(trackScene(lap,kit,2));
  const gates=circuit.nodes.filter(n=>n.name.startsWith("AC_TIME_"));
  expect(gates.length).toBe(6);
  expect(gates[0].matrix[13]).toBeGreaterThan(gates[1].matrix[13]);
  expect(circuit.nodes.some(n=>n.name.startsWith("AC_AB"))).toBe(false);
});

test("the AI start guides follow the saved centreline through a banked bend despite the staggered grid",()=>{
  const bend=patch(add(roadOnly(),[{x:0,y:0},{x:85,y:35},{x:260,y:-60},{x:540,y:65}]),0,{bank:12});
  const scene=trackScene(bend,kit,2), stage=markers(scene);
  const rows=scene.surface.parts.flatMap(part=>part.rows);
  expect(stage.slots).toBe(6);
  for (const [i,{s}] of stage.grid.entries()) {
    const node=stage.nodes.find(n=>n.name==="M2_GRID_"+i);
    expect(node).toBeDefined();
    const j=rows.findIndex(r=>r.s>=s), a=rows[j-1], b=rows[j], t=(s-a.s)/(b.s-a.s);
    const [x,,z]=node!.matrix.slice(12);
    expect(x).toBeCloseTo(a.x+t*(b.x-a.x),4);
    expect(z).toBeCloseTo(a.y+t*(b.y-a.y),4);
    const start=stage.nodes.find(n=>n.name==="AC_START_"+i)!.matrix;
    expect(Math.hypot(start[12]-x,start[14]-z)).toBeGreaterThan(1.5);
  }
});

test("visible AC paint follows the bank with a bracket for every slot and a single band across the lap seam",()=>{
  const scene=trackScene(plan,kit,2), grid=markers(scene);
  const paint=markings(scene,grid);
  expect(paint.name.startsWith("nocol_")).toBe(true);
  const [lines,boxes]=paint.parts;
  const x=lines.position.filter((_,i)=>i%3===0);
  expect(Math.min(...x)).toBeCloseTo(grid.start-.6,3);
  expect(Math.max(...x)).toBeCloseTo(grid.finish+.6,3);
  const starts=grid.nodes.filter(n=>n.name.startsWith("AC_START_"));
  for (const {matrix} of starts) {
    expect(boxes.position.some((v,i)=>i%3===0 && Math.abs(v-matrix[12]-2.75)<.02)).toBe(true);
  }
  const lap=trackScene(add({...roadOnly(),closed:true},[{x:0,y:0},{x:120,y:0},{x:120,y:120},{x:0,y:120}]),kit,2);
  const band=markings(lap,markers(lap)).parts[0];
  expect(band.position.every(v=>Number.isFinite(v) && Math.abs(v)<6)).toBe(true);
  expect(Math.min(...band.uv)).toBeCloseTo(0);
  expect(band.uv.some(v=>v===.5)).toBe(true);
  expect(band.indices.every(i=>i<band.position.length/3)).toBe(true);
});

test("large groups reach Blender in object name order while retaining their mesh indices",async ()=>{
  const scene=trackScene(plan,kit,2);
  const matrices=Float32Array.from({length:12*16},(_,i)=>i%16%5===0 ? 1 : 0);
  for (const name of ["tree/spruce","tree/fir","alpine_boulder"]) {
    scene.meshes.push({name,parts:scene.meshes[1].parts,matrices});
  }
  const file=glb(scene,textures);
  const length=new DataView(await file.slice(0,20).arrayBuffer()).getUint32(12,true);
  const doc=JSON.parse(await file.slice(20,20+length).text());
  const names=doc.nodes.map((n:{name:string})=>n.name.toLowerCase());
  expect(names).toEqual([...names].sort());
  expect(doc.nodes[0].mesh).toBe(4);
  expect(doc.nodes.at(-1).mesh).toBe(2);
});

test("CSP can read nearby model frames without parsing the whole forest",()=>{
  const matrices=Float32Array.from({length:3*16},(_,i)=>i%16%5===0 ? 1 : 0);
  const cells=[-400,2049,380].map((x,start)=>{
    matrices[16*start+12]=x;
    return {start,count:1,x,h:6,z:0,radius:25,extent:12};
  });
  const files=new Map<string,string>();
  writeRegions([{name:"Oak",parts:[],matrices,cells}],(path,s)=>files.set(path,s));
  const read=(suffix:string)=>JSON.parse(files.get("extension/map2lap_studio"+suffix+".json")!);
  expect(files.size).toBe(3);
  expect(read("")).toEqual([[0,0,725],[2048,0,326]]);
  expect(read("_1").map((cell:[number,number])=>cell[1])).toEqual([-400,380]);
  expect(read("_2")).toEqual([[0,2049,6,0,325,[[1,0,0,0,1,0,0,0,1,2049,0,0]]]]);
});

test("CSP can restore a house pivot with a stable room number across visibility regions",()=>{
  const matrices=Float32Array.from({length:2*16},(_,i)=>i%16%5===0 ? 1 : 0);
  const cells=[-400,2049].map((x,start)=>({start,count:1,x,h:6,z:0,radius:25,extent:12}));
  const files=new Map<string,string>();
  const windows={id:3,origin:[.5,-.4,-5]};
  writeRegions([{name:"medina:rose",parts:[],matrices,cells,windows},
    {name:"medina:kasbah",parts:[],matrices,cells,windows:{...windows,id:7}}],(path,s)=>files.set(path,s));
  const read=(i:number)=>JSON.parse(files.get("extension/map2lap_studio_"+i+".json")!);
  expect(read(1)[0][6].room).toEqual([3,0,.5,-.4,-5]);
  expect(read(2)[1][6].room).toEqual([7,3,.5,-.4,-5]);
});

test("the market crossings on a kept route have identical road frames in the AC and Blender scenes",()=>{
  const models:Kit["models"]={};
  for (const key of worldModels("morocco")) models[key]={size:[4,8,4],bottom:-2,parts:[]};
  models["streets:morocco"]={size:[4,.878,.45],bottom:0,parts:[]};
  models["medina:bab"]={size:[32.45,24.76,7.32],bottom:-5,parts:[]};
  models["medina:pergola"]={size:[20.4,10.52,3.935],bottom:-2,parts:[]};
  const road=add(blank(),[{x:0,y:0},{x:1200,y:0},{x:2400,y:0}]);
  const fastDesign={world:"morocco" as const,seed:1,density:100,roadside:true};
  // A level bench at both ends of the market supports the full gate piers.
  const layout={...road,terrain:{...DEFAULT_TERRAIN,form:"flat" as const},fastDesign};
  const ac=trackScene(layout,{models,sheets:{}},2),blender=trackScene(layout,{models,sheets:{}},2,"glb");
  const hidden=trackScene({...layout,fastDesign:{...fastDesign,hidden:["gates"]}},{models,sheets:{}},2);
  for (const key of ["medina:bab","medina:pergola"]) {
    const matrices=ac.meshes.find(m=>m.name===key)!.matrices!;
    expect(matrices.length).toBeGreaterThanOrEqual(32);
    expect(blender.meshes.find(m=>m.name===key)?.matrices).toEqual(matrices);
    for (let k=0;k<matrices.length;k+=16) {
      expect(matrices[k+14]).toBeCloseTo(0);
      expect(Math.abs(matrices[k+2])).toBeGreaterThan(.5);
    }
    expect(hidden.meshes.some(m=>m.name===key)).toBe(false);
  }
  expect(ac.guardLinks.length).toBeGreaterThan(0);
});

test("individual scenery densities select the same models, transforms and shadows for AC and Blender",()=>{
  const models:Kit["models"]={};
  for (const key of worldModels("alpine")) models[key]={size:[5,8,4],bottom:-2,parts:[]};
  const fastDesign={world:"alpine" as const,seed:1,density:0,roadside:false,layerDensity:{vegetation:150}};
  const layout={...plan,looks:undefined,fastDesign};
  const ac=trackScene(layout,{...kit,models},2),blender=trackScene(layout,{...kit,models},2,"glb");
  const placed=(scene:typeof ac)=>scene.meshes.filter(m=>m.matrices).map(m=>[m.name,m.matrices]);
  expect(ac.count).toBeGreaterThan(100);
  expect(placed(ac)).toEqual(placed(blender));
  expect(ac.shadows).toEqual(blender.shadows);
  const hidden=trackScene({...layout,fastDesign:{...fastDesign,hidden:["vegetation"]}},{...kit,models},2);
  expect(hidden.count).toBe(0);
  expect(placed(hidden)).toEqual([]);
  expect(hidden.shadows.pixels.some(Boolean)).toBe(false);
});

/** The baked picture of the land. Bun has no canvas, so another one stands in and keeps what was drawn, by size. */
async function bakedGround(layout:Parameters<typeof trackScene>[0],bank=kit) {
  const drawn:{w:number;h:number;data:Uint8ClampedArray}[]=[],before=globalThis.OffscreenCanvas,bitmap=globalThis.createImageBitmap;
  globalThis.createImageBitmap=(()=>Promise.resolve({width:1,height:1,close() {}})) as never;
  globalThis.OffscreenCanvas=class {
    constructor(public width:number,public height:number) {}
    getContext() {
      return new Proxy({canvas:this},{get:(own,key)=>key==="canvas" ? own.canvas : key==="createImageData" ? (w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(4*w*h)})
        : key==="putImageData" ? (image:{width:number;height:number;data:Uint8ClampedArray})=>drawn.push({w:image.width,h:image.height,data:image.data}) : ()=>({addColorStop() {}})});
    }
    async convertToBlob() { return new Blob([png]); }
  } as never;
  try {
    const flat=trackScene(layout,bank,2);
    await textureFiles(flat,bank,true);
    const {w,h}=groundGrid(flat.bounds),{data}=drawn.find(d=>d.w===w && d.h===h)!;
    return data;
  } finally { globalThis.OffscreenCanvas=before; globalThis.createImageBitmap=bitmap; }
}
const count=(data:Uint8ClampedArray,like:(r:number,g:number,b:number)=>boolean)=>{
  let n=0;
  for (let k=0;k<data.length;k+=4) if (like(data[k],data[k+1],data[k+2])) n++;
  return n;
};
const short=add(roadOnly(),[{x:0,y:0},{x:120,y:0}]);

test("the ground is grass right up to the road, with no strip that looks like a shoulder of its own",async ()=>{
  expect(count(await bakedGround(short),(r,g)=>r>g)).toBe(0);
});

test("land that starts as snow or sand has no green left anywhere, and a design keeps its own ground",async ()=>{
  const green=(r:number,g:number,b:number)=>g>r+8 && g>b+8,started=(cover:Cover,rest={})=>({...short,...rest,terrain:{...DEFAULT_TERRAIN,cover}});
  expect(count(await bakedGround(short),green)).toBeGreaterThan(1000);
  for (const cover of ["dry","earth","sand","stone","snow"] as const) expect(count(await bakedGround(started(cover)),green)).toBe(0);
  // A colour of the author's own: the flat land is shades of it, and white keeps room for the light.
  const flat=(cover:Cover)=>bakedGround({...short,terrain:{...DEFAULT_TERRAIN,form:"flat",cover}});
  expect(count(await flat("#8040c0"),(r,g,b)=>!(b>r && r>g))).toBe(0);
  expect(count(await flat("#ffffff"),(r,g,b)=>r!==g || g!==b || r>250)).toBe(0);
  const design={fastDesign:{world:"alpine" as const,seed:1,density:0,roadside:false}};
  expect(await bakedGround(started("snow",design))).toEqual(await bakedGround({...short,terrain:DEFAULT_TERRAIN,...design}));
});

test("steep land without a design is rock with a scan from the side, in the chosen kind and colour",()=>{
  const cliff=(name:string)=>({layers:[{texture:"grandprix_lawn",metres:3}],cliff:{texture:name+"_cliff",metres:48,normal:"rock_nm"}});
  const rocky:Kit={...kit,ground:{grandprix:cliff("grandprix"),desert:cliff("desert"),alpine:cliff("alpine")}};
  const steep={...DEFAULT_TERRAIN,form:"ridges" as const,width:300,relief:120,scale:40,blend:5};
  const walls=(terrain:Partial<typeof steep> & {cliff?:CliffSettings}={},format:"ac"|"glb"="ac")=>
    trackScene({...short,terrain:{...steep,...terrain}},rocky,2,format).meshes[1].parts.filter(p=>p.material.normalMap==="rock_nm").map(p=>p.material);
  for (const format of ["ac","glb"] as const) {
    expect(walls({},format).map(m=>m.texture)).toEqual(["grandprix_cliff"]);
    expect(walls({cliff:{rock:"red"}},format).map(m=>m.texture)).toEqual(["desert_cliff"]);
    const [tinted]=walls({cliff:{rock:"red",colour:"#4060a0"}},format);
    expect([tinted.source,tinted.dye?.colour]).toEqual(["desert_cliff",[64,96,160]]);
    expect(tinted.texture).not.toBe("desert_cliff");
  }
  // Flat land has no walls.
  expect(walls({form:"flat" as never})).toEqual([]);
});

test("rock blends into the ground with a scan of its own, and only land that is steep all around becomes a wall",async ()=>{
  const lawn={texture:"grandprix_lawn",metres:3};
  const rocky:Kit={...kit,ground:{grandprix:{layers:[lawn],cliff:{texture:"rock",metres:48,normal:"rock_nm"}}},sheets:{grandprix_lawn:new Blob(),rock:new Blob(),rock_nm:new Blob()}};
  const layout={...short,terrain:{...DEFAULT_TERRAIN,form:"ridges" as const,width:300,relief:120,scale:80}},scene=trackScene(layout,rocky,2);
  const [top,wall]=scene.meshes[1].parts,{weights,position:p}=top;
  expect(top.material.layers!.tiles.map(t=>t.texture)).toEqual(["grandprix_lawn","rock"]);
  // Every corner of a wall is rock for certain, so its rim is rock on both sides.
  const rock=new Map(Array.from({length:p.length/3},(_,i)=>[[p[3*i],p[3*i+1],p[3*i+2]].join(),weights![4*i+1]]));
  for (let i=0;i<wall.position.length;i+=3) expect(rock.get([...wall.position.subarray(i,i+3)].join())).toBe(1);
  // The scans bring the colours, so the picture of the land is nearly grey in AC. Blender gets grass and rock as colours.
  expect(count(await bakedGround(layout,rocky),(r,g,b)=>Math.abs(r-g)>9 || Math.abs(g-b)>12)).toBe(0);
  const dyedLand=trackScene({...layout,terrain:{...layout.terrain,cover:"#4060a0"}},rocky,2).meshes[1].parts[0].material.layers!.tiles[0];
  expect([dyedLand.source,dyedLand.texture,dyedLand.dye?.colour]).toEqual(["grandprix_lawn","grandprix_lawn_dyed_4060a0",[64,96,160]]);
});

test("paint covers walls as well: their painted faces join the ground, and no face is lost",()=>{
  const lawn={texture:"grandprix_lawn",metres:3},rocky:Kit={...kit,ground:{grandprix:{layers:[lawn],cliff:{texture:"rock",metres:48}}}};
  const id="a".repeat(64),paints={[id]:{colour:new Blob(),repeat:[4,4] as [number,number]}};
  const layout={...short,terrain:{...DEFAULT_TERRAIN,form:"ridges" as const,width:300,relief:120,scale:80}};
  const parts=(ground?:GroundStroke[])=>trackScene({...layout,ground},{...rocky,paints},2).meshes[1].parts;
  const faces=(list:Part[])=>list.reduce((n,part)=>n+part.indices.length/3,0),wall=(list:Part[])=>list.find(part=>part.material.name==="rock")!;
  const {position:p}=wall(parts()),bare=parts(),x=p[0],z=p[2];
  const painted=parts([{texture:id,size:30,strength:1,soft:0,path:[[x,z]]}]);
  expect(faces(painted)).toBe(faces(bare));
  const near=(part:Part,reach:number)=>{ let n=0; for (const i of part.indices) if (Math.hypot(part.position[3*i]-x,part.position[3*i+2]-z)<reach) n++; return n; };
  expect(near(wall(bare),12)).toBeGreaterThan(0);
  expect(near(wall(painted),12)).toBe(0);
});

test("rock ends where the noise says, and never on land that is certain",()=>{
  for (let k=0;k<400;k++) {
    const x=37.7*k-5000,z=1234-19.3*k;
    expect([rockShare(0,x,z),rockShare(1,x,z)]).toEqual([0,1]);
    expect(rockShare(.6,x,z)).toBeGreaterThanOrEqual(rockShare(.4,x,z));
  }
  const between=Array.from({length:400},(_,k)=>rockShare(.5,37.7*k,0));
  expect(between.some(v=>v<.1) && between.some(v=>v>.9)).toBe(true);
});

test("road and ground with one scan each get the picture of their own colour",()=>{
  const earth={texture:"grandprix_earth",metres:3},rocky:Kit={...kit,surfaces:{dirt:{...earth,across:3}},ground:{grandprix:{layers:[earth],cliff:{texture:"rock",metres:48}}}};
  const dyes=(paving:`#${string}`,cover:Cover)=>{
    const [road,land]=trackScene({...short,paving:{surface:"dirt",colour:paving},terrain:{...DEFAULT_TERRAIN,form:"flat",cover}},rocky,2).meshes;
    return [road.parts[0].material,land.parts[0].material.layers!.tiles[0]].map(({texture,source,dye})=>({texture,source,colour:dye?.colour}));
  };
  const [road,ground]=dyes("#c02020","earth#2040c0");
  expect([road.source,ground.source]).toEqual(["grandprix_earth","grandprix_earth"]);
  expect([road.colour,ground.colour]).toEqual([[192,32,32],[32,64,192]]);
  expect(road.texture).not.toBe(ground.texture);
  // The same colour needs only one picture.
  const [a,b]=dyes("#c02020","earth#c02020");
  expect(a.texture!).toBe(b.texture!);
});

test("a dyed scan has the chosen colour on average and keeps its light and dark places",()=>{
  const pixels=Uint8ClampedArray.of(50,50,50,255, 150,150,150,255);
  dyed(pixels,{colour:[64,96,160],mean:100});
  expect([...pixels]).toEqual([32,48,80,255, 96,144,240,255]);
});

test("every gravel facet beside a kerb uses the original scan on tinted land",()=>{
  for (const world of ["alien","desert","ice","jungle","lava","ocean"] as const) {
    const fastDesign={world,generated:{...worldDefaults(world),width:250},seed:1,density:0,roadside:true};
    const bank:Kit={models:{},sheets:{},ground:{[world]:{layers:[{texture:world+"_soil",metres:16}]}}};
    for (const key of worldModels(world)) bank.models[key]={parts:[],size:[4,3,2],bottom:0};
    const layout=add({...blank(),fastDesign},[{x:0,y:0},{x:240,y:0}]);
    for (const edge of [{shoulder:.3},{shoulder:2,shoulderSurface:"gravel" as const}]) {
      const road=patch(layout,0,{edges:{left:{kerb:true,...edge}}});
      for (const format of ["ac","glb"] as const) {
        const {meshes}=trackScene(road,bank,2,format);
        const gravel=meshes.filter(m=>m.surface==="gravel" && m.name.endsWith("_left")).flatMap(m=>m.parts);
        expect(gravel.length).toBeGreaterThan(1);
        for (const {material} of gravel) expect([world+"_soil","alpine_scree"]).toContain(material.source!);
      }
    }
  }
});
