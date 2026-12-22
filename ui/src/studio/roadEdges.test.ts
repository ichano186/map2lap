import {expect, test} from "bun:test";
import type {SongDesign} from "../designCatalog";
import {setEdge, type Edge, type Sides} from "./edges";
import {trackScene} from "./export/scene";
import {DEFAULT_DESIGN, type DesignLayer, type FastDesign} from "./fastDesign";
import {add, blank, patch, trace, type Layout} from "./layout";
import {DEFAULT_TERRAIN, worldDefaults} from "./landscape";
import {profile} from "./profile";
import {ribbon} from "./road";
import {edgeStrips} from "./roadEdges";
import {terrainSampler} from "./scenery";
import {shapeTerrain, terrainSites} from "./terrain";

const road = add(blank(), [0,200,400,600].map(x => ({x, y:0})));
const surfaceOf = (plan: Layout) => { const path = trace(plan); return ribbon(plan, path, profile(plan, path)); };
const designed = (world: SongDesign, hidden: DesignLayer[] = []): FastDesign =>
  ({world, ...DEFAULT_DESIGN, generated: {...worldDefaults(world), width: world === "space" ? 9 : 250}, hidden});

function build(plan: Layout, design?: FastDesign) {
  const settings = design?.generated ?? {...DEFAULT_TERRAIN, width: 120};
  const sites = terrainSites(surfaceOf(plan), settings.width, design), mesh = shapeTerrain(sites, settings);
  const names = mesh.verges.map(m => m.name);
  const rows = (side: number) => sites.verges!.rows.filter(r => r.side === side);
  return {sites, mesh, names, rows, shell: (name: string) => mesh.verges.find(m => m.name === name)};
}
const edged = (edge: Edge, side: Sides = "left", plan = road) => setEdge(plan, 1, side, edge);

test("a strip without a design has the entered surface and width and grows out of the road at 1:3", () => {
  const {rows, names, shell, mesh, sites} = build(edged({surface: "gravel", width: 12}));
  expect(names).toEqual(["gravel_left"]);
  expect(shell("gravel_left")).toMatchObject({surface: "gravel", collision: false});
  for (const r of rows(0)) {
    const inside = Math.min(r.s-200, 400-r.s);
    expect(r.outer).toBeCloseTo(Math.max(0, Math.min(12, inside/3)), 2);
  }
  expect(rows(1).every(r => r.outer === 0)).toBe(true);
  // The left edge is at z = -5. The land starts behind the strip, which carries the car up to there.
  const at = terrainSampler(mesh);
  expect(at(300, -11)).toBeCloseTo(0, 5);
  expect(sites.outside(300, -11).d).toBeLessThan(0);
  expect(sites.outside(300, 11).d).toBeGreaterThan(5);
});

test("nothing changes on a road without entered edges", () => {
  expect(build(road).sites.verges).toBeUndefined();
  const plain = build(road, designed("alpine")), again = build(setEdge(edged({width: 3}), 1, "left", {width: undefined}), designed("alpine"));
  expect(again.mesh.positions).toEqual(plain.mesh.positions);
  expect(again.names).toEqual(plain.names);
});

test("a wide strip continues the bank of the road", () => {
  const {rows} = build(edged({surface: "asphalt", width: 10}, "both", patch(patch(road, 1, {bank: 4}), 2, {bank: 4})));
  const r = rows(0).find(p => p.s >= 300)!;
  expect(r.slope).toBeCloseTo(Math.tan(4*Math.PI/180), 3);
  expect(r.outer).toBeCloseTo(10*Math.cos(4*Math.PI/180), 2);
});

test("an entered kerb runs along its section, needs no strip and leaves the start clear", () => {
  const {shell, rows} = build(edged({kerb: true}));
  const kerb = shell("kerb_left")!;
  expect(kerb.surface).toBe("kerb");
  const heights = kerb.parts.flatMap(p => [...p.position].filter((_, i) => i%3 === 1));
  expect(Math.max(...heights)).toBeCloseTo(.04, 5);
  expect(rows(0).find(r => r.s >= 300)!.outer).toBeCloseTo(.8, 5);
  const first = build(setEdge(road, 0, "left", {kerb: true})).rows(0).filter(r => r.kerb);
  expect(first[0].s).toBeGreaterThan(12);
  expect(first.at(-1)!.s).toBe(200);
  const {names} = build(edged({kerb: false}, "both"), designed("desert"));
  expect(names).toContain("runoff_left");
});

test("a barrier stands at the outside of the strip and stops the car", () => {
  const {shell, rows} = build(edged({surface: "grass", width: 8, barrier: true}));
  const wall = shell("barrier_left")!;
  expect(wall).toMatchObject({collision: true, layer: undefined});
  const r = rows(0).find(p => p.s >= 300)!;
  expect([r.rim, r.outer-r.rim]).toEqual([expect.closeTo(8, 5), expect.closeTo(.24, 5)]);
  expect(Math.max(...wall.parts[0].position.filter((_, i) => i%3 === 1))).toBeCloseTo(1.05, 5);
  expect(build(edged({barrier: true})).rows(0).find(p => p.s >= 300)!.rim).toBe(0);
});

test("the strip narrows beside another leg and the plan marks where the entered width does not fit", () => {
  const hairpin = add(blank(), [[0,0],[280,0],[310,14],[280,28],[0,28]].map(([x,y]) => ({x,y})));
  const plan = setEdge(hairpin, 0, "right", {surface: "gravel", width: 30});
  const {rows, sites} = build(plan);
  for (const r of rows(1)) expect(sites.nearest(r.p.x+r.ux*r.outer, r.p.z+r.uz*r.outer).d).toBeGreaterThan(-1e-6);
  const [strip] = edgeStrips(surfaceOf(plan));
  expect(strip).toMatchObject({section: 0, side: "right", surface: "gravel"});
  expect(strip.tight.length).toBeGreaterThan(0);
  expect(edgeStrips(surfaceOf(edged({surface: "gravel", width: 12})))[0].tight).toEqual([]);
  expect(edgeStrips(surfaceOf(road))).toEqual([]);
});

test("in a design one section can differ from the automatic edges around it", () => {
  const plain = build(road, designed("alpine")), own = build(edged({surface: "asphalt", width: 20}), designed("alpine"));
  expect(own.names).toEqual(expect.arrayContaining(["asphalt_left", "runoff_left", "runoff_right"]));
  expect(own.rows(0).find(r => r.s >= 300)!.outer).toBeGreaterThan(19.9);
  expect(own.rows(0).filter(r => r.s <= 200).map(r => r.outer)).toEqual(plain.rows(0).filter(r => r.s <= 200).map(r => r.outer));
  expect(own.rows(1).map(r => r.outer)).toEqual(plain.rows(1).map(r => r.outer));
});

test("hiding the road edges of a design leaves the entered ones", () => {
  const {names, rows} = build(edged({surface: "gravel", width: 9}), designed("alpine", ["edges"]));
  expect(names.filter(n => !n.startsWith("retaining"))).toEqual(["gravel_left"]);
  expect(rows(0).filter(r => r.s <= 200).every(r => r.outer === 0)).toBe(true);
});

test("City and Space widen their deck by an entered surface without a hole", () => {
  for (const world of ["city", "space"] as const) {
    const {rows, names} = build(edged({width: 12}), designed(world));
    expect(names).toContain("asphalt_left");
    expect(rows(0).find(r => r.s >= 300)!.rim).toBeCloseTo(12, 1);
    expect(rows(0)[0].rim).toBeCloseTo(1.8, 5);
  }
});

test("without a barrier the walls of City, Rio and Morocco open up", () => {
  for (const world of ["city", "favelas", "morocco"] as const) {
    const row = build(edged({barrier: false}), designed(world)).rows(0).find(r => r.s >= 300)!;
    expect(row.outer).toBe(row.rim);
  }
});

test("entered edges reach AC with the surface of their name and a wall for the barrier", () => {
  const scene = trackScene(edged({surface: "grass", width: 8, kerb: true, barrier: true}, "right"), {models: {}, sheets: {}}, 2, "ac");
  const found = Object.fromEntries(scene.meshes.slice(2).map(m => [m.name, m.surface ?? (m.collision ? "wall" : "none")]));
  expect(found).toMatchObject({grass_right: "grass", kerb_right: "kerb", barrier_right: "wall"});
});
