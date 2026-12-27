import {expect, test} from "bun:test";
import {bridgeOver, crossings, ROOF, setStructure} from "./bridges";
import {cut, drop} from "./cut";
import {buildStructure, carry, deckValues, liftSection, setDeck, setTube} from "./decks";
import {problems} from "./joints";
import {add, blank, dissolve, patch, reverse, split, trace, type Layout} from "./layout";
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
import {encodeTile} from "./measured/map";
import {shapeTerrain, terrainSites} from "./terrain";

const surfaceOf = (plan: Layout) => { const road = trace(plan); return ribbon(plan, road, profile(plan, road)); };
/** East along y=0, then back over it from north to south at x=100, at a height of its own. */
function eight(height: number, offset = 0) {
  let plan = add(blank(), [{x:0,y:0},{x:200,y:0},{x:300,y:-100},{x:200,y:-200},{x:100+offset,y:-150},{x:100-offset,y:150}]);
  plan = {...plan, nodes: plan.nodes.map((p, i) => i === 0 || i === 4 ? {...p, curve: {kind: "line"}} : p)};
  for (const [i, h] of [[0,0],[1,0],[4,height],[5,height]]) plan = setLevel(plan, i, 0, h);
  return plan;
}
const line = add(blank(), [0,100,200,300].map(x => ({x, y: 0})));

test("two samples at one station do not create a crossing",()=>{
  const surface=surfaceOf(line), {rows}=surface.parts[0];
  rows.splice(4,0,rows[4]);
  expect(crossings(surface)).toEqual([]);
});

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
  const scene = trackScene({...setStructure(line, 1, "bridge"), terrain: flat, looks: {gate: "none"}}, {models: {}, sheets: {}}, 2);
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

const crossed = (plan: Layout) => { const s = surfaceOf(plan); return problems(plan, s.road, s).filter(p => p.kind === "crossing"); };
const heightOf = (plan: Layout) => { const road = trace(plan), {at} = profile(plan, road); return (s: number) => at(s).height; };
/** A figure of eight as one lap, drawn on level ground. */
const lap: Layout = {...add(blank(), [{x:-400,y:-150},{x:400,y:150},{x:520,y:0},{x:400,y:-150},{x:-400,y:150},{x:-520,y:0}]), closed: true};

test("Bridge lifts the chosen road over the other one, and Tunnel leads it below", () => {
  for (const plan of [eight(0), eight(3), eight(-4), lap]) for (const structure of ["bridge", "tunnel"] as const) {
    const surface = surfaceOf(plan), all = crossings(surface), [found] = all, before = heightOf(plan);
    for (const own of [found.upper, found.lower]) {
      const other = own === found.upper ? found.lower : found.upper, done = carry(plan, all, own, structure)!;
      const [now] = crossings(surfaceOf(done.plan)), mine = structure === "bridge" ? now.upper : now.lower;
      expect(mine.s).toBeCloseTo(own.s, 0);
      expect(now.missing).toBeLessThan(.01);
      expect(now.missing).toBeGreaterThan(-.1);
      expect(crossed(done.plan)).toEqual([]);
      expect(surfaceOf(done.plan).parts[done.section][structure]).toBe(true);
      // Only the changed road moves, and its ramps can be driven.
      const after = heightOf(done.plan);
      for (const d of [-8, 0, 8]) expect(after(other.s+d)).toBeCloseTo(before(other.s+d), 1);
      if (plan === lap) expect(done.grade).toBeLessThan(.085);
      expect(validate(done.plan)).toBe(done.plan);
    }
  }
});

test("a road with room enough keeps its heights, and a second press moves nothing", () => {
  const plan = eight(8), all = crossings(surfaceOf(plan)), done = carry(plan, all, all[0].upper, "bridge")!;
  expect(done.plan.levels).toEqual(plan.levels);
  expect(surfaceOf(done.plan).parts.filter(p => p.bridge)).toHaveLength(1);
  const once = carry(lap, crossings(surfaceOf(lap)), crossings(surfaceOf(lap))[0].upper, "bridge")!, now = crossings(surfaceOf(once.plan));
  const again = carry(once.plan, now, now[0].upper, "bridge")!;
  expect(again.plan).toEqual(once.plan);
  // The same piece as a tunnel keeps its ends and only changes its height.
  const below = carry(once.plan, now, now[0].upper, "tunnel")!;
  expect(below.plan.nodes.map(n => n.id)).toEqual(once.plan.nodes.map(n => n.id));
  expect(crossed(below.plan)).toEqual([]);
});

test("height marks in the way give way, those beyond the ramps stay", () => {
  const all = crossings(surfaceOf(lap)), own = all[0].upper;
  let plan = setLevel(lap, own.section, own.t, 1);
  plan = setLevel(plan, 2, 0, 5);
  const done = carry(plan, crossings(surfaceOf(plan)), own, "bridge")!;
  expect(crossed(done.plan)).toEqual([]);
  expect(done.plan.levels.some(k => k.node === plan.nodes[2].id && k.h === 5)).toBe(true);
});

test("an opened road crosses itself in the same way and keeps its hills elsewhere", () => {
  const line = (n: number, at: (u: number) => [number, number]) => Array.from({length: n+1}, (_, i) => at(i/n));
  const way = [...line(300, u => [-600+1200*u, 0]), ...line(200, u => [600+200*Math.sin(Math.PI*u), 200-200*Math.cos(Math.PI*u)]).slice(1),
    ...line(150, u => [600-600*u, 400]).slice(1), ...line(200, u => [0, 400-800*u]).slice(1)];
  const rows = way.map(([x, y], i) => [x, y, 50+4*Math.sin(i/40), i*4, 7, 0] as const);
  const plan: Layout = {...blank(), nextId: 3, nodes: [{id:1,x:rows[0][0],y:rows[0][1],curve:{kind:"band",rows}}, {id:2,x:rows.at(-1)![0],y:rows.at(-1)![1],curve:{kind:"auto"}}]};
  const all = crossings(surfaceOf(plan)), before = heightOf(plan);
  expect(all).toHaveLength(1);
  for (const structure of ["bridge", "tunnel"] as const) {
    const done = carry(plan, all, all[0].upper, structure)!, after = heightOf(done.plan);
    expect(crossings(surfaceOf(done.plan))[0].missing).toBeLessThan(.01);
    for (let s = 0; s < trace(plan).length; s += 50) if (Math.abs(s-all[0].upper.s) > 260) expect(after(s)).toBeCloseTo(before(s), 6);
  }
});

test("without room for a ramp the road stays as it is", () => {
  const plan = add(blank(), [{x:0,y:0},{x:26,y:0},{x:26,y:-12},{x:20,y:-12},{x:20,y:40}]);
  const tight = {...plan, nodes: plan.nodes.map(p => ({...p, curve: {kind: "line" as const}}))}, all = crossings(surfaceOf(tight));
  expect(all).toHaveLength(1);
  expect(carry(tight, all, all[0].upper, "bridge")).toBeNull();
});

test("height, slope and ramps of a bridge are set one by one, and nothing piles up", () => {
  const all = crossings(surfaceOf(lap)), first = carry(lap, all, all[0].upper, "bridge")!, {section} = first, other = all[0].lower.s;
  const read = (plan: Layout) => { const surface = surfaceOf(plan); return deckValues(plan, surface.road, profile(plan, surface.road), section, crossings(surface)); };
  const set = (plan: Layout, change: Parameters<typeof setDeck>[3]) => setDeck(plan, crossings(surfaceOf(plan)), section, change)!.plan;
  expect(read(first.plan).ramps).toBeCloseTo(8, 0);
  expect(read(first.plan).apart).toBeCloseTo(5.72, 1);
  let plan = first.plan;
  for (const height of [9, 7, 12, 8]) {
    plan = set(plan, {height});
    expect(read(plan).height).toBeCloseTo(height, 1);
    expect(read(plan).ramps).toBeCloseTo(8, 0);
    expect(Math.abs(heightOf(plan)(other))).toBeLessThan(.05);
  }
  for (const ramps of [4, 12, 6]) {
    plan = set(plan, {ramps});
    expect(read(plan).ramps).toBeCloseTo(ramps, 0);
    expect(read(plan).height).toBeCloseTo(8, 1);
  }
  plan = set(plan, {slope: 3});
  expect(read(plan).slope).toBeCloseTo(3, 3);
  expect(read(plan).height).toBeCloseTo(8, 1);
  expect(plan.levels.length).toBeLessThanOrEqual(first.plan.levels.length+1);
  expect(validate(plan)).toBe(plan);
});

test("the selected section is the one that moves, and a piece cut to size keeps its ends", () => {
  const plan = eight(3), all = crossings(surfaceOf(plan)), [{lower}] = all;
  // The lower road becomes the bridge.
  const over = buildStructure(plan, all, lower.section, "bridge"), [now] = crossings(surfaceOf(over.plan));
  expect(over.tight).toBe(false);
  expect(now.upper.s).toBeCloseTo(lower.s, 0);
  expect(now.upper.section).toBe(over.section);
  expect(crossed(over.plan)).toEqual([]);
  // Two cuts at 70 and 130 m around the crossing at 100 m.
  const second = cut(cut(plan, 0, .35)!, 1, .06/.13)!, own = crossings(surfaceOf(second)), done = buildStructure(second, own, 1, "bridge");
  expect(done.section).toBe(1);
  expect(done.plan.nodes.length).toBe(second.nodes.length);
  expect(crossed(done.plan)).toEqual([]);
  // Without a crossing it is only the section.
  expect(buildStructure(line, [], 1, "tunnel").plan).toEqual(setStructure(line, 1, "tunnel"));
});

test("a section over two roads gets a bridge over each", () => {
  const plan = add(blank(), [{x:0,y:0},{x:900,y:0},{x:900,y:300},{x:600,y:300},{x:600,y:-300},{x:300,y:-300},{x:300,y:300}]);
  const straight = {...plan, nodes: plan.nodes.map(p => ({...p, curve: {kind: "line" as const}}))}, all = crossings(surfaceOf(straight));
  expect(all).toHaveLength(2);
  const done = buildStructure(straight, all, 0, "bridge"), found = crossings(surfaceOf(done.plan));
  expect(done.tight).toBe(false);
  expect(found.map(c => c.bridged && c.missing < .01)).toEqual([true, true]);
});

test("on a mountain road the ramps add to its own climb and stay short", () => {
  const way = [...Array.from({length: 501}, (_, i) => [-1500+4*i, 0]), ...Array.from({length: 60}, (_, i) => [500+100*Math.sin(Math.PI*(i+1)/60), 100-100*Math.cos(Math.PI*(i+1)/60)]),
    ...Array.from({length: 50}, (_, i) => [500-4*(i+1), 200]), ...Array.from({length: 100}, (_, i) => [300, 200-4*(i+1)])];
  let s = 0;
  // Nine percent all the way up, and level where the loop comes back, so both passes are at the same height.
  const top = 1800*.09, rows = way.map(([x, y], i) => { if (i) s += Math.hypot(x-way[i-1][0], y-way[i-1][1]); return [x, y, Math.min(top, s*.09), s, 7, 0] as const; });
  const plan: Layout = {...blank(), nextId: 3, nodes: [{id:1,x:rows[0][0],y:rows[0][1],curve:{kind:"band",rows}}, {id:2,x:rows.at(-1)![0],y:rows.at(-1)![1],curve:{kind:"auto"}}]};
  const all = crossings(surfaceOf(plan)), first = Math.min(all[0].upper.s, all[0].lower.s), before = heightOf(plan);
  const done = carry(plan, all, {s: first}, "bridge")!, after = heightOf(done.plan);
  expect(crossed(done.plan)).toEqual([]);
  // Four percent on top of nine, and a little more where the ramp swings into the road.
  expect(done.grade).toBeLessThan(.145);
  for (let at = 0; at < first-350; at += 25) expect(after(at)).toBeCloseTo(before(at), 6);
});

test("a tunnel has a height of its own, for its tube, its hill and the road that it passes", () => {
  const hill = {...DEFAULT_TERRAIN, width: 60, form: "flat"} as const, long = add(blank(), [0,100,250,350].map(x => ({x, y: 0})));
  const plain = setStructure(long, 1, "tunnel"), high = setTube(plain, [], 1, 8)!;
  const top = (plan: Layout, name: string) => Math.max(...build(plan).mesh.verges.find(m => m.name === name)!.parts.flatMap(p => [...p.position].filter((_, i) => i%3 === 1)));
  for (const name of ["tunnel_lining", "tunnel_portals", "tunnel_lamps"]) expect(top(high.plan, name)-top(plain, name)).toBeCloseTo(2.5, 3);
  const over = (plan: Layout) => terrainSampler(shapeTerrain(terrainSites(surfaceOf(plan), hill.width), hill))(175, 0)!;
  expect(over(high.plan)-over(plain)).toBeCloseTo(2.5, 1);
  expect(validate(high.plan)).toBe(high.plan);
  // Cutting and reversing keep it, and on the ground nothing of it is left.
  expect(surfaceOf(cut(high.plan, 1, .5)!).parts.map(p => p.clear)).toEqual([5.5, 8, 8, 5.5]);
  expect(surfaceOf(reverse(high.plan)).parts.map(p => p.clear)).toEqual([5.5, 8, 5.5]);
  expect(setStructure(high.plan, 1, undefined)).toEqual(long);
  // At a crossing the tunnel sinks by what its roof rises.
  const all = crossings(surfaceOf(lap)), below = carry(lap, all, all[0].lower, "tunnel")!, now = crossings(surfaceOf(below.plan));
  const raised = setTube(below.plan, now, below.section, 9)!, [after] = crossings(surfaceOf(raised.plan));
  expect(raised.tight).toBe(false);
  expect(after.gap-now[0].gap).toBeCloseTo(3.5, 1);
  expect(crossed(raised.plan)).toEqual([]);
});

test("a section rises alone, and only its neighbours become ramps", () => {
  let plan = add(blank(), Array.from({length: 9}, (_, i) => ({x: 200*i, y: 0})));
  for (const [i, h] of [[0,0],[1,3],[2,1],[3,4],[4,2],[5,5],[6,0],[7,2],[8,0]]) plan = setLevel(plan, i, 0, h);
  plan = setLevel(plan, 4, .5, 6);
  const before = heightOf(plan), up = liftSection(plan, [], 4, 4)!.plan, after = heightOf(up);
  for (const s of [800, 900, 1000]) expect(after(s)-before(s)).toBeCloseTo(4, 6);
  for (const s of [0, 200, 400, 600, 1200, 1400, 1600]) expect(after(s)).toBeCloseTo(before(s), 6);
  expect(liftSection(plan, [], 4, 0)!.plan.levels.length).toBe(plan.levels.length);
  expect(validate(up)).toBe(up);
  // On a circuit across the timing line.
  const round = heightOf(liftSection(lap, [], 0, 3)!.plan), {sections, length} = trace(lap);
  expect(round(0)).toBeCloseTo(3, 6);
  expect(round(sections[1].s)).toBeCloseTo(3, 6);
  expect(round(length)).toBeCloseTo(3, 6);
  expect(round(length/2)).toBeCloseTo(0, 6);
  // A bridge keeps its slope and takes its ramps along.
  const all = crossings(surfaceOf(lap)), done = carry(lap, all, all[0].upper, "bridge")!, found = crossings(surfaceOf(done.plan));
  const higher = liftSection(done.plan, found, done.section, 3)!;
  expect(crossings(surfaceOf(higher.plan))[0].gap-found[0].gap).toBeCloseTo(3, 1);
});

test("a piece of an opened road rises with all of its rows", () => {
  const rows = Array.from({length: 401}, (_, i) => [i*2, 0, 100+5*Math.sin(i/15), i*2, 7, 0] as const);
  const whole: Layout = {...blank(), nextId: 3, nodes: [{id:1,x:0,y:0,curve:{kind:"band",rows}}, {id:2,x:800,y:0,curve:{kind:"auto"}}]};
  const plan = cut(cut(whole, 0, .4)!, 1, 1/3)!, before = heightOf(plan), after = heightOf(liftSection(plan, [], 1, 2)!.plan);
  for (let s = 320; s <= 480; s += 10) expect(after(s)-before(s)).toBeCloseTo(2, 3);
  for (const s of [0, 100, 200, 600, 700, 800]) expect(after(s)).toBeCloseTo(before(s), 6);
});

test("the same level road has identical ramps whether its height came from marks or from rows",()=>{
  for (const height of [0,810]) {
    const written=setLevel(setLevel(add(blank(),[{x:0,y:0},{x:250,y:0}]),0,0,height),1,0,height);
    const rows=Array.from({length:126},(_,i)=>[i*2,0,height,i*2,7,0] as const);
    const sampled:Layout={...blank(),nextId:3,nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:250,y:0,curve:{kind:"auto"}}]};
    const lifted=(plan:Layout)=>heightOf(liftSection(cut(cut(plan,0,.3)!,1,4/7)!,[],1,7)!.plan);
    const wanted=lifted(written), actual=lifted(sampled);
    for (let s=0;s<=250;s++) expect(actual(s)).toBeCloseTo(wanted(s),5);
  }
});

test("Section uses the same ramps on a steady grade with or without measured rows, including a marked crest or dip", () => {
  const x = [0, 82.56, 175.44, 258];
  const base = add({...blank(), width: 7.15}, x.map(x => ({x, y: 0})));
  for (const rise of [-.28, 8]) {
    const h = (s: number) => 32.24+rise*s/258;
    const line = setLevel(setLevel(base, 0, 0, h(0)), 3, 0, h(258));
    const road: Layout = {...line, nodes: line.nodes.map((node, i) => {
      if (i===3) return node;
      const rows = Array.from({length: 101}, (_, k) => {
        const s = node.x+(x[i+1]-node.x)*k/100;
        return [s, 0, h(s), s, 7.15, 0] as const;
      });
      return {...node, curve: {kind: "band", rows}};
    })};
    for (const feature of [0, 3, -3]) {
      const marked = (plan: Layout) => feature ? setLevel(plan, 1, .5, h(129)+feature) : plan;
      const lifted = (plan: Layout) => liftSection(marked(plan), [], 1, 4.3)!.plan;
      const drawing = heightOf(lifted(line)), raised = lifted(road), sampled = heightOf(raised);
      const before = heightOf(marked(road)), reference = heightOf(marked(line));
      for (let k=0; k<=500; k++) {
        const s = k*258/500;
        expect(before(s)).toBeCloseTo(reference(s), 9);
        expect(sampled(s)).toBeCloseTo(drawing(s), 9);
      }
      expect(raised.nodes).toBe(road.nodes);
    }
  }
});

test("the bank under a bridge cannot pull the ground through the ceiling of a following tunnel",()=>{
  const plan=setStructure(setStructure(line,0,"bridge"),1,"tunnel"),road=surfaceOf(plan);
  for (const design of [undefined,{...DEFAULT_DESIGN,world:"favelas" as const,generated:worldDefaults("favelas")}]) {
    const land=shapeTerrain(terrainSites(road,60,design),design?.generated ?? {...DEFAULT_TERRAIN,width:60});
    const height=terrainSampler(land);
    for (let x=110;x<130;x++) for (const z of [-2,0,2]) expect(height(x,z)!).toBeGreaterThan(5.5);
    expect(height(75,0)!).toBeLessThan(-5);
  }
});

test("even a bridge shorter than the terrain spacing has no second surface at tyre height",()=>{
  const plan=setStructure(add({...blank(),width:10},[0,100,104,200].map(x=>({x,y:0}))),1,"bridge");
  const road=surfaceOf(plan);
  for (const design of [undefined,{...DEFAULT_DESIGN,world:"amalfi" as const,generated:worldDefaults("amalfi")}]) {
    const land=shapeTerrain(terrainSites(road,60,design),design?.generated ?? {...DEFAULT_TERRAIN,width:60});
    const height=terrainSampler(land);
    for (const x of [100.25,102,103.75]) for (const z of [-4,0,4]) expect(height(x,z)!).toBeLessThan(0);
  }
});

test("the bank stops at a wide bridge end even if the road narrows immediately",()=>{
  const base=add({...blank(),width:6.4},[-100,-20,0,40].map(x=>({x,y:0})));
  const rows=[[0,0,0,null,6.4,0],[.056,0,0,null,5.5,0],[20,0,0,null,5.5,0],[40,0,0,null,5.5,0]] as const;
  const plan=setStructure(patch(base,2,{curve:{kind:"band",rows}}),1,"bridge");
  const land=shapeTerrain(terrainSites(surfaceOf(plan),60),{...DEFAULT_TERRAIN,width:60});
  const height=terrainSampler({positions:land.positions,triangles:land.triangles.subarray(0,land.bedStart)});
  for (const z of [-2,-1,0,1,2]) {
    expect(height(-.025,z)).not.toBeNull();
    expect(height(.025,z)).toBeNull();
  }
});

test("the upper runoff leaves both tunnel portals open across the full width of the lower road", () => {
  const plan = eight(6.5), all = crossings(surfaceOf(plan));
  const below = carry(plan, all, all[0].lower, "tunnel")!, surface = surfaceOf(below.plan);
  const design = designed("grandprix"), settings = design.generated!;
  const sites = terrainSites(surface, settings.width, design), land = shapeTerrain(sites, settings);
  const ground = terrainSampler({positions: land.positions, triangles: land.triangles.subarray(0, land.bedStart)});
  const {rows, clear} = surface.parts[below.section];
  for (let x = rows[0].x-2; x < rows.at(-1)!.x+2; x += .5) for (const z of [-4, 0, 4]) {
    const h = ground(x, z);
    if (h !== null) expect(h).toBeGreaterThanOrEqual(rows[0].h+clear);
  }
  // The crossing in the middle stays paved by the upper road.
  expect(ground(100, 0)).toBeNull();
  expect(crossings(surface)[0].gap).toBeCloseTo(6.5);
});

test("the upper retaining wall ends above the roof at an oblique crossing", () => {
  const plan = eight(6.5, 100), all = crossings(surfaceOf(plan));
  const below = carry(plan, all, all[0].lower, "tunnel")!, surface = surfaceOf(below.plan);
  const design = designed("halong"), settings = design.generated!;
  const sites = terrainSites(surface, settings.width, design), land = shapeTerrain(sites, settings);
  const ground = terrainSampler({positions: land.positions, triangles: land.triangles.subarray(0, land.bedStart)});
  const {rows, clear} = surface.parts[below.section];
  for (let x = rows[0].x+1; x < rows.at(-1)!.x-1; x += .1) for (const z of [-4.8, 0, 4.8]) {
    const h = ground(x, z);
    if (h !== null) expect(h).toBeGreaterThan(rows[0].h+clear+ROOF);
  }
  expect(ground(100, 0)).toBeNull();
});

test("the soil of a tunnel in a flat survey stops at the road across its roof", () => {
  const plan = eight(6.5, 100), all = crossings(surfaceOf(plan));
  const below = carry(plan, all, all[0].lower, "tunnel")!, surface = surfaceOf(below.plan);
  const across = 100, down = 40;
  const tile = encodeTile({x: 50, z: -20, across, down, step: 1, values: new Float32Array((across+1)*(down+1)),
    faces: new Uint8Array(across*down).fill(3), edges: new Float32Array(), triangles: new Uint32Array()});
  const sites = terrainSites(surface, DEFAULT_TERRAIN.width, undefined, undefined, {tiles: [tile]});
  const land = shapeTerrain(sites, DEFAULT_TERRAIN);
  const ground = terrainSampler({positions: land.positions, triangles: land.triangles.subarray(0, land.bedStart)});
  for (const z of [-4, 0, 4]) {
    const x = 100-z*2/3;
    expect(ground(x, z)).toBeNull();
    for (const side of [-1, 1]) expect(ground(x+9*side, z)).toBeGreaterThan(6);
  }
});
