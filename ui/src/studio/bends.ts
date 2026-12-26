import {dragArc, settle} from "./arcs";
import {INSIDE, smallest} from "./autoCurve";
import {makeCorner} from "./corners";
import {curveAt, dot, indexAt, minus, mul, norm, plus, point, right, unit, type Section, type Vec} from "./curves";
import {foldEnds} from "./joints";
import {bendAt,bendScore,improves,keepsTurns,localBend} from "./localBend";
import {applyCurve, cornerOf, dragCurve, isLap, movePoint, next, remove, trace, translate, type Layout} from "./layout";
import {setRadius} from "./sizes";
export {smallest} from "./autoCurve";

/** The radius of the centre line that leaves room inside a bend of this section. Pure. */
export const needed = (plan: Layout, i: number) =>
  Math.max(plan.nodes[i].width ?? plan.width, plan.nodes[next(plan, i)].width ?? plan.width)/2+INSIDE;

/** Pull a bend. It follows the pointer until its tip is as tight as the road allows. From there the whole bend moves on and its
 * neighbours get longer, which makes a hairpin. Pure. */
export function pull(plan: Layout, i: number, t: number, delta: Vec, linked = true, g: Section = trace(plan).sections[i]): Layout {
  const bend = (part: number) => plan.nodes[i].curve.kind === "arc" ? dragArc(plan, i, t, mul(delta, part), g) :
    dragCurve(plan, i, t, mul(delta, part), linked, g);
  const whole = bend(1);
  if (plan.nodes[i].curve.kind === "corner") return whole;
  // A bend that is already too tight may not get any tighter.
  const least = Math.min(needed(plan, i), smallest(g))-1e-6;
  const fits = (value: Layout) => smallest(trace(settle(value)).sections[i]) >= least;
  let low = 0, high = 0;
  for (let k=1; k<=16 && !high; k++) if (fits(bend(k/16))) low = k/16; else high = k/16;
  if (!high) return whole;
  for (let k=0; k<14; k++) {
    const middle = (low+high)/2;
    if (fits(bend(middle))) low = middle; else high = middle;
  }
  return translate(low ? bend(low) : plan, i, mul(delta, 1-low));
}

/** Replace a pointed bend by a round one that reaches as far. Its ends move outwards and the neighbours follow. Pure. */
export function hairpin(plan: Layout, i: number): Layout {
  const part = trace(plan).sections[i], ends: [Vec, Vec] = [curveAt(part, 0).direction, curveAt(part, 1).direction];
  const far = (g: Section) => {
    const middle = mul({x: g.a.x+g.b.x, y: g.a.y+g.b.y}, .5);
    return g.samples.map(p => minus(p, middle)).reduce((a, b) => norm(b) > norm(a) ? b : a);
  };
  const reach = minus(point(part, .5), mul({x: part.a.x+part.b.x, y: part.a.y+part.b.y}, .5));
  let round = settle(applyCurve(plan, i, {kind: "arc", sweep: 180, fit: {ratio: 1, ends}}));
  if (smallest(trace(round).sections[i]) < needed(plan, i)) round = settle(setRadius(round, i, needed(plan, i)));
  const more = norm(far(part))-norm(far(trace(round).sections[i]));
  return more > 0 && norm(reach) ? settle(translate(round, i, mul(reach, more/norm(reach)))) : round;
}

/** Sections whose bend is tighter than the road is wide. Pure. */
export const folded = (plan: Layout) => trace(plan).sections.flatMap((part, i) =>
  !plan.nodes[i].gap && smallest(part) < needed(plan, i)-INSIDE+.2 ? [i] : []);
/** Whether only automatic curves meet at this point, so that it may move or go. Pure. */
function loose(plan: Layout, k: number) {
  const n = plan.nodes.length, lap = isLap(plan);
  if (!lap && (k <= 0 || k >= n-1)) return false;
  const a = plan.nodes[(k-1+n)%n], b = plan.nodes[(k+n)%n];
  return a.curve.kind === "auto" && b.curve.kind === "auto" && !a.gap && !b.gap;
}
const without = (plan: Layout, ids: number[]) =>
  ids.reduce((value, id) => remove(value, value.nodes.findIndex(p => p.id === id)), plan);
// More would redraw the track instead of rounding a bend.
const CROWD = 3;

/** Take out as few points as possible around a fold, so that the automatic curve has room for a round bend. Null where the
 * curves beside it are not automatic or no choice helps. Pure. */
function thin(plan: Layout, i: number): Layout | null {
  const n = plan.nodes.length, before = folded(plan).length;
  for (let size=1; size<=CROWD; size++) {
    let best: Layout | null = null, least = Infinity;
    for (let from=i+1-size; from<=i+1; from++) {
      const crowd = Array.from({length: size}, (_, k) => from+k);
      if (n-size < 3 || !crowd.every(k => loose(plan, k))) continue;
      const gone = crowd.map(k => plan.nodes[(k+n)%n]), value = without(plan, gone.map(p => p.id)), left = folded(value);
      if (left.length >= before || left.some(k => k >= from-2 && k <= from+size)) continue;
      // The road should stay close to every point that went.
      const samples = trace(value).sections.flatMap(part => part.samples);
      const off = Math.max(...gone.map(p => Math.min(...samples.map(q => norm(minus(q, p))))));
      if (off < least) { best = value; least = off; }
    }
    if (best && least < needed(plan, i)) return best;
  }
  return null;
}

// Metres of road before and after a tip that show where its two legs come from.
const LEG = 30;

/** Set the tip of a crowded hairpin onto a circle that the road can follow. It touches the furthest place of the old one, and
 * the points of the legs go as far back as the wider bend needs. Null outside a turn back. Pure. */
function widenTip(plan: Layout, i: number): Layout | null {
  const {sections, length} = trace(plan), n = plan.nodes.length, lap = isLap(plan), before = folded(plan).length;
  const samples = sections.flatMap(part => part.samples);
  const at = (s: number) => {
    const wrapped = lap ? (s+length)%length : Math.max(0, Math.min(length, s));
    return samples[indexAt(samples, wrapped)];
  };
  const middle = (s: number) => { const a = at(s-LEG), b = at(s+LEG); return {x: (a.x+b.x)/2, y: (a.y+b.y)/2}; };
  const {s: start, length: span} = sections[i];
  let tip = start, far = 0;
  for (let s=start-LEG/2; s<=start+span+LEG/2; s+=.5) {
    const reach = norm(minus(at(s), middle(s)));
    if (reach > far) { far = reach; tip = s; }
  }
  const from = at(tip-LEG), to = at(tip+LEG);
  // A gentler bend leaves its legs further apart than it is deep.
  if (norm(minus(to, from)) > 2*far) return null;
  const top = at(tip), axis = unit(minus(top, middle(tip))), radius = 1.1*needed(plan, i), centre = minus(top, mul(axis, radius));
  const across = right(axis), side = mul(across, dot(minus(to, from), across) < 0 ? -radius : radius);
  const away = (k: number) => {
    const d = Math.abs((sections[k]?.s ?? length)-tip);
    return lap ? Math.min(d, length-d) : d;
  };
  let best: Layout | null = null, least = before;
  for (const back of [10, 14, 19, 25, 32, 40, 50]) {
    // In driving order, which on a lap can lead over its start.
    const order = (k: number) => lap ? (k-i+n+(n >> 1))%n : k;
    const crowd = plan.nodes.map((_, k) => k).filter(k => away(k) < back).sort((a, b) => order(a)-order(b));
    if (crowd.length < 3 || n-crowd.length < 2) continue;
    if (!crowd.every(k => loose(plan, k))) return null;
    const ids = crowd.map(k => plan.nodes[k].id), kept = [ids[0], ids[ids.length >> 1], ids.at(-1)!];
    let value = without(plan, ids.filter(id => !kept.includes(id)));
    [minus(centre, side), top, plus(centre, side)].forEach((p, k) => {
      value = movePoint(value, value.nodes.findIndex(q => q.id === kept[k]), p);
    });
    const left = folded(value), first = value.nodes.findIndex(q => q.id === kept[0]);
    if (left.length < least) { best = value; least = left.length; }
    // A leg point that stayed too close to the circle would bend the piece beside it. Then go further back.
    if (best === value && !left.some(k => k >= first-2 && k <= first+3)) break;
  }
  return best;
}

/** Round off the folds among points that were just drawn, from the point at this index on. Pure. */
export function roundOff(plan: Layout, from: number): Layout {
  let result = plan;
  for (let k=0, skip=0; k<40; k++) {
    const i = folded(result).filter(j => j >= from-1)[skip];
    if (i === undefined) break;
    const next = thin(result, i) ?? widenTip(result, i);
    if (next) result = next; else skip++;
  }
  return result;
}

/** The repair of a folded bend: a corner where the road turns at one point, a wider arc, fewer points or a hairpin. The one
 * that leaves the fewest problems wins. Null where none helps. Pure. */
function reshapeBend(plan: Layout, i: number): Layout | null {
  const {kind} = plan.nodes[i].curve, part = trace(plan).sections[i];
  const old = bendScore(plan);
  const drafts: (() => Layout | null)[] = kind === "arc" || kind === "spiral" ?
    [() => settle(setRadius(plan, i, curveAt(part, 0).radius*needed(plan, i)/smallest(part)))] :
    [() => thin(plan, i), () => widenTip(plan, i), ...foldEnds(plan, i).map(k => () => makeCorner(plan, k)),
      ...kind === "corner" || cornerOf(plan, i) >= 0 ? [] : [() => hairpin(plan, i)]];
  let best: Layout | null = null, least = old;
  for (const draft of drafts) {
    const value = draft(), left = value ? bendScore(value) : old;
    if (improves(least,left)) { best = value; least = left; }
  }
  return best;
}

/** Cut out just the chosen fold and fit a street corner between its legs. Pure. */
export function cornerAtFold(plan:Layout,i:number,t?:number) {
  return localBend(plan,bendAt(plan,i,t),true).fixed;
}

/** A hairpin may need room on the other side of a cut or the timing line. Try the whole
 * bend only when one turn accounts for this section and both approaches are short. Pure. */
export function fixBend(plan: Layout,i:number,t?:number):Layout|null {
  const bend=bendAt(plan,i,t), {fixed,tryWhole}=localBend(plan,bend,false);
  if (fixed || !tryWhole) return fixed;
  for (const {section,from,to} of bend.selected) {
    const {road,parts}=bend.surface, {s,length}=road.sections[section];
    if (parts[section].foldsAt!.length>1 || from-s>LEG || s+length-to>LEG) continue;
    // The full-bend repairs can move either end. Neither may carry a portal or abutment.
    const n=parts.length, structure=plan.nodes[section].structure;
    const joins=(k:number)=>!isLap(plan) && (k<0 || k>=n) || plan.nodes[(k+n)%n].structure===structure;
    if (!joins(section-1) || !joins(section+1)) continue;
    const other=reshapeBend(plan,section);
    if (other && keepsTurns(bend,other)) return other;
  }
  return null;
}
