import {expect,spyOn,test} from "bun:test";
import {blank} from "../layout";
import {encodeTile} from "../measured/map";
import {encode,validate} from "../project";
import {decodeFile,InvalidBlueprint} from "./read";

const create=()=>new Worker(new URL("../read.worker.ts",import.meta.url).href);
const tile=encodeTile({x:0,z:30,step:2,across:1,down:1,values:Float32Array.of(1,2,3,4),
  faces:Uint8Array.of(3),edges:new Float32Array(),triangles:new Uint32Array()});
const plain={...blank(),name:"Río"};
const plan={...plain,heightMap:{tiles:[tile]}};
const file=(value:unknown)=>new Blob([JSON.stringify(value)," ".repeat(1024*1024)]);

test("the ordinary decoder checks saved surveys off the page and passes its result to the next edit",async()=>{
  const unzip=spyOn(globalThis,"atob");
  try {
    for (const drawing of [plan,plain,plan]) {
      const loaded=await decodeFile(file(drawing),undefined,create);
      expect(encode(validate({...loaded}))).toBe(encode(drawing));
    }
    expect(unzip).not.toHaveBeenCalled();
  } finally { unzip.mockRestore(); }
});

test("data from files cannot bypass checks or replace an aborted request",async()=>{
  const forged={...plan,heightMap:{tiles:["bad"]},checks:{extent:[7],roads:[]}};
  await expect(decodeFile(file(forged),undefined,create)).rejects.toBeInstanceOf(InvalidBlueprint);
  const controller=new AbortController(),worker=create(),stop=spyOn(worker,"terminate");
  const pending=decodeFile(file(plan),controller.signal,()=>worker);
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(worker.onmessage).toBeNull();
  expect(await decodeFile(file(plain),undefined,create)).toEqual(plain);
});

test("a broken worker is distinct from a damaged file and leaves no running reader",async()=>{
  for (const failure of ["message","send"]) {
    const worker={postMessage(){if (failure==="send") throw new Error("Cannot send");},terminate(){}} as unknown as Worker;
    const stop=spyOn(worker,"terminate"),pending=decodeFile(file(plan),undefined,()=>worker);
    if (failure==="message") worker.onmessageerror?.(new MessageEvent("messageerror"));
    await expect(pending).rejects.not.toBeInstanceOf(InvalidBlueprint);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(worker.onmessage).toBeNull();
  }
});
