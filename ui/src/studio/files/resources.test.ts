import {expect,test} from "bun:test";
import {blank} from "../layout";
import {decode,edit,encode,history,validate} from "../project";

test("the blueprint remembers its own immutable resources across edits and rejects paths",()=>{
  const resources={scenery:"a".repeat(64),ground:"1".repeat(64),road:"b".repeat(64)};
  const plan=decode(encode({...blank(),resources}));
  expect(plan.resources).toEqual(resources);
  const next=edit(history(plan),{commit:{...plan,resources:{scenery:"b".repeat(64)}}});
  expect(edit(next,"undo").saved.resources).toEqual(resources);
  for (const bad of [null,[],{},"a".repeat(64),{scenery:"../x"},{ground:null},{scenery:"A".repeat(64)},
      {ground:"2".repeat(64)+"\n"},{ground:"2".repeat(65)},{folder:"a".repeat(64)},{ground:["3".repeat(64)]},{road:"road.bin"}])
    expect(()=>validate({...blank(),resources:bad})).toThrow();
});

test("one request can carry many exact image and geometry blobs next to structured data",async()=>{
  const {packResource,unpackResource}=await import("./resources");
  const parts=[new Blob([Uint8Array.of(0,255,1,1)],{type:"image/png"}),new Blob(["Ö\nX"])], info={version:1,items:1024};
  const blob=packResource(info,parts);
  const read=await unpackResource<typeof info>(blob);
  expect(read.info).toEqual(info);
  expect(read.parts.length).toBe(parts.length);
  for (let i=0;i<parts.length;i++) {
    expect(read.parts[i].type).toBe(parts[i].type);
    expect(await read.parts[i].arrayBuffer()).toEqual(await parts[i].arrayBuffer());
  }
  for (const bad of [blob.slice(0,5),blob.slice(4),blob.slice(0,-1),new Blob([blob,"x"])])
    await expect(unpackResource(bad)).rejects.toThrow();
});
