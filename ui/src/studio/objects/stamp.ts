import {random} from "../../editor/tools/scatter";
import type {WheelKeys} from "../../editor/types";
import type {Vec} from "../curves";
import type {Layout} from "../layout";
import {addObjects, poseOf, rowOf, settled, type ModelRef, type ObjectRow, type Objects, type Pose} from "./objects";

/** Models in the hand, with their places around the pointer. */
export type Stamp = readonly {ref: ModelRef; pose: Pose}[];
/** How the wheel has changed what is in the hand. */
export type Look = Pick<Pose, "turn" | "raise" | "scale" | "tilt" | "lean">;
export const UNCHANGED: Look = {turn: 0, raise: 0, scale: 1};

/** Objects as a stamp around their middle. Pure. */
export function pickUp({objects}: Layout, ids: readonly number[]): Stamp {
  const rows = objects?.rows.filter(r => ids.includes(r[0])) ?? [], poses = rows.map(poseOf);
  const x = poses.reduce((sum, p) => sum+p.x, 0)/rows.length, y = poses.reduce((sum, p) => sum+p.y, 0)/rows.length;
  return rows.map((r, i) => ({ref: objects!.models[r[1]], pose: {...poses[i], x: poses[i].x-x, y: poses[i].y-y}}));
}

/** The poses of a stamp at a place. A group turns and grows as a whole. Each of its objects tips over its own foot. Pure. */
function laid(stamp: Stamp, at: Vec, {turn, raise, scale, tilt = 0, lean = 0}: Look): Pose[] {
  const angle = turn*Math.PI/180, c = Math.cos(angle)*scale, s = Math.sin(angle)*scale;
  return stamp.map(({pose: p}) => settled({...p, x: at.x+c*p.x+s*p.y, y: at.y-s*p.x+c*p.y, turn: p.turn+turn, raise: p.raise+raise, scale: p.scale*scale,
    tilt: (p.tilt ?? 0)+tilt, lean: (p.lean ?? 0)+lean}));
}

/** Put a stamp down. Null above the limit. Pure. */
export function put(plan: Layout, stamp: Stamp, at: Vec, look: Look): Layout | null {
  return laid(stamp, at, look).reduce((next: Layout | null, pose, i) => next && addObjects(next, stamp[i].ref, [pose]), plan);
}

/** The objects of a layout and what is in the hand, which has the number 0. Pure. */
export function held({objects}: Layout, stamp: Stamp | null, at: Vec | null, look: Look): Objects | undefined {
  if (!stamp || !at) return objects;
  const models = [...objects?.models ?? []], rows = laid(stamp, at, look).map((pose, i): ObjectRow => {
    const {ref} = stamp[i], known = models.findIndex(m => m.id === ref.id);
    return rowOf(0, known < 0 ? models.push(ref)-1 : known, pose);
  });
  return {models, rows: [...objects?.rows ?? [], ...rows]};
}

/** One notch of the wheel, in the steps of the Editor. Pure. */
export function turnedBy(keys: WheelKeys, by: number): <T extends Look>(p: T) => T {
  if (keys === "shift") return p => ({...p, turn: p.turn+5*by});
  if (keys === "ctrl") return p => ({...p, raise: Math.round(10*p.raise+by)/10});
  if (keys === "alt") return p => ({...p, scale: p.scale*1.05**by});
  return p => ({...p, tilt: (p.tilt ?? 0)+5*by});
}

/** Tells whether a place lies within a radius of a path. Pure. */
export function near(path: readonly Vec[], radius: number) {
  const far = (p: Vec, a: Vec, b: Vec) => {
    const dx = b.x-a.x, dy = b.y-a.y, length = dx*dx+dy*dy, t = length ? Math.max(0, Math.min(1, ((p.x-a.x)*dx+(p.y-a.y)*dy)/length)) : 0;
    return Math.hypot(p.x-a.x-t*dx, p.y-a.y-t*dy);
  };
  return (p: Vec) => path.some((b, i) => far(p, path[Math.max(0, i-1)], b) <= radius);
}
/** The objects whose place lies within a radius of a path. Pure. */
export function along(objects: Objects | undefined, path: readonly Vec[], radius: number) {
  const inside = near(path, radius);
  return (objects?.rows ?? []).filter(([,, x, y]) => inside({x, y})).map(r => r[0]);
}
/** The share of these objects that a weaker delete brush takes. Each object draws its own lot from its number and the seed of the stroke, so a growing
 * stroke keeps to its choice and the next one, with another seed, thins out what is left. Pure. */
export const thinned = (ids: readonly number[], share: number, seed: number) =>
  share >= 1 ? [...ids] : ids.filter(id => random(seed ^ Math.imul(id, 0x9E3779B1))() < share);
