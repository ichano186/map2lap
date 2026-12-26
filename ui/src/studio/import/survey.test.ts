import {expect, test} from "bun:test";
import {atMetre,readTile} from "../measured/map";
import {heightTriangles} from "../measured/triangles";
import {scanTile} from "./survey";

function sample(points:number[][],triangles:number[]) {
  return {vertices:Float32Array.from(points.flatMap(p=>[...p,0,1,0,0,0,0,0,0])),indices:Uint16Array.from(triangles)};
}

const high=[[0,41,0],[2,43,0],[0,38,2],[2,46,2]];
test("a 2 m surface keeps both slopes in the blueprint even across two materials",()=>{
  const tile=readTile(scanTile([sample(high,[0,2,1]),sample(high,[3,1,2])],{x:0,z:0,metres:2}));
  expect(tile.step).toBe(2);
  expect([...tile.faces]).toEqual([3]);
  expect(atMetre(tile,1,1)).toBe(40.5);
  expect(atMetre(tile,1,2)).toBe(42);
  const surface=heightTriangles(tile);
  expect(surface.position).toEqual(new Float32Array(high.flat()));
  expect([...surface.indices]).toEqual([0,2,1,3,1,2]);
});
test("a one-metre generation keeps every sample even if the outer corners agree",()=>{
  const points=Array.from({length:9},(_,i)=>[i%3,i===4 ? 1.2345678 : 10,Math.floor(i/3)]);
  const faces=[0,1,3,4].flatMap(a=>[a,a+3,a+1,a+4,a+1,a+3]);
  const tile=readTile(scanTile([sample(points,faces)],{x:0,z:0,metres:2}));
  expect(tile.step).toBe(1);
  expect(tile.triangles.length).toBe(0);
  expect(atMetre(tile,1,1)).toBe(Math.fround(points[4][1]));
  expect(heightTriangles(tile).indices).toEqual(Uint32Array.from(faces));
});
test("cut banks have exact extra vertices on the original side of a tile",()=>{
  const points=[...high,[.35,40,.35]];
  const tile=readTile(scanTile([sample(points,[0,2,4,0,4,1,2,1,4,3,1,2])],{x:0,z:0,metres:2}));
  expect(tile.triangles.length).toBe(9);
  expect(tile.faces[0]).toBe(2);
  const {indices,position}=heightTriangles(tile);
  expect(indices.length).toBe(12);
  expect([...position]).toContain(Math.fround(.35));
  expect(atMetre(tile,0,0)).toBe(41);
  expect(atMetre(tile,2,2)).toBe(46);
});
test("a coarse measurement never invents land in a hole or rounds the outside boundary",()=>{
  const tile=readTile(scanTile([sample([[1,2,3],[2,5,4],[33.5,8,7]],[0,1,2])]));
  expect(atMetre(tile,0,0)).toBeUndefined();
  expect(tile.values.length).toBe(0);
  expect([...heightTriangles(tile).position]).toEqual([1,2,3,2,5,4,33.5,8,7]);
});

test("a survey gathers all the ground materials of a tile independently of how the track is named",async()=>{
  const {survey}=await import("./survey");
  const groups=[["1GRASS_ground_0_-1",[0,2,1]],["1ROAD_ground_0_-1",[3,1,2]],["nocol_road_edge_dirt_0_-1",[0,2,1]]] as const;
  const terrain=survey(groups.map(([name,indices])=>({source:{name,material:0},...sample(high,[...indices])})),[{name:"ground_0_-1"}]);
  expect(terrain.tiles).toHaveLength(1);
  const surface=readTile(terrain.tiles[0]);
  expect(atMetre(surface,1,1)).toBe(40.5);
  expect(heightTriangles(surface).indices).toHaveLength(6);
  expect(surface.triangles.length).toBe(0);
  expect(()=>survey([],[])).toThrow();
});

test("grip follows each triangle of a split cell and cuts off-grid, including side streets",async()=>{
  const {survey}=await import("./survey");
  const parts=[
    {name:"1ROAD_ground_0_-1",faces:[0,2,1]},
    {name:"1GRAVEL_ground_0_-1",faces:[3,1,2]},
    {name:"1GRASS_ground_0_-1",faces:[4,6,5]},
    {name:"1ROAD_ground_0_-1",faces:[6,7,5]},
    {name:"1GRAVEL_ground_0_-1",faces:[7,8,5]},
  ];
  const points=[...high,[3.5,9,0],[4.5,10,1],[3.75,8,1],[4.5,8,2],[5.3,9,1]];
  const mesh=parts.map(({name,faces})=>({source:{name,material:0},...sample(points,faces)}));
  const map=survey(mesh,[{name:"ground_0_-1"}]),tile=readTile(JSON.parse(JSON.stringify(map)).tiles[0]);
  const {grip}=heightTriangles(tile);
  expect([...grip]).toEqual([1,2,0,1,2]);
  expect(atMetre(tile,1,1)).toBe(40.5);
});
test("painted names and both diagonals retain the physical layer",async()=>{
  const {survey}=await import("./survey");
  const map=survey([[0,3,1],[0,2,3]].map((faces,i)=>({
    source:{name:i ? "1ROAD_ground_0_-1_4" : "1GRAVEL_ground_0_-1_2",material:0},...sample(high,faces)
  })),[{name:"ground_0_-1"}]);
  expect([...heightTriangles(readTile(map.tiles[0])).grip]).toEqual([2,1]);
});

test("joined ground keeps its collision faces, but a deck or rail ballast stays out of the survey",async()=>{
  const {survey}=await import("./survey");
  const parts=["1ROAD_stitchcut_41","1GRAVEL_stitch_42","1ROAD_stitch_43","1GRAVEL_railcol_ballast_41"];
  const map=survey(parts.map((name,i)=>({source:{name,material:Number(i===2)},...sample(high,i===1?[3,1,2]:[0,2,1])})),
    [{name:"ground_0_-1"},{name:"deck"}]);
  expect(map.tiles).toHaveLength(1);
  expect([...heightTriangles(readTile(map.tiles[0])).grip]).toEqual([1,2]);
});
