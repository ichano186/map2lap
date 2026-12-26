import {DEFAULT_CONTROLS} from "../editor/scene/controls";
import type {TrackShape} from "./layout";

// Keep in step with track/songdeck.py. Sixteen strips shorten a diagonal
// across a changing bank to 62.5 cm on a ten-metre-wide road.
export const STRIPS=16;

/** Position, normal and UV at every vertex, two triangles per strip, plus
 * the station and optional lane split of every row. Pure. */
export function gridBytes(rows:number,sections=1,lanes=false) {
  return rows*((STRIPS+1)*32+4+(lanes ? 8 : 0))+Math.max(0,rows-sections)*STRIPS*24;
}

/** During drawing the current, new and GPU copies overlap. Export needs working
 * storage for splitting and packing alongside the completed road. */
export function roadBudget(memoryGb=DEFAULT_CONTROLS.memoryGb,stage:"preview"|"export"="preview") {
  let free=Math.floor(memoryGb*1024**3/3);
  return (bytes:number)=>{
    if (!Number.isSafeInteger(bytes) || bytes<0 || !(bytes<=free)) {
      throw new Error(`This road exceeds the ${stage} memory budget. Shorten it or increase the memory setting.`);
    }
    free-=bytes;
  };
}

/** Check the visible measurements before the drawing builds its first rows. Hidden
 * approaches belong to the blueprint but use no space in the preview grid. Pure. */
export function checkBandBuffers(plan:TrackShape,memoryGb:number) {
  const take=roadBudget(memoryGb);
  for (const {curve} of plan.nodes) if (curve.kind==="band") take(gridBytes(curve.rows.length));
}
