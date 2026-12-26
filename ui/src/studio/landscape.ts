import {worlds,type SongDesign} from "../designCatalog";
import {DEFAULT_DESIGN,type FastDesign} from "./fastDesign";
import type {Layout,OpenedLand} from "./layout";

/** What the whole land looks like before anything is painted on it. The grip stays that of grass. */
export const COVERS = ["grass","dry","earth","sand","stone","snow"] as const;
export type Ground = typeof COVERS[number];
/** One of them, and a colour as #rrggbb behind it that takes the place of its own. Grass where only a colour is given. */
export type Cover = Ground | `${Ground | ""}#${string}`;
const COVER = new RegExp("^("+COVERS.join("|")+")?(#[0-9a-f]{6})?$");
/** Pure. */
export const validCover = (cover:unknown) => typeof cover==="string" && !!cover && COVER.test(cover);
/** Pure. */
export function coverOf(cover:Cover="grass") {
  const [,ground="grass",colour]=COVER.exec(cover) ?? [];
  return {ground:ground as Ground,colour:colour as `#${string}` | undefined};
}

/** Pure. */
export const validColour = (colour:unknown) => typeof colour==="string" && /^#[0-9a-f]{6}$/.test(colour);
/** The rock of steep land, and a colour as #rrggbb that takes the place of its own. */
export const ROCKS = ["grey","rugged","limestone","dark","sandstone","red","lava","ice"] as const;
export type Rock = typeof ROCKS[number];
export interface CliffSettings {rock:Rock; colour?:`#${string}`}
export const DEFAULT_CLIFF:CliffSettings = {rock:"grey"};
/** Pure. */
export const validCliff = (cliff:CliffSettings) => !!cliff && ROCKS.includes(cliff.rock) && (cliff.colour===undefined || validColour(cliff.colour));

/** Dimensions in metres. A survey supplies the ground beneath this relief. */
export interface TerrainSettings {
  form: "flat" | "hills" | "ridges";
  width: number;
  /** Keep the full survey until the author sets a distance from the road. */
  widthEdited?: true;
  relief: number;
  scale: number;
  blend: number;
  seed: number;
  cover?: Cover;
  cliff?: CliffSettings;
}

export const DEFAULT_TERRAIN: TerrainSettings = {
  form:"hills", width:120, relief:28, scale:140, blend:26, seed:1,
};

// Keep a verge even on narrow layouts. The same two-kilometre reach is available
// on each side for a manual landform and for the hills of a design.
export const TERRAIN_LIMITS = {
  width:[20,2000], relief:[0,120], scale:[40,500], blend:[5,100], seed:[1,9999],
} as const;

/** Generated land belongs to its design. The author's manual terrain remains independently editable. */
export interface GeneratedTerrain extends Omit<TerrainSettings,"form"|"cover"|"cliff"|"widthEdited"> {
  form:SongDesign;
  enabled:boolean;
}
export type TerrainOptions=TerrainSettings | GeneratedTerrain;

// Reference relief and wavelength in metres at the Song landscape's natural proportions.
// The five escarpment worlds share songcliffs' 330 m first octave. City uses a street
// block. Space uses the height and reach of the asteroid belt around the open deck.
export const LANDSCAPES={
  alpine:{relief:490,scale:900,height:"Mountain height",spacing:"Ridge spacing",feature:"Alpine peaks and meadows"},
  favelas:{relief:430,scale:330,height:"Mountain height",spacing:"Dome spacing",feature:"Granite domes and hillside neighbourhoods"},
  morocco:{relief:380,scale:740,height:"Mountain height",spacing:"Ridge spacing",feature:"Atlas ridges, sand dunes and palm groves"},
  halong:{relief:300,scale:330,height:"Karst height",spacing:"Karst spacing",feature:"Limestone towers and jungle slopes"},
  amalfi:{relief:400,scale:420,height:"Mountain height",spacing:"Ridge spacing",feature:"Limestone slopes, villages and lemon terraces"},
  norway:{relief:435,scale:980,height:"Mountain height",spacing:"Ridge spacing",feature:"Snow mountains, spruce slopes and red cabins"},
  redwood:{relief:280,scale:480,height:"Hill height",spacing:"Hill spacing",feature:"Coast hills under tall forest"},
  touge:{relief:380,scale:420,height:"Mountain height",spacing:"Ridge spacing",feature:"Steep forested slopes and cedar woods"},
  grandprix:{relief:130,scale:700,height:"Hill height",spacing:"Hill spacing",feature:"Mown meadows and wooded hills"},
  desert:{relief:210,scale:330,height:"Mesa height",spacing:"Mesa spacing",feature:"Sandstone mesas, dunes and salt flats"},
  lava:{relief:240,scale:330,height:"Basalt height",spacing:"Ridge spacing",feature:"Basalt ridges and lava channels"},
  ice:{relief:320,scale:330,height:"Glacier height",spacing:"Shelf spacing",feature:"Ice shelves and fractured glaciers"},
  jungle:{relief:260,scale:330,height:"Hill height",spacing:"Hill spacing",feature:"Rainforest hills and low terraces"},
  alien:{relief:245,scale:330,height:"Spire height",spacing:"Spire spacing",feature:"Violet mounds and rocky spires"},
  ocean:{relief:65,scale:195,height:"Basin depth",spacing:"Reef spacing",feature:"Shallow reefs and a deep outer basin"},
  city:{relief:14,scale:108,height:"District rise",spacing:"Block size",feature:"Stepped city blocks and a skyline"},
  space:{relief:105,scale:780,height:"Belt height",spacing:"Belt radius",feature:"An open deck and asteroid belts"},
} satisfies Record<SongDesign,{relief:number;scale:number;height:string;spacing:string;feature:string}>;

/** Mountain worlds share the erosion and the four soil layers. The planets have a ground of their own. Pure. */
export const isEarth=(world:SongDesign)=>worlds[world].group==="Earth";

/** Leave the usual 600 m around the track. City blocks are closer, and only the
 * shoulder and the structural depth of the deck need solid ground in Space. Pure. */
export function worldDefaults(form:SongDesign):GeneratedTerrain {
  const {relief,scale}=LANDSCAPES[form];
  const width=form==="space" ? 9 : form==="city" ? 280 : 600;
  // The cut behind a Touge wall has to reach the back of the frame at 17 m.
  const blend=form==="space" ? 3 : form==="touge" ? 16 : 26;
  return {form,enabled:true,width,relief,scale,blend,seed:1};
}
export const DEFAULT_ALPINE=worldDefaults("alpine");

type Limits=Record<keyof typeof TERRAIN_LIMITS,readonly [number,number]>;
/** Preserve an open apron, a second mountain at maximum width and a resolvable first octave.
 * The deck needs room for the rails and lamps on its narrowest setting. Pure. */
export function worldLimits(world:SongDesign):Limits {
  const width=[world==="city" ? 80 : 250,TERRAIN_LIMITS.width[1]] as const;
  switch (world) {
    case "space": return {...TERRAIN_LIMITS,width:[5,32],blend:[1,12],relief:[0,450],scale:[220,1500]};
    case "city": return {...TERRAIN_LIMITS,width,relief:[0,45],scale:[40,300]};
    case "ocean": return {...TERRAIN_LIMITS,width,relief:[0,200],scale:[80,540]};
    case "alpine": case "morocco": case "norway": return {...TERRAIN_LIMITS,width,relief:[0,750],scale:[300,1800]};
    case "favelas": return {...TERRAIN_LIMITS,width,relief:[0,750],scale:[140,990]};
    default: return {...TERRAIN_LIMITS,width,relief:[0,450],scale:[140,850]};
  }
}

/** Carry the chosen mode to another world, keeping each edited recipe once. Pure. */
export function chooseWorld(design:FastDesign|undefined,world:SongDesign):FastDesign {
  if (!design) return {...DEFAULT_DESIGN,world};
  if (design.world===world) return design;
  const {generated:previous,savedTerrains,...rest}=design;
  if (!previous) return {...design,world};
  const bank={...savedTerrains,[previous.form]:previous};
  const generated={...bank[world] ?? worldDefaults(world),enabled:previous.enabled};
  delete bank[world];
  return {...rest,world,generated,savedTerrains:bank};
}

export function setGeneration(design:FastDesign,enabled:boolean):FastDesign {
  const {world,generated}=design;
  const land=generated?.form===world ? generated : worldDefaults(world);
  return {...design,generated:{...land,enabled}};
}

export function generatedTerrain(design?:FastDesign) {
  const land=design?.generated;
  return land?.enabled && land.form===design?.world ? land : undefined;
}

/** The land of an installed track that lies under the drawing, unless its design generates one. Pure. */
export const openedLand=({land,fastDesign}:{land?:OpenedLand;fastDesign?:FastDesign})=>generatedTerrain(fastDesign) ? undefined : land;

/** The survey stays in the Blueprint while a design generates its own terrain. Pure. */
export const measuredTerrain=({heightMap,fastDesign}:Pick<Layout,"heightMap"|"fastDesign">)=>generatedTerrain(fastDesign) ? undefined : heightMap;

/** Measured heights start without added hills. */
export const BUILT_TERRAIN:TerrainSettings={...DEFAULT_TERRAIN,form:"flat"};

/** Use the same saved variation in preview, GLB and AC, even with roadside objects hidden. Pure. */
export function terrainFor({terrain,fastDesign,land,heightMap}:Pick<Layout,"terrain"|"fastDesign"|"land"|"heightMap">):TerrainOptions {
  return generatedTerrain(fastDesign) ?? terrain ?? (land || heightMap ? BUILT_TERRAIN : DEFAULT_TERRAIN);
}

/** Repeatable lattice samples anchored in world metres, independent of the order of the road points. Pure. */
export function sample(x:number, z:number, seed:number) {
  let n = Math.imul(x,0x1f123bb5)^Math.imul(z,0x5f356495)^Math.imul(seed,0x6c8e9cf5);
  n = Math.imul(n^(n>>>16),0x7feb352d);
  n = Math.imul(n^(n>>>15),0x846ca68b);
  return (n^(n>>>16))/2147483648;
}

export const smooth = (t:number) => t*t*(3-2*t);

export function noise(x:number, z:number, seed:number) {
  const i=Math.floor(x), j=Math.floor(z);
  const u=smooth(x-i), v=smooth(z-j);
  const a=sample(i,j,seed), b=sample(i+1,j,seed);
  const c=sample(i,j+1,seed), d=sample(i+1,j+1,seed);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}

/** Broad slopes, smaller spurs and fine relief. Rotate each octave to avoid aligned ridges. Pure. */
export function reliefAt(x:number, z:number, {form,scale,relief,seed}:TerrainSettings) {
  if (form==="flat" || !relief) return 0;
  let u=(.8*x+.6*z)/scale, v=(.8*z-.6*x)/scale, total=0, amplitude=.7;
  for (let i=0;i<5;i++) {
    const n=noise(u,v,seed+i*17);
    total+=amplitude*(form==="ridges" ? .66-1.6*Math.abs(n) : n);
    const next=1.62*u+1.31*v;
    v=1.62*v-1.31*u;
    u=next;
    amplitude*=.43;
  }
  return total*relief;
}
