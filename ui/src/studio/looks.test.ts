import {expect, test} from "bun:test";
import {zlibSync} from "fflate";
import {gates, pits, standGround, stands, worldIds, worlds} from "../designCatalog";
import {courseSurface} from "./courseSurface";
import {DEFAULT_DESIGN, type FastDesign} from "./fastDesign";
import {DEFAULT_TERRAIN} from "./landscape";
import {blank, trace, add, type Layout} from "./layout";
import {GATE_STYLES, PIT_STYLES, STAND_STYLES, type Looks} from "./looks";
import {modelParts, type Kit} from "./model";
import {profile} from "./profile";
import {validate} from "./project";
import {worldModels} from "./sceneryCatalog";
import {joinedPit} from "./startPit";
import {shapeTerrain, terrainSites} from "./terrain";
import {trackScene} from "./export/scene";

const models: Kit["models"] = {};
for (const world of worldIds) for (const key of worldModels(world)) models[key] = {size: [4, 3, 2], bottom: 0, parts: [], origin: [0, 0, 0]};
const kit = {models, sheets: {}};
/** A straight route of 900 m with a grid and pits of its own. */
const drawn = (): Layout => { const plan = {...add(blank(), [{x: 0, y: 0}, {x: 900, y: 0}]), grid: {slots: 6, gap: 16}}; return joinedPit(plan, "right"); };
const design = (world: FastDesign["world"], more: Partial<FastDesign> = {}): FastDesign => ({...DEFAULT_DESIGN, world, density: 0, ...more});
const scene = (plan: Layout) => trackScene(plan, kit, 2);
const names = (plan: Layout) => scene(plan).meshes.map(m => m.name);
const dressed = (looks?: Looks, fastDesign?: FastDesign) => names({...drawn(), ...looks && {looks}, ...fastDesign && {fastDesign}});

test("a track without a design gets the Grand Prix start, finish and pits, and nothing else of that world", () => {
  const all = dressed(), placed = scene(drawn()).meshes.filter(m => m.matrices).map(m => m.name);
  for (const key of ["grandprix_gate:startbeam", "grandprix_gate:finishbeam", pits.grandprix.garage, pits.grandprix.wall, "KS_START_LIGHT_0"]) expect(all).toContain(key);
  expect(placed.filter(key => !/^grandprix_(gate|pit)/.test(key))).toEqual([]);
  // Without pits of its own there is no ground for garages.
  const bare = names({...drawn(), pit: undefined});
  expect(bare).toContain("grandprix_gate:startbeam");
  expect(bare.some(key => /pit/i.test(key))).toBe(false);
});

test("the land of a track without a design stays as it was", () => {
  const plan = drawn(), road = trace(plan), surface = courseSurface(plan, road, profile(plan, road)), settings = {...DEFAULT_TERRAIN, form: "hills" as const};
  const land = (guide: typeof surface) => { const sites = terrainSites(guide, 80), {positions, triangles, verges} = shapeTerrain(sites, settings); return {positions, triangles, verges, sockets: sites.sockets}; };
  expect(land(surface)).toEqual(land({...surface, drawn: undefined}));
});

test("the gate and the pits each take the chosen style, on any design and without one", () => {
  for (const own of [undefined, design("norway")]) {
    const all = dressed({gate: "alpine", pit: "redwood"}, own);
    for (const key of ["alpine_gate:tower", pits.redwood.garage, pits.redwood.wall]) expect(all).toContain(key);
    expect(all.some(key => /^(norway|grandprix)_(gate|pit)/.test(key))).toBe(false);
  }
  // Only one of them is chosen, so the other one still follows the design.
  const half = dressed({gate: "touge"}, design("norway"));
  expect(half).toContain("touge:gatespan");
  expect(half).toContain(pits.norway.garage);
});

test("every style fits a track with and without a design", () => {
  for (const [gate] of GATE_STYLES) expect(dressed({gate}).some(key => (gates[gate].models as string[]).includes(key)), gate).toBe(true);
  for (const [pit] of PIT_STYLES) expect(dressed({pit}, design("alpine")), pit).toContain(pits[pit].garage);
  expect(GATE_STYLES.map(([key]) => key).sort()).toEqual((Object.keys(gates) as (keyof typeof gates)[]).sort());
  expect(PIT_STYLES.map(([key]) => key).sort()).toEqual(Object.keys(pits).sort() as never);
});

test("none leaves the gate or the buildings out and keeps the asphalt of the pits", () => {
  for (const own of [undefined, design("grandprix")]) {
    const all = dressed({gate: "none", pit: "none"}, own);
    expect(all.some(key => /^grandprix_(gate|pit)|^KS_START/.test(key))).toBe(false);
    expect(all).toContain("Pit lane");
  }
});

test("the switches of the design still hide a chosen style", () => {
  const all = dressed({gate: "alpine", pit: "alpine"}, design("norway", {hidden: ["gates", "pits"]}));
  expect(all.some(key => /^alpine_(gate|pit)/.test(key))).toBe(false);
  expect(dressed({gate: "alpine"}, design("norway", {roadside: false})).some(key => key.startsWith("alpine_gate"))).toBe(false);
});

test("the grandstand has a style of its own, also without a design, and does not hang on the style of the pits", () => {
  const all = Object.values(stands) as string[], shown = (looks?: Looks, own?: FastDesign) => dressed(looks, own).filter(key => all.includes(key));
  expect(STAND_STYLES.map(([key]) => key).sort()).toEqual((Object.keys(stands) as (keyof typeof stands)[]).sort());
  expect(shown()).toEqual([]);
  expect(shown({}, design("norway"))).toEqual([stands.norway]);
  expect(shown({}, design("lava"))).toEqual([stands.standard]);
  for (const own of [undefined, design("norway")]) for (const [stand] of STAND_STYLES) expect(shown({stand, pit: "none"}, own)).toEqual([stands[stand]]);
  expect(shown({stand: "alpine", noStand: true}, design("norway"))).toEqual([]);
  expect(shown({stand: "alpine"}, design("norway", {hidden: ["pits"]}))).toEqual([]);
  // It stands beside a pit lane, so without one there is none.
  expect(names({...drawn(), pit: undefined, looks: {stand: "alpine"}}).filter(key => all.includes(key))).toEqual([]);
});

test("the land is level below a chosen grandstand, so hills leave it its place", () => {
  const sized = {...kit, models: {...models}};
  for (const [stand] of STAND_STYLES) sized.models[stands[stand]] = {...models[stands[stand]], size: [standGround[stand][0], 15, standGround[stand][1]]};
  for (const [stand] of STAND_STYLES) for (const form of ["hills", "ridges"] as const) for (const seed of [1, 2, 3]) {
    const plan = {...drawn(), looks: {stand}, terrain: {...DEFAULT_TERRAIN, form, relief: 60, seed}};
    expect(trackScene(plan, sized, 2).meshes.map(m => m.name), stand+" "+form+" "+seed).toContain(stands[stand]);
  }
});

test("the board shows the words of its own gate, and the pit wall of the chosen style holds the cars", () => {
  const made = scene({...drawn(), looks: {gate: "amalfi", pit: "norway"}, fastDesign: design("grandprix")});
  expect(made.meshes.flatMap(m => m.parts.map(p => p.material.texture)).filter(key => key?.startsWith("title_"))).toEqual(["title_start_amalfi", "title_finish_amalfi"]);
  expect(made.meshes.find(m => m.name === pits.norway.wall)!.barrier).toBe(true);
  expect(made.meshes.find(m => m.name === pits.norway.garage)!.barrier).toBe(false);
});

test("a grandstand names the track on its own board, in the colour of its design's gates and readable at night", () => {
  const quad = Buffer.from(zlibSync(new Uint8Array(4*32+6*4))).toString("base64");
  const part = (name: string) => ({name, vertices: 4, data: quad, colour: [1, 1, 1, 1]});
  for (const [style, key] of Object.entries(stands)) if (Object.hasOwn(gates, style) && style !== "grandprix") {
    const own = {...kit, models: {[key]: {...models[key], parts: [part("stone"), part("banner")]}}};
    const [stone, board] = modelParts(own as never, key).map(p => p.material);
    expect(stone.texture).toBeUndefined();
    // Alpine and Favelas share the plain red one.
    const plain = style === "alpine" || style === "beco";
    expect(board.texture, key).toBe(plain ? "title_stand" : "title_stand_"+style);
    if (!plain) expect(Math.max(...board.emissive!), key).toBeGreaterThan(.2);
  }
});

test("all blueprints use Studio start and pit choices with or without a design", () => {
  const plan: Layout = {...drawn(), resources:{scenery:"1".repeat(64)}, looks: {gate: "alpine"}}, road = trace(plan);
  const guide = courseSurface(plan, road, profile(plan, road));
  expect(terrainSites(guide, 80).facilities!.gate).toBe("alpine");
  expect(terrainSites(guide, 80, design("norway")).facilities!.gate).toBe("alpine");
});

test("only known styles are read from a file", () => {
  const plan: Layout = {...drawn(), looks: {gate: "touge", pit: "none", stand: "alpine", noStand: true}};
  expect(validate(plan)).toBe(plan);
  for (const looks of [{gate: "neon"}, {pit: 3}, [], null, {gate: "toString"}, {stand: "none"}, {noStand: 1}]) expect(() => validate({...plan, looks})).toThrow();
  expect(worlds.city.gate).toBe("jet");
});
