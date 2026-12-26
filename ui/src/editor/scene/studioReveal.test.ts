import {expect,test} from "bun:test";
import {add,blank,trace} from "../../studio/layout";
import {DEFAULT_TERRAIN} from "../../studio/landscape";
import {profile} from "../../studio/profile";
import {ribbon} from "../../studio/road";
import {studioReveal} from "./studioReveal";

test("the net rises while large buffers arrive and waits to open until the whole ground can draw",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:500,y:0}]),path=trace(plan);
  const road=ribbon(plan,path,profile(plan,path));
  const saved={window:globalThis.window,getComputedStyle:globalThis.getComputedStyle};
  Object.assign(globalThis,{window:{matchMedia:()=>({matches:false})},getComputedStyle:()=>({getPropertyValue:()=>"#00ffff"})});
  try {
    const wave=studioReveal({} as HTMLCanvasElement,road,DEFAULT_TERRAIN)!;
    wave.rise(new Float32Array(wave.grid.nx*wave.grid.nz));
    wave.cover();
    for (let t=0;t<2000;t+=40) expect(wave.step(t,false)).toBe(true);
    expect(wave.stage).toBe("rise");
    expect(wave.shown.to).toBeLessThan(0);
    wave.step(2000,true);
    expect(wave.stage).toBe("cover");
    for (let t=2040;t<3100;t+=40) wave.step(t,true);
    expect(wave.step(3100,true)).toBe(false);
    wave.dispose();
  } finally { Object.assign(globalThis,saved); }
});
