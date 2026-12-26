import {expect,test} from "bun:test";
import {zipSync} from "fflate";
import {kn5Pieces,type PackedMesh} from "../export/kn5Pack";
import {trace,type Layout} from "../layout";
import {profile} from "../profile";
import {readTile} from "../measured/map";
import {heightTriangles} from "../measured/triangles";
import {decodeScenery,scenePlacement} from "../objects/sceneryResource";
import {attachScene} from "../objects/initial";
import {attachPictures,pictureSet} from "../ground/pictures";
import {trackScene,type Kit} from "../export/scene";
import {encode,decode} from "../project";
import type {TrackSource} from "./files";
import {toBlueprint} from "./blueprint";

/** A road, grass and one free-standing prop. No library or external track files. */
function built():TrackSource {
  function mesh(name:string,lo:number,hi:number,material=0):PackedMesh {
    const vertices=new Float32Array(44);
    for (const [i,z] of [lo,hi].entries()) for (const [j,x] of [0,100].entries()) {
      vertices.set([x,35.1875,z,0,1,0,i,j,1,0,0],(2*i+j)*11);
    }
    return {name,material,vertices,indices:Uint16Array.of(0,2,1,1,2,3),sphere:[50,35,0,55],
      active:true,visible:true,shadows:false,transparent:false,renderable:true,layer:0,lodIn:0,lodOut:500};
  }
  const meshes=[mesh("1ROAD_ground_0_0",4,12),mesh("1GRASS_ground_0_0",12,24),mesh("nocol_prop",18,22,1)];
  const materials=["ground_0_-1","stone"].map((name,i)=>({name,shader:"ksPerPixel",depth:0,props:[],
    maps:i ? [] : [{name:"txDiffuse",slot:0,texture:"meadow.dds"}],alphaTest:false,blend:0}));
  const pixels=new Uint8Array(136);
  pixels.set([68,68,83,32]);
  const source=new Blob([...kn5Pieces({root:"source",meshes,materials,points:[],textures:[{name:"meadow.dds",data:pixels}]})] as BlobPart[]);
  const roads={tile:[0,0],features:[{id:"1",layer:"roads",spec:{width:8},geometry:[[[0,8],[100,8]]]}]};
  return {name:"test",handedOn:new Set(),files:new Map([
    ["test.kn5",source],["data/map2lap_route.txt",new Blob(["anchor 46 15\n0 8\n100 8\n"])],
    ["data/map2lap_editor/0.zip",new Blob([zipSync({"tile.json":new TextEncoder().encode(JSON.stringify(roads))})])],
  ]),objects:{"0":{kinds:["rock"],at:[[50,35.1875,20]],parents:[-1],faces:[[[2,0,2]]]}}};
}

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
  expect(saved.land).toBeUndefined();
  expect(saved.fastDesign).toBeUndefined();
  expect(early[0].nodes).toHaveLength(2);
  expect(early[0].heightMap).toBeUndefined();
  const path=trace(saved);
  expect(profile(saved,path).at(50).height).toBeCloseTo(35.1875,4);
  expect(saved.width).toBe(8);
  const tile=heightTriangles(readTile(saved.heightMap!.tiles[0]));
  expect(tile.indices).toHaveLength(12);
  expect(tile.position[3*tile.indices[0]+1]).toBe(35.1875);
  const id=saved.resources!.scenery!;
  const scene=await decodeScenery(id,blobs.get(id)!);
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

test("a cancelled transfer never creates a new project or stores a partial resource",async()=>{
  const controller=new AbortController();
  let written=false;
  await expect(toBlueprint(built(),{signal:controller.signal,preview:()=>controller.abort(),store:async()=>{
    written=true;return "1".repeat(64);
  }})).rejects.toHaveProperty("name","AbortError");
  expect(written).toBe(false);
});
