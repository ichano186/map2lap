import {expect, test} from "bun:test";
import {courseSurface} from "../courseSurface";
import {add, blank, trace} from "../layout";
import {DEFAULT_TERRAIN} from "../landscape";
import type {Kit} from "../model";
import {profile} from "../profile";
import {terrainSampler} from "../scenery";
import {shapeTerrain, terrainSites} from "../terrain";
import {sitesOf} from "./generated";
import {placeObjects, standings} from "./place";

const plan=add(blank(),[{x:0,y:0},{x:120,y:0}]),line=trace(plan);
const sites=terrainSites(courseSurface(plan,line,profile(plan,line)),DEFAULT_TERRAIN.width);
const mesh=shapeTerrain(sites,DEFAULT_TERRAIN);

test("one model lookup per kind still checks every foot, retaining individual poses and blocked sites",()=>{
  const id="tree/oak";
  const model:Kit["models"][string]={size:[4,7,4],bottom:0,parts:[],tree:{name:"oak",width:1}};
  let reads=0;
  const bank={get [id]() {reads++;return model;}};
  const items=Array.from({length:200},(_,i)=>({key:id,ref:id,x:i%100+10,z:i-10,h:i/10,yaw:i/40,scale:1+i/200}));
  const all=sitesOf(items);
  const seen=standings(items,all,sites,mesh,bank);
  expect(reads).toBeLessThan(10);
  const {poses,hidden}=placeObjects({models:[{id,name:id}],rows:items.map(({x,z,yaw,scale},i)=>[i+1,0,x,z,yaw*180/Math.PI,0,scale])},sites,mesh,{[id]:model});
  expect(hidden).toContain(1);
  expect(hidden).toContain(0);
  expect(seen).toEqual(items.map(({x,z,h,yaw,scale},i)=>({id,loose:!hidden[i],pose:{x,y:z,turn:yaw*180/Math.PI,scale,raise:h-poses[i*5+1]}})));
});

test("distant peaks leave local foot queries small and overlapping faces in authored order",()=>{
  const v:number[]=[],t:number[]=[];
  for (let x=0;x<32;x++) for (let z=0;z<32;z++) {
    const n=v.length/3,h=x+z/8;
    v.push(x,h,z,x+1,h,z,x,h,z+1,x+1,h,z+1);
    t.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  // An overlapping face, then a road bed across two cells. A far corner drives the size of the broad index.
  const n=v.length/3;
  v.push(0,83,0,32,83,0,0,83,32, 0,7,10,32,7,10,0,7,14, 20000,0,20000);
  t.push(n,n+1,n+2,n+3,n+4,n+5);
  const distances=new Float32Array(v.length/3);
  distances[n+3]=-1;
  let reads=0;
  const triangles=new Proxy(new Uint32Array(t),{get:(a,k)=>{reads++;return Reflect.get(a,k);}});
  const ground=terrainSampler({...mesh,positions:new Float32Array(v),distances,triangles,verges:[]});
  for(let i=0;i<20;i++) expect(ground(6.5,4)).toBe(83);
  reads=0;
  expect(ground(6.5,4)).toBe(83);
  expect(reads).toBeLessThan(t.length/4);
  expect(ground(15,11)).toBeNull();
  expect(ground(26.75,29.5)).toBe(26+29/8);
  expect(ground(35,0)).toBeNull();
});
