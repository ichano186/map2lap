import {expect, test} from "bun:test";
import type {Vec} from "./curves";
import {courseSurface} from "./courseSurface";
import {DEFAULT_DESIGN, type FastDesign} from "./fastDesign";
import {generatedTerrain, worldDefaults, type TerrainOptions} from "./landscape";
import {add, blank, reverse, trace, type Deck, type Layout} from "./layout";
import {roadMesh} from "./pavement";
import {ramp} from "./pitWays";
import {profile, setLevel} from "./profile";
import {closeCircuit, drawPit, layStart, pitOf, reanchorPit, setWay, startShape, validPit} from "./startPit";
import {boundary, edgeField} from "./terrainField";
import {markers} from "./export/markers";
import {terrainSampler} from "./scenery";
import {pitSurface, shapeTerrain, terrainSites} from "./terrain";

const draw = (plan: Layout, name: "entry" | "exit", ...points: Vec[]) => points.reduce((value, p) => drawPit(value, trace(value), name, p, 4), plan);
const begun = () => layStart({...add(blank(), [{x: 0, y: 0}]), grid: {slots: 6, gap: 16}}, {x: 400, y: 0})!;
const route = () => draw(begun(), "exit", {x: 140, y: 20}, {x: 220, y: 5});
const lap = () => {
  const plan = closeCircuit(add(begun(), [{x: 520, y: 150}, {x: 400, y: 300}, {x: -200, y: 300}, {x: -320, y: 150}, {x: -200, y: 0}]));
  // The road back to the start is a curve, so the entry looks for it further away.
  const out = draw(plan, "exit", {x: 200, y: 5});
  return drawPit(out, trace(out), "entry", {x: -80, y: 5}, 40);
};
/** The mirror image, with the pits on the left. */
const left = () => { const plan = draw({...begun(), pit: {...pitOf(begun())!, side: "left"}}, "exit", {x: 140, y: -20}, {x: 220, y: -5}); return plan; };
const over = (structure: "bridge" | "tunnel") => {
  const plan = draw(begun(), "exit", {x: 110, y: 40}, {x: 190, y: 45}, {x: 250, y: -45}, {x: 370, y: -5}), way = startShape(plan, trace(plan), profile(plan, trace(plan)))!.pit!.plans.exit;
  return setWay(plan, "exit", {...way, nodes: way.nodes.map((p, i) => i === 3 ? {...p, structure} : p)});
};

function build(plan: Layout, design?: FastDesign) {
  const road = trace(plan), surface = courseSurface(plan, road, profile(plan, road));
  const settings: TerrainOptions = generatedTerrain(design) ?? {form: "flat", relief: 0, scale: 100, seed: 1, width: 80, blend: 30} as TerrainOptions;
  const sites = terrainSites(surface, settings.width, design), land = shapeTerrain(sites, settings);
  return {surface, sites, land, lane: pitSurface(sites)!, deck: roadMesh(surface as Parameters<typeof roadMesh>[0], 0)};
}

type Faces = {position: ArrayLike<number>; indices: ArrayLike<number>};
/** The heights of all faces above a place. */
function heights(meshes: Faces[]) {
  const size = 4, cells = new Map<string, [Faces, number][]>();
  for (const mesh of meshes) for (let i = 0; i < mesh.indices.length; i += 3) {
    const c = [0, 1, 2].map(k => 3*mesh.indices[i+k]), xs = c.map(k => mesh.position[k]), zs = c.map(k => mesh.position[k+2]);
    for (let u = Math.floor(Math.min(...xs)/size); u <= Math.max(...xs)/size; u++) for (let v = Math.floor(Math.min(...zs)/size); v <= Math.max(...zs)/size; v++) {
      const key = u+"/"+v;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push([mesh, i]);
    }
  }
  return (x: number, z: number) => (cells.get(Math.floor(x/size)+"/"+Math.floor(z/size)) ?? []).flatMap(([{position: p, indices: t}, i]) => {
    const [a, b, c] = [0, 1, 2].map(k => 3*t[i+k]), det = (p[b+2]-p[c+2])*(p[a]-p[c])+(p[c]-p[b])*(p[a+2]-p[c+2]);
    if (Math.abs(det) < 1e-9) return [];
    const u = ((p[b+2]-p[c+2])*(x-p[c])+(p[c]-p[b])*(z-p[c+2]))/det, v = ((p[c+2]-p[a+2])*(x-p[c])+(p[a]-p[c])*(z-p[c+2]))/det;
    return u < -1e-6 || v < -1e-6 || u+v > 1+1e-6 ? [] : [u*p[a+1]+v*p[b+1]+(1-u-v)*p[c+1]];
  });
}

/** Look down every 40 cm around the pit lane. There is ground everywhere, nothing covers the lane, and it has no step. */
function check(plan: Layout, design?: FastDesign, built = false, lineX = 0) {
  const {sites, land, lane, deck} = build(plan, design), {start, end} = sites.pit!, ground = heights([{position: land.positions, indices: land.triangles.subarray(0, land.bedStart)}]);
  const paved = heights([lane, deck, ...land.verges.filter(m => m.surface === "road").flatMap(m => m.parts)]), soft = heights(land.verges.filter(m => m.surface !== "road").flatMap(m => m.parts));
  const alone = heights([lane]), found = {holes: 0, covered: 0, steps: 0, looks: 0}, spots: string[] = [];
  for (const {guide, strip} of sites.lanes) guide.forEach((row, i) => {
    if (built && (strip.bridge[i] || strip.bridge[i-1] || strip.tunnel[i] || strip.tunnel[i-1])) return;
    const dx = row.right.x-row.left.x, dz = row.right.y-row.left.y, wide = Math.hypot(dx, dz);
    if (wide < .3) return;
    for (let v = -3; v <= wide+3; v += .4) {
      // A few centimetres off the rows, so no ray runs along an edge.
      const x = row.left.x+dx*(v+.013)/wide+.011, z = row.left.y+dz*(v+.013)/wide+.017, hard = paved(x, z), all = [...hard, ...soft(x, z), ...ground(x, z)], own = alone(x, z);
      found.looks++;
      const tell = (what: keyof typeof found) => { found[what]++; if (spots.length < 6) spots.push(`${what} ${x.toFixed(1)}/${z.toFixed(1)} row ${i} v ${v.toFixed(1)}`); };
      if (!all.length) tell("holes");
      // The corners of the boxes are upright but for two centimetres.
      if (own.length && Math.abs(x-lineX-start) > .05 && Math.abs(x-lineX-end) > .05 && ground(x, z).some(h => h > own[0]-.005)) tell("covered");
      if (hard.length > 1 && Math.max(...hard)-Math.min(...hard) > .03) tell("steps");
    }
  });
  return {...found, spots};
}
const clean = {holes: 0, covered: 0, steps: 0, spots: []};

test("the pit lane lies in the ground without a hole or a step on a route, a lap and on the left", () => {
  for (const [plan, line] of [[route(), 0], [lap(), 48], [left(), 0]] as const) {
    const {looks, ...found} = check(plan, undefined, false, line);
    expect(looks).toBeGreaterThan(500);
    expect(found).toEqual(clean);
  }
});

test("beside a bridge or a tunnel of the lane the ground closes as well", () => {
  for (const kind of ["bridge", "tunnel"] as const) {
    const {looks, ...found} = check(over(kind), undefined, true);
    expect(looks).toBeGreaterThan(500);
    expect(found).toEqual(clean);
  }
});

test("the lane follows a banked road on a hill, also with the strips of a design", () => {
  const plan = {...route(), nodes: route().nodes.map(p => ({...p, bank: 4}))}, hill = setLevel(setLevel(plan, 0, 0, 0), 1, 1, 24);
  for (const design of [undefined, ...(["alpine", "city", "touge"] as const).map(world => ({world, ...DEFAULT_DESIGN, generated: worldDefaults(world)}))] as (FastDesign | undefined)[]) {
    const {looks, ...found} = check(hill, design);
    expect(looks).toBeGreaterThan(500);
    expect(found).toEqual(clean);
  }
});

test("the ground of the boxes stands where the author put them and none is paved without them", () => {
  const {lane, sites} = build(route()), xs = Array.from({length: lane.position.length/3}, (_, i) => lane.position[3*i]);
  expect(sites.pit).toMatchObject({slots: 6, square: true, side: "right"});
  expect(Math.min(...xs)).toBeCloseTo(sites.pit!.start-.02, 3);
  expect(pitSurface(build({...route(), pit: "none"}).sites)).toBeUndefined();
  expect(pitSurface(build({...route(), pit: "none"}, {world: "alpine", ...DEFAULT_DESIGN}).sites)).toBeUndefined();
  const seen = build(lap()).lane, z = Array.from({length: seen.position.length/3}, (_, i) => seen.position[3*i+2]), x = Array.from(z, (_, i) => seen.position[3*i]);
  // On a lap they stand on both sides of the first point.
  expect(Math.min(...x)).toBeLessThan(-60);
  expect(Math.max(...x)).toBeGreaterThan(150);
});

test("the inner side of an outline is known beside an upright corner as well", () => {
  // The road is 5 m wide on this side and gets a shoulder that runs out at the corner of the boxes.
  const row = (x: number, right: number) => [{x, z: -5, h: 0}, {x, z: right, h: 0}], {edges} = boundary([...row(0, 11), ...row(18, 5.4), ...row(19.18, 5), ...row(19.2, 28), ...row(80, 28)]);
  const field = edgeField(edges);
  for (const [x, z] of [[24, 4], [21, 2], [30, 1], [19.5, 4.9]]) expect(field(x, z).d).toBeLessThan(0);
  for (const [x, z] of [[17, 8], [18.5, 20], [10, 11]]) expect(field(x, z).d).toBeGreaterThan(0);
});

test("the road and the boxes stay free of ground over their whole length", () => {
  for (const world of ["alpine", "grandprix"] as const) for (const plan of [route(), left()]) {
    const {sites, land, deck, lane} = build(plan, {world, ...DEFAULT_DESIGN, generated: worldDefaults(world)}), ground = heights([{position: land.positions, indices: land.triangles.subarray(0, land.bedStart)}]);
    const paved = heights([deck, lane]), covered: string[] = [];
    for (let x = 1.03; x < 390; x += 1.7) for (let z = -32.41; z < 33; z += .9) {
      const [h] = paved(x, z);
      if (h !== undefined && Math.abs(x-sites.pit!.start) > .05 && Math.abs(x-sites.pit!.end) > .05 && ground(x, z).some(y => y > h-.005)) covered.push(x.toFixed(1)+"/"+z.toFixed(1));
    }
    expect(covered).toEqual([]);
  }
});

const middle = (corners: {x: number; y: number}[]) => ({x: corners.reduce((sum, p) => sum+p.x/4, 0), z: corners.reduce((sum, p) => sum+p.y/4, 0)});
/** The cars of the exported track, next to what the plan shows. */
function cars(plan: Layout) {
  const {surface, deck} = build(plan), road = trace(plan), shape = startShape(plan, road, profile(plan, road))!;
  const made = markers({deck, surface, closed: !!plan.closed} as unknown as Parameters<typeof markers>[0]), at = (name: string) => made.nodes.filter(n => n.name.startsWith(name)).map(({matrix: m}) => ({x: m[12], z: m[14]}));
  return {made, shape, starts: at("AC_START_"), pits: at("AC_PIT_")};
}
const near = (a: {x: number; z: number}, b: {x: number; z: number}) => expect(Math.hypot(a.x-b.x, a.z-b.z)).toBeLessThan(.15);

test("the exported cars stand on the drawn grid places and in the drawn boxes", () => {
  const wide = (plan: Layout): Layout => ({...plan, grid: {...plan.grid!, slots: 9, columns: 3}});
  for (const plan of [route(), left(), lap(), wide(route()), wide(lap())]) {
    const {made, shape, starts, pits} = cars(plan), boxes = shape.pit!.boxes.map(middle);
    expect(starts).toHaveLength(shape.slots.length);
    starts.forEach((p, i) => near(p, middle(shape.slots[i])));
    expect(pits).toHaveLength(starts.length);
    pits.forEach((p, i) => near(p, boxes[boxes.length-1-i]));
    if (!plan.closed) expect(made.start).toBeCloseTo(shape.line);
  }
});

test("the start line reaches over the pits beside it and over a lane that passes it", () => {
  const ends = (plan: Layout, name: string) => cars(plan).made.nodes.filter(n => n.name.startsWith(name)).map(n => n.matrix[14]);
  const away = (plan: Layout) => ({...plan, pit: {...pitOf(plan)!, count: 2, place: {node: plan.nodes[0].id, t: .2}}});
  for (const [plan, name] of [[route(), "AC_AB_START"], [lap(), "AC_TIME_0"]] as const) {
    const [l, r] = ends(plan, name);
    expect(l).toBeCloseTo(-5);
    expect(r).toBeGreaterThan(5+17);
  }
  expect(ends(left(), "AC_AB_START")[0]).toBeLessThan(-5-17);
  const [, lane] = ends(away(lap()), "AC_TIME_0");
  expect(lane).toBeGreaterThan(5+2);
  for (const name of ["AC_TIME_1", "AC_AB_FINISH"]) for (const plan of [lap(), route()]) {
    const nodes = cars(plan).made.nodes.filter(n => n.name.startsWith(name)).map(n => n.matrix);
    if (nodes.length) expect(Math.hypot(nodes[0][12]-nodes[1][12], nodes[0][14]-nodes[1][14])).toBeCloseTo(10, 0);
  }
});

test("cars that would not get out of their box start on the grid", () => {
  for (const plan of [begun(), {...begun(), pit: "none" as const}]) { const {starts, pits} = cars(plan); expect(pits).toEqual(starts); }
});

test("a grid longer than its road leaves out the places without road", () => {
  const plan = lap(), {made, starts} = cars({...plan, grid: {...plan.grid!, slots: 200, gap: 20, columns: 1}}), length = trace(plan).length;
  expect(made.slots).toBe(starts.length);
  expect(made.slots).toBeLessThan(length/20+1);
  expect(made.grid.every(({s}) => s > 0)).toBe(true);
});

test("a rail beside the road stands on the ground below a bridge of the pit lane", () => {
  const {land} = build(over("bridge"), {world: "alpine", ...DEFAULT_DESIGN, generated: worldDefaults("alpine")}), at = terrainSampler(land);
  const deck = land.verges.filter(m => /bridge/.test(m.name)).flatMap(m => m.parts.flatMap(p => Array.from({length: p.position.length/3}, (_, i) => p.position.subarray(3*i, 3*i+3))));
  // The ramps are ground themselves. Between them the bridge crosses the road.
  const above = deck.filter(p => p[1] > 4 && p[0] > 200 && p[0] < 235);
  expect(above.length).toBeGreaterThan(20);
  for (const [x, , z] of above) expect(at(x, z) ?? 0).toBeLessThan(1);
});

test("a ramp of the lane keeps the slope at its ends without swinging past them", () => {
  const steady = ramp({s: 0, h: 0, grade: .05}, {s: 200, h: 10, grade: .05});
  for (let s = 0; s <= 200; s += 20) expect(steady(s)).toBeCloseTo(s*.05, 6);
  const away = ramp({s: 0, h: 0, grade: .1}, {s: 300, h: 0, grade: 0}), all = Array.from({length: 301}, (_, s) => away(s));
  expect(away(.01)/.01).toBeCloseTo(.1, 2);
  expect(Math.max(...all)).toBeLessThan(1.2);
});

const pitNow = (plan: Layout) => startShape(plan, trace(plan), profile(plan, trace(plan)))!;
/** The same exit with values of the author on the piece that crosses the road. */
const shaped = (structure: "bridge" | "tunnel", deck: Deck) => {
  const plan = over(structure), way = pitNow(plan).pit!.plans.exit;
  return setWay(plan, "exit", {...way, nodes: way.nodes.map((p, i) => i === 3 ? {...p, deck} : p)});
};

for (const structure of ["bridge", "tunnel"] as const) test(`the author sets height, slope and ramps of a ${structure} of the pit lane`, () => {
  const [own] = pitNow(over(structure)).pit!.decks, now = (deck: Deck) => pitNow(shaped(structure, deck)).pit!.decks[0];
  expect(own).toMatchObject({end: "exit", structure, slope: 0, clear: structure === "bridge" ? 4.5 : 5.5});
  const higher = now({clear: own.clear+2});
  expect(higher.apart-own.apart).toBeCloseTo(2, 5);
  expect(higher.ramps).toBeGreaterThan(own.ramps);
  const tilted = now({slope: 3});
  expect(tilted.slope).toBe(3);
  // Its closer end keeps the room.
  expect(tilted.apart).toBeGreaterThan(own.apart-.01);
  const steep = own.ramps+4, short = now({ramps: steep});
  expect(short.ramps).toBeCloseTo(steep, 1);
  // Steeper ramps are shorter, so more of the lane stays on the ground.
  const raised = (plan: Layout) => build(plan).surface.pits!.ways.flatMap(w => w.rows).filter(r => Math.abs(r.h) > .5).length;
  expect(raised(shaped(structure, {ramps: steep}))).toBeLessThan(raised(over(structure)));
  check(shaped(structure, {clear: own.clear+1, slope: 2, ramps: steep}), undefined, true);
});

test("the values of a pit bridge are saved, and turn round with the track", () => {
  const plan = shaped("bridge", {clear: 6, slope: 2, ramps: 14}), saved = JSON.parse(JSON.stringify(plan)) as Layout;
  const valid = (pit: Layout["pit"]) => validPit(pit, new Set(saved.nodes.map(p => p.id)), () => true), own = pitOf(saved)!;
  expect(valid(own)).toBe(true);
  expect(own.exit.decks?.filter(Boolean)).toEqual([{clear: 6, slope: 2, ramps: 14}]);
  expect(valid({...own, exit: {...own.exit, decks: own.exit.decks!.map(d => d && {...d, clear: 99})}})).toBe(false);
  const {entry} = pitOf(reanchorPit(plan, reverse(plan)))!;
  expect(entry.decks?.filter(Boolean)).toEqual([{clear: 6, slope: -2, ramps: 14}]);
});

test("the pit lane has painted edges where it lies free", () => {
  const {sites, land} = build(route()), lines = land.verges.filter(m => m.name.endsWith("painted_lines"));
  expect(lines.length).toBeGreaterThan(0);
  const paved = heights([pitSurface(sites)!]);
  for (const {parts: [{position}]} of lines) for (let i = 0; i < position.length; i += 3) {
    // On the asphalt of the lane and just above it.
    const [h] = paved(position[i], position[i+2]);
    expect(position[i+1]-h).toBeGreaterThan(.01);
    expect(position[i+1]-h).toBeLessThan(.05);
  }
});
