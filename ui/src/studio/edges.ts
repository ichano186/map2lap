import type {Knot, Layout} from "./layout";

export const EDGE_SURFACES = ["asphalt", "gravel", "grass"] as const;
export type EdgeSurface = typeof EDGE_SURFACES[number];
/** What the author fixed beside one side of a section. Whatever is missing stays automatic. */
export interface Edge {surface?: EdgeSurface; width?: number; kerb?: boolean; barrier?: boolean}
export interface Edges {left?: Edge; right?: Edge}
export type Side = keyof Edges;
export type Sides = Side | "both";
export const SIDES = ["left", "right"] as const;
/** Metres beside the road. 40 m is a wide circuit runoff. */
export const EDGE_WIDTH = [0, 40] as const;
/** Width of an entered surface where the design has no strip of its own. */
export const PLAIN_WIDTH = 6;

const chosen = (sides: Sides) => sides === "both" ? SIDES : [sides];

/** Change the entered values on one side or both. Undefined makes a value automatic again. Pure. */
export function setEdge(plan: Layout, i: number, sides: Sides, change: Edge): Layout {
  const edges: Edges = {...plan.nodes[i].edges};
  for (const side of chosen(sides)) {
    const entries = Object.entries({...edges[side], ...change}).filter(([, value]) => value !== undefined);
    if (entries.length) edges[side] = Object.fromEntries(entries);
    else delete edges[side];
  }
  const node = {...plan.nodes[i], edges};
  // A section without any entered value looks in the file as if it had never had one.
  if (!edges.left && !edges.right) delete (node as Knot).edges;
  return {...plan, nodes: plan.nodes.map((p, k) => k === i ? node : p)};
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

/** Pure. */
export function validEdges(edges: Edges) {
  return !!edges && typeof edges === "object" && !Array.isArray(edges) && Object.entries(edges).every(([side, edge]: [string, Edge]) =>
    SIDES.includes(side as Side) && !!edge && typeof edge === "object" &&
    (edge.surface === undefined || EDGE_SURFACES.includes(edge.surface)) &&
    (edge.width === undefined || Number.isFinite(edge.width) && edge.width >= EDGE_WIDTH[0] && edge.width <= EDGE_WIDTH[1]) &&
    [edge.kerb, edge.barrier].every(v => v === undefined || typeof v === "boolean"));
}
