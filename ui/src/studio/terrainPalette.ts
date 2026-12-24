import {worldIds,worlds,type SongDesign} from "../designCatalog";
import {coverOf,DEFAULT_CLIFF,type CliffSettings,type Cover,type Ground,type Rock,type TerrainOptions,type TerrainSettings} from "./landscape";
import type {FastDesign} from "./fastDesign";
import type {Dye,GroundKit,SurfaceTile,TerrainSkin} from "./terrainSkin";

// Keep a third of the original tile's local contrast as grain. The rest of the
// colour comes from the basin, so deep water and fissures survive the multiplication.
export const PLANET_DETAIL=.34;

/** The vertical cut falls into shade below the topsoil. Planet colours are
 * display RGB, while the lit edge material expects linear colour. Pure. */
export function rimColours(rim:Uint32Array,tint?:Uint8Array) {
  const result=new Float32Array(rim.length*9);
  for (let i=0;i<rim.length;i++) {
    if (!tint) {
      result.set([.11,.12,.064, .14,.095,.055, .029,.025,.023],i*9);
      continue;
    }
    for (let j=0;j<3;j++) {
      const channel=(tint[4*rim[i]+j]/255)**2.2;
      result[9*i+j]=.009+.44*channel;
      result[9*i+j+3]=.012+.28*channel;
      result[9*i+j+6]=.006+.04*channel;
    }
  }
  return result;
}

export function panorama(world?:SongDesign) {
  return world ? worlds[world].sky ?? undefined : undefined;
}

// Low ground, high ground, bare rock and the earth of the underside. The shader works directly in display RGB.
const palettes=worldIds.map(id=>[id,worlds[id].terrain.palette.map(hex=>parseInt(hex.slice(1),16))]);
const colours=Object.fromEntries(palettes) as Record<SongDesign,number[]>;
const earth=0xb09c73;
/** Which design has the scan of a ground, and its mean colour. */
const grounds:Record<Ground,{world:SongDesign;texture:string;mean:number}>={
  grass:{world:"grandprix",texture:"grandprix_lawn",mean:0x4e622b}, dry:{world:"amalfi",texture:"amalfi_grass",mean:0x7b7643},
  earth:{world:"grandprix",texture:"grandprix_earth",mean:0x79684d}, sand:{world:"morocco",texture:"atlas_sand",mean:0xe1b27b},
  stone:{world:"alpine",texture:"alpine_scree",mean:0x8e877a}, snow:{world:"norway",texture:"norway_snow",mean:0xb0b7c3},
};
/** Which design has the scan of a rock, and the mean colour of that scan. Slopes too gentle for a wall show the colour alone. */
export const rocks:Record<Rock,{world:SongDesign;mean:number}>={
  grey:{world:"grandprix",mean:0x807a6d}, rugged:{world:"alpine",mean:0x8e887b}, limestone:{world:"amalfi",mean:0xab9c81}, dark:{world:"norway",mean:0x474c54},
  sandstone:{world:"morocco",mean:0xb76d4c}, red:{world:"desert",mean:0xaa5734}, lava:{world:"lava",mean:0x543a45}, ice:{world:"ice",mean:0x71b5d8},
};
/** The scan of a ground in the kit, and its mean colour. Pure. */
export function groundTile(kit:GroundKit|undefined,ground:Ground) {
  const {world,texture,mean}=grounds[ground],tile=kit?.[world]?.layers.find(t=>t.texture===texture);
  return tile && {tile,mean};
}
export const parsed=(colour:string)=>parseInt(colour.slice(1),16);
export const channels=(colour:number)=>[colour>>16,(colour>>8)&255,colour&255];
/** How bright a colour looks, as the shader and the export weigh it. Pure. */
export const brightness=([r,g,b]:ArrayLike<number> & Iterable<number>)=>.3*r+.59*g+.11*b;
/** Give a picture another colour and keep its light and dark places. Changes pixels. */
export function dyed(pixels:Uint8ClampedArray,{colour,mean}:Dye) {
  for (let i=0;i<pixels.length;i+=4) {
    const light=brightness(pixels.subarray(i,i+3))/mean;
    for (let j=0;j<3;j++) pixels[i+j]=colour[j]*light;
  }
}

/** The colour of steep land. Pure. */
export const rockColour=({rock,colour}:CliffSettings=DEFAULT_CLIFF)=>colour ? parsed(colour) : rocks[rock].mean;
/** The colour of the whole land where it is not steep. Pure. */
export function groundColour(cover?:Cover) {
  const {ground,colour}=coverOf(cover);
  return colour ? parsed(colour) : grounds[ground].mean;
}
/** Shades around a colour, darker in the valleys and never quite white, so that the sun still models the slopes. Pure. */
function shades(colour:number) {
  const each=(f:(v:number)=>number)=>channels(colour).reduce((sum,v)=>sum*256+Math.round(f(v)),0);
  return [each(v=>.8*v),each(v=>Math.min(228,1.1*v))];
}
/** The four colours of the land. A design brings its own, and the author chooses what it starts as without one. Pure. */
export const landColours=(world?:SongDesign,{cover,cliff}:Pick<TerrainSettings,"cover"|"cliff">={})=>
  world ? colours[world] : [...shades(groundColour(cover)),rockColour(cliff),earth];

/** A scan in another colour. mean: its own. Pure. */
export const tinted=<T extends SurfaceTile>(tile:T,mean:number,colour?:string):T=>
  colour ? {...tile,dye:{colour:channels(parsed(colour)),mean:brightness(channels(mean))}} : tile;
/** The scans of the land: those of a design, else one ground and one rock. Pure. */
export function landSkin(ground:GroundKit|undefined,design:FastDesign|undefined,settings:TerrainOptions):TerrainSkin|undefined {
  if (design) return ground?.[design.world];
  if ("enabled" in settings) return;
  const {rock,colour}=settings.cliff ?? DEFAULT_CLIFF,cover=coverOf(settings.cover),own=groundTile(ground,cover.ground);
  const cliff=ground?.[rocks[rock].world]?.cliff;
  return cliff && own && {layers:[],base:tinted(own.tile,own.mean,cover.colour),cliff:tinted(cliff,rocks[rock].mean,colour)};
}
