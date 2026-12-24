import {expect,test} from "bun:test";
import {add,blank,trace} from "./layout";
import {DEFAULT_TERRAIN} from "./landscape";
import {landNet,netHeights} from "./landNet";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {terrainSampler} from "./scenery";
import {shapeTerrain,terrainSites} from "./terrain";

const plan=setLevel(add(blank(),[{x:0,y:0},{x:300,y:0},{x:600,y:0}]),2,0,30),path=trace(plan);
const road=ribbon(plan,path,profile(plan,path));

test("the net covers the land around the road and starts at the height of the road",()=>{
  const net=landNet(road,DEFAULT_TERRAIN.width)!,{grid,distance,level,cells}=net;
  expect(cells.length).toBeGreaterThan(0);
  expect(cells.length/6).toBeLessThan(12000);
  const at=(x:number,z:number)=>Math.round((x-grid.x0)/grid.step)+grid.nx*Math.round((z-grid.z0)/grid.step);
  expect(level[at(0,0)]).toBeLessThan(8);
  expect(level[at(600,0)]).toBeGreaterThan(22);
  for (const i of cells) expect(distance[i]).toBeLessThanOrEqual(DEFAULT_TERRAIN.width+2);
  expect(landNet({parts:[],length:0},120)).toBeUndefined();
});

test("the worker reads the heights of the net from the finished land, and none beside it",()=>{
  const {grid,cells,distance}=landNet(road,DEFAULT_TERRAIN.width)!,settings={...DEFAULT_TERRAIN};
  const mesh=shapeTerrain(terrainSites(road,settings.width),settings),heights=netHeights(mesh,grid),ground=terrainSampler(mesh);
  expect(heights).toHaveLength(grid.nx*grid.nz);
  expect(heights[0]).toBeNaN();
  // Under the road the sampler knows no ground.
  const beside=[...new Set(cells)].filter(i=>distance[i]>5);
  let read=0;
  for (const i of beside) if (!Number.isNaN(heights[i])) {
    const h=ground(grid.x0+i%grid.nx*grid.step,grid.z0+Math.floor(i/grid.nx)*grid.step);
    expect(heights[i]).toBeCloseTo(h!,1);
    read++;
  }
  expect(read).toBeGreaterThan(.95*beside.length);
});
