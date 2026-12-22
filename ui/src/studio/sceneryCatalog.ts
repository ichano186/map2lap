import type {SongDesign} from "../musicSettings";

export interface PreviewModel {
  size: [number,number,number];
  bottom: number;
  data: string; // Nine bytes of normalised XYZ positions and three sRGB bytes per face.
  uv?: string;
  sheet?: string;
}
export type ModelBank=Record<string,PreviewModel>;

export type Kind="front"|"building"|"grove"|"stone"|"pasture"|"air"|"verge";
export interface Layer {
  kind:Kind;
  spacing:number;
  keys:string[];
  scale:number;
}
interface World {
  rail:string;
  lamp?:string;
  layers:Layer[];
}

/** Spacing in metres along each road edge for frontages and verge props, across the land otherwise.
 * Multipliers retain the proportions of the song kits, including the much larger orbital scenery. Pure. */
const layer=(kind:Kind,spacing:number,keys:string,scale=1):Layer=>({kind,spacing,keys:keys.split(" "),scale});

export const SCENERY:Record<SongDesign,World>={
  alpine:{
    rail:"streets:alpine",
    layers:[
      layer("building",210,"alpine_church alpine_chapel"),
      layer("front",49,"alpine_farmhouse alpine_barn alpine_hut"),
      layer("building",78,"alpine_farmhouse alpine_hut alpine_barn"),
      layer("verge",76,"alpine_tractor alpine_haystack"),
      layer("pasture",115,"alpine_cowgraze alpine_cowstand"),
      layer("grove",11,"tree/spruce tree/fir tree/spruce tree/maple",.83),
      layer("stone",39,"alpine_boulder",1.65),
    ],
  },
  favelas:{
    rail:"streets:favelas",lamp:"streets:rio_post",
    layers:[
      layer("front",12,"favelas:casa1lod favelas:loja1lod favelas:casa4lod favelas:casa5lod"),
      layer("verge",33,"beco:kiosklod beco:cafelod beco:motolod"),
      layer("building",22,"favelas:laje0lod favelas:casa1lod favelas:casa7lod"),
      layer("building",13,"favelas:morro5 favelas:morro3 favelas:morro6"),
      layer("grove",28,"rainforest:palm rainforest:treefern",.75),
    ],
  },
  halong:{
    rail:"halong_rail:halong",lamp:"halong:lamp",
    layers:[
      layer("front",16,"halong:tube1 halong:tube3 halong:merchant1 halong:tube5 halong:merchant3"),
      layer("verge",40,"halong:stall1 halong:stall4 halong:shrine"),
      layer("building",62,"halong_karst:domefar halong_karst:stackfar halong_karst:needlefar halong_karst:finfar",.6),
      layer("building",120,"halong:pagoda halong:temple halong:stilt1"),
      layer("pasture",90,"halong_buffalograze halong_buffalostand"),
      layer("grove",22,"rainforest:palm rainforest:treefern",.6),
    ],
  },
  morocco:{
    rail:"streets:morocco",lamp:"streets:medina_post",
    layers:[
      layer("building",154,"medina:mosque medina:kasbah"),
      layer("front",15,"medina:rose medina:ochre medina:riad medina:tower0 medina:adobe0"),
      layer("verge",22,"souk:spices souk:rugs medina:lantern"),
      layer("building",26,"medina:adobe0 medina:ochre medina:rose medina:tower0"),
      layer("grove",22,"rainforest:palm",.65),
      layer("stone",24,"medina:aloe",2.4),
    ],
  },
  city:{
    rail:"rail_panel",lamp:"sodium",
    layers:[
      layer("front",18,"shophouses#0 shophouses#1 tenements#0 tenements#3"),
      layer("building",33,"towers#0 towers#1 towers#2 towers#3"),
      layer("building",24,"tenements#1 tenements#2 shophouses#2"),
      layer("grove",28,"tree/maple",.52),
    ],
  },
  space:{
    rail:"rail_twin",
    layers:[
      layer("air",185,"orbit/station-far",.13),
      layer("building",135,"orbital:cradle",.77),
      layer("air",97,"orbital:carrier",.8),
      layer("air",48,"orbit/rock1 orbit/rock2",.32),
      layer("stone",22,"orbit/rock1 orbit/rock2",.13),
    ],
  },
  alien:{
    rail:"barriers:alien_crystals_1",
    layers:[
      layer("grove",56,"mycelium:canopy mycelium:bell"),
      layer("stone",33,"mycelium:spire mycelium:frond"),
      layer("grove",16,"mycelium:lantern mycelium:bell mycelium:frond",.63),
      layer("verge",18,"mycelium:lantern",.38),
    ],
  },
  ice:{
    rail:"barriers:ice_bank_1",
    layers:[
      layer("stone",183,"ice:arch",.57),
      layer("building",134,"polar:station",.82),
      layer("building",87,"polar:dish"),
      layer("stone",40,"ice:serac"),
      layer("stone",19,"ice:rubble",.69),
    ],
  },
  lava:{
    rail:"barriers:lava_basalt_1",
    layers:[
      layer("stone",230,"lava:caldera",.24),
      layer("stone",85,"lava:ridge",.78),
      layer("stone",44,"lava:basalt"),
      layer("stone",18,"lava:scoria",.71),
    ],
  },
  desert:{
    rail:"barriers:desert_adobe_1",
    layers:[
      layer("stone",58,"wasteland:mesa wasteland:butte"),
      layer("building",76,"wasteland:pump wasteland:tank"),
      layer("verge",63,"wasteland:wreck wasteland:thorn"),
      layer("stone",18,"wasteland:thorn wasteland:scree",.8),
    ],
  },
  jungle:{
    rail:"barriers:jungle_fence_1",
    layers:[
      layer("front",68,"rainforest:longhouse rainforest:roundhouse"),
      layer("grove",42,"rainforest:kapok rainforest:raintree"),
      layer("grove",14,"rainforest:palm rainforest:treefern rainforest:areca",.86),
      layer("grove",10,"jungle:fern rainforest:treefern",.44),
    ],
  },
  ocean:{
    rail:"rail_panel",
    layers:[
      layer("air",126,"ocean:whale ocean:manta",1.35),
      layer("air",66,"ocean:shark ocean:turtle ocean:manta",.8),
      layer("stone",40,"ocean:spire ocean:coral"),
      layer("grove",17,"ocean:kelp ocean:coral ocean:sponge",.68),
    ],
  },
};

/** The bundler and worker select the very same models. Pure. */
export function worldModels(world:SongDesign) {
  const {rail,lamp,layers}=SCENERY[world];
  return new Set([rail,...(lamp ? [lamp] : []),...layers.flatMap(l=>l.keys)]);
}
