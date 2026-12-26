import {clamp} from "./curves";
import {tickStep} from "./drawing";

export interface HeightScale {min:number; max:number; step:number}
/** Marks are stored in tenths of a metre. Even the closest view shows ten editable steps. */
export const MIN_SPAN=1;
/** The full range of the elevation field. */
export const MAX_SPAN=20000;

const windowOf=(min:number,max:number)=>({min,max,step:tickStep((max-min)/4)});

/** Frame just the visible climb when zoomed. In the overview keep sea level for low roads and leave room for the first edit. Pure. */
export function fitHeights(points:readonly {h:number}[],local:boolean):HeightScale {
  let bottom=Infinity,top=-Infinity;
  for (const {h} of points) { bottom=Math.min(bottom,h); top=Math.max(top,h); }
  if (local && points.length) {
    // At least a metre of working space on each side of a flat road, or half a grid interval on a climb.
    const margin=Math.max(1,(top-bottom)/8);
    return windowOf(bottom-margin,top+margin);
  }
  const beyond=points.length && (bottom>12 || top< -12);
  const low=beyond ? bottom-6 : Math.min(-12,bottom), high=beyond ? top+6 : Math.max(12,top);
  const step=tickStep((high-low)/4);
  return {min:Math.floor(low/step)*step,max:Math.ceil(high/step)*step,step};
}

/** at is the cursor's fraction from the top of the graph. That height stays under the cursor. Pure. */
export function zoomHeights({min,max}:HeightScale,factor:number,at:number) {
  const size=clamp((max-min)/factor,MIN_SPAN,MAX_SPAN), fixed=max-at*(max-min);
  return windowOf(fixed-(1-at)*size,fixed+at*size);
}

/** Move a zoomed height axis by metres while keeping its spacing. Pure. */
export const moveHeightsBy=({min,max,step}:HeightScale,by:number)=>({min:min+by,max:max+by,step});

/** Metres per pixel at the start of a drag. Allow at least four pixels per metre on a steep pass.
 * Shift gives one pixel per tenth of a metre. A closer view always uses its finer scale. Pure. */
export const dragScale=({min,max}:HeightScale,pixels:number,fine:boolean)=>Math.min((max-min)/pixels,fine ? .1 : .25);
