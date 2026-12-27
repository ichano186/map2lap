import {expect, test} from "bun:test";
import {add, blank, movePoint, trace, type Layout} from "../layout";
import {DEFAULT_TERRAIN, worldDefaults, type TerrainOptions, type TerrainSettings} from "../landscape";
import {decode, encode, validate} from "../project";
import {profile} from "../profile";
import {ribbon} from "../road";
import {shapeTerrain, terrainSites} from "../terrain";
import {trackScene} from "../export/scene";
import {painter, relight} from "./painter";
import {finePoints, reader, type Relief} from "./relief";
import {goOn, SCULPTS, since, type Dab, type SculptStroke} from "./sculpt";

const route = add(blank(), [{x: 0, y: 0}, {x: 120, y: 0}, {x: 240, y: 0}]);
const flat: TerrainSettings = {...DEFAULT_TERRAIN, width: 120, form: "flat"}, hills: TerrainSettings = {...flat, form: "ridges", relief: 60, scale: 50};
const stroke = (value: Partial<SculptStroke>): SculptStroke => ({kind: "raise", size: 30, amount: 8, soft: 1, path: [[100, 60, 1]], ...value});
const tunnel: Layout = {...route, nodes: route.nodes.map((n, i) => i === 1 ? {...n, structure: "tunnel"} : n)};
function mesh(sculpt: Relief | undefined, settings: TerrainOptions = flat, plan: Layout = route) {
  const road = trace(plan);
  return shapeTerrain(terrainSites(ribbon(plan, road, profile(plan, road)), settings.width, undefined, sculpt), settings);
}
/** Brush over the land that is in sight, one stroke after the other, as the page does. */
function brushed(strokes: SculptStroke[], settings: TerrainOptions = flat, plan: Layout = route, on?: Relief): Relief {
  const shown = mesh(on, settings, plan), hand = painter(shown.sculpted!, shown.positions, shown.triangles, on);
  strokes.forEach(hand.lay);
  return hand.relief();
}
function look(m: ReturnType<typeof mesh>) {
  /** Height of the vertex nearest to a place. */
  const at = (x: number, z: number) => {
    let best = Infinity, h = 0;
    for (let i = 0; i < m.distances.length; i++) if (m.distances[i] >= 0) {
      const d = Math.hypot(m.positions[3*i]-x, m.positions[3*i+2]-z);
      if (d < best) { best = d; h = m.positions[3*i+1]; }
    }
    return h;
  };
  return {...m, at};
}
const land = (strokes: SculptStroke[], settings: TerrainOptions = flat, plan: Layout = route) => look(mesh(strokes.length ? brushed(strokes, settings, plan) : undefined, settings, plan));
/** The steepest face within 25 m of the road. */
function steepest({positions: p, triangles: t, distances: d, bedStart}: ReturnType<typeof land>) {
  let most = 0;
  for (let i = 0; i < bedStart; i += 3) {
    const [a, b, c] = [t[i], t[i+1], t[i+2]];
    if ([a, b, c].some(k => d[k] <= 0 || d[k] > 25)) continue;
    const u = [0, 1, 2].map(k => p[3*b+k]-p[3*a+k]), v = [0, 1, 2].map(k => p[3*c+k]-p[3*a+k]);
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    if (Math.abs(n[1]) > .5) most = Math.max(most, Math.hypot(n[0], n[2])/Math.abs(n[1]));
  }
  return most;
}

test("a hill grows by its speed for as long as the mouse is held, ends at its rim and a hollow does the opposite", () => {
  const bare = land([]), up = (list: SculptStroke[]) => land(list).at(100, 60)-bare.at(100, 60);
  expect(up([stroke({})])).toBeCloseTo(8, 1);
  expect(up([stroke({kind: "lower"})])).toBeCloseTo(-8, 1);
  expect(land([stroke({})]).at(100, 80)).toBeCloseTo(bare.at(100, 80), 1);
  for (const twice of [[stroke({path: [[100, 60, 2]]})], [stroke({}), stroke({})]]) expect(up(twice)).toBeCloseTo(16, 1);
  // A brush that moves on shares its time out along the way.
  const ridge = land([stroke({path: [[70, 60, 0], [130, 60, 4]]})]), top = [85, 100, 115].map(x => ridge.at(x, 60)-bare.at(x, 60));
  expect(Math.min(...top)).toBeGreaterThan(5);
  expect(Math.max(...top)-Math.min(...top)).toBeLessThan(1.2);
});

test("the road and its shoulder stay where they are, and the land climbs from them without a wall", () => {
  const bare = land([]), over = land([stroke({size: 80, amount: 25, soft: .2, path: [[0, 0, 0], [240, 0, 4]]})]);
  const own = (m: typeof bare) => { const out: number[][] = []; m.distances.forEach((d, i) => { if (d <= 0) out.push([...m.positions.subarray(3*i, 3*i+3)]); }); return out; };
  expect(own(over)).toEqual(own(bare));
  over.distances.forEach((d, i) => { if (d > 0 && d <= 2) expect(Math.abs(over.positions[3*i+1])).toBeLessThan(.1); });
  expect(over.at(100, 25)).toBeGreaterThan(8);
  expect(steepest(over)).toBeLessThan(4.5);
});

test("more raising beside the road never lowers the land, and lowering works at once after it", () => {
  let last = -Infinity;
  const one = stroke({size: 40, amount: 40, path: [[100, 25, 1]]});
  for (const times of [1, 2, 4, 8, 16]) {
    const h = land(Array.from({length: times}, () => one)).at(100, 25);
    expect(h).toBeGreaterThanOrEqual(last-.01);
    last = h;
  }
  expect(last).toBeGreaterThan(25);
  expect(land([...Array.from({length: 40}, () => one), stroke({kind: "lower", size: 40, amount: 60, path: [[100, 25, .5]]})]).at(100, 25)).toBeLessThan(last-15);
});

test("Flatten brings the land to one level and Smooth takes the roughness out of it", () => {
  const bare = land([], hills);
  const plain = land([stroke({kind: "flatten", size: 60, amount: 1, soft: .2, level: 12, path: [[100, 80, 0], [140, 80, 4]]})], hills);
  for (const [x, z] of [[100, 80], [120, 85], [140, 75]]) expect(plain.at(x, z)).toBeCloseTo(12, 1);
  const rough = (m: typeof bare) => { const h = Array.from({length: 40}, (_, i) => m.at(90+i, 80)); return h.slice(2).reduce((n, v, i) => n+Math.abs(v-2*h[i+1]+h[i]), 0); };
  expect(rough(land([stroke({kind: "smooth", size: 60, amount: 1, soft: .3, path: [[90, 80, 0], [140, 80, 3]]})], hills))).toBeLessThan(.8*rough(bare));
});

test("Flatten is quick, and one fast pass leaves an even strip", () => {
  const spots = [80, 95, 110, 125, 140, 155], bare = land([], hills);
  const off = (m: typeof bare) => spots.map(x => Math.abs(m.at(x, 80)-12)), pass = (amount: number, seconds: number) => off(land([stroke({kind: "flatten", size: 40, amount, level: 12, path: [[50, 80, 0], [190, 80, seconds]]})], hills));
  const before = Math.max(...off(bare));
  expect(before).toBeGreaterThan(8);
  expect(Math.max(...pass(1, .15))).toBeLessThan(.06*before);
  expect(Math.max(...pass(.5, .15))).toBeLessThan(.25*before);
});

test("a five metre Smooth brush changes heights inside a radius of two and a half metres", () => {
  const bump = brushed([stroke({size: 8})]), before = reader(bump);
  const after = reader(brushed([stroke({kind: "smooth", size: 5, amount: .5})], flat, route, bump));
  expect(after(100, 60)[0]).toBeLessThan(before(100, 60)[0]);
  expect(after(102, 60)[0]).not.toBe(before(102, 60)[0]);
  expect(after(103, 60)).toEqual(before(103, 60));
});

test("one fast pass of Smooth takes most of the bumps, and holding it a moment does more", () => {
  const bumps = brushed([0, 1, 2, 3, 4, 5, 6].map(k => stroke({kind: k%2 ? "lower" : "raise", size: 14, amount: 6, path: [[70+12*k, 80, 1]]})));
  const rough = (map: Relief, width = 60) => { const read = reader(map), h = Array.from({length: width}, (_, i) => { const [d] = read(110-width/2+i, 80); return d; }); return Math.max(...h)-Math.min(...h); };
  const pass = (amount: number, path: Dab[], width?: number) => rough(brushed([stroke({kind: "smooth", size: 60, amount, path})], flat, route, bumps), width);
  const before = rough(bumps);
  expect(before).toBeGreaterThan(8);
  expect(pass(1, [[40, 80, 0], [180, 80, .15]])).toBeLessThan(.15*before);
  expect(pass(.5, [[40, 80, 0], [180, 80, .15]])).toBeLessThan(.4*before);
  expect(pass(.5, [[110, 80, .5]], 24)).toBeLessThan(.3*rough(bumps, 24));
});

test("what was shaped stays as it is when the road moves or the landform changes", () => {
  const strokes = [stroke({kind: "flatten", size: 60, amount: 1, soft: .3, level: 12, path: [[60, 85, 0], [180, 85, 3]]}), stroke({size: 40, amount: 20, path: [[120, 85, 1]]})], map = brushed(strokes, hills);
  const before = look(mesh(map, hills)), moved = movePoint(route, 1, {x: 120, y: 25}), spots: [number, number][] = [[70, 85], [100, 90], [120, 85], [150, 80]];
  for (const [settings, plan] of [[hills, moved], [{...hills, form: "hills", relief: 90}, route], [flat, moved]] as [TerrainSettings, Layout][]) {
    const after = look(mesh(map, settings, plan)), bare = look(mesh(undefined, settings, plan));
    for (const [x, z] of spots) expect(Math.abs(after.at(x, z)-before.at(x, z))).toBeLessThan(.6);
    // Land that no brush has touched follows the new settings.
    expect(after.at(20, -80)).toBeCloseTo(bare.at(20, -80), 1);
  }
});

test("after the road moved, a brush changes only what lies under it, and the layout takes the result", () => {
  const map = brushed([stroke({size: 120, amount: 20, path: [[0, 60, 0], [240, 60, 3]]})]);
  // Parts of the shaped land lie under the road now, others beyond the edge of the land.
  for (const plan of [movePoint(route, 1, {x: 120, y: 60}), movePoint(route, 1, {x: 120, y: -150})]) for (const settings of [flat, {...flat, width: 40}]) {
    const next = brushed([stroke({size: 20, path: [[60, 45, 1]]})], settings, plan, map);
    expect(() => validate({...plan, terrain: settings, sculpt: next})).not.toThrow();
    let other = 0;
    for (const [key, {d, w}] of Object.entries(map.tiles)) for (let k = 0; k < d.length; k++) {
      const [x, z] = key.split(",").map(v => 64*Number(v)), now = next.tiles[key];
      if (Math.hypot(x+k%64-60, z+Math.floor(k/64)-45) > 10.1 && (now.d[k] !== d[k] || now.w[k] !== w[k])) other++;
    }
    expect(other).toBe(0);
  }
});

test("a road laid through a shaped hill cuts into it and stays free", () => {
  const map = brushed([stroke({size: 100, amount: 30, path: [[120, 70, 1]]})]), moved = movePoint(route, 1, {x: 120, y: 60}), after = mesh(map, flat, moved);
  after.distances.forEach((d, i) => { if (d >= 0 && d <= 2) expect(after.positions[3*i+1]).toBeLessThan(.1); });
  expect(look(after).at(120, 95)).toBeGreaterThan(8);
});

test("a small brush gets a finer land under it, and nothing leaves the outline of the land", () => {
  const long = add(blank(), [{x: 0, y: 0}, {x: 3000, y: 0}]), small = stroke({size: 10, amount: 3, path: [[1500, 60, 1]]});
  const bare = land([], flat, long), hill = land([small, stroke({size: 40, path: [[1000, 118, 0], [1000, 400, 9]]})], flat, long);
  const near = (m: typeof bare) => { let n = 0; m.distances.forEach((d, i) => { if (d > 0 && Math.hypot(m.positions[3*i]-1500, m.positions[3*i+2]-60) < 5) n++; }); return n; };
  expect(near(hill)).toBeGreaterThan(near(bare)+15);
  const box = (m: typeof bare) => [0, 2].flatMap(k => { let low = Infinity, high = -Infinity; for (let i = k; i < m.positions.length; i += 3) { low = Math.min(low, m.positions[i]); high = Math.max(high, m.positions[i]); } return [low, high]; });
  expect(box(hill)).toEqual(box(bare));
  // However rough the shaped land is, it stays small enough to show.
  const tiles = Object.fromEntries(Array.from({length: 40}, (_, k) => [k+",0", {d: Float32Array.from({length: 4096}, (_, i) => 9*Math.sin(i*i)), w: new Uint8Array(4096).fill(255)}]));
  expect(finePoints({tiles}).length).toBeLessThanOrEqual(60000);
});

test("the land after release is the land that was shown under the mouse", () => {
  const old = Array.from({length: 6}, () => stroke({size: 60, amount: 40, path: [[60, 30, 1], [180, 20, 2]]}));
  for (const plan of [route, tunnel]) for (const next of [stroke({size: 40, amount: 43, path: [[70, 22, 0], [190, 12, 1]]}), stroke({kind: "lower", size: 60, amount: 30, path: [[180, 10, 1]]}), stroke({kind: "smooth", size: 60, amount: .7, path: [[80, 25, 1]]})]) {
    const road = trace(plan), map = brushed(old, flat, plan), sites = terrainSites(ribbon(plan, road, profile(plan, road)), 120, undefined, map);
    const shown = shapeTerrain(sites, flat), before = shown.positions.slice(), hand = painter(shown.sculpted!, shown.positions, shown.triangles, map);
    hand.lay(next);
    expect(shown.positions).not.toEqual(before);
    const done = shapeTerrain({...sites, sculpt: hand.relief()}, flat);
    let off = 0;
    for (let i = 1; i < before.length; i += 3) off = Math.max(off, Math.abs(shown.positions[i]-done.positions[i]));
    expect(off).toBeLessThan(.01);
    // Escape takes the stroke back, and the map from before was never touched.
    hand.show(map);
    off = 0;
    for (let i = 0; i < before.length; i++) off = Math.max(off, Math.abs(shown.positions[i]-before[i]));
    expect(off).toBeLessThan(.001);
    expect(hand.relief()).toEqual(map);
  }
});

test("under the mouse only the land below the brush moves, as after release", () => {
  /** Height of the drawn surface, between its vertices as well. Null beside it. */
  const surface = (p: ArrayLike<number>, t: ArrayLike<number>, end: number) => (x: number, z: number) => {
    for (let i = 0; i < end; i += 3) {
      const [a, b, c] = [3*t[i], 3*t[i+1], 3*t[i+2]], ux = p[b]-p[a], uz = p[b+2]-p[a+2], vx = p[c]-p[a], vz = p[c+2]-p[a+2], area = ux*vz-uz*vx;
      if (!area) continue;
      const s = ((x-p[a])*vz-(z-p[a+2])*vx)/area, r = (ux*(z-p[a+2])-uz*(x-p[a]))/area;
      if (s >= -1e-6 && r >= -1e-6 && s+r <= 1+1e-6) return p[a+1]+s*(p[b+1]-p[a+1])+r*(p[c+1]-p[a+1]);
    }
    return null;
  };
  const wide = {...hills, width: 160}, bare = mesh(undefined, wide), area = (p: ArrayLike<number>, t: ArrayLike<number>) => { let sum = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [3*t[i], 3*t[i+1], 3*t[i+2]]; sum += Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))/2; } return sum; };
  // The land under each brush is cut finer only once there. No part of it is lost and no edge is left open.
  const open = (t: ArrayLike<number>) => { const seen = new Map<string, number>(); for (let i = 0; i < t.length; i++) { const a = t[i], b = t[i%3 === 2 ? i-2 : i+1], key = Math.min(a, b)+"/"+Math.max(a, b); seen.set(key, (seen.get(key) ?? 0)+1); } return [...seen.values()].filter(n => n === 1).length; };
  const whole = bare.triangles.slice(0, bare.bedStart), old = surface(bare.positions.slice(), whole, whole.length);
  const hand = painter(bare.sculpted!, bare.positions, bare.triangles), next = stroke({kind: "flatten", size: 24, amount: 1, soft: .4, level: 14, path: [[90, 90, 0], [130, 90, .5]]});
  const {positions, triangles, parents} = hand.refine(next)!;
  expect(parents.length/2).toBe(positions.length/3-bare.distances.length);
  expect(area(positions, triangles)).toBeCloseTo(area(bare.positions, bare.triangles), 0);
  expect(open(triangles)).toBe(open(bare.triangles));
  expect(hand.refine(next)).toBeNull();
  hand.lay(next);
  // The mouse finds the land that is drawn, straight from above and along a flat view.
  const drawn = surface(hand.positions(), triangles, triangles.length), point = (o: number[], d: number[]) => { const t = hand.cast(o, d)!; return o.map((v, i) => v+t*d[i]); };
  for (const [x, z] of [[100.3, 90.2], [121, 84], [40.5, -60.2], [120.1, .3]]) expect(point([x, 500, z], [0, -1, 0])[1]).toBeCloseTo(drawn(x, z)!, 2);
  const [x, y, z] = point([110, 60, 40], [.05, -.6, .8]);
  expect(y).toBeCloseTo(drawn(x, z)!, 2);
  for (let t = 1; t < Math.hypot(x-110, y-60, z-40)-1; t++) expect(60-.6*t).toBeGreaterThan(drawn(110+.05*t, 40+.8*t)!-.05);
  expect(hand.cast([110, 60, 40], [0, 1, 0])).toBeNull();
  expect(hand.cast([5000, 60, 40], [0, -1, 0])).toBeNull();
  const shown = surface(hand.positions(), triangles, triangles.length), after = mesh(hand.relief(), wide), done = surface(after.positions, after.triangles, after.bedStart);
  let beside = 0, under = 0;
  for (let x = 70; x <= 150; x += 2.7) for (let z = 68; z <= 112; z += 2.3) {
    const off = Math.hypot(Math.max(0, 90-x, x-130), z-90), h = shown(x, z)!;
    if (off > 12+4) beside = Math.max(beside, Math.abs(h-old(x, z)!));
    // At the rim the land falls by more than 30 metres here, so a metre to the side is a large step.
    if (off < 4) under = Math.max(under, Math.abs(h-done(x, z)!));
  }
  expect(beside).toBeLessThan(.01);
  expect(under).toBeLessThan(.3);
});

test("frame by frame a stroke does nearly the same as in one piece", () => {
  for (const kind of SCULPTS) {
    const whole = stroke({kind, amount: kind === "raise" || kind === "lower" ? 8 : .7, ...kind === "flatten" && {level: 3}, path: [[70, 60, .1]]}), shown = mesh(undefined, hills), hand = painter(shown.sculpted!, shown.positions, shown.triangles);
    hand.lay(whole);
    for (let k = 1; k <= 30; k++) { const from = whole.path.at(-1)!, to: Dab = [70+k, 60, 1/60]; hand.lay({...whole, path: [[from[0], from[1], 0], to]}); whole.path.push(to); }
    for (let k = 0; k < 60; k++) hand.lay({...whole, path: [[100, 60, 1/60]]});
    whole.path.push([100, 60, 1]);
    const a = reader(hand.relief()), b = reader(brushed([whole], hills)), bare = land([], hills);
    let off = 0, moved = 0;
    for (let x = 50; x < 120; x += 3) for (let z = 45; z < 75; z += 3) { const h = bare.at(x, z), [p, q] = [a, b].map(r => { const [d, w] = r(x, z); return d-w*h; }); off = Math.max(off, Math.abs(p-q)); moved = Math.max(moved, Math.abs(q)); }
    expect(moved).toBeGreaterThan(.5);
    expect(off).toBeLessThan(.08*moved+.05);
  }
});

test("a long session costs no more than a short one", () => {
  const many = brushed(Array.from({length: 60}, (_, k) => stroke({kind: SCULPTS[k%4], size: 60, amount: k%4 < 2 ? 9 : .5, ...k%4 === 3 && {level: 5}, path: [[0, 30+k, 0], [240, 30+k, 8]]})), hills);
  const time = (map: Relief) => { const start = performance.now(); mesh(map, hills); return performance.now()-start; };
  time(many);
  expect(time(many)).toBeLessThan(500);
});

test("the light on the land changes only around the brush", () => {
  const {positions, triangles, sculpted} = land([]), normal = new Float32Array(positions.length), light = relight(positions, normal, triangles);
  const every = Array.from({length: positions.length/3}, (_, i) => i);
  light(every);
  const fresh = (() => { const n = new Float32Array(positions.length); return () => { relight(positions, n, triangles)(every); return n; }; })(), before = normal.slice();
  light(painter(sculpted!, positions, triangles).lay(stroke({})));
  expect(normal).not.toEqual(before);
  expect(normal).toEqual(fresh());
  for (let i = 0; i < normal.length; i += 3) expect(Math.hypot(normal[i], normal[i+1], normal[i+2])).toBeCloseTo(1, 4);
});

test("the mouse adds its time where it rests, and the preview gets all of it once", () => {
  const path: Dab[] = [[0, 0, 0]], seen: Dab[] = [], done = {dabs: 0, seconds: 0};
  const look = () => { for (const [x, z, s] of since(path, done)) if (s) seen.push([x, z, s]); };
  for (let k = 0; k < 60; k++) { goOn(path, {x: 0, y: 0}, 1/60, 1); look(); }
  expect(path).toHaveLength(2);
  for (let k = 1; k <= 60; k++) { goOn(path, {x: 2*k, y: 0}, 1/60, 1); look(); }
  for (let k = 0; k < 120; k++) { goOn(path, {x: 120, y: 0}, 1/60, 1); look(); }
  const time = (list: Dab[]) => list.reduce((n, d) => n+d[2], 0);
  expect(time(path)).toBeCloseTo(4, 5);
  // Frame by frame the preview gets all of the time once.
  expect(time(seen)).toBeCloseTo(4, 5);
});

test("a hill can cover a tunnel, and the road through it stays", () => {
  const bare = land([], flat, tunnel), hill = land([stroke({size: 60, path: [[180, 0, 3]]})], flat, tunnel);
  expect(hill.at(180, 0)-bare.at(180, 0)).toBeGreaterThan(12);
  expect(hill.at(60, 0)).toBeCloseTo(bare.at(60, 0), 2);
});

test("a layout file keeps its shaped land in little space, refuses a broken one, and the export stands on it", () => {
  const map = brushed([stroke({amount: 20}), stroke({kind: "lower", size: 90, amount: 9, path: [[20, -60, 0], [200, -70, 3]]})], hills), plan = {...route, terrain: hills, sculpt: map}, text = encode(plan), back = decode(text).sculpt!;
  expect(Object.keys(back.tiles).sort()).toEqual(Object.keys(map.tiles).sort());
  for (const [key, {d, w}] of Object.entries(map.tiles)) {
    expect(back.tiles[key].w).toEqual(w);
    back.tiles[key].d.forEach((v, i) => { if (Math.abs(v-d[i]) > .0051) throw new Error(key+": "+v+" for "+d[i]); });
  }
  expect(text.length/Object.keys(map.tiles).length).toBeLessThan(9000);
  const [key] = Object.keys(map.tiles), file = JSON.parse(text) as {sculpt: {tiles: Record<string, unknown>}};
  for (const bad of ["", "AAAA", 7, null]) expect(() => decode(JSON.stringify({...file, sculpt: {tiles: {[key]: bad}}}))).toThrow();
  for (const bad of [{tiles: {"a,b": map.tiles[key]}}, {tiles: {[key]: {d: new Float32Array(3), w: new Uint8Array(3)}}}, {tiles: {[key]: {...map.tiles[key], d: new Float32Array(4096).fill(NaN)}}}, {}]) expect(() => validate({...plan, sculpt: bad})).toThrow();
  const highest = (p: Layout) => trackScene({...p, looks: {gate: "none", pit: "none"}}, {models: {}, sheets: {}}, 2).meshes[1].parts[0].position.reduce((m, v, i) => i%3 === 1 ? Math.max(m, v) : m, -Infinity);
  const even = {...route, terrain: flat};
  expect(highest({...even, sculpt: brushed([stroke({amount: 20})])})-highest(even)).toBeGreaterThan(15);
  // The open deck in space has no land that could be shaped.
  const space = worldDefaults("space");
  expect(mesh(map, space).positions).toEqual(mesh(undefined, space).positions);
});

test("a layout from the first brushes, which held the strokes, opens with its land", () => {
  const old = (path: number[][]) => look(mesh(decode(JSON.stringify({...route, terrain: flat, sculpt: [{...stroke({}), path}]})).sculpt)).at(100, 60)-land([]).at(100, 60);
  // Without times a stroke had one height as a whole.
  for (const path of [[[100, 60, 1]], [[100, 60]], [[60, 60], [140, 60]]]) expect(old(path)).toBeCloseTo(8, 0);
  const wide = decode(JSON.stringify({...route, terrain: flat, sculpt: [stroke({size: 120, soft: .1})]}));
  // The old brush reached 60 m each way. Opening or re-saving must keep the part beyond the new 50 m radius.
  for (const plan of [wide, decode(encode(wide))]) expect(reader(plan.sculpt!)(153, 60)[0]).toBeCloseTo(8);
});
