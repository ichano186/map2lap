import {test, expect} from "bun:test";
import {workerKit} from "./workerKit";

test("the two offline workers share identical full model data and slice just the requested image",async ()=>{
  const kit={models:{hut:{parts:[{name:"wood"}]}},sheets:{wood:[0,3],glass:[3,5]}};
  const models=new Blob([Bun.gzipSync(Buffer.from(JSON.stringify(kit)))]);
  const textures=new Blob([Uint8Array.of(2,3,7,9,10)]);
  for (let i=0;i<2;i++) {
    const read=workerKit<{sheets:Record<string,Blob>;models:typeof kit.models}>();
    read({models,textures});
    const result=await read();
    expect(result.models).toEqual(kit.models);
    expect(result.sheets.wood.type).toBe("image/webp");
    expect(new Uint8Array(await result.sheets.glass.arrayBuffer())).toEqual(Uint8Array.of(9,10));
  }
});
