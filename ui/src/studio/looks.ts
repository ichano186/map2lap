import {gates, pits, stands} from "../designCatalog";

export type GateStyle = keyof typeof gates;
export type PitStyle = keyof typeof pits;
export type StandStyle = keyof typeof stands;
/** What the start arch and the pit buildings look like. Without a value they follow the design, and on a drawing without one they are those of
 * Grand Prix. "none" leaves the buildings out. The asphalt of the pits belongs to the road and stays. * stand: the grandstand across from the pits. Without a value only a design brings one. noStand: the author wants none, or has taken it up as an
 * object of their own. The design still plans it, so the landscape around stays as it is, and the style is kept beside it. */
export interface Looks {
  /** The scenery pack provides the default gantry. A chosen style or a design replaces it. */
  originalGate?: true;
  gate?: GateStyle | "none"; pit?: PitStyle | "none"; stand?: StandStyle; noStand?: true;
}

export const projectGate=(looks?:Looks)=>!!looks?.originalGate && looks.gate===undefined;

/** Named after the design that a style comes from. The planets share one. */
export const GATE_STYLES: readonly (readonly [GateStyle, string])[] = [["jet", "Standard"], ["alpine", "Alpine"], ["amalfi", "Amalfi"], ["beco", "Favelas"],
  ["grandprix", "Grand Prix"], ["halong", "Ha Long"], ["medina", "Morocco"], ["norway", "Norway"], ["redwood", "Redwood"], ["touge", "Touge"]];
export const PIT_STYLES: readonly (readonly [PitStyle, string])[] = GATE_STYLES.map(([key, name]) => [key === "jet" ? "standard" : key, name]);

export const STAND_STYLES: readonly (readonly [StandStyle, string])[] = [["standard", "Standard"], ["alpine", "Alpine"], ["amalfi", "Amalfi"], ["beco", "Favelas"], ["grandprix", "Grand Prix"],
  ["halong", "Ha Long"], ["medina", "Morocco"], ["norway", "Norway"], ["redwood", "Redwood"], ["touge", "Touge"]];

/** Pure. */
export const validLooks = (looks: Looks) => !!looks && typeof looks === "object" && !Array.isArray(looks) &&
  (looks.originalGate === undefined || looks.originalGate === true) &&
  (looks.gate === undefined || looks.gate === "none" || Object.hasOwn(gates, looks.gate)) && (looks.pit === undefined || looks.pit === "none" || Object.hasOwn(pits, looks.pit)) &&
  (looks.stand === undefined || Object.hasOwn(stands, looks.stand)) && (looks.noStand === undefined || looks.noStand === true);
