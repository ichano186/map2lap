import {expect, test} from "bun:test";
import {distance, mix, point, type Vec} from "./curves";
import {cut} from "./cut";
import {add, blank, patch, reverse, setClosed, trace, type Layout} from "./layout";
import {profile} from "./profile";
import {validate} from "./project";
import {addVia, bendWay, closeCircuit, drawPit, dropPiece, dropVia, fitStart, growStart, layStart, joinedPit, lineAt, movePit, newPit, pitOf, reanchorPit, setLine, setWay, startShape, type PitLane} from "./startPit";

const shapeOf = (plan: Layout) => { const road = trace(plan); return startShape(plan, road, profile(plan, road))!; };
const kinds = (plan: Layout) => shapeOf(plan).problems.map(p => p.kind);
const pit = (plan: Layout) => pitOf(plan) as PitLane;
const drag = (plan: Layout, part: Parameters<typeof movePit>[2], p: Vec) => movePit(plan, trace(plan), part, p, 4, shapeOf(plan).pit);
const draw = (plan: Layout, name: "entry" | "exit", ...points: Vec[]) => points.reduce((value, p) => drawPit(value, trace(value), name, p, 4), plan);
/** A straight of 300 m along x with the line behind its grid, as the first two clicks lay it. */
const few = {slots: 6, gap: 16};
const begun = () => layStart({...add(blank(), [{x: 0, y: 0}]), grid: few}, {x: 300, y: 0})!;
const lap = () => closeCircuit(add(begun(), [{x: 420, y: 150}, {x: 300, y: 300}, {x: 0, y: 300}, {x: -120, y: 150}]));
const joined = (plan: Layout) => drag(drag(plan, "entry", {x: -20, y: 5}), "exit", {x: 200, y: 5});

test("one click lays the start area with its line there, in one piece", () => {
  const plan = layStart(blank(), {x: 500, y: 40})!, shape = shapeOf(plan);
  expect(plan.nodes).toHaveLength(2);
  expect(plan.nodes.map(p => p.y)).toEqual([40, 40]);
  shape.across.forEach(p => expect(p.x).toBeCloseTo(500));
  expect(shape.slots).toHaveLength(20);
  expect(shape.pit!.boxes).toHaveLength(20);
  expect(kinds(plan)).toEqual(["exit"]);
  expect(validate(plan)).toBe(plan);
  // A road that is there keeps its start.
  expect(layStart(plan, {x: 0, y: 0})).toBeNull();
});

test("the start area grows and shrinks with its grid and boxes, and its line stays", () => {
  const plan = layStart({...blank(), grid: few}, {x: 500, y: 0})!, on = (value: Layout) => shapeOf(value).across[0].x, more = fitStart(plan, {...plan, grid: {...plan.grid!, slots: 20}});
  const boxes = fitStart(plan, {...plan, pit: {...pit(plan), count: 32}});
  for (const value of [more, boxes]) {
    expect(value.nodes).toHaveLength(2);
    expect(on(value)).toBeCloseTo(500);
    expect(value.nodes[0].x).toBeLessThan(plan.nodes[0].x);
    expect(value.nodes[1].x).toBeGreaterThan(plan.nodes[1].x);
    expect(kinds(value).filter(kind => kind !== "exit")).toEqual([]);
  }
  const back = fitStart(more, {...more, grid: {...more.grid!, slots: 6}});
  back.nodes.forEach((p, i) => expect(p.x).toBeCloseTo(plan.nodes[i].x));
  // A road that was drawn on from the area stays where it is.
  const drawn = add(plan, [{x: 700, y: 200}]), longer = fitStart(drawn, {...drawn, grid: {...drawn.grid!, slots: 20}});
  expect(on(longer)).toBeCloseTo(500);
  expect(longer.nodes.slice(1)).toEqual(drawn.nodes.slice(1));
});

test("a track with a start area keeps its line where it closes", () => {
  const drawn = add(layStart({...blank(), grid: few}, {x: 500, y: 0})!, [{x: 800, y: 200}, {x: 500, y: 400}, {x: 300, y: 200}]), closed = closeCircuit(drawn);
  expect(closed.nodes[0].x).toBeCloseTo(500);
  expect(closed.grid!.laid).toBeUndefined();
});

test("the start straight of a lap grows with its grid and boxes, and the bends keep their shape", () => {
  const plan = joined(lap()), more = fitStart(plan, {...plan, grid: {...plan.grid!, slots: 20}}), shape = shapeOf(more);
  expect(kinds({...plan, grid: {...plan.grid!, slots: 20}})).toContain("grid");
  expect(shape.problems.map(p => p.text)).toEqual([]);
  expect(distance(more.nodes[0], plan.nodes[0])).toBeLessThan(.01);
  // The bend before the start moves back as a whole, and the road on the other side gets longer.
  const at = (value: Layout, x: number, y: number) => value.nodes.findIndex(p => Math.abs(p.x-x) < 1 && Math.abs(p.y-y) < 1), bend = at(plan, -120, 150), old = at(plan, 0, 0);
  const shift = more.nodes[bend].x-plan.nodes[bend].x;
  expect(shift).toBeLessThan(-50);
  expect(more.nodes[old].x-plan.nodes[old].x).toBeCloseTo(shift);
  expect(more.nodes[at(plan, 420, 150)]).toEqual(plan.nodes[at(plan, 420, 150)]);
  expect(validate(more)).toBe(more);
  // What fits changes nothing.
  const less = {...plan, grid: {...plan.grid!, slots: 5}};
  expect(fitStart(plan, less)).toBe(less);
});

test("the ends of the pits make room for more boxes, on a lap and on a route", () => {
  const route = drag(add(begun(), [{x: 500, y: 150}]), "exit", {x: 110, y: 5});
  for (const plan of [drag(joined(lap()), "exit", {x: 130, y: 5}), route]) {
    const value = {...plan, grid: {...plan.grid!, slots: 24}}, off = (p: Layout) => shapeOf(p).pit!.ends.exit.p.x-Math.max(...shapeOf(p).pit!.boxes.flat().map(q => q.x));
    expect(kinds(plan)).toEqual([]);
    expect(kinds(value)).toContain("order");
    expect(kinds(fitStart(plan, value))).toEqual([]);
    expect(off(fitStart(plan, value))).toBeGreaterThan(15);
  }
});

test("a lap whose line lies on a curve gets a straight there when the grid needs it", () => {
  const round = setClosed(add(blank(), [{x: 0, y: 0}, {x: 200, y: 0}, {x: 300, y: 150}, {x: 200, y: 300}, {x: 0, y: 300}, {x: -100, y: 150}]), true);
  const plan = setLine(round, 0, .5)!, value = {...plan, grid: {...plan.grid!, slots: 24}}, more = fitStart(plan, value);
  expect(kinds(value)).toContain("grid");
  expect(shapeOf(more).problems.map(p => p.kind).filter(kind => kind !== "entry" && kind !== "exit")).toEqual([]);
  expect(distance(more.nodes[0], plan.nodes[0])).toBeLessThan(.01);
});

test("a first point that is there begins the start area, and the click gives its direction", () => {
  const plan = begun(), shape = shapeOf(plan);
  expect(plan.nodes.map(p => p.x)).toEqual([0, 300]);
  expect(shape.line).toBe(48);
  expect(shape.slots).toHaveLength(6);
  expect(shape.slots.flat().every(p => p.x > 0 && p.x < 48 && Math.abs(p.y) < 5)).toBe(true);
  expect(shape.pit!.boxes).toHaveLength(6);
  // Right of the road in driving direction, which is down on the screen.
  expect(shape.pit!.row.every(p => p.y > 5)).toBe(true);
  expect(validate(plan)).toBe(plan);
});

test("a route only needs the way out of the pits, a lap the way in as well", () => {
  expect(kinds(begun())).toEqual(["exit"]);
  expect(kinds(drag(begun(), "exit", {x: 200, y: 5}))).toEqual([]);
  expect(kinds(lap())).toEqual(["entry", "exit"]);
});

test("closing a route keeps the start line at its place", () => {
  const plan = lap();
  expect(distance(plan.nodes[0], {x: 48, y: 0})).toBeLessThan(.01);
  expect(lineAt(plan, trace(plan))).toBe(0);
  expect(shapeOf(plan).slots.flat().every(p => p.x < 48)).toBe(true);
  // Opened again the road starts at the line, so the line moves on by the length of the grid.
  const route = setClosed(plan, false);
  expect(lineAt(route, trace(route))).toBe(48);
});

test("a line that made room for a longer grid stays there as well when the route closes", () => {
  const route: Layout = {...setClosed(lap(), false), grid: {slots: 12, gap: 16}}, drawn = begun(), long = {...drawn, grid: {...drawn.grid!, slots: 12}};
  expect(closeCircuit(add(long, [{x: 300, y: 300}, {x: 0, y: 300}])).nodes[0]).toMatchObject({x: 96, y: 0});
  // Without a line of its own a route closes at its first point, as before.
  expect(closeCircuit(route).nodes[0].id).toBe(route.nodes[0].id);
});

test("an end holds on to the road where it is dropped, and stays loose beside it", () => {
  const plan = joined(lap());
  expect(kinds(plan)).toEqual([]);
  const {ends} = shapeOf(plan).pit!;
  expect(ends.entry.on && ends.exit.on).toBe(true);
  expect(ends.exit.p.x).toBeCloseTo(200, 0);
  const loose = drag(plan, "exit", {x: 200, y: 60});
  expect(pit(loose).exit).toEqual({at: {x: 200, y: 60}});
  expect(kinds(loose)).toEqual(["exit"]);
});

test("an exit behind the boxes, a lane across the road, boxes in a bend and a grid that is too long are reported", () => {
  expect(kinds(drag(joined(lap()), "exit", {x: 20, y: 5}))).toContain("order");
  const close = lap(), {row} = shapeOf(close).pit!;
  expect(kinds(drag(drag(close, "entry", {x: row[0].x-60, y: 5}), "exit", {x: row.at(-1)!.x+8, y: 5}))).toEqual(["order"]);
  const across = drag(joined(lap()), "boxes", {x: 48, y: -9});
  expect(pit(across).side).toBe("left");
  const looped = draw(lap(), "exit", {x: 120, y: 20}, {x: 150, y: -40}, {x: 200, y: 5});
  expect(kinds(looped)).toContain("room");
  expect(kinds(drag(joined(lap()), "boxes", {x: 420, y: 150}))).toContain("boxes");
  expect(kinds({...lap(), grid: {slots: 32, gap: 40}})).toContain("grid");
  expect(kinds({...begun(), grid: {slots: 32, gap: 40}})).toContain("grid");
});

test("the ways are drawn like the road: click by click from the loose end until the road is reached", () => {
  const out = draw(lap(), "exit", {x: 120, y: 30}, {x: 170, y: 40}, {x: 230, y: 4});
  expect(pit(out).exit).toMatchObject({via: [{x: 120, y: 30}, {x: 170, y: 40}], on: {}});
  expect(kinds(out)).toEqual(["entry"]);
  // The way in is drawn backwards from the boxes, and kept in driving direction.
  const both = draw(out, "entry", {x: -40, y: -30}, {x: -90, y: -20}), {entry} = pit(both);
  expect(entry).toEqual({via: [{x: -40, y: -30}], at: {x: -90, y: -20}});
  expect(validate(both)).toBe(both);
});

test("a way bends under the pointer, takes a point without changing and gives it back", () => {
  const plan = draw(lap(), "exit", {x: 130, y: 30}, {x: 230, y: 4}), shape = shapeOf(plan).pit!;
  const place = (p: Layout, piece: number, t: number) => point(trace(shapeOf(p).pit!.plans.exit).sections[piece+1], t);
  const bent = bendWay(plan, shape, "exit", 1, .5, {x: 0, y: 12}, true);
  expect(place(bent, 1, .5).y).toBeGreaterThan(place(plan, 1, .5).y+8);
  expect(pit(bent).exit.curves).toHaveLength(2);
  const more = addVia(bent, shapeOf(bent).pit!, "exit", 1, .5);
  expect(pit(more).exit.via).toHaveLength(2);
  expect(distance(pit(more).exit.via![1], place(bent, 1, .5))).toBeLessThan(.01);
  expect(distance(place(more, 1, .5), place(bent, 1, .25))).toBeLessThan(.5);
  expect(pit(dropVia(more, shapeOf(more).pit!, "exit/1")).exit.via).toHaveLength(1);
  expect(pit(drag(more, "exit/0", {x: 125, y: 33})).exit.via![0]).toEqual({x: 125, y: 33});
  expect(validate(more)).toBe(more);
  // It leaves the boxes and reaches the road without a kink, also after the bend.
  const way = shapeOf(bent).pit!.ways.exit.flat(), [a, b] = way, [c, d] = way.slice(-2);
  expect(Math.abs((b.y-a.y)/(b.x-a.x))).toBeLessThan(.12);
  expect(Math.abs((d.y-c.y)/(d.x-c.x))).toBeLessThan(.12);
  const back = reanchorPit(bent, reverse(bent)), far = shapeOf(back).pit!.ways.entry.flat();
  expect(Math.min(...far.map(p => distance(p, place(bent, 1, .5))))).toBeLessThan(1);
});

test("cutting, bending and reversing the road leave the pits where they are", () => {
  const plan = joined(lap()), before = shapeOf(plan).pit!;
  const same = (next: Layout, a: "entry" | "exit", b: "entry" | "exit") => {
    const now = shapeOf(next).pit!;
    expect(distance(now.ends[a].p, before.ends.entry.p)).toBeLessThan(.5);
    expect(distance(now.ends[b].p, before.ends.exit.p)).toBeLessThan(.5);
    expect(distance(mix(now.row[0], now.row.at(-1)!, .5), mix(before.row[0], before.row.at(-1)!, .5))).toBeLessThan(.5);
  };
  same(reanchorPit(plan, cut(plan, 0, .3)!), "entry", "exit");
  const back = reanchorPit(plan, reverse(plan));
  expect(pit(back).side).toBe("left");
  same(back, "exit", "entry");
  expect(kinds(back)).toEqual([]);
  // A bend further away changes nothing here.
  same(reanchorPit(plan, patch(plan, 3, {x: 320, y: 340})), "entry", "exit");
});

test("the line can be put on a finished road, on a lap and on a route", () => {
  const points = [{x: 0, y: 0}, {x: 200, y: 0}, {x: 400, y: 0}, {x: 400, y: 300}, {x: 0, y: 300}];
  const route = add(blank(), points), on = setLine(route, 1, .5)!;
  const middle = (road: Layout) => point(trace(road).sections[1], .5);
  expect(distance(mix(...shapeOf(on).across, .5), middle(route))).toBeLessThan(.1);
  expect(on.pit).toBeDefined();
  const closed = setClosed(route, true), ring = setLine(closed, 1, .5)!;
  expect(distance(ring.nodes[0], middle(closed))).toBeLessThan(.1);
  expect(validate(ring)).toBe(ring);
  // Too close to the beginning of a route the line waits for its grid.
  const early = setLine(route, 0, .05)!;
  expect(lineAt(early, trace(early))).toBe(48);
});

test("pits for a road that is there come connected, on both sides and on a lap and a route", () => {
  const points = [{x: 0, y: 0}, {x: 500, y: 0}, {x: 700, y: 300}, {x: 500, y: 600}, {x: 0, y: 600}, {x: -400, y: 600}, {x: -600, y: 300}, {x: -400, y: 0}];
  const straight = (plan: Layout): Layout => ({...plan, nodes: plan.nodes.map((p, i) => i === 0 || i === 7 ? {...p, curve: {kind: "line"}} : p)});
  const route = straight(add(blank(), points)), ring = setClosed(route, true);
  for (const plan of [route, ring]) for (const side of ["left", "right"] as const) {
    const made = joinedPit(plan, side), {ends} = shapeOf(made).pit!;
    expect(pit(made).side).toBe(side);
    expect(kinds(made)).toEqual([]);
    expect(ends.exit.on).toBe(true);
    // Nobody comes back to the pits of a route.
    expect(ends.entry.on).toBe(plan.closed);
    expect(validate(made)).toBe(made);
  }
});

test("pits that find no room on the road ahead keep a loose end", () => {
  const short = add(blank(), [{x: 0, y: 0}, {x: 30, y: 0}]);
  expect(pit(joinedPit(short, "right"))).toEqual(newPit("right"));
});

test("a track without settings of its own has no problems with the start", () => {
  const plan = add(blank(), [{x: 0, y: 0}, {x: 60, y: 0}]);
  expect(shapeOf(plan)).toMatchObject({pit: null, problems: []});
  expect(kinds({...plan, pit: "none"})).toEqual([]);
});

test("the road behind the line grows with the grid and the boxes, and the line stays", () => {
  // Also behind a line that was put on a road and has a point of its own.
  for (const from of [begun(), setLine(begun(), 0, .2)!]) {
    const start = draw(from, "exit", {x: 250, y: 4}), base = growStart(start), {across, pit: before} = shapeOf(base);
    const more = fitStart(base, {...base, grid: {...base.grid!, slots: 30, columns: 4}}), shape = shapeOf(more);
    expect(distance(mix(...shape.across, .5), mix(...across, .5))).toBeLessThan(.01);
    expect(distance(shape.pit!.ends.exit.p, before!.ends.exit.p)).toBeLessThan(.01);
    const [first] = more.nodes;
    expect(more.nodes).toHaveLength(from.nodes.length);
    expect(first.x).toBeLessThan(-50);
    expect([...shape.slots.flat(), ...shape.pit!.boxes.flat()].every(p => p.x >= first.x)).toBe(true);
    expect(growStart(more)).toBe(more);
  }
  // Every place lies on the road, also close together.
  const tight = {...begun(), grid: {...begun().grid!, slots: 20, gap: 6, columns: 4}};
  expect(shapeOf(tight).slots.flat().every(p => p.x >= 0)).toBe(true);
});

test("boxes that grow past a point of the lane are reported", () => {
  const plan = draw(begun(), "exit", {x: 120, y: 25}, {x: 260, y: 4});
  expect(kinds(plan)).toEqual([]);
  expect(shapeOf({...plan, pit: {...pit(plan), count: 24}}).problems.map(p => p.text)).toContain("The boxes reach past the first point of the pit exit. Move that point or use fewer boxes.");
});

test("a piece of the lane goes over or under the road that it crosses", () => {
  const drawn = draw(lap(), "exit", {x: 110, y: 30}, {x: 200, y: 40}, {x: 260, y: -45}, {x: 350, y: 4});
  const cross = {...drawn, pit: {...pit(drawn)}}, set = (structure: "bridge" | "tunnel") => {
    const way = shapeOf(cross).pit!.plans.exit;
    return setWay(cross, "exit", {...way, nodes: way.nodes.map((p, i) => i === 3 ? {...p, structure} : p)});
  };
  expect(shapeOf(cross).problems.map(p => p.text).join()).toContain("choose Bridge or Tunnel");
  for (const structure of ["bridge", "tunnel"] as const) {
    const plan = set(structure), shape = shapeOf(plan), over = shape.pit!.ways.exit.flat().filter(p => Math.abs(p.y) < 5 && p.x < 300);
    expect(shape.problems.map(p => p.text).join()).not.toContain("choose Bridge");
    expect(over.length).toBeGreaterThan(0);
    expect(over.every(p => structure === "bridge" ? p.h > 5.6 : p.h < -6.4)).toBe(true);
    expect(shape.pit!.ways.exit[0][0].h).toBeCloseTo(0, 5);
    expect(shape.pit!.ways.exit.at(-1)!.at(-1)!.h).toBeCloseTo(0, 5);
    expect(validate(plan)).toBe(plan);
    expect(pit(reanchorPit(plan, reverse(plan))).entry.structures).toEqual([null, null, structure, null].reverse() as never);
  }
});

test("a grid stands in as many columns as chosen, and more of them make it shorter", () => {
  const places = (columns: number) => {
    const plan = {...begun(), grid: {slots: 12, gap: 16, columns}}, {slots, problems} = shapeOf(plan);
    const at = slots.map(c => mix(c[0], c[2], .5));
    return {across: new Set(at.map(p => p.y.toFixed(1))).size, long: at[0].x-at[11].x, apart: Math.min(...at.flatMap((p, i) => at.slice(i+1).map(q => distance(p, q)))), problems: problems.map(p => p.kind)};
  };
  expect([1, 2, 3].map(n => places(n).across)).toEqual([1, 2, 3]);
  expect(places(3).long).toBeLessThan(places(2).long);
  expect(places(2).long).toBeLessThan(places(1).long);
  // No car touches the next one, and four abreast need more than ten metres of road.
  expect(places(3).apart).toBeGreaterThan(3);
  expect(places(3).problems).not.toContain("grid");
  expect(places(4).problems).toContain("grid");
});

test("the boxes go along with the grid until the author changes them", () => {
  const plan = {...lap(), grid: {...lap().grid!, slots: 10}};
  expect(shapeOf(plan).pit!.boxes).toHaveLength(10);
  const few: Layout = {...plan, pit: {...pit(plan), count: 4}};
  expect(shapeOf(few).pit!.boxes).toHaveLength(4);
  expect(shapeOf(few).problems.map(p => p.text)).toContain("10 grid places need 10 boxes. There are only 4.");
  // They follow the start line along the road, on a route as well.
  const middle = (p: Layout) => { const {row} = shapeOf(p).pit!; return mix(row[0], row.at(-1)!, .5); };
  for (const start of [lap(), {...begun(), pit: newPit("left")}]) {
    const t = start.closed ? .5 : .58, moved = reanchorPit(start, setLine(start, 0, t)!);
    expect(middle(moved).x-middle(start).x).toBeCloseTo(126, 0);
    // Dragged away they stay.
    const own = drag(start, "boxes", {x: 100, y: 12}), later = reanchorPit(own, setLine(own, 0, t)!);
    expect(distance(middle(later), middle(own))).toBeLessThan(.5);
  }
});

test("a piece of the pit lane can be deleted, and a loose end steps back to the point before it", () => {
  const drawn = draw(lap(), "entry", {x: -40, y: -30}, {x: -70, y: -40}, {x: -100, y: -60});
  expect(pit(drawn).entry).toEqual({at: {x: -100, y: -60}, via: [{x: -70, y: -40}, {x: -40, y: -30}]});
  // The outermost piece begins at the loose end.
  const back = dropPiece(drawn, shapeOf(drawn).pit!, "entry", 0);
  expect(pit(back).entry).toEqual({at: {x: -70, y: -40}, via: [{x: -40, y: -30}]});
  // Between two points the next piece closes the gap.
  const inner = dropPiece(drawn, shapeOf(drawn).pit!, "entry", 1);
  expect(pit(inner).entry).toMatchObject({at: {x: -100, y: -60}, via: [{x: -40, y: -30}]});
  const last = [0, 0].reduce(plan => dropPiece(plan, shapeOf(plan).pit!, "entry", 0), back);
  expect(pit(last).entry).toEqual({});
  expect(dropPiece(last, shapeOf(last).pit!, "entry", 0)).toBe(last);
  // An end on the road lets go of it.
  const out = draw(lap(), "exit", {x: 120, y: 30}, {x: 170, y: 40}, {x: 230, y: 4});
  expect(pit(dropPiece(out, shapeOf(out).pit!, "exit", 2)).exit).toEqual({at: {x: 170, y: 40}, via: [{x: 120, y: 30}]});
});
