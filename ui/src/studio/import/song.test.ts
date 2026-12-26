import {expect,test} from "bun:test";
import {kn5Pieces,type PackedMesh} from "../export/kn5Pack";
import {generatedTerrain} from "../landscape";
import {crossSection,splitAt,trace} from "../layout";
import {validate} from "../project";
import {readKn5} from "./kn5Read";
import type {TrackFile,TrackSource} from "./files";
import {acrossRoad,laneRuns,laneWidth,songDrawing} from "./song";

const TWO=8, THREE=12, material={name:"a",shader:"ksPerPixel",blend:0,alphaTest:false,depth:0,props:[],maps:[]};
/** The width of the test road at a distance: two lanes, a third one from 300 to 500 m. */
const widthAt=(s:number)=>TWO+(THREE-TWO)*Math.max(0,Math.min(1,(s-260)/40,(540-s)/40));
/** Rows of five vertices every two metres along x. left: how much higher the left edge is per metre of width. */
function deck(name:string,width:(s:number)=>number,height:(s:number)=>number,left=0):PackedMesh {
  const rows=401, vertices=new Float32Array(rows*5*11), indices:number[]=[];
  for (let i=0;i<rows;i++) for (let k=0;k<5;k++) {
    const s=i*2, across=(k/4-.5)*width(s);
    vertices.set([s,height(s)-across*left,across,0,1,0],(i*5+k)*11);
    if (i && k) indices.push((i-1)*5+k-1,i*5+k-1,i*5+k,(i-1)*5+k-1,i*5+k,(i-1)*5+k);
  }
  return {name,vertices,indices:new Uint16Array(indices),material:0,sphere:[0,0,0,1],active:true,shadows:true,visible:true,transparent:false,renderable:true,
    layer:0,lodIn:0,lodOut:0} as PackedMesh;
}
const line=Array.from({length:401},(_,i)=>({x:i*2,y:0}));
const packed=async(meshes:PackedMesh[],points:{name:string;matrix:number[]}[])=>
  new Uint8Array(await new Blob([...kn5Pieces({root:"r",textures:[],materials:[material],meshes,points})] as BlobPart[]).arrayBuffer());
/** A KN5 whose last mesh hangs below a node that was moved, as the scenery of a song track does. */
async function nested(meshes:PackedMesh[]) {
  const moved=[1,0,0,0,0,1,0,0,0,0,1,0,50,0,0,1], start={name:"AC_START_0",matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,10,0,1]};
  const all=await packed(meshes,[start,{name:"PARENT",matrix:moved}]), alone=await packed([deck("1ROAD_loop",()=>4,()=>0)],[]), empty=await packed([],[]);
  const child=alone.slice(empty.length), at=all.length-64-1-4;
  new DataView(all.buffer).setInt32(at,1,true);
  return new Blob([all,child]);
}
const text=(value:unknown)=>new Blob([typeof value==="string" ? value : JSON.stringify(value)]) as TrackFile;
const route=line.map(p=>`${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join("\n");
const source=async(ui:object,meshes=[deck("1ROAD_deck_music",widthAt,s=>10+s/100,.05),deck("1ROAD_deck_music_shoulder_left",()=>30,()=>10)]):Promise<TrackSource>=>
  ({name:"song",objects:{},files:new Map<string,TrackFile>([["song.kn5",await nested(meshes) as TrackFile],
    ["data/map2lap_route.txt",text("\n"+route)],["ui/ui_track.json",text({name:"Ballad",run:"point-to-point",...ui})]])});

test("the road is measured across its line, and one below it does not count",()=>{
  const upper=deck("1ROAD_deck_music",widthAt,()=>10,.05), lower=deck("1ROAD_deck_music_1",()=>20,()=>2), found=acrossRoad([lower,upper],line,10);
  expect(found[50].width).toBeCloseTo(TWO,3);
  expect(found[200].width).toBeCloseTo(THREE,3);
  expect(found[50].height).toBeCloseTo(10,3);
  expect(found[50].slope).toBeCloseTo(.05,4);
  expect(acrossRoad([lower],[{x:5000,y:0},{x:5002,y:0}],0)[0].width).toBeNaN();
});

test("lanes are read from the widths, on roads with lanes of four and of five metres",()=>{
  expect(laneWidth([8,8,12,16],false)).toBe(4);
  expect(laneWidth([15,15,15],true)).toBe(5);
  expect(laneWidth([20,20],false)).toBe(4);
  expect(laneWidth([20,20],true)).toBe(5);
  const runs=laneRuns(line.map(p=>widthAt(p.x)),4,line.map(p=>p.x));
  expect(runs).toEqual([{from:0,to:130,lanes:2},{from:150,to:250,lanes:3},{from:270,to:400,lanes:2}]);
  // From two lanes straight to four: the road is three lanes wide on the way, which is no stretch of its own.
  expect(laneRuns([8,8,8,8,8,8,8,8,8,8,8,8,10,12,14,16,16,16,16,16,16,16,16,16,16,16,16],4,Array.from({length:27},(_,i)=>i*2)).map(r=>r.lanes)).toEqual([2,4]);
});

test("a song track opens as a drawing of its road in its own world",async()=>{
  const plan=(await songDrawing(await source({map2lap_music_world:"desert"})))!;
  expect(()=>validate(plan)).not.toThrow();
  expect([plan.name,plan.closed,plan.width]).toEqual(["Ballad",false,8]);
  expect(plan).not.toHaveProperty("land");
  expect(plan.fastDesign?.world).toBe("desert");
  expect(generatedTerrain(plan.fastDesign)?.form).toBe("desert");
  expect(trace(plan).length).toBeCloseTo(800,0);
  expect(plan.nodes.map(n=>n.lanes)).toEqual([2,2,3,3,2,2]);
  expect(crossSection(plan,2,.5).width).toBeCloseTo(THREE,2);
  expect(crossSection(plan,0,.5).width).toBeCloseTo(TWO,2);
  expect(splitAt(plan,1,.5)[1]).toBeCloseTo(2.5,2);
});

test("a circuit closes, and an unknown world leaves the road without a design",async()=>{
  const round=Array.from({length:201},(_,i)=>({x:300*Math.cos(i*Math.PI/100),y:300*Math.sin(i*Math.PI/100)}));
  const ring=deck("1ROAD_deck_music",()=>15,()=>4), v=ring.vertices;
  for (let i=0;i<401;i++) for (let k=0;k<5;k++) {
    const at=(i*5+k)*11, angle=i*Math.PI/200, r=300-v[at+2];
    v[at]=r*Math.cos(angle); v[at+2]=r*Math.sin(angle);
  }
  const made=await source({run:"free",map2lap_music_world:"atlantis"},[ring]);
  made.files.set("data/map2lap_route.txt",text(round.slice(0,-1).map(p=>p.x+" "+p.y).join("\n")));
  const plan=(await songDrawing(made))!;
  expect(()=>validate(plan)).not.toThrow();
  expect([plan.closed,plan.nodes.length,plan.width,plan.paving?.lanes,plan.fastDesign]).toEqual([true,1,15,3,undefined]);
  expect(trace(plan).length).toBeCloseTo(2*Math.PI*300,-1);
});

test("other tracks are no song, and one without its road is refused",async()=>{
  expect(await songDrawing(await source({}))).toBeNull();
  await expect(songDrawing(await source({map2lap_music_world:"desert"},[deck("1ROAD_other",()=>8,()=>0)]))).rejects.toThrow("road");
  await expect(readKn5(await nested([deck("1ROAD_a",()=>8,()=>0)]))).rejects.toThrow("nested");
});
