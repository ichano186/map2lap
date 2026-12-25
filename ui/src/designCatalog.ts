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
export interface StreetCrossing {
  key:string;
  halfOpening:number;
  repeat?:{from:number;every:number;leave:number};
}
interface Recipe {
  name:string;
  group:string;
  sky:string|null;
  illustration:{shape:string;colours:string[]};
  terrain:{palette:string[];pattern?:"lava"|"ocean"|"city"|"desert";foundations?:string};
  road:{material:"cassette"|"alpine"|"favelas"|"halong"|"amalfi"|"norway"|"redwood"|"touge"|"grandprix";shoulder?:"alpine";wet:boolean;gravel:"sand"|"silent"|"gravel"|"trap"};
  rail?:string;
  roadsideRail?:string;
  barriers?:string[];
  firstBarrier?:number;
  lamp?:string;
  gate:keyof typeof catalog.gates;
  pit:keyof typeof catalog.pits;
  stand?:string;
  structures:{type:Structure;models?:string[];lamps?:string[];encounter?:number;crossings?:StreetCrossing[];
    crowns?:string[];roofs?:string[];equipment?:string[]};
  herd?:{min:number;max:number;maxSlope:number};
  assemblies?:Record<string,string[]>;
  effects:{source?:string;fireflies?:{spacing:number;offset:number}};
  layers:Scatter[];
  subjects?:Partial<Record<DesignLayer,string[]>>;
  labels?:Partial<Record<DesignLayer,string>>;
}
interface Pit {garage:string;wall:string;slots:number;side?:string;work?:string;teams?:string[]}

export const worlds=catalog.worlds as Record<SongDesign,Recipe>;
type FarmSite=[radius:number,band:[number,number],gap:number,count:number];
const alpine=catalog.worlds.alpine.song;
export const alpineFarms=alpine.farms as Record<keyof typeof alpine.farms,FarmSite>;
export const cowPoses=alpine.poses;
// These quantities, growth bands and model roles are the inputs used by the Song
// landscapes. The Studio worker can read them offline without importing any audio data.
export const medina=catalog.worlds.morocco.song;
export const rainforest=catalog.worlds.jungle.song;
type Species=[role:string,low:number,high:number];
export const tijuca=catalog.worlds.favelas.song as {canopy:Species[];understory:Species[]};
export const glaciers=catalog.worlds.ice.song.scatter;
export const outcrops=catalog.worlds.lava.song.outcrops;
export const mycelium=catalog.worlds.alien.song;
export const aquarium=catalog.worlds.ocean.song;
export const dimensions=catalog.course;
export const worldIds=Object.keys(worlds) as SongDesign[];
export const gates=catalog.gates;
export const pits:Record<Recipe["pit"],Pit>=catalog.pits;
/** The grandstands, by the style that an author can choose. */
export const stands={standard:"grandstand",alpine:"alpine_grandstand",amalfi:"amalfi_grandstand",beco:"beco_grandstand",grandprix:"grandprix:grandstand",halong:"halong_grandstand",
  medina:"medina_grandstand",norway:"norway_grandstand",redwood:"redwood_grandstand",touge:"touge_grandstand"} as const;
/** Length and depth of each grandstand in metres, as its model has them. The land is shaped before the models are at hand. */
export const standGround:Record<keyof typeof stands,readonly [number,number]>={standard:[113.1,14.4],alpine:[75.1,11.4],amalfi:[72.3,12.4],beco:[73.1,10.9],grandprix:[49.3,17.1],
  halong:[73.7,12.7],medina:[72.2,12.1],norway:[71.6,12],redwood:[72.5,14.3],touge:[70.9,12.8]};
export const modelEffects=catalog.modelEffects;

/** Only enclosed sections and open shipyards reserve repeated spans along the guide. Pure. */
export function hasSpans(type:Structure) {
  return catalog.structures[type].spans;
}
