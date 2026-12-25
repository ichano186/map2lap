import type {SongDesign} from "../musicSettings";
import type {DesignEdges} from "./dress";
import type {GeneratedTerrain} from "./landscape";

export const SCENERY_NAMES={
  vegetation:"Vegetation",buildings:"Buildings",animals:"Animals",rocks:"Rocks",props:"Props",aircraft:"Aircraft",
} as const;
export type SceneryLayer=keyof typeof SCENERY_NAMES;
export const LAYER_NAMES={
  ...SCENERY_NAMES,
  shoulders:"Shoulders",runoff:"Runoff",kerbs:"Kerbs",sidewalk:"Sidewalk",barriers:"Barriers",lights:"Streetlights",pits:"Pits & stands",gates:"Gates & signs",tunnels:"Tunnels",
} as const;
export type DesignLayer=keyof typeof LAYER_NAMES;
/** What a design lays beside the road. Older files have one switch for all of it, named "edges". */
export const EDGE_LAYERS=["shoulders","runoff","kerbs","sidewalk"] as const satisfies DesignLayer[];

/** A separate seed lets the user rearrange scenery without reshaping a single hill. */
export interface FastDesign {
  world: SongDesign;
  seed: number;
  density: number;
  /** Absolute percentages. Unset subjects follow the overall density. */
  layerDensity?: Partial<Record<SceneryLayer,number>>;
  /** Keep the original scatter and reservations when the overall slider moves under an override. */
  densityBase?: number;
  roadside: boolean;
  edges?: DesignEdges;
  generated?: GeneratedTerrain;
  savedTerrains?: Partial<Record<SongDesign,GeneratedTerrain>>;
  /** Older projects show all layers. Store only explicit exclusions. */
  hidden?: DesignLayer[];
}

export const DESIGN_LIMITS = {seed:[1,9999],density:[0,200]} as const;
export const DEFAULT_DESIGN = {seed:1,density:100,roadside:true};

/** An empty design can still grow one subject at its normal density. Pure. */
export function densityBase(design:FastDesign) {
  return design.densityBase ?? (design.density || DEFAULT_DESIGN.density);
}

/** Keep pinned subjects in the same places while changing the other groups.
 * A plain overall edit uses the world's original density rules. Pure. */
export function setSceneryDensity(design:FastDesign,density:number):FastDesign {
  const next={...design,density};
  const base=densityBase(design);
  if (design.layerDensity && density!==base) next.densityBase=base;
  else delete next.densityBase;
  return next;
}

/** One percentage per subject. Resetting the last one removes the overrides.
 * Keep the same scatter until the next overall edit, even after a reset. Pure. */
export function setLayerDensity(design:FastDesign,layer:SceneryLayer,value?:number):FastDesign {
  const next={...design},entries={...design.layerDensity};
  if (value===undefined) delete entries[layer];
  else entries[layer]=value;
  if (Object.keys(entries).length) next.layerDensity=entries;
  else delete next.layerDensity;
  return next;
}
