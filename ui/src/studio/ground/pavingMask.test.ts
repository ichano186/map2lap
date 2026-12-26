import {expect,test} from "bun:test";
import {encodePaving,pavingAtlas,pavingAt,validPaving,type PavingAtlas} from "./pavingMask";

function tile(x:number,z:number,inside:(x:number,z:number)=>boolean) {
  const size=2048, data=new Uint8Array(size*size);
  for (let k=0;k<data.length;k++) if (inside(x+(k%size+.5)/8,z+(Math.floor(k/size)+.5)/8)) data[k]=255;
  return encodePaving(x,z,size,data)!;
}
function sample({tiles,index,left,top,across,size}:PavingAtlas,x:number,z:number) {
  const i=Math.floor((x-left)/256),j=Math.floor((z-top)/256),n=index[i+across*j]-1;
  if (n<0) return 0;
  const u=(x-left-256*i)*(size-3)/256+1,v=(z-top-256*j)*(size-3)/256+1;
  const k=Math.floor(u),l=Math.floor(v),offset=n*size*size+k+l*size;
  const line=(at:number)=>tiles[at]*(k+1-u)+tiles[at+1]*(u-k);
  return line(offset)*(l+1-v)+line(offset+size)*(v-l);
}

test("a paving mask stores coverage independently of the wheel surface and survives a Blueprint round trip",()=>{
  const text=tile(-256,256,(x,z)=>x> -120.25 && x< -117 && z<366);
  const saved=JSON.parse(JSON.stringify([text]));
  expect(validPaving(saved)).toBe(true);
  const cover=pavingAt(saved);
  expect(cover(-120.30,350)).toBe(0);
  expect(cover(-120.20,350)).toBe(1);
  expect(cover(-117,350)).toBe(0);
  expect(cover(-118,371)).toBe(0);
  expect(cover(2,350)).toBe(0);
  expect(validPaving([text.slice(0,-5)])).toBe(false);
  expect(validPaving([text,text])).toBe(false);
  expect(pavingAtlas([])).toBeUndefined();
});

test("the asphalt edge is continuous across the seam of two tiles, including a diagonal junction",()=>{
  const inside=(x:number,z:number)=>Math.abs(z-68.25-x*.4)<3;
  const both=[tile(-256,0,inside),tile(0,0,inside)],atlas=pavingAtlas(both)!;
  expect(atlas.left).toBe(-256);
  expect(atlas.top).toBe(0);
  expect(atlas.across).toBe(2);
  expect(atlas.down).toBe(1);
  expect([...atlas.index].sort()).toEqual([1,2]);
  expect(atlas.tiles.length).toBe(2*atlas.size*atlas.size);
  expect(sample(atlas,-.00001,71.25)).toBeCloseTo(sample(atlas,.00001,71.25),1);
  for (let k=-300;k<=300;k++) {
    const x=k*.153, edge=68.25+x*.4+3;
    expect(sample(atlas,x,edge-.09)).toBeGreaterThan(128);
    expect(sample(atlas,x,edge+.09)).toBeLessThan(128);
  }
  expect(pavingAtlas(both)).toBe(atlas);
});
