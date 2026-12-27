import {twoRadii} from "./arcs";
import {cornerInfo} from "./corners";
import {angle, curveAt, station, type Section} from "./curves";
import {heightText} from "./heightMap";
import {jointAngle, type Problem} from "./joints";
import {cornerTurn, crossSection, sectionAtPoint, pointNumber} from "./layout";
import {metres, type Studio} from "./useStudio";

type Rows = [label: string, value: string][];
/** The most rows any selection has. The panel keeps their room, so nothing below it moves. */
export const ROWS = 9;
const NONE = "–";

/** The same warning in the list and at the selected place. Pure. */
export function problemText({plan, road}: Pick<Studio, "plan" | "road">, issue: Problem) {
  switch (issue.kind) {
    case "gap": return "The road is missing here";
    case "fold": return "The road folds";
    case "kink": return "Kink of "+Math.round(Math.abs(jointAngle(plan, issue.point, road)))+"°";
    case "crossing": {
      if (!issue.bridged) return "Crosses itself";
      const short = Math.ceil(issue.missing*10-1e-6)/10+" m";
      return issue.buried ? "Tunnel "+short+" too high" : "Bridge "+short+" too low";
    }
    default: return issue.text;
  }
}

/** Signed grade in driving direction. Pure. */
export const gradeText = (grade: number) => {
  const text = Math.abs(grade*100).toFixed(1)+"%";
  return text === "0.0%" ? text : (grade > 0 ? "+" : "-")+text;
};
/** How far the road leans. Above zero the left side is higher in driving direction, below zero the right one. Pure. */
export const lean = (bank: number) => { const text = Number(Math.abs(bank).toFixed(2)); return (!text ? "" : bank > 0 ? "+" : "-")+text+"°"; };
const turnText = (turn: number) => {
  const size = Math.round(Math.abs(turn));
  return size+"°"+(size ? turn > 0 ? " right" : " left" : "");
};
const width = (value: number) => Number(value.toFixed(2))+" m";
/** One value where both ends agree, otherwise both. */
const change = (a: string, b: string) => a === b ? a : a+" → "+b;

/** Net change of direction along a section in degrees. Pure. */
function turnOf(part: Section) {
  let sum = 0, last = curveAt(part, 0).direction;
  for (const {t} of part.samples) {
    const {direction} = curveAt(part, t);
    sum += angle(last, direction);
    last = direction;
  }
  return sum;
}

/** Title and values of whatever is selected, ready to read. Without a selection the rows of a section stay empty. Pure. */
export function selectionInfo({plan, road, surface, elevation, selectedNode: point, section, level}:
  Pick<Studio, "plan" | "road" | "surface" | "elevation" | "selectedNode" | "section" | "level">): {title: string; rows: Rows} {
  if (level) {
    const {knots, spans} = elevation, k = knots.findIndex(key => key.node === level.node && key.t === level.t);
    const steep = (i: number) => {
      const span = spans[i < 0 && plan.closed ? spans.length+i : i];
      return span ? gradeText(span.climb >= -span.descent ? span.climb : span.descent) : NONE;
    };
    return {title: "Height mark", rows: [["Position", k < 0 ? NONE : metres(knots[k].s)], ["Height", heightText(level.h)],
      ["Steepest before", k < 0 ? NONE : steep(k-1)], ["Steepest after", k < 0 ? NONE : steep(k)]]};
  }
  if (point >= 0) {
    const corner = cornerInfo(plan, point), s = road.sections[point]?.s ?? road.length;
    const here = road.length ? elevation.at(s) : {height: 0, grade: 0}, kink = Math.abs(jointAngle(plan, point, road));
    const {curve} = plan.nodes[corner?.index ?? point];
    const bend: Rows = corner && curve.kind === "corner" ? [["Inside radius", Number(corner.radius.toFixed(1))+" m"],
      ["Turn", turnText(cornerTurn(corner.a, curve.at, corner.b))]] : [["Kink", kink > 1 ? Math.round(kink)+"°" : NONE]];
    return {title: (corner ? "Corner " : "Point ")+pointNumber(plan, point), rows: [["Position", metres(s)], ...bend,
      ["Height", heightText(here.height)], ["Grade", gradeText(here.grade)], ["Width", width(sectionAtPoint(plan, point).width)], ["Bank", lean(sectionAtPoint(plan, point).bank)]]};
  }
  const part = road.sections[section], strip = surface.parts[section];
  const rows = (values: string[]): Rows =>
    ["Length", "Position", "Radius", "Turn", "Height", "Max climb", "Max descent", "Width", "Bank"].map((label, i) => [label, values[i] ?? NONE]);
  if (!part) return {title: "Selection", rows: rows([])};
  const place = [metres(part.length), metres(part.s)+" – "+metres(station(part, 1))];
  const name = " "+(section+1)+" / "+road.sections.length;
  if (strip.gap) return {title: "Gap"+name, rows: rows(place)};
  const shape = plan.nodes[section].curve, a = strip.rows[0], b = strip.rows.at(-1)!;
  const radius = twoRadii(shape, part) ? metres(curveAt(part, 0).radius)+" → "+metres(curveAt(part, 1).radius) :
    shape.kind === "line" || strip.radius > 1e5 ? "Straight" : (shape.kind === "arc" ? "" : "min ")+metres(strip.radius);
  let climb = 0, descent = 0;
  for (const {grade} of strip.rows) { climb = Math.max(grade, climb); descent = Math.min(grade, descent); }
  const start = crossSection(plan, section, 0), end = crossSection(plan, section, 1);
  return {title: (strip.bridge ? "Bridge" : strip.tunnel ? "Tunnel" : "Section")+name, rows: rows([...place, radius, turnText(turnOf(part)), change(heightText(a.h), heightText(b.h)),
    gradeText(climb), gradeText(descent), change(width(start.width), width(end.width)), change(lean(start.bank), lean(end.bank))])};
}

/** Track figures shared by both panels. A long imported road can have more rows than a function can take as arguments. Pure. */
export function trackStats({plan, surface}: Pick<Studio, "plan" | "surface">) {
  let sections = 0, length = 0, radius = Infinity, narrow = Infinity, wide = 0;
  let low = Infinity, high = -Infinity, climb = 0, descent = 0;
  for (const part of surface.parts) {
    if (part.gap || !part.rows.length) continue;
    sections++;
    length += part.rows.at(-1)!.s-part.rows[0].s;
    radius = Math.min(radius, part.radius);
    for (const {left, right, h, grade} of part.rows) {
      const width = Math.hypot(left.x-right.x, left.y-right.y);
      narrow = Math.min(width, narrow);
      wide = Math.max(width, wide);
      low = Math.min(h, low);
      high = Math.max(h, high);
      climb = Math.max(grade, climb);
      descent = Math.min(grade, descent);
    }
  }
  if (!sections) narrow = wide = plan.width;
  return {sections, length, radius, narrow, wide, low, high, climb, descent};
}

/** The same kind of values for the whole track, for as long as nothing is selected. Gaps do not count. Pure. */
export function trackInfo(model: Pick<Studio, "plan" | "surface">): Rows {
  const {sections, length, radius, narrow, wide, low, high, climb, descent} = trackStats(model);
  const range = (a: number, b: number) => {
    const [first, last] = [a, b].map(v => Number(v.toFixed(1)));
    return (first === last ? "" : first+" – ")+last+" m";
  };
  const labels = ["Length", "Sections", "Tightest bend", "Width", "Height", "Climb / descent"];
  if (!sections) return labels.map(label => [label, NONE]);
  const values = [metres(length), String(sections), radius > 1e5 ? "Straight" : metres(radius),
    range(narrow, wide), range(low, high), gradeText(climb).replace("%", "")+" / "+gradeText(descent)];
  return labels.map((label, i) => [label, values[i]]);
}
