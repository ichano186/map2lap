import type {Layout} from "../layout";
import {validPanel} from "./panel";

/** Saving stays far below the 5 million characters that a browser keeps for the draft. */
export const MAX_OBJECTS = 20_000;
/** A 4 km Touge circuit alone can have 50,000 trees. */
export const MAX_CLEARED = 100_000;
/** A selection numbers the generated sites of each landscape in separate ranges, starting at -1. */
export const LANDSCAPE = 1e6;
/** The erase brush clears a place. A selection removes only that model there, using its site to tell apart identical neighbours. */
export type Clearing = [x: number, y: number] | [x: number, y: number, id: string, site: number];
export const RAISE = 100, SCALE = [.1, 10] as const;
/** A model of the library (refOf), or of a design, by its keys (objects/generated.ts). The name tells the author what is missing when it is gone. */
export interface ModelRef {id: string; name: string}
/** How a layout names a model of the library: an import by the hash of its package, and one of our own by its name, such as map2lap/birch. The hash
 * of ours changes with every update and between computers, and the server finds the current version by the name (app/objectlibrary.py, current). Pure. */
export const refOf = ({id, builtin}: {id: string; builtin?: {name: string}}) => builtin ? "map2lap/"+builtin.name : id;
export const ofLibrary = (id: string) => /^([0-9a-f]{64}|map2lap\/.+)$/.test(id);
/** Number, place in the list of models, place on the map in metres, turn in degrees counter-clockwise, metres above the ground, and size. Only an
 * object that tips or leans needs two angles in degrees. A fitted barrier also keeps its local shape and both contact ends (panel.ts). */
export type ObjectRow = [id: number, model: number, x: number, y: number, turn: number, raise: number, scale: number, ...tipped: [] | [tilt: number, lean: number, ...panel: number[]]];
/** What the author has placed by hand. Each model is named once, since its id is longer than the rest of a row. */
export interface Objects {models: ModelRef[]; rows: ObjectRow[]}
export interface Pose {x: number; y: number; turn: number; raise: number; scale: number; tilt?: number; lean?: number; panel?:number[]}

export function poseOf(row:ObjectRow):Pose {
  const [,,x,y,turn,raise,scale,tilt,lean]=row;
  return {x,y,turn,raise,scale,...tilt!==undefined && {tilt,lean},...row.length>9 && {panel:row.slice(9)}};
}
const round = (v: number, digits: number) => Math.round(v*10**digits)/10**digits+0;
const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** Degrees from -180 to 180. */
function angle(v: number) {
  const a = round(((v+180)%360+360)%360-180, 2);
  return a === -180 ? 180 : a;
}

/** A pose as it is saved: millimetres, hundredths of a degree, and never beyond the limits. Pure. */
export function settled({x, y, turn, raise, scale, tilt = 0, lean = 0, panel}: Pose): Pose {
  const tipped = {tilt: angle(tilt), lean: angle(lean)};
  return {x: round(x, 3), y: round(y, 3), turn: angle(turn), raise: round(within(raise, -RAISE, RAISE), 3), scale: round(within(scale, ...SCALE), 4), ...(tipped.tilt !== 0 || tipped.lean !== 0) && tipped,...panel && {panel}};
}
/** A pose as a row of the list. Pure. */
export function rowOf(id: number, model: number, pose: Pose): ObjectRow {
  const {x, y, turn, raise, scale, tilt, lean = 0, panel} = settled(pose);
  if (panel) return [id,model,x,y,turn,raise,scale,tilt ?? 0,lean,...panel];
  return [id, model, x, y, turn, raise, scale, ...tilt === undefined ? [] as [] : [tilt, lean] as [number, number]];
}

/** Place a model once for each pose. The new objects come last, numbered upwards from plan.nextId. Null above the limit. Pure. */
export function addObjects(plan: Layout, {id, name}: ModelRef, poses: readonly Pose[]): Layout | null {
  const {models, rows} = plan.objects ?? {models: [], rows: []}, found = models.findIndex(m => m.id === id), model = found < 0 ? models.length : found;
  if (rows.length+poses.length > MAX_OBJECTS) return null;
  return {...plan, nextId: plan.nextId+poses.length,
    objects: {models: found < 0 ? [...models, {id, name}] : models, rows: [...rows, ...poses.map((pose, i) => rowOf(plan.nextId+i, model, pose))]}};
}

/** Pure. */
export function changeObjects(plan: Layout, ids: ReadonlySet<number>, change: (pose: Pose) => Pose): Layout {
  if (!plan.objects) return plan;
  return {...plan, objects: {...plan.objects, rows: plan.objects.rows.map(r => ids.has(r[0]) ? rowOf(r[0], r[1], change(poseOf(r))) : r)}};
}

/** Take objects out, and the models that nothing uses any more. Pure. */
export function removeObjects(plan: Layout, ids: ReadonlySet<number>): Layout {
  const {objects, ...rest} = plan, rows = objects?.rows.filter(r => !ids.has(r[0])) ?? [];
  if (!objects || !rows.length) return rest;
  const used = [...new Set(rows.map(r => r[1]))].sort((a, b) => a-b);
  return {...plan, objects: {models: used.map(i => objects.models[i]), rows: rows.map(([id, model, ...pose]) => [id, used.indexOf(model), ...pose])}};
}

/** A model of the library by its hash, or models of the kit of Studio, which a design had placed. */
const MODEL = /^[\w:./-]+(\|[\w:./-]+)*$/;
const validModel = (id: string) => typeof id === "string" && id.length <= 200 && MODEL.test(id);
const coordinate = (n: number) => Number.isFinite(n) && Math.abs(n) <= 1e7;
/** Validate both the current clearings and those kept for Remove. Pure. */
export const validCleared = (places: Layout["cleared"]) => Array.isArray(places) && places.length > 0 && places.length <= MAX_CLEARED &&
  places.every(p => Array.isArray(p) && coordinate(p[0]) && coordinate(p[1]) &&
    (p.length === 2 || p.length === 4 && validModel(p[2]) && Number.isInteger(p[3]) && p[3] >= 0 && p[3] < LANDSCAPE));

/** Whether a list from a file can be used. taken: the numbers of the points, which share one count with the objects. Pure. */
export function validObjects(objects: Objects, nextId: number, taken: ReadonlySet<number>) {
  if (!objects || !Array.isArray(objects.models) || !Array.isArray(objects.rows) || !objects.rows.length || objects.rows.length > MAX_OBJECTS) return false;
  const {models, rows} = objects, seen = new Set<number>(), number = (v: number, low: number, high: number) => Number.isFinite(v) && v >= low && v <= high;
  return models.every(m => m && validModel(m.id) && typeof m.name === "string" && m.name.length <= 200) && new Set(models.map(m => m.id)).size === models.length &&
    rows.every(r => {
      if (!Array.isArray(r) || r.length !== 7 && r.length < 9) return false;
      const [id, model, x, y, turn, raise, scale] = r;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || taken.has(id) || seen.has(id)) return false;
      seen.add(id);
      return Number.isInteger(model) && !!models[model] && number(x, -1e7, 1e7) && number(y, -1e7, 1e7) && number(turn, -180, 180) && number(raise, -RAISE, RAISE) && number(scale, ...SCALE) &&
        r.slice(7,9).every(v=>number(v,-180,180)) && (r.length<=9 || validPanel(models[model].id,r.slice(9)));
    });
}
