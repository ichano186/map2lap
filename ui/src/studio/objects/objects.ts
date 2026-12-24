import type {Layout} from "../layout";

/** Saving stays far below the 5 million characters that a browser keeps for the draft. */
export const MAX_OBJECTS = 20_000;
export const RAISE = 100, SCALE = [.1, 10] as const;
/** A model of the library (refOf), or of a design, by its keys (objects/generated.ts). The name tells the author what is missing when it is gone. */
export interface ModelRef {id: string; name: string}
/** How a layout names a model of the library: an import by the hash of its package, and one of our own by its name, such as map2lap/birch. The hash
 * of ours changes with every update and between computers, and the server finds the current version by the name (app/objectlibrary.py, current). Pure. */
export const refOf = ({id, builtin}: {id: string; builtin?: {name: string}}) => builtin ? "map2lap/"+builtin.name : id;
export const ofLibrary = (id: string) => /^([0-9a-f]{64}|map2lap\/.+)$/.test(id);
/** Number, place in the list of models, place on the map in metres, turn in degrees counter-clockwise, metres above the ground, and size. */
export type ObjectRow = [id: number, model: number, x: number, y: number, turn: number, raise: number, scale: number];
/** What the author has placed by hand. Each model is named once, since its id is longer than the rest of a row. */
export interface Objects {models: ModelRef[]; rows: ObjectRow[]}
export interface Pose {x: number; y: number; turn: number; raise: number; scale: number}

export const poseOf = ([,, x, y, turn, raise, scale]: ObjectRow): Pose => ({x, y, turn, raise, scale});
const round = (v: number, digits: number) => Math.round(v*10**digits)/10**digits+0;
const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** A pose as it is saved: millimetres, hundredths of a degree, and never beyond the limits. Pure. */
export function settled({x, y, turn, raise, scale}: Pose): Pose {
  const angle = ((turn+180)%360+360)%360-180;
  return {x: round(x, 3), y: round(y, 3), turn: round(angle === -180 ? 180 : angle, 2), raise: round(within(raise, -RAISE, RAISE), 3), scale: round(within(scale, ...SCALE), 4)};
}
const row = (id: number, model: number, pose: Pose): ObjectRow => { const {x, y, turn, raise, scale} = settled(pose); return [id, model, x, y, turn, raise, scale]; };

/** Place a model once for each pose. The new objects come last, numbered upwards from plan.nextId. Null above the limit. Pure. */
export function addObjects(plan: Layout, {id, name}: ModelRef, poses: readonly Pose[]): Layout | null {
  const {models, rows} = plan.objects ?? {models: [], rows: []}, found = models.findIndex(m => m.id === id), model = found < 0 ? models.length : found;
  if (rows.length+poses.length > MAX_OBJECTS) return null;
  return {...plan, nextId: plan.nextId+poses.length,
    objects: {models: found < 0 ? [...models, {id, name}] : models, rows: [...rows, ...poses.map((pose, i) => row(plan.nextId+i, model, pose))]}};
}

/** Pure. */
export function changeObjects(plan: Layout, ids: ReadonlySet<number>, change: (pose: Pose) => Pose): Layout {
  if (!plan.objects) return plan;
  return {...plan, objects: {...plan.objects, rows: plan.objects.rows.map(r => ids.has(r[0]) ? row(r[0], r[1], change(poseOf(r))) : r)}};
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
/** Pure. */
export const validCleared = (places: Layout["cleared"]) => Array.isArray(places) && places.length > 0 && places.length <= MAX_OBJECTS &&
  places.every(p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && Math.abs(v) <= 1e7));

/** Whether a list from a file can be used. taken: the numbers of the points, which share one count with the objects. Pure. */
export function validObjects(objects: Objects, nextId: number, taken: ReadonlySet<number>) {
  if (!objects || !Array.isArray(objects.models) || !Array.isArray(objects.rows) || !objects.rows.length || objects.rows.length > MAX_OBJECTS) return false;
  const {models, rows} = objects, seen = new Set<number>(), number = (v: number, low: number, high: number) => Number.isFinite(v) && v >= low && v <= high;
  return models.every(m => m && typeof m.id === "string" && m.id.length <= 200 && MODEL.test(m.id) && typeof m.name === "string" && m.name.length <= 200) && new Set(models.map(m => m.id)).size === models.length &&
    rows.every(r => {
      if (!Array.isArray(r) || r.length !== 7) return false;
      const [id, model, x, y, turn, raise, scale] = r;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || taken.has(id) || seen.has(id)) return false;
      seen.add(id);
      return Number.isInteger(model) && !!models[model] && number(x, -1e7, 1e7) && number(y, -1e7, 1e7) && number(turn, -180, 180) && number(raise, -RAISE, RAISE) && number(scale, ...SCALE);
    });
}
