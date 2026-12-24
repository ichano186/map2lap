import {expect,test} from "bun:test";
import {setClosed,trace,type Layout} from "../layout";
import {profile} from "../profile";
import {cut,drop} from "../cut";
import {frameOf,missing,moved,type Course} from "./deform";
import {removingRoad} from "./removal";
import type {Part} from "./cutting";
import type {MappedRoad} from "./roads";
import {finish} from "./slices";

const removeRoad=(...args:Parameters<typeof removingRoad>)=>finish(removingRoad(...args));

const UV=.96875/256;
const course=(plan:Layout):Course=>{ const road=trace(plan); return {plan,road,elevation:profile(plan,road)}; };
/** 200 m straight on along x at z=-60, 8 m wide, at 50 m. */
const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:103,levels:[],nodes:[
  {id:101,x:20,y:-60,curve:{kind:"band",rows:Array.from({length:101},(_,i)=>[20+i*2,-60,50,i*2] as const)}},{id:102,x:220,y:-60,curve:{kind:"auto"}}]};
const frame=frameOf(course(plan));

/** A flat patch of squares whose picture lies at the world's phase. */
function patch(name:string,x0:number,x1:number,z0:number,z1:number,size:number,y=50):Part {
  const vertices:number[]=[], indices:number[]=[], nx=Math.round((x1-x0)/size), nz=Math.round((z1-z0)/size);
  for (let i=0;i<=nx;i++) for (let j=0;j<=nz;j++) { const x=x0+i*size, z=z0+j*size; vertices.push(x,y,z,0,1,0,x*UV,z*UV,1,0,0); }
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) { const a=i*(nz+1)+j, b=a+nz+1; indices.push(a,a+1,b,b,a+1,b+1); }
  return {name,material:0,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
}
// The asphalt's squares do not end where the road does, as in a real build.
const parts=[patch("1GRASS_ground_0_0",0,240,-100,-65,5),patch("1ROAD_ground_0_0",0,240,-65,-55,2.5),patch("1GRASS_ground_0_0_1",0,240,-55,-20,5),
  patch("nocol_road_paint_0_0",20,220,-60.5,-59.5,1,50.01)];
const remove=(from:number,to:number,roads:MappedRoad[]=[])=>removeRoad({frame,parts,materials:["ground_0_0"],roads,objects:[]},[[from,to]]);
type Result=ReturnType<typeof remove>;

/** Every ground triangle that is there afterwards: its mesh and its three corners. */
function* ground({hidden,covers}:Result) {
  for (const [i,part] of [...parts.entries(),...covers.map(c=>[-1,c] as const)]) {
    if (!part.name.includes("ground")) continue;
    for (let k=0;k<part.indices.length;k+=3) {
      if (hidden.get(i)?.has(k/3)) continue;
      yield {name:part.name,at:[0,1,2].map(j=>part.vertices.subarray(part.indices[k+j]*11,part.indices[k+j]*11+11))};
    }
  }
}
/** What a wheel at a place stands on, and the place that the picture there was painted for. */
function standing(result:Result,x:number,z:number) {
  const hits:{name:string; x:number; z:number}[]=[];
  for (const {name,at:[a,b,c]} of ground(result)) {
    const area=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]);
    const s=((x-a[0])*(c[2]-a[2])-(c[0]-a[0])*(z-a[2]))/area, t=((b[0]-a[0])*(z-a[2])-(x-a[0])*(b[2]-a[2]))/area;
    if (s<0 || t<0 || s+t>1) continue;
    hits.push({name,x:(a[6]+s*(b[6]-a[6])+t*(c[6]-a[6]))/UV,z:(a[7]+s*(b[7]-a[7])+t*(c[7]-a[7]))/UV});
  }
  expect(hits.length).toBe(1);
  return hits[0];
}
const area=(result:Result)=>[...ground(result)].reduce((n,{at:[a,b,c]})=>n+Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))/2,0);

test("the ground closes over a removed road: grass to drive on, painted like the land beside it",()=>{
  const result=remove(50,130);
  expect(area(result)).toBeCloseTo(240*80,0);
  for (const x of [71.3,100.2,148.7]) for (const z of [-63.9,-61.1,-58.2,-56.1]) {
    const at=standing(result,x,z);
    expect(at.name).toStartWith("1GRASS_");
    expect(at.x).toBeCloseTo(x,2);
    // The asphalt reaches from -65 to -55, so the picture comes from beyond that.
    expect(at.z<-65 || at.z>-55).toBe(true);
  }
  // It meets the picture beside it without a step.
  const edge=[-74.9,-70.1,-67.1,-66.1].map(z=>standing(result,100.2,z).z);
  expect(edge[0]).toBeCloseTo(-74.9,2);
  for (let i=0,last=NaN;i<=60;i++) {
    const {z}=standing(result,100.2,-68+i*.1+.013);
    if (i) expect(Math.abs(z-last)).toBeLessThan(.11);
    last=z;
  }
});

test("the road before and behind the removed piece stays to the metre",()=>{
  const result=remove(50,130);
  for (const x of [25.1,69.7,150.4,210.2]) for (const z of [-63.9,-58.2]) {
    const at=standing(result,x,z);
    expect(at.name).toStartWith("1ROAD_");
    expect(at.x).toBeCloseTo(x,2);
    expect(at.z).toBeCloseTo(z,2);
  }
  const paint=result.hidden.get(3)!, left=Array.from({length:parts[3].indices.length/3},(_,k)=>k).filter(k=>!paint.has(k));
  const middle=(k:number)=>[0,1,2].reduce((n,j)=>n+parts[3].vertices[parts[3].indices[k*3+j]*11]/3,0);
  expect(left.every(k=>middle(k)<70 || middle(k)>150)).toBe(true);
  expect(left.length).toBe(120*2);
});

test("a road that crosses the removed one stays",()=>{
  const line=[{x:110,y:-100},{x:110,y:-20}], result=remove(50,130,[{line,width:6,levels:[]}]);
  expect(area(result)).toBeCloseTo(240*80,0);
  for (const z of [-63.9,-58.2]) {
    expect(standing(result,110.3,z)).toMatchObject({name:expect.stringMatching(/^1ROAD_/)});
    expect(standing(result,112.6,z).z).toBeCloseTo(z,2);
    expect(standing(result,117.3,z).name).toStartWith("1GRASS_");
  }
  // Above a tunnel or under a bridge it is no part of this ground.
  expect(standing(remove(50,130,[{line,width:6,levels:[[0,1,"bridge"]]}]),110.3,-58.2).name).toStartWith("1GRASS_");
  // The road itself is on the map as well.
  expect(standing(remove(50,130,[{line:[{x:0,y:-60},{x:240,y:-60}],width:8,levels:[]}]),110.3,-58.2).name).toStartWith("1GRASS_");
});

test("a tunnel stays, because the ground is open at its mouths",()=>{
  const result=remove(50,130,[{line:[{x:0,y:-60},{x:240,y:-60}],width:8,levels:[[.4,.5,"tunnel"]]}]);
  expect(standing(result,108.4,-58.2).name).toStartWith("1ROAD_");
  expect(standing(result,80.2,-58.2).name).toStartWith("1GRASS_");
});

test("a circuit opened by a removed piece keeps all of its other road, wherever it now starts",()=>{
  const n=200, r=100, step=2*r*Math.sin(Math.PI/n);
  const rows=Array.from({length:n+1},(_,i)=>[r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n),50,i*step] as const);
  const lap:Layout={version:1,name:"lap",closed:true,width:8,nextId:2,levels:[],nodes:[{id:1,x:r,y:0,curve:{kind:"band",rows,ends:[{x:0,y:1},{x:0,y:1}]}}]};
  // As a route it keeps all of its road, and it closes to the same lap again.
  const route=setClosed(lap,false);
  expect(trace(route).length).toBeCloseTo(trace(lap).length,3);
  expect(setClosed(route,true)).toEqual({...lap,nextId:route.nextId});
  const ring=frameOf(course(lap)), three=cut(cut(lap,0,.25)!,1,1/3)!, open=drop(three,1);
  expect(open.closed).toBe(false);
  expect(missing(ring,course(lap))).toEqual([]);
  const [[from,to],...more]=missing(ring,course(open));
  expect(more).toEqual([]);
  expect(from/ring.length).toBeCloseTo(.25,2);
  expect(to/ring.length).toBeCloseTo(.5,2);
  const rowsNow=moved(ring,course(open))!;
  rowsNow.forEach((v,i)=>expect(Math.abs(v-ring.rows[i])).toBeLessThan(.02));
});

test("a single displaced row can take its sign with it",()=>{
  const objects=[{kind:"road sign",at:[120,50,-55],faces:[[4,0,1]]}];
  const result=removeRoad({frame,parts,materials:["ground_0_0"],roads:[],objects},[[100,100]]);
  expect(result.hidden.get(4)?.has(0)).toBe(true);
});
