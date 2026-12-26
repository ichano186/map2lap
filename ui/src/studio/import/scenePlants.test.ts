import {expect,test} from "bun:test";
import {decodeScenery,packScene} from "../objects/sceneryResource";
import {strToU8,zipSync} from "fflate";
import {SceneBuild} from "./sceneBuild";
import {buildPlants} from "./scenePlants";
import type {TrackFile,TrackSource} from "./files";

// One upright triangle in metre-normalised TreeFX coordinates. The second LOD is deliberately invalid.
function sourceOf():TrackSource {
  const section="[BASIC]\nHEIGHT=10\nWIDTH=8\n[LOD_0]\nMODEL=first.mesh\n[LOD_1]\nMODEL=second.mesh\n";
  const mesh=new Uint8Array(9+8+5+12+6+4+3*44+12), view=new DataView(mesh.buffer);
  view.setInt32(0,1,true);view.setInt32(5,1,true);view.setInt32(13,5,true);
  mesh.set(strToU8("a.png"),17);
  view.setInt32(22,0,true);view.setInt32(26,-1,true);view.setInt32(30,3,true);
  for (let i=0;i<3;i++) view.setUint16(34+i*2,i,true);
  view.setInt32(40,3,true);
  view.setFloat32(44+44,1,true);
  view.setFloat32(44+88+4,1,true);
  view.setFloat32(44+88+8,-.25,true);
  view.setFloat32(44+88+24,.75,true);
  view.setInt32(44*4,-1,true);view.setInt32(44*4+4,4,true);
  const bytes=zipSync({"tree.ini":strToU8(section),"first.mesh":mesh,"a.png":Uint8Array.of(7,8,9)});
  const line=(width:number)=>"tree: spruce.bin; pos=-1.05, 2.98, 3.04; angle=90; size=0.546; width="+width+"\n";
  return {name:"Example",files:new Map<string,TrackFile>([["extension/trees/spruce.bin",new Blob([bytes])],
    ["extension/trees/trees.txt",new Blob(["; Map2Lap: trees\n",line(1),line(.75),line(.75)])]]),objects:{},handedOn:new Set()};
}

test("TreeFX keeps the actual original crown, leaf cutout, width variant and pivot on every tree",async()=>{
  const scene=new SceneBuild(),source=sourceOf();
  await buildPlants(scene,source);
  const {poses,keys,models,sheets}=scene.finish();
  expect(Array.from(keys)).toEqual([0,1,1]);
  expect(Array.from(poses.slice(0,8))).toEqual(Array.from(Float32Array.of(-1.05,2.98,3.04,Math.PI/2,.546,0,0,1)));
  expect(poses[15]).toBe(.75);
  expect(models).toHaveLength(2);
  expect(Object.keys(sheets)).toHaveLength(1);
  expect(models[1].tree).toEqual({name:"forest_spruce",width:.75});
  const crown=models[1].parts![0];
  expect(crown.position).toEqual(Float32Array.of(0,0,0,3,0,0,0,10,-.75));
  expect(crown.uv[4]).toEqual(.75);
  expect(crown.material).toMatchObject({cutout:true,foliage:true,alphaRef:.5});
  expect(new Uint8Array(await sheets[crown.material.texture!].arrayBuffer())).toEqual(Uint8Array.of(7,8,9));
});

test("a missing or damaged tree model fails before a half-filled resource can be saved",async()=>{
  const source=sourceOf(),name="extension/trees/spruce.bin";
  source.files.delete(name);
  await expect(buildPlants(new SceneBuild(),source)).rejects.toThrow();
  source.files.set(name,new Blob(["broken"]));
  await expect(buildPlants(new SceneBuild(),source)).rejects.toThrow();
});

test("an editor tree with a saved snapshot takes its reusable TreeFX model identity",async()=>{
  const source=sourceOf(),scene=new SceneBuild(),id="7".repeat(64),folder="extension/trees/",name="m2l_tree_"+id;
  source.files.set(folder+name+".bin",source.files.get(folder+"spruce.bin")!);
  source.files.set(folder+"trees.txt",new Blob(["tree: "+name+".bin; pos=2, 3, 4; angle=180; size=0.900; width=1.000\n"]));
  source.files.set("data/map2lap_models/assets/"+id+"/asset.json",new Blob([JSON.stringify({name:"Broadleaf 2",native_tree:{model:"broadleaf_2"}})]));
  await buildPlants(scene,source);
  const ready=await decodeScenery("8".repeat(64),packScene(scene.finish()));
  expect(ready.refs[0]).toMatchObject({tree:"forest_broadleaf_2",name:"Broadleaf 2"});
});
