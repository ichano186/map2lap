import {layStart} from "./startPit";
import {expect, test} from "bun:test";
import {add, applyCurve, blank, trace} from "./layout";
import {drawStroke, fitCamera, toWorld, zoomAt} from "./drawing";

test("zoom keeps the cursor fixed and fit includes the whole curve", () => {
  const size = {width:700,height:350};
  const plan = applyCurve(add(blank(), [{x:2200,y:500},{x:2800,y:500}]),0,{kind:"arc",sweep:270});
  const route = trace(plan);
  const camera = fitCamera(route,plan.nodes,size);
  for (const p of route.sections[0].samples) {
    expect(Math.abs(p.x-camera.x)*camera.zoom).toBeLessThan(330);
    expect(Math.abs(p.y-camera.y)*camera.zoom).toBeLessThan(150);
  }
  const mouse = {x:40,y:100};
  const here = toWorld(camera,mouse,size), after = toWorld(zoomAt(camera,mouse,size,2),mouse,size);
  expect(here.x).toBeCloseTo(after.x,6);
  expect(here.y).toBeCloseTo(after.y,6);
});

test("finishing a sketch near its first point closes it once without a duplicate at the seam", () => {
  const stroke = [{x:10,y:15},{x:100,y:-60},{x:120,y:38},{x:15,y:16}];
  const lap = drawStroke(blank(), stroke, 1, 4);
  expect(lap.closed).toBe(true);
  expect(lap.nodes).toHaveLength(3);
  const route = add(blank(),stroke.slice(0,2));
  expect(drawStroke(route,stroke.slice(1),1,4)).toEqual(lap);
  expect(drawStroke(route,[stroke[1],stroke[1]],1,4)).toEqual(route);
  expect(drawStroke(blank(),stroke,4,4).closed).toBe(false);
});

test("freehand closes a route at its laid start line",()=>{
  const plan=layStart(blank(),{x:500,y:0})!;
  const lap=drawStroke(plan,[plan.nodes.at(-1)!,{x:800,y:200},{x:500,y:400},{x:100,y:200},plan.nodes[0]],1,4);
  expect(lap.closed).toBe(true);
  expect(lap.nodes[0].x).toBeCloseTo(500);
  expect(lap.grid!.laid).toBeUndefined();
});
