import {expect, test} from "bun:test";
import type {SongDesign} from "../designCatalog";
import {barrierModel, type DesignEdges} from "./dress";
import {setEdge, type Edge} from "./edges";
import {DEFAULT_DESIGN, type FastDesign} from "./fastDesign";
import {add, blank, trace, type Layout} from "./layout";
import {worldDefaults} from "./landscape";
import {profile} from "./profile";
import {decode} from "./project";
import {ribbon} from "./road";
import {edgeShoulder} from "./roadEdges";
import {scenery, terrainSampler} from "./scenery";
import {worldModels, type ModelSizes} from "./sceneryCatalog";
import {shapeTerrain, terrainSites} from "./terrain";
import type {Stroke} from "./brush/strokes";

const line = add(blank(), [0,200,400,600,800,1000,1200,1400,1600,1800,2000,2200,2400].map(x => ({x, y:0})));
const lap = add({...blank(), closed:true}, [[0,0],[280,0],[350,65],[300,140],[100,205],[-50,145]].map(([x,y]) => ({x,y})));
const bank: ModelSizes = {};
for (const world of ["alpine","favelas","morocco","city","grandprix","space"] as const) for (const key of worldModels(world))
  bank[key] = {size: /^(streets|rail)/.test(key) ? [4,1,.4] : [5,8,4], bottom: 0, origin: [0,0,0]};
Object.assign(bank, {"grandprix:rail": {size: [4,1.7,.28], bottom: -.6}, "grandprix:tyres": {size: [4,1.7,1.7], bottom: -.6}, "grandprix:fence": {size: [4,4.1,.6], bottom: -.6}, alpine_pitwall: {size: [8,1.1,.7], bottom: 0}} satisfies ModelSizes);

function build(world: SongDesign, extra: Partial<FastDesign> = {}, plan: Layout = line) {
  const path = trace(plan), surface = ribbon(plan, path, profile(plan, path));
  const generated = {...worldDefaults(world), width: world === "space" ? 9 : 130, relief: 0};
  const design: FastDesign = {world, ...DEFAULT_DESIGN, density: 0, generated, ...extra};
  const sites = terrainSites(surface, generated.width, design), mesh = shapeTerrain(sites, generated);
  const shown = mesh.verges.filter(m => !m.layer || !design.hidden?.includes(m.layer));
  const items = () => scenery(sites, mesh, design, bank);
  const row = (x: number) => sites.sockets!.rows.find(r => r.side === 0 && r.s >= x)!;
  // The left side of a stretch away from the gates and the pits, in metres from the edge of the road.
  const rails = (from = 1900, to = 2300) => items().filter(p => p.guard && p.z < 0 && p.x > from && p.x < to).map(p => ({key: p.key, x: p.x, off: -5-p.z, layer: p.layer}));
  return {sites, mesh, shown, row, rails, names: shown.map(m => m.name)};
}
const all = (offs: {off: number}[], low: number, high: number) => { expect(offs.length).toBeGreaterThan(20); for (const {off} of offs) expect(off).toBeWithin(low, high); };

test("shoulders and runoff take the width and surface of Fast Design on the whole track, and a section keeps its own", () => {
  const plan = setEdge(line, 10, "left", {width: 3, surface: "grass"});
  const {row, names} = build("alpine", {edges: {shoulder: 3, runoff: 15, surface: "gravel"}}, plan);
  expect([row(1900).shoulder, row(1900).rim]).toEqual([expect.closeTo(3, 4), expect.closeTo(18, 4)]);
  expect(names).toEqual(expect.arrayContaining(["gravel_left", "gravel_right", "grass_left"]));
  expect(row(2100).rim).toBeCloseTo(6, 4);
  expect(edgeShoulder({...line, fastDesign: {world: "alpine", ...DEFAULT_DESIGN, generated: worldDefaults("alpine"), edges: {shoulder: 3}}}, 2, "both")).toBe(3);
});

test("shoulders, runoff and kerbs go one by one", () => {
  const plain = build("desert", {}, lap), race = (b: typeof plain) => b.mesh.verges.some(m => m.surface === "kerb");
  expect(race(plain)).toBe(true);
  expect(race(build("desert", {hidden: ["kerbs"]}, lap))).toBe(false);
  const kerbs = build("desert", {hidden: ["shoulders","runoff"]}, lap);
  expect(race(kerbs)).toBe(true);
  const {row} = build("alpine", {hidden: ["shoulders"]});
  expect([row(1900).shoulder, row(1900).rim]).toEqual([0, expect.closeTo(12, 4)]);
  expect(build("alpine", {hidden: ["runoff"]}).row(1900).rim).toBeCloseTo(1.8, 4);
  expect(build("alpine", {hidden: ["shoulders","runoff","kerbs","sidewalk"]}).mesh.verges).toHaveLength(0);
});

test("the barrier stands at whatever is outermost: runoff, shoulder or the road itself", () => {
  all(build("alpine").rails(), 13, 13.8);
  all(build("alpine", {hidden: ["runoff"]}).rails(), 1.2, 1.8);
  all(build("alpine", {hidden: ["shoulders"]}).rails(), 11.2, 12);
  all(build("alpine", {hidden: ["shoulders","runoff"]}).rails(), .5, 1);
  all(build("alpine", {edges: {runoff: 20}}).rails(), 21, 21.8);
});

test("each kind of barrier replaces that of the design, whose own wall makes room for it", () => {
  for (const [barrier, key] of [["tyres","grandprix:tyres"],["fence","grandprix:fence"],["concrete","alpine_pitwall"],["rail","streets:alpine"]] as const) {
    const rails = build("alpine", {edges: {barrier}}).rails(1900, 2300);
    expect(new Set(rails.map(r => r.key))).toEqual(new Set([key]));
    expect(rails.every(r => r.layer === "barriers")).toBe(true);
  }
  expect(build("city").names).toContain("concrete_left");
  const city = build("city", {edges: {barrier: "tyres"}});
  expect(city.names.some(n => n.startsWith("concrete"))).toBe(false);
  expect(city.rails().length).toBeGreaterThan(20);
  expect(build("alpine", {edges: {barrier: "tyres"}, hidden: ["barriers"]}).rails()).toEqual([]);
});

test("deep tyre stacks stand behind the shoulder and leave it free, and a guard rail is one in every design", () => {
  for (const world of ["alpine","favelas","morocco"] as const) {
    for (const shoulder of [1.8, 3]) {
      const b = build(world, {hidden: ["runoff"], edges: {barrier: "tyres", shoulder}}), rows = world === "alpine" ? undefined : b.sites.sockets!.rows.filter(r => r.side === 0);
      const rails = b.rails(300, 2300);
      all(rails, shoulder+.85, shoulder+1.1);
      if (rows) for (const r of rows.filter(r => r.s > 300 && r.s < 2300)) expect(r.rim).toBeGreaterThan(shoulder+1.7);
    }
  }
  expect(barrierModel("rail", "favelas")).toBe("grandprix:rail");
  expect(barrierModel("rail", "morocco")).toBe("grandprix:rail");
});

test("the Favelas sidewalk has a curb of 15 cm that a car can climb, and a wall only at the lookouts", () => {
  const {sites, mesh, shown} = build("favelas"), [grove] = sites.forest;
  const named = (name: string) => mesh.verges.find(m => m.name === name)!;
  expect([named("curb_left"), named("pavement_left")].map(m => [m.surface, m.collision])).toEqual([["kerb", false], ["road", false]]);
  const top = Math.max(...named("curb_left").parts.flatMap(p => [...p.position].filter((_, i) => i%3 === 1)));
  expect(top).toBeCloseTo(.15, 4);
  const walls = shown.filter(m => m.collision && m.name.endsWith("_left"));
  const at = walls.flatMap(m => m.parts.flatMap(p => [...p.indices].map(i => p.position[3*i])));
  expect(at.length).toBeGreaterThan(0);
  expect(at.some(x => x > grove.start && x < grove.end)).toBe(true);
  expect(at.every(x => sites.forest.some(z => x > z.start-20 && x < z.end+20))).toBe(true);
  expect(build("favelas", {hidden: ["barriers"]}).shown.some(m => m.collision)).toBe(false);
});

/** A stretch of the street in town, where the sidewalk is broad. */
const town = ({sites}: ReturnType<typeof build>) => sites.sockets!.rows.filter(r => r.side === 0 && r.s > 100 && r.s < 2300 && !sites.forest.some(z => r.s > z.start-15 && r.s < z.end+15));
test("the sidewalk is always outermost, behind the barrier, and moves up to what is there", () => {
  for (const [hidden, rim] of [[[], undefined], [["runoff"], 1.8], [["runoff","shoulders"], 0]] as const) {
    const b = build("favelas", {hidden: [...hidden]});
    expect(town(b).length).toBeGreaterThan(0);
    for (const r of town(b)) {
      if (rim !== undefined) expect(r.rim).toBeCloseTo(rim, 4);
      expect(r.outer-r.rim).toBeGreaterThan(5);
    }
    expect(b.names).toContain("pavement_left");
  }
  for (const barrier of ["rail","tyres","concrete","fence"] as const) for (const hidden of [[], ["runoff","shoulders"]] as FastDesign["hidden"][]) {
    const b = build("favelas", {hidden, edges: {barrier}}), rows = town(b), half = {rail: .2, tyres: .85, concrete: .35, fence: .3}[barrier];
    const rails = b.rails(rows[0].s, rows.at(-1)!.s).filter(r => rows.some(q => Math.abs(q.s-r.x) < 1.5));
    expect(rails.length).toBeGreaterThan(20);
    for (const r of rails) expect(r.off+half).toBeLessThanOrEqual(Math.min(...rows.filter(q => Math.abs(q.s-r.x) < 2.5).map(q => q.rim))+.02);
  }
});

test("without its sidewalk Favelas has rails at the road, and Morocco keeps its wall", () => {
  const favela = build("favelas", {hidden: ["sidewalk"]});
  expect(favela.names.some(n => n.startsWith("pavement"))).toBe(false);
  expect(favela.rails(100, 2300).length).toBeGreaterThan(20);
  const morocco = build("morocco", {hidden: ["sidewalk"]});
  expect(morocco.names).toContain("parapet_left");
  expect(morocco.names.some(n => n.startsWith("pavement"))).toBe(false);
  expect(build("morocco", {hidden: ["barriers"]}).names).toContain("pavement_left");
});

test("switching a barrier off for one section leaves its sidewalk, and switching it on puts one before it", () => {
  const section = (edge: Edge, hidden?: FastDesign["hidden"]) => build("favelas", {hidden}, setEdge(line, 5, "left", edge));
  const off = section({barrier: false});
  expect(off.row(1100).outer-off.row(1100).rim).toBeGreaterThan(.4);
  const on = section({barrier: true}, ["barriers"]), rails = on.rails(1010, 1190);
  expect(rails.length+on.shown.filter(m => m.collision).length).toBeGreaterThan(0);
  expect(section({}, ["barriers"]).rails(1010, 1190)).toEqual([]);
});

test("a barrier goes around painted runoff instead of leaving it open", () => {
  const stroke: Stroke = {kind: "along", layer: "runoff", fill: "gravel", side: "left", width: 25, from: {node: 11, t: 0}, to: {node: 12, t: 0}};
  const plan = {...line, strokes: [stroke]}, x = [plan.nodes[10].x, plan.nodes[11].x];
  const {rails, sites} = build("alpine", {}, plan), beside = rails(x[0]+30, x[1]-30);
  all(beside, 24, 29);
  expect(rails(x[0]-150, x[0]-60).every(r => r.off < 14)).toBe(true);
  for (const {off} of beside) expect(off).toBeGreaterThan(24);
  expect(sites.paint).toBeDefined();
  expect(build("alpine", {}, setEdge(plan, 10, "left", {barrier: false})).rails(x[0]+30, x[1]-30)).toEqual([]);
});

test("files keep the settings, and an older switch for all edges still hides all of them", () => {
  const plan = (design: object) => JSON.stringify({...line, fastDesign: {world: "alpine", ...DEFAULT_DESIGN, ...design}});
  const edges = {shoulder: 2, runoff: 15, surface: "gravel", barrier: "tyres"};
  expect(decode(plan({edges})).fastDesign!.edges!).toEqual(edges as DesignEdges);
  expect(decode(plan({hidden: ["barriers","edges"]})).fastDesign!.hidden).toEqual(["barriers","shoulders","runoff","kerbs","sidewalk"]);
  for (const bad of [{shoulder: 11}, {runoff: -1}, {surface: "ice"}, {barrier: "hay"}, []]) expect(() => decode(plan({edges: bad}))).toThrow(/valid Track Studio/);
});

test("the ground sampler carries the lower pavement", () => {
  const b = build("favelas"), r = town(b)[0], at = terrainSampler(b.mesh);
  expect(at(r.s, -5-r.rim-2)).toBeCloseTo(.15, 2);
});
