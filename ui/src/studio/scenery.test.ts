import {expect, test} from "bun:test";
import {designKey, SONG_DESIGNS} from "../musicSettings";
import {DEFAULT_DESIGN, type FastDesign} from "./fastDesign";
import {add, blank, patch, trace, type Layout} from "./layout";
import {DEFAULT_TERRAIN, type TerrainSettings} from "./landscape";
import {setLevel, profile} from "./profile";
import {ribbon} from "./road";
import {terrainSites, shapeTerrain} from "./terrain";
import {previewCapacity, scenery, terrainSampler} from "./scenery";
import {SCENERY, worldModels, type ModelBank} from "./sceneryCatalog";

const route=add(blank(),[{x:0,y:0},{x:120,y:0},{x:255,y:0}]);
const flat:TerrainSettings={...DEFAULT_TERRAIN,width:65,form:"flat"};
const alpine:FastDesign={...DEFAULT_DESIGN,world:"alpine"};

// Small regular stand-ins let these tests exercise geometry without packaging the GLBs.
const bank:ModelBank={};
for (const name of SONG_DESIGNS) for (const key of worldModels(designKey(name))) {
  bank[key]={size:key.startsWith("streets:") ? [4,1,.4] : [5,8,4],bottom:-2,data:"AAAAAAAAAAAAAAAA"};
}

function build(plan:Layout,settings:TerrainSettings) {
  const path=trace(plan);
  const road=ribbon(plan,path,profile(plan,path));
  const sites=terrainSites(road,settings.width);
  const mesh=shapeTerrain(sites,settings);
  const generate=(design:FastDesign)=>scenery(sites,mesh,design,bank);
  return {sites,mesh,generate};
}

test("all song designs generate repeatable scenery with bounded costs, without touching the land",()=>{
  const {mesh,generate}=build(route,flat);
  const before=mesh.positions.slice();
  for (const label of SONG_DESIGNS) {
    const world=designKey(label);
    const chosen={...alpine,world};
    const items=generate(chosen);
    expect(items.length).toBeGreaterThan(10);
    expect(new Set(items.map(item=>item.key)).size).toBeGreaterThan(2);
    expect(items.every(i=>i.key in bank && Number.isFinite(i.x+i.h+i.z+i.scale+i.yaw))).toBe(true);
    expect(items).toEqual(generate(chosen));
    expect(items).not.toEqual(generate({...chosen,seed:42}));
    expect(generate({...chosen,density:0,roadside:false})).toHaveLength(0);
  }
  expect(mesh.positions).toEqual(before);
});

test("roadside modules follow the two separately banked pavement edges and clear the open ends",()=>{
  const plan=setLevel(patch(route,1,{bank:12,width:16}),1,0,20);
  const {sites,generate}=build(plan,flat);
  const items=generate({...alpine,density:0});
  const rails=items.filter(i=>i.key===SCENERY.alpine.rail);
  expect(rails.length).toBeGreaterThan(15);
  expect(rails.some(i=>i.tilt && Math.abs(i.tilt)>.08)).toBe(true);
  for (const item of rails) {
    const {d,h}=sites.nearest(item.x,item.z);
    expect(item.x).toBeGreaterThan(0);
    expect(item.x).toBeLessThan(255);
    expect(d).toBeGreaterThan(.45);
    expect(Math.abs(item.h-h)).toBeLessThan(.25);
  }
  expect(generate({...alpine,roadside:false}).some(item=>item.key===SCENERY.alpine.rail)).toBe(false);
});

test("trees stand on the rendered triangles and move vertically with the relief",()=>{
  const {sites,mesh,generate}=build(route,DEFAULT_TERRAIN);
  const trees=generate(alpine).filter(p=>p.key.startsWith("tree/"));
  expect(trees.length).toBeGreaterThan(10);
  const ground=terrainSampler(mesh);
  const changed=terrainSampler(shapeTerrain(sites,{...DEFAULT_TERRAIN,relief:0}));
  expect(trees.some(p=>Math.abs(p.h-changed(p.x,p.z)!)>2)).toBe(true);
  for (const item of trees) {
    expect(item.h).toBeCloseTo(ground(item.x,item.z)!,4);
    if (item.x>=0 && item.x<=255) expect(Math.abs(item.z)).toBeGreaterThan(5);
  }
  expect(ground(125,0)).toBeNull();
  expect(ground(0,2000)).toBeNull();
});

test("crossing road beds and tight returns stay empty even when another edge is closer",()=>{
  const plan=add(blank(),[{x:-100,y:-100},{x:100,y:100},{x:100,y:-100},{x:-100,y:100}]);
  for (const p of plan.nodes) p.curve={kind:"line"};
  const {sites,mesh,generate}=build(plan,flat);
  const ground=terrainSampler(mesh);
  expect(ground(0,0)).toBeNull();
  const items=generate({...alpine,world:"favelas",roadside:false,density:200});
  expect(items.length).toBeGreaterThan(12);
  for (const {x,z,scale} of items) {
    expect(ground(x,z)).not.toBeNull();
    expect(sites.nearest(x,z).d).toBeGreaterThan(2.5*scale);
  }
});

test("a hilly City finds sites for tower blocks, with a plinth under each sloping base",()=>{
  const {sites,mesh}=build(route,DEFAULT_TERRAIN);
  const towers={...bank};
  for (const key of worldModels("city")) {
    if (key.startsWith("towers")) towers[key]={...bank[key],size:[29,68,18],bottom:0};
  }
  const items=scenery(sites,mesh,{...alpine,world:"city"},towers).filter(p=>p.key.startsWith("towers"));
  expect(items.length).toBeGreaterThan(2);
  for (const item of items) {
    expect(item.foundation).toBeGreaterThan(0);
    expect(item.foundation!).toBeLessThan(9);
    expect(sites.nearest(item.x,item.z).d).toBeGreaterThan(17*item.scale);
  }
});

test("a long stage can keep over 70,000 trees alongside farms and roadside equipment",()=>{
  const {sites,mesh}=build(add(blank(),[{x:0,y:0},{x:40000,y:0}]),{...flat,width:500});
  const items=scenery(sites,mesh,alpine,bank);
  for (const layer of SCENERY.alpine.layers) {
    const placed=items.filter(p=>layer.keys.includes(p.key));
    expect(placed.length).toBeGreaterThan(0);
  }
  const trees=items.filter(p=>p.key.startsWith("tree/"));
  expect(trees.length).toBeGreaterThan(70000);
  expect(trees.some(p=>p.x<10000)).toBe(true);
  expect(trees.some(p=>p.x>30000)).toBe(true);
});

test("the shared 3D memory limit reserves the road and terrain before distributing space across layers",()=>{
  const {mesh,sites}=build(route,flat);
  const low=previewCapacity(1,sites,mesh),high=previewCapacity(8,sites,mesh);
  expect(high).toBeGreaterThan(low);
  expect(low).toBeGreaterThan(70000);
  const sparse=scenery(sites,mesh,alpine,bank,120);
  expect(sparse.length).toBeLessThanOrEqual(120);
  expect(sparse.some(i=>i.key.startsWith("tree/"))).toBe(true);
  expect(sparse.some(i=>i.key===SCENERY.alpine.rail)).toBe(true);
});
