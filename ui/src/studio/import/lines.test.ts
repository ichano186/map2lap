import {expect,test} from "bun:test";
import {cut} from "../cut";
import {reverse,trace,type Layout} from "../layout";
import {profile,setLevel} from "../profile";
import {ribbon} from "../road";
import type {Part} from "./cutting";
import {comparison,frameOf,locator,origins,type Course} from "./deform";
import {readLines,relayingLines} from "./lines";
import {finish} from "./slices";

const relayLines=(...args:Parameters<typeof relayingLines>)=>finish(relayingLines(...args));

/** A straight road of 200 m along x at 10 m, 8 m wide, and 100 m of new road behind it. */
const plan=(longer:boolean):Layout=>({version:1,name:"t",closed:false,width:8,nextId:4,levels:[],nodes:[
  {id:1,x:0,y:0,curve:{kind:"band",rows:Array.from({length:101},(_,i)=>[i*2,0,10,i*2] as const)}},{id:2,x:200,y:0,curve:{kind:longer ? "line" : "auto"}},
  ...longer ? [{id:3,x:300,y:0,curve:{kind:"auto" as const}}] : []]});
const course=(plan:Layout):Course=>{ const road=trace(plan); return {plan,road,elevation:profile(plan,road)}; };
const strip=(x0:number,x1:number,z0:number,z1:number)=>[[x0,z0],[x0,z1],[x1,z0],[x1,z1]].flatMap(([x,z])=>[x,10.01,z,0,1,0,x,z,1,0,0]);
/** An edge line on the left in pieces of 40 m, centre dashes of 5 m every 10 m, and the line of a side road. */
const paint=():Part=>{
  const all=[...Array.from({length:5},(_,i)=>strip(i*40,i*40+40,-3.8,-3.6)),...Array.from({length:20},(_,i)=>strip(i*10,i*10+5,-.1,.1)),strip(90,90.2,10,40)];
  return {name:"nocol_road_paint_0_0",material:3,vertices:new Float32Array(all.flat()),indices:new Uint16Array(all.flatMap((_,i)=>[0,1,2,2,1,3].map(k=>k+i*4)))};
};
function laid(edited:Layout) {
  const opened=course(plan(false)), frame=frameOf(opened), part=paint(), now=course(edited), surface=ribbon(edited,now.road,now.elevation), was=comparison(frame,opened,now);
  const out=relayLines(readLines([part],frame,locator(frame)),surface,frame,origins(frame,now),(a,b)=>!!was(a)?.same && !!was(b)?.same,()=>null), corners=out.covers.flatMap(({vertices:v,indices})=>[...indices].map(i=>[v[i*11],v[i*11+1],v[i*11+2]]));
  return {...out,corners,elevation:now.elevation};
}

test("lines stay the build's own where nothing changed",()=>{
  for (const same of [plan(false),cut(plan(false),0,.4)!]) {
    const {hidden,covers}=laid(same);
    expect(hidden.size).toBe(0);
    expect(covers).toEqual([]);
  }
});

test("a line of any length follows a crest in short pieces just above the asphalt",()=>{
  const {hidden,corners,elevation}=laid(setLevel(plan(false),0,.5,13));
  expect(hidden.get(0)!.has(4)).toBe(true);
  // The side road's line is no part of this road.
  expect(hidden.get(0)!.has(50)).toBe(false);
  for (let k=0;k<corners.length;k+=3) {
    const three=corners.slice(k,k+3), xs=three.map(p=>p[0]);
    expect(Math.max(...xs)-Math.min(...xs)).toBeLessThan(2.1);
    for (const [x,y] of three) { expect(y-elevation.at(x).height).toBeGreaterThan(.005); expect(y-elevation.at(x).height).toBeLessThan(.02); }
    const [a,b,c]=three;
    expect((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])).toBeGreaterThan(0);
  }
  // Nothing of it is lost: the edge line still covers its whole length.
  const edge=corners.filter(p=>p[2]<-3).map(p=>p[0]);
  expect(Math.min(...edge)).toBeCloseTo(0,2);
  expect(Math.max(...edge)).toBeCloseTo(200,2);
});

test("new road goes on with the lines of the road it joins",()=>{
  const {corners}=laid(plan(true)), beyond=corners.filter(p=>p[0]>200.01);
  expect(Math.max(...beyond.filter(p=>p[2]<-3).map(p=>p[0]))).toBeCloseTo(300,1);
  // Mirrored at 200 m: the last dash lies from 190 to 195, so the next one runs from 205 to 210.
  const centre=beyond.filter(p=>Math.abs(p[2])<.2).map(p=>p[0]);
  expect(Math.min(...centre)).toBeCloseTo(205,1);
  expect(centre.some(x=>x>210.1 && x<214.9)).toBe(false);
  for (let k=0;k<corners.length;k+=3) {
    const [a,b,c]=corners.slice(k,k+3);
    expect((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])).toBeGreaterThan(0);
  }
});

test("a road driven the other way keeps everything where it was",()=>{
  const {hidden,covers}=laid(reverse(plan(false)));
  expect(hidden.size).toBe(0);
  expect(covers).toEqual([]);
  // New road at its end still gets lines that face up.
  const {corners}=laid(reverse(plan(true)));
  expect(corners.length).toBeGreaterThan(0);
  for (let k=0;k<corners.length;k+=3) {
    const [a,b,c]=corners.slice(k,k+3);
    expect((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])).toBeGreaterThan(0);
  }
});
