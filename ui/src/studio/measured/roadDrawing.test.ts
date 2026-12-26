import {expect,test} from "bun:test";
import {packRoad,readRoad,validRoad,type RoadFacets} from "./road";
import {cutRoad,flatRoad,offsetRoad,reindexRoad,reverseRoad} from "./roadEdit";
import {atMarks} from "./roadMarks";

function strip(lift=0):RoadFacets {
  return {
    vertices:Float64Array.of(0,0,lift, 0,1,lift, 2,0,lift, 2,1,lift),
    indices:Uint32Array.of(0,1,2, 2,1,3),grip:Uint8Array.of(1,2),
    picture:{uv:Float32Array.of(0,0, 0,1, 1,0, 1,1),materials:Uint16Array.of(1,2)}
  };
}
const sample=()=>({...strip(),paint:strip(.02)});

test("the surface picture and the markings retain independent measurements and material assignments",()=>{
  const shape=sample(),piece=packRoad(0,2,shape);
  expect(readRoad(JSON.parse(JSON.stringify(piece)))).toEqual(shape);
  expect(validRoad([piece],2)).toBe(true);
  expect(validRoad([{...piece,paint:"damaged"}],2)).toBe(false);
  for (const picture of [{...shape.picture!,uv:Float32Array.of(1)}, {...shape.picture!,materials:Uint16Array.of(0,1)},
    {...shape.picture!,materials:Uint16Array.of(1)}, {...shape.picture!,uv:Float32Array.of(0,0,1,0,1,1,0,Infinity)}])
    expect(()=>packRoad(0,2,{...shape,picture})).toThrow();
});

test("station edits and reversing preserve the image phase of the paving and paint",()=>{
  const shape=sample(),piece=packRoad(0,2,shape);
  const reversed=readRoad(reverseRoad([piece],2)![0]);
  expect(reversed.paint!.vertices.slice(0,3)).toEqual(Float64Array.of(2,1,.02));
  expect(reversed.picture).toEqual(shape.picture!);
  expect(reversed.paint!.picture).toEqual(shape.paint.picture!);
  expect(readRoad(offsetRoad([piece],5)![0])).toEqual(shape);
  const moved=readRoad(reindexRoad([piece],[0,.5,1,2])![0]);
  expect(moved.paint!.vertices[6]).toBe(3);
  const reset=readRoad(flatRoad([piece])![0]);
  expect(reset.paint!.vertices[2]).toBeCloseTo(.02,5);
  expect(reset.vertices[2]).toBe(0);
});

test("cutting a section and inserting an elevation mark interpolate the original UV on every layer",()=>{
  const shape=sample(),piece=packRoad(0,2,shape),[left,right]=cutRoad([piece],.5);
  const pieces=[readRoad(left![0]),readRoad(right![0]),atMarks(shape,[.5])];
  for (const [k,piece] of pieces.entries()) for (const data of [piece,piece.paint!]) {
    const {uv,materials}=data.picture!;
    const seam=k===0 ? 1 : k===1 ? 0 : .5;
    expect(materials.length).toBe(data.indices.length/3);
    expect(new Set(materials)).toEqual(new Set([1,2]));
    let points=0;
    for (let i=0;i<data.vertices.length/3;i++) {
      if (data.vertices[i*3]!==seam) continue;
      points++;
      expect(uv[i*2]).toBeCloseTo(.25,5);
      expect(uv[i*2+1]).toBeCloseTo(data.vertices[i*3+1],5);
    }
    expect(points).toBe(3);
  }
});
