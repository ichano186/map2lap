import {expect, test} from "bun:test";
import {strToU8, zipSync} from "fflate";
import type {BandRow} from "../band";
import {trace, type Layout} from "../layout";
import {widthOf, widthsAlong, mappedRoads, withStructures, type MappedRoad} from "./roads";

test("the built width follows each tile's spec, including across zero in either reading order",async()=>{
  const file=(i:number,width:number,line=[[-300,-20],[600,-20]])=>{
    const data={tile:[i,0],features:[{id:"pass",layer:"roads",spec:{width},geometry:[line]}]};
    return ["data/map2lap_editor/"+i+"_0.zip",new Blob([zipSync({"tile.json":strToU8(JSON.stringify(data))}) as Uint8Array<ArrayBuffer>])] as const;
  };
  const tiles=[file(-1,7.1),file(0,8),file(1,7.1)], line=[-100,-1,0,100,255,256,300].map(x=>({x,y:-20}));
  for (const order of [tiles,[tiles[1],tiles[2],tiles[0]]]) {
    const roads=await mappedRoads(new Map(order));
    expect(roads).toHaveLength(1);
    expect(widthsAlong(roads,line)).toEqual([7.1,7.1,8,8,8,7.1,7.1]);
    expect(widthOf(roads,line.slice(2,5))).toBe(8);
    expect(widthOf(roads,line.slice(5))).toBe(7.1);
  }
  // Another part of a multipart feature is no measurement of the first part's width.
  expect(widthsAlong(await mappedRoads(new Map([tiles[0],file(0,11,[[30,-60],[40,-60]])])),line)).toEqual(line.map(()=>7.1));
});

test("road widths visit each mapped line once per query, even on a crossing",()=>{
  let reads=0;
  const road=(width:number,line:{x:number;y:number}[]):MappedRoad=>({width,levels:[],get line(){ reads++; return line; }});
  const roads=[road(12,[{x:0,y:-100},{x:0,y:100}]),road(8,[{x:-200,y:-1},{x:201,y:0}])];
  const line=Array.from({length:200},(_,i)=>({x:i-100,y:1}));
  expect(widthsAlong(roads,line)).toEqual(line.map(()=>8));
  expect(widthOf(roads,line)).toBe(8);
  expect(reads).toBeLessThanOrEqual(roads.length*2);
});

function straight(length:number):Layout {
  const rows:BandRow[]=[[0,0,30,null,7,.01],[length,0,60,null,9,.03]];
  return {version:1,name:"Valley",closed:false,width:8,nextId:3,levels:[],
    nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:length,y:0,curve:{kind:"auto"}}]};
}

test("all sections stay under a kilometre even through long structures meeting each other",()=>{
  const plan=withStructures(straight(7000),[[2100,4500,"bridge"],[4500,6000.5,"tunnel"]]);
  const {sections,length}=trace(plan);
  expect(length).toBeCloseTo(7000,9);
  expect(sections.every(s=>s.length<=1000 && s.length>=1)).toBe(true);
  for (const [k,p] of sections.entries()) {
    const mid=p.s+p.length/2;
    if (mid<2100 || mid>6000.5) expect(plan.nodes[k].structure).toBeUndefined();
    else expect(plan.nodes[k].structure).toBe(mid<4500 ? "bridge" : "tunnel");
  }
  expect(sections.map(s=>s.s)).toEqual(expect.arrayContaining([2100,4500,6000.5]));
  expect(new Set(plan.nodes.map(n=>n.id)).size).toBe(plan.nodes.length);
});

test("the stub at the very end cannot push a bridge just past a kilometre",()=>{
  const plan=withStructures(straight(1000.25),[[0,999.99,"bridge"]]);
  expect(trace(plan).sections.every(s=>s.length<=1000)).toBe(true);
  expect(plan.nodes.slice(0,-1).every(n=>n.structure==="bridge")).toBe(true);
});

test("map reads overlap without dispatching the entire track at once",async()=>{
  let active=0, peak=0;
  const tiles=new Map(Array.from({length:12},(_,i)=>{
    const feature={id:1,layer:"roads",spec:{width:5+i},geometry:[[[0,0],[0,1]]]};
    const file=new Blob([zipSync({"tile.json":strToU8(JSON.stringify({features:[feature]}))}) as Uint8Array<ArrayBuffer>]);
    const read=file.arrayBuffer.bind(file);
    file.arrayBuffer=async()=>{
      active++; peak=Math.max(peak,active);
      if (!i) await Bun.sleep(5);
      active--; return read();
    };
    return ["data/map2lap_editor/"+i+".zip",file] as const;
  }));
  expect((await mappedRoads(tiles)).map(r=>r.width)).toEqual([5]);
  expect(peak).toBeGreaterThan(1);
  expect(peak).toBeLessThan(tiles.size);
});

test("segment ownership is local to the main road, tile and level, including the side arms of a crossing",async()=>{
  const {roadSegments}=await import("./roads");
  const main={id:"line",line:[{x:-14,y:-1},{x:14,y:-1}],width:7,widths:{"0_0":9},levels:[[.125,.375,"bridge"]] as MappedRoad["levels"]};
  const arm={id:"crossing",line:[{x:0,y:-10},{x:0,y:10}],width:6,levels:[]};
  const split=roadSegments([main,arm],"anchor 1 2\n14 -1\n-14 -1");
  const road=split.filter(p=>p.main), side=split.filter(p=>!p.main);
  expect(road.every(p=>p.id==="line" && p.a.x*p.b.x>=0 && p.half===(p.b.x<=0 ? 3.5 : 4.5))).toBe(true);
  expect(side.length).toBeGreaterThan(0);
  expect(side.every(p=>p.id==="crossing" && !p.level)).toBe(true);
  const bridge=road.filter(p=>p.level==="bridge");
  expect(bridge[0].a.x).toBe(-10.5);
  expect(bridge.at(-1)!.b.x).toBe(-3.5);
  expect(split.every(p=>Math.hypot(p.b.x-p.a.x,p.b.y-p.a.y)<=4.000001)).toBe(true);
});

test("road segments beyond the route ends stay on the ground",async()=>{
  const {roadSegments}=await import("./roads");
  const split=roadSegments([{line:[{x:-20,y:0},{x:30,y:0}],width:7,levels:[]}], "0 0\n10 0");
  expect(split.filter(s=>s.main)[0].a.x).toBe(0);
  expect(split.filter(s=>s.main).at(-1)?.b.x).toBe(10);
});

test("an entire mapped bore has no ground paint spec, a neighbouring subway or path is no road",async()=>{
  const geometry=[[[0,0],[120,0]]], level_ranges:MappedRoad["levels"]=[[0,1,"tunnel"]];
  const features=[["road","secondary"],["rail","subway"],["road","path"]].map(([subtype,cls])=>
    ({id:cls,layer:"roads",geometry,level_ranges,tags:{subtype,class:cls},spec:null}));
  const archive=new Blob([zipSync({"tile.json":strToU8(JSON.stringify({features}))}) as Uint8Array<ArrayBuffer>]);
  const roads=await mappedRoads(new Map([["data/map2lap_editor/0_0.zip",archive]]));
  expect(roads.map(p=>p.id)).toEqual(["secondary"]);
  expect(roads[0].levels).toEqual(level_ranges);
});
