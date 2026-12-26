import {expect,test} from "bun:test";
import {kn5} from "../export/kn5";
import {drivableHulls} from "../export/hulls";
import type {Part} from "../model";
import {clearOf,sitesOf} from "../objects/generated";
import type {Placement} from "../scenery";
import {packScenery} from "../sceneryBatches";
import {decodeScenery,packScene,scenePlacement} from "../objects/sceneryResource";
import {convertKn5} from "./convert";
import {readKn5} from "./kn5Read";
import {collectScenery} from "./sceneObjects";

type Point=[number,number,number];

/** Two triangles per strip, interleaved as if batched by material. Collision spans the
 * entire curb and pavement with a different diagonal from either visible strip. */
function strip(name:string,starts:Point[],from:number,to:number,collision=false):Part {
  const position=starts.flatMap(([x,y,z])=>[x,y,z+from,x+2,y,z+from,x,y,z+to,x+2,y,z+to]);
  const faces=collision ? [[0,2,1],[1,2,3]] : [[0,2,3],[0,3,1]];
  return {position:Float32Array.from(position),normal:Float32Array.from(position,(_,i)=>+(i%3===1)),
    uv:Float32Array.from(starts.flatMap(()=>[0,0,1,0,0,1,1,1])),
    indices:Uint32Array.from(faces.flatMap(face=>starts.flatMap((_,i)=>face.map(v=>v+4*i)))),material:{name,texture:"paving"}};
}

async function walks(starts:Point[],collision=starts) {
  const road=new Blob([kn5([
    {name:"nocol_walk_sidewalk_-1_3",parts:[strip("slab",starts,0,2)]},
    {name:"nocol_walk_kerbstone_-1_3",parts:[strip("curb",starts,-1,0)]},
    {name:"1KERB_walkcol_kerbstone_-1_3",invisible:true,parts:[strip("lean",[...collision].reverse(),-1,2,true)]},
  ],new Map([["paving",Uint8Array.of(68,68,83,32)]]))]);
  const kn=await readKn5(road),meshes=convertKn5(kn,road).meshes.map(({vertices,indices,renderable},i)=>
    ({source:kn.meshes[i],vertices,indices,shown:renderable}));
  const scene=await collectScenery({name:"drawing",files:new Map([["drawing.kn5",road]]),objects:{}},kn,meshes);
  return decodeScenery("a".repeat(64),packScene(scene));
}

test("separate sidewalks in a tile are independent even at a shared corner or on stacked streets",async()=>{
  const starts:Point[]=[[0,0,0],[2,0,3],[0,8,0],[50,1,0]];
  const scene=await walks(starts);
  expect(scene.keys).toHaveLength(starts.length);
  for (const [i,[x,h,z]] of starts.entries()) {
    const pose=scenePlacement(scene,i),model=scene.models[pose.key];
    expect(pose).toMatchObject({x:x+1,h,z:z+.5});
    expect(model.ready?.map(p=>p.indices.length)).toEqual([6,6]);
    expect(model.hulls?.kerb?.map(p=>p.indices.length)).toEqual([6]);
    expect(model.hulls!.kerb![0].normal).toEqual(model.ready![0].normal);
    expect(model.hulls!.kerb![0].position).toEqual(Float32Array.of(-1,0,-1.5,-1,0,1.5,1,0,-1.5,1,0,1.5));
  }
});

test("the wheel surface keeps original world coordinates and leaves only where a sidewalk was deleted",async()=>{
  const starts:Point[]=[[.017,2,1.043],[7,0,9]];
  const scene=await walks(starts);
  const items=Array.from(scene.keys,(_,i)=>{
    const p=scenePlacement(scene,i);
    return {...p,ref:p.key};
  });
  const wheel=(rows:Placement[])=>{
    const placed=packScenery(rows,scene.models).batches.map(({key,matrices})=>({
      name:key,parts:scene.models[key].ready!,hulls:scene.models[key].hulls,matrices
    }));
    return drivableHulls(placed,{name:"Contact"})[0].parts.flatMap(({position:v,indices})=>
      Array.from(indices,k=>[v[k*3],v[k*3+1],v[k*3+2]])).sort();
  };
  const expected=(points:Point[])=>{
    const {position:v,indices}=strip("lean",points,-1,2,true);
    return Array.from(indices,k=>[v[k*3],v[k*3+1],v[k*3+2]]).sort();
  };
  expect(wheel(items)).toEqual(expected(starts));
  const remain=clearOf(items,sitesOf(items),{cleared:[[8,9.5,items[1].key,1]]},scene.models);
  expect(wheel(remain)).toEqual(expected([starts[0]]));
});

test("an unpaired wheel surface in an older tile stays with its visible geometry",async()=>{
  const scene=await walks([[1,2,3]],[[1,2.1,3]]);
  expect(scene.keys).toHaveLength(1);
  expect(scene.models[scene.refs[0].key].hulls?.kerb?.[0].indices).toHaveLength(6);
});
