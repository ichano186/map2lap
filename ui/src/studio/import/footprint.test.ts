import {expect,test} from "bun:test";
import {readTile} from "../measured/map";
import {heightTriangles} from "../measured/triangles";
import {survey} from "./survey";
import {roadFootprint} from "./footprint";
import {roadSegments,type RoadSegment} from "./roads";

const main:RoadSegment={a:{x:6,y:0},b:{x:6,y:16},half:2,main:true,level:undefined,id:"through"};
const side:RoadSegment={a:{x:6,y:7},b:{x:18,y:7},half:1,main:false,level:undefined,id:"side"};
const materials=[{name:"ground_0_-1"}];

test("the route can change lane within one wide road without leaving an island of asphalt",()=>{
  const line=[{x:0,y:0},{x:120,y:0}], parallel=[{x:0,y:7},{x:120,y:7}];
  const route=[{x:0,y:0},{x:40,y:3},{x:80,y:3},{x:120,y:0}];
  const parts=roadSegments([{id:"a",width:9,line,levels:[]},{id:"b",width:9,line:parallel,levels:[]}],route);
  expect(parts.filter(p=>p.id==="a").every(p=>p.main)).toBe(true);
  expect(parts.filter(p=>p.id==="b").every(p=>!p.main)).toBe(true);
});

function patch() {
  const points:number[]=[], indices:number[][]=[[],[],[]];
  for (let z=0;z<=16;z+=2) for (let x=0;x<=16;x+=2) {
    points.push(x,x*.8+z*.01,z,0,1,0,0,0,0,0,0);
    if (x===16 || z===16) continue;
    const a=points.length/11-1;
    const paved=x>=2 && x<10 || x>=6 && z>=4 && z<=8;
    indices[paved ? 1 : x<2 ? 2 : 0].push(a,a+9,a+1,a+10,a+1,a+9);
  }
  const vertices=Float32Array.from(points);
  return ["GRASS","ROAD","GRAVEL"].map((kind,i)=>({source:{name:"1"+kind+"_ground_0_-1",material:0},
    vertices,indices:Uint16Array.from(indices[i])}));
}

test("the ground left by a moved road has the matching verge on either side, with the junction still paved",()=>{
  const meshes=patch(), original=readTile(survey(meshes,materials).tiles[0]);
  const map=survey(meshes,materials,roadFootprint([main,side]));
  const result=readTile(JSON.parse(JSON.stringify(map)).tiles[0]);
  const grip=(i:number,j:number)=>result.faces[i+j*result.across]>>4;
  expect(result.values).toEqual(original.values);
  expect(result.faces.map(m=>m&15)).toEqual(original.faces.map(m=>m&15));
  // Two bits per half. Gravel occupies both halves to the left, grass to the right.
  expect([0,1,2,3,4,5].map(i=>grip(i,0))).toEqual([10,10,10,0,0,0]);
  expect([3,4,5,6,7].map(i=>grip(i,3))).toEqual([5,5,5,5,5]);
  expect(heightTriangles(original).grip.filter(g=>g===1).length).toBeGreaterThan(heightTriangles(result).grip.filter(g=>g===1).length);
});
test("a bridge and a tunnel leave the surface underneath and above alone",()=>{
  for (const level of ["bridge","tunnel"] as const) {
    const meshes=patch();
    expect(survey(meshes,materials,roadFootprint([{...main,level},side]))).toEqual(survey(meshes,materials));
  }
});
test("the mapped tunnel can be painted directly on the terrain when no separate deck was built",()=>{
  const tunnel={...main,level:"tunnel" as const};
  const mask=roadFootprint([tunnel,side],[]);
  expect(!!mask.wheel(6,2)).toBe(true);
  expect(!!mask.wheel(6,7)).toBe(false);
  const deck=roadFootprint([tunnel,side],[[main.a,main.b]]);
  expect(!!deck.wheel(6,2)).toBe(false);
});
test("a stitched fragment of the main carriageway transfers its grip to the road as well",()=>{
  const meshes=patch();
  const vertices=Float32Array.from([[6.1,10,13.3],[6.9,11,14.4],[7,10,13]].flatMap(p=>[...p,0,1,0,0,0,0,0,0]));
  meshes.push({source:{name:"1ROAD_stitchcut_corner",material:0},vertices,indices:Uint16Array.of(0,1,2)});
  const tile=readTile(survey(meshes,materials,roadFootprint([main,side])).tiles[0]);
  expect(tile.triangles.length).toBe(3);
  expect(tile.edgeGrip?.[0] ?? 0).toBe(0);
});
test("only pixels of the painted road disappear, independent of the wider tyre mask",()=>{
  const mask=roadFootprint([main,side]);
  expect(!!mask.picture(8.15,3)).toBe(true);
  expect(!!mask.picture(8.3,3)).toBe(false);
  expect(!!mask.picture(7,7)).toBe(false);
  expect(!!mask.picture(6,12)).toBe(true);
  expect(!!mask.picture(13,7)).toBe(false);
});
