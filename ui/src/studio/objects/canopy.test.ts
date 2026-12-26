import {expect,test} from "bun:test";
import {zlibSync} from "fflate";
import {guardPlants} from "./canopy";
import type {Placement} from "../scenery";
import type {TerrainSites} from "../terrain";
import {sitesOf,clearOf} from "./generated";
import type {Kit,Part} from "../model";

function tree(points:number[],leaves=false) {
  const part:Part={position:Float32Array.from(points),indices:Uint32Array.of(0,1,2),
    normal:new Float32Array(9),uv:Float32Array.of(.1,.2,.9,.2,.9,.8),
    material:leaves ? {name:"Crown",cutout:true,texture:"leaf"} : {name:"Wood"}};
  return {size:[16,12,16] as [number,number,number],bottom:0,parts:[],ready:[part]};
}
const plant=(x:number,h:number,z:number,key="fir"):Placement=>({x,h,z,scale:1,yaw:0,layer:"vegetation",key});
const strip=(h:number)=>[0,25].flatMap(x=>[{x,z:-4,h},{x,z:4,h}]);
const road={points:strip(7),clear:[6],tunnel:[false],lanes:[]};

test("a trunk inside a tunnel is hidden, a tree above the tube and one below a high bridge remain",()=>{
  const models={fir:tree([.3,11,0,0,0,0,.3,0,0])};
  const items=[plant(4,6.8,0),plant(8,14,0),plant(12,-6,0),plant(16,-3,0),plant(20,7,5)];
  guardPlants(items,{...road,tunnel:[true]},models);
  expect(items.map(p=>!!p.hidden)).toEqual([true,false,false,true,false]);
  const bridge=[plant(5,-6,0),plant(8,-3,0),plant(16,7,5)];
  guardPlants(bridge,road,models);
  expect(bridge.map(p=>!!p.hidden)).toEqual([false,true,false]);
});

test("one visible low branch can obstruct a banked road while bare corners and high crowns clear it",()=>{
  const models={fir:tree([-5,5,0,-5,5.2,.3,-5,5,.3])};
  const items=[plant(3,7,6),{...plant(8,7,6),yaw:-Math.PI/2},plant(16,7,-6)];
  const test=(s:Pick<TerrainSites,"points"|"lanes"|"tunnel"|"clear">)=>{
    const row=items.map(p=>({...p}));
    guardPlants(row,s,models);
    return row.map(p=>!!p.hidden);
  };
  expect(test(road)).toEqual([false,false,false]);
  expect(test({...road,tunnel:[true]})).toEqual([false,true,false]);
  expect(test({...road,points:strip(7).map(p=>({...p,h:p.h+p.z}))})).toEqual([false,true,false]);
});

test("only the clipped portion of a leaf card counts, including opaque leaves between clear corners",()=>{
  const models={fir:tree([0,2,0,0,2,-4,1,3,-4],true)};
  const shows=(bits?:number)=>{
    const p=plant(8,7,6);
    const masks=bits===undefined ? undefined : {leaf:{width:8,height:1,data:Buffer.from(zlibSync(Uint8Array.of(bits))).toString("base64")}};
    guardPlants([p],road,models,masks);
    return !p.hidden;
  };
  // Only the second half of the card is over the lane. Old kits have no leaf masks.
  expect(shows()).toBe(true);
  expect(shows(0b00001111)).toBe(true);
  expect(shows(0b00100000)).toBe(false);
  expect(shows(0)).toBe(true);
});

test("a crown and its trunk remain one site, without deleting a neighbour or changing identifiers",()=>{
  const bank:Kit["models"]={fir:tree([0,4,-3,.5,4,-3,0,4.2,-3]),trunk:tree([0,1,0,.1,1,0,0,3,0])};
  const items=[plant(5,7,6),plant(5,7,6,"trunk"),plant(10,7,6,"trunk")];
  const before=sitesOf(items);
  guardPlants(items,road,bank);
  expect(sitesOf(items)).toEqual(before);
  expect(clearOf(items,before,{},bank)).toEqual([items[2]]);
});

test("the pit lane under another road stays open, including its access tunnel",()=>{
  const models={fir:tree([.3,1,0,0,0,0,.3,0,0])};
  const items=[plant(4,-3,0),plant(8,2,0),plant(12,5,0),plant(16,8,0)];
  const lane={own:strip(-3),clear:[6],tunnel:[true]} as TerrainSites["lanes"][number];
  guardPlants(items,{...road,lanes:[lane]},models);
  expect(items.map(p=>!!p.hidden)).toEqual([true,true,false,true]);
});

test("a tree touching only the boundary stays and a malformed mask cannot silently cover the road",()=>{
  const models={fir:tree([0,2,-2,.2,2,-2,.2,3,-2])};
  const items=[plant(4,7,6),plant(8,7,5.9)];
  guardPlants(items,road,models);
  expect(items.map(p=>!!p.hidden)).toEqual([false,true]);
  const leaves=tree([0,2,0,0,2,-4,1,3,-4],true);
  const leaf={width:9,height:1,data:Buffer.from(zlibSync(Uint8Array.of(0))).toString("base64")};
  expect(()=>guardPlants([plant(8,7,6)],road,{fir:leaves},{leaf})).toThrow("Invalid Studio leaf mask");
});

test("the distance filter keeps offset crowns and trunks underneath the middle of a wide deck",()=>{
  const models={fir:{...tree([0,2,-7,.2,2,-7,.2,3,-7]),size:[.2,1,.1] as [number,number,number],middle:[.1,2.5,-7] as [number,number,number]}};
  const items=[plant(10,7,9),plant(14,7,12)];
  guardPlants(items,road,models);
  expect(items.map(p=>!!p.hidden)).toEqual([true,false]);
  const trunk=tree([0,2,0,.2,2,0,.2,3,0]);
  const centre=[plant(10,6,0)];
  guardPlants(centre,{...road,points:strip(7).map(p=>({...p,z:p.z*6}))},{fir:{...trunk,size:[.2,1,.1]}});
  expect(centre[0].hidden).toBe(true);
});
