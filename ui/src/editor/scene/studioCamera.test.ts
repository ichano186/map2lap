import {expect,test} from "bun:test";
import * as THREE from "three";
import {studioCamera} from "./studioCamera";

test("the wheel can frame a long mountain pass from either end in a narrow or wide view",()=>{
  for (const aspect of [.7,2]) for (const start of [0,1]) {
    const host=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({left:0,top:0,width:500,height:500})}) as unknown as HTMLElement;
    const camera=new THREE.PerspectiveCamera(42,aspect,.05,50000);
    const pilot=studioCamera(host,camera,{seen:()=>undefined,ground:()=>undefined,moved:()=>{}});
    const ends=[new THREE.Vector3(-50000,500,-30000),new THREE.Vector3(50000,3500,30000)];
    const focus=ends[start];
    camera.position.copy(focus).add(new THREE.Vector3(45,45,60));
    camera.lookAt(focus);
    pilot.area(new THREE.Box3().setFromPoints(ends));
    pilot.adopt(focus.y);
    for (let i=0;i<24;i++) host.dispatchEvent(Object.assign(new Event("wheel"),{deltaY:300,deltaMode:0,clientX:250,clientY:250}));
    for (let i=0;i<120;i++) pilot.glide(i*16);
    camera.updateProjectionMatrix();
    // Hitting the zoom limit partway through a frame must keep the wheel target in the centre.
    const pointer=focus.clone().project(camera);
    expect(pointer.x).toBeCloseTo(0,6);
    expect(pointer.y).toBeCloseTo(0,6);
    for (const p of ends) {
      const shot=p.clone().project(camera);
      expect(Math.abs(shot.x)).toBeLessThan(1);
      expect(Math.abs(shot.y)).toBeLessThan(1);
      expect(Math.abs(shot.z)).toBeLessThan(1);
    }
    pilot.dispose();
  }
});
