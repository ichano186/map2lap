import {expect, test} from "bun:test";
import {settle} from "./arcs";
import {reanchor} from "./brush/strokes";
import {courseSurface} from "./courseSurface";
import {cut, drop, gaps, merge} from "./cut";
import {designCourse} from "./designCourse";
import {drawFrom, drawStroke} from "./drawing";
import {gateSites} from "./designSigns";
import {markers} from "./export/markers";
import type {Scene} from "./export/scene";
import {DEFAULT_DESIGN} from "./fastDesign";
import {generateLayout} from "./generateLayout";
import {add, setClosed, trace, type Layout} from "./layout";
import {roadMesh} from "./pavement";
import {profile} from "./profile";
import {decode, edit, encode, history} from "./project";
import {closeCircuit, reanchorPit, startShape} from "./startPit";
import {edgeField, roadBoundary} from "./terrainField";

function circuit(): Layout {
  const plan=generateLayout({closed:true,length:4200,width:12,style:"balanced",grade:6,seed:42,crossing:"bridge"});
  return {...plan,fastDesign:{world:"grandprix", ...DEFAULT_DESIGN}};
}

const change=(plan:Layout, next:Layout)=>reanchorPit(plan,reanchor(plan,settle(next)));
const read=(plan:Layout)=>decode(encode(plan));

function start(plan:Layout) {
  const road=trace(plan),level=profile(plan,road),area=startShape(plan,road,level)!;
  const surface=courseSurface(plan,road,level,area),{guide,open,edges}=roadBoundary(surface);
  const course=designCourse(guide,open,edgeField(edges),"grandprix",[],false,undefined,undefined,surface);
  return {surface,area,course,gate:gateSites(course).map(({f})=>[f.x,f.z])};
}

function positions(plan: Layout) {
  const {surface,course}=start(plan);
  const result=markers({deck:roadMesh(surface),surface,course,closed:plan.closed} as Scene);
  return result.nodes.filter(({name})=>!/^AC_TIME_[12]/.test(name))
    .map(({name,matrix})=>[name,...matrix.slice(12,15).map(m=>Math.round(m*1000))]);
}

test("deleting a piece away from a circuit grid keeps the line, gate, grid, boxes and both ways while editing",()=>{
  const plan=circuit(),{area,gate}=start(plan),i=Math.floor(plan.nodes.length/2);
  const first=change(plan,cut(plan,i,.2)!), second=change(first,cut(first,i+1,.65)!);
  const state=edit(history(second),{commit:change(second,drop(second,i+1))});
  const back=edit(state,"undo");
  expect(back.saved).toEqual(second);
  const restored=edit(back,"redo").saved;
  expect(restored.closed).toBe(true);
  for (const draft of [first,second,restored,read(restored),read({...restored,fastDesign:undefined})]) {
    const next=start(draft);
    const parts=(a:typeof area)=>[...a.across,...a.slots.flat(),...a.pit!.row,a.pit!.ends.entry.p,a.pit!.ends.exit.p];
    const expected=parts(area), actual=parts(next.area);
    expect(actual).toHaveLength(expected.length);
    const errors=actual.map(({x,y,h},i)=>Math.hypot(x-expected[i].x,y-expected[i].y,h-expected[i].h));
    expect(Math.max(...errors)).toBeLessThan(1e-6);
    expect(next.area.problems).toEqual([]);
    expect(next.gate).toEqual(gate);
  }
  expect(gaps(restored)).toEqual([i+1]);
  const joined=change(restored,merge(restored,{section:i+1})!.plan);
  expect(gaps(joined)).toEqual([]);
  expect(positions(read(joined))).toEqual(positions(plan));
});

test("explicit route conversion and removing the start straight still open the circuit",()=>{
  const plan=circuit();
  for (const opened of [setClosed(plan,false),drop(plan,0),drop(plan,plan.nodes.length-1)]) {
    expect(opened.closed).toBe(false);
    expect(gaps(opened)).toEqual([]);
  }
});

test("Points and Freehand rebuild a gap from its upstream end without using the timing line as an endpoint",()=>{
  const plan=circuit(),gap=Math.floor(plan.nodes.length/2),base=change(plan,drop(plan,gap));
  const pen=drawFrom(base,gap), from=base.nodes[gap], to=base.nodes[gap+1];
  expect(pen.plan.nodes.at(-1)!.id).toBe(from.id);
  expect(pen.plan.nodes[0].id).toBe(to.id);
  const a={x:from.x+40,y:from.y-50};
  const b={x:to.x+40,y:to.y-50};
  const one=read(change(base,pen.finish(add(pen.plan,[a]))));
  expect(gaps(one)).toEqual([gap+1]);
  expect(one.nodes[gap+1]).toMatchObject(a);
  const two=drawFrom(one,gap+1);
  const points=two.finish(closeCircuit(add(two.plan,[b])));
  const freehand=pen.finish(drawStroke(pen.plan,[from,a,b,to],1,1));
  for (const draft of [points,freehand]) {
    const next=read(change(base,draft));
    expect(next.closed).toBe(true);
    expect(next.nodes[0].id).toBe(plan.nodes[0].id);
    expect(gaps(next)).toEqual([]);
    expect(trace(next).length).toBeGreaterThan(trace(plan).length+10);
    expect(positions(next)).toEqual(positions(plan));
  }
});
