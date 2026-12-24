import {scatter, type ScatterOptions} from "../../editor/tools/scatter";
import type {Vec} from "../curves";
import type {DesignLayer} from "../fastDesign";
import type {Layout} from "../layout";
import type {Kit} from "../model";
import type {Placement} from "../scenery";
import {PLACE} from "../import/surroundings";
import {covers, indoors} from "./generated";
import {addObjects, poseOf, settled, type ObjectRow, type Objects} from "./objects";
import type {objectPlacer} from "./place";

/** A stroke of the group brush. off: layers of the design that are switched off. */
export interface StrewJob {path: readonly Vec[]; options: ScatterOptions; off?: readonly DesignLayer[]}
/** What is there already. hidden: per own object. wild: the foot of each object of the design. built: its houses. taken: whether an opened
 * track has something of its own at a place. */
export interface Standing {objects?: Objects; hidden: ArrayLike<number>; wild: readonly Placement[]; built: readonly Placement[]; taken?: (x: number, z: number) => boolean}

/** Tells whether a place is among those that an opened track has taken. Pure. */
export function places(taken: Float32Array) {
  const covered = covers();
  for (let i = 0; i < taken.length; i += PLACE) {
    const [x, z, w, d, c, s] = taken.subarray(i, i+PLACE);
    if (w) covered.box(x, z, w, d, c, s); else covered.circle(x, z, d);
  }
  return covered.has;
}

/** Plant a mixture along a stroke, only where one of the author's objects would be seen. The same stroke gives the same plants. The models carry no
 * names, and the rows are numbered from 1. Pure. */
export function strew({path, options, off}: StrewJob, {objects, hidden, wild, built, taken}: Standing, place: ReturnType<typeof objectPlacer>, bank: Kit["models"]) {
  const seen = (p: Placement) => !p.layer || !off?.includes(p.layer), own = {models: objects?.models ?? [], rows: objects?.rows.filter((_, i) => !hidden[i]) ?? []};
  const feet = [...own.rows.map(([,, x, z]) => ({x, z})), ...wild.filter(seen)];
  const plants = scatter(path.map(({x, y}) => [x, y, 0]), options, feet), inside = indoors(own, built.filter(seen), bank);
  const models = options.entries.map(e => ({id: e.model, name: ""})), number = new Map(models.map((m, i) => [m.id, i]));
  const rows = plants.filter(p => !inside(p.x, p.z) && !taken?.(p.x, p.z)).map((p, i): ObjectRow => {
    const {x, y, turn, raise, scale} = settled({x: p.x, y: p.z, turn: p.turn, raise: 0, scale: p.scale});
    return [i+1, number.get(p.model)!, x, y, turn, raise, scale];
  });
  const stood = place({models, rows});
  return {objects: {models, rows: rows.filter((_, i) => !stood.hidden[i])}, items: stood.items, limited: !!plants.limited};
}

/** Add the plants of a stroke to the author's objects. names: of the models, by id. Null above the limit. Pure. */
export function planted(plan: Layout, {models, rows}: Objects, names: ReadonlyMap<string, string>): Layout | null {
  return models.reduce((next: Layout | null, {id}, i) => {
    const poses = rows.filter(r => r[1] === i).map(poseOf);
    return next && (poses.length ? addObjects(next, {id, name: names.get(id) ?? id.slice(0, 8)}, poses) : next);
  }, plan);
}
