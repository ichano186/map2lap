import {areaField} from "./brush/area";
import {bareCourse, designCourse} from "./designCourse";
import {edgesOf} from "./pitWays";
import {edgeOf, EDGE_WIDTH, setEdge, SHOULDER_WIDTH, type Edge, type EdgeSurface, type Side, type Sides} from "./edges";
import type {FastDesign} from "./fastDesign";
import {clamp, type Vec} from "./curves";
import type {Layout} from "./layout";
import {generatedTerrain} from "./landscape";
import type {RoadGuide} from "./road";
import {boundary, edgeField, joinedField, roadBoundary} from "./terrainField";
import {atRow, automaticWidths, paves, vergePlan, type VergeRow, type VergeSite} from "./vergePlan";

/** The road and pit boundary with the structures that a design puts beside it. whole: the road with all its bridges and tunnels, where the
 * surface leaves out those that stand already. Pure. */
export function edgeSite(surface: RoadGuide, design?: FastDesign, whole = surface) {
  const road = roadBoundary(surface), full = whole === surface ? road : roadBoundary(whole), generated = generatedTerrain(design);
  // The ways of the pit lane lie beside the road like another road: whatever a design builds and every shoulder keeps clear of them.
  const lanes = (surface.pits?.ways ?? []).map(({rows, bridge, tunnel}) => {
    const points = edgesOf(rows), off = bridge.map((on, i) => on || tunnel[i]);
    return {all: edgeField(boundary(points).edges), ground: edgeField(boundary(points, off).edges), above: edgeField(boundary(points, tunnel).edges)};
  });
  const near = joinedField(edgeField(road.edges), lanes.map(l => l.above));
  const course = design?.roadside ? designCourse(road.guide, road.open, near, design.world, design.hidden, !!generated, blocked(full), full.tunnel, surface) : undefined;
  // The start and the pits have their buildings without a design too. Strips, rails and land only know the course of a design.
  const facilities = course ?? (!design && surface.drawn ? bareCourse(road.guide, road.open, near, blocked(full), full.tunnel, surface) : undefined);
  const pit = course ? course.pit : surface.pits?.yard, driving = pit ? roadBoundary(surface, pit) : road;
  const {guide, open} = driving;
  const site: VergeSite = course ?? {guide, open, world: design?.world, pit, spans: [], start: 0, barriers: true};
  const {bridge, tunnel, off} = driving, ownField = edgeField(driving.edges);
  // Only the road on the ground shapes the terrain. Trees and houses also keep clear of a bridge.
  const paved = off ? edgeField(boundary(driving.points, off).edges) : ownField, groundField = joinedField(paved, lanes.map(l => l.ground));
  const alone = (rows?: boolean[]) => rows && edgeField(boundary(driving.points, rows.map(on => !on)).edges);
  return {course, facilities, pit, generated, driving, roadField: joinedField(ownField, lanes.map(l => l.above)), groundField, deckField: alone(bridge), tubeField: alone(tunnel), site};
}

/** Rows on a bridge, in a tunnel or close to one, where a design has no room for a pit, a tunnel of its own or anything over the
 * road. Pure. */
function blocked({guide, off}: ReturnType<typeof roadBoundary>) {
  if (!off) return;
  const half = (r: typeof guide[number]) => Math.hypot(r.left.x-r.x, r.left.y-r.y), size = 50;
  const cells = new Map<string, typeof guide>();
  // Long straights have few rows. Fill in points about ten metres apart.
  const spots = guide.slice(0, -1).flatMap((a, i) => {
    if (!off[i]) return [];
    const b = guide[i+1], n = Math.max(1, Math.ceil(Math.hypot(b.x-a.x, b.y-a.y)/10));
    return Array.from({length: n+1}, (_, k) => ({...a, x: a.x+(b.x-a.x)*k/n, y: a.y+(b.y-a.y)*k/n}));
  });
  for (const r of spots) {
    const key = Math.floor(r.x/size)+"/"+Math.floor(r.y/size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(r);
  }
  return (x: number, z: number) => {
    const i = Math.floor(x/size), j = Math.floor(z/size);
    for (let u = i-1; u <= i+1; u++) for (let v = j-1; v <= j+1; v++) {
      if (cells.get(u+"/"+v)?.some(r => Math.hypot(r.x-x, r.y-z) < half(r)+12)) return true;
    }
    return false;
  };
}

/** The design whose own edges show where nothing is entered. Pure. */
export function edgeWorld(design?: FastDesign) {
  return generatedTerrain(design) && design!.roadside && !design!.hidden?.includes("edges") ? design!.world : undefined;
}

const entry = (plan: Layout, i: number, sides: Sides): Edge => edgeOf(plan, i, sides === "both" ? "left" : sides);
/** The entered runoff width, or the one that applies while none is entered. Both sides together show the left one. Pure. */
export function edgeWidth(plan: Layout, i: number, sides: Sides) {
  const edge = entry(plan, i, sides);
  return edge.width ?? automaticWidths(edge, edgeWorld(plan.fastDesign), !!plan.nodes[i].structure).field;
}
/** The same for the asphalt shoulder. Pure. */
export function edgeShoulder(plan: Layout, i: number, sides: Sides) {
  const edge = entry(plan, i, sides);
  return edge.shoulder ?? automaticWidths(edge, edgeWorld(plan.fastDesign), !!plan.nodes[i].structure).shoulder;
}

/** Pure. */
export const setEdgeWidth = (plan: Layout, i: number, sides: Sides, width: number) =>
  setEdge(plan, i, sides, {width: clamp(width, ...EDGE_WIDTH)});
/** Pure. */
export const setShoulder = (plan: Layout, i: number, sides: Sides, shoulder: number) =>
  setEdge(plan, i, sides, {shoulder: clamp(shoulder, ...SHOULDER_WIDTH)});

/** A place beside the road at the height of its strip. */
export interface EdgePoint extends Vec {h: number}
export interface EdgeStrip {
  section: number; side: Side; surface: EdgeSurface | undefined; shoulderSurface: EdgeSurface | undefined; barrier: boolean;
  inner: EdgePoint[]; shoulder: EdgePoint[]; outer: EdgePoint[];
  kerb: EdgePoint[][]; tight: EdgePoint[][]; // stretches with a kerb, and those where the entered width does not fit
}

/** Successive points for which the test holds, as separate lines. Pure. */
function runs(rows: VergeRow[], at: (r: VergeRow) => EdgePoint, test: (r: VergeRow) => boolean) {
  const result: EdgePoint[][] = [];
  rows.forEach((r, i) => {
    if (!test(r)) return;
    if (!i || !test(rows[i-1])) result.push([]);
    result.at(-1)!.push(at(r));
  });
  return result.filter(line => line.length > 1);
}

/** The rows beside a section, with the ends of its shoulder beside the neighbours. Pure. */
function stretch(rows: VergeRow[], first: number, count: number, side: number, open: boolean, ends: boolean) {
  const n = rows.length/2, last = first+count-1, result = Array.from({length: count}, (_, k) => rows[2*(first+k)+side]);
  // A lap has its first and last row at the same place.
  const at = (k: number) => open ? rows[2*k+side] : rows[2*((k+n-1)%(n-1))+side];
  const ours = (r?: VergeRow) => r && r.source >= 2*first && r.source <= 2*last+1;
  for (const [end, step] of [[first, -1], [last, 1]]) for (let k = end+step, more = ends; more && Math.abs(k-end) < n-1; k += step) {
    const r = at(k);
    if (!r || result.includes(r)) break;
    // One row further the shoulder has run out.
    more = !!ours(r);
    if (step < 0) result.unshift(r); else result.push(r);
  }
  return result;
}

/** The entered road edges as flat bands for the plan. Uses the same rows as the terrain and the export. Pure. */
export function edgeStrips(surface: RoadGuide, design?: FastDesign): EdgeStrip[] {
  if (!surface.parts.some(part => part.edges)) return [];
  // The tunnels do not move the edges and take the longest to place.
  const {driving, site, groundField, deckField, tubeField} = edgeSite(surface, design && {...design, hidden: [...design.hidden ?? [], "tunnels"]});
  const paint = surface.paint?.length ? areaField(surface.paint) : undefined;
  const {rows} = vergePlan(site, driving.points, groundField, [], {beside: driving.beside, bridge: driving.bridge, tunnel: driving.tunnel, deck: deckField, tube: tubeField,
    painted: paint && ((x, z) => paint(x, z).d < 0)});
  const point = (d: (r: VergeRow) => number) => (r: VergeRow): EdgePoint => {
    const {x, z, h} = atRow(r, d(r));
    return {x, y: z, h};
  };
  const strips: EdgeStrip[] = [];
  let first = 0;
  surface.parts.forEach(({rows: own, edges, tunnel}, section) => {
    for (const side of ["left", "right"] as const) {
      const edge = edges?.[side];
      if (!edge) continue;
      const mine = stretch(rows, first, own.length, side === "right" ? 1 : 0, driving.open, paves(edge));
      const outer = point(r => r.rim);
      strips.push({section, side, surface: edge.surface, shoulderSurface: edge.shoulderSurface, barrier: !!edge.barrier && !tunnel, inner: mine.map(point(() => 0)),
        shoulder: mine.map(point(r => r.shoulder)), outer: mine.map(outer), kerb: edge.kerb ? runs(mine, point(() => .4), r => r.kerb) : [], tight: runs(mine, outer, r => r.tight)});
    }
    first += own.length-1;
  });
  return strips;
}
