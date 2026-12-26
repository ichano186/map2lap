import {expect, test} from "bun:test";
import {add, blank, trace} from "../layout";
import {DEFAULT_TERRAIN} from "../landscape";
import {encodeTile} from "../measured/map";
import type {Kit} from "../model";
import {profile} from "../profile";
import {ribbon} from "../road";
import {heightChange, landOf, type Ground, type Placement} from "../scenery";
import {BLOCK} from "../sculpt/finer";
import {prepareBrush} from "../sculpt/painter";
import {freshTile, TILE} from "../sculpt/relief";
import {shapeTerrain, terrainSites} from "../terrain";
import {asphalt,occupied} from "./clearance";
import {sitesOf} from "./generated";
import * as placement from "./place";

const measured = {tiles: [0, 96, 192, 288].map(x => encodeTile({
  x, z: 0, across: 48, down: 48, step: 2, values: new Float32Array(49*49).fill(5),
  faces: new Uint8Array(48*48).fill(3), edges: new Float32Array(), triangles: new Uint32Array(),
}))};
const id="tree/oak",tree:Kit["models"][string]={size:[4,7,4],bottom:0,parts:[],tree:{name:"oak",width:1}};
const bank={[id]:tree};
const items:Placement[]=[12,108,257,353].map(x=>({key:id,ref:id,x,z:14,h:5,yaw:0,scale:1}));
function build(z:number,raise=0) {
  const plan=add({...blank(),width:6},[{x:-60,y:z},{x:70,y:z}]),path=trace(plan);
  const tile=freshTile();
  tile.d[14*TILE+12]=5+raise;
  tile.w[14*TILE+12]=255;
  const sculpt=raise ? {tiles:{"0,0":tile}} : undefined;
  const sites=terrainSites(ribbon(plan,path,profile(plan,path)),120,undefined,sculpt,measured);
  const mesh=shapeTerrain(sites,DEFAULT_TERRAIN);
  mesh.sculpted=prepareBrush(mesh.sculpted!,mesh.positions,mesh.triangles);
  return {sites,mesh};
}

function reading(mesh:Ground) {
  let reads=0;
  const triangles=new Proxy(mesh.triangles,{get:(a,k)=>{if (k!=="length") reads++;return Reflect.get(a,k);}});
  return {reads:()=>reads,mesh:{...mesh,triangles} as Ground};
}

test("an empty own list reads no terrain and one tree reads only local face blocks",()=>{
  const {sites,mesh}=build(-30);
  const watch=reading(mesh),place=placement.objectPlacer(sites,watch.mesh,bank);
  place({models:[],rows:[]});
  expect(watch.reads()).toBe(0);
  const {poses}=place({models:[{id,name:id}],rows:[[1,0,12,14,0,0,1]]});
  expect(poses[1]).toBe(5);
  expect(watch.reads()).toBeLessThan(mesh.triangles.length/3);
});

test("reusing distant feet keeps their exact poses through road edits, undo and successive brush strokes",()=>{
  const record=placement.standingSurvey();
  const all=sitesOf(items);
  const sample=(z:number,raise=0)=>{
    const {mesh,sites}=build(z,raise);
    const seen=record(items,all,sites,mesh,bank);
    expect(seen).toEqual(placement.standings(items,all,sites,mesh,bank));
    return seen;
  };
  const open=sample(-30);
  expect(open[0].loose).toBe(true);
  const moved=sample(14);
  expect(moved[0].loose).toBe(false);
  expect(moved[3]).toBe(open[3]);
  const undo=sample(-30);
  expect(undo).toEqual(open);
  const up=sample(-30,2),higher=sample(-30,3);
  expect(up[0].pose.raise).toBe(-2);
  expect(higher[0].pose.raise).toBe(-3);
  expect(higher[3]).toBe(open[3]);
  expect(sample(-30)).toEqual(open);
});

test("a bridge can block a standing tree without recutting its plot, including after the bridge moves away",()=>{
  const record=placement.standingSurvey();
  const {mesh,sites}=build(-30),all=sitesOf(items);
  const under={...sites,points:sites.points.map(p=>({...p,z:p.z+44,h:10}))};
  const open=record(items,all,sites,mesh,bank);
  const blocked=record(items,all,under,mesh,bank);
  expect(blocked).toEqual(placement.standings(items,all,under,mesh,bank));
  expect(blocked[0].loose).toBe(false);
  expect(blocked[3]).toBe(open[3]);
  expect(record(items,all,sites,mesh,bank)).toEqual(open);
});

test("a replacement model, shifted site number and a new height never take a stale standing",()=>{
  const record=placement.standingSurvey(),{mesh,sites}=build(-30);
  const all=sitesOf(items),open=record(items,all,sites,mesh,bank);
  expect(record(items,all,sites,mesh,{})[0].loose).toBe(false);
  expect(record(items,all,sites,mesh,bank)).toEqual(open);
  const shifted=[items[1],items[0],items[2],{...items[3],h:8}];
  expect(record(shifted,sitesOf(shifted),sites,mesh,bank)).toEqual(placement.standings(shifted,sitesOf(shifted),sites,mesh,bank));
});

test("seating feet across neighbouring squares reads a shared ground block only once",()=>{
  const {mesh}=build(-30),watch=reading(mesh),local=landOf(watch.mesh);
  // One foot per square on a two-metre grid. Besides the index only the triangles
  // under those few feet are needed, even when a row straddles several squares.
  for (let x=31;x<384;x+=64) for (let z=31;z<96;z+=64) expect(local(x,z)).toBe(5);
  expect(watch.reads()).toBeLessThan(mesh.triangles.length);
});

test("overlapping floors keep mesh order through the high bit and a partial last block",()=>{
  const {mesh}=build(-30),faces=BLOCK+32;
  const positions=new Float32Array(9*faces),distances=new Float32Array(3*faces);
  const triangles=Uint32Array.from(distances,(_,i)=>i);
  for (let h=0;h<faces;h++) positions.set([0,h,0,2,h,0,0,h,2],9*h);
  const sculpted=prepareBrush(mesh.sculpted!,positions,triangles);
  const floor=landOf({...mesh,positions,triangles,distances,sculpted,verges:[]} as Ground);
  expect(floor(.5,.5)).toBe(faces-1);
  // A road bed in the highest mask bit rules out the plot even with other faces above it.
  distances[3*63]=-1;
  expect(floor(.5,.5)).toBeNull();
});

test("the prepared local index preserves ordered heights and the road bed at block and cell boundaries",()=>{
  const {mesh}=build(14),local=landOf(mesh),full=landOf({...mesh,sculpted:undefined});
  for (let x=0;x<=384;x+=2) for (let z=0;z<=96;z+=2) expect(local(x,z)).toBe(full(x,z));
});

test("one brush tile indexes only incident faces for the height change of existing objects",()=>{
  const {sites,mesh}=build(-30,2);
  let reads=0;
  const triangles=new Proxy(sites.triangles,{get:(a,k)=>{
    if (k==="subarray") return (i:number,j:number)=>new Proxy(a.subarray(i,j),{get:(b,p)=>{ reads++;return Reflect.get(b,p);}});
    if(k!=="length") reads++;
    return Reflect.get(a,k);
  }});
  const moved=heightChange({...sites,triangles} as typeof sites,mesh)!;
  expect(moved(12,14)).toBe(2);
  expect(moved(353,14)).toBeNull();
  expect(reads).toBeLessThan(triangles.length);
});

test("the changed corner of a wide foundation reaches a neighbour even when its centre is unchanged",()=>{
  const record=placement.standingSurvey(),hotel="map2lap/house";
  const houses={["own/"+hotel]:{size:[230,8,4] as [number,number,number],bottom:0,parts:[],guest:{name:"Hotel",solid:true,building:true,missing:false}}};
  const item=[{key:"own/"+hotel,ref:hotel,x:127,z:14,h:5,yaw:0,scale:1}];
  const all=sitesOf(item),a=build(-30),b=build(-30,2);
  const old=record(item,all,a.sites,a.mesh,houses);
  const changed=record(item,all,b.sites,b.mesh,houses);
  expect(changed).toEqual(placement.standings(item,all,b.sites,b.mesh,houses));
  expect(changed[0].pose.raise).not.toBe(old[0].pose.raise);
});

test("an upright tree touches asphalt only at the trunk and needs no horizontal box",()=>{
  let reads=0;
  const thin={...tree,get middle():number[]{reads++;return [1,2,3];}};
  const heights:number[]=[];
  const base=items[0];
  const at=(x:number,z:number,low:number,high:number)=>{
    expect([x,z]).toEqual([base.x,base.z]);
    heights.push(low,high);
    return false;
  };
  expect(occupied(base,thin,at)).toBe(false);
  expect(heights).toEqual([5,12]);
  expect(reads).toBe(0);
  expect(occupied(base,thin,at,.3)).toBe(false);
  expect(reads).toBeGreaterThan(0);
});

test("the next placement survey shares the face index, not its heights or road bed",()=>{
  const {mesh:source}=build(-30);
  const mesh={...source,positions:source.positions.slice(),distances:source.distances.slice()},watch=reading(mesh);
  const height=landOf(watch.mesh);
  expect(height(12.5,14.5)).toBe(5);
  const first=watch.reads();
  // Same mesh, new search and changed values. Only the XZ index is shared.
  for (let k=1;k<mesh.positions.length;k+=3) mesh.positions[k]+=3;
  const next=landOf(watch.mesh);
  expect(next(12.5,14.5)).toBe(8);
  expect(watch.reads()-first).toBeLessThan(first/2);
  mesh.distances.fill(-1);
  expect(next(12.5,14.5)).toBeNull();
});

test("widely scattered faces stay cheap even when a block barely fits the broad index",()=>{
  // Each set of 256 faces spans fourteen 64 m cells in either direction.
  // The repeated layers also check the order of the candidate list.
  const {mesh}=build(-30),faces=BLOCK*4;
  const positions=new Float32Array(9*faces),distances=new Float32Array(3*faces);
  const triangles=Uint32Array.from(distances,(_,i)=>i);
  for (let i=0;i<faces;i++) {
    const x=(i%16)*56,z=(Math.floor(i/16)%16)*56,h=Math.floor(i/BLOCK);
    positions.set([x,h,z,x+2,h,z,x,h,z+2],9*i);
  }
  const sculpted=prepareBrush(mesh.sculpted!,positions,triangles);
  const watch=reading({...mesh,positions,triangles,distances,sculpted,verges:[]} as Ground);
  const height=landOf(watch.mesh);
  height(.5,.5);
  const before=watch.reads();
  for (let x=0;x<16;x++) for (let z=0;z<16;z++) expect(height(56*x+.5,56*z+.5)).toBe(3);
  // Three index reads for the hit and three for the bed. A few nearby misses fit too.
  expect(watch.reads()-before).toBeLessThan(10*faces);
});

test("distant standing objects only need their common reach, not every box and road sample",()=>{
  const {mesh,sites}=build(-30);
  const props=items.map(p=>({...p,key:"bench",ref:"bench"}));
  let reads=0;
  const bench={size:[3,2,1] as [number,number,number],bottom:0,parts:[],get middle(){reads++;return [1,0,0];}};
  const seen=placement.standings(props,sitesOf(props),sites,mesh,{bench});
  expect(seen.every(p=>p.loose)).toBe(true);
  // One read per foot, one to find the radius of all benches.
  expect(reads).toBeLessThanOrEqual(props.length+1);
});

test("the asphalt search skips empty ground between bends and includes neighbouring and very long faces",()=>{
  const rows=(...pairs:number[][])=>pairs.flatMap(([x,z])=>[0,6].map(w=>({x:x+w,z,h:3})));
  const road=asphalt({points:rows([0,0],[0,96],[96,96]),lanes:[]});
  expect(road.reaches(80,40,5)).toBe(false);
  expect(road.reaches(28,40,22)).toBe(true);
  expect(road.reaches(28,40,10000)).toBe(true);
  const diagonal=asphalt({points:rows([-210,-210],[210,210]),lanes:[]});
  expect(diagonal.reaches(0,0,1)).toBe(true);
  expect(diagonal(0,0)).toContain(3);
});

test("the same brush bounds cannot lend face masks to a different mesh",()=>{
  const {mesh}=build(-30),positions=new Float32Array(9*BLOCK),distances=new Float32Array(3*BLOCK);
  const triangles=Uint32Array.from(distances,(_,i)=>i);
  for (let i=0;i<BLOCK;i++) {
    const x=i ? 24 : 0;
    positions.set([x,i,0,x+2,i,0,x,i,2],9*i);
  }
  const sculpted=prepareBrush(mesh.sculpted!,positions,triangles);
  const floor={...mesh,positions,triangles,distances,sculpted,verges:[]} as Ground;
  expect(landOf(floor)(.5,.5)).toBe(0);
  const reordered=triangles.slice();
  reordered.set([3,4,5,0,1,2]);
  expect(landOf({...floor,triangles:reordered})(.5,.5)).toBe(0);
  const moved=positions.slice();
  moved[0]=24; moved[3]=26; moved[6]=24;
  moved[9]=0; moved[12]=2; moved[15]=0;
  expect(landOf({...floor,positions:moved,triangles:reordered})(.5,.5)).toBe(1);
});

test("a scattered strip at a block boundary costs no face tests across empty valleys",()=>{
  // Cliff grouping can collect faces from both ends of a pass in one block.
  // Leave a gap that is wider than a brush tile even in its first mask column.
  const {mesh}=build(-30),faces=BLOCK*4;
  const positions=new Float32Array(9*faces),distances=new Float32Array(3*faces);
  const triangles=Uint32Array.from(distances,(_,i)=>i);
  for (let i=0;i<faces;i++) {
    const x=i%2 ? 4096 : 0,z=i%4<2 ? 0 : 4;
    positions.set([x,i,z,x+2,i,z,x,i,z+2],9*i);
  }
  const sculpted=prepareBrush(mesh.sculpted!,positions,triangles);
  const watch=reading({...mesh,positions,triangles,distances,sculpted,verges:[]} as Ground);
  const height=landOf(watch.mesh);
  expect(height(.5,.5)).toBe(faces-4);
  const before=watch.reads();
  for (let i=128;i<=512;i+=64) expect(height(i,.5)).toBeNull();
  expect(watch.reads()).toBe(before);
  expect(height(4096.5,4.5)).toBe(faces-1);
  distances[3*3]=-1;
  expect(height(4096.5,4.5)).toBeNull();
});

test("broad rows of paired ground triangles only revisit the small part under a tree",()=>{
  const {mesh}=build(-30),positions=new Float32Array(9*BLOCK),distances=new Float32Array(3*BLOCK);
  const triangles=Uint32Array.from(distances,(_,i)=>i);
  for (let i=0;i<BLOCK/2;i++) {
    // At 8 m per square a 256 m-wide row spans four brush tiles.
    const x=(i%32)*8,z=Math.floor(i/32)*8;
    positions.set([x,i,z,x+8,i,z,x,i,z+8,x+8,i,z+8,x,i,z+8,x+8,i,z],18*i);
  }
  const sculpted=prepareBrush(mesh.sculpted!,positions,triangles);
  const watch=reading({...mesh,positions,triangles,distances,sculpted,verges:[]} as Ground);
  const height=landOf(watch.mesh);
  expect(height(1,1)).toBe(0);
  const before=watch.reads();
  for (let i=0;i<BLOCK/2;i++) expect(height(i%32*8+5,Math.floor(i/32)*8+6)).toBe(i);
  // Three index reads per candidate plus the three distances for the hit.
  expect(watch.reads()-before).toBeLessThan((BLOCK/2)*(3*8+3));
});

test("long overlapping ground faces retain crossings and the final unpaired triangle",()=>{
  // The repeated layers each cover the entire broad index. A sparse walk would cost
  // more than filling it directly, even though its first entries covered just one cell.
  const {mesh}=build(-30),faces=BLOCK+63;
  const positions=new Float32Array(9*faces),distances=new Float32Array(3*faces);
  const triangles=Uint32Array.from(distances,(_,i)=>i);
  for (let i=0;i<faces;i++) {
    const end=i%32 ? 4096 : 8;
    positions.set([0,i,0,end,i,0,0,i,4],9*i);
  }
  const sculpted=prepareBrush(mesh.sculpted!,positions,triangles);
  const height=landOf({...mesh,positions,triangles,distances,sculpted,verges:[]} as Ground);
  expect(height(2048,1)).toBe(faces-1);
  // The second triangle of a pair can block a placement even when the first misses.
  distances[3]=-1;
  expect(height(2048,1)).toBeNull();
});
