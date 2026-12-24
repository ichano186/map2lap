import {expect, test} from "bun:test";
import {makeCorner} from "./corners";
import {point, sectionAt} from "./curves";
import {cut, drop, gaps, merge, mergeable} from "./cut";
import {setEdge} from "./edges";
import {problems} from "./joints";
import {add, applyCurve, blank, patch, remove, reverse, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {validate} from "./project";
import {ribbon} from "./road";

const route = () => add(blank(),[[0,0],[100,30],[200,0],[300,40],[400,0]].map(([x,y])=>({x,y})));
const lap = ():Layout => ({...add(blank(),[{x:0,y:0},{x:200,y:0},{x:200,y:150},{x:0,y:150}]),closed:true});
const height = (plan:Layout,s:number) => profile(plan,trace(plan)).at(s).height;
const issues = (plan:Layout) => { const road=trace(plan); return problems(plan,road,ribbon(plan,road,profile(plan,road))); };
/** The places at every tenth of a section. */
const shape = (plan:Layout,i:number) => Array.from({length:11},(_,k)=>point(trace(plan).sections[i],k/10));
function same(a:{x:number;y:number}[],b:{x:number;y:number}[],digits=6) {
  a.forEach((p,k)=>{ expect(p.x).toBeCloseTo(b[k].x,digits); expect(p.y).toBeCloseTo(b[k].y,digits); });
}

test("a cut only divides a section and leaves the road as it was", () => {
  const plan=setLevel(route(),1,.5,10), next=cut(plan,1,.3)!;
  expect(next.nodes).toHaveLength(6);
  expect(trace(next).length).toBeCloseTo(trace(plan).length,2);
  for (const s of [20,130,170,250]) same([sectionAt(trace(next),s).position],[sectionAt(trace(plan),s).position],1);
  // Right beside a point there is nothing to divide.
  expect(cut(plan,1,.001)).toBeNull();
  expect(cut(plan,1,.999)).toBeNull();
});

test("deleting a section in the middle leaves a gap and the rest of the road in place", () => {
  let plan=setLevel(setLevel(setEdge(route(),1,"left",{surface:"gravel"}),0,0,4),4,0,24);
  plan=patch(plan,4,{width:14});
  const old=trace(plan), next=drop(plan,1);
  expect(gaps(next)).toEqual([1]);
  expect(next.nodes).toHaveLength(5);
  expect(next.nodes[1].edges).toBeUndefined();
  for (const i of [0,2,3]) same(shape(next,i),shape(plan,i));
  for (const i of [1,2]) expect(height(next,trace(next).sections[i].s)).toBeCloseTo(height(plan,old.sections[i].s),5);
  expect(validate(next)).toBe(next);
  expect(issues(next)).toEqual([{kind:"gap",section:1}]);
  expect(cut(next,1,.5)).toBeNull();
  expect(gaps(reverse(next))).toEqual([2]);
});

test("a deleted end shortens the route, and gaps that meet become one", () => {
  expect(drop(route(),0).nodes.map(p=>p.x)).toEqual([100,200,300,400]);
  expect(drop(route(),3).nodes.map(p=>p.x)).toEqual([0,100,200,300]);
  const wide=drop(drop(route(),1),2);
  expect(wide.nodes.map(p=>p.x)).toEqual([0,100,300,400]);
  expect(gaps(wide)).toEqual([1]);
  // Without the last piece behind it the gap goes too, and closing the route lays road.
  const short=drop(wide,2);
  expect(short.nodes.map(p=>p.x)).toEqual([0,100]);
  expect(short.nodes.some(p=>p.gap)).toBe(false);
  expect(drop(short,0).nodes).toEqual([]);
  // Removing the point at the end of a gap widens it.
  expect(gaps(remove(drop(route(),1),2))).toEqual([1]);
  expect(remove(drop(route(),1),1).nodes.map(p=>p.x)).toEqual([200,300,400]);
});

test("deleting a section of a lap opens it into a route from behind that section", () => {
  const plan=lap(), next=drop(plan,1);
  expect(next.closed).toBe(false);
  expect(next.nodes.map(p=>p.id)).toEqual([3,4,1,2]);
  expect(gaps(next)).toEqual([]);
  same(shape(next,0),shape(plan,2));
  same(shape(next,2),shape(plan,0));
  expect(gaps({...next,closed:true})).toEqual([]);
  expect(height(drop(setLevel(lap(),2,0,30),0),0)).toBeCloseTo(height(setLevel(lap(),2,0,30),trace(lap()).sections[1].s),5);
});

test("merging the two parts of a cut gives the old section back", () => {
  const line=applyCurve(route(),1,{kind:"line"}), arc=applyCurve(route(),1,{kind:"arc",sweep:120});
  const spiral=applyCurve(route(),1,{kind:"spiral",sweep:-90,ratio:1.4});
  for (const plan of [route(),line,arc,spiral]) {
    const start=setLevel(setLevel(plan,1,.2,5),1,.8,12), parts=cut(start,1,.35)!, back=merge(parts,{section:1})!;
    expect(back.section).toBe(1);
    expect(back.plan.nodes).toHaveLength(5);
    same(shape(back.plan,1),shape(start,1),4);
    back.plan.levels.forEach((k,i)=>expect(k.t).toBeCloseTo(start.levels[i].t,6));
    same(shape(merge(parts,{point:2})!.plan,1),shape(start,1),4);
  }
  expect(merge(cut(arc,1,.35)!,{section:1})!.plan.nodes[1].curve).toMatchObject({kind:"arc",sweep:120});
});

test("different neighbours merge into one curve that keeps its direction at both ends", () => {
  const plan=applyCurve(route(),1,{kind:"line"}), next=merge(plan,{section:1})!;
  expect(next.plan.nodes.map(p=>p.x)).toEqual([0,100,300,400]);
  same(shape(next.plan,0),shape(plan,0));
  same(shape(next.plan,2),shape(plan,3));
  // The last section has only the one before it.
  expect(merge(route(),{section:3})!.plan.nodes.map(p=>p.x)).toEqual([0,100,200,400]);
  expect(mergeable(add(blank(),[{x:0,y:0},{x:50,y:0}]),{section:0})).toBeNull();
  expect(mergeable({...lap(),nodes:lap().nodes.slice(0,3)},{section:0})).toBeNull();
  const corner=makeCorner(route(),1)!;
  expect(mergeable(corner,{section:0})).toBeNull();
  expect(mergeable(corner,{section:2})).toEqual({joint:3});
});

test("Merge lays new road across a gap, from the gap or from either side of it", () => {
  const open=drop(route(),1);
  for (const at of [{section:1},{section:0},{section:2},{point:1},{point:2}]) {
    const next=merge(open,at)!;
    expect(gaps(next.plan)).toEqual([]);
    expect(next.section).toBe(1);
    expect(issues(next.plan)).toEqual([]);
    expect(validate(next.plan).nodes).toHaveLength(5);
  }
  expect(makeCorner(open,1)).toBeNull();
  expect(()=>validate(patch(open,1,{gap:false as never}))).toThrow();
});

test("a height just before the end of a merged section stays within that section",()=>{
  const plan=setLevel(add(blank(),[0,100,200].map(x=>({x,y:0}))),1,1-Number.EPSILON/2,7);
  const joined=validate(merge(plan,{point:1})!.plan);
  expect(joined.levels).toHaveLength(1);
  expect(joined.levels[0].t).toBeLessThan(1);
  expect(joined.levels[0].t).toBeCloseTo(1,10);
});

test("the reverse of an interior height is still on the same road when subtraction rounds to one",()=>{
  const plan=setLevel(setLevel(route(),1,0,9),1,1e-18,8);
  const turned=validate(reverse(plan));
  expect(turned.levels).toHaveLength(2);
  expect(turned.levels[1].t).toBeLessThan(1);
  expect(turned.levels[1].t).toBeCloseTo(1,10);
});

test("a saved width transition must span a distinct interval in both directions",()=>{
  for (const taper of [[0,0],[.5,.1],[0,1e-200]] as [number,number][]) {
    expect(()=>validate(patch(route(),1,{taper}))).toThrow();
  }
});
