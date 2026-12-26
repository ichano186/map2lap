import {test, expect} from "bun:test";
import {workerKit} from "./workerKit";

test("the two offline workers share identical full model data and slice just the requested image",async ()=>{
  const pack=(part:object)=>new Blob([Bun.gzipSync(Buffer.from(JSON.stringify(part)))]);
  const models=[pack({models:{hut:{parts:[{name:"wood"}]}}}),pack({models:{barn:{parts:[]}},effects:{assets:{a:"1"}}})];
  const texts=new Blob([JSON.stringify({version:"1",effects:{assets:{b:"2"},worlds:{}}})]);
  const textures=new Blob([Uint8Array.of(2,3,7,9,10)]);
  for (let i=0;i<2;i++) {
    const read=workerKit<{sheets:Record<string,Blob>;models:object;effects:object;version:string}>();
    read({models,texts,textures,sheets:{wood:[0,3],glass:[3,5]}});
    const result=await read();
    expect(result.models).toEqual({hut:{parts:[{name:"wood"}]},barn:{parts:[]}});
    expect(result.effects).toEqual({assets:{a:"1",b:"2"},worlds:{}});
    expect(result.version).toBe("1");
    expect(result.sheets.wood.type).toBe("image/webp");
    expect(new Uint8Array(await result.sheets.glass.arrayBuffer())).toEqual(Uint8Array.of(9,10));
  }
});

test("preparing the ground holds the library compressed until the first material is needed",async()=>{
  let reads=0;
  const texts=new Blob(['{"version":"1"}']),text=texts.text.bind(texts);
  texts.text=()=>{ reads++; return text(); };
  const load=workerKit<{version:string}>();
  load.hold({models:[],texts,textures:new Blob(),sheets:{}});
  expect(reads).toBe(0);
  const a=load(),b=load();
  expect(await a).toBe(await b);
  expect((await a).version).toBe("1");
  expect(reads).toBe(1);
});
