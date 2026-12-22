import {worldIds,worlds,type SongDesign} from "../designCatalog";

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

// Low ground, high ground, bare rock and shoulder. The shader works directly in display RGB.
const palettes=worldIds.map(id=>[id,worlds[id].terrain.palette.map(hex=>parseInt(hex.slice(1),16))]);
export const colours=Object.fromEntries([["plain",[0x113022,0x8aa641,0x8a7e67,0xb09c73]],...palettes]) as
  Record<SongDesign|"plain",number[]>;
