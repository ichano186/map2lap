import {expect,test} from "bun:test";
import {add,blank,movePoint,patch as patchRoad,trace,type Layout} from "../layout";
import {profile} from "../profile";
import {CLEAR,ribbon} from "../road";
import {shapeTerrain,terrainSites} from "../terrain";
import {terrainSampler} from "../scenery";
import {setStructure,ROOF} from "../bridges";
import {measuredTerrain,terrainFor,DEFAULT_TERRAIN,worldDefaults} from "../landscape";
import {DEFAULT_DESIGN} from "../fastDesign";
import {freshTile,TILE} from "../sculpt/relief";
import {trackScene} from "../export/scene";
import {physicalGround} from "../export/grip";
import {encodeTile,readTile} from "./map";
import {heightTriangles} from "./triangles";
import {decode,edit,encode,history} from "../project";
import {attachPictures,groundImage,packPictures} from "../ground/pictures";
import {attachScene} from "../objects/initial";
import {decodeScenery,packScene} from "../objects/sceneryResource";
import type {Kit} from "../model";

function patch(z:number,step=2) {
  const across=4,down=4,values=Float32Array.from({length:25},(_,i)=>10.000037+i/10);
  const faces=Uint8Array.from({length:16},(_,i)=>(i%2 ? 3 : 12)|(i%3)<<4|((i+1)%3)<<6);
  return encodeTile({x:0,z,across,down,step,values,faces,edges:new Float32Array(),triangles:new Uint32Array()});
}
function drawing(z=0,tiles=[patch(9)]) {
  return add({...blank(),width:4,heightMap:{tiles}},[{x:-60,y:z},{x:60,y:z}]);
}
function build(plan:Layout,checked?:(key:string,x:number,z:number)=>void) {
  const path=trace(plan),road=ribbon(plan,path,profile(plan,path)),settings=terrainFor(plan);
  const sites=terrainSites(road,settings.width,plan.fastDesign,plan.sculpt,measuredTerrain(plan),
    !("enabled" in settings) && !!settings.widthEdited);
  if (checked) for (const key of ["tube","deck"] as const) {
    const field=sites[key];
    if (field) sites[key]=(x,z,...rest)=>{ checked(key,x,z); return field(x,z,...rest); };
  }
  return shapeTerrain(sites,settings);
}
function tuples(p:Float32Array,t:Uint32Array,grip?:Uint8Array) {
  const out:string[]=[];
  for (let k=0;k<t.length;k+=3) {
    const points=[t[k],t[k+1],t[k+2]].map(i=>p.subarray(3*i,3*i+3).join(",")).sort();
    out.push(points.join("/")+":"+grip?.[k/3]);
  }
  return out.sort();
}
const top=(land:ReturnType<typeof build>)=>tuples(land.positions,land.triangles.subarray(0,land.bedStart),land.grip);
test("ground edits lift tilted objects and side street markings by the same amount, with their original offsets",async()=>{
  const ground="b".repeat(64),scenery="a".repeat(64),kit:Kit={models:{},sheets:{}};
  const part={position:Float32Array.of(3,10.02,13,3,10.02,14,4,10.02,13),
    normal:Float32Array.of(0,1,0,0,1,0,0,1,0),indices:Uint32Array.of(0,1,2),
    uv:Float32Array.of(1,0,0,0,1,1),material:{name:"Stripe"}};
  const picture=packPictures({tiles:[{material:1,uv:[1,1,0,0]}],sheets:{[groundImage(1)]:new Blob(["map"])},patches:{},details:[part]});
  const objects=packScene({models:[{name:"Plant",layer:"props",parts:[part]}],
    sheets:{},keys:Uint32Array.of(0,0),poses:Float32Array.of(3.2,9.7,13.4,0,1,.1,.2,1,5,10,16,0,1,0,0,1)});
  await attachPictures(kit,ground,async()=>picture);
  await attachScene(kit,scenery,async()=>decodeScenery(scenery,objects));
  const tile=readTile(patch(9)); tile.values.fill(10);
  const plan={...drawing(0,[encodeTile(tile)]),looks:{gate:"none" as const},resources:{ground,scenery}};
  const brush=freshTile();
  for (const i of [13*TILE+3,14*TILE+3,13*TILE+4,14*TILE+4]) { brush.w[i]=255; brush.d[i]=13; }
  const get=(paint:boolean)=>{
    const {meshes}=trackScene({...plan,sculpt:paint ? {tiles:{"0,0":brush}} : undefined},kit,8);
    const poses=meshes.find(m=>m.name==="Plant")!.matrices!;
    const stripe=meshes.find(m=>m.name==="Pavement detail")!.parts[0];
    return {poses,h:stripe.position.filter((_,i)=>i%3===1)};
  };
  const before=get(false),after=get(true);
  expect(before.poses[13]).toBeCloseTo(9.7);
  expect(after.poses[13]).toBeCloseTo(12.7);
  expect(after.poses.filter((_,i)=>i!==13)).toEqual(before.poses.filter((_,i)=>i!==13));
  expect(after.h).toEqual(Float32Array.of(13.02,13.02,13.02));
  expect(get(false)).toEqual(before);
});
test("narrow terrain hides only the objects outside it, trims street detail with its UVs and grows back intact",async()=>{
  const ground="7".repeat(64),scenery="8".repeat(64),kit:Kit={models:{},sheets:{}};
  const part={position:Float32Array.of(3,10,20,3,10,24,7,10,20),
    normal:Float32Array.of(0,1,0,0,1,0,0,1,0),indices:Uint32Array.of(0,1,2),
    uv:Float32Array.of(0,0,0,1,1,0),material:{name:"Mark"}};
  const picture=packPictures({tiles:[{material:1,uv:[1,1,0,0]}],sheets:{[groundImage(1)]:new Blob(["map"])},patches:{},details:[part]});
  const objects=packScene({models:[{name:"House",layer:"buildings",building:true,parts:[part]}],
    sheets:{},keys:Uint32Array.of(0,0),poses:Float32Array.of(3,10,25,0,1,0,0,1,5,10,19,0,1,0,0,1)});
  await attachPictures(kit,ground,async()=>picture);
  await attachScene(kit,scenery,async()=>decodeScenery(scenery,objects));
  const plan={...drawing(0,[patch(18)]),looks:{gate:"none" as const},resources:{ground,scenery}};
  const cut={...plan,terrain:{...DEFAULT_TERRAIN,width:20,widthEdited:true as const}};
  for (const kind of ["ac","glb"] as const) {
    const show=(p:Layout)=>{
      const {meshes}=trackScene(p,kit,8,kind);
      return {poses:meshes.find(m=>m.name==="House")?.matrices,detail:meshes.find(m=>m.name==="Pavement detail")?.parts[0]};
    };
    const all=show(plan),narrow=show(cut);
    expect(all.poses).toHaveLength(32);
    expect(narrow.poses).toHaveLength(16);
    expect(narrow.poses?.[14]).toBe(19);
    const {position,indices,uv}=narrow.detail!;
    expect(indices).toHaveLength(6);
    expect(Math.max(...Array.from(indices,i=>position[3*i+2]))).toBe(22);
    expect(Math.max(...Array.from(indices,i=>uv[2*i+1]))).toBe(.5);
    expect(show(plan)).toEqual(all);
  }
});
test("the cut preserves tile runs, pictures and each wheel surface through a brush edit and export",async()=>{
  const tiles=[patch(9),patch(30,1)];
  const initial=drawing(0,tiles),ground="e".repeat(64),kit:Kit={models:{},sheets:{}};
  const sheet=new Blob(["image"]),pictures=packPictures({tiles:tiles.map((_,material)=>({material,uv:[.01,.01,0,0]})),
    sheets:{[groundImage(0)]:sheet,[groundImage(1)]:sheet},patches:{},details:[]});
  await attachPictures(kit,ground,async()=>pictures);
  for (const sculpt of [undefined,{tiles:{"0,0":freshTile()}}]) {
    const plan={...initial,sculpt,looks:{gate:"none" as const},resources:{ground}};
    const land=build(plan);
    expect(land.tileEnds?.length).toBe(2);
    expect(land.tileEnds?.[1]).toBe(land.bedStart);
    for (const kind of ["ac","glb"] as const) {
      const mesh=trackScene(plan,kit,8,kind).meshes[1];
      expect(mesh.parts.map(p=>p.material.texture)).toEqual([groundImage(0),groundImage(1)]);
      expect(mesh.parts.flatMap(p=>tuples(p.position,p.indices,p.grip)).sort()).toEqual(top(land));
      for (const p of mesh.parts) expect(p.uv[1]).toBeCloseTo(p.position[2]/100);
    }
  }
});
test("the ordinary land uses every original triangle, diagonal and height away from the road",()=>{
  const tiles=[patch(9),patch(30,1)];
  const expected=tiles.flatMap(s=>{const f=heightTriangles(readTile(s));return tuples(f.position,f.indices,f.grip);});
  const plan=decode(encode(drawing(0,tiles)));
  expect(top(build(plan))).toEqual(expected.sort());
  const scene=trackScene({...plan,looks:{gate:"none"}},{models:{},sheets:{}},8);
  const part=scene.meshes[1].parts[0];
  expect(tuples(part.position,part.indices,part.grip)).toEqual(expected);
  expect(physicalGround(scene.meshes[1]).map(m=>m.name)).toEqual(["1GRASS_studio","1ROAD_ground_studio","1GRAVEL_ground_studio"]);
});
test("a road splits measured facets at its edges, without covering or missing a strip",()=>{
  const land=build(drawing(4.25,[patch(0)]));
  const {positions:p,triangles:t,bedStart,grip}=land;
  expect(grip?.length).toBe(bedStart/3);
  let area=0,ends=0;
  for (let k=0;k<bedStart;k+=3) {
    const a=3*t[k],b=3*t[k+1],c=3*t[k+2];
    const size=((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]))/2;
    expect(size).toBeGreaterThan(0);
    area+=size;
    for (const i of [a,b,c]) {
      expect(p[i+2]<=2.25 || p[i+2]>=6.25).toBe(true);
      if (p[i+2]===2.25 || p[i+2]===6.25) {expect(p[i+1]).toBe(0); ends++;}
    }
  }
  expect(ends).toBeGreaterThan(6);
  expect(area).toBeCloseTo(32,5);
});
test("a diagonal cut still faces upwards at the precision used by WebGL and AC",()=>{
  const tile=encodeTile({x:0,z:0,step:2,across:8,down:8,values:new Float32Array(81),faces:new Uint8Array(64).fill(3),
    edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=add({...blank(),width:4,heightMap:{tiles:[tile]}},[{x:-40,y:-32},{x:40,y:48}]);
  const {positions:p,triangles:t,bedStart}=build(plan);
  for (let k=0;k<bedStart;k+=3) {
    const a=3*t[k],b=3*t[k+1],c=3*t[k+2];
    expect((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])).toBeGreaterThan(0);
  }
});
test("the ordinary one-metre sculpt layer rests on measured terrain, including between two samples",()=>{
  const plan=drawing(), tile=freshTile();
  tile.w[13*TILE+3]=255; tile.d[13*TILE+3]=15;
  const before=top(build(plan));
  const changed=decode(encode({...plan,sculpt:{tiles:{"0,0":tile}}}));
  const {positions:p,triangles:t,bedStart}=build(changed);
  expect(t.subarray(0,bedStart).some(i=>p[3*i]===3 && p[3*i+1]===15 && p[3*i+2]===13)).toBe(true);
  expect(top(build(plan))).toEqual(before);
  expect(changed.heightMap).toEqual(plan.heightMap!);
});
test("repeated strokes keep the bridge and tunnel clearances until a structure or its ground changes",()=>{
  const path=add({...blank(),width:4,heightMap:{tiles:[patch(9),patch(135)]}},
    [-180,-60,0,60,180].map(x=>({x,y:0})));
  const plan=setStructure(setStructure(path,1,"bridge"),2,"tunnel");
  function lift(h:number) {
    const tile=freshTile();
    tile.d[11*TILE+3]=h;
    return {...plan,sculpt:{tiles:{"0,2":tile}}};
  }
  const touched=new Set<number>(),before=build(plan),first=build(lift(5),(_key,_x,z)=>touched.add(Math.floor(z/TILE))),next=build(lift(7));
  expect([...touched]).toEqual([2]);
  expect(next.positions).not.toEqual(first.positions);
  expect(first.sculpted!.floor!.length).toBeGreaterThan(before.sculpted!.floor!.length);
  expect(next.sculpted!.floor).toBe(first.sculpted!.floor!);
  expect(next.sculpted!.roof).toBe(first.sculpted!.roof!);
  const moved={...lift(7),nodes:plan.nodes.map((n,i)=>i===2 ? {...n,y:12} : n)};
  const fresh=(p:Layout)=>build({...p,heightMap:{tiles:p.heightMap!.tiles}});
  const higher={...plan,nodes:plan.nodes.map((n,i)=>i===2 ? {...n,clear:11} : n)};
  const hills={...plan,terrain:{...DEFAULT_TERRAIN,form:"hills" as const}};
  for (const p of [moved,lift(7),plan,higher,plan,hills,plan,setStructure(plan,1,undefined),setStructure(plan,2,undefined)]) {
    const a=build(p),b=fresh(p);
    expect(a.positions).toEqual(b.positions);
    expect(a.sculpted!.roof).toEqual(b.sculpted!.roof!);
    expect(a.sculpted!.floor).toEqual(b.sculpted!.floor!);
  }
});
test("moving one bridge and undoing it leaves the clearance near the other bridge untouched",()=>{
  const tiles=[-278,260].map(x=>encodeTile({...readTile(patch(9)),x}));
  const path=add({...blank(),width:4,heightMap:{tiles}},[-380,-300,-220,0,220,300,380].map(x=>({x,y:0})));
  const plan=setStructure(setStructure(path,1,"bridge"),4,"bridge");
  build(plan);
  for (const p of [movePoint(plan,1,{x:-300,y:2}),plan]) {
    const checked=[0,0];
    const land=build(p,(_key,x)=>checked[Number(x>0)]++);
    expect(checked[0]).toBeGreaterThan(1);
    expect(checked[1]).toBeLessThanOrEqual(1); // The centre bounds every vertex in the distant tile.
    expect(land.sculpted!.roof).toEqual(build({...p,heightMap:{tiles}}).sculpted!.roof!);
  }
});
test("a tunnel's changed bank invalidates its cover without remeasuring the same bridge",()=>{
  const path=add({...blank(),width:4,heightMap:{tiles:[patch(9)]}},[-180,-60,0,60,180].map(x=>({x,y:0})));
  const plan=setStructure(setStructure(path,1,"bridge"),2,"tunnel");
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  const sites=terrainSites(surface,120,undefined,undefined,plan.heightMap);
  const a=shapeTerrain(sites,DEFAULT_TERRAIN),b=shapeTerrain({...sites,lean:1},DEFAULT_TERRAIN);
  expect(a.sculpted!.floor).not.toEqual(b.sculpted!.floor!);
  expect(a.sculpted!.roof).toBe(b.sculpted!.roof!);
});
test("reading a brush stroke skips distant ground but includes the metre across a tile border",()=>{
  const plan=drawing(0,[patch(9),patch(127.5)]),brush=freshTile();
  brush.d[3]=5;
  const read=new Set<string>(),tiles=new Proxy({"0,2":brush},{get(target,key){
    if (typeof key==="string") read.add(key);
    return Reflect.get(target,key);
  }});
  const land=build({...plan,sculpt:{tiles}});
  expect(read.has("0,0")).toBe(false);
  expect(read.has("0,2")).toBe(true);
  const at=land.distances.findIndex((_d,i)=>land.positions[i*3]===3 && land.positions[i*3+2]===127.5);
  expect(at).toBeGreaterThan(-1);
  expect(land.positions[3*at+1]-land.sculpted!.base[at]).toBeCloseTo(2.5);
});
test("only an explicit width clips the initial terrain, and Undo can reuse the complete map",()=>{
  const plan=drawing(0,[patch(12),patch(155)]),before=top(build(plan));
  expect(before).toHaveLength(64);
  const cut={...plan,terrain:{...DEFAULT_TERRAIN,width:20,widthEdited:true as const}};
  expect(top(build(cut))).toEqual(top(build(drawing(0,[patch(12)]))));
  expect(top(build(plan))).toEqual(before);
});
test("a generated landscape depends only on the ordinary Studio recipe",()=>{
  const design={...DEFAULT_DESIGN,world:"alpine" as const,generated:{...worldDefaults("alpine"),enabled:true}};
  const plan={...drawing(),fastDesign:design};
  expect(build(plan).positions).toEqual(build({...plan,heightMap:undefined}).positions);
});

test("a tunnel replaces the duplicate floor between its walls and leaves a real mountain above its roof",()=>{
  function portal(h:number) {
    const across=80,down=16;
    const tile=encodeTile({x:-40,z:-8,across,down,step:1,values:new Float32Array((across+1)*(down+1)).fill(h),
      faces:new Uint8Array(across*down).fill(3),edges:new Float32Array(),triangles:new Uint32Array()});
    const road=add({...blank(),width:6,heightMap:{tiles:[tile]}},[-100,-30,30,100].map(x=>({x,y:0})));
    return setStructure(setStructure(road,0,"bridge"),1,"tunnel");
  }
  const floor=(plan:Layout)=>{
    const land=build(plan);
    return terrainSampler({...land,triangles:land.triangles.subarray(0,land.bedStart),verges:undefined});
  };
  const exposed=portal(0),saved=encode(exposed);
  for (const plan of [exposed,decode(saved),{...exposed,fastDesign:{...DEFAULT_DESIGN,world:"favelas" as const}}]) {
    const h=floor(plan);
    for (let x=-29.5;x<30;x++) {
      for (const z of [-2,0,2]) expect(h(x,z)).toBeGreaterThan(CLEAR+ROOF);
      expect(h(x,6)).toBe(0);
    }
  }
  const brush=freshTile();
  brush.d.fill(1);
  expect(floor({...exposed,sculpt:{tiles:{"0,0":brush}}})(10,1)).toBeGreaterThan(7);
  brush.d.fill(-10);
  expect(floor({...exposed,sculpt:{tiles:{"0,0":brush}}})(10,1)).toBeGreaterThan(CLEAR+ROOF);
  expect(encode(exposed)).toBe(saved);
  expect(floor(portal(CLEAR+ROOF-.05))(0,0)).toBeGreaterThan(CLEAR+ROOF);
  const mountain=floor(portal(15));
  expect(mountain(0,0)).toBe(15);
  for (const x of [-29,29]) expect(mountain(x,0)).toBeGreaterThan(CLEAR+ROOF);
  const uncovered=setStructure(exposed,1,undefined);
  expect(floor(uncovered)(0,5)).toBe(0);
  expect(floor(exposed)(0,0)).toBeGreaterThan(CLEAR+ROOF);
});

test("the open part of a tunnel is clear without cutting away a mountain over its other half",()=>{
  const across=100,down=16,values=new Float32Array((across+1)*(down+1));
  for (let i=0;i<values.length;i++) if (i%(across+1)>=50) values[i]=19;
  const tile=encodeTile({x:-50,z:-8,across,down,step:1,values,faces:new Uint8Array(across*down).fill(3),
    edges:new Float32Array(),triangles:new Uint32Array()});
  const road=add({...blank(),width:6,heightMap:{tiles:[tile]}},[-100,-40,40,100].map(x=>({x,y:0})));
  const plan=setStructure(road,1,"tunnel"),land=build(plan);
  const height=terrainSampler({positions:land.positions,triangles:land.triangles.subarray(0,land.bedStart)});
  expect(height(-22,0)).toBeGreaterThan(CLEAR+ROOF);
  expect(height(22,0)).toBe(19);
  for (let x=-39;x<40;x++) expect(height(x,0) ?? Infinity).toBeGreaterThan(5.5);
});

test("moving a measured bridge into a bank clears only its new footprint and Undo restores the bank",()=>{
  const across=100,down=32,values=new Float32Array((across+1)*(down+1));
  for (let i=0;i<values.length;i++) values[i]=Math.floor(i/(across+1))>=22 ? 1 : -8;
  const tile=encodeTile({x:-50,z:-16,across,down,step:1,values,faces:new Uint8Array(across*down).fill(3),
    edges:new Float32Array(),triangles:new Uint32Array()});
  const base=add({...blank(),width:6,heightMap:{tiles:[tile]}},[-100,-40,40,100].map(x=>({x,y:0})));
  const rows=Array.from({length:41},(_,i)=>[-40+i*2,0,0,null,6,0] as const);
  const road=setStructure(patchRoad(base,1,{curve:{kind:"band",rows}}),1,"bridge");
  const changed=movePoint(movePoint(road,1,{x:-40,y:10}),2,{x:40,y:10});
  const state=edit(history(road),{commit:changed});
  const height=(p:Layout)=>terrainSampler(build(p));
  expect(height(road)(0,10)).toBe(1);
  for (const p of [state.saved,decode(encode(state.saved))]) {
    const at=height(p);
    expect(at(0,10)!).toBeLessThan(0);
    expect(at(0,16)).toBe(1);
    expect(at(0,0)).toBe(-8);
  }
  expect(height(edit(state,"undo").saved)(0,10)).toBe(1);
});

test("a missing survey face inside an existing portal does not lower its sides",()=>{
  function portal(hole:boolean) {
    const across=80,down=16,faces=new Uint8Array(across*down).fill(3);
    if (hole) for (const z of [7,8]) faces.fill(0,z*across+11,z*across+15);
    const tile=encodeTile({x:-40,z:-8,across,down,step:1,values:new Float32Array((across+1)*(down+1)).fill(15),
      faces,edges:new Float32Array(),triangles:new Uint32Array()});
    const road=add({...blank(),width:6,heightMap:{tiles:[tile]}},[-100,-30,30,100].map(x=>({x,y:0})));
    return top(build(setStructure(road,1,"tunnel")));
  }
  expect(portal(true)).toEqual(portal(false));
});
