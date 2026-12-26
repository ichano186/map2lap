import {expect, test} from "bun:test";
import {blank} from "../layout";
import {decode,edit,encode,history} from "../project";
import {DEFAULT_TERRAIN,setGeneration,terrainFor} from "../landscape";
import {DEFAULT_DESIGN} from "../fastDesign";
import {encodeTile, readTile, atMetre, measuredWidth, type HeightTile} from "./map";
import {encodePaving} from "../ground/pavingMask";

test("the blueprint checks the optional ground paint independently of the wheel surface",()=>{
  const tiles=[encodeTile(hillside())],paving=[encodePaving(0,0,2,Uint8Array.of(0,255,255,0))!];
  const plan={...blank(),heightMap:{tiles,paving}};
  expect(decode(encode(plan)).heightMap).toEqual({tiles,paving});
  expect(()=>decode(encode({...plan,heightMap:{tiles,paving:["broken"]}}))).toThrow();
});

test("the full width follows used grid corners and loose triangles relative to the road edge",()=>{
  const tile=hillside(),edge=[{x:0,z:0,h:0},{x:0,z:5,h:0}];
  // The missing far half-cell must not add its unused outer corner.
  tile.faces.fill(0); tile.faces[1]=1;
  expect(measuredWidth({tiles:[encodeTile(tile)]},edge)).toBe(7);
  tile.edges=Float32Array.of(0,0,2405,2,0,2395,-2,0,2395,0,0,4800);
  tile.triangles=Uint32Array.of(0,1,2);
  const heightMap={tiles:[encodeTile(tile)]};
  expect(measuredWidth(heightMap,edge)).toBe(2400);
  expect(measuredWidth(heightMap,[...edge,{x:0,z:15,h:0}])).toBe(2390);
  const terrain={...DEFAULT_TERRAIN,width:2300,widthEdited:true as const};
  expect(decode(encode({...blank(),heightMap,terrain})).terrain).toEqual(terrain);
  expect(()=>decode(encode({...blank(),heightMap,terrain:{...terrain,width:5000}}))).toThrow();
});

function hillside():HeightTile {
  return {x:-2,z:10,step:2,across:2,down:1,
    values:new Float32Array([10.321045,12,16,24,36,51.25]),faces:new Uint8Array([3,3]),
    edges:new Float32Array(),triangles:new Uint32Array()};
}
test("a measurement starts without added hills and follows Keep, Generate, Remove and Undo",async()=>{
  const {measuredTerrain}=await import("../landscape");
  const heightMap={tiles:[encodeTile(hillside())]},plan={...blank(),heightMap};
  expect(terrainFor(blank())).toBe(DEFAULT_TERRAIN);
  expect(terrainFor(plan)).toBe(DEFAULT_TERRAIN);
  expect(terrainFor(plan)).not.toHaveProperty("widthEdited");
  const terrain={...DEFAULT_TERRAIN,width:2000,widthEdited:true as const};
  const timeline=edit(history(plan),{commit:{...plan,terrain}});
  const saved=decode(encode(timeline.saved));
  const generated=setGeneration({...DEFAULT_DESIGN,world:"alpine"},true);
  expect(measuredTerrain({...saved,fastDesign:generated})).toBeUndefined();
  const kept={...saved,fastDesign:setGeneration(generated,false)};
  expect(measuredTerrain(kept)).toBe(saved.heightMap!);
  expect(terrainFor(kept)).toEqual(terrain);
  expect(measuredTerrain(saved)).toEqual(heightMap);
  expect(terrainFor(edit(timeline,"undo").saved)).toBe(DEFAULT_TERRAIN);
});
test("a layout stores the measured land independently of brush strokes, source and files",()=>{
  const base=hillside(), saved=encode({...blank(),heightMap:{tiles:[encodeTile(base)]}});
  const layout=decode(saved);
  expect(layout).not.toHaveProperty("land");
  expect(layout.sculpt).toBeUndefined();
  const tile=readTile(layout.heightMap!.tiles[0]);
  expect(tile).toEqual(base);
  // A new sample half way down a slope belongs to the actual diagonal. Bilinear filtering
  // would incorrectly blend in the two corners that lie on opposite sides of the ridge.
  expect(atMetre(tile,-1,11)).toBe(18);
  expect(atMetre(tile,-2,10)).toBe(base.values[0]);
  expect(atMetre(tile,1,11)).toBe(26);
  expect(atMetre(tile,2,12)).toBe(51.25);
  expect(atMetre(tile,3,12)).toBeUndefined();
});
test("metre grids keep crests between even positions, alternate diagonals and open cells",()=>{
  const base={...hillside(),step:1,faces:Uint8Array.of(12,0)};
  const tile=readTile(encodeTile(base));
  expect(tile).toEqual(base);
  expect(atMetre(tile,-1,10)).toBe(12);
  expect(atMetre(tile,0,10)).toBeUndefined();
});
test("a survey can also carry a coarse surface and precise non-grid break lines",()=>{
  const base={...hillside(),faces:Uint8Array.of(3,0),
    edges:new Float32Array([0,12,10,1.35,9,10,0,36,12]),triangles:Uint32Array.of(0,2,1)};
  const tile=readTile(encodeTile(base));
  expect(tile).toEqual(base);
  expect(atMetre(tile,1,10)).toBeCloseTo(12-3/1.35,5);
  expect(atMetre(tile,2,11)).toBeUndefined();
  const coarse={...base,across:0,down:0,step:16,values:new Float32Array(),faces:new Uint8Array()};
  expect(readTile(encodeTile(coarse))).toEqual(coarse);
});
test("opening a drawing checks the packed heights including lengths, positions and triangle indices",()=>{
  const page=encodeTile(hillside());
  for(const bad of [null,{}, {tiles:[]},{tiles:["!"]}, {tiles:[page.slice(0,-5)]}, {tiles:[page.slice(0,12)+"AAAA"+page.slice(16)]}])
    expect(()=>decode(JSON.stringify({...blank(),heightMap:bad}))).toThrow();
  for(const field of [{step:0},{down:2},{values:Float32Array.of(NaN,1,2,3,4,5)},{triangles:Uint32Array.of(0,1,2)},{faces:Uint8Array.of(15,3)}])
    expect(()=>encodeTile({...hillside(),...field})).toThrow();
});
test("surface codes must belong to occupied triangles, including extra faces",()=>{
  for (const cell of [3|(3<<4),2|(1<<4),1|(2<<6),3|(3<<6),4|(2<<6)]) {
    expect(()=>encodeTile({...hillside(),faces:Uint8Array.of(cell,0)})).toThrow();
  }
  expect(()=>encodeTile({...hillside(),edgeGrip:Uint8Array.of(0)})).toThrow();
});

test("every new tile uses version 2 and the first encoding remains readable",async()=>{
  // Written by the height-only encoder at 547327b2, before tyre surfaces became part of the survey.
  const first="OgAAAKFudp5jYGA4wMCg4MgEZIAwIxDDAJitrOrIwOAAxA1AfACIBZwYGHydmJkB";
  expect(readTile(first)).toEqual(hillside());
  const {inflateSync}=await import("fflate");
  const version=(text:string)=>new DataView(inflateSync(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).subarray(8)).buffer).getUint32(28,true);
  expect(version(first)).toBe(1);
  expect(version(encodeTile(hillside()))).toBe(2);
  expect(version(encodeTile({...hillside(),faces:Uint8Array.of(3|(1<<4),2)}))).toBe(2);
});
