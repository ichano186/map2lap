import {expect,test} from "bun:test";
import * as THREE from "three";
import {studioBuffers} from "./studioBuffers";

function device() {
  let bound:WebGLBuffer|null=null;
  const bytes=new Map<WebGLBuffer,Uint8Array>(),writes:number[]=[];
  const gl={
    ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,ELEMENT_ARRAY_BUFFER_BINDING:3,FLOAT:4,UNSIGNED_INT:5,
    UNSIGNED_BYTE:6,UNSIGNED_SHORT:7,STATIC_DRAW:8,
    getParameter:()=>bound,
    createBuffer:()=>({}),
    deleteBuffer:(b:WebGLBuffer)=>bytes.delete(b),
    bindBuffer:(_:number,b:WebGLBuffer|null)=>{bound=b;},
    bufferData:(_:number,n:number)=>bytes.set(bound!,new Uint8Array(n)),
    bufferSubData:(_:number,at:number,data:THREE.TypedArray,start=0,count=data.length)=>{
      const part=data.subarray(start,start+count);
      writes.push(part.byteLength);
      bytes.get(bound!)!.set(new Uint8Array(part.buffer,part.byteOffset,part.byteLength),at);
    },
  } as unknown as WebGL2RenderingContext;
  return {gl,bytes,writes};
}

test("large groups share one staged GPU surface, with exact indices and sculpt updates",()=>{
  const geometry=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(Uint32Array.of(0,1,2,2,1,3),1));
  geometry.addGroup(0,3,1);
  geometry.addGroup(3,3,0);
  const position=new THREE.BufferAttribute(Float32Array.from({length:12},(_,i)=>i),3);
  geometry.setAttribute("position",position);
  geometry.setAttribute("color",new THREE.BufferAttribute(new Uint8Array(12).fill(200),3,true));
  geometry.computeBoundingBox();
  const {gl,bytes,writes}=device(),buffers=studioBuffers(gl,20);
  let frame=0,display:THREE.BufferGeometry|undefined;
  while (!display && frame++<8) {
    writes.length=0;
    buffers.begin();
    display=buffers.prepare(geometry);
    expect(writes.reduce((n,k)=>n+k,0)).toBeLessThanOrEqual(20);
    if (frame===2) {
      // A brush can touch an already sent range while the rest is in flight.
      position.setY(0,12);position.addUpdateRange(1,1);position.needsUpdate=true;
    }
  }
  expect(frame).toBeGreaterThanOrEqual(5);
  expect(display?.groups).toEqual(geometry.groups);
  expect(display?.attributes.color.normalized).toBe(true);
  // Three computes BatchedMesh bounds from the active render geometry.
  expect(display!.index!.getX(2)).toBe(2);
  expect(display!.attributes.position.getY(0)).toBe(12);
  expect(display?.boundingSphere).not.toBeNull();
  const read=(a:unknown)=>bytes.get((a as THREE.GLBufferAttribute).buffer)!;
  expect(new Float32Array(read(display!.attributes.position).buffer)).toEqual(position.array as Float32Array);
  expect(new Uint32Array(read(display!.index).buffer)).toEqual(geometry.index!.array as Uint32Array);
  expect(geometry.attributes.position).toBe(position);
  writes.length=0;
  buffers.begin();
  expect(buffers.prepare(geometry)).toBe(display!);
  expect(writes).toEqual([]);
  position.setY(2,101);
  position.addUpdateRange(6,3);position.needsUpdate=true;
  expect(buffers.prepare(geometry)).toBe(display!);
  expect(writes).toEqual([12]);
  expect(position.updateRanges).toHaveLength(0);
  expect(new Float32Array(read(display!.attributes.position).buffer)).toEqual(position.array as Float32Array);
  geometry.dispose();
  expect(bytes.size).toBe(0);
});

test("disposing a partly uploaded mesh releases it and a reset resends unchanged data",()=>{
  const {gl,bytes}=device(),buffers=studioBuffers(gl,16);
  const geometry=new THREE.PlaneGeometry(1,1);
  buffers.begin();
  expect(buffers.prepare(geometry)).toBeUndefined();
  expect(bytes.size).toBeGreaterThan(0);
  geometry.dispose();
  expect(bytes.size).toBe(0);
  let ready;
  for (let i=0;i<32 && !ready;i++) { buffers.begin();ready=buffers.prepare(geometry); }
  expect(ready).toBeDefined();
  buffers.reset();
  buffers.begin();
  expect(buffers.prepare(geometry)).toBeUndefined();
});

test("thousands of new instances take their own share even on already visible geometry",()=>{
  const {gl}=device(),buffers=studioBuffers(gl,128);
  const model=new THREE.BufferGeometry().setAttribute("position",new THREE.BufferAttribute(new Float32Array(9),3));
  const instances=()=>new THREE.InstancedBufferAttribute(new Float32Array(16),16);
  const a=instances(),b=instances(),c=instances();
  buffers.begin();
  expect(buffers.prepare(model,true,a)).toBe(model);
  expect(buffers.prepare(model,true,b)).toBeUndefined();
  buffers.begin();
  expect(buffers.prepare(model,true,a)).toBe(model);
  expect(buffers.prepare(model,true,b)).toBe(model);
  expect(buffers.prepare(model,true,c)).toBe(model);
});
