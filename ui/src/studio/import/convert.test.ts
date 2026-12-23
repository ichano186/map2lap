import {expect,test} from "bun:test";
import {kn5} from "../export/kn5";
import {kn5Pieces,kn5Size,type Kn5Track} from "../export/kn5Pack";
import {convertKn5} from "./convert";
import {readKn5} from "./kn5Read";

const joined=async(track:Kn5Track)=>{ const bytes=new Uint8Array(await new Blob([...kn5Pieces(track)] as BlobPart[]).arrayBuffer()); expect(bytes.length).toBe(kn5Size(track)); return bytes; };
function drawn() {
  const part=(name:string,extra={})=>({position:Float32Array.of(0,1,2, 5,1,2, 0,1,9),normal:Float32Array.of(0,1,0, 0,1,0, 0,1,0),uv:Float32Array.of(0,0,1,0,0,1),
    indices:Uint32Array.of(0,2,1),material:{name,colour:[1,1,1],...extra}});
  return kn5([{name:"1ROAD_a",parts:[part("road",{wet:true})]},{name:"nocol_glass",parts:[part("glass",{transparent:true}),part("leaf",{cutout:true,normalMap:"n"})]},
    {name:"1WALL_b",parts:[part("wall",{emissive:[1,2,3]})]}] as never,new Map([["solid_255_255_255",Uint8Array.of(1,2,3)],["n",Uint8Array.of(9)]]),
    [{name:"AC_START_0",matrix:[1,0,0,0,0,1,0,0,0,0,1,0,7,8,9,1]}]);
}

test("a converted track keeps every texture, material value, mesh flag and place, and is written as it was",async()=>{
  const bytes=drawn(), track=convertKn5(await readKn5(new Blob([bytes])),new Blob([bytes]));
  expect(track.materials.map(m=>m.shader)).toEqual(["ksPerPixel","ksPerPixel","ksPerPixelNM","ksPerPixel"]);
  expect(track.materials[3].props.find(p=>p.name==="ksEmissive")!.values.slice(3,6)).toEqual([1,2,3]);
  expect(track.meshes.map(m=>[m.name,m.transparent,m.renderable])).toEqual([["1ROAD_a_0",false,true],["nocol_glass_0",true,true],["nocol_glass_1",false,true],["1WALL_b_0",false,false]]);
  expect(track.points.map(p=>p.name)).toEqual(["AC_START_0"]);
  expect(await joined(track)).toEqual(bytes);
});

test("meshes can be taken out, changed and added on either side of the original ones",async()=>{
  const bytes=drawn(), track=convertKn5(await readKn5(new Blob([bytes])),new Blob([bytes])), [road,...rest]=track.meshes;
  const moved=road.vertices.slice();
  moved[0]=50;
  const again=await readKn5(new Blob([await joined({...track,meshes:[...rest,{...road,name:"1GRASS_a",vertices:moved}]})]));
  expect(again.meshes.map(m=>m.name)).toEqual(["nocol_glass_0","nocol_glass_1","1WALL_b_0","1GRASS_a"]);
  expect(new DataView(again.body).getFloat32(again.meshes[3].at-again.bodyAt,true)).toBe(50);
  expect(again.materials[again.meshes[3].material].name).toBe("studio_0_road");
});
