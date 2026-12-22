import type {SongDesign} from "../musicSettings";
import type {GeneratedTerrain} from "./landscape";

export const LAYER_NAMES={
  vegetation:"Vegetation",buildings:"Buildings",animals:"Animals",rocks:"Rocks",props:"Props",aircraft:"Aircraft",
  edges:"Road edges",barriers:"Barriers",lights:"Streetlights",pits:"Pits & stands",gates:"Gates & signs",tunnels:"Tunnels",
} as const;
export type DesignLayer=keyof typeof LAYER_NAMES;

/** A separate seed lets the user rearrange scenery without reshaping a single hill. */
export interface FastDesign {
  world: SongDesign;
  seed: number;
  density: number;
  roadside: boolean;
  generated?: GeneratedTerrain;
  savedTerrains?: Partial<Record<SongDesign,GeneratedTerrain>>;
  /** Older projects show all layers. Store only explicit exclusions. */
  hidden?: DesignLayer[];
}

export const DESIGN_LIMITS = {seed:[1,9999],density:[0,200]} as const;
export const DEFAULT_DESIGN = {seed:1,density:100,roadside:true};
