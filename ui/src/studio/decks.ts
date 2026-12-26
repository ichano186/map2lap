import {bridgeOver, COVER, crossings, DECK, HEADROOM, reachOver, ROOF, setStructure, VERGE, type Crossing, type Pass} from "./bridges";
import {clamp, sectionAt, station, type Route} from "./curves";
import {bandLine, type BandRow} from "./band";
import {count, isLap, next, trace, type Layout, type Level, type Structure} from "./layout";
import {profile, setLevel, type Elevation} from "./profile";
import {CLEAR, ribbon} from "./road";

/** Steepest ramp to a bridge or a tunnel in percent where none is entered, as on country roads in the hills. */
export const RAMP = 8;
// What a ramp may add in any case to the climb that the road has there, as a fraction. Without it a mountain road would never get steep enough.
const EXTRA = .04;
// A ramp shorter than this in metres would be a step.
const SHORTEST = 15;
// Metres of free height to spare, so rounding never leaves a bridge too low.
const SPARE = .02;

type Heights = Pick<Elevation, "at">;
/** A bridge or a tunnel with all of its sections, as a stretch of road. */
interface Deck {run: number[]; from: number; length: number; round: number; lap: boolean}

/** The whole bridge or tunnel that a section belongs to. A section on the ground is a stretch of its own. Pure. */
function deckAt(plan: Layout, road: Route, section: number): Deck {
  const lap = isLap(plan), n = count(plan), was = plan.nodes[section].structure, run = [section];
  let from = road.sections[section].s, {length} = road.sections[section];
  if (was) for (const way of [-1, 1]) for (let k = section+way; run.length < n; k += way) {
    const i = lap ? (k+n)%n : k;
    if (i < 0 || i >= n || plan.nodes[i].gap || plan.nodes[i].structure !== was) break;
    run.push(i);
    length += road.sections[i].length;
    if (way < 0) from = road.sections[i].s;
  }
  return {run, from, length, round: road.length, lap};
}
/** Metres that a place lies behind the start and ahead of the end of a deck. Both are 0 on it. Pure. */
function beside({from, length, round, lap}: Deck, s: number) {
  const x = lap ? (s-from+round)%round : s-from;
  if (x >= -1e-6 && x <= length+1e-6 || lap && round-x < 1e-6) return {behind: 0, ahead: 0};
  return lap ? {behind: round-x, ahead: x-length} : x < 0 ? {behind: -x, ahead: Infinity} : {behind: Infinity, ahead: x-length};
}
/** The place so many metres after the start of a deck, or null beyond an end of the road. Pure. */
function place({from, round, lap}: Deck, x: number) {
  const s = lap ? (from+x+round)%round : from+x;
  return s < -1e-6 || s > round+1e-6 ? null : clamp(s, 0, round);
}
const stationOf = (plan: Layout, road: Route, key: Level) => {
  const i = plan.nodes.findIndex(p => p.id === key.node), part = road.sections[i];
  return part ? station(part, key.t) : key.t ? null : road.length;
};
function markAt(plan: Layout, road: Route, s: number, h: number) {
  const {i, t} = sectionAt(road, s);
  return setLevel(plan, i, t < 1e-6 ? 0 : t > 1-1e-6 ? 1 : t, h);
}
/** Steepest grade between two places after the start of a deck, as a fraction. Pure. */
function steepest(deck: Deck, {at}: Heights, a: number, b: number) {
  let most = 0;
  for (let k = 0; k <= 24; k++) {
    const s = place(deck, a+(b-a)*k/24);
    if (s !== null) most = Math.max(most, Math.abs(at(s).grade));
  }
  return most;
}

/** Metres on either side of a deck for its ramps: up to the verge of a road it passes, or to the next bridge or tunnel. Pure. */
function roomFor(plan: Layout, road: Route, deck: Deck, others: number[]) {
  const margin = Math.max(plan.width, ...plan.nodes.map(p => p.width ?? 0))+VERGE, room: [number, number] = [deck.round, deck.round];
  if (deck.lap) room.fill((deck.round-deck.length)/2);
  const stop = (behind: number, ahead: number) => { room[0] = Math.min(room[0], behind); room[1] = Math.min(room[1], ahead); };
  if (others.length) {
    if (deck.lap) room.fill(deck.round);
    for (const s of others) { const {behind, ahead} = beside(deck, s); stop(behind-margin, ahead-margin); }
  }
  road.sections.forEach((part, i) => {
    if (!plan.nodes[i].structure || deck.run.includes(i)) return;
    stop(beside(deck, part.s+part.length-1e-3).behind, beside(deck, part.s+1e-3).ahead);
  });
  return room;
}

/** Give a deck a height at both ends and a ramp on both sides. Marks on the deck and in its ramps are replaced, all others stay.
 * `fresh`: the deck is new, so the road beside it has its own heights. Otherwise it may still lie in the old ramps. `ends` are the
 * heights at both ends, `off` the metres that the deck still has to rise, `grade` that of the ramps as a fraction. Null without room. Pure. */
function shape(plan: Layout, road: Route, deck: Deck, {ends, off, grade, room, fresh}:
  {ends: [number, number]; off: (now: Heights) => number; grade: number; room: [number, number]; fresh: boolean}) {
  if (Math.min(...room) < SHORTEST) return null;
  const was = profile(plan, road), {length} = deck;
  const keys = plan.levels.flatMap(key => { const s = stationOf(plan, road, key); return s === null ? [] : [{key, s, ...beside(deck, s)}]; });
  const nearest = (side: "behind" | "ahead") => Math.min(Infinity, ...keys.map(k => k[side]).filter(d => d > .5));
  const old = {behind: nearest("behind"), ahead: nearest("ahead")};
  const without = (drop: (key: typeof keys[number]) => boolean) => {
    const gone = new Set(keys.filter(drop).map(k => k.key));
    return {...plan, levels: plan.levels.filter(k => !gone.has(k))};
  };
  const ground = fresh ? was : profile(without(k => k.behind < .5 || k.ahead < .5), road);
  const mark = (to: Layout, s: number, h: number) => markAt(to, road, s, h);
  // The road has a height of its own at its start and end, even without a mark there.
  const reference=deck.lap ? keys.find(k=>k.key.datum)?.s : undefined;
  const fixed = [reference ?? road.sections[Math.max(0, plan.nodes.findIndex(p => p.id === (deck.lap ? plan.datum : undefined)))].s, ...deck.lap ? [] : [road.length]];
  const build = (by: number, ramps: [number, number]) => {
    const [a, b] = ends.map(h => h+by), feet = ([["behind", -ramps[0]], ["ahead", length+ramps[1]]] as const).map(([side, x], k) => {
      const s = place(deck, x), old_ = old[side];
      return {s, h: ((ramps[k] < old_ ? ground : was).at(s ?? (k ? road.length : 0))).height};
    });
    const target = (s: number) => {
      const {behind, ahead} = beside(deck, s), x = deck.lap ? (s-deck.from+deck.round)%deck.round : s-deck.from;
      if (!behind && !ahead) return a+(b-a)*clamp(deck.lap && deck.round-x < 1e-6 ? 0 : x/length, 0, 1);
      const k = behind/ramps[0] < ahead/ramps[1] ? 0 : 1, u = clamp(1-(k ? ahead : behind)/ramps[k], 0, 1);
      return feet[k].h+([a, b][k]-feet[k].h)*u*u*(3-2*u);
    };
    let draft = without(k => k.behind < ramps[0]+.5 || k.ahead < ramps[1]+.5);
    for (const {s, h} of feet) if (s !== null) draft = mark(draft, s, h);
    for (const s of fixed) { const {behind, ahead} = beside(deck, s); if (behind < ramps[0] || ahead < ramps[1]) draft = mark(draft, s, target(s)); }
    return mark(mark(draft, place(deck, 0) ?? 0, a), place(deck, length) ?? road.length, b);
  };
  // A road that swings from level to level is one and a half times as steep in the middle as height over distance.
  const first = (k: 0 | 1, by: number) => 1.5*Math.abs(ends[k]+by-was.at(place(deck, k ? length : 0) ?? 0).height)/grade;
  /** Steepest that each new ramp may get. A locked grade holds unless the road itself is steeper. */
  const most = ([0, 1] as const).map(k => {
    if (!fresh) return grade;
    const far = Math.min(room[k], Math.max(60, first(k, off(was)))), own = k ? steepest(deck, was, length, length+far) : steepest(deck, was, -far, 0);
    return Math.max(grade, Math.min(own+EXTRA, plan.maxGrade === undefined ? Infinity : Math.max(plan.maxGrade/100, own+EXTRA/4)));
  });
  let by = off(was), ramps: [number, number] = [0, 0], draft = plan, now: Heights = was;
  // Marks change the swing of the road beside them, so height and ramps are corrected a few times.
  for (let round = 0; round < 12; round++) {
    ramps = [0, 1].map(k => {
      const steep = round && steepest(deck, now, k ? length : -ramps[0], k ? length+ramps[1] : 0);
      return clamp(round ? ramps[k]*clamp(steep/most[k], .5, 2) : fresh ? first(k as 0 | 1, by) : 60, SHORTEST, room[k]);
    }) as [number, number];
    draft = build(by, ramps);
    now = profile(draft, road);
    by += off(now);
  }
  draft = build(by, ramps);
  now = profile(draft, road);
  // The foot of an old, longer ramp is of no use any more once the road passes there by itself.
  if (!fresh) for (const side of ["behind", "ahead"] as const) {
    const left = keys.find(k => k[side] === old[side] && draft.levels.includes(k.key));
    if (!left) continue;
    const less = {...draft, levels: draft.levels.filter(k => k !== left.key)}, then = profile(less, road);
    if ([-80, -30, 0, 30, 80].every(d => { const s = clamp(left.s+d, 0, road.length); return Math.abs(then.at(s).height-now.at(s).height) < .02; })) draft = less;
  }
  return {plan: draft, grade: Math.max(steepest(deck, now, -ramps[0], 0), steepest(deck, now, length, length+ramps[1]))};
}

const gentle = (plan: Layout) => Math.min(RAMP, plan.maxGrade ?? RAMP)/100;

/** The passes on a deck over or under other pieces of the road. Pure. */
const passes = (deck: Deck, all: Crossing[]) => all.flatMap(c => {
  const on = (p: Pass) => { const {behind, ahead} = beside(deck, p.s); return !behind && !ahead; };
  return [[c.upper, c.lower], [c.lower, c.upper]].filter(([own, other]) => on(own) && !on(other)).map(([own, other]) => ({own, other, rise: c.rise}));
});

/** Lead one pass of a crossing over the other on a bridge, or below it in a tunnel. Only that road changes its height, by as much as is
 * missing, with a ramp at both ends that stops before the other pass. A pass that is on a bridge or in a tunnel already keeps the ends
 * of it, and so does a section that was cut to about the size of one. `all` are the crossings of the layout, `grade` is the steepest place that a ramp made, as a fraction. Null without room. Pure. */
export function carry(plan: Layout, all: Crossing[], own: Pick<Pass, "s">, structure: Structure): {plan: Layout; section: number; grade: number} | null {
  const same = (p: Pass) => Math.abs(p.s-own.s) < 1e-6, found = all.find(c => same(c.upper) || same(c.lower)), up = structure === "bridge";
  if (!found) return null;
  const [mine, across] = same(found.upper) ? [found.upper, found.lower] : [found.lower, found.upper];
  const need = (other: Pass, rise: number) => {
    const {structure: its, clear} = plan.nodes[other.section], tube = (up ? clear : plan.nodes[mine.section].clear) ?? CLEAR;
    return rise+(up ? its === "tunnel" ? tube+ROOF+DECK : DECK+HEADROOM : tube+ROOF+(its === "bridge" ? DECK : COVER));
  };
  const fresh = !plan.nodes[mine.section].structure, gap = Math.max(need(across, found.rise), up ? mine.h-across.h : across.h-mine.h);
  const before = trace(plan), part = before.sections[mine.section], pair = {upper: up ? mine : across, lower: up ? across : mine, gap};
  const reach = reachOver(plan, pair, before), sized = [mine.s-part.s, part.s+part.length-mine.s].every(d => d > reach/2 && d < reach*3);
  const made = !fresh ? {plan, section: mine.section} : sized ? {plan: setStructure(plan, mine.section, structure), section: mine.section} :
    bridgeOver(plan, pair, before, structure);
  if (!made) return null;
  const road = trace(made.plan), deck = deckAt(made.plan, road, made.section), over = passes(deck, all);
  const result = deck.run.reduce((p, i) => setStructure(p, i, structure), made.plan), was = profile(result, road);
  /** Metres that the deck has to rise, which are negative for a tunnel. */
  const missing = ({at}: Heights) => {
    const short = Math.max(...over.map(({own: a, other, rise}) => need(other, rise)-(up ? 1 : -1)*(at(a.s).height-at(other.s).height)));
    return up ? short : -short;
  };
  if (!over.length || (up ? missing(was) : -missing(was)) <= .01) return {plan: result, section: made.section, grade: 0};
  const at = (x: number) => was.at(place(deck, x) ?? 0).height, room = roomFor(result, road, deck, over.map(p => p.other.s));
  const done = shape(result, road, deck, {ends: [at(0), at(deck.length)], off: now => missing(now)+(up ? SPARE : -SPARE), grade: gentle(plan), room, fresh});
  return done && {...done, section: made.section};
}

/** Put a section on a bridge or in a tunnel. Where it crosses another piece of the road it leads over or under that. Without a crossing
 * all of the section changes and its heights stay. `tight`: there is no room for ramps, so a height is still missing. Pure. */
export function buildStructure(plan: Layout, all: Crossing[], i: number, structure: Structure): {plan: Layout; section: number; grade: number; tight: boolean} {
  const own = all.flatMap(({upper, lower}) => {
    const mine = [upper, lower].filter(p => p.section === i);
    // A section that crosses itself has both.
    return mine.length > 1 ? [structure === "bridge" ? upper : lower] : mine;
  });
  let result = {plan, section: i, grade: 0, tight: false};
  if (!own.length) return {...result, plan: setStructure(plan, i, structure)};
  own.forEach(({s}, k) => {
    let found = all;
    if (k) { const road = trace(result.plan); found = crossings(ribbon(result.plan, road, profile(result.plan, road))); }
    // Cutting keeps the length of the road, but for rounding.
    const pass = found.flatMap(c => [c.upper, c.lower]).find(p => Math.abs(p.s-s) < .5), done = pass && carry(result.plan, found, pass, structure);
    if (done) result = {...done, grade: Math.max(result.grade, done.grade), tight: result.tight};
    else result = {...result, plan: pass ? setStructure(result.plan, pass.section, structure) : result.plan, section: pass?.section ?? result.section, tight: true};
  });
  return result;
}

/** What the panel shows of a bridge or a tunnel: the height of its middle in metres, its slope from one end to the other in percent in
 * driving direction, the steepest place of its ramps in percent, and the free height to the road it passes in metres. Pure. */
export function deckValues(plan: Layout, road: Route, elevation: Elevation, section: number, all: Crossing[]) {
  const deck = deckAt(plan, road, section), at = (x: number) => elevation.at(place(deck, x) ?? 0).height;
  const over = passes(deck, all), next = (side: "behind" | "ahead") =>
    Math.min(deck.lap ? (deck.round-deck.length)/2 : deck.round, ...elevation.knots.map(k => beside(deck, deck.lap ? k.s%deck.round : k.s)[side]).filter(d => d > .5));
  const apart = over.map(({own, other}) => Math.abs(elevation.at(own.s).height-elevation.at(other.s).height));
  return {height: at(deck.length/2), slope: (at(deck.length)-at(0))/deck.length*100, apart: apart.length ? Math.min(...apart) : null,
    ramps: 100*Math.max(steepest(deck, elevation, -next("behind"), 0), steepest(deck, elevation, deck.length, deck.length+next("ahead")))};
}

/** Change the height, the slope or the ramps of a bridge or a tunnel. What is not given stays. Null without room for the ramps. Pure. */
export function setDeck(plan: Layout, all: Crossing[], section: number, change: {height?: number; slope?: number; ramps?: number}) {
  const road = trace(plan), was = profile(plan, road), deck = deckAt(plan, road, section), now = deckValues(plan, road, was, section, all);
  const {height, slope} = {...now, ...change}, half = slope/100*deck.length/2, middle = place(deck, deck.length/2) ?? 0;
  // Ramps that barely climb say nothing about how steep a higher bridge may be reached.
  const grade = change.ramps !== undefined ? Math.max(.5, change.ramps)/100 : now.ramps > 1 ? now.ramps/100 : gentle(plan);
  const room = roomFor(plan, road, deck, passes(deck, all).map(p => p.other.s));
  const ends: [number, number] = [height-half, height+half];
  return shape(plan, road, deck, {ends, off: ({at}) => at === was.at ? 0 : height-at(middle).height, grade, room, fresh: false});
}

/** Give a tunnel another free height. Where it passes below a road it sinks by what is missing then. `tight`: there is no room for the
 * ramps of that. Pure. */
export function setTube(plan: Layout, all: Crossing[], section: number, clear: number): {plan: Layout; grade: number; tight: boolean} {
  const road = trace(plan), deck = deckAt(plan, road, section), run = new Set(deck.run);
  const result = {...plan, nodes: plan.nodes.map((node, i) => run.has(i) ? {...node, clear} : node)}, [pass] = passes(deck, all);
  const done = pass ? carry(result, all, pass.own, "tunnel") : {plan: result, grade: 0};
  return done ? {plan: done.plan, grade: done.grade, tight: false} : {plan: result, grade: 0, tight: true};
}

/** Raise a section by so many metres with the hills on it. Beside it the road runs back to its own height, on a drawn road up to the first
 * point that leaves room for a gentle ramp, so all marks beyond stay. A bridge or a tunnel rises as a whole. Null without room. Pure. */
export function liftSection(plan: Layout, all: Crossing[], section: number, by: number): {plan: Layout; grade: number} | null {
  const road = trace(plan), was = profile(plan, road), deck = deckAt(plan, road, section), {length} = deck;
  if (!by) return {plan, grade: 0};
  if (plan.nodes[section].structure) return setDeck(plan, all, section, {height: deckValues(plan, road, was, section, all).height+by});
  const room = roomFor(plan, road, deck, []), wanted = Math.max(60, 1.5*Math.abs(by)/gentle(plan));
  const banded = (s: number) => was.hasRelief && "line" in road.sections[sectionAt(road, s).i];
  /** Length of the ramp on one side. */
  const ramps = room.map((free, k) => {
    const least = Math.min(wanted, Math.max(free, 1)), at = place(deck, k ? length+least : -least);
    if (at === null || banded(at)) return least;
    const points = road.sections.flatMap(part => [part.s, part.s+part.length]).map(s => beside(deck, s)[k ? "ahead" : "behind"]).filter(d => d >= least-1e-6 && d <= free);
    return points.length ? Math.min(...points) : least;
  });
  const share = (s: number) => {
    const {behind, ahead} = beside(deck, s), u = clamp(1-Math.min(behind/ramps[0], ahead/ramps[1]), 0, 1);
    return u*u*(3-2*u);
  };
  const nodes = !was.hasRelief ? plan.nodes : plan.nodes.map((node, i) => {
    const {curve} = node, part = road.sections[i];
    if (curve.kind !== "band" || !part) return node;
    const {s} = bandLine(curve, node, plan.nodes[next(plan, i)]), shares = curve.rows.map((_, k) => share(part.s+s[k]));
    return shares.some(Boolean) ? {...node, curve: {...curve, rows: curve.rows.map((row, k) => [row[0], row[1], row[2]+by*shares[k], ...row.slice(3)] as unknown as BandRow)}} : node;
  });
  let result: Layout = {...plan, nodes, levels: plan.levels.map(key => { const s = stationOf(plan, road, key); return s === null ? key : {...key, h: key.h+by*share(s)}; })};
  // The heights that a drawn road has without a mark, and the ends of the section and its ramps.
  const free = was.knots.filter(k => k.node >= 0 && k.s <= road.length).map(k => k.s), feet = [-ramps[0], 0, length, length+ramps[1]].map(x => place(deck, x));
  for (const s of [...free, ...feet]) if (s !== null && !banded(s) && !plan.levels.some(key => { const at = stationOf(plan, road, key); return at !== null && Math.abs(at-s) < 1e-6; }))
    result = markAt(result, road, s, was.at(s).height+by*share(s));
  const now = profile(result, nodes===plan.nodes ? road : trace(result));
  return {plan: result, grade: Math.max(steepest(deck, now, -ramps[0], 0), steepest(deck, now, length, length+ramps[1]))};
}
