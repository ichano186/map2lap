import catalog from "../../assets/music/designs.json";
import type {DesignLayer} from "./studio/fastDesign";

// The production kit builder validates this same file in track.songdesign before packing assets.
// Derive the ID union from its keys, keeping layouts and UI choices on the same IDs.
export type SongDesign=keyof typeof catalog.worlds;
export type Kind="front"|"building"|"grove"|"stone"|"pasture"|"air"|"verge";
type Scatter={kind:Kind;spacing:number;scale?:number} & (
  {models:string[];runoff?:never} | {runoff:Record<string,[count:number,subject:DesignLayer]>;models?:never}
);
type Structure=keyof typeof catalog.structures;
interface Recipe {
  name:string;
  group:string;
  sky:string|null;
  illustration:{shape:string;colours:string[]};
  terrain:{palette:string[];pattern?:"lava"|"ocean"|"city"|"desert";foundations?:string};
  rail?:string;
  barriers?:string[];
  firstBarrier?:number;
  lamp?:string;
  gate:keyof typeof catalog.gates;
  pit:keyof typeof catalog.pits;
  stand?:string;
  structures:{type:Structure;models?:string[];lamps?:string[];encounter?:number;
    crowns?:string[];roofs?:string[];equipment?:string[]};
  herd?:{min:number;max:number;maxSlope:number};
  assemblies?:Record<string,string[]>;
  effects:{source?:string;fireflies?:{spacing:number;offset:number}};
  layers:Scatter[];
  subjects?:Partial<Record<DesignLayer,string[]>>;
  labels?:Partial<Record<DesignLayer,string>>;
}
interface Pit {garage:string;wall:string;slots:number;side?:string;work?:string}

export const worlds=catalog.worlds as Record<SongDesign,Recipe>;
export const dimensions=catalog.course;
export const worldIds=Object.keys(worlds) as SongDesign[];
export const gates=catalog.gates;
export const pits:Record<Recipe["pit"],Pit>=catalog.pits;
export const modelEffects=catalog.modelEffects;

/** Only enclosed sections and open shipyards reserve repeated spans along the guide. Pure. */
export function hasSpans(type:Structure) {
  return catalog.structures[type].spans;
}
