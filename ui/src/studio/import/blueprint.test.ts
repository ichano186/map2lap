import {expect,test} from "bun:test";
import {zipSync} from "fflate";
import {kn5Pieces,type PackedMesh} from "../export/kn5Pack";
import {add,blank,trace,type Layout} from "../layout";
import {profile} from "../profile";
import {readTile} from "../measured/map";
import {heightTriangles} from "../measured/triangles";
import {decodeScenery,scenePlacement} from "../objects/sceneryResource";
import {attachScene} from "../objects/initial";
import {attachPictures,pictureSet} from "../ground/pictures";
import {attachRoad,streetPictures} from "../measured/roadPictures";
import {withoutGroundPictures} from "../files/resources";
import {pictureBytes} from "../pictures";
import {trackScene,type Kit} from "../export/scene";
import {physicalGround} from "../export/grip";
import {encode,decode} from "../project";
import type {TrackSource} from "./files";
import {takeMeshes,toBlueprint} from "./blueprint";
import {readKn5,STRIDE} from "./kn5Read";
import {courseSurface} from "../courseSurface";
import {terrainSites} from "../terrain";
import {gateSites} from "../designSigns";
import {DEFAULT_DESIGN} from "../fastDesign";

/** A road, grass and one free-standing prop. No library or external track files. */
function built(sideStreet=false,gate=false):TrackSource {
  function mesh(name:string,lo:number,hi:number,material=0):PackedMesh {
    const vertices=new Float32Array(44);
    for (const [i,z] of [lo,hi].entries()) for (const [j,x] of [0,100].entries()) {
      vertices.set([x,35.1875,z,0,1,0,i,j,1,0,0],(2*i+j)*11);
    }
    return {name,material,vertices,indices:Uint16Array.of(0,2,1,1,2,3),sphere:[50,35,0,55],
      active:true,visible:true,shadows:false,transparent:false,renderable:true,layer:0,lodIn:0,lodOut:500};
  }
  const meshes=[mesh("1ROAD_ground_0_0",4,12),mesh("1GRASS_ground_0_0",12,24),mesh("nocol_prop",18,22,1)];
  if (gate) meshes.push(mesh("nocol_gate_banner_start",5,11,1),mesh("1WALL_gate_post_start",3,4,1));
  const materials=["ground_0_-1","stone"].map((name,i)=>({name,shader:"ksPerPixel",depth:0,props:[],
    maps:i ? [] : [{name:"txDiffuse",slot:0,texture:"meadow.dds"}],alphaTest:false,blend:0}));
  if (sideStreet) {
    meshes.push(mesh("1ROAD_ground_0_1",24,32),mesh("nocol_road_paint_4",29,29.2,2));
    materials.push({...materials[0],name:"paint",maps:[{name:"txDiffuse",slot:0,texture:"stripe.png"}]});
  }
  const pixels=new Uint8Array(136);
  pixels.set([68,68,83,32]);
  const textures=[{name:"meadow.dds",data:pixels}];
  if (sideStreet) textures.push({name:"stripe.png",data:Uint8Array.of(137,80,78,71)});
  const source=new Blob([...kn5Pieces({root:"source",meshes,materials,points:[],textures})] as BlobPart[]);
  const roads={tile:[0,0],size:2048,layers:sideStreet ? undefined : [],
    features:[{id:"1",layer:"roads",spec:{width:8},geometry:[[[0,8],[100,8]]]}]};
  return {name:"test",files:new Map([
    ["test.kn5",source],["data/map2lap_route.txt",new Blob(["anchor 46 15\n0 8\n100 8\n"])],
    ["data/map2lap_editor/0.zip",new Blob([zipSync({"tile.json":new TextEncoder().encode(JSON.stringify(roads))})])],
  ]),objects:{"0":{kinds:["rock"],at:[[50,35.1875,20]],parents:[-1],faces:[[[2,0,2]]]}}};
}

test("a gate style replaces the whole original gantry including its posts, without replacing the grid",async()=>{
  const blobs=new Map<string,Blob>();
  const plan=decode(encode(await toBlueprint(built(false,true),{store:async blob=>{
    const id=String(blobs.size+1).padStart(64,"0");
    blobs.set(id,blob);
    return id;
  }})));
  const kit:Kit={models:{},sheets:{}},id=plan.resources!.scenery!;
  const source=await decodeScenery(id,blobs.get(id)!);
  await attachScene(kit,id,async()=>source);
  await attachPictures(kit,plan.resources!.ground,async key=>blobs.get(key)!);
  const key=source.refs.find(r=>r.role==="gate")!.key;
  for (const piece of ["tower","beam","board"]) kit.models["alpine_gate:"+piece]={...kit.models[key],guest:undefined,hulls:undefined};
  const path=trace(plan),level=profile(plan,path);
  function view(adapted:Layout) {
    const surface=courseSurface(adapted,path,level);
    const course=terrainSites(surface,120,adapted.fastDesign).facilities!;
    const scene=trackScene(adapted,kit,8);
    const old=scene.meshes.filter(m=>m.matrices && m.name===kit.models[key].guest!.name);
    if (old.length) expect(old[0].solid).toBe(true);
    return {old:old.length,style:course.gate,count:gateSites(course).length,line:surface.line};
  }
  const first=view(plan);
  expect(first).toMatchObject({old:1,count:0});
  const changed:Layout={...plan,looks:{...plan.looks,gate:"alpine"}};
  expect(view(decode(encode(changed)))).toEqual({...first,old:0,style:"alpine",count:2});
  expect(view({...changed,looks:{...changed.looks,gate:"none"}})).toEqual({...first,old:0});
  const design={...DEFAULT_DESIGN,world:"alpine" as const};
  const designed=terrainSites(courseSurface(plan,path,level),120,design).facilities!;
  expect(designed.gate).toBe("alpine");
  expect(view(plan)).toEqual(first);
});

test("the first layout is visible before a complete independent Blueprint replaces it",async()=>{
  const source=built(),early:Layout[]=[],blobs=new Map<string,Blob>();
  const plan=await toBlueprint(source,{name:"Hill",preview:p=>early.push(p),store:async blob=>{
    const id=String(blobs.size+1).padStart(64,"0");
    blobs.set(id,blob);
    return id;
  }});
  source.files.clear();
  const saved=decode(encode(plan));
  expect(saved.name).toBe("Hill");
  expect(saved.geo).toEqual([46,15]);
  expect(saved).not.toHaveProperty("land");
  expect(saved.fastDesign).toBeUndefined();
  expect(early[0].nodes).toHaveLength(2);
  expect(early[0].heightMap).toBeUndefined();
  const path=trace(saved);
  expect(profile(saved,path).at(50).height).toBeCloseTo(35.1875,4);
  expect(saved.width).toBe(8);
  expect(saved.heightMap!.paving).toEqual([]);
  const tile=heightTriangles(readTile(saved.heightMap!.tiles[0]));
  expect(tile.indices).toHaveLength(12);
  expect(tile.position[3*tile.indices[0]+1]).toBe(35.1875);
  const id=saved.resources!.scenery!;
  const scene=await decodeScenery(id,blobs.get(id)!);
  expect(scene.road?.length ?? 0).toBeGreaterThan(0);
  expect(scene.keys).toHaveLength(1);
  expect(scenePlacement(scene,0)).toMatchObject({x:50,z:20,h:35.1875});
  const kit:Kit={models:{},sheets:{}};
  const ground=saved.resources?.ground;
  expect(saved.resources?.road).toBeDefined();
  expect(ground).toBeDefined();
  await attachPictures(kit,ground,async key=>blobs.get(key)!);
  const image=pictureSet(kit,ground)!.tiles[0]!;
  expect(kit.sheets[image.texture].size).toBe(136);
  await attachScene(kit,id,async()=>scene);
  await attachScene(kit,id,async()=>{throw new Error("re-read the same scene");});
  const original=()=>trackScene(saved,kit,8).meshes.filter(m=>m.matrices);
  expect(original()).toHaveLength(1);
  expect(Array.from(original()[0].matrices!.slice(12,15))).toEqual([50,35.1875,20]);
  expect(trackScene({...saved,cleared:[[50,20]]},kit,8).meshes.filter(m=>m.matrices)).toHaveLength(0);
  expect(original()).toHaveLength(1);
  expect(trackScene({...saved,resources:undefined},kit,8).meshes.filter(m=>m.matrices)).toHaveLength(0);
});

test("the Studio worker can start the exact cut before the first resource is stored",async()=>{
  let ground:{heightMap:{tiles:string[]};surface:{length:number}}|undefined;
  const plan=await toBlueprint(built(),{prepare:data=>{ if ("surface" in data) ground=structuredClone(data); },store:async()=>{
    expect(ground).toBeDefined();
    return "a".repeat(64);
  }});
  expect(ground!.heightMap.tiles).toEqual(plan.heightMap!.tiles);
  expect(ground!.surface.length).toBeCloseTo(100,5);
});

test("the waiting worker gets just the finished IDs, never a partial resource set or the picture buffers",async()=>{
  const ready:unknown[]=[],prepare=(part:object)=>{ if (!("surface" in part)) ready.push(structuredClone(part)); };
  let saved=0;
  await expect(toBlueprint(built(),{prepare,store:async()=>{
    if (saved++) throw new Error("storage full");
    return "a".repeat(64);
  }})).rejects.toThrow("storage full");
  expect(ready).toEqual([]);
  const plan=await toBlueprint(built(),{prepare,store:async()=>{
    expect(ready).toEqual([]);
    return (++saved).toString(16).padStart(64,"0");
  }});
  expect(ready).toEqual([{resources:plan.resources}]);
});

test("a drawing over the memory budget never replaces the visible road or stores project files",async()=>{
  let preview=false,written=false;
  await expect(toBlueprint(built(),{memoryGb:.00001,preview:()=>{preview=true;},store:async()=>{
    written=true;return "1".repeat(64);
  }})).rejects.toThrow("memory");
  expect(preview).toBe(false);
  expect(written).toBe(false);
});

test("a cancelled transfer never creates a new project or stores a partial resource",async()=>{
  const controller=new AbortController();
  let written=false;
  await expect(toBlueprint(built(),{signal:controller.signal,preview:()=>controller.abort(),store:async()=>{
    written=true;return "1".repeat(64);
  }})).rejects.toHaveProperty("name","AbortError");
  expect(written).toBe(false);
});

test("the road pack alone keeps asphalt, grip, side road paint and its texture on Studio ground",async()=>{
  const blobs=new Map<string,Blob>(),plan=await toBlueprint(built(true),{store:async blob=>{
    const id=String(blobs.size+1).padStart(64,"0");
    blobs.set(id,blob);
    return id;
  }});
  const bare=withoutGroundPictures(plan),kit:Kit={models:{},sheets:{},surfaces:{asphalt:{texture:"asphalt",metres:4,across:2,normal:"asphalt_nm"}}};
  const load=async(key:string)=>blobs.get(key)!;
  const scene=await decodeScenery(plan.resources!.scenery!,blobs.get(plan.resources!.scenery!)!);
  await attachScene(kit,plan.resources!.scenery,async()=>scene);
  await attachRoad(kit,bare.resources!.road,undefined,undefined,load);
  const compact=streetPictures(kit);
  expect(compact).toHaveLength(1);
  const pavement=trackScene(bare,kit,4).meshes;
  const marking=pavement.find(m=>m.name==="Pavement detail")?.parts;
  expect(marking).toHaveLength(1);
  expect(marking![0].position[2]).toBe(29);
  const streets=(meshes:typeof pavement)=>physicalGround(meshes[1]).find(m=>m.name==="1ROAD_ground_studio")!.parts;
  const [side]=streets(pavement);
  expect(side.indices).toHaveLength(6);
  expect(side.material).toMatchObject({texture:"asphalt",normalMap:"asphalt_nm"});
  for (const i of side.indices) {
    expect(side.position[3*i+2]).toBeGreaterThanOrEqual(24);
    expect(side.uv[2*i]).toBe(side.position[3*i]/2);
    expect(side.uv[2*i+1]).toBe(side.position[3*i+2]/4);
  }
  const id="a".repeat(64);
  kit.paints={[id]:{colour:new Blob(),repeat:[4,4]}};
  const painted=trackScene({...bare,ground:[{texture:id,path:[[50,28]],size:20,strength:1,soft:0}]},kit,4);
  expect(streets(painted.meshes).some(p=>p.material.layers?.tiles.some(t=>t.texture==="asphalt"))).toBe(true);
  expect(new Uint8Array(await pictureBytes(kit.sheets[marking![0].material.texture!]))).toEqual(Uint8Array.of(137,80,78,71));
  const bytes=await pictureBytes(kit.sheets[compact![0].texture!]);
  expect(bytes.byteLength).toBe(136);
  await attachPictures(kit,plan.resources!.ground,load);
  const full=trackScene(plan,kit,4).meshes;
  expect(streets(full)[0].material.texture).toMatch(/^survey_/);
  expect(full[0].parts[0].position).toEqual(pavement[0].parts[0].position);
  expect(full[0].parts[0].uv).toEqual(pavement[0].parts[0].uv);
  expect(full[0].parts[0].grip).toEqual(pavement[0].parts[0].grip!);
  expect(await pictureBytes(kit.sheets[streetPictures(kit)![0].texture!])).toEqual(bytes);
  expect(full.find(m=>m.name==="Pavement detail")?.parts).toEqual(marking!);
  await attachPictures(kit);
  await attachRoad(kit,undefined);
  expect(Object.keys(kit.sheets)).toEqual([]);
});

test("the old link becomes a standalone blueprint without replacing the author's drawing",async()=>{
  const source=built(), land={track:"test",road:source.files.get("test.kn5")!.size+"/1edc1163"};
  const drawing:Layout={...add(blank(),[{x:2,y:8},{x:70,y:20},{x:110,y:7}]),name:"Moved road",
    levels:[{node:1,t:0,h:41.5}],looks:{gate:"alpine"},grid:{gap:10,slots:2},
    objects:{models:[{id:"map2lap/grass",name:"Grass"}],rows:[[4,0,45,20,0,0,1]]},nextId:5};
  const previous={...drawing,land,source:"test"};
  const plan=decode(encode(await toBlueprint(source,{previous,store:async()=>"1".repeat(64)})));
  expect(plan).toMatchObject(drawing);
  expect(plan.heightMap?.tiles.length).toBeGreaterThan(0);
  expect(plan.resources?.scenery).toBe("1".repeat(64));
  expect(plan).not.toHaveProperty("source");
  expect(plan).not.toHaveProperty("land");
  expect(previous.land).toBe(land);
});

test("a rebuilt track cannot replace the original behind an older drawing",async()=>{
  const source=built(),size=source.files.get("test.kn5")!.size;
  let stored=0;
  for (const road of [size+"/1edc1164",(size+1)+"/1edc1163"]) {
    const previous={...blank(),land:{track:"test",road}};
    await expect(toBlueprint(source,{previous,store:async()=>String(++stored).padStart(64,"0")})).rejects.toThrow(/original build/);
  }
  expect(stored).toBe(0);
});

test("aligned and unaligned KN5 meshes share the temporary input and release it before the photos",async()=>{
  const file=built(true,true).files.get("test.kn5")!;
  const kn=await readKn5(file),{body,bodyAt}=kn;
  const original=kn.meshes.map(m=>({
    vertices:body.slice(m.at-bodyAt,m.at-bodyAt+m.vertices*STRIDE),
    indices:body.slice(m.indexAt-bodyAt,m.indexAt-bodyAt+m.indices*2),
  }));
  expect(kn.meshes.some(m=>(m.at-bodyAt)%4)).toBe(true);
  expect(kn.meshes.some(m=>(m.indexAt-bodyAt)%2)).toBe(true);
  const {meshes,release}=takeMeshes(kn);
  for (const [i,{vertices,indices}] of meshes.entries()) {
    expect(vertices.buffer).toBe(body);
    expect(indices.buffer).toBe(body);
    expect(vertices.slice().buffer).toEqual(original[i].vertices);
    expect(indices.slice().buffer).toEqual(original[i].indices);
  }
  release();
  expect(body.byteLength).toBe(0);
  expect(meshes).toHaveLength(0);
  const again=await readKn5(file);
  expect(again.meshes).toEqual(kn.meshes);
});
