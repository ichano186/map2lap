import {gridSlots, BAY} from "./designCourse";
import {anchorAt, besideRoad, stationOf, tracker, type Anchor} from "./brush/strokes";
import {settle} from "./arcs";
import {pull} from "./bends";
import {COVER, DECK, HEADROOM, TUBE} from "./bridges";
import {angle, clamp, curveAt, distance, dot, minus, mix, mul, nearest, norm, plus, point, right, sectionAt, unit, type Curve, type Route, type Vec} from "./curves";
import {cut} from "./cut";
import type {Side} from "./edges";
import {add, crossSection, isLap, movePoint, remove, reversed, setClosed, setStart, split, STRUCTURES, trace, type Layout, type Structure, type TrackShape} from "./layout";
import type {Elevation} from "./profile";

/** Starting places: how many, metres from one row to the next, how many side by side, and on a route the point with the start line. A lap has
 * its line at its first point. */
export interface Grid {slots: number; gap: number; columns?: number; line?: number}
/** Where the pit lane leaves or joins the road. Without a place on the road its end is loose, at `at` or straight ahead of the boxes.
 * via: points of the way between the road and the boxes, in driving direction. curves and structures: of the pieces between them, automatic
 * and on the ground without. */
export interface Access {on?: Anchor; at?: Vec; via?: Vec[]; curves?: Curve[]; structures?: (Structure | null)[]}
/** Without a number of boxes there is one for each starting place, and without a place they stand beside the start line. */
export interface PitLane {side: Side; count?: number; place?: Anchor; entry: Access; exit: Access}
export type PitEnd = "entry" | "exit";
/** What of the pits can be dragged: the row of boxes, an end, or a point between. */
export type PitPart = "boxes" | PitEnd | `${PitEnd}/${number}`;

export const SLOTS = [1, 32] as const, GAP = [6, 40] as const, COLUMNS = [1, 4] as const, BOXES = [1, 32] as const, MAX_VIA = 32;
export const GRID: Grid = {slots: 6, gap: 16};
/** A car and some air beside it, in metres. */
const ABREAST = 2.6;
export const columnsOf = ({columns = 2}: Grid) => columns;
/** Metres from one place to the next. The places of a row are set back evenly, so each car sees past the one beside it. Pure. */
const stepOf = (grid: Grid) => grid.gap/columnsOf(grid);
/** Length of a grid from the line to behind the last car. Pure. */
const lengthOf = (grid: Grid) => (grid.slots-1)*stepOf(grid)+2*BEHIND;
/** The first car stands this far behind the line, as in the export. */
const BEHIND = 4;
/** The middle of the lane and of the cars in their boxes, in metres from the edge of the road. The Song pit has its line between them at 9.75 m. */
const LANE = 7, BOX = 12;
export const LANE_WIDTH = 5;
/** A loose end lies this far ahead of the boxes. */
const LOOSE = 30;
/** The lane moves about ten metres sideways between the road and the boxes. On less road than this in metres it would turn by more than 45 degrees. */
const SWERVE = 20;
/** Garages stand side by side. In a tighter bend than this radius in metres gaps open between them, so the automatic pits avoid it as well. */
const STRAIGHT = 220;
/** A grid that turns by more than this in degrees no longer looks along the road ahead. */
const TURN = 25;
/** Steeper ramps than this in percent are reported while no grade is locked, as for the bridges of the road. */
const STEEP = 12;

/** The pits that the author has placed. Pure. */
export const pitOf = ({pit}: Pick<Layout, "pit">) => pit === "none" ? undefined : pit;

export interface P3 extends Vec {h: number}
export type StartProblem = {kind: "grid" | "entry" | "exit" | "order" | "boxes" | "room"; section: number; t: number; text: string};
/** The lane in driving direction, its edges, the boxes, and every point that can be dragged. */
export interface PitShape {
  left: P3[]; right: P3[]; boxes: P3[][]; row: P3[];
  ends: Record<PitEnd, {p: P3; on: boolean; needed: boolean}>;
  ways: Record<PitEnd, P3[][]>; // a line for each piece
  plans: Record<PitEnd, Layout>;
  pieces: {end: PitEnd; piece: number; structure?: Structure; left: P3[]; right: P3[]}[];
  via: {part: PitPart; p: P3}[];
}
export interface StartShape {line: number; across: [P3, P3]; slots: P3[][]; pit: PitShape | null; problems: StartProblem[]}

/** The grid of a layout, or the one it gets by itself. Pure. */
export const gridOf = (plan: Pick<Layout, "grid" | "closed" | "nodes">, road: Route): Grid =>
  plan.grid ?? {slots: gridSlots(road.length, isLap(plan as TrackShape)), gap: GRID.gap};

/** Distance of the start line from the first point. A route keeps the room for its grid behind the line. Pure. */
export function lineAt(plan: Layout, road: Route) {
  if (isLap(plan)) return 0;
  const grid = gridOf(plan, road), {line} = grid, at = line === undefined ? null : stationOf(plan, road, {node: line, t: 0});
  return Math.min(road.length, Math.max(at ?? 0, lengthOf(grid)));
}

/** How many boxes the pits have, and the distance of their middle from the start. Beside the line a route may have too little road, so
 * they keep inside it there. Null where the road they were put at is gone. Pure. */
export function boxesOf(plan: Layout, road: Route, pit: PitLane) {
  const count = pit.count ?? gridOf(plan, road).slots, half = count*BAY/2, {length} = road;
  const centre = pit.place ? stationOf(plan, road, pit.place) : isLap(plan) ? 0 : clamp(lineAt(plan, road), Math.min(half, length/2), Math.max(length/2, length-half));
  return centre === null ? null : {count, centre};
}

type Frame = ReturnType<ReturnType<typeof framesOf>>;
/** The road at any distance: a lap goes round, and a route runs straight on beyond both ends. Pure. */
function framesOf(plan: TrackShape, road: Route, elevation?: Elevation) {
  const lap = isLap(plan), {length} = road;
  return (wanted: number) => {
    const s = lap ? (wanted%length+length)%length : clamp(wanted, 0, length), {i, t, position} = sectionAt(road, s);
    const {direction, radius} = curveAt(road.sections[i], t), half = crossSection(plan, i, t).width/2, h = elevation?.at(s).height ?? 0;
    const middle = plus(position, mul(direction, lap ? 0 : wanted-s));
    /** A place this far to the right of the centre line and ahead along the road. */
    const at = (out: number, along = 0): P3 => ({...plus(middle, plus(mul(right(direction), out), mul(direction, along))), h});
    return {i, t, s, half, direction, radius, at};
  };
}

const sign = (side: Side) => side === "right" ? 1 : -1;
const box = (f: Frame, out: number, wide: number, long: number) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => f.at(out+a*wide/2, b*long/2));

const straight: Curve = {kind: "line"}, auto: Curve = {kind: "auto"};
/** The way between the road and the boxes as a small road of its own, so that every tool of the road works on it. A short straight at each
 * end holds the direction in which it leaves the road and passes the boxes. Points and curves of the way begin behind the first one. Pure. */
function wayPlan({via = [], curves, structures}: Access, from: Vec, to: Vec, [leave, arrive]: [Vec, Vec], held: [boolean, boolean]): Layout {
  const own = [from, ...via].map((p, i) => ({x: p.x, y: p.y, curve: curves?.[i] ?? auto, ...structures?.[i] && {structure: structures[i]}}));
  const nodes = [{...minus(from, leave), curve: straight}, ...own, {x: to.x, y: to.y, curve: straight}, {...plus(to, arrive), curve: auto}];
  return settle(hold({version: 1, name: "", closed: false, width: LANE_WIDTH, levels: [], nextId: nodes.length+1, nodes: nodes.map((p, i) => ({...p, id: i+1}))}, held));
}
/** Turn a bent curve back into the direction of the road or the boxes it ends at. They may also have moved since it was bent. Pure. */
function hold(way: Layout, [first, last]: [boolean, boolean]): Layout {
  const n = way.nodes.length, along = (i: number) => unit(minus(way.nodes[i+1], way.nodes[i]));
  return {...way, nodes: way.nodes.map((p, i) => {
    if (p.curve.kind !== "bezier") return p;
    const out = first && i === 1 ? mul(along(0), norm(p.curve.out)) : p.curve.out, into = last && i === n-3 ? mul(along(n-2), -norm(p.curve.in)) : p.curve.in;
    return {...p, curve: {kind: "bezier" as const, out, in: into}};
  })};
}
/** Store what a tool made of the small road. Its two ends stay where the road and the boxes are. Pure. */
function fromWay({on, at}: Access, {nodes}: Layout): Access {
  const via = nodes.slice(2, -2).map(({x, y}) => ({x, y})), curves = nodes.slice(1, -2).map(p => p.curve), structures = nodes.slice(1, -2).map(p => p.structure ?? null);
  return {...on && {on}, ...at && {at}, ...via.length && {via}, ...curves.some(c => c.kind !== "auto") && {curves}, ...structures.some(k => k) && {structures}};
}
/** Take over a way that a tool of the road has changed. Pure. */
export const setWay = (plan: Layout, name: PitEnd, way: Layout) => withEnd(plan, name, fromWay(pitOf(plan)![name], way));
/** Change one way with a tool of the road. Pure. */
const editWay = (plan: Layout, shape: PitShape, name: PitEnd, tool: (way: Layout) => Layout) =>
  setWay(plan, name, tool(shape.plans[name]));

/** Everything the grid and the pits look like on the road, and what is wrong with them. Problems only name what the author has set. Pure. */
export function startShape(plan: Layout, road: Route, elevation: Elevation): StartShape | null {
  if (!road.length) return null;
  const frame = framesOf(plan, road, elevation), lap = isLap(plan), grid = gridOf(plan, road), {slots} = grid, line = lineAt(plan, road);
  const front = frame(line), problems: StartProblem[] = [];
  const report = (kind: StartProblem["kind"], {i, t}: {i: number; t: number}, text: string) => problems.push({kind, section: i, t, text});
  const places = Array.from({length: slots}, (_, k) => {
    const f = frame(line-BEHIND-k*stepOf(grid)), wanted = columnsOf(grid);
    // A narrow road takes a grid that nobody has set in single file.
    const columns = plan.grid || 2*f.half >= wanted*ABREAST ? wanted : 1, out = ((k%columns+.5)/columns-.5)*2*f.half;
    return box(f, out, 2, 4.6);
  });
  if (plan.grid) {
    const need = lengthOf(grid), last = frame(line-need);
    if (need > road.length-(lap ? 0 : 2*BEHIND)) report("grid", front, "The grid is longer than the road.");
    else if (Math.abs(angle(last.direction, front.direction)) > TURN) report("grid", last, "The grid reaches into a bend.");
    if (2*Math.min(front.half, last.half) < columnsOf(grid)*ABREAST) report("grid", front, `The road is too narrow for ${columnsOf(grid)} columns.`);
  }
  const own = pitOf(plan), pit = own ? pitShape(plan, own, road, frame, report) : null;
  return {line, across: [front.at(-front.half), front.at(front.half)], slots: places, pit, problems};
}

function pitShape(plan: Layout, pit: PitLane, road: Route, frame: (s: number) => Frame, report: (kind: StartProblem["kind"], at: {i: number; t: number}, text: string) => void): PitShape | null {
  const own = boxesOf(plan, road, pit);
  if (!own) return null;
  const {count, centre} = own, lap = isLap(plan), k = sign(pit.side), size = count*BAY, from = centre-size/2, to = centre+size/2, middle = frame(centre);
  const steps = Math.max(2, Math.ceil(size/4)), frames = Array.from({length: steps+1}, (_, j) => frame(from+size*j/steps));
  const row = frames.map(f => f.at(k*(f.half+LANE)));
  const end = (name: PitEnd) => {
    const access = pit[name], ahead = name === "entry" ? -1 : 1, edge = name === "entry" ? frames[0] : frames.at(-1)!;
    const s = access.on ? stationOf(plan, road, access.on) : null;
    if (s !== null) {
      const f = frame(s);
      // The lane begins inside the road, so its outer edge lies on the edge of the road.
      return {s, on: true, p: f.at(k*Math.max(0, f.half-LANE_WIDTH/2)), direction: f.direction, access};
    }
    const p = access.at ? {...access.at, h: edge.at(0).h} : edge.at(k*(edge.half+LANE), ahead*LOOSE);
    // A loose end points along its own way.
    const beside = name === "entry" ? access.via?.[0] ?? row[0] : access.via?.at(-1) ?? row.at(-1)!;
    return {s, on: false, p, direction: access.at ? unit(mul(minus(beside, p), -ahead)) : edge.direction, access};
  };
  const entry = end("entry"), exit = end("exit");
  const inner = {entry: row[0], exit: row.at(-1)!}, first = frames[0].direction, last = frames.at(-1)!.direction;
  const plans = {entry: wayPlan(pit.entry, entry.p, inner.entry, [entry.direction, first], [entry.on, true]),
    exit: wayPlan(pit.exit, inner.exit, exit.p, [last, exit.direction], [true, exit.on])};
  const way = (name: PitEnd) => {
    const own = trace(plans[name]).sections.slice(1, -1), begin = own[0].s, on = {entry: entry.on, exit: exit.on}[name];
    const pieces = own.map(g => g.samples.map(p => ({x: p.x, y: p.y, s: p.s-begin})));
    const h = wayHeights(plan, road, frame, pieces.map((points, i) => ({points, structure: plans[name].nodes[i+1].structure})),
      name === "entry" ? [entry.p.h, row[0].h] : [row.at(-1)!.h, exit.p.h], [name === "entry" && on, name === "exit" && on], (at, text) => report("room", at, text));
    return pieces.map(points => points.map((p): P3 => ({x: p.x, y: p.y, h: h(p.s)})));
  };
  const ways = {entry: way("entry"), exit: way("exit")}, line = (name: PitEnd) => ways[name].flatMap((g, j) => j ? g.slice(1) : g);
  const lane = [...line("entry"), ...row.slice(1, -1), ...line("exit")];
  const beside = (points: P3[], out: number) => points.map((p, j) => ({...plus(p, mul(right(unit(minus(points[Math.min(j+1, points.length-1)], points[Math.max(j-1, 0)]))), out)), h: p.h}));

  // Nobody comes back to the pits of a route, so only a lap needs the way in.
  if (!entry.on && lap) report("entry", frames[0], "Pit entry is not connected. Click it and draw it to the road, or drag it there.");
  if (!exit.on) report("exit", frames.at(-1)!, "Pit exit is not connected. Click it and draw it to the road, or drag it there.");
  const ahead = (a: number, b: number) => lap ? ((b-a)%road.length+road.length)%road.length : b-a;
  const into = entry.s === null ? 0 : ahead(entry.s, from), out = exit.s === null ? 0 : ahead(to, exit.s);
  if (into < 0 || out < 0 || into+size+out > road.length+1e-6) report("order", middle, "The entry must lie before the boxes and the exit behind them.");
  else for (const [name, room, on] of [["entry", into, entry.on], ["exit", out, exit.on]] as const) {
    if (on && room < SWERVE) report("order", middle, `The ${name} is too close to the boxes. Move it at least ${SWERVE} m away.`);
  }
  for (const [name, point, corner, way] of [["entry", pit.entry.via?.at(-1), row[0], mul(first, -1)], ["exit", pit.exit.via?.[0], row.at(-1)!, last]] as const) {
    if (point && dot(minus(point, corner), way) < 0) report("order", middle, `The boxes reach past the ${name === "entry" ? "last" : "first"} point of the pit ${name}. Move that point or use fewer boxes.`);
  }
  const {slots} = gridOf(plan, road);
  if (count < slots) report("boxes", middle, `${slots} grid places need ${slots} boxes. There ${count === 1 ? "is" : "are"} only ${count}.`);
  if (!lap && (from < 0 || to > road.length)) report("boxes", middle, "The boxes reach beyond the end of the road.");
  else if (frames.some(f => f.radius < STRAIGHT)) report("boxes", middle, "The boxes stand in a bend. Use fewer or move them to a straight.");
  const hit = row.map(p => onRoad(plan, road, p)).find(near => near);
  if (hit) report("room", hit, "The boxes stand too close to another part of the road.");

  const via = (["entry", "exit"] as const).flatMap(name => ways[name].slice(1).map(([p], j) => ({part: `${name}/${j}` as PitPart, p})));
  return {left: beside(lane, -LANE_WIDTH/2), right: beside(lane, LANE_WIDTH/2), row, boxes: Array.from({length: count}, (_, j) => {
    const f = frame(from+(j+.5)*BAY);
    return box(f, k*(f.half+BOX), 4, Math.min(7, BAY-1));
  }), ways, plans, pieces: (["entry", "exit"] as const).flatMap(end => ways[end].map((points, piece) =>
    ({end, piece, structure: plans[end].nodes[piece+1].structure, left: beside(points, -LANE_WIDTH/2), right: beside(points, LANE_WIDTH/2)}))), via, ends: {entry: {p: entry.p, on: entry.on, needed: lap}, exit: {p: exit.p, on: exit.on, needed: true}}};
}

/** The road under a place of the lane, or null beside it. A road that is on a bridge or in a tunnel itself passes over or under. Pure. */
function onRoad(plan: Layout, road: Route, p: Vec) {
  const near = besideRoad(road, p, plan.closed)!, {structure, gap} = plan.nodes[near.i];
  return !structure && !gap && near.off < crossSection(plan, near.i, near.t).width/2+LANE_WIDTH/2-.3 ? near : null;
}

/** Height of the way along its length. It has the height of the road where it leaves or joins it. A piece on a bridge or in a tunnel is as
 * high or as deep as the road that it crosses needs, with even ramps on both sides. joins: whether it begins or ends on the road. Pure. */
function wayHeights(plan: Layout, road: Route, frame: (s: number) => Frame, pieces: {points: (Vec & {s: number})[]; structure?: Structure}[],
  [from, to]: [number, number], joins: [boolean, boolean], report: (at: {i: number; t: number}, text: string) => void) {
  const all = pieces.flatMap(({points, structure}) => points.map(p => ({...p, structure, near: onRoad(plan, road, p)}))), end = all.at(-1)!.s;
  let a = 0, b = all.length;
  if (joins[0]) while (a < b && all[a].near) a++;
  if (joins[1]) while (b > a && all[b-1].near) b--;
  const level = (p: typeof all[number]) => frame(p.near!.s).at(0).h, keys = [{s: 0, h: from}];
  if (a) keys.push({s: all[a-1].s, h: level(all[a-1])});
  for (let i = a; i < b; i++) {
    if (!all[i].near) continue;
    let j = i;
    while (j+1 < b && all[j+1].near) j++;
    const run = all.slice(i, j+1), structure = run.find(p => p.structure)?.structure;
    if (!structure) report(all[i].near!, "The pit lane runs over the road. Click that piece and choose Bridge or Tunnel on the right.");
    else {
      const heights = run.map(level), {i: k, t} = run[run.length>>1].near!, {width, bank} = crossSection(plan, k, t);
      // What the tilt of the road takes away from the room between both.
      const tilt = Math.abs(Math.tan(bank*Math.PI/180))*width/2;
      const h = structure === "bridge" ? Math.max(...heights)+tilt+DECK+HEADROOM : Math.min(...heights)-tilt-TUBE-COVER;
      keys.push({s: all[i].s, h}, {s: all[j].s, h});
    }
    i = j;
  }
  if (b < all.length) keys.push({s: all[b].s, h: level(all[b])});
  keys.push({s: end, h: to});
  // An even ramp is one and a half times as steep in its middle as on average.
  const steep = Math.max(...keys.slice(1).map((k, i) => k.h === keys[i].h ? 0 : 150*Math.abs(k.h-keys[i].h)/Math.max(.1, k.s-keys[i].s)));
  const crossed = all.slice(a, b).find(p => p.near && p.structure);
  if (crossed && steep > (plan.maxGrade ?? STEEP)) report(crossed.near!, `The ramps of the pit lane are ${Math.round(steep)}% steep. Draw it longer.`);
  return (s: number) => {
    const i = Math.max(1, keys.findIndex(k => k.s >= s)), p = keys[i-1], q = keys[i], u = clamp((s-p.s)/(q.s-p.s || 1), 0, 1);
    return p.h+(q.h-p.h)*u*u*(3-2*u);
  };
}

/** Pits that go along with the grid. Pure. */
export const newPit = (side: Side): PitLane => ({side, entry: {}, exit: {}});

/** The first two clicks of a new track: a straight with the grid behind the start line and the pits beside it. Null without a direction. Pure. */
export function layStart(plan: Layout, end: Vec): Layout | null {
  const [a] = plan.nodes, length = a ? distance(a, end) : 0;
  if (plan.nodes.length !== 1 || length < 1) return null;
  const grid = plan.grid ?? GRID, line = mix(a, end, Math.min(lengthOf(grid), length*.6)/length);
  const drawn = add(plan, [line, end]), nodes = drawn.nodes.map((p, i) => i < 2 ? {...p, curve: {kind: "line" as const}} : p);
  const laid: Layout = {...drawn, nodes, grid: {...grid, line: nodes[1].id}};
  return {...laid, pit: plan.pit ?? newPit("right")};
}

/** Put the start line at a place on a road that is there already. A track without a grid and pits of its own gets them. Null in a gap. Pure. */
export function setLine(plan: Layout, i: number, t: number): Layout | null {
  if (!plan.nodes[i] || plan.nodes[i].gap) return null;
  const road = trace(plan), divided = cut(plan, i, t, road), base = divided ?? plan;
  // Beside a point no stub is cut off. The line goes to the point then.
  const index = divided ? i+1 : t < .5 ? i : (i+1)%plan.nodes.length, {id} = base.nodes[index];
  const next: Layout = {...setStart(base, index), grid: {...gridOf(plan, road), line: id}};
  return {...next, pit: next.pit ?? newPit("right")};
}

/** Give a route enough road behind its start line for the grid and the boxes beside it. The line and all the road ahead stay. Finished road
 * of an opened track is not made longer. Pure. */
export function growStart(plan: Layout): Layout {
  const {line} = plan.grid ?? {}, road = trace(plan), pit = pitOf(plan);
  if (line === undefined || plan.closed || plan.land || !road.length) return plan;
  const s = stationOf(plan, road, {node: line, t: 0}), half = pit && !pit.place ? (pit.count ?? gridOf(plan, road).slots)*BAY/2 : 0;
  const more = s === null ? 0 : Math.max(lengthOf(gridOf(plan, road)), half)-s;
  if (more < .01) return plan;
  const [first, ...rest] = plan.nodes, {direction} = curveAt(road.sections[0], 0), back = minus(first, mul(direction, more)), {length} = road.sections[0];
  // A straight gets longer. Any other road gets a straight in front of it.
  if (first.curve.kind !== "line" || first.id === line) {
    return {...plan, nextId: plan.nextId+1, nodes: [{...first, ...back, id: plan.nextId, curve: {kind: "line"}}, first, ...rest]};
  }
  const move = <A extends Anchor>(a: A): A => a.node === first.id ? {...a, t: (a.t*length+more)/(length+more)} : a;
  const access = (a: Access): Access => a.on ? {...a, on: move(a.on)} : a;
  return {...plan, nodes: [{...first, ...back}, ...rest], levels: plan.levels.map(k => k.t ? move(k) : k),
    ...plan.strokes && {strokes: plan.strokes.map(k => k.kind === "along" ? {...k, from: move(k.from), to: move(k.to)} : {...k, spots: k.spots.map(move)})},
    ...pit && {pit: {...pit, ...pit.place && {place: move(pit.place)}, entry: access(pit.entry), exit: access(pit.exit)}}};
}

/** Lead a route back to its start. The start line stays where the route shows it, also where it made room for its grid. Pure. */
export function closeCircuit(plan: Layout): Layout {
  const {line} = plan.grid ?? {}, road = trace(plan), own = line === undefined ? null : stationOf(plan, road, {node: line, t: 0}), at = road.length ? lineAt(plan, road) : 0;
  if (own === null || at-own < 1) return setClosed(plan, true);
  const {i, t} = sectionAt(road, at);
  return setClosed(setLine(plan, i, t) ?? plan, true);
}

/** Change what one end of the lane is made of. Pure. */
const withEnd = (plan: Layout, name: PitEnd, access: Access): Layout => ({...plan, pit: {...pitOf(plan)!, [name]: access}});
const endOf = (part: PitPart) => part.split("/") as [PitEnd, string | undefined];

const loose = (access: Access): Access => { const rest = {...access}; delete rest.on; delete rest.at; return rest; };
/** The place on the road that an end holds on to, or null further than `reach` metres beside it. Pure. */
function holdAt(plan: Layout, road: Route, p: Vec, reach: number): Anchor | null {
  const near = besideRoad(road, p, plan.closed);
  return near && !plan.nodes[near.i].gap && near.off <= crossSection(plan, near.i, near.t).width/2+reach ? {node: plan.nodes[near.i].id, t: near.t} : null;
}

/** Drag a part of the pits to a place. An end close to the road holds on to it. Pure. */
export function movePit(plan: Layout, road: Route, part: PitPart, p: Vec, reach: number, shape?: PitShape | null): Layout {
  const pit = pitOf(plan), to = {x: p.x, y: p.y};
  if (!pit) return plan;
  if (part === "boxes") {
    const near = besideRoad(road, p, plan.closed);
    return near ? {...plan, pit: {...pit, place: {node: plan.nodes[near.i].id, t: near.t}, side: near.off > 1 ? near.side : pit.side}} : plan;
  }
  const [name, index] = endOf(part);
  if (index !== undefined) return shape ? editWay(plan, shape, name, way => movePoint(way, +index+2, to)) : plan;
  const on = holdAt(plan, road, p, reach);
  return withEnd(plan, name, {...loose(pit[name]), ...on ? {on} : {at: to}});
}

/** Draw on from a loose end, as a click draws on from the end of the road. On the road the way is finished. Pure. */
export function drawPit(plan: Layout, road: Route, name: PitEnd, p: Vec, reach: number): Layout {
  const access = pitOf(plan)![name], {at, via = [], curves, structures} = access, on = holdAt(plan, road, p, reach), rest = loose(access);
  const append = <T,>(list: T[], value: T) => name === "entry" ? [value, ...list] : [...list, value];
  // The end that a new track begins with is only a suggestion. One that was set becomes a point of the way.
  const longer = at ? {...rest, via: append(via, at), ...curves && {curves: append(curves, auto)}, ...structures && {structures: append<Structure | null>(structures, null)}} : rest;
  return withEnd(plan, name, {...longer, ...on ? {on} : {at: {x: p.x, y: p.y}}});
}

/** Bend a piece of the way, as a drag bends the road. An end that keeps its direction leaves more of the bend to the rest, so the pull is
 * repeated until the curve reaches the pointer or gets no closer. Pure. */
export function bendWay(plan: Layout, shape: PitShape, name: PitEnd, piece: number, t: number, delta: Vec, linked: boolean) {
  const on = !!pitOf(plan)![name].on, held: [boolean, boolean] = name === "entry" ? [on, true] : [true, on];
  return editWay(plan, shape, name, way => {
    const place = (value: Layout) => point(trace(value).sections[piece+1], t), target = plus(place(way), delta);
    let best = way, off = norm(delta), more = delta;
    for (let k=0; k<8 && off>.1; k++) {
      const next = hold(pull(way, piece+1, t, more, linked), held), left = minus(target, place(next));
      if (norm(left) >= off) break;
      best = next; off = norm(left); more = plus(more, left);
    }
    return best;
  });
}

/** Add a point to the way without changing its course. Pure. */
export const addVia = (plan: Layout, shape: PitShape, name: PitEnd, piece: number, t: number) =>
  (pitOf(plan)![name].via?.length ?? 0) >= MAX_VIA ? plan : editWay(plan, shape, name, way => split(way, piece+1, t));

/** Take a point out of the way. Pure. */
export function dropVia(plan: Layout, shape: PitShape, part: PitPart): Layout {
  const [name, index] = endOf(part);
  return index === undefined ? plan : editWay(plan, shape, name, way => remove(way, +index+2));
}

/** The piece of a way at a place and how far along it that is. Pure. */
export function onWay(shape: PitShape, name: PitEnd, piece: number, p: Vec) {
  return nearest(trace(shape.plans[name]).sections[piece+1], p);
}

/** Keep the pits at their place in the world after the road got other sections. Turned round, they are entered from the other end. An end
 * whose road is gone becomes loose where it was. Pure. */
export function reanchorPit(before: Layout, after: Layout): Layout {
  const pit = pitOf(after), line = after.grid?.line, lost = line !== undefined && !after.nodes.some(p => p.id === line);
  const plan = lost ? {...after, grid: {...after.grid!, line: undefined}} : after;
  if (!pit || pit !== before.pit || after.nodes === before.nodes && after.closed === before.closed) return plan;
  const {stays, move, place, road, old} = tracker(before, after), boxes = old.length ? boxesOf(before, old, pit) : null;
  if (!boxes) return plan;
  // Boxes beside the line have no anchor of their own. The road there still tells which way it runs now.
  const middle = pit.place ?? anchorAt(before, old, boxes.centre);
  const anchors = [middle, pit.entry.on, pit.exit.on].flatMap(a => a ?? []);
  if (anchors.every(stays)) return plan;
  const at = stays(middle) ? {anchor: middle, back: false} : move(middle);
  if (!at || !road.length) { const bare = {...plan}; delete bare.pit; return bare; }
  const access = (old: Access): Access => {
    const via = at.back ? {...old.via && {via: [...old.via].reverse()}, ...old.curves && {curves: old.curves.map(reversed).reverse()},
      ...old.structures && {structures: [...old.structures].reverse()}} : {...old.via && {via: old.via}, ...old.curves && {curves: old.curves}, ...old.structures && {structures: old.structures}};
    if (!old.on) return {...old, ...via};
    if (stays(old.on)) return {...old, ...via};
    const p = place(old.on), moved = move(old.on);
    const gone = !p || !moved || norm(minus(p, moved.at)) > 5;
    return gone ? {...p && {at: p}, ...via} : {on: moved.anchor, ...via};
  };
  const [entry, exit] = [access(pit.entry), access(pit.exit)];
  return {...plan, pit: {...pit, ...pit.place && {place: at.anchor}, ...at.back ? {side: pit.side === "left" ? "right" : "left", entry: exit, exit: entry} : {entry, exit}}};
}

const within = (v: number, [low, high]: readonly [number, number]) => Number.isFinite(v) && v >= low && v <= high;
/** Pure. */
export const validGrid = (grid: Grid, ids: Set<number>) =>
  !!grid && Number.isInteger(grid.slots) && within(grid.slots, SLOTS) && within(grid.gap, GAP) && (grid.columns === undefined || Number.isInteger(grid.columns) && within(grid.columns, COLUMNS)) && (grid.line === undefined || ids.has(grid.line));
/** Pure. */
export function validPit(pit: Layout["pit"], ids: Set<number>, shape: (curve: Curve) => boolean) {
  if (pit === "none") return true;
  const anchor = (a: Anchor) => !!a && ids.has(a.node) && within(a.t, [0, 1]);
  const vec = (p: Vec) => !!p && within(p.x, [-1e7, 1e7]) && within(p.y, [-1e7, 1e7]);
  const access = (a: Access) => !!a && typeof a === "object" && (a.on === undefined || anchor(a.on)) && (a.at === undefined || vec(a.at)) &&
    (a.via === undefined || Array.isArray(a.via) && a.via.length <= MAX_VIA && a.via.every(vec)) &&
    (a.curves === undefined || Array.isArray(a.curves) && a.curves.length === (a.via?.length ?? 0)+1 && a.curves.every(c => shape(c) && c.kind !== "band" && c.kind !== "corner")) &&
    (a.structures === undefined || Array.isArray(a.structures) && a.structures.length === (a.via?.length ?? 0)+1 && a.structures.every(k => k === null || STRUCTURES.includes(k)));
  return !!pit && (pit.side === "left" || pit.side === "right") && (pit.count === undefined || Number.isInteger(pit.count) && within(pit.count, BOXES)) && (pit.place === undefined || anchor(pit.place)) && access(pit.entry) && access(pit.exit);
}
