import {expect,test} from "bun:test";
import {packScene,decodeScenery,scenePlacement} from "../objects/sceneryResource";
import {kn5} from "../export/kn5";
import {readKn5} from "./kn5Read";
import {convertKn5} from "./convert";
import {collectScenery} from "./sceneObjects";
import type {TrackSource} from "./files";

function face(name:string,x:number,texture="tile") {
  return {position:Float32Array.of(x,12,23,x,15,23,x+1,12,24),normal:Float32Array.of(-.707,0,.707,-.707,0,.707,-.707,0,.707),
    uv:Float32Array.of(.1,0,.1,1,.9,0),indices:Uint32Array.of(0,1,2),material:{name,texture}};
}
async function sourceOf() {
  const blob=new Blob([kn5([
    {name:"nocol_bld",parts:[face("fac",0),face("door",1)]},
    {name:"1WALL_bldcol",parts:[face("wall",2)]},
    {name:"nocol_wire",parts:[face("wire",3)]},
    {name:"1ROAD_ground",parts:[face("road",4,"asphalt")]},
    {name:"nocol_walk_sidewalk_0_0",parts:[face("walk",5)]},
    {name:"1KERB_walkcol_kerbstone_0_0",parts:[face("kerb",5)]},
    {name:"nocol_gate_banner_start",parts:[face("banner",6)]},
    {name:"nocol_water_0_1",parts:[face("water",7)]},
    {name:"nocol_rail_wood_0_2",parts:[face("wood",8)]},
    {name:"nocol_guardrail_0_3",parts:[face("steel",9)]},
    {name:"nocol_lamp",parts:[face("lamp",10)]},
    {name:"nocol_gate_band_start",parts:[face("checker",11)]},
  ] as never,new Map([["tile",Uint8Array.of(68,68,83,32)],["asphalt",Uint8Array.of(99,98,97)]]))]);
  const kn=await readKn5(blob);
  kn.materials[0].name="fac_03_1";
  kn.materials[11].name="lamp_glass";
  const mesh=convertKn5(kn,blob).meshes.map(({vertices,indices,renderable},i)=>({source:kn.meshes[i],vertices,indices,shown:renderable}));
  const source:TrackSource={name:"drawing",files:new Map([["drawing.kn5",blob],["extension/glow_fac_1.png",new Blob(["glow"])]]),handedOn:new Set(),
    objects:{tile:{kinds:["house","door","power line","street furniture"],sorts:["house","door","power line","streetlight"],
      at:[[0,12,23],[1,12,23],[3,12,23],[10,12,23]],parents:[-1,0,-1,-1],
      faces:[[[0,0,1],[2,0,1]],[[1,0,1]],[[3,0,1]],[[11,0,1]]]}}};
  return {source,kn,mesh};
}

test("all built objects become reusable project models with related parts, explicit collision and night masks",async()=>{
  const {source,kn,mesh}=await sourceOf();
  const scene=await collectScenery(source,kn,mesh);
  expect(scene.keys.length).toBe(8);
  expect(scene.models.filter(m=>m.role).map(m=>m.role).sort()).toEqual(["gate","guard","rail","walk","water"]);
  expect(scene.models.find(m=>m.role==="gate")?.parts).toHaveLength(1);
  expect(scene.models.find(m=>m.role==="walk")?.hulls?.kerb).toHaveLength(1);
  expect(Object.keys(scene.sheets)).toHaveLength(2);
  const bytes=packScene(scene);
  source.files.clear();
  mesh[0].vertices.fill(99);
  const read=await decodeScenery("a".repeat(64),bytes), house=read.models[read.refs[0].key];
  expect(house.ready).toHaveLength(2);
  expect(house.hulls?.wall).toHaveLength(1);
  expect(house.guest?.building).toBe(true);
  const wall=house.ready![0];
  const pose=scenePlacement(read,0);
  expect(pose).toMatchObject({x:0,h:12,z:23,scale:1,layer:"buildings"});
  expect(wall.position[0]).toBeCloseTo(0);
  expect(Math.cos(pose.yaw)*wall.position[6]+Math.sin(pose.yaw)*wall.position[8]+pose.x).toBeCloseTo(1);
  expect(Math.cos(pose.yaw)*wall.position[8]-Math.sin(pose.yaw)*wall.position[6]+pose.z).toBeCloseTo(24);
  expect(wall.material.night?.kind).toBe("windows");
  expect(await read.sheets[wall.material.night!.mask!].text()).toBe("glow");
  expect(read.sheets[wall.material.texture!].type).toBe("image/vnd-ms.dds");
  expect(read.refs[1].name).toBe("Power line");
  expect(read.models[read.refs[2].key].ready![0].material.night?.kind).toBe("lamp");
});

test("the generator's fence category survives a custom finish, while arbitrary model names carry no ground role",async()=>{
  const {source,kn,mesh}=await sourceOf();
  const tile=source.objects.tile;
  tile.kinds[2]="fence";
  tile.sorts![2]="stone wall";
  tile.kinds[3]="model";
  tile.sorts![3]="fence";
  const scene=await collectScenery(source,kn,mesh);
  const bytes=packScene(scene,[{x:0,h:0,z:0},{x:1,h:0,z:0},{x:0,h:0,z:1},{x:1,h:0,z:1}]);
  const read=await decodeScenery("a".repeat(64),bytes);
  expect(read.models[read.refs[1].key].conform?.anchors).toHaveLength(1);
  expect(read.models[read.refs[2].key].conform).toBeUndefined();
});

test("invisible deleted objects stay gone, malformed parent loops fail before replacing scenery",async()=>{
  const {source,kn,mesh}=await sourceOf();
  mesh[3].indices.fill(0);
  const scene=await collectScenery(source,kn,mesh);
  expect(scene.models.map(m=>m.name)).not.toContain("Power line");
  source.objects.tile.parents[0]=1;
  await expect(collectScenery(source,kn,mesh)).rejects.toThrow();
});

test("identical local models share one key and keep their separate transforms, a different corner stays unique",async()=>{
  const {source,kn,mesh}=await sourceOf();
  const tile=source.objects.tile;
  for (const x of [3,13,23]) {
    const index=mesh.length;
    const clone={...mesh[3],vertices:mesh[3].vertices.slice()};
    for (let k=0;k<clone.vertices.length;k+=11) clone.vertices[k]+=x-3;
    if (x===23) clone.vertices[6]+=.00001;
    mesh.push(clone);
    tile.kinds.push("power line");tile.sorts!.push("power line");
    tile.parents.push(-1);tile.at.push([x,12,23]);tile.faces.push([[index,0,1]]);
  }
  const scene=await collectScenery(source,kn,mesh);
  expect(scene.keys[3]).toBe(scene.keys[1]);
  expect(scene.keys[4]).toBe(scene.keys[1]);
  expect(scene.keys[5]).not.toBe(scene.keys[1]);
  const read=await decodeScenery("b".repeat(64),packScene(scene));
  expect(scenePlacement(read,4)).toMatchObject({key:read.refs[scene.keys[1]].key,x:13,h:12,z:23});
});
