import {clamp, mix, type Vec} from "./curves";
import type {HeightKey} from "./profile";
import type {Ribbon, Row} from "./road";

export interface HeightRange {low:HeightKey; high:HeightKey}

/** The interpolator is monotone between keys. Ties use the first occurrence, including the lap seam. Pure. */
export function heightRange(keys: HeightKey[]): HeightRange | null {
  if (!keys.length) return null;
  let low = keys[0], high = keys[0];
  for (const k of keys) {
    if (k.h<low.h) low=k;
    if (k.h>high.h) high=k;
  }
  return high.h===low.h ? null : {low,high};
}

export const heightText = (h: number) => Number(h.toFixed(1))+" m";
const coords = (p: Vec) => Number(p.x.toFixed(3))+","+Number(p.y.toFixed(3));

/** Match the two halves of the gradient in the ruler and elevation graph. Pure. */
export function heightColour(fraction: number) {
  const end = fraction<.5 ? "var(--height-low)" : "var(--height-high)";
  return "color-mix(in srgb, "+end+" "+Math.abs(2*fraction-1)*100+"%, var(--height-mid))";
}

/** Follow the road around bends. One compound SVG path per shade keeps the DOM independent of sample count.
 * Paint the highest strips last, including where two stretches cross. Pure. */
export function heightBands(surface: Ribbon, {low,high}: HeightRange) {
  // 64 intervals keep adjacent shades close while limiting SVG paths on long freehand layouts.
  const steps = 64;
  const paths = Array.from({length:steps+1},()=>"");
  const shade = (row:Row) => clamp((row.h-low.h)/(high.h-low.h),0,1)*steps;
  for (const {rows,gap} of surface.parts) {
    if (gap) continue;
    let band = Math.round(shade(rows[0]));
    let left = [coords(rows[0].left)], right = [coords(rows[0].right)];
    const finish = () => { paths[band]+="M"+left.join(" ")+" "+right.reverse().join(" ")+"Z"; };
    for (let i=1; i<rows.length; i++) {
      const a = rows[i-1], b = rows[i];
      const start = shade(a), end = shade(b), next = Math.round(end);
      // Split between samples too, so a short slope can still traverse the full scale.
      while (Math.abs(band-next)>0) {
        const direction = Math.sign(next-band);
        const t = (band+.5*direction-start)/(end-start);
        const l = coords(mix(a.left,b.left,t)), r = coords(mix(a.right,b.right,t));
        left.push(l);
        right.push(r);
        finish();
        left=[l];
        right=[r];
        band+=direction;
      }
      left.push(coords(b.left));
      right.push(coords(b.right));
    }
    finish();
  }
  return paths.flatMap((path,i)=>path ? [{path,fraction:i/steps}] : []);
}
