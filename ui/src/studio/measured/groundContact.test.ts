import {expect,test} from "bun:test";
import {edgeField,link} from "../terrainField";
import {measuredGround} from "./ground";
import {encodeTile} from "./map";

const empty={coords:[],edgeHeight:[],distances:[],indices:[],bed:0};

/** A cliff crosses a road at x=1,z=1. Each of its two banks owns its own height. */
function cliff(raise=0,wall=false) {
  const tile=encodeTile({x:0,z:0,step:1,across:0,down:0,values:new Float32Array(),faces:new Uint8Array(),
    edges:Float32Array.of(0,10,1, 2,10,1, 2,14,1, 2,10,-1, 2,14,3),
    triangles:Uint32Array.from(wall ? [0,1,2] : [0,1,3, 0,4,2])});
  const p=(z:number,h:number)=>({x:1,z,h:h+raise});
  const edges=[link(p(-2,10),p(1,10)),link(p(1,12),p(4,12))];
  const {coords,edgeHeight,triangles}=measuredGround({tiles:[tile]},empty,edges,edgeField(edges));
  const points=Array.from(triangles,i=>({x:coords[2*i],z:coords[2*i+1],h:edgeHeight[i]}));
  const join=points.filter(p=>p.x===1 && p.z===1).map(p=>p.h);
  return {points,join:[...new Set(join)].sort((a,b)=>a-b)};
}

test("the two banks of a step share a plan position but each meets its own pavement edge",()=>{
  expect(cliff().join).toEqual([10,12]);
  expect(cliff(7).join).toEqual([17,19]);
});

test("the vertical face of a step splits at the same pair of contacts",()=>{
  const {points,join}=cliff(0,true);
  expect(join).toEqual([10,12]);
  expect(points.every(p=>p.x>=1)).toBe(true);
  expect(points).toHaveLength(6);
});

test("the road rim can coincide with the ends of an upright wall without flattening it",()=>{
  const tile=encodeTile({x:0,z:0,step:1,across:0,down:0,values:new Float32Array(),faces:new Uint8Array(),
    edges:Float32Array.of(1,10,1, 1,12,1, 2,10,1),triangles:Uint32Array.of(0,1,2)});
  const edges=[link({x:1,z:0,h:10},{x:1,z:1,h:10}),link({x:1,z:1,h:12},{x:1,z:2,h:12})];
  const {edgeHeight}=measuredGround({tiles:[tile]},empty,edges,edgeField(edges));
  expect(Array.from(edgeHeight)).toEqual([10,12,10]);
});
