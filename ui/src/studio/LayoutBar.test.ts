import {expect, test} from "bun:test";
import {makeCorner} from "./corners";
import {curveAt} from "./curves";
import {add, applyCurve, blank, trace} from "./layout";
import {turned} from "./LayoutBar";
import {lean} from "./selectionInfo";

const line = {kind:"line"} as const;
const road = () => applyCurve(applyCurve(add(blank(),[{x:0,y:0},{x:200.4,y:0},{x:200.4,y:200}]),0,line),1,line);
const section = {point:-1,section:0};

test("the wheel turns length, width and banking of a section by whole steps", () => {
  const longer = turned(road(),section,"shift",1)!;
  expect(trace(longer).sections[0].length).toBeCloseTo(201,5);
  expect(trace(turned(longer,section,"shift",-1)!).sections[0].length).toBeCloseTo(200,5);
  expect(turned(road(),section,"ctrl",1)!.nodes.map(p=>p.width)).toEqual([10.5,10.5,undefined]);
  expect(turned(road(),section,"alt",-1)!.nodes.map(p=>p.bank)).toEqual([-.5,-.5,undefined]);
  const arc = applyCurve(road(),0,{kind:"arc",sweep:60}), radius = Math.round(curveAt(trace(arc).sections[0],0).radius);
  expect(curveAt(trace(turned(arc,section,"shift",1)!).sections[0],0).radius).toBeCloseTo(radius+1,4);
  expect(turned(applyCurve(road(),0,{kind:"auto"}),section,"shift",1)).toBeNull();
});

test("a point turns its own width and banking and a corner also its inside radius", () => {
  const at = {point:1,section:1};
  expect(turned(road(),at,"shift",1)).toBeNull();
  expect(turned(road(),at,"ctrl",1)!.nodes.map(p=>p.width)).toEqual([undefined,10.5,undefined]);
  const corner = makeCorner(road(),1)!;
  expect(turned(corner,at,"shift",1)!.nodes[1].curve).toMatchObject({kind:"corner",radius:6.5});
  // The sizes stop at the limits of the layout.
  let narrow = road();
  for (let k=0; k<200; k++) narrow = turned(narrow,at,"ctrl",-1)!;
  expect(narrow.nodes[1].width).toBeGreaterThan(0);
});

test("Ctrl and Alt together turn the runoff of the chosen side", () => {
  const plan = turned(road(),{point:-1,section:0,edges:"right"},"ctrlAlt",1)!;
  expect(plan.nodes[0].edges).toEqual({right:{width:.5}});
  const both = turned(plan,{point:-1,section:0,edges:"both"},"ctrlAlt",1)!;
  expect(both.nodes[0].edges).toEqual({left:{width:.5},right:{width:.5}});
  expect(turned(both,{point:-1,section:0,edges:"left"},"ctrlAlt",-1)!.nodes[0].edges!.left).toEqual({width:0});
  expect(turned(both,{point:-1,section:0},"ctrlAlt",1)).toBeNull();
  expect(turned(both,{point:-1,section:0,edges:"left"},"ctrl",1)!.nodes[0]).toMatchObject({width:10.5,edges:both.nodes[0].edges});
});

test("banking names the higher side", () => {
  expect([lean(3), lean(-2.5), lean(0)]).toEqual(["3° left up","2.5° right up","0°"]);
});
