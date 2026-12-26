import {expect,test} from "bun:test";
import {DDS,pictureBytes,previewSheet,streetSheet} from "../pictures";
import {roadPixels} from "./roadPixels";

function dds(kind:"BC1"|"BC3"|"BC7") {
  const head=kind==="BC7" ? 148 : 128,block=kind==="BC1" ? 8 : 16;
  let length=head;
  for (let pixels=1024;pixels>0;pixels>>=1) length+=Math.ceil(pixels/4)**2*block;
  const bytes=new Uint8Array(length).fill(0x56);
  const view=new DataView(bytes.buffer);
  const fmt=kind==="BC7" ? 0x30315844 : kind==="BC3" ? 0x35545844 : 0x31545844;
  for (const [k,v] of [[0,0x20534444],[12,1024],[16,1024],[28,11],[84,fmt],[128,98]]) view.setUint32(k,v,true);
  return {bytes,head,block};
}

for (const kind of ["BC1","BC3","BC7"] as const) test("road pixels keep wrapped UVs and the full filter footprint at every "+kind+" mip",async()=>{
  const {bytes,head,block}=dds(kind);
  const source=new Blob([bytes],{type:DDS});
  const compact=await roadPixels(source,[.96,1.05,-2.01,-1.98]);
  expect(compact.size).toBeLessThan(source.size/4);
  const restored=streetSheet(compact);
  expect(restored.size).toBe(compact.size);
  const read=new Uint8Array(await pictureBytes(restored));
  expect(read.length).toBe(bytes.length);
  expect(read.subarray(0,head)).toEqual(bytes.subarray(0,head));
  expect(read[head+(128*256+128)*block]).toBe(0);
  for (let base=head,n=1024;n;n>>=1) {
    const size=Math.ceil(n/4);
    const wrap=(v:number)=>((v%size)+size)%size;
    for (const du of [-16,0,16]) for (const dv of [-16,0,16]) {
      const x=wrap(Math.floor((n*(du<0 ? .96 : 1.05)+du)/4)),y=wrap(Math.floor((n*(dv<0 ? -2.01 : -1.98)+dv)/4));
      const start=base+(y*size+x)*block;
      expect(read.subarray(start,start+block)).toEqual(bytes.subarray(start,start+block));
    }
    base+=size**2*block;
  }
  expect(await previewSheet(restored)).toEqual(read.buffer);
  expect(await pictureBytes(source)).toEqual(bytes.buffer);
  await expect(pictureBytes(streetSheet(compact.slice(0,-1,compact.type)))).rejects.toThrow();
});

test("a non-DDS or a sheet covered entirely by the road stays untouched",async()=>{
  const png=new Blob(["test"],{type:"image/png"}),source=new Blob([dds("BC7").bytes],{type:DDS});
  expect(await roadPixels(png,[0,1,0,1])).toBe(png);
  expect(await roadPixels(source,[0,1,0,1])).toBe(source);
});
