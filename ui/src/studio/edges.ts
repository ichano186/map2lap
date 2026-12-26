import type {Knot, Layout} from "./layout";

export const EDGE_SURFACES = ["asphalt", "gravel", "grass"] as const;
export type EdgeSurface = typeof EDGE_SURFACES[number];
/** What the author fixed beside one side of a section. Whatever is missing stays automatic. The asphalt shoulder starts at the
 * road, and the runoff with its surface and width starts behind the shoulder. */
export interface Edge {shoulder?: number; shoulderSurface?: EdgeSurface; surface?: EdgeSurface; width?: number; kerb?: boolean; barrier?: boolean}
export interface Edges {left?: Edge; right?: Edge}
export type Side = keyof Edges;
export type Sides = Side | "both";
export const SIDES = ["left", "right"] as const;
/** Metres of asphalt before the runoff. A car that has broken down stands clear of the road on 3 m. */
export const SHOULDER_WIDTH = [0, 10] as const;
/** Metres of runoff. 40 m is a wide circuit runoff. */
export const EDGE_WIDTH = [0, 40] as const;
/** Width of an entered surface where the design has no strip of its own. */
export const PLAIN_WIDTH = 6;

export const chosenSides = (sides: Sides) => sides === "both" ? SIDES : [sides];

/** The fields that choose their side of the road on their own. */
export type EdgeGroup = "shoulder" | "equipment";

/** Change one field or several on the chosen sides in a single edit. Undefined restores the automatic value. Pure. */
export function setEdge(plan: Layout, sections: number | readonly number[], sides: Sides, change: Edge): Layout {
  const keys = Object.keys(change) as (keyof Edge)[], chosen = chosenSides(sides);
  let nodes: Knot[] | undefined;
  for (const i of typeof sections === "number" ? [sections] : sections) {
    const p = plan.nodes[i];
    if (chosen.every(side => keys.every(key => p.edges?.[side]?.[key] === change[key]))) continue;
    const edges: Edges = {...p.edges};
    for (const side of chosen) {
      const entries = Object.entries({...edges[side], ...change}).filter(([, value]) => value !== undefined);
      if (entries.length) edges[side] = Object.fromEntries(entries);
      else delete edges[side];
    }
    nodes ??= plan.nodes.slice();
    nodes[i] = {...p, edges};
    if (!edges.left && !edges.right) delete nodes[i].edges;
  }
  return nodes ? {...plan, nodes} : plan;
}

/** The entered values of the chosen side, or those that both sides share. Pure. */
export function edgeOf(plan: Layout, i: number, sides: Sides): Edge {
  const {left = {}, right = {}} = plan.nodes[i].edges ?? {};
  if (sides !== "both") return sides === "left" ? left : right;
  return Object.fromEntries(Object.entries(left).filter(([key, value]) => right[key as keyof Edge] === value));
}

/** The same ground seen by a driver coming the other way. Pure. */
export const mirrored = (edges?: Edges): Edges | undefined =>
  edges && {...edges.right && {left: edges.right}, ...edges.left && {right: edges.left}};

const within = (v: unknown, [min, max]: readonly number[]) => v === undefined || Number.isFinite(v) && (v as number) >= min && (v as number) <= max;

/** Pure. */
export function validEdges(edges: Edges) {
  return !!edges && typeof edges === "object" && !Array.isArray(edges) && Object.entries(edges).every(([side, edge]: [string, Edge]) =>
    SIDES.includes(side as Side) && !!edge && typeof edge === "object" &&
    [edge.surface, edge.shoulderSurface].every(v => v === undefined || EDGE_SURFACES.includes(v)) &&
    within(edge.shoulder, SHOULDER_WIDTH) && within(edge.width, EDGE_WIDTH) &&
    [edge.kerb, edge.barrier].every(v => v === undefined || typeof v === "boolean"));
}
