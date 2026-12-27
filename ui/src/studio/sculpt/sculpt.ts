import {BRUSH_SIZE} from "../brush/size";
import type {Vec} from "../curves";

export const SCULPTS = ["raise", "lower", "smooth", "flatten"] as const;
export type Sculpt = typeof SCULPTS[number];
/** A place of the brush and the seconds that it took to get there from the one before, or that it was held there. */
export type Dab = [x: number, z: number, seconds: number];
/** One stroke that shapes the land for as long as the mouse is held. amount: metres per second for Raise and Lower, else how fast the land takes the wanted
 * shape. level: the height that Flatten aims for. */
export interface SculptStroke {kind: Sculpt; size: number; amount: number; soft: number; level?: number; path: Dab[]}
export const SCULPT_LIMITS = {size: [4, BRUSH_SIZE[1]], speed: [.2, 60], strength: [.05, 1], soft: [.1, 1]} as const;
export const bySpeed = (kind: Sculpt) => kind === "raise" || kind === "lower";

/** Smooth looks at the land again after this many seconds, so it goes on for as long as the brush is held. */
const GLANCE = .1;
/** The places where a stroke presses, close enough together for an even strip. metres: the way since the one before. Pure. */
export function* presses({kind, size, path}: SculptStroke): Generator<[...Dab, metres: number]> {
  for (let k = 0; k < path.length; k++) {
    const [x, z, seconds] = path[k], [ax, az] = path[k-1] ?? path[k];
    const way = Math.hypot(x-ax, z-az), n = Math.max(1, Math.ceil(way/(size/8)), kind === "smooth" ? Math.ceil(seconds/GLANCE-1e-9) : 1);
    if (seconds || way) for (let i = 0; i < n; i++) { const t = (i+.5)/n; yield [ax+(x-ax)*t, az+(z-az)*t, seconds/n, way/n]; }
  }
}

/** The mouse was held for some seconds more and is at this place now. It rests until it is `step` metres away. Changes the path. */
export function goOn(path: Dab[], at: Vec, seconds: number, step: number) {
  const last = path.at(-1)!, before = path.at(-2);
  if (Math.hypot(at.x-last[0], at.y-last[1]) > step) path.push([at.x, at.y, seconds]);
  else if (before && before[0] === last[0] && before[1] === last[1]) last[2] += seconds;
  else path.push([last[0], last[1], seconds]);
}
/** What came to a growing path since the last look, as a path of its own. Changes done. */
export function since(path: Dab[], done: {dabs: number; seconds: number}): Dab[] {
  const from = Math.max(0, done.dabs-1), [x, z, seconds] = path[from], rest: Dab = [x, z, seconds-(done.dabs ? done.seconds : 0)];
  // The last place seen may have been held on.
  const start: Dab[] = from ? [[x, z, 0], rest] : [rest];
  done.dabs = path.length;
  done.seconds = path.at(-1)![2];
  return [...start, ...path.slice(from+1).map(([a, b, s]): Dab => [a, b, s])];
}
