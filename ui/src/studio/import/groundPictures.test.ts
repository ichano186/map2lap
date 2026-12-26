import {expect,test} from "bun:test";
import {roadFootprint} from "./footprint";
import {pictureChanges,projection} from "./groundPictures";
import type {RoadSegment} from "./roads";
import {survey} from "./survey";

const main:RoadSegment={a:{x:40,y:0},b:{x:40,y:256},half:8,main:true,level:undefined,id:"through"};
const side:RoadSegment={a:{x:40,y:88},b:{x:256,y:88},half:6,main:false,level:undefined,id:"side"};
const mask=roadFootprint([main,side]);

function header(dx10=false) {
  const view=new DataView(new ArrayBuffer(148));
  for (const [k,v] of [[0,0x20534444],[12,512],[16,512],[28,3],[84,dx10 ? 0x30315844 : 0x31545844],[128,98]]) view.setUint32(k,v,true);
  return view;
}

for (const bc7 of [false,true]) test("the picture changes only in the main street, preserving the junction and all mip levels "+bc7,()=>{
  const offsets=pictureChanges(header(bc7),[1/256,1/256,0,0],0,0,mask);
  const size=bc7 ? 16 : 8, start=bc7 ? 148 : 128;
  const moves=new Map<number,number>();
  for (let k=0;k<offsets.length;k+=3) {
    expect(offsets[k+2]).toBe(size);
    moves.set(offsets[k],offsets[k+1]);
  }
  for (let level=0,base=start;level<3;level++) {
    const across=128>>level,metres=256/across;
    const at=(x:number,z:number)=>base+size*(Math.floor(x/metres)+Math.floor(z/metres)*across);
    expect(moves.has(at(40,40))).toBe(true);
    expect(moves.has(at(40,88))).toBe(false);
    expect(moves.has(at(90,40))).toBe(false);
    const bank=(moves.get(at(40,40))!-base)/size%across*metres;
    expect(bank<32 || bank>=48).toBe(true);
    base+=across*across*size;
  }
});

test("world texture phase wraps on both sides of zero and the distant map keeps its UV orientation",()=>{
  const scale=31/32/256;
  const uv=projection(new Float32Array(),31/32);
  expect(uv).toEqual([scale,scale,0,0]);
  const vertices=Float32Array.from([[-8192,4096,0,0],[-8128,4096,.0312,0],[-6144,2048,1,-1]]
    .flatMap(([x,z,u,v])=>[x,0,z,0,1,0,u,v,1,0,0]));
  const [a,b,c,d]=projection(vertices);
  expect(-8192*a+c).toBeCloseTo(0,5);
  expect(4096*b+d).toBeCloseTo(0,5);
  expect(-6144*a+c).toBeCloseTo(1,5);
  expect(2048*b+d).toBeCloseTo(-1,5);
  const offset=pictureChanges(header(),uv,0,0,mask);
  const line=pictureChanges(header(),uv,-256,0,roadFootprint([{...main,a:{x:-216,y:0},b:{x:-216,y:256}}]));
  expect(line.length).toBeGreaterThan(0);
  expect(line[0]-offset[0]).toBe(4*8);
});

test("the project remembers the same photo for all tyre materials, with distant tiles in survey order",()=>{
  const vertices=Float32Array.from([[0,0],[0,2],[2,0]].flatMap(([x,z])=>[x,1,z,0,1,0,x,z,1,0,0]));
  const mesh=(name:string,material:number)=>({source:{name,material},vertices,indices:Uint16Array.of(0,1,2)});
  const pages:number[]=[];
  survey([mesh("1GRASS_ground_0_-1",0),mesh("1GRASS_ground_far_1",1),mesh("1ROAD_ground_0_-1",0)],
    [{name:"ground_0_-1"},{name:"distant"}],undefined,pages);
  expect(pages).toEqual([1,0]);
});
