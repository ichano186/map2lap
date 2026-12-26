import {expect,test} from "bun:test";
import {strToU8,zipSync,zlibSync} from "fflate";
import {crc32} from "../crc";
import {pavingAt} from "../ground/pavingMask";
import {roadFootprint} from "./footprint";
import {mappedRoads} from "./roads";
import {surveyPaving,type PavingInput} from "./paving";

/** An 8-bit grey PNG with all five scanline filters, as written by the terrain painter. */
function png(size:number,draw:(x:number,y:number)=>boolean) {
  const word=(v:number)=>[v>>>24,v>>>16,v>>>8,v];
  const chunk=(type:string,data:Uint8Array)=>{
    const bytes=Uint8Array.of(...strToU8(type),...data);
    return [...word(data.length),...bytes,...word(crc32(bytes))];
  };
  const data=new Uint8Array(size*(size+1)),row=new Uint8Array(size+1);
  for (let y=0,k=0;y<size;y++) {
    const filter=y%5;data[k++]=filter;
    let c=0;
    for (let x=0;x<size;x++) {
      const a=row[x],b=row[x+1],p=a+b-c,u=Math.abs(p-a),v=Math.abs(p-b),w=Math.abs(p-c);
      const value=draw(x,y) ? 255 : 0;
      data[k++]=value-[0,a,b,(a+b)>>1,u<=v && u<=w ? a : v<=w ? b : c][filter];
      row[x+1]=value;
      c=b;
    }
  }
  return Uint8Array.of(137,80,78,71,13,10,26,10,...chunk("IHDR",Uint8Array.of(...word(size),...word(size),8,0,0,0,0)),
    ...chunk("IDAT",zlibSync(data)),...chunk("IEND",new Uint8Array()));
}

test("survey uses real paint, removes only the moving road and keeps the crossing and other paved materials",async()=>{
  const size=256,layers=["asphalt","cobble","concrete","gravel","dirt"].map((kind,i)=>({material:"road_"+kind,mask:i+".png"}));
  const source=zipSync({"tile.json":strToU8(JSON.stringify({features:[],layers,size,tile:[-1,-1]})),
    "0.png":png(size,(x,y)=>x>=8 && x<14 || y>=60 && y<66),
    "1.png":png(size,x=>x===21),"2.png":png(size,x=>x===22),
    "3.png":png(size,x=>x===23),"4.png":png(size,x=>x===24)});
  const inputs:PavingInput[]=[];
  await mappedRoads(new Map([["data/map2lap_editor/tile.zip",new Blob([source.buffer as ArrayBuffer])]]),inputs);
  expect(inputs).toHaveLength(1);
  const mask=roadFootprint([
    {a:{x:-245,y:0},b:{x:-245,y:256},half:3,main:true,level:undefined,id:"main"},
    {a:{x:-256,y:63},b:{x:0,y:63},half:3,main:false,level:undefined,id:"side"},
  ]);
  const paint=pavingAt(await surveyPaving(inputs,mask));
  for (let y=0;y<size;y++) {
    const cross=Number(y>=60 && y<66);
    expect(paint(-245,y+.5)).toBe(cross);
    expect(paint(-2,y+.5)).toBe(cross);
    expect(paint(-235,y+.5)).toBe(1);
    expect(paint(-234,y+.5)).toBe(1);
    expect(paint(-233,y+.5)).toBe(cross);
    expect(paint(-232,y+.5)).toBe(cross);
  }
});

test("the fast image subtraction agrees with the point query on bends, crossings and both ends of a road",()=>{
  const mask=roadFootprint([
    {a:{x:-2,y:5},b:{x:12,y:5},half:2.4,main:true,level:undefined,id:"west"},
    {a:{x:12,y:5},b:{x:22,y:27},half:2.9,main:true,level:undefined,id:"bend"},
    {a:{x:22,y:30},b:{x:22,y:27},half:3.3,main:true,level:undefined,id:"north"},
    {a:{x:13,y:26},b:{x:31,y:2},half:1.75,main:false,level:undefined,id:"side"},
    {a:{x:8,y:25},b:{x:1,y:26},half:1.8,main:true,level:"bridge",id:"deck"},
  ]);
  const size=256,ground=new Uint8Array(size*size).fill(255),scratch=new Uint8Array(size*size);
  mask.clearPicture(0,0,32,size,ground,scratch);
  let different=0;
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    if ((ground[j*size+i]===0)!==!!mask.picture((i+.5)/8,(j+.5)/8)) different++;
  }
  expect(different).toBe(0);
});
