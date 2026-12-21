import {expect, test} from "bun:test";
import {add, applyCurve, blank, dragCurve, movePoint, trace} from "./layout";
import {PHI} from "./curves";
import {setLevel} from "./profile";
import {decode, edit, history, simplify, validate, type Timeline} from "./project";

const stroke = Array.from({length:301}, (_, x) => ({x, y: 25*Math.sin(x/35) + .4*Math.cos(x)}));

test("a freehand stroke becomes a small set of regular editable points with the exact endpoints", () => {
  const anchors = simplify(stroke, 4);
  expect(anchors.length).toBeGreaterThan(4);
  expect(anchors.length).toBeLessThan(20);
  expect(anchors[0]).toEqual(stroke[0]);
  expect(anchors.at(-1)).toEqual(stroke.at(-1)!);
  expect(simplify(stroke, 10).length).toBeLessThan(anchors.length);
  const plan = add(blank(), anchors);
  expect(trace(plan).sections).toHaveLength(anchors.length - 1);
  expect(movePoint(plan, 1, {x:23,y:45}).nodes[1].y).toBe(45);
  expect(simplify([stroke[0], stroke[0]], 4)).toHaveLength(1);
});

test("a project round trips through a file and rejects malformed geometry before replacing the draft", () => {
  const plan = setLevel(applyCurve(add(blank(), simplify(stroke, 4)), 1, {kind:"spiral", sweep:145, ratio:PHI}), 1,.42,-3);
  const saved = dragCurve(plan, 3,.55,{x:4,y:33});
  expect(decode(JSON.stringify(saved))).toEqual(saved);
  expect(() => decode("not a file")).toThrow();
  for (const bad of [null, {}, {...plan, version:2}, {...plan, levels:[{node:100000, t:1, h:0}]},
    {...plan, nodes:[plan.nodes[0],plan.nodes[0]]}, {...plan, nodes:[{...plan.nodes[0], curve:{kind:"spiral",sweep:0,ratio:1}}]},
    {...plan, nodes:[{...plan.nodes[0], x:NaN}]}, {...plan, width:-1}, {...plan, name: null}]) {
    expect(() => validate(bad)).toThrow();
  }
});

test("a drag is one undo step, cancelled previews and new edits leave no stale redo", () => {
  const start = add(blank(), [stroke[0],stroke[50]]), middle = movePoint(start, 1, stroke[80]), final = movePoint(start, 1, stroke[100]);
  let h: Timeline = history(start);
  h = edit(edit(h, {preview:middle}), {preview:final});
  expect(h.saved).toEqual(start);
  expect(edit(h, "cancel").draft).toEqual(start);
  h = edit(h, {commit:final});
  expect(h.saved).toEqual(final);
  h = edit(h,"undo");
  expect(h.saved).toEqual(start);
  expect(edit(h,"redo").saved).toEqual(final);
  expect(edit(edit(h, {commit:middle}), "redo").saved).toEqual(middle);
});

test("a repeated last pointer sample on a straight keeps the endpoint",()=>{
  const a = {x:0,y:0}, b={x:100,y:0};
  expect(simplify([a,b,b],2)).toEqual([a,b]);
  expect(simplify([a,a,b,b],2)).toEqual([a,b]);
});

test("a coincident pair cannot create a zero length road, returning to a non-adjacent point is fine",()=>{
  const a = {x:0,y:0}, b={x:100,y:0}, c={x:100,y:100};
  expect(()=>validate(add(blank(),[a,a,b]))).toThrow();
  expect(()=>validate(add({...blank(),closed:true},[a,b,c,a]))).toThrow();
  expect(()=>validate(add(blank(),[a,b,c,a]))).not.toThrow();
});
