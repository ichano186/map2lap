import {designCourse} from "./designCourse";
import {edgeOf, EDGE_WIDTH, setEdge, SHOULDER_WIDTH, type Edge, type EdgeSurface, type Side, type Sides} from "./edges";
import type {FastDesign} from "./fastDesign";
import {clamp, type Vec} from "./curves";
import type {Layout} from "./layout";
import {generatedTerrain} from "./landscape";
import type {RoadGuide} from "./road";
import {edgeField, roadBoundary} from "./terrainField";
import {atRow, automaticWidths, vergePlan, type VergeRow, type VergeSite} from "./vergePlan";

/** The road and pit boundary with the structures that a design puts beside it. Pure. */
export function edgeSite(surface: RoadGuide, design?: FastDesign) {
  const road = roadBoundary(surface), generated = generatedTerrain(design);
  const course = design?.roadside ? designCourse(road.guide, road.open, edgeField(road.edges), design.world, design.hidden, !!generated) : undefined;
  const driving = course?.pit ? roadBoundary(surface, course.pit) : road;
  const {guide, open} = driving;
  const site: VergeSite = course ?? {guide, open, world: design?.world, pit: undefined, spans: [], start: 0, barriers: true};
  return {course, generated, driving, roadField: edgeField(driving.edges), site};
}

/** The design whose own edges show where nothing is entered. Pure. */
export function edgeWorld(design?: FastDesign) {
  return generatedTerrain(design) && design!.roadside && !design!.hidden?.includes("edges") ? design!.world : undefined;
}

const entry = (plan: Layout, i: number, sides: Sides): Edge => edgeOf(plan, i, sides === "both" ? "left" : sides);
/** The entered runoff width, or the one that applies while none is entered. Both sides together show the left one. Pure. */
export function edgeWidth(plan: Layout, i: number, sides: Sides) {
  const edge = entry(plan, i, sides);
  return edge.width ?? automaticWidths(edge, edgeWorld(plan.fastDesign)).field;
}
/** The same for the asphalt shoulder. Pure. */
export function edgeShoulder(plan: Layout, i: number, sides: Sides) {
  const edge = entry(plan, i, sides);
  return edge.shoulder ?? automaticWidths(edge, edgeWorld(plan.fastDesign)).shoulder;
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
  section: number; side: Side; surface: EdgeSurface | undefined; barrier: boolean;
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

/** The entered road edges as flat bands for the plan. Uses the same rows as the terrain and the export. Pure. */
export function edgeStrips(surface: RoadGuide, design?: FastDesign): EdgeStrip[] {
  if (!surface.parts.some(part => part.edges)) return [];
  // The tunnels do not move the edges and take the longest to place.
  const {driving, site, roadField} = edgeSite(surface, design && {...design, hidden: [...design.hidden ?? [], "tunnels"]});
  const {rows} = vergePlan(site, driving.points, roadField, [], {beside: driving.beside});
  const point = (d: (r: VergeRow) => number) => (r: VergeRow): EdgePoint => {
    const {x, z, h} = atRow(r, d(r));
    return {x, y: z, h};
  };
  const strips: EdgeStrip[] = [];
  let first = 0;
  surface.parts.forEach(({rows: own, edges}, section) => {
    for (const side of ["left", "right"] as const) {
      const edge = edges?.[side];
      if (!edge) continue;
      const mine = rows.slice(2*first, 2*(first+own.length)).filter(r => r.side === (side === "right" ? 1 : 0));
      const outer = point(r => r.rim);
      strips.push({section, side, surface: edge.surface, barrier: !!edge.barrier, inner: mine.map(point(() => 0)),
        shoulder: mine.map(point(r => r.shoulder)), outer: mine.map(outer), kerb: edge.kerb ? runs(mine, point(() => .4), r => r.kerb) : [], tight: runs(mine, outer, r => r.tight)});
    }
    first += own.length-1;
  });
  return strips;
}
