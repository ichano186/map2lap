import {expect, test} from "bun:test";
import * as THREE from "three";
import type {Part} from "../../studio/model";
import {packScenery} from "../../studio/sceneryBatches";
import type {ObjectJob, Sown, StrewnObjects} from "../../studio/terrain.worker";
import {studioTerrain} from "./studioTerrain";
import {freely} from "./studioPace";
import {studioObjects, type OwnObjects} from "./studioObjects";

/** A wall of 4 × 3 m, 20 cm thick, whose left half is open. */
function wall(): Part {
  const box = new THREE.BoxGeometry(2, 3, .2).translate(1, 1.5, 0);
  return {position: box.getAttribute("position").array as Float32Array, normal: box.getAttribute("normal").array as Float32Array, uv: box.getAttribute("uv").array as Float32Array,
    indices: Uint32Array.from(box.getIndex()!.array), material: {name: "Wall", colour: [1, 1, 1, 1]}};
}
const shape = {size: [4, 3, .2] as [number, number, number], middle: [0, 1.5, 0], bottom: 0}, pole = {size: [.2, 6, .2] as [number, number, number], middle: [0, 3, 0], bottom: 0};
/** id, x, height, z, degrees, size, whether it is hidden, and its tilt and lean in degrees. */
function shown(...rows: [number, number, number, number, number, number, boolean?, number?, number?][]) {
  const poses = Float32Array.from(rows.flatMap(([, x, h, z, turn, scale]) => [x, h, z, turn*Math.PI/180, scale])), bank = {wall: {...shape, parts: []}};
  const items = rows.filter(r => !r[6]).map(([, x, h, z, turn, scale]) => ({key: "wall", x, h, z, yaw: turn*Math.PI/180, scale}));
  const answer: OwnObjects = {turn: 1, ids: Int32Array.from(rows, r => r[0]), keys: rows.map(() => 0), names: ["wall"], poses, hidden: Uint8Array.from(rows, r => Number(!!r[6])),
    tilts: Float32Array.from(rows.flatMap(([,,,,,,, tilt = 0, lean = 0]) => [tilt*Math.PI/180, lean*Math.PI/180])),
    packet: packScenery(items, bank), models: {wall: {parts: [wall()]}}, shapes: {wall: shape}, scans: {}};
  const layer = studioObjects();
  layer.show(answer);
  return layer;
}
const ray = (x: number, y: number, z: number, dx = 0, dy = 0, dz = -1) => new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz).normalize());

test("the vegetation switch leaves the prop behind the shrub reachable, even after an edit",()=>{
  const objects=studioObjects();
  const keys=["shrub","box"],bank=Object.fromEntries(keys.map(key=>[key,{...shape,parts:[wall()]}]));
  const items=keys.map((key,i)=>({key,x:0,h:0,z:-10*i,yaw:0,scale:1})),packet=packScenery(items,bank);
  packet.batches[0].layer="vegetation";
  const data={turn:1,packet,ids:Int32Array.of(7,8),keys:[0,1],names:keys,poses:Float32Array.of(0,0,0,0,1,0,0,-10,0,1),
    hidden:new Uint8Array(2),models:bank,shapes:bank,scans:{}};
  objects.show(data);
  const point=ray(1,1,20), camera=new THREE.OrthographicCamera(-50,50,50,-50,.1,1000);
  camera.position.set(0,100,0);camera.lookAt(0,0,0);
  const inside=()=>objects.within(camera,{x:-1,y:-1},{x:1,y:1});
  expect(objects.at(point,Infinity)?.id).toBe(7);
  objects.vegetation(false);
  expect(objects.at(point,Infinity)?.id).toBe(8);
  expect(inside()).toEqual([8]);
  objects.show({...data,turn:2,models:{},shapes:{}});
  expect(inside()).toEqual([8]);
  expect(data.hidden).toEqual(new Uint8Array(2));
  objects.vegetation(true);
  expect(inside()).toEqual([7,8]);
  objects.dispose();
});

test("a click takes the nearest object by its real shape", () => {
  const layer = shown([7, 0, 0, 0, 0, 1], [8, 0, 0, -10, 0, 1]);
  expect(layer.at(ray(1, 1, 20), Infinity)).toMatchObject({id: 7});
  expect(layer.at(ray(1, 1, 20), Infinity)!.h).toBeCloseTo(1, 4);
  // Through the open half of the first wall one sees nothing of either.
  expect(layer.at(ray(-1, 1, 20), Infinity)).toBeNull();
  expect(layer.at(ray(1, 1, -5), Infinity)).toMatchObject({id: 8});
});

test("a click follows turn, size and height as they are drawn", () => {
  const layer = shown([3, 100, 50, 30, 90, 2]);
  // Turned counter-clockwise, its solid half runs from the foot to the north.
  expect(layer.at(ray(120, 52, 28, -1, 0, 0), Infinity)).toMatchObject({id: 3});
  expect(layer.at(ray(120, 52, 32, -1, 0, 0), Infinity)).toBeNull();
  expect(layer.at(ray(100, 500, 28, 0, -1, 0), Infinity)!.h).toBeCloseTo(56, 3);
});

test("a click, a rectangle and the outline follow an object that is tilted", () => {
  // Turned to the east and tipped onto its front, the wall lies flat, its solid half to the north.
  const layer = shown([4, 100, 50, 30, 90, 2, false, 90]);
  expect(layer.at(ray(103, 80, 28, 0, -1, 0), Infinity)).toMatchObject({id: 4});
  expect(layer.at(ray(103, 80, 32, 0, -1, 0), Infinity)).toBeNull();
  expect(layer.at(ray(120, 53, 28, -1, 0, 0), Infinity)).toBeNull();
  layer.outline([4]);
  const {geometry} = layer.group.getObjectByName("Outlines") as THREE.LineSegments;
  geometry.computeBoundingBox();
  [100, 49.8, 26].forEach((v, i) => expect(geometry.boundingBox!.min.getComponent(i)).toBeCloseTo(v, 4));
  [106, 50.2, 34].forEach((v, i) => expect(geometry.boundingBox!.max.getComponent(i)).toBeCloseTo(v, 4));
  const above = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 1000);
  above.position.set(103, 100, 30); above.lookAt(103, 0, 30);
  expect(layer.within(above, {x: -.5, y: -.5}, {x: .5, y: .5})).toEqual([4]);
});

test("neither land in front nor a hidden object lets a click through", () => {
  expect(shown([7, 0, 0, 0, 0, 1]).at(ray(1, 1, 20), 10)).toBeNull();
  expect(shown([7, 0, 0, 0, 0, 1, true]).at(ray(1, 1, 20), Infinity)).toBeNull();
});

test("the object that is still in the hand cannot be clicked", () => {
  expect(shown([0, 0, 0, 0, 0, 1]).at(ray(1, 1, 20), Infinity)).toBeNull();
});

test("a pole can be clicked close beside it", () => {
  const layer = studioObjects();
  layer.show({turn: 1, ids: Int32Array.of(5), keys: [0], names: ["pole"], poses: Float32Array.of(0, 0, 0, 0, 1), hidden: new Uint8Array(1), packet: {batches: [], trees: 0, count: 1},
    models: {pole: {parts: [wall()]}}, shapes: {pole}, scans: {}});
  expect(layer.at(ray(.25, 4, 20), Infinity)).toMatchObject({id: 5});
  expect(layer.at(ray(2, 4, 20), Infinity)).toBeNull();
});

test("a rectangle takes what has its middle inside, in both kinds of view", () => {
  const layer = shown([1, 0, 0, 0, 0, 1], [2, 30, 0, 0, 0, 1], [3, 5, 0, 0, 0, 1, true], [4, 0, 0, 200, 0, 1]);
  const above = new THREE.OrthographicCamera(-50, 50, 50, -50, .1, 1000), eye = new THREE.PerspectiveCamera(60, 1, .1, 1000);
  above.position.set(0, 100, 0); above.lookAt(0, 0, 0);
  eye.position.set(0, 1, 60); eye.lookAt(0, 1, 0);
  for (const camera of [above, eye]) {
    expect(layer.within(camera, {x: -.2, y: -.3}, {x: .2, y: .3})).toEqual([1]);
    expect(layer.within(camera, {x: 1, y: 1}, {x: -1, y: -1})).toEqual([1, 2]);
  }
});

test("chosen objects are outlined at their place, and hidden ones as well", () => {
  const layer = shown([1, 10, 5, 0, 0, 1], [2, 50, 5, 0, 0, 1, true], [3, 90, 5, 0, 0, 1]), box = () => {
    const lines = layer.group.getObjectByName("Outlines") as THREE.LineSegments;
    lines.geometry.computeBoundingBox();
    return {count: lines.geometry.getAttribute("position").count, min: lines.geometry.boundingBox!.min.toArray(), max: lines.geometry.boundingBox!.max.toArray()};
  };
  layer.outline([1]);
  expect(box().count).toBe(24);
  [8, 5, -.1].forEach((v, i) => expect(box().min[i]).toBeCloseTo(v, 4));
  [12, 8, .1].forEach((v, i) => expect(box().max[i]).toBeCloseTo(v, 4));
  layer.outline([1, 2]);
  expect(box().count).toBe(48);
  layer.outline([]);
  expect((layer.group.getObjectByName("Outlines") as THREE.LineSegments).visible).toBe(false);
});

test("material batching leaves each wall individually selectable when moved or removed", () => {
  const renderer = {domElement: {height: 800}, extensions: {has: () => true}} as unknown as THREE.WebGLRenderer;
  const layer = studioObjects(renderer);
  const items = Array.from({length: 32}, (_, i) => ({key: "Wall " + i, x: i*10, h: 0, z: 0, yaw: 0, scale: 1}));
  const bank = Object.fromEntries(items.map(({key}) => [key, {...shape, parts: [wall()]}]));
  function show(turn: number) {
    layer.show({turn, packet: packScenery(items, bank), models: turn === 1 ? bank : {}, shapes: turn === 1 ? bank : {},
      ids: Int32Array.from(items, (_, i) => i+1), keys: items.map((_, i) => i), names: items.map(p => p.key),
      poses: Float32Array.from(items.flatMap(p => [p.x, p.h, p.z, p.yaw, p.scale])), hidden: new Uint8Array(items.length), scans: {}});
  }
  show(1);
  expect(layer.group.children[0].children[0]).toBeInstanceOf(THREE.BatchedMesh);
  expect(layer.at(ray(11, 1, 20), Infinity)).toMatchObject({id: 2});
  expect(layer.at(ray(9, 1, 20), Infinity)).toBeNull();
  items[1].x = -20;
  items.pop();
  show(2);
  expect(layer.at(ray(11, 1, 20), Infinity)).toBeNull();
  expect(layer.at(ray(-19, 1, 20), Infinity)).toMatchObject({id: 2});
  expect(layer.at(ray(311, 1, 20), Infinity)).toBeNull();
  expect(layer.at(ray(21, 1, 20), Infinity)).toMatchObject({id: 3});
  layer.dispose();
});

test("the picked tip of a trimmed strip follows its edited faces and releases them on undo",()=>{
  const layer=studioObjects(),key="@land/-7",id=7;
  const shape={size:[1,0,1] as [number,number,number],middle:[-3.5,0,.5],bottom:0};
  const item={key,x:4,h:0,z:0,scale:1,yaw:0};
  const packet=packScenery([item],{[key]:shape});
  function show(h:number,resend=true) {
    const part={position:Float32Array.of(-4,h,0,-4,h,1,-3,h,0),indices:Uint32Array.of(0,1,2),material:{name:"Walk"},
      normal:Float32Array.of(0,1,0,0,1,0,0,1,0),uv:Float32Array.of(0,0,0,1,1,0)};
    layer.show({turn:1,ids:Int32Array.of(id),keys:[0],names:[key],poses:Float32Array.of(4,0,0,0,1),hidden:Uint8Array.of(0),
      packet,models:resend ? {[key]:{parts:[part]}} : {},shapes:{[key]:{...shape,bottom:h}},scans:{}});
  }
  for (const h of [2,3]) {
    show(h);
    expect(layer.at(ray(.2,5,.2,0,-1,0),Infinity)?.h).toBeCloseTo(h,4);
    expect(layer.at(ray(.9,5,.9,0,-1,0),Infinity)).toBeNull();
  }
  const mesh=layer.group.getObjectByName(key) as THREE.Mesh;
  show(3,false);
  expect(layer.at(ray(.2,5,.2,0,-1,0),Infinity)?.h).toBeCloseTo(3,4);
  expect((layer.group.getObjectByName(key) as THREE.Mesh).geometry).toBe(mesh.geometry);
  let disposed=false;
  mesh.geometry.addEventListener("dispose",()=>{ disposed=true; });
  layer.show({turn:2,ids:new Int32Array(),keys:[],names:[],poses:new Float32Array(),hidden:new Uint8Array(),
    packet:packScenery([],{}),models:{},shapes:{},scans:{}});
  expect(disposed).toBe(true);
  layer.dispose();
});

test("fitted panels are picked and outlined at their actual length and bank",()=>{
  const layer=studioObjects();
  const panel=[1.5,.4,0, 0,1,0, 0,0,.5];
  layer.show({turn:1,ids:Int32Array.of(9),keys:[0],names:["rail"],poses:Float32Array.of(0,0,0,0,1),
    panels:new Map([[0,panel]]),hidden:new Uint8Array(1),packet:{batches:[],count:0,trees:0},
    models:{rail:{parts:[wall()]}},shapes:{rail:shape},scans:{}});
  const edge=ray(2.8,3.55,10);
  expect(layer.at(edge,10)?.id).toBe(9);
  expect(layer.at(edge,10)?.way).toBeCloseTo(9.95,4);
  expect(layer.at(edge,9.94)).toBeNull();
  layer.outline([9]);
  const {geometry}=layer.group.getObjectByName("Outlines") as THREE.LineSegments;
  geometry.computeBoundingBox();
  [3,3.8,.05].forEach((s,i)=>expect(geometry.boundingBox!.max.getComponent(i)).toBeCloseTo(s,4));
  layer.dispose();
});

/** Pause the placement worker between requests. The page still draws and picks real meshes. */
function placements() {
  let send:(job:ObjectJob)=>void;
  const next=()=>new Promise<ObjectJob>(resolve=>{ send=resolve; });
  const worker={postMessage:(job:ObjectJob)=>send(job),terminate(){}} as Worker;
  const canvas={dataset:{}} as HTMLCanvasElement;
  let reports=0;
  const noop=()=>{};
  const view=studioTerrain(canvas,{} as THREE.WebGLRenderer,freely(),noop,noop,noop,worker);
  view.show(true);
  function put(h:number,scale=6,previewOf?:object) {
    view.objects({models:[{id:"wall",name:"Wall"}],rows:[[1,0,0,0,0,h,scale],[2,0,40,0,0,h,6]]},undefined,()=>reports++,previewOf);
  }
  function answer({turn,objects}:ObjectJob,first=false) {
    const rows=objects!.rows,items=rows.map(([,,x,z,,h,scale])=>({key:"wall",x,h,z,scale,yaw:0}));
    const face=wall();
    face.material.texture="brick";
    const own:OwnObjects={turn,packet:packScenery(items,{wall:shape}),ids:Int32Array.of(1,2),keys:[0,0],names:["wall"],
      poses:Float32Array.from(items.flatMap(p=>[p.x,p.h,p.z,0,p.scale])),hidden:new Uint8Array(2),
      models:first ? {wall:{parts:[face]}} : {},shapes:first ? {wall:shape} : {},scans:first ? {brick:{width:1,height:1,close(){}}} : {}};
    worker.onmessage!(new MessageEvent("message",{data:{own}}));
  }
  const pick=(x:number,y=1)=>view.own.at(ray(x,y,20),Infinity)?.id;
  function clearing() {
    // When an edit clears a design object, the worker sends the remaining scenery
    // just before the placement, and skips that message when the clearing stays.
    const sown:Sown={packet:packScenery([],{}),layers:[],sources:[],shadows:{pixels:Uint8Array.of(0),width:1,height:1},
      wild:{turn:1,ids:new Int32Array(),keys:[],names:[],poses:new Float32Array(),hidden:new Uint8Array(),
        fixed:new Uint8Array(),models:[],raise:new Float32Array(),layers:[]}};
    worker.onmessage!(new MessageEvent("message",{data:{sown}}));
  }
  async function stroke() {
    const models=[{id:"wall",name:"Wall"}],entries=[{model:"wall",weight:1,minScale:1,maxScale:1}];
    const asked=next(),result=view.strew({models,path:[{x:0,y:0}],options:{entries,radius:5,density:10,spacing:2,seed:1}},true);
    const strewn:StrewnObjects={turn:(await asked).turn,objects:{models,rows:[[1,0,0,0,0,0,1]]},limited:false,
      packet:packScenery([{key:"wall",x:0,h:0,z:0,scale:1,yaw:0}],{wall:shape}),
      models:{wall:{parts:[wall()]}},shapes:{wall:shape},scans:{}};
    worker.onmessage!(new MessageEvent("message",{data:{strewn}}));
    await result;
  }
  return {next,put,answer,pick,view,canvas,clearing,stroke,get reports(){ return reports; }};
}

test("undo and resize supersede a delayed raise before the next Ctrl-click",async()=>{
  const p=placements(),start=p.next();
  p.put(0);
  p.answer(await start,true);
  const raise=p.next();
  p.put(90);
  const high=await raise,resize=p.next();
  p.put(0);
  p.put(0,3);
  p.answer(high);
  expect(p.pick(41)).toBe(2);
  expect(p.pick(41,91)).toBeUndefined();
  expect(p.reports).toBe(1);
  expect(p.canvas.dataset.objects).toBe("pending");
  const latest=await resize;
  expect(latest.objects!.rows[0][6]).toBe(3);
  // A terrain rebuild can deliver another placement from the previous turn.
  p.answer(high);
  expect(p.pick(41)).toBe(2);
  p.answer(latest);
  expect(p.pick(4)).toBe(1);
  expect(p.pick(8)).toBeUndefined();
  expect(p.pick(41)).toBe(2);
  expect(p.canvas.dataset.objects).toBe("2");
  expect(p.reports).toBe(2);
  p.view.dispose();
});

test("a superseded first placement supplies its model and texture to the latest one",async()=>{
  const p=placements();
  await p.stroke();
  const start=p.next();
  p.put(90);
  const high=await start,undo=p.next();
  p.put(0);
  p.clearing();
  p.answer(high,true);
  expect(p.view.own.count).toBe(0);
  expect(p.canvas.dataset.instances).toBeUndefined();
  expect(p.canvas.dataset.strewn).toBe("1");
  p.answer(await undo);
  expect(p.canvas.dataset.strewn).toBe("0");
  expect(p.canvas.dataset.instances).toBe("0");
  expect(p.pick(41)).toBe(2);
  const mesh=p.view.own.group.getObjectByName("wall") as THREE.Mesh<THREE.BufferGeometry,THREE.MeshLambertMaterial>;
  expect(mesh.material.map?.image).toMatchObject({width:1,height:1});
  p.view.dispose();
});

test("a continuous drag draws intermediate positions until Escape, even with another drag and redo",async()=>{
  const p=placements(),drag={},start=p.next();
  p.put(10,6,drag);
  const early=await start,move=p.next();
  p.put(40,6,drag);
  p.answer(early,true);
  expect(p.pick(41,11)).toBe(2);
  expect(p.canvas.dataset.objects).toBe("pending");
  const later=await move,release=p.next();
  // Escape cancels the gesture. A new drag can start from the very same layout.
  p.put(0);
  p.put(3,6,drag);
  p.answer(later);
  expect(p.pick(41,41)).toBeUndefined();
  p.answer(await release);
  expect(p.pick(41,4)).toBe(2);
  expect(p.pick(41)).toBeUndefined();
  const redo=p.next();
  p.put(90);
  p.answer(await redo);
  expect(p.pick(41,91)).toBe(2);
  expect(p.canvas.dataset.objects).toBe("2");
  p.view.dispose();
});
