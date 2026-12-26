import {expect, test} from "bun:test";
import {add,blank,patch,trace,type Layout} from "./layout";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {DEFAULT_DESIGN} from "./fastDesign";
import {terrainSites,shapeTerrain} from "./terrain";
import {boundary,edgeField} from "./terrainField";
import {scenery,terrainSampler} from "./scenery";
import {worldModels,type ModelSizes} from "./sceneryCatalog";

const generated={form:"alpine" as const,enabled:true,width:600,relief:490,scale:900,blend:26,seed:1};
const rock={layers:[],cliff:{texture:"rock",metres:36}};
const design={world:"alpine" as const,...DEFAULT_DESIGN,roadside:false,generated};
const route=add(blank(),[{x:0,y:0},{x:350,y:0},{x:800,y:0}]);
const models:ModelSizes={};
for (const key of worldModels("alpine")) {
  models[key]={size:key.startsWith("tree/") ? [7,15,7] : [5,4,4],bottom:-2};
}

function surface(plan:Layout) {
  const path=trace(plan);
  return ribbon(plan,path,profile(plan,path));
}

test("the browser interpolates the same mountainside between three road levels as songmars",async ()=>{
  const {mountainside}=await import("./alpine");
  const levels=new Float64Array(7*9).fill(Infinity);
  for (let i=0;i<5;i++) {
    levels[(i+1)*9+1]=6*i;
    levels[(i+1)*9+7]=100-10*i;
  }
  levels[4*9+4]=levels[5*9+4]=29;
  const top=mountainside(levels,9,7);
  const expected=[12.41114052,12,21.57688502,30.61764291,39.61252644,52.9821986,66.55241042,80,79.62036088];
  expected.forEach((value,i)=>expect(top[27+i]).toBeCloseTo(value,4));
  levels.forEach((value,i)=>{ if (Number.isFinite(value)) expect(top[i]).toBe(value); });
});

test("erosion follows the fall line, leaving gentle meadows and undersampled slopes alone",async ()=>{
  const {furrows}=await import("./alpine");
  expect(furrows(30,40,.12,.08,5,21)).toEqual({cut:0,crest:0});
  expect(furrows(30,40,1,0,22,21)).toEqual({cut:0,crest:0});
  let across=0,along=0;
  for (let x=-400;x<=400;x+=20) for (let z=-400;z<=400;z+=20) {
    const here=furrows(x,z,1,0,5,21);
    expect(Math.abs(here.crest)).toBeLessThanOrEqual(1);
    expect(Math.abs(here.cut)).toBeLessThanOrEqual(.085*(120+60+30));
    along+=Math.abs(here.cut-furrows(x+5,z,1,0,5,21).cut);
    across+=Math.abs(here.cut-furrows(x,z+5,1,0,5,21).cut);
  }
  expect(across).toBeGreaterThan(along*1.6);
});

test("the Alpine massif starts beyond the open meadow and retains the banked road and pit seams",()=>{
  const road=surface(patch(route,2,{bank:8}));
  const before=structuredClone(road.parts);
  const sites=terrainSites(road,generated.width,{...design,roadside:true});
  const land=shapeTerrain(sites,generated,rock);
  expect(sites.course?.pit).toBeDefined();
  expect(road.parts).toEqual(before);
  sites.points.forEach(({x,z,h},i)=>{
    expect(land.positions.slice(3*i,3*i+3)).toEqual(Float32Array.of(x,h,z));
  });
  let low=Infinity,high=-Infinity,meadow=0,peaks=0;
  for (let i=0;i<land.distances.length;i++) {
    const h=land.positions[i*3+1],d=land.distances[i];
    if (d>=0 && d<=100) meadow=Math.max(meadow,Math.abs(h));
    if (d>450 && h>150) peaks++;
    high=Math.max(high,h);
    low=Math.min(low,h);
  }
  expect(meadow).toBeLessThan(12);
  expect(low).toBeGreaterThan(-20);
  expect(high).toBeGreaterThan(220);
  expect(peaks).toBeGreaterThan(100);
  expect(land.cliffStart).toBeLessThan(land.bedStart);
  expect(land.triangles.every(i=>i<land.distances.length)).toBe(true);
});

test("the same variation retains its ridges as a road climbs or moves above sea level",()=>{
  const climb=setLevel(setLevel(setLevel(route,0,0,0),1,0,35),2,0,80);
  const elevated={...climb,levels:climb.levels.map(k=>({...k,h:k.h+300}))};
  const sites=terrainSites(surface(climb),600,design);
  const first=shapeTerrain(sites,generated);
  const second=shapeTerrain(terrainSites(surface(elevated),600,design),generated);
  const changed=shapeTerrain(sites,{...generated,seed:2});
  expect(shapeTerrain(sites,generated).positions).toEqual(first.positions);
  expect(first.positions.length).toBe(second.positions.length);
  let error=0,different=0;
  for (let i=0;i<first.distances.length;i++) {
    const j=i*3+1;
    error=Math.max(error,Math.abs(second.positions[j]-first.positions[j]-300));
    if (Math.abs(changed.positions[j]-first.positions[j])>25) different++;
  }
  expect(error).toBeLessThan(.005);
  expect(different).toBeGreaterThan(100);
  const at=terrainSampler(first);
  expect(at(730,18)!-at(70,18)!).toBeGreaterThan(55);
});

test("Alpine forests follow the visible forest floor and farms and herds stay on gentle meadows",()=>{
  const sites=terrainSites(surface(route),generated.width,design);
  const land=shapeTerrain(sites,generated,rock);
  const all=scenery(sites,land,design,models);
  const trees=all.filter(p=>p.key.startsWith("tree/"));
  const farms=all.filter(p=>p.key==="alpine_farmhouse");
  const cows=all.filter(p=>p.key.startsWith("alpine_cow"));
  expect(trees.length).toBeGreaterThan(500);
  expect(trees.every(p=>sites.nearest(p.x,p.z).d>=34)).toBe(true);
  expect(farms.length).toBeGreaterThan(1);
  expect(cows.length).toBeGreaterThan(5);
  const sample=terrainSampler(land);
  const soil={meadow:0,forest:0,slope:0};
  let woodland=0;
  for (const p of trees) {
    expect(sample(p.x,p.z,soil)!).toBeCloseTo(p.h,4);
    expect(soil.meadow+soil.forest).toBeGreaterThan(.6);
    expect(soil.slope).toBeLessThan(1);
    if (soil.forest>.5) woodland++;
  }
  expect(woodland).toBeGreaterThan(trees.length*.8);
  for (const p of farms) {
    const {d}=sites.nearest(p.x,p.z);
    expect(d).toBeGreaterThanOrEqual(46);
    expect(d).toBeLessThanOrEqual(95);
    expect(farms.every(q=>p===q || Math.hypot(p.x-q.x,p.z-q.z)>=420)).toBe(true);
    sample(p.x,p.z,soil);
    expect(soil.meadow).toBeGreaterThan(.6);
  }
  for (const p of cows) {
    expect(sites.nearest(p.x,p.z).d).toBeGreaterThan(41);
    expect(sample(p.x,p.z,soil)!).toBeCloseTo(p.h,4);
    expect(soil.slope).toBeLessThanOrEqual(.29);
    expect(soil.meadow).toBeGreaterThan(.6);
  }
  expect(scenery(sites,land,{...design,hidden:["vegetation"]},models)).toEqual(all.filter(p=>p.layer!=="vegetation"));
  const sparse=scenery(sites,land,design,models,70);
  expect(sparse.length).toBeLessThanOrEqual(70);
  expect(sparse.some(p=>p.layer==="buildings")).toBe(true);
  expect(sparse.some(p=>p.key.startsWith("tree/") && p.z<0)).toBe(true);
  expect(sparse.some(p=>p.key.startsWith("tree/") && p.z>0)).toBe(true);
});

test("the forest reuses road segments without changing its places or their order",()=>{
  const sites=terrainSites(surface(route),generated.width,design);
  const land=shapeTerrain(sites,generated,rock);
  let reads=0;
  const edges=boundary(sites.points).edges.map(e=>({...e,get length2(){reads++;return e.length2;}}));
  const nearest=edgeField(edges);
  const fast=scenery({...sites,nearest},land,design,models);
  const indexed=reads;
  reads=0;
  const plain=scenery({...sites,nearest:(x,z)=>nearest(x,z)},land,design,models);
  expect(fast).toEqual(plain);
  expect(indexed).toBeLessThan(reads/2);
});
