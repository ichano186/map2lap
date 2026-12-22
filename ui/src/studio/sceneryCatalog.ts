import type {SongDesign} from "../musicSettings";

export interface ModelSize {
  size: [number,number,number];
  bottom: number;
  origin?: [number,number,number];
}
export type ModelSizes=Record<string,ModelSize>;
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

const roles=(asset:string,keys:string)=>keys.split(" ").map(key=>asset+":"+key).join(" ");
const series=(prefix:string,n:number)=>Array.from({length:n},(_,i)=>prefix+i).join(" ");

/** The runoff kit has three shapes per prop. Keep the variant in the seed's choice of model. Pure. */
function runoff(world:SongDesign,keys:string):Layer {
  const names=keys.split(" ").flatMap(key=>[1,2,3].map(n=>world+"_"+key+"_"+n));
  return layer("verge",11,roles("runoff",names.join(" ")));
}

const shops=series("shophouses#",5),apartments=series("tenements#",5);
const casas=series("favelas:casa",8),flats=series("favelas:laje",4);
const medina=roles("medina","rose ochre indigo riad blue peach rif fondouk mint dar saffron azure citrus almond");
const ksar=series("medina:adobe",4)+" "+series("medina:tower",4);

export const SCENERY:Record<SongDesign,World>={
  alpine:{
    rail:"streets:alpine",
    layers:[
      layer("building",210,"alpine_church alpine_chapel"),
      layer("front",49,"alpine_farmhouse alpine_barn alpine_hut alpine_inn"),
      layer("building",78,"alpine_farmhouse alpine_hut alpine_barn alpine_beehouse"),
      layer("verge",62,"alpine_tractor alpine_haystack alpine_trough alpine_woodpile"),
      layer("pasture",115,"alpine_cowgraze alpine_cowstand alpine_cowlie alpine_sheep alpine_sheepgraze alpine_lamb"),
      layer("grove",11,"tree/spruce tree/fir tree/spruceb tree/firb tree/maple tree/ash",.83),
      layer("stone",39,"alpine_boulder alpine_boulderflat alpine_boulders",1.65),
      layer("verge",31,"alpine_cross alpine_signpost alpine_fence alpine_fence"),
      layer("grove",29,"alpine_arnica alpine_bells alpine_daisies"),
      layer("air",365,"alpine_balloon alpine_glider alpine_buzzard"),
    ],
  },
  favelas:{
    rail:"streets:favelas",lamp:"streets:rio_post",
    layers:[
      layer("front",12,casas+" "+series("favelas:loja",8)),
      layer("verge",24,roles("beco","kiosk cafe moto fruit scooter laundry mural pots shutter steps")),
      layer("verge",15,roles("beco","bin board bollard crates hydrant pier pole")),
      layer("building",22,flats+" "+casas),
      layer("building",13,series("favelas:morro",8)),
      layer("grove",28,"rainforest:palm rainforest:treefern",.75),
    ],
  },
  morocco:{
    rail:"streets:morocco",lamp:"streets:medina_post",
    layers:[
      layer("building",154,"medina:mosque medina:kasbah medina:bab"),
      layer("front",15,medina+" "+ksar),
      layer("verge",21,"souk:spices souk:rugs souk:produce souk:ceramics souk:flowers medina:lantern medina:pergola"),
      layer("verge",42,"souk:fountain medina:waystone medina:shingle"),
      layer("building",26,ksar+" "+medina),
      layer("grove",22,"rainforest:palm",.65),
      layer("stone",24,"medina:aloe souk:agave souk:oleander souk:broom",1.7),
    ],
  },
  city:{
    rail:"rail_panel",lamp:"sodium",
    layers:[
      layer("front",18,shops+" "+apartments),
      layer("building",33,series("towers#",4)),
      layer("building",24,apartments+" "+shops),
      layer("grove",28,"tree/maple",.52),
    ],
  },
  space:{
    rail:"rail_twin",
    layers:[
      layer("air",185,"orbit/station orbital:wheel orbit/monolith",.13),
      layer("building",135,"orbital:cradle",.77),
      layer("air",97,"orbital:carrier orbital:mirror",.8),
      layer("air",48,"orbit/rock1 orbit/rock2 orbit/rock3 orbital:debris orbital:geode",.32),
      layer("stone",22,"orbit/rock1 orbit/rock2 orbit/rock3",.13),
    ],
  },
  alien:{
    rail:"barriers:alien_crystals_1",
    layers:[
      layer("air",170,"mycelium:medusa"),
      layer("building",115,roles("mycelium","skull horns nursery obelisk reef relic ribs shelf")),
      layer("grove",56,roles("mycelium","canopy bell chalice crook halo")),
      layer("stone",33,roles("mycelium","spire frond tendrils veil")),
      layer("grove",16,"mycelium:lantern mycelium:bell mycelium:frond",.63),
      layer("verge",18,"mycelium:lantern",.38),
      runoff("alien","bubbles crystal moss mushrooms pods ribs shards"),
    ],
  },
  ice:{
    rail:"barriers:ice_bank_1",
    layers:[
      layer("stone",183,"ice:arch ice:front polar:freighter",.57),
      layer("building",134,"polar:station",.82),
      layer("building",87,"polar:dish polar:geyser"),
      layer("stone",40,"ice:serac"),
      layer("stone",19,"ice:rubble",.69),
      runoff("ice","beacon chunks clods icicles pole puddle rock serac slabs snowpile"),
    ],
  },
  lava:{
    rail:"barriers:lava_basalt_1",
    layers:[
      layer("stone",230,"lava:caldera",.24),
      layer("stone",85,"lava:ridge",.78),
      layer("stone",44,"lava:basalt"),
      layer("stone",18,"lava:scoria",.71),
      runoff("lava","ash boulder crack ember pumice slag tongue vent"),
    ],
  },
  desert:{
    rail:"barriers:desert_adobe_1",
    layers:[
      layer("stone",58,"wasteland:mesa wasteland:butte wasteland:ridgeback"),
      layer("building",76,roles("wasteland","pump tank column still flare")),
      layer("verge",63,"wasteland:wreck wasteland:thorn"),
      layer("stone",18,"wasteland:thorn wasteland:scree",.8),
      runoff("desert","bones boulders cactus cone drum jerrycan oil scrap tumbleweed tyres wreck"),
    ],
  },
  jungle:{
    rail:"barriers:jungle_fence_1",
    layers:[
      layer("front",68,roles("rainforest","longhouse roundhouse granary lodge market hall")),
      layer("grove",42,roles("rainforest","kapok kapok_wide kapok_fork raintree")+" jungle:banyan jungle:grove"),
      layer("grove",14,roles("rainforest","palm treefern areca thicket fringe heliconia"),.86),
      layer("grove",10,roles("jungle","bloom fan flame screw canopy orchid ginger bamboo grass fern monstera rosette"),.44),
      runoff("jungle","bamboo banana boulder bundle coconuts crate ferns leaves puddle roots termites"),
    ],
  },
  ocean:{
    rail:"rail_panel",
    layers:[
      layer("air",126,"ocean:whale ocean:manta",1.35),
      layer("air",66,roles("ocean","shark turtle manta hammerhead octopus mola barracuda"),.8),
      layer("air",46,roles("ocean","bannerfish shoal tang sardine bubble")),
      layer("building",94,roles("oceanpass","anchor anemones antenna bow chimney frames lock pod ventfield")),
      layer("stone",40,roles("ocean","spire coral buoys buttress cable container pipes")),
      layer("grove",17,roles("ocean","kelp coral sponge seagrass"),.68),
      runoff("ocean","anemone buoy coral float rope scallops sponges stars tank"),
    ],
  },
};

/** A material role is only useful as part of its matching support, roof or moving assembly. */
const gates:Partial<Record<SongDesign,string[]>>={
  alpine:["alpine_gate:tower","alpine_gate:beam","alpine_gate:board"],
  morocco:["medina:racegate","medina:turnleft","medina:turnright"],
  favelas:["beco:gantry","beco:pier"],
};
const roads:Partial<Record<SongDesign,string[]>>={
  city:series("overhead#",4).split(" "),
  jungle:["canopy:bridge","canopy:vine","canopy:tree"],
  ocean:["oceanpass:reefarch","oceanpass:rockgate"],
  desert:roles("wasteland","glass truss pipes shade gate crane header vents beam crank link").split(" "),
};
const alternate:Partial<Record<SongDesign,string>>={
  desert:"drums",alien:"growth",ice:"fence",jungle:"wall",lava:"shield",
};

export function railOptions(world:SongDesign) {
  const {rail}=SCENERY[world],other=alternate[world];
  if (!other) return [[rail]];
  return [rail.slice(0,-1),"barriers:"+world+"_"+other+"_"].map(base=>[1,2,3,"cap"].map(n=>base+n));
}

export function railModel(key:string,world:SongDesign) {
  return key===SCENERY[world].rail || key.startsWith("barriers:") || key==="pitwall" || key==="alpine_pitwall";
}

function fixtures(world:SongDesign) {
  const shared=[...railOptions(world).flat(),...(roads[world] ?? [])];
  if (world==="alpine") return shared.concat(gates.alpine!,
    ["alpine_grandstand","alpine_pitlane:pair","alpine_pitstand","alpine_pitwall"]);
  shared.push("pitwall");
  if (world!=="ocean") shared.push("grandstand");
  if (world==="morocco" || world==="favelas") return shared.concat(gates[world]!,
    ["streets:work","streets:sconce",world==="morocco" ? "medina:garage" : "beco:garage"]);
  shared.push("pitlane:pair","jet:case","jet:rotor");
  if (world==="space") shared.push("lamp_wing","lamp_twin");
  if (world==="city") shared.push("tunnel_lit:glass","portal","fan:case","fan:spinner");
  if (world==="ice") shared.push("glacier:mount","glacier:rotor");
  if (world==="desert") shared.push("vault_desert:mount","vault_desert:rotor");
  return shared;
}

/** The bundler and worker select the very same models. Pure. */
export function worldModels(world:SongDesign) {
  const {rail,lamp,layers}=SCENERY[world];
  return new Set([...fixtures(world),rail,...(lamp ? [lamp] : []),...layers.flatMap(l=>l.keys)]);
}
