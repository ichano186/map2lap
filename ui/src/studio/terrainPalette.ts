import type {SongDesign} from "../musicSettings";

export function panorama(world?:SongDesign) {
  if (!world || world==="morocco" || world==="favelas") return;
  return world==="alpine" ? "alpine_sky" : world==="ocean" ? "ocean_water" : "nebula";
}

// Low ground, high ground, bare rock and shoulder. The shader works directly in display RGB.
export const colours:Record<SongDesign| "plain",number[]>={
  plain:[0x113022,0x8aa641,0x8a7e67,0xb09c73],
  alpine:[0x305a33,0xbbcd60,0xa19c8c,0xcac1a3],
  favelas:[0x245447,0xa9ac64,0x99583e,0xd1ab7d],
  morocco:[0xa35e45,0xf8d997,0xa64834,0xf6c48a],
  city:[0x13182b,0x726785,0x424459,0x699ec4],
  space:[0x1d1b3c,0x766c94,0x4b4269,0x4ed5e4],
  alien:[0x21486b,0xb268d0,0x564f9a,0x53e8df],
  ice:[0x559bb8,0xfaffff,0xa5d7e8,0xd5f7ff],
  lava:[0x401727,0x4b4349,0x38263a,0xff7840],
  desert:[0x97452b,0xffd98f,0xb54b2d,0xf3ba73],
  jungle:[0x104a43,0x87b347,0x68543c,0xcc9860],
  ocean:[0x0c4069,0x47d5c3,0x2d687a,0x6eedff],
};
