import {expect, spyOn, test} from "bun:test";
import {toasts} from "../components/toastStore";
import {makeCorner} from "./corners";
import {curveAt} from "./curves";
import {add, applyCurve, blank, trace} from "./layout";
import {turned} from "./LayoutBar";
import {requestRadius} from "./useShapeKeys";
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

test("the runoff is not turned in Layout", () => {
  expect(turned(road(),section,"ctrlAlt",1)).toBeNull();
});

test("banking names the higher side", () => {
  expect([lean(3), lean(-2.5), lean(0)]).toEqual(["+3°","-2.5°","0°"]);
});

test("typing and the wheel warn when a larger corner cannot meet both measured streets",()=>{
  // The current 4 m corner turns through 143 degrees. An extra half metre
  // would take the entry further along the bend and beyond 150 degrees.
  const path=Array.from({length:9},(_,i)=>{
    const t=Math.asin(.8)+(8-i)/24;
    return [-18*Math.sin(t),18*(1-Math.cos(t)),0,100+i] as const;
  });
  const plan=add(blank(),[{x:-60,y:120},{x:-14.4,y:7.2},{x:0,y:12},{x:0,y:180}]);
  plan.width=8;
  plan.nodes[0].curve={kind:"band",rows:[[-60,120,0,0],...path],ends:[{x:0,y:-1},{x:.6,y:-.8}]};
  plan.nodes[1].curve={kind:"corner",at:{x:0,y:-12},radius:4};
  plan.nodes[2].curve={kind:"band",rows:[[0,12,0,148],[0,180,0,316]],ends:[{x:0,y:1},{x:0,y:1}]};
  const post=spyOn(toasts,"post").mockImplementation(()=>{});
  try {
    const at={point:1,section:1};
    expect(turned(plan,at,"shift",1)===plan).toBe(true);
    expect(requestRadius(plan,1,8)===plan).toBe(true);
    expect(requestRadius(plan,1,4)===plan).toBe(true);
    expect(turned(plan,at,"shift",-1)!.nodes[1].curve).toMatchObject({kind:"corner",radius:3.5});
    expect(post).toHaveBeenCalledTimes(2);
    for(const [toast] of post.mock.calls) expect(toast).toMatchObject({
      id:"studio",tone:"warning",title:"This inside radius does not fit",message:expect.stringContaining("smaller radius")
    });
  } finally { post.mockRestore(); }
});
