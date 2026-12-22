import {worldIds,worlds,type SongDesign} from "../designCatalog";

export function panorama(world?:SongDesign) {
  return world ? worlds[world].sky ?? undefined : undefined;
}

// Low ground, high ground, bare rock and shoulder. The shader works directly in display RGB.
const palettes=worldIds.map(id=>[id,worlds[id].terrain.palette.map(hex=>parseInt(hex.slice(1),16))]);
export const colours=Object.fromEntries([["plain",[0x113022,0x8aa641,0x8a7e67,0xb09c73]],...palettes]) as
  Record<SongDesign|"plain",number[]>;
