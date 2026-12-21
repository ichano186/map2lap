import type {SongDesign} from "../musicSettings";

/** A separate seed lets the user rearrange scenery without reshaping a single hill. */
export interface FastDesign {
  world: SongDesign;
  seed: number;
  density: number;
  roadside: boolean;
}

export const DESIGN_LIMITS = {seed:[1,9999],density:[0,200]} as const;
export const DEFAULT_DESIGN = {seed:1,density:100,roadside:true};
