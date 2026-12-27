import {drop} from "../cut";
import {expect, test} from "bun:test";
import {trackScene} from "../export/scene";
import {DEFAULT_DESIGN, type FastDesign} from "../fastDesign";
import {setEdge} from "../edges";
import {worldDefaults} from "../landscape";
import {add, blank, movePoint, remove, reverse, setClosed, setStart, split, trace, type Layout} from "../layout";
import {profile, setLevel} from "../profile";
import {validate} from "../project";
import {ribbon} from "../road";
import {scenery} from "../scenery";
import {worldModels, type ModelSizes} from "../sceneryCatalog";
import {shapeTerrain, terrainSites} from "../terrain";
import type {Vec} from "../curves";
import {areaField, size2} from "./area";
import {layAlong, pathOf, reanchor, spotsOf, stretchOf, withoutStroke, type FreeStroke, type Stretch} from "./strokes";

const points = (list: number[][]) => list.map(([x, y]) => ({x, y}));
const road = add(blank(), [0,20,45,70,200].map(x => ({x, y: 0})));
const lap = {...add(blank(), points([[0,0],[200,0],[200,200],[0,200]])), closed: true};
// Goes along the top, turns back tightly and returns 36 metres below.
const hairpin = add(blank(), points([[0,0],[120,0],[140,18],[120,36],[0,36]]));
const look = {layer: "runoff", fill: "gravel", width: 30} as const;
const surfaceOf = (plan: Layout) => { const path = trace(plan); return ribbon(plan, path, profile(plan, path)); };
const along = (plan: Layout, at: Partial<Stretch> = {}, change: object = {}, instead?: number) =>
  layAlong(plan, trace(plan), {...look, ...change}, {side: "left", from: 30, to: 60, ...at}, instead)!.plan;
const free = (plan: Layout, path: number[][], change: object = {}): Layout => ({...plan, strokes: [...plan.strokes ?? [],
  {kind: "free", ...look, width: 10, spots: spotsOf(plan, trace(plan), points(path), 10), ...change} as FreeStroke]});
const field = (plan: Layout) => areaField(surfaceOf(plan).paint);
const fillAt = (plan: Layout, x: number, y: number) => { const {on} = field(plan)(x, y); return on < 0 ? null : surfaceOf(plan).paint[on].fill; };
const places = (plan: Layout) => plan.strokes!.flatMap(s => s.kind === "along" ? [stretchOf(plan, trace(plan), s)!] : []).map(s => [s.side, Math.round(s.from), Math.round(s.to)]);
const bounds = (loops: Vec[][]) => { const all = loops.flat(); return [Math.min(...all.map(p => p.x)), Math.min(...all.map(p => p.y)), Math.max(...all.map(p => p.x)), Math.max(...all.map(p => p.y))]; };

test("free runoff and its eraser reach 100 metres across, along the road stays at 40", () => {
  const path = [[100, -65]], paint = validate(free(road, path, {width: 100}));
  expect(fillAt(paint, 100, -114)).toBe("gravel");
  expect(fillAt(paint, 100, -116)).toBeNull();
  expect(fillAt(validate(free(paint, path, {width: 100, erase: true})), 100, -114)).toBeNull();
  expect(() => validate(free(road, path, {width: 100.5}))).toThrow();
  expect(() => validate(along(road, {}, {width: 40.5}))).toThrow();
});

test("a stroke along the road is as wide as entered between two square ends", () => {
  const [{loops}] = surfaceOf(along(road)).paint, [x0, y0, x1] = bounds(loops);
  expect(loops).toHaveLength(1);
  expect([x0, y0, x1]).toEqual([expect.closeTo(30, 1), expect.closeTo(-35, 1), expect.closeTo(60, 1)]);
  // Both outer corners are sharp.
  for (const [x, y] of [[30, -35], [60, -35]]) expect(Math.min(...loops[0].map(p => Math.hypot(p.x-x, p.y-y)))).toBeLessThan(.1);
  const at = field(along(road, {}, {ease: true}));
  expect(at(33, -15).d).toBeGreaterThan(0);
  expect(at(45, -15).d).toBeLessThan(0);
  // It counts from the outside of a shoulder.
  expect(bounds(surfaceOf(setEdge(along(road), 2, "left", {shoulder: 3})).paint[0].loops)[1]).toBeCloseTo(-38, 1);
});

test("the inside of a tight bend fills up at the full width", () => {
  const length = trace(hairpin).length, at = field(along(hairpin, {side: "right", from: 60, to: length-60}));
  for (let x = 65; x < 120; x += 3) for (let y = 6; y < 31; y += 3) expect(at(x, y).d).toBeLessThan(0);
  // One leg alone reaches the other road and not beyond it.
  const one = field(along(hairpin, {side: "right", from: 20, to: 90}, {width: 40}));
  expect(one(50, 28).d).toBeLessThan(0);
  expect(one(50, 44).d).toBeGreaterThan(0);
});

test("where the legs of a bend meet, the corner is an arc", () => {
  const bend = {...add(blank(), points([[0,0],[60,90],[190,125],[270,100],[300,30],[360,0],[480,20]])), width: 10};
  for (const width of [20, 30, 40]) for (const side of ["left", "right"] as const) {
    const plan = along(bend, {side, from: 20, to: trace(bend).length-40}, {width}), {paint, parts} = surfaceOf(plan), at = areaField(paint);
    let short = 0;
    for (const {rows} of parts) for (const r of rows) if (r.s > 30 && r.s < trace(bend).length-50) {
      const p = r[side], half = Math.hypot(p.x-r.x, p.y-r.y);
      for (let by = 1; by < width-.2; by += 2) if (at(p.x+(p.x-r.x)/half*by, p.y+(p.y-r.y)/half*by).d > 0) short++;
    }
    expect(short).toBe(0);
    const loop = paint[0].loops.reduce((a, b) => Math.abs(size2(a)) > Math.abs(size2(b)) ? a : b), n = loop.length;
    const inner = loop.map((p, i) => {
      const a = loop[(i+n-2)%n], b = loop[(i+2)%n];
      return Math.atan2((p.x-a.x)*(b.y-p.y)-(p.y-a.y)*(b.x-p.x), (p.x-a.x)*(b.x-p.x)+(p.y-a.y)*(b.y-p.y))*180/Math.PI;
    });
    expect(Math.min(...inner)).toBeGreaterThan(-50);
  }
});

test("strokes that touch are one ground, later ones lie on top, and an eraser takes them away", () => {
  expect(surfaceOf(free(along(road), [[50,-20],[90,-20]])).paint[0].loops).toHaveLength(1);
  const mixed = free(along(road), [[45,-20],[45,-60]], {fill: "asphalt"});
  expect([fillAt(mixed, 45, -20), fillAt(mixed, 35, -20), fillAt(mixed, 45, -50), fillAt(mixed, 45, -70)]).toEqual(["asphalt", "gravel", "asphalt", null]);
  const hole = free(along(road), [[45,-20]], {erase: true});
  expect(fillAt(hole, 45, -20)).toBeNull();
  expect(surfaceOf(hole).paint[0].loops.map(l => Math.sign(size2(l))).sort()).toEqual([-1, 1]);
  // What was erased comes back where it is painted again.
  expect(fillAt(along(hole, {from: 40, to: 80}), 45, -20)).toBe("gravel");
  expect(places(along(hole, {from: 40, to: 80}))).toHaveLength(2);
});

test("a stroke along the road grows together with one alike and leads over the start of a lap", () => {
  expect(places(along(along(road), {from: 50, to: 100}))).toEqual([["left", 30, 100]]);
  expect(places(along(along(road), {from: 50, to: 100}, {width: 5}))).toHaveLength(2);
  expect(places(along(along(road), {from: 10, to: 20}, {}, 0))).toEqual([["left", 10, 20]]);
  expect(layAlong(road, trace(road), look, {side: "left", from: 30, to: 31})).toBeNull();
  expect("strokes" in withoutStroke(along(road), 0)).toBe(false);
  const {length} = trace(lap), plan = along(lap, {from: length-20, to: length+20}), at = field(plan), {parts} = surfaceOf(plan);
  for (const {rows} of parts) for (const r of rows) if (Math.abs(r.s-20) > 1 && Math.abs(r.s-length+20) > 1) {
    const p = r.left, half = Math.hypot(p.x-r.x, p.y-r.y);
    expect(at(p.x+(p.x-r.x)/half*10, p.y+(p.y-r.y)/half*10).d < 0).toBe(r.s < 20 || r.s > length-20);
  }
});

test("both kinds of stroke move with the road", () => {
  const plan = free(along(road), [[40,-30],[60,-30]]), moved = {...plan, nodes: plan.nodes.map(p => ({...p, y: p.y+50}))};
  expect(fillAt(moved, 40, 20)).toBe("gravel");
  expect(fillAt(moved, 62, 20)).toBe("gravel");
  expect(fillAt(moved, 45, -30)).toBeNull();
  // Far from the road the shape stays as it was drawn while the road bends.
  const far = free(road, [[40,-80],[100,-80],[100,-120]]), before = pathOf(far, trace(far), far.strokes![0] as FreeStroke);
  const bent = movePoint(far, 3, {x: 70, y: 40}), after = pathOf(bent, trace(bent), bent.strokes![0] as FreeStroke);
  const sizes = (p: Vec[]) => p.slice(1).map((q, i) => Math.hypot(q.x-p[i].x, q.y-p[i].y));
  expect(before).toHaveLength(3);
  sizes(after).forEach((s, i) => expect(s).toBeCloseTo(sizes(before)[i], 3));
});

test("strokes keep their place through cut, delete, reverse and a new start", () => {
  const plan = free(along(road), [[80,-20],[110,-24]]), line = (p: Layout) => pathOf(p, trace(p), p.strokes![1] as FreeStroke);
  for (const [value, place] of [[split(plan, 1, .5), ["left", 30, 60]], [remove(plan, 2), ["left", 30, 60]], [reverse(plan), ["right", 140, 170]]] as const) {
    const next = reanchor(plan, value);
    expect(places(next)).toEqual([[...place]]);
    line(next).forEach((p, i) => expect(Math.hypot(p.x-line(plan)[i].x, p.y-line(plan)[i].y)).toBeLessThan(.2));
  }
  expect(reanchor(plan, movePoint(plan, 1, {x: 20, y: 15})).strokes).toBe(plan.strokes!);
  const round = along(lap, {from: 210, to: 240});
  expect(reanchor(round, setStart(round, 2)).strokes).toBe(round.strokes!);
  // Without a road close by there is nothing left to hold it.
  expect(reanchor(plan, {...plan, nodes: plan.nodes.slice(3).map(p => ({...p, id: p.id+100, x: p.x+400}))}).strokes).toBeUndefined();
});

test("a gap, a bridge or a tunnel carries no painted ground", () => {
  for (const change of [{gap: true}, {structure: "bridge"}, {structure: "tunnel"}] as const) {
    const plan = along(road, {from: 25, to: 120}), at = field({...plan, nodes: plan.nodes.map((p, i) => i === 2 ? {...p, ...change} : p)});
    expect([at(35, -15).d < 0, at(57, -15).d < 0, at(90, -15).d < 0]).toEqual([true, false, true]);
  }
});

const designed = (world: "alpine" | "space" | "city"): FastDesign => ({world, ...DEFAULT_DESIGN, generated: worldDefaults(world)});
test("the terrain carries painted ground without gaps, level with the road", () => {
  const climbing = setLevel(setLevel(along(hairpin, {side: "right", from: 60, to: trace(hairpin).length-60}), 0, 0, 0), 4, 0, 8);
  for (const design of [undefined, designed("alpine"), designed("space")]) for (const plan of [along(road), climbing]) {
    const settings = design?.generated ?? {form: "hills" as const, seed: 1, width: 120, relief: 25, scale: 100, blend: 30};
    const surface = surfaceOf(plan), sites = terrainSites(surface, settings.width, design), land = shapeTerrain(sites, settings);
    const mesh = land.verges.find(m => m.name === "painted_gravel")!, [{position, indices}] = mesh.parts;
    expect(mesh.surface).toBe("gravel");
    let ground = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => 3*indices[i+k]);
      ground += Math.abs((position[b]-position[a])*(position[c+2]-position[a+2])-(position[b+2]-position[a+2])*(position[c]-position[a]))/2;
    }
    // The outline reaches under the road, where there is no land.
    const area = surface.paint[0].loops.reduce((sum, l) => sum+size2(l)/2, 0), {length} = trace(plan), tucked = 3.2*(plan === climbing ? length-120 : 30);
    if (design?.world !== "space") expect(ground/area).toBeWithin(1-tucked/area-.03, 1.001);
    const heights = surface.parts.flatMap(p => p.rows.map(r => r.h)), low = Math.min(...heights), high = Math.max(...heights);
    for (let i = 1; i < position.length; i += 3) expect(position[i]).toBeWithin(low-.3, high+.3);
  }
});

test("the strips of a design make room for painted ground", () => {
  const plan = along(road), sites = terrainSites(surfaceOf(plan), worldDefaults("alpine").width, designed("alpine"));
  const rows = sites.verges!.rows.filter(r => r.side === 0);
  for (const r of rows) if (r.s > 31 && r.s < 59) expect(r.rim-r.shoulder).toBeLessThan(2);
  expect(rows.some(r => r.rim-r.shoulder > 2)).toBe(true);
  expect(sites.nearest(45, -40).d).toBeLessThan(6);
});

test("the eraser takes away the runoff of a design and of a section, up to the shoulder, and paint brings it back", () => {
  const long = add(blank(), [0,100,200,300].map(x => ({x, y: 0}))), gravel = {edges: {left: {surface: "gravel", width: 12} as const}};
  const rims = (plan: Layout, x: number) => {
    const {verges} = terrainSites(surfaceOf(plan), 120, plan.fastDesign);
    const row = (side: number) => verges!.rows.filter(r => r.side === side).reduce((a, b) => Math.abs(b.p.x-x) < Math.abs(a.p.x-x) ? b : a);
    return [0, 1].map(side => { const r = row(side); return {field: r.rim-r.shoulder, shoulder: r.shoulder, walk: r.cap-r.rim}; });
  };
  for (const plan of [{...long, fastDesign: designed("alpine")}, {...long, nodes: long.nodes.map(p => ({...p, ...gravel}))}] as Layout[]) {
    const before = rims(plan, 150), up = before[0].field > 2 ? 0 : 1;
    // Anywhere on the strip will do. The other side and the rest of the road keep theirs.
    const y = (up ? 1 : -1)*(5+before[up].shoulder+before[up].field*.7), bare = free(plan, [[130,y],[170,y]], {erase: true, width: 2});
    expect(before[up].field).toBeGreaterThan(2);
    expect(rims(bare, 150)[up].field).toBeCloseTo(0, 5);
    expect(rims(bare, 150)[up].shoulder).toBeCloseTo(before[up].shoulder, 5);
    expect(rims(bare, 150)[1-up]).toEqual(before[1-up]);
    expect(rims(bare, 20)[up]).toEqual(rims(plan, 20)[up]);
    expect(surfaceOf(bare).paint).toEqual([]);
    expect(surfaceOf(along(bare, {side: up ? "right" : "left", from: 100, to: 200})).cleared).toEqual([]);
  }
  // A wall of the design is no runoff.
  const city = {...long, fastDesign: designed("city")} as Layout;
  expect(rims(free(city, [[130,-7],[170,-7]], {erase: true, width: 4}), 150)).toEqual(rims(city, 150));
});

test("files and AC carry strokes", () => {
  const plan = free(along(road), [[80,-20],[110,-24]]);
  expect(validate(JSON.parse(JSON.stringify(plan))).strokes).toEqual(plan.strokes!);
  const [a, b] = plan.strokes! as [object, FreeStroke];
  for (const bad of [{...a, side: "top"}, {...a, width: 0}, {...a, fill: "ice"}, {...a, layer: "toString"}, {...a, from: {node: 99, t: 0}}, {...b, spots: []}, {...b, erase: 1},
    {...b, spots: [{...b.spots[0], off: Infinity}]}]) expect(() => validate({...plan, strokes: [bad]} as Layout)).toThrow(/valid Track Studio/);
  expect(trackScene({...plan, looks: {gate: "none"}}, {models: {}, sheets: {}}, 2, "ac").meshes.map(m => [m.name, m.surface])).toContainEqual(["painted_gravel", "gravel"]);
});

const bank: ModelSizes = {};
for (const world of ["alpine", "desert"] as const) for (const key of worldModels(world)) bank[key] = {size: key.startsWith("streets:") ? [4,1,.4] : [5,8,4], bottom: -2, origin: [0,0,0]};
test("painted ground is level with the road, or keeps the land as it is", () => {
  const hills = {form: "ridges" as const, seed: 3, width: 160, relief: 80, scale: 90, blend: 20};
  const build = (plan: Layout) => shapeTerrain(terrainSites(surfaceOf(plan), hills.width), hills);
  const path = [[60,-70],[110,-110],[150,-80]], bare = build(road), key = (x: number, z: number) => x.toFixed(2)+","+z.toFixed(2);
  const land = new Map(Array.from({length: bare.positions.length/3}, (_, i) => [key(bare.positions[3*i], bare.positions[3*i+2]), bare.positions[3*i+1]]));
  const painted = (drape: boolean) => {
    const [{position: p}] = build(free(road, path, {width: 14, ...drape && {drape: true}})).verges.find(m => m.name === "painted_gravel")!.parts;
    return Array.from({length: p.length/3}, (_, i) => ({h: p[3*i+1], land: land.get(key(p[3*i], p[3*i+2]))}));
  };
  for (const {h} of painted(false)) expect(Math.abs(h)).toBeLessThan(.1);
  // Between the points of the bare land the finer mesh can differ, so compare the points that both have.
  const kept = painted(true).filter(p => p.land !== undefined);
  expect(kept.length).toBeGreaterThan(10);
  expect(Math.max(...kept.map(p => Math.abs(p.h)))).toBeGreaterThan(5);
  for (const {h, land} of kept) expect(Math.abs(h-land!)).toBeLessThan(.2);
  // Side by side in one colour they are one surface.
  const both = build(free(free(road, path), [[150,-80],[160,-40]], {drape: true}));
  expect(both.verges.filter(m => m.name === "painted_gravel")).toHaveLength(1);
  expect(() => validate(free(road, path, {drape: "yes"}))).toThrow(/valid Track Studio/);
});

test("no rail, tree or house stands on painted ground", () => {
  for (const world of ["alpine", "desert"] as const) {
    const design: FastDesign = {world, ...DEFAULT_DESIGN, generated: worldDefaults(world)}, plan = free(along(road, {from: 20, to: 150}), [[60, 30], [140, 45]]);
    const sites = terrainSites(surfaceOf(plan), design.generated!.width, design), land = shapeTerrain(sites, design.generated!), at = field(plan);
    const items = scenery(sites, land, design, bank, 20000);
    expect(items.length).toBeGreaterThan(50);
    // Only the gate over the road keeps its feet there.
    expect(items.filter(p => at(p.x, p.z).d < 0 && !p.key.includes("gate")).map(p => p.key)).toEqual([]);
  }
});

test("beyond a pointed corner is outside", () => {
  const spike = [[0,0],[60,4],[60,-4]], hole = [[20,1],[50,0],[20,-1]];
  for (const turn of [1, -1]) {
    const at = areaField([{layer: "runoff", fill: "gravel", loops: [points(turn > 0 ? spike : [...spike].reverse())]}]);
    for (let a = 100; a <= 260; a += 5) for (const r of [2, 40, 200]) expect(at(r*Math.cos(a*Math.PI/180), r*Math.sin(a*Math.PI/180)).on).toBe(-1);
    for (const x of [5, 30, 59]) expect(at(x, 0).d).toBeLessThan(0);
  }
  const ring = areaField([{layer: "runoff", fill: "gravel", loops: [points([[0,-9],[70,-9],[70,9],[0,9]]), points(hole)]}]);
  expect(ring(25, 0).on).toBe(-1);
  for (const [x, y] of [[52, 0], [55, .5], [55, -.5], [10, 0]]) expect(ring(x, y).on).toBe(0);
});

test("opening a lap keeps the original anchors on surviving automatic bends",()=>{
  const plan=along(lap,{from:250,to:340});
  const opened=reanchor(plan,setClosed(plan,false));
  expect(opened.strokes).toEqual(plan.strokes!);
});

test("opening a lap through a painted strip retains both pieces on the remaining road",()=>{
  const ring={...lap,nodes:lap.nodes.map(p=>({...p,curve:{kind:"line" as const}}))};
  for (const i of [0,1,3]) {
    const cutAt=i*200, paint=(from:number,to:number)=>along(ring,{from:cutAt+from,to:cutAt+to});
    const left=(plan:Layout)=>{
      const kept=validate(reanchor(plan,drop(plan,i)));
      return kept.strokes ? places(kept) : [];
    };
    expect(left(paint(-40,240))).toEqual(expect.arrayContaining([["left",560,600],["left",0,40]]));
    expect(left(paint(30,240))).toEqual([["left",0,40]]);
    expect(left(paint(-40,150))).toEqual([["left",560,600]]);
    expect(left(paint(20,150))).toEqual([]);
  }
});

test("extending asphalt leaves later gravel on top of the original stretch",()=>{
  const asphalt=along(road,{from:10,to:100},{fill:"asphalt"});
  for (const gravel of [along(asphalt),free(asphalt,[[45,-20]])]) {
    const extended=along(gravel,{from:95,to:150},{fill:"asphalt"});
    expect(fillAt(extended,45,-20)).toBe("gravel");
    expect(fillAt(extended,120,-20)).toBe("asphalt");
  }
});
