import {gates, pits} from "../designCatalog";

export type GateStyle = keyof typeof gates;
export type PitStyle = keyof typeof pits;
/** What the start arch and the pit buildings look like. Without a value they follow the design, and on a drawing without one they are those of
 * Grand Prix. "none" leaves the buildings out. The asphalt of the pits belongs to the road and stays. */
export interface Looks {gate?: GateStyle | "none"; pit?: PitStyle | "none"}

/** Named after the design that a style comes from. The planets share one. */
export const GATE_STYLES: readonly (readonly [GateStyle, string])[] = [["jet", "Standard"], ["alpine", "Alpine"], ["amalfi", "Amalfi"], ["beco", "Favelas"],
  ["grandprix", "Grand Prix"], ["halong", "Ha Long"], ["medina", "Morocco"], ["norway", "Norway"], ["redwood", "Redwood"], ["touge", "Touge"]];
export const PIT_STYLES: readonly (readonly [PitStyle, string])[] = GATE_STYLES.map(([key, name]) => [key === "jet" ? "standard" : key, name]);

/** Pure. */
export const validLooks = (looks: Looks) => !!looks && typeof looks === "object" && !Array.isArray(looks) &&
  (looks.gate === undefined || looks.gate === "none" || Object.hasOwn(gates, looks.gate)) && (looks.pit === undefined || looks.pit === "none" || Object.hasOwn(pits, looks.pit));
