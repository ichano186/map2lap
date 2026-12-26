import {expect,spyOn,test} from "bun:test";
import {blank} from "../layout";
import {handoff} from "../measured/checked";
import {encodeTile} from "../measured/map";
import {validate} from "../project";
import {openInstalled} from "./open";

test("the provisional road stays separate and the final drawing keeps its reader's checked measurements",async()=>{
  const tile=encodeTile({x:0,z:30,step:2,across:1,down:1,values:Float32Array.of(1,2,3,4),
    faces:Uint8Array.of(3),edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=validate({...blank(),heightMap:{tiles:[tile]}});
  const {message,transfer}=handoff({layout:plan,installed:false});
  const WorkerClass=globalThis.Worker;
  let closed=false;
  class Reader {
    onmessage?:Worker["onmessage"];
    postMessage(){
      this.onmessage!.call(this as unknown as Worker,new MessageEvent("message",{data:{preview:blank()}}));
      this.onmessage!.call(this as unknown as Worker,new MessageEvent("message",{data:structuredClone(message,{transfer})}));
    }
    terminate(){ closed=true; }
  }
  globalThis.Worker=Reader as unknown as typeof Worker;
  const unzip=spyOn(globalThis,"atob"),preview:unknown[]=[];
  try {
    const result=await openInstalled({name:"local"},undefined,p=>preview.push(p));
    expect(closed).toBe(true);
    expect(preview).toEqual([blank()]);
    expect(result).toEqual({layout:plan,installed:false});
    expect(validate(result.layout)).toEqual(plan);
    expect(unzip).not.toHaveBeenCalled();
  } finally { globalThis.Worker=WorkerClass; unzip.mockRestore(); }
});
