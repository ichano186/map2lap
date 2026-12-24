import type {Ground} from "../scenery";
import type {TerrainSites} from "../terrain";
import {vergeMeshes} from "../verges";
import type {Surroundings} from "./surroundings";

/** The finished land of an opened track in place of a shaped one, for everything that stands on the ground. Only what the drawing itself lays
 * beside its road lies on it as well. Pure. */
export function openedGround({verges}:Pick<TerrainSites,"verges">,opened:Surroundings):Ground {
  const {positions,triangles}=opened, end=triangles.length;
  return {positions,triangles,distances:new Float32Array(positions.length/3),rim:new Uint32Array(),bedStart:end,cliffStart:end,
    normal:undefined,weights:undefined,tint:undefined,hull:undefined,seed:1,verges:verges ? vergeMeshes(verges) : [],bay:undefined,sea:undefined,sculpted:undefined,opened};
}
