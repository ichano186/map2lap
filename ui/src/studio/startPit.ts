import {APRON, CORNER, gridSlots, BAY} from "./designCourse";
import {LANE, LANE_WIDTH, ramp, untilt, wayRows, type Key, type Level, type Piece, type PitGround, type PitWay} from "./pitWays";
import {anchorAt, besideRoad, stationOf, tracker, type Anchor} from "./brush/strokes";
import {settle} from "./arcs";
import {pull} from "./bends";
import {CLEARS, COVER, DECK, HEADROOM, ROOF} from "./bridges";
import {angle, clamp, curveAt, distance, dot, minus, mul, nearest, norm, plus, point, right, sectionAt, unit, type Curve, type Route, type Vec} from "./curves";
import {cut} from "./cut";
import type {Side} from "./edges";
import {add, crossSection, isLap, movePoint, remove, reverseWay, setClosed, setStart, split, STRUCTURES, trace, type Deck, type Layout, type Structure, type TrackShape} from "./layout";
import {profile, type Elevation} from "./profile";
import {CLEAR, type GridGuide} from "./road";
import {BEHIND,columnsOf,lengthOf,stepOf,placeGrid,spotBox,validPlaces,type GridPlaces} from "./grid";

/** Starting places: how many, metres from one row to the next, how many side by side, and on a route the point with the start line. A lap has
 * its line at its first point. laid: the route begins with a start area, which is as long as the grid and the boxes need and ends its grid at the line. */
export interface Grid {slots: number; gap: number; columns?: number; line?: number; laid?: true; places?: GridPlaces}
/** Where the pit lane leaves or joins the road. Without a place on the road its end is loose, at `at` or straight ahead of the boxes.
 * via: points of the way between the road and the boxes, in driving direction. curves and structures: of the pieces between them, automatic
 * and on the ground without. decks: what is set of their bridges and tunnels. */
export interface Access {on?: Anchor; at?: Vec; via?: Vec[]; curves?: Curve[]; structures?: (Structure | null)[]; decks?: (Deck | null)[]}
/** Without a number of boxes there is one for each starting place, and without a place they stand beside the start line. */
export interface PitLane {side: Side; count?: number; place?: Anchor; entry: Access; exit: Access}
export type PitEnd = "entry" | "exit";
/** What of the pits can be dragged: the row of boxes, an end, or a point between. */
export type PitPart = "boxes" | PitEnd | `${PitEnd}/${number}`;

export const SLOTS = [1, 32] as const, GAP = [6, 40] as const, COLUMNS = [1, 4] as const, BOXES = [1, 32] as const, MAX_VIA = 32;
export const GRID: Grid = {slots: 20, gap: 16};
/** A car and some air beside it, in metres. */
const ABREAST = 2.6;
export {columnsOf} from "./grid";
/** The middle of the cars in their boxes in metres from the edge of the road. The Song pit has its line between them and the lane at 9.75 m. */
export const BOX = 12;
/** A loose end lies this far ahead of the boxes. */
const LOOSE = 30;
/** The lane moves about ten metres sideways between the road and the boxes. On less road than this in metres it would turn by more than 45 degrees. */
const SWERVE = 20;
/** Garages stand side by side. In a tighter bend than this radius in metres gaps open between them, so the automatic pits avoid it as well. */
const STRAIGHT = 220;
/** A grid that turns by more than this in degrees no longer looks along the road ahead. */
const TURN = 25;
/** Metres between two looks at the road along the pit lane, and how far beside the road its shoulders make room for the lane. */
const STEP = 1.5, ROOM = 20;
/** Steeper ramps than this in percent are reported while no grade is locked, as for the bridges of the road. */
const STEEP = 12;

/** The pits that the author has placed. Pure. */
export const pitOf = ({pit}: Pick<Layout, "pit">) => pit === "none" ? undefined : pit;

export interface P3 extends Vec {h: number}
/** A bridge or a tunnel of the pit lane where it crosses the road, with the values that it has now. pieces: of the way that it lies on.
 * apart: metres between both surfaces. */
export interface PitDeck extends Required<Deck> {end: PitEnd; pieces: number[]; structure: Structure; apart: number}
export type StartProblem = {kind: "grid" | "entry" | "exit" | "order" | "boxes" | "room"; section: number; t: number; text: string};
/** The lane in driving direction, its edges, the boxes, and every point that can be dragged. */
export interface PitShape {
  left: P3[]; right: P3[]; boxes: P3[][]; row: P3[];
  ends: Record<PitEnd, {p: P3; on: boolean; needed: boolean}>;
  ways: Record<PitEnd, P3[][]>; // a line for each piece
  plans: Record<PitEnd, Layout>;
  pieces: {end: PitEnd; piece: number; structure?: Structure; left: P3[]; right: P3[]}[];
  via: {part: PitPart; p: P3}[];
  decks: PitDeck[];
  ground: PitGround | null;
  stations: number[];
}
/** ground: what of the pits is paved, null while they do not fit there. stations: places where the road needs a row of its own for that. */
export interface StartShape {line: number; across: [P3, P3]; slots: P3[][]; pit: PitShape | null; problems: StartProblem[]; ground: PitGround | null; stations: number[]; grid: GridGuide}

/** The grid of a layout, or the one it gets by itself. Pure. */
export const gridOf = (plan: Pick<Layout, "grid" | "closed" | "nodes">, road: Route): Grid =>
  plan.grid ?? {slots: gridSlots(road.length, isLap(plan as TrackShape)), gap: GRID.gap};

/** Metres that a route needs behind its line, for the grid and for the boxes beside the line. Pure. */
function roomOf(plan: Layout, road: Route) {
  const grid = gridOf(plan, road), pit = pitOf(plan);
  return Math.max(lengthOf(grid), pit && !pit.place ? (pit.count ?? grid.slots)*BAY/2 : 0);
}

/** Distance of the start line from the first point. A route keeps the room for its grid behind the line. Pure. */
export function lineAt(plan: Layout, road: Route) {
  if (plan.grid?.places) return Math.min(road.length,plan.grid.places.start.at);
  if (isLap(plan)) return 0;
  const grid = gridOf(plan, road), {line} = grid, at = line === undefined ? null : stationOf(plan, road, {node: line, t: 0});
  return Math.min(road.length, grid.laid ? roomOf(plan, road) : Math.max(at ?? 0, lengthOf(grid)));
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
export function framesOf(plan: TrackShape, road: Route, elevation?: Elevation) {
  const lap = isLap(plan), {length} = road;
  return (wanted: number) => {
    const s = lap ? (wanted%length+length)%length : clamp(wanted, 0, length), {i, t, position} = sectionAt(road, s);
    const {direction, radius} = curveAt(road.sections[i], t), {width, bank} = crossSection(plan, i, t), half = width/2;
    const {height: h, grade} = elevation?.at(s) ?? {height: 0, grade: 0}, slope = Math.tan(bank*Math.PI/180);
    const middle = plus(position, mul(direction, lap ? 0 : wanted-s));
    /** A place this far to the right of the centre line and ahead along the road, on its banked surface or in the same plane beside it. */
    const at = (out: number, along = 0): P3 => ({...plus(middle, plus(mul(right(direction), out), mul(direction, along))), h: h-out*slope+along*grade});
    return {i, t, s, half, direction, radius, slope, grade, at};
  };
}

const sign = (side: Side) => side === "right" ? 1 : -1;
const box = (f: Frame, out: number, wide: number, long: number) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => f.at(out+a*wide/2, b*long/2));

const straight: Curve = {kind: "line"}, auto: Curve = {kind: "auto"};
/** The way between the road and the boxes as a small road of its own, so that every tool of the road works on it. A short straight at each
 * end holds the direction in which it leaves the road and passes the boxes. Points and curves of the way begin behind the first one. Pure. */
function wayPlan({via = [], curves, structures, decks}: Access, from: Vec, to: Vec, [leave, arrive]: [Vec, Vec], held: [boolean, boolean]): Layout {
  const own = [from, ...via].map((p, i) => ({x: p.x, y: p.y, curve: curves?.[i] ?? auto, ...structures?.[i] && {structure: structures[i]}, ...decks?.[i] && {deck: decks[i]}}));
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
  const via = nodes.slice(2, -2).map(({x, y}) => ({x, y})), curves = nodes.slice(1, -2).map(p => p.curve), structures = nodes.slice(1, -2).map(p => p.structure ?? null), decks = nodes.slice(1, -2).map(p => p.structure && p.deck || null);
  return {...on && {on}, ...at && {at}, ...via.length && {via}, ...curves.some(c => c.kind !== "auto") && {curves}, ...structures.some(k => k) && {structures}, ...decks.some(k => k) && {decks}};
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
  const arranged=grid.places && placeGrid(grid.places,line,road.length,frame);
  const places = Array.from({length: slots}, (_, k) => {
    if (arranged) return spotBox(arranged.cars[k],frame,2,4.6);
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
  return {line, across: [front.at(-front.half), front.at(front.half)], slots: places, pit, problems, grid: {slots, first: BEHIND, step: stepOf(grid), columns: columnsOf(grid), ...arranged && {places:arranged}}, ground: pit?.ground ?? null, stations: pit?.stations ?? []};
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
    const p = access.at ? {...access.at, h: edge.at(k*edge.half).h} : edge.at(k*(edge.half+LANE), ahead*LOOSE);
    // A loose end points along its own way.
    const beside = name === "entry" ? access.via?.[0] ?? row[0] : access.via?.at(-1) ?? row.at(-1)!;
    return {s, on: false, p, direction: access.at ? unit(mul(minus(beside, p), -ahead)) : edge.direction, access};
  };
  const entry = end("entry"), exit = end("exit");
  const inner = {entry: row[0], exit: row.at(-1)!}, first = frames[0].direction, last = frames.at(-1)!.direction;
  const plans = {entry: wayPlan(pit.entry, entry.p, inner.entry, [entry.direction, first], [entry.on, true]),
    exit: wayPlan(pit.exit, inner.exit, exit.p, [last, exit.direction], [true, exit.on])};
  const stations = [from-CORNER, from, to, to+CORNER, ...frames.map(f => f.s)], built: PitWay[] = [], decks: PitDeck[] = [];
  const way = (name: PitEnd) => {
    const own = trace(plans[name]).sections.slice(1, -1), begin = own[0].s, {on} = {entry, exit}[name], pieces: Piece[] = plans[name].nodes.slice(1, own.length+1);
    const boxes = name === "entry" ? frames[0] : frames.at(-1)!, yard = {h: inner[name].h, rise: boxes.slope*LANE_WIDTH/2, grade: boxes.grade};
    const open = {h: {entry, exit}[name].p.h, rise: 0, grade: 0};
    const {at, beside, decks: found} = wayHeights(plan, road, frame, own, pieces, name === "entry" ? [open, yard] : [yard, open], [name === "entry" && on, name === "exit" && on],
      (place, text) => report("room", place, text));
    stations.push(...beside);
    decks.push(...found.map(d => ({...d, end: name})));
    // Nobody drives into the pits of a route, and a loose end leads nowhere yet.
    if (on) {
      const made = wayRows({sections: own}, pieces, at);
      built.push({...made, origin: name === "exit" ? -size/2 : made.rows.at(-1)!.s+size/2});
    }
    return own.map(g => g.samples.map((p): P3 => ({x: p.x, y: p.y, h: at(p.s-begin).h})));
  };
  const ways = {entry: way("entry"), exit: way("exit")}, line = (name: PitEnd) => ways[name].flatMap((g, j) => j ? g.slice(1) : g);
  const lane = [...line("entry"), ...row.slice(1, -1), ...line("exit")];
  const edge = (points: P3[], out: number) => points.map((p, j) => ({...plus(p, mul(right(unit(minus(points[Math.min(j+1, points.length-1)], points[Math.max(j-1, 0)]))), out)), h: p.h}));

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
  const outside = !lap && (from < 0 || to > road.length);
  if (outside) report("boxes", middle, "The boxes reach beyond the end of the road.");
  else if (frames.some(f => f.radius < STRAIGHT)) report("boxes", middle, "The boxes stand in a bend. Use fewer or move them to a straight.");
  const hit = crowded(plan, road, frames, k);
  if (hit) report("room", hit, "The boxes stand too close to another part of the road.");

  const via = (["entry", "exit"] as const).flatMap(name => ways[name].slice(1).map(([p], j) => ({part: `${name}/${j}` as PitPart, p})));
  return {left: edge(lane, -LANE_WIDTH/2), right: edge(lane, LANE_WIDTH/2), row, boxes: Array.from({length: count}, (_, j) => {
    const f = frame(from+(j+.5)*BAY);
    return box(f, k*(f.half+BOX), 4, Math.min(7, BAY-1));
  }), ways, plans, pieces: (["entry", "exit"] as const).flatMap(end => ways[end].map((points, piece) =>
    ({end, piece, structure: plans[end].nodes[piece+1].structure, left: edge(points, -LANE_WIDTH/2), right: edge(points, LANE_WIDTH/2)}))), via, decks, ends: {entry: {p: entry.p, on: entry.on, needed: lap}, exit: {p: exit.p, on: exit.on, needed: true}},
    ground: outside || hit ? null : {yard: {centre, start: from, end: to, slots: count, side: pit.side, square: true, ...lap && {round: road.length}}, ways: built, open: exit.on && (entry.on || !lap)},
    stations: outside || hit ? [] : lap ? stations.map(s => (s%road.length+road.length)%road.length) : stations};
}

/** The road under a place of the lane, or null beside it. A road that is on a bridge or in a tunnel itself passes over or under. Pure. */
function onRoad(plan: Layout, road: Route, p: Vec, near = besideRoad(road, p, plan.closed)!) {
  const {structure, gap} = plan.nodes[near.i];
  return !structure && !gap && near.off < crossSection(plan, near.i, near.t).width/2+LANE_WIDTH/2-.3 ? near : null;
}

/** The first place where another part of the road leaves the boxes and their garages too little room. Pure. */
function crowded(plan: Layout, road: Route, frames: Frame[], side: number) {
  for (const f of frames) for (const out of [LANE, APRON/2, APRON]) {
    const near = besideRoad(road, f.at(side*(f.half+out)), plan.closed)!;
    if (!plan.nodes[near.i].gap && near.off-crossSection(plan, near.i, near.t).width/2 < out*.8) return near;
  }
  return null;
}

/** Heights and tilt of a way along its length, and the stations of the road that runs close beside it. Where the lane still lies on the road it has the road's own
 * surface. Beside the boxes it has that of their ground. A piece on a bridge or in a tunnel is as high or as deep as the road that it
 * crosses needs, with even ramps on both sides. ends: height, tilt and grade at both ends. joins: whether it begins or ends on the road. Pure. */
function wayHeights(plan: Layout, road: Route, frame: (s: number) => Frame, sections: Route["sections"], pieces: Piece[],
  ends: [Omit<Key & Level, "s">, Omit<Key & Level, "s">], joins: [boolean, boolean], report: (at: {i: number; t: number}, text: string) => void) {
  const begin = sections[0].s, all = sections.flatMap((g, k) => {
    const n = Math.max(1, Math.ceil(g.length/STEP)), route = {sections, length: 0};
    return Array.from({length: n+(k === sections.length-1 ? 1 : 0)}, (_, j) => {
      const s = g.s+g.length*j/n, {i, t, position: p} = j === n ? {i: k, t: 1, position: g.samples.at(-1)!} : sectionAt(route, s), beside = besideRoad(road, p, plan.closed)!;
      return {x: p.x, y: p.y, s: s-begin, direction: curveAt(sections[i], t).direction, k, structure: pieces[k].structure, beside, near: onRoad(plan, road, p, beside)};
    });
  }), end = all.at(-1)!.s;
  let a = 0, b = all.length;
  if (joins[0]) while (a < b && all[a].near) a++;
  if (joins[1]) while (b > a && all[b-1].near) b--;
  /** The surface of the road under the lane or beside it. */
  const level = ({x, y, s, direction, beside}: typeof all[number]): Level => {
    const [l, r] = [-1, 1].map(way => {
      const p = plus({x, y}, mul(right(direction), way*LANE_WIDTH/2)), near = besideRoad(road, p, plan.closed, beside.s) ?? beside;
      return frame(near.s).at(near.off*sign(near.side)).h;
    });
    return {s, h: (l+r)/2, rise: (l-r)/2};
  };
  const first = all.slice(0, a).map(level), last = all.slice(b).map(level);
  const grade = (p?: Level, q?: Level) => p && q && q.s > p.s ? clamp((q.h-p.h)/(q.s-p.s), -.3, .3) : 0;
  const found: {pieces: number[]; structure: Structure; clear: number; slope: number; set?: number; key: Key; next: Key; apart: number}[] = [];
  const from = first.at(-1) ?? {...ends[0], s: 0}, to = last[0] ?? {...ends[1], s: end};
  const keys: Key[] = [{...from, grade: first.length ? grade(first.at(-2), first.at(-1)) : ends[0].grade}];
  for (let i = a; i < b; i++) {
    if (!all[i].near) continue;
    let j = i;
    while (j+1 < b && all[j+1].near) j++;
    const run = all.slice(i, j+1), structure = run.find(p => p.structure)?.structure;
    if (!structure) report(all[i].near!, "The pit lane runs over the road. Click that piece and choose Bridge or Tunnel on the right.");
    else {
      const heights = run.map(p => frame(p.near!.s).at(0).h), {i: k, t} = run[run.length>>1].near!, {width, bank} = crossSection(plan, k, t);
      // What the tilt of the road takes away from the room between both.
      const tilt = Math.abs(Math.tan(bank*Math.PI/180))*width/2;
      const under = [...new Set(run.flatMap(p => p.structure ? [p.k] : []))], set = under.map(p => pieces[p].deck).find(Boolean) ?? {};
      const bridge = structure === "bridge", clear = set.clear ?? (bridge ? HEADROOM : CLEAR), slope = set.slope ?? 0, climb = slope/100*(all[j].s-all[i].s);
      const h = bridge ? Math.max(...heights)+tilt+DECK+clear : Math.min(...heights)-tilt-clear-ROOF-COVER;
      // Tilted it keeps that room at the end that is closer to the road.
      const a = h+(bridge ? Math.max(0, -climb) : -Math.max(0, climb)), key: Key = {s: all[i].s, h: a, grade: slope/100}, next: Key = {s: all[j].s, h: a+climb, grade: slope/100};
      keys.push(key, next);
      found.push({pieces: under, structure, clear, slope, set: set.ramps, key, next, apart: Math.min(...run.map((_, n) => Math.abs(a+climb*n/(run.length-1 || 1)-heights[n])))});
    }
    i = j;
  }
  keys.push({...to, grade: last.length ? grade(last[0], last[1]) : ends[1].grade});
  const natural = ramp(keys[0], keys.at(-1)!);
  for (const {set, key, next} of found) if (set) for (const [k, way] of [[key, -1], [next, 1]] as const) {
    const i = keys.indexOf(k), other = keys[i+way], foot = steeper(k, other, set/100, natural);
    if (foot) keys.splice(way < 0 ? i : i+1, 0, foot);
  }
  const slopeOf = (k: Key, way: -1 | 1) => { const other = keys[keys.indexOf(k)+way]; return way < 0 ? steepest(other, k) : steepest(k, other); };
  const decks = found.map(({pieces, structure, clear, slope, apart, key, next}) => ({pieces, structure, clear, slope, apart, ramps: 100*Math.max(slopeOf(key, -1), slopeOf(next, 1))}));
  const ramps = keys.slice(1).map((k, i) => ramp(keys[i], k)), tilt = untilt(from, to);
  const free = (s: number) => ramps[Math.max(0, keys.findIndex(k => k.s >= s)-1)](s);
  const at = (s: number) => {
    const list = s < from.s ? first : s > to.s ? last : null;
    if (!list?.length) return {h: free(clamp(s, from.s, to.s)), rise: tilt(s)};
    const k = list.findIndex(p => p.s >= s), j = k < 0 ? list.length : Math.max(1, k), p = list[j-1], q = list[j] ?? p, u = clamp((s-p.s)/(q.s-p.s || 1), 0, 1);
    return {h: p.h+(q.h-p.h)*u, rise: p.rise+(q.rise-p.rise)*u};
  };
  const crossed = all.slice(a, b).find(p => p.near && p.structure);
  if (crossed) {
    const steep = 100*all.slice(Math.max(1, a), b).reduce((most, p, i, list) => i ? Math.max(most, Math.abs(free(p.s)-free(list[i-1].s))/(p.s-list[i-1].s)) : 0, 0);
    // Steeper ramps that the author has set are no problem.
    if (steep > Math.max(plan.maxGrade ?? STEEP, ...found.map(d => Math.max(d.set ?? 0, Math.abs(d.slope))+.5))) report(crossed.near!, `The ramps of the pit lane are ${Math.round(steep)}% steep. Draw it longer.`);
  }
  // The road needs rows where the lane is close, so its shoulders can make room for it.
  const beside = all.filter(({beside: {i, t, off}}) => !plan.nodes[i].gap && off < crossSection(plan, i, t).width/2+ROOM).map(p => Math.round(p.beside.s/3)*3);
  return {at, decks, beside: [...new Set(beside)]};
}

/** Steepest grade between two heights of the lane. Pure. */
function steepest(a: Key, b: Key) {
  const at = ramp(a, b), n = 40, step = (b.s-a.s)/n;
  return step > 0 ? Math.max(...Array.from({length: n}, (_, i) => Math.abs(at(a.s+(i+1)*step)-at(a.s+i*step))/step)) : 0;
}
/** The foot of a ramp up to a bridge or down to a tunnel that is this steep, instead of one over all the way to the next fixed height. The lane lies
 * at its natural height until there. Null where even all the way is no gentler. Pure. */
function steeper(top: Key, other: Key, grade: number, natural: (s: number) => number): Key | null {
  const way = Math.sign(other.s-top.s), room = Math.abs(other.s-top.s);
  const foot = (length: number): Key => { const s = top.s+way*length; return {s, h: natural(s), grade: natural(s+.5)-natural(s-.5)}; };
  const steep = (length: number) => { const k = foot(length); return way < 0 ? steepest(k, top) : steepest(top, k); };
  let low = 1, high = room-1;
  if (high <= low || steep(high) >= grade) return null;
  for (let i = 0; i < 24; i++) { const m = (low+high)/2; if (steep(m) > grade) low = m; else high = m; }
  return foot(high);
}

/** Pits that go along with the grid. Pure. */
export const newPit = (side: Side): PitLane => ({side, entry: {}, exit: {}});

/** Metres between the boxes and an end that is put on the road by itself, the best first. A long way leaves the road gently. */
const JOINS = [2*LOOSE, 45, LOOSE, SWERVE+1];
/** Metres of level, straight road that the pits beside the line and the grid need behind it and ahead of it, with a little to spare. Pure. */
export function startRoom(grid: Grid) {
  const reach = grid.slots*BAY/2+JOINS[0];
  return {behind: Math.max(lengthOf(grid), reach)+5, ahead: reach+5};
}
/** Give a road that is there pits beside its start line, with their ends on the road. Nobody comes back to the pits of a route, so only a lap
 * gets a way in. An end that finds no free place stays loose. Pure. */
export function joinedPit(plan: Layout, side: Side): Layout {
  const road = trace(plan), elevation = profile(plan, road), lap = isLap(plan), {length} = road, bare: Layout = {...plan, pit: newPit(side)};
  const own = length ? boxesOf(bare, road, newPit(side)) : null;
  if (!own) return bare;
  return (lap ? ["entry", "exit"] as const : ["exit"] as const).reduce((value: Layout, name) => {
    for (const off of JOINS) {
      const s = own.centre+(name === "entry" ? -1 : 1)*(own.count*BAY/2+off);
      if (lap ? own.count*BAY+2*off > length : s < 0 || s > length) continue;
      const {i, t} = sectionAt(road, lap ? (s%length+length)%length : s);
      if (plan.nodes[i].gap) continue;
      const next = withEnd(value, name, {on: {node: plan.nodes[i].id, t}});
      if (!startShape(next, road, elevation)!.problems.some(p => p.kind === "order" || p.kind === "room")) return next;
    }
    return value;
  }, bare);
}

/** Metres of road that a start area has ahead of its line: past the boxes, and on to where their exit can join. Pure. */
function aheadOf({pit, grid}: Layout) {
  const own = pitOf({pit});
  return (own && !own.place ? (own.count ?? grid!.slots)*BAY/2 : 0)+2*LOOSE;
}

/** The start area of a new track with its line at a place: a straight with the grid behind the line and the pits beside it. It points to the
 * right. A layout that has a first point already begins there and points at the place. Null on a road that is there. Pure. */
export function layStart(plan: Layout, p: Vec): Layout | null {
  if (plan.nodes.length > 1) return null;
  const [a] = plan.nodes, far = a ? distance(a, p) : 0, direction = far < 1 ? {x: 1, y: 0} : unit(minus(p, a));
  const start: Layout = {...plan, grid: {...plan.grid ?? GRID, line: undefined, laid: true}, pit: plan.pit ?? newPit("right")}, room = roomOf(start, trace(start));
  const from = a ?? minus(p, mul(direction, room)), end = plus(from, mul(direction, Math.max(far, room+aheadOf(start)))), drawn = add(start, a ? [end] : [from, end]);
  return {...drawn, nodes: drawn.nodes.map((node, i) => i ? node : {...node, curve: straight})};
}

/** Reposition the cars, independently of timing and solo starts. A change to the count alone
 * leaves existing places untouched. New rows use the ordinary Studio spacing. Pure. */
function resizedGrid(previous:Grid,grid:Grid):Grid {
  const places=grid.places!, step=stepOf(grid),columns=columnsOf(grid);
  const keep=step===stepOf(previous) && columns===columnsOf(previous);
  const cars=Array.from({length:grid.slots},(_,i)=>{
    if (keep && places.cars[i]) return places.cars[i];
    // Match the car centre and 15 cm spawn clearance in export/markers.
    const back=keep && i ? places.cars.at(-1)!.back+step*(i-places.cars.length+1) : BEHIND+i*step;
    return {back,offset:(i%columns+.5)/columns-.5,along:0,lift:.15,turn:0};
  });
  const prints=places.prints?.filter(p=>typeof p.owner!=="number" || p.owner<grid.slots);
  if (prints && places.cars.length<grid.slots) {
    const bracket=prints.filter(p=>p.owner===places.cars.length-1);
    for (let i=places.cars.length;i<grid.slots;i++) for (const print of bracket) prints.push({...print,owner:i});
  }
  return {...grid,places:{...places,cars,prints}};
}

/** Change the grid or the pits of a layout and give them the road they need. A start area grows and shrinks with them: its line and the road that
 * was drawn on from it stay. Pure. */
export function fitStart(before: Layout, after: Layout): Layout {
  const {grid}=after;
  if (grid?.places && before.grid && (grid.slots!==before.grid.slots || grid.gap!==before.grid.gap || columnsOf(grid)!==columnsOf(before.grid)))
    after={...after,grid:resizedGrid(before.grid,grid)};
  const plan = after.closed ? growLap(before, after) : growRoute(before, after);
  return (["entry", "exit"] as const).reduce((value, name) => followBoxes(before, value, name), plan);
}

/** How far an end on the road is from the line, against the driving direction for the entry, and half the length of the boxes. Null for a
 * loose end and beside boxes that were put somewhere. Pure. */
function endRoom(plan: Layout, name: PitEnd) {
  const pit = pitOf(plan), on = pit?.[name].on, road = trace(plan), s = on && road.length ? stationOf(plan, road, on) : null;
  if (!pit || pit.place || s === null || s === undefined) return null;
  const {length} = road, off = (s-lineAt(plan, road))*(name === "entry" ? -1 : 1);
  return {road, off: isLap(plan) ? (off%length+length)%length : off, half: (pit.count ?? gridOf(plan, road).slots)*BAY/2};
}
/** The distance from the line that an end needs so that more boxes do not reach it: as far from the boxes as before. Null where it has room. Pure. */
function wantedRoom(before: Layout, after: Layout, name: PitEnd) {
  const old = endRoom(before, name), now = endRoom(after, name);
  return old && now && now.off < now.half+SWERVE ? now.half+Math.max(SWERVE+1, old.off-old.half) : null;
}
/** Move an end that the boxes have come too close to further away from them, with the points of its way. Pure. */
function followBoxes(before: Layout, plan: Layout, name: PitEnd): Layout {
  const wanted = wantedRoom(before, plan, name), now = endRoom(plan, name);
  if (wanted === null || !now) return plan;
  const {road, off} = now, way = name === "entry" ? -1 : 1, line = lineAt(plan, road), s = line+way*wanted, {length} = road, lap = isLap(plan);
  // Without that much road the end stays, and the plan says that it is too close.
  if (lap ? wanted > length/2 : s < 0 || s > length) return plan;
  const {i, t} = sectionAt(road, lap ? (s%length+length)%length : s), access = pitOf(plan)![name], shift = mul(framesOf(plan, road)(line).direction, way*(wanted-off));
  return withEnd(plan, name, {...access, on: {node: plan.nodes[i].id, t}, ...access.via && {via: access.via.map(p => plus(p, shift))}});
}

function growRoute(before: Layout, after: Layout): Layout {
  if (!after.grid?.laid) return growStart(after);
  const old = trace(before), alone = after.nodes.length === 2, was = lineAt(before, old), untouched = Math.abs(old.length-was-(before.grid ? aheadOf(before) : 0)) < .01;
  const plan = lengthen(after, roomOf(after, old)-was), road = trace(plan), more = aheadOf(after)-(road.length-lineAt(plan, road));
  if (!alone || !road.length || !(untouched || more > 0)) return plan;
  const [first, last] = plan.nodes, {direction} = curveAt(road.sections[0], 1);
  return shifted({...plan, nodes: [first, {...last, ...plus(last, mul(direction, more))}]}, first.id, t => t*road.length/(road.length+more));
}

/** Road next to the line of a lap that turns by less than this in degrees is straight already. */
const LEVELLED = 1;
/** Make the straight of a lap longer on the sides where the grid or the boxes beside its line reach into a bend. The line stays. The bend there
 * moves away as a whole, and the road on the other side of the lap, which runs the other way, gets longer. Pure. */
function growLap(before: Layout, plan: Layout): Layout {
  const {grid} = plan, pit = pitOf(plan);
  if (!grid || !isLap(plan)) return plan;
  const half = pit && !pit.place ? (pit.count ?? grid.slots)*BAY/2 : 0;
  return ([-1, 1] as const).reduce((value: Layout, way) => {
    const road = trace(value), frame = framesOf(value, road), front = frame(0), turned = (s: number) => Math.abs(angle(frame(way*s).direction, front.direction));
    const places = way < 0 ? lengthOf(grid) : 0, name = way < 0 ? "entry" : "exit", wanted = wantedRoom(before, value, name) ?? 0;
    const bent = places > road.length || turned(places) > TURN || Array.from({length: Math.ceil(half/4)+1}, (_, k) => frame(way*Math.min(half, 4*k))).some(f => f.radius < STRAIGHT);
    let run = 0;
    while (run < Math.max(places, half, wanted)+LANE && turned(run+1) < LEVELLED) run++;
    // An end of the pits that was on the straight stays on it.
    const joins = wanted > run && endRoom(before, name)!.off <= run, need = Math.max(places, half, joins ? wanted+LANE : 0)+1;
    return (bent || joins) && run < need ? pushBend(value, road, way, run, need-run) : value;
  }, plan);
}

/** Move the bend behind (way -1) or ahead of the line of a lap this much further away. run: metres of straight road that are there. Pure. */
function pushBend(plan: Layout, road: Route, way: -1 | 1, run: number, more: number): Layout {
  const last = road.sections.length-1, k = way < 0 ? last : 0, {curve, gap} = plan.nodes[k], {length} = road.sections[k];
  if (gap || curve.kind === "band" || curve.kind === "corner") return plan;
  // The straight has a section of its own next to the line.
  const own = curve.kind === "line" || run > length-1 ? length : Math.min(length/2, Math.max(run, 2)), whole = own === length;
  const {i, t} = sectionAt(road, way < 0 ? road.length-own : own), cutUp = whole ? plan : reanchorPit(plan, split(plan, i, t));
  const at = way < 0 ? cutUp.nodes.length-1 : 0, end = way < 0 ? at : 1, line = cutUp.nodes[0], {direction} = curveAt(road.sections[way < 0 ? last : 0], way < 0 ? 1 : 0);
  const base = {...cutUp, nodes: cutUp.nodes.map((p, j) => ({...p, ...j === end && plus(line, mul(direction, way*own)), ...j === at && {curve: straight}}))};
  const {nodes} = base, delta = mul(direction, way*more);
  // The first section from the line on that leads back gets longer. Everything between moves.
  const back = nodes.flatMap((p, j) => {
    const q = nodes[j+1];
    return !q || !j || p.gap || p.curve.kind === "band" || p.curve.kind === "corner" ? [] : [{j, turn: dot(unit(minus(q, p)), direction)}];
  });
  if (way < 0) back.reverse();
  const stretch = back.find(s => s.turn < -.7) ?? back.reduce((a, b) => b.turn < a.turn ? b : a, {j: 0, turn: 0});
  if (stretch.turn > -.2) return plan;
  const moves = (j: number) => way < 0 ? j > stretch.j : j > 0 && j <= stretch.j;
  const moved: Layout = {...base, nodes: nodes.map((p, j) => moves(j) ? {...p, ...plus(p, delta), ...p.curve.kind === "corner" && {curve: {...p.curve, at: plus(p.curve.at, delta)}}} : p)};
  const pit = pitOf(moved);
  if (!pit) return moved;
  // What is on the straight itself keeps its place. An end on the bend takes the points of its way along.
  const {id} = nodes[at], kept = (a: Anchor): Anchor => a.node === id ? {...a, t: clamp((a.t*own+(way < 0 ? more : 0))/(own+more), 0, 1)} : a;
  const access = (a: Access): Access => {
    const j = a.on ? nodes.findIndex(p => p.id === a.on!.node) : -1;
    return {...a, ...a.on && {on: kept(a.on)}, ...a.via && j > 0 && j !== at && moves(j) && {via: a.via.map(p => plus(p, delta))}};
  };
  return {...moved, pit: {...pit, ...pit.place && {place: kept(pit.place)}, entry: access(pit.entry), exit: access(pit.exit)}};
}

/** Carry everything that is anchored to a section along when the section gets longer or shorter. Marks on the piece that went are gone. Pure. */
function shifted(plan: Layout, id: number, to: (t: number) => number): Layout {
  const pit = pitOf(plan), move = <A extends Anchor>(a: A): A => a.node === id ? {...a, t: clamp(to(a.t), 0, 1)} : a;
  const access = (a: Access): Access => a.on ? {...a, on: move(a.on)} : a;
  return {...plan, levels: plan.levels.filter(k => k.node !== id || !k.t || to(k.t) > 0 && to(k.t) < 1).map(k => k.t ? move(k) : k),
    ...plan.strokes && {strokes: plan.strokes.map(k => k.kind === "along" ? {...k, from: move(k.from), to: move(k.to)} : {...k, spots: k.spots.map(move)})},
    ...pit && {pit: {...pit, ...pit.place && {place: move(pit.place)}, entry: access(pit.entry), exit: access(pit.exit)}}};
}

/** Put the start line at a place on a road that is there already. A track without a grid and pits of its own gets them. Null in a gap. Pure. */
export function setLine(plan: Layout, i: number, t: number): Layout | null {
  if (!plan.nodes[i] || plan.nodes[i].gap) return null;
  const road = trace(plan), divided = cut(plan, i, t, road), base = divided ?? plan;
  // Beside a point no stub is cut off. The line goes to the point then.
  const index = divided ? i+1 : t < .5 ? i : (i+1)%plan.nodes.length, {id} = base.nodes[index];
  const next: Layout = {...setStart(base, index), grid: {...gridOf(plan, road), line: id, laid: undefined,places:undefined}};
  return {...next, pit: next.pit ?? newPit("right")};
}

/** Give a route enough road behind its start line for the grid and the boxes beside it. The line and all the road ahead stay. Pure. */
export function growStart(plan: Layout): Layout {
  const {line,places} = plan.grid ?? {}, road = trace(plan);
  if (plan.closed || !road.length) return plan;
  if (places) {
    // Extra road behind the grid changes station numbers, never the positions of the clocks.
    const next=lengthen(plan,Math.max(0,roomOf(plan,road)-places.start.at));
    if (next===plan) return plan;
    const length=trace(next).length,extra=length-road.length;
    const start={...places.start,at:places.start.at+extra};
    const splits=places.splits.map(split=>({...split,at:(split.at*road.length+extra)/length}));
    return {...next,grid:{...next.grid!,places:{...places,start,splits}}};
  }
  if (line === undefined) return plan;
  const s = stationOf(plan, road, {node: line, t: 0});
  return s === null ? plan : lengthen(plan, Math.max(0, roomOf(plan, road)-s));
}

/** Move the beginning of a route back along its direction, or ahead on a straight that is long enough. Pure. */
function lengthen(plan: Layout, more: number): Layout {
  const road = trace(plan), [first, ...rest] = plan.nodes;
  if (Math.abs(more) < .01 || !road.length) return plan;
  const {direction} = curveAt(road.sections[0], 0), back = minus(first, mul(direction, more)), {length} = road.sections[0];
  // A straight gets longer. Any other road gets a straight in front of it.
  if (first.curve.kind !== "line" || first.id === plan.grid?.line) {
    return more < 0 ? plan : {...plan, nextId: plan.nextId+1, nodes: [{...first, ...back, id: plan.nextId, curve: straight}, first, ...rest]};
  }
  return length+more < 1 ? plan : shifted({...plan, nodes: [{...first, ...back}, ...rest]}, first.id, t => (t*length+more)/(length+more));
}

/** Lead a route back to its start. The start line stays where the route shows it, also where it made room for its grid. Pure. */
export function closeCircuit(plan: Layout): Layout {
  const {line, laid} = plan.grid ?? {}, road = trace(plan), own = laid ? 0 : line === undefined ? null : stationOf(plan, road, {node: line, t: 0}), at = road.length ? lineAt(plan, road) : 0;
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
  const access = pitOf(plan)![name], {at, via = [], curves, structures, decks} = access, on = holdAt(plan, road, p, reach), rest = loose(access);
  const append = <T,>(list: T[], value: T) => name === "entry" ? [value, ...list] : [...list, value];
  // The end that a new track begins with is only a suggestion. One that was set becomes a point of the way.
  const longer = at ? {...rest, via: append(via, at), ...curves && {curves: append(curves, auto)}, ...structures && {structures: append<Structure | null>(structures, null)}, ...decks && {decks: append<Deck | null>(decks, null)}} : rest;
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

/** Take a piece out of the way. Between two points the next piece closes the gap. The outermost piece goes with its end, which steps back to the
 * point before it and is loose there. Pure. */
export function dropPiece(plan: Layout, shape: PitShape, name: PitEnd, piece: number): Layout {
  const access = pitOf(plan)![name], {via = [], curves, structures, decks} = access, entry = name === "entry";
  if (piece !== (entry ? 0 : via.length)) return dropVia(plan, shape, `${name}/${entry ? piece-1 : piece}`);
  if (!via.length) return access.on || access.at ? withEnd(plan, name, {}) : plan;
  const rest = <T,>(list: T[]) => entry ? list.slice(1) : list.slice(0, -1), left = rest(via);
  return withEnd(plan, name, {at: via.at(entry ? 0 : -1)!, ...left.length && {via: left}, ...curves && {curves: rest(curves)}, ...structures && {structures: rest(structures)}, ...decks && {decks: rest(decks)}});
}

/** The piece of a way at a place and how far along it that is. Pure. */
export function onWay(shape: PitShape, name: PitEnd, piece: number, p: Vec) {
  return nearest(trace(shape.plans[name]).sections[piece+1], p);
}

/** Keep the pits at their place in the world after the road got other sections. Turned round, they are entered from the other end. An end
 * whose road is gone becomes loose where it was. Pure. */
export function reanchorPit(before: Layout, after: Layout): Layout {
  const pit = pitOf(after), line = after.grid?.line, lost = line !== undefined && !after.nodes.some(p => p.id === line);
  let plan = lost ? {...after, grid: {...after.grid!, line: undefined}} : after;
  if (after.nodes === before.nodes && after.closed === before.closed) return plan;
  const places = before.closed && after.closed && before.grid === after.grid && after.grid?.places?.start.at &&
    (before.nodes.some(p=>p.gap) || after.nodes.some(p=>p.gap)) && after.grid.places;
  if ((!pit || pit !== before.pit) && !places) return plan;
  const {stays, move, place, road, old} = tracker(before, after);
  // An individual grid may start inside a section. Changing the approach changes
  // its distance from the seam, not the section that carries the clock.
  if (places && old.length && road.length) {
    const start = anchorAt(before, old, places.start.at);
    const anchor = stays(start) ? start : move(start)?.anchor;
    const at = anchor && stationOf(after, road, anchor);
    if (at != null && at !== places.start.at)
      plan = {...plan, grid: {...plan.grid!, places: {...places, start: {...places.start, at}}}};
  }
  if (!pit || pit !== before.pit) return plan;
  const boxes = old.length ? boxesOf(before, old, pit) : null;
  if (!boxes) return plan;
  // Boxes beside the line have no anchor of their own. The road there still tells which way it runs now.
  const middle = pit.place ?? anchorAt(before, old, boxes.centre);
  const anchors = [middle, pit.entry.on, pit.exit.on].flatMap(a => a ?? []);
  if (anchors.every(stays)) return plan;
  const at = stays(middle) ? {anchor: middle, back: false} : move(middle);
  if (!at || !road.length) { const bare = {...plan}; delete bare.pit; return bare; }
  const access = (old: Access): Access => {
    const via = at.back ? reverseWay(old)
      : {...old.via && {via: old.via}, ...old.curves && {curves: old.curves}, ...old.structures && {structures: old.structures}, ...old.decks && {decks: old.decks}};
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
  !!grid && Number.isInteger(grid.slots) && within(grid.slots, SLOTS) && within(grid.gap, GAP) && (grid.columns === undefined || Number.isInteger(grid.columns) && within(grid.columns, COLUMNS)) && (grid.line === undefined || ids.has(grid.line)) && (grid.laid === undefined || grid.laid === true) &&
  (grid.places===undefined || validPlaces(grid.places,grid.slots));
/** Pure. */
export function validPit(pit: Layout["pit"], ids: Set<number>, shape: (curve: Curve) => boolean) {
  if (pit === "none") return true;
  const anchor = (a: Anchor) => !!a && ids.has(a.node) && within(a.t, [0, 1]);
  const vec = (p: Vec) => !!p && within(p.x, [-1e7, 1e7]) && within(p.y, [-1e7, 1e7]);
  const access = (a: Access) => !!a && typeof a === "object" && (a.on === undefined || anchor(a.on)) && (a.at === undefined || vec(a.at)) &&
    (a.via === undefined || Array.isArray(a.via) && a.via.length <= MAX_VIA && a.via.every(vec)) &&
    (a.curves === undefined || Array.isArray(a.curves) && a.curves.length === (a.via?.length ?? 0)+1 && a.curves.every(c => shape(c) && c.kind !== "band" && c.kind !== "corner")) &&
    (a.structures === undefined || Array.isArray(a.structures) && a.structures.length === (a.via?.length ?? 0)+1 && a.structures.every(k => k === null || STRUCTURES.includes(k))) &&
    (a.decks === undefined || Array.isArray(a.decks) && a.decks.length === (a.via?.length ?? 0)+1 && a.decks.every(d => d === null || typeof d === "object" &&
      (d.clear === undefined || within(d.clear, CLEARS)) && (d.slope === undefined || within(d.slope, [-25, 25])) && (d.ramps === undefined || within(d.ramps, [0, 25]))));
  return !!pit && (pit.side === "left" || pit.side === "right") && (pit.count === undefined || Number.isInteger(pit.count) && within(pit.count, BOXES)) && (pit.place === undefined || anchor(pit.place)) && access(pit.entry) && access(pit.exit);
}
