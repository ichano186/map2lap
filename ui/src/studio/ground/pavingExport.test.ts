import {expect,test} from "bun:test";
import type {Kit,Part} from "../model";
import {add,blank} from "../layout";
import {setGeneration} from "../landscape";
import {encodeTile} from "../measured/map";
import {trackScene} from "../export/scene";
import {physicalGround} from "../export/grip";
import {worldModels} from "../sceneryCatalog";
import {encodePaving,pavingPixels} from "./pavingMask";
import {paintedLand,bakePiece} from "./pieces";
import type {GroundStroke} from "./strokes";
import {bakeAll} from "./bake";
import {unzlibSync} from "fflate";

const top:Part={position:Float32Array.of(0,0,0, 0,0,20, 20,0,20, 20,0,0),indices:Uint32Array.of(0,1,2,0,2,3),
  normal:new Float32Array(12),uv:new Float32Array(8),grip:Uint8Array.of(1,2),material:{name:"Landscape"}};
const bounds={x0:0,z0:0,x1:20,z1:20},tile={texture:"asphalt",metres:4,normal:"asphalt_nm"};
const pixels=new Uint8Array(512*512);
for (let row=0;row<512;row++) pixels.fill(255,row*512+13,row*512+24);
const paving=[encodePaving(0,0,512,pixels)!],soil="a".repeat(64),paints={[soil]:{colour:new Blob(),repeat:[4,4] as [number,number]}};

test("the AC mask samples actual area at a street edge, including pixels on either side",()=>{
  const mask=pavingPixels(paving,{x:6.25,z:5,dx:.5,dz:.5,w:13,h:1});
  expect(Array.from(mask!)).toEqual([.5,1,1,1,1,1,1,1,1,1,1,.5,0]);
});

test("three of the four terrain scans next to a paved road keep its edge at half coverage",()=>{
  const mask=new Uint8Array(4*40*40).fill(64);
  const grid={x0:.125,z0:0,dx:.5,dz:.5,w:40,h:40};
  const piece={indices:top.indices,left:0,top:0,cols:40,rows:40,width:20,height:20,slots:[0,1,2,4],dropped:true};
  const baked=bakePiece(piece,[],["@paving"],grid,null,mask,undefined,paving);
  // The pixel from 6.375 to 6.625 m straddles the boundary at 6.5 m.
  expect(baked.mask[4*25+3]).toBe(128);
});

function frame(strokes?:GroundStroke[]) {
  const paint=paintedLand(top,strokes,bounds,paints,[],{paving,tile})!;
  expect(paint).toBeDefined();
  expect(paint.whole).toBe(top);
  expect(paint.pieces).toHaveLength(1);
  expect(paint.parts[1].grip).toEqual(top.grip!);
  const piece=paint.pieces[0],tiles=paint.parts[1].material.layers!.tiles;
  const street=tiles.findIndex(t=>t.texture==="asphalt");
  expect(street).toBeGreaterThanOrEqual(0);
  expect(tiles[street].normal).toBe("asphalt_nm");
  const baked=bakePiece(piece,paint.strokes,paint.palette,paint.grid,null,null,undefined,paint.paving);
  const share=(x:number,z:number)=>baked.mask[4*(Math.floor(x*4)+Math.floor(z*4)*baked.w)+street];
  return {paint,street,share,baked};
}

test("without photos, normal ground paint carries the road with the original grip on each face",async()=>{
  const {paint,share,baked}=frame();
  expect(share(6.375,5)).toBe(0);
  expect(share(6.625,5)).toBe(255);
  expect(share(11.875,5)).toBe(255);
  expect(share(12.125,5)).toBe(0);
  expect(share(8,15)).toBe(255);
  const [images]=await bakeAll(paint.pieces,{...paint,pixels:null,mask:null},()=>{});
  const n=new DataView(images.mask.buffer).getUint32(33);
  const raw=unzlibSync(images.mask.subarray(41,41+n));
  for (let j=0;j<baked.h;j++) {
    const k=j*(baked.w*4+1)+1;
    expect(raw.subarray(k,k+baked.w*4)).toEqual(baked.mask.subarray(j*baked.w*4,(j+1)*baked.w*4));
  }
});

test("painting hides the underlying street, and the eraser reveals it again",()=>{
  const ink:GroundStroke={texture:soil,size:3,strength:1,soft:0,path:[[8,10]]};
  expect(frame([ink]).share(8,10)).toBe(0);
  expect(frame([ink,{...ink,texture:null}]).share(8,10)).toBe(255);
  expect(frame([ink]).share(8,15)).toBe(255);
});

test("the AC export uses visible edges for Keep and Remove, wheel contacts stay independent and Generate drops both",()=>{
  const map=encodeTile({x:0,z:10,across:8,down:4,step:2,values:new Float32Array(45),
    faces:new Uint8Array(32).fill(3+16+128),edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=add({...blank(),width:4,heightMap:{tiles:[map],paving},looks:{gate:"none",pit:"none",noStand:true}},[{x:-60,y:0},{x:60,y:0}]);
  const kit:Kit={models:{},sheets:{},surfaces:{asphalt:{texture:"asphalt",metres:4,across:2,normal:"asphalt_nm"}}};
  for (const id of worldModels("alpine")) kit.models[id]={size:[4,3,2],bottom:0,parts:[]};
  const design={world:"alpine" as const,seed:1,density:0,roadside:false};
  for (const fastDesign of [setGeneration(design,false),undefined]) {
    const scene=trackScene({...plan,fastDesign},kit,8);
    expect(scene.painted?.paving).toBe(paving);
    const groups=physicalGround(scene.meshes[1]);
    for (const name of ["1ROAD_ground_studio","1GRAVEL_ground_studio"]) {
      const parts=groups.find(g=>g.name===name)!.parts;
      expect(parts.reduce((n,p)=>n+p.indices.length,0)).toBe(96);
      expect(parts.some(p=>p.material.layers?.tiles.some(t=>t.texture==="asphalt" && t.metres===2 && t.along===4))).toBe(true);
    }
    expect(scene.meshes[1].parts.some(p=>p.material.texture==="asphalt")).toBe(false);
  }
  const empty=trackScene({...plan,heightMap:{tiles:[map],paving:[]}},kit,8);
  expect(empty.painted).toBeUndefined();
  expect(empty.meshes[1].parts.some(p=>p.material.texture==="asphalt")).toBe(false);
  expect(trackScene({...plan,fastDesign:setGeneration(design,true)},kit,8).painted).toBeUndefined();
});
