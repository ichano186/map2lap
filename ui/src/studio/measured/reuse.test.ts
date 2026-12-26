import {expect, test} from "bun:test";
import {footprint} from "../footprint";
import {freshTile, type Relief} from "../sculpt/relief";
import {boundary, distanceTo, edgeField, joinedField, paintedField, type Field} from "../terrainField";
import {measuredGround} from "./ground";
import {encodeTile, type HeightMap} from "./map";

function tile(x:number,z=0) {
  const across=8,down=8;
  return encodeTile({x,z,across,down,step:2,values:Float32Array.from({length:81},(_,i)=>i/30),
    faces:Uint8Array.from({length:64},(_,i)=>3|i%3<<4|(i+1)%3<<6),
    edges:new Float32Array(),triangles:new Uint32Array()});
}
const drawing=()=>({tiles:[tile(0),tile(16),tile(32),tile(256),tile(272),tile(0,128)]});
const bed={bed:1,coords:[0,0,1,1,2,2],edgeHeight:[3,4,5],distances:[0,-1,-1],indices:[0,1,2]};

test("the distance pass over a hillside reuses road segments between samples",()=>{
  const points=Array.from({length:513},(_,i)=>i/2-128).flatMap(x=>[3,9].map(z=>({x,z:z+x,h:2})));
  let visits=0;
  const edges=boundary(points).edges.map(e=>({...e,get length2(){visits++;return e.length2;}}));
  const field=edgeField(edges),tiles=[tile(-8,-180),tile(8,-180)];
  const fast=measuredGround({tiles},bed,edges,field);
  const first=visits;
  visits=0;
  const plain=measuredGround({tiles},bed,edges,(x,z)=>field(x,z));
  expect(fast).toEqual(plain);
  expect(first).toBeLessThan(visits/2);
});

test("inside bends, caps, pit ways and negative coordinates match single-point queries",()=>{
  const points=Array.from({length:81},(_,i)=>i*Math.PI/80).flatMap(t=>[12,18].map(r=>({
    x:r*Math.cos(t)-4,z:6-r*Math.sin(t),h:t})));
  const road=boundary(points).edges,way=boundary([-40,28].flatMap(x=>[-1,2].map(z=>({x,z,h:3})))).edges;
  const tiles=[tile(-24,-16),tile(-8,-16),tile(8,-16),tile(-24),tile(-8),tile(8)];
  for (const pit of [false,true]) {
    const edges=pit ? road.concat(way) : road;
    const nearest=joinedField(edgeField(road),pit ? [edgeField(way)] : []);
    const distance=distanceTo(nearest);
    for (const {x,z} of points) {
      // Jump between far corners, the exact kerb and either side of the bend.
      for (const d of [-2100,0,.001,2100,-.001]) expect(distance(x+d,z)).toBe(nearest(x+d,z).d);
    }
    const actual=measuredGround({tiles},bed,edges,nearest);
    expect(actual).toEqual(measuredGround({tiles},bed,edges,(x,z)=>nearest(x,z)));
  }
});

function draw(map:HeightMap,delta=0,sculpt?:Relief,width?:number,plate=bed) {
  const points=[-10,15,20,245,295].flatMap(x=>[3,9].map(z=>({x,z:z+(x===15 ? delta : 0),h:2})));
  const {edges}=boundary(points),field=edgeField(edges),visited=new Set<number>();
  const nearest:Field=(x,z,...rest)=>{
    visited.add(Math.floor(x/16));
    return field(x,z,...rest);
  };
  const mesh=measuredGround(map,plate,edges,nearest,sculpt,width===undefined ? undefined : footprint(points,width));
  return {mesh,visited};
}

test("a one millimetre road edit and Undo only recut nearby survey tiles, including shared vertices",()=>{
  const map=drawing(),a=draw(map),b=draw(map,.001),back=draw(map);
  expect(a.visited.has(16)).toBe(true);
  expect(b.visited.has(0)).toBe(true);
  expect(b.visited.has(16)).toBe(false);
  expect(back.visited.has(16)).toBe(false);
  expect(b.mesh).toEqual(draw(drawing(),.001).mesh);
  expect(back.mesh).toEqual(a.mesh);
  expect(b.mesh.coords).not.toEqual(a.mesh.coords);
});

test("unchanged land between two cuts and standalone outlying faces stay local",()=>{
  const extra=encodeTile({x:0,z:0,across:0,down:0,step:1,values:new Float32Array(),faces:new Uint8Array(),
    edges:new Float32Array([512,7,5, 514,8,7, 514,7,5]),triangles:new Uint32Array([0,1,2])});
  const tiles=[tile(0),tile(256),tile(768),extra],map={tiles};
  function run(ground:HeightMap,delta:number) {
    const points=[-24,0,24,252,268,512,744,768,792].flatMap(x=>[3,9].map(z=>({x,z:z+([0,768].includes(x) ? delta : 0),h:2})));
    const {edges}=boundary(points),field=edgeField(edges),visited=new Set<number>();
    const nearest:Field=(x,z,...rest)=>{
      visited.add(Math.floor(x/16));
      return field(x,z,...rest);
    };
    const mesh=measuredGround(ground,bed,edges,nearest);
    return {mesh,visited};
  }
  run(map,0);
  const edited=run(map,.001);
  expect(edited.mesh).toEqual(run({tiles},.001).mesh);
  expect(edited.visited.has(0)).toBe(true);
  expect(edited.visited.has(48)).toBe(true);
  expect(edited.visited.has(16)).toBe(false);
  expect(edited.visited.has(32)).toBe(false);
});

test("only the first brush stroke in a square needs its subdivision and readjusted indices",()=>{
  const map=drawing(),before=draw(map);
  const tile=freshTile(),sculpt={tiles:{"0,0":tile}};
  const painted=draw(map,0,sculpt);
  expect(painted.mesh.triangles.length).toBeGreaterThan(before.mesh.triangles.length);
  expect(painted.visited.has(16)).toBe(false);
  expect(painted.mesh).toEqual(draw(drawing(),0,sculpt).mesh);
  const next=freshTile(); next.w[0]=255; next.d[0]=42;
  const repeated=draw(map,0,{tiles:{"0,0":next}});
  expect(repeated.mesh.triangles).toBe(painted.mesh.triangles);
  expect(repeated.visited.size).toBe(0);
  expect(draw(map).mesh).toEqual(before.mesh);
});

test("a new trim, a different bed, a complete cut and a return to the original all match a fresh survey",()=>{
  const map=drawing(),original=draw(map);
  for (const [d,width] of [[0,12],[0,200],[14,8],[-1,3],[0,3.8],[0,undefined]] as const) {
    expect(draw(map,d,undefined,width).mesh).toEqual(draw(drawing(),d,undefined,width).mesh);
  }
  const plate={...bed,edgeHeight:[3,44,55]};
  expect(draw(map,0,undefined,undefined,plate).mesh).toEqual(draw(drawing(),0,undefined,undefined,plate).mesh);
  expect(draw(map).mesh).toEqual(original.mesh);
});

test("the unchanged straight still shields a hillside when a neighbouring bend moves",()=>{
  const map={tiles:[tile(0)]};
  function hillside(ground:HeightMap,delta:number) {
    const points=[-40,-32,-14,36].flatMap(x=>[-8,-2].map(z=>({x,z:z+(x===-32 ? delta : 0),h:2})));
    const {edges}=boundary(points);
    return measuredGround(ground,bed,edges,edgeField(edges));
  }
  const old=hillside(map,0),near=hillside(map,1);
  expect(near).toEqual(hillside({...map},1));
  expect(near.pieces[0].bounds).toBe(old.pieces[0].bounds);
});

test("the nearest kerb can change by a millimetre at just one corner of a hollow",()=>{
  const values=Float32Array.from({length:81},(_,i)=>Math.hypot(i%9-4,Math.floor(i/9)-4)-14);
  const map={tiles:[encodeTile({x:0,z:0,across:8,down:8,step:2,values,
    faces:new Uint8Array(64).fill(3),edges:new Float32Array(),triangles:new Uint32Array()})]};
  let samples=0;
  function hollow(ground:HeightMap,end:number) {
    const road=boundary([-40,40].flatMap(x=>[-12,-6].map(z=>({x,z,h:8})))).edges;
    const pit=boundary([-40,end].flatMap(x=>[10,16].map(z=>({x,z,h:4})))).edges;
    const field=edgeField(road.concat(pit));
    samples=0;
    return measuredGround(ground,bed,road.concat(pit),(x,z)=>{ samples++; return field(x,z); });
  }
  const old=hollow(map,-22),near=hollow(map,-21.999);
  expect(near.distances.filter((d,i)=>old.distances[i]!==d)).toHaveLength(1);
  expect(samples).toBeLessThan(values.length);
  expect(near.pieces[0].bounds).not.toBe(old.pieces[0].bounds);
  expect(near).toEqual(hollow({...map},-21.999));
  expect(hollow(map,-22)).toEqual(old);
  const cut=hollow(map,3);
  expect(cut.coords).not.toEqual(old.coords);
  expect(cut).toEqual(hollow({...map},3));
  expect(hollow(map,-22)).toEqual(old);
});

test("a pit lane can cover a tile even when the changed kerb ends farther away than the main road",()=>{
  const map={tiles:[encodeTile({x:0,z:0,across:1,down:1,step:2,values:new Float32Array(4),
    faces:new Uint8Array([3]),edges:new Float32Array(),triangles:new Uint32Array()})]};
  function apron(ground:HeightMap,edge:number) {
    const strip=(a:number,b:number)=>boundary([-40,40].flatMap(x=>[a,b].map(z=>({x,z,h:3})))).edges;
    const road=strip(-4,-1),pit=strip(-26,edge);
    return measuredGround(ground,bed,road.concat(pit),joinedField(edgeField(road),[edgeField(pit)]));
  }
  const old=apron(map,-10),wide=apron(map,10);
  expect(wide.triangles.length).toBeLessThan(old.triangles.length);
  expect(wide).toEqual(apron({...map},10));
  expect(apron(map,-10)).toEqual(old);
});

test("road distance beside a painted runoff keeps the road index and its own row and height",()=>{
  let reads=0;
  const points=[-126,0,126].flatMap(x=>[3,9].map(z=>({x,z,h:12})));
  const road=edgeField(boundary(points).edges.map(e=>({...e,get length2(){reads++;return e.length2;}})));
  const paint=(x:number,z:number)=>({d:Math.max(Math.abs(x)-45,Math.abs(z-14)-5)});
  const combined=paintedField(road,paint),distance=distanceTo(combined);
  for (const z of [-320,6,9,10,14,19,29,500]) for (const x of [-201,-45,0,17,45,207]) {
    const at=road(x,z),d=Math.min(at.d,paint(x,z).d);
    expect(combined(x,z)).toEqual({...at,d});
    const before=reads;
    expect(distance(x,z)).toBe(d);
    expect(reads).toBe(before);
  }
});
