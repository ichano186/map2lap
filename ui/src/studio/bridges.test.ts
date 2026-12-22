import {expect, test} from "bun:test";
import {bridgeOver, crossings, setStructure} from "./bridges";
import {cut, drop} from "./cut";
import {problems} from "./joints";
import {add, blank, dissolve, reverse, split, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {validate} from "./project";
import {ribbon} from "./road";
import {terrainSampler} from "./scenery";
import {trackScene} from "./export/scene";
import type {Part} from "./model";
import {roadAt} from "./designCourse";
import type {SongDesign} from "../designCatalog";
import {DEFAULT_DESIGN, type FastDesign} from "./fastDesign";
import {designKey, SONG_DESIGNS} from "../musicSettings";
import {DEFAULT_TERRAIN, worldDefaults} from "./landscape";
import {shapeTerrain, terrainSites} from "./terrain";

const surfaceOf = (plan: Layout) => { const road = trace(plan); return ribbon(plan, road, profile(plan, road)); };
/** East along y=0, then back over it from north to south at x=100, at a height of its own. */
function eight(height: number) {
  let plan = add(blank(), [{x:0,y:0},{x:200,y:0},{x:300,y:-100},{x:200,y:-200},{x:100,y:-150},{x:100,y:150}]);
  plan = {...plan, nodes: plan.nodes.map((p, i) => i === 0 || i === 4 ? {...p, curve: {kind: "line"}} : p)};
  for (const [i, h] of [[0,0],[1,0],[4,height],[5,height]]) plan = setLevel(plan, i, 0, h);
  return plan;
}
const line = add(blank(), [0,100,200,300].map(x => ({x, y: 0})));

test("a road that passes over itself is found once, with the free height between both levels", () => {
  const found = crossings(surfaceOf(eight(8)));
  expect(found).toHaveLength(1);
  const [{upper, lower, gap, missing, bridged}] = found;
  expect([upper.section, lower.section]).toEqual([4, 0]);
  expect(upper.t).toBeCloseTo(.5, 1);
  expect(lower.t).toBeCloseTo(.5, 1);
  expect(gap).toBeCloseTo(8, 3);
  expect(missing).toBeLessThan(0);
  expect(bridged).toBe(false);
  expect(crossings(surfaceOf(line))).toEqual([]);
  // A slanted straight has rounded rows that are not quite in line.
  const slant = add(blank(), [{x:0,y:0},{x:-190,y:20}]);
  expect(crossings(surfaceOf({...slant, nodes: slant.nodes.map(p => ({...p, curve: {kind: "line" as const}}))}))).toEqual([]);
  const lap = {...add(blank(), [{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}]), closed: true};
  expect(crossings(surfaceOf(lap))).toEqual([]);
});

test("a crossing stays a problem until a bridge with enough height carries the upper road", () => {
  const report = (plan: Layout) => { const s = surfaceOf(plan); return problems(plan, s.road, s).filter(p => p.kind === "crossing"); };
  expect(report(eight(8))).toMatchObject([{section: 4, other: 0, bridged: false}]);
  expect(report(setStructure(eight(8), 4, "bridge"))).toEqual([]);
  const low = report(setStructure(eight(3), 4, "bridge"));
  expect(low).toMatchObject([{section: 4, bridged: true}]);
  expect(low[0].kind === "crossing" && low[0].missing).toBeCloseTo(2.7, 3);
});

test("Make bridge cuts out just the stretch over the lower road and its banks", () => {
  const plan = eight(8), [found] = crossings(surfaceOf(plan)), done = bridgeOver(plan, found)!;
  const surface = surfaceOf(done.plan), decks = surface.parts.filter(p => p.bridge);
  expect(decks).toHaveLength(1);
  expect(surface.parts[done.section].bridge).toBe(true);
  const {rows} = decks[0];
  // Five metres of lower road plus its verge and an 8 m high bank at 1:1.5 on both sides.
  expect(rows[0].y).toBeLessThan(-17);
  expect(rows.at(-1)!.y).toBeGreaterThan(17);
  expect(rows.at(-1)!.s-rows[0].s).toBeLessThan(60);
  expect(surface.length).toBeCloseTo(surfaceOf(plan).length, 3);
  expect(problems(done.plan, surface.road, surface).filter(p => p.kind === "crossing")).toEqual([]);
  expect(validate(done.plan)).toBe(done.plan);
});

test("a bridge survives cutting and reversing, and goes with its section", () => {
  const plan = setStructure(line, 1, "bridge"), on = (p: Layout) => p.nodes.map(n => n.structure === "bridge");
  expect(on(split(plan, 1, .5))).toEqual([false, true, true, false, false]);
  expect(on(cut(plan, 1, .5)!)).toEqual([false, true, true, false, false]);
  expect(on(reverse(plan))).toEqual([false, true, false, false]);
  expect(on(drop(plan, 1)).some(Boolean)).toBe(false);
  expect(on(dissolve(plan, 1))).toEqual(on(plan));
  expect(setStructure(plan, 1, undefined)).toEqual(line);
  expect(() => validate({...line, nodes: line.nodes.map(n => ({...n, structure: "ferry"}))})).toThrow();
});

const flat = {...DEFAULT_TERRAIN, width: 60, form: "flat"} as const;
function build(plan: Layout) {
  const sites = terrainSites(surfaceOf(plan), flat.width), mesh = shapeTerrain(sites, flat);
  return {sites, mesh, at: terrainSampler(mesh), names: mesh.verges.map(m => m.name)};
}

test("the ground drops below a bridge and still carries the road up to both ends", () => {
  const {at, mesh} = build(setStructure(line, 1, "bridge"));
  expect(at(150, 0)).toBeLessThan(-5);
  expect(at(150, 20)!).toBeGreaterThan(at(150, 0)!);
  expect(at(50, 0)).toBeNull();
  expect(at(50, 9)).toBeCloseTo(0, 0);
  // Nothing of the ground may reach through the deck.
  for (let x = 103; x < 198; x += 1) for (const z of [-4, 0, 4]) expect(at(x, z)!).toBeLessThan(-.6);
  for (const v of mesh.positions) expect(Number.isFinite(v)).toBe(true);
});

test("the lower road keeps its level and its ground beneath a bridge", () => {
  const plan = eight(8), {plan: over} = bridgeOver(plan, crossings(surfaceOf(plan))[0])!;
  const {at, mesh, sites} = build(over);
  // Beside the lower road, under the deck: at road level, eight metres below the bridge.
  expect(at(100, 9)!).toBeLessThan(2.5);
  expect(at(100, 9)!).toBeGreaterThan(-2);
  expect(at(100, 0)).toBeNull();
  expect(sites.outside(100, 0).d).toBeLessThan(0);
  const piers = mesh.verges.find(m => m.name === "bridge_piers");
  for (const {position} of piers?.parts ?? []) for (let i = 0; i < position.length; i += 3) expect(Math.abs(position[i+2])).toBeGreaterThan(6);
});

test("a bridge brings its slab, piers and a parapet that a switched off barrier removes", () => {
  const plan = setStructure(line, 1, "bridge"), {names, mesh} = build(plan);
  for (const name of ["bridge_deck", "bridge_piers", "bridge_barrier_left", "bridge_barrier_right", "bridge_shoulder_left"]) expect(names).toContain(name);
  expect(names.some(n => n === "barrier_left")).toBe(false);
  const collides = mesh.verges.filter(m => m.collision).map(m => m.name).sort();
  expect(collides).toEqual(["bridge_barrier_left", "bridge_barrier_right", "bridge_piers"]);
  const open = {...plan, nodes: plan.nodes.map((n, i) => i === 1 ? {...n, edges: {left: {barrier: false}}} : n)};
  expect(build(open).names).not.toContain("bridge_barrier_left");
  expect(build(open).names).toContain("bridge_barrier_right");
  // The slab closes the deck from below: its lowest point lies the depth of the deck under the road.
  const deck = mesh.verges.find(m => m.name === "bridge_deck")!, heights: number[] = [];
  for (const {position} of deck.parts.slice(0, 1)) for (let i = 1; i < position.length; i += 3) heights.push(position[i]);
  expect(Math.max(...heights)).toBeCloseTo(0, 5);
  expect(Math.min(...heights)).toBeCloseTo(-1.2, 5);
});

test("a whole track on a bridge and one that ends on a bridge still build", () => {
  const all = [0,1,2].reduce((p, i) => setStructure(p, i, "bridge"), line);
  for (const plan of [all, setStructure(line, 2, "bridge"), setStructure(line, 0, "bridge")]) {
    const {mesh} = build(plan);
    expect(mesh.triangles.length).toBeGreaterThan(300);
    for (const v of mesh.positions) expect(Number.isFinite(v)).toBe(true);
  }
});

const designed = (world: SongDesign): FastDesign => ({world, ...DEFAULT_DESIGN, generated: {...worldDefaults(world), width: world === "space" ? 9 : 150}});
for (const label of SONG_DESIGNS) test(label+" keeps its ground, rails and structures clear of a bridge", () => {
  const world = designKey(label), plan = eight(9), over = bridgeOver(plan, crossings(surfaceOf(plan))[0])!.plan;
  const design = designed(world), settings = design.generated!, sites = terrainSites(surfaceOf(over), settings.width, design);
  const mesh = shapeTerrain(sites, settings), at = terrainSampler(mesh);
  for (const v of mesh.positions) if (!Number.isFinite(v)) throw new Error("A vertex got lost");
  const names = mesh.verges.map(m => m.name);
  expect(names).toContain("bridge_deck");
  expect(mesh.verges.some(m => m.collision && /^bridge_(concrete|barrier|curb|parapet)_left$/.test(m.name))).toBe(true);
  // The deck runs along x=100 at a height of 9 m. The lower road passes at z=0.
  for (const z of [-14, -11, 11, 14]) for (const x of [96, 100, 104]) {
    const h = at(x, z);
    if (h !== null) expect(h).toBeLessThan(9-1.2);
  }
  const {course} = sites, near = (s: number) => { const f = roadAt(course!.guide, s); return Math.abs(f.x-100) < 12 && Math.abs(f.z) < 12; };
  if (course?.pit) for (let s = course.pit.start; s < course.pit.end; s += 2) expect(near(s)).toBe(false);
  for (const {from, to} of course?.spans ?? []) for (let s = from; s < to; s += 2) expect(near(s)).toBe(false);
});

test("every concrete face looks outwards, and the export carries the bridge with its own collision", () => {
  const scene = trackScene({...setStructure(line, 1, "bridge"), terrain: flat}, {models: {}, sheets: {}}, 2);
  const mesh = (name: string) => scene.meshes.find(m => m.name === name)!;
  // The bridge runs from x=100 to 200 along z=0. A closed body has a positive volume only while its faces look outwards.
  const volume = ({position: p, indices: t}: Part) => {
    let sum = 0;
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i], t[i+1], t[i+2]].map(k => [p[3*k]-150, p[3*k+1], p[3*k+2]]);
      sum += a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
    }
    return sum/6;
  };
  const [slab, ends] = mesh("bridge_deck").parts;
  expect(volume(slab)).toBeGreaterThan(0);
  for (let i = 0; i < slab.position.length; i += 3) if (Math.abs(slab.position[i+1]+1.2) < 1e-6 && Math.abs(slab.normal[i]) < .1) expect(slab.normal[i+1]).toBeLessThan(0);
  for (const part of [ends, ...mesh("bridge_piers").parts]) for (let i = 0; i < part.position.length; i += 3) {
    const x = part.position[i], z = part.position[i+2], own = part === ends ? (x < 150 ? 101 : 199) : 100+25*Math.round((x-100)/25);
    expect((x-own)*part.normal[i]+z*part.normal[i+2]).toBeGreaterThan(0);
  }
  expect(mesh("bridge_piers").collision).toBe(true);
  expect(mesh("bridge_shoulder_left").surface).toBe("road");
});
