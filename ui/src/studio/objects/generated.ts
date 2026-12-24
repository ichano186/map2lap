import {designLayers} from "../designLayers";
import {worlds, type SongDesign} from "../../designCatalog";
import {SCENERY_NAMES} from "../fastDesign";
import type {Layout} from "../layout";
import type {Kit} from "../model";
import {assembly, type Placement} from "../scenery";
import {worldModels} from "../sceneryCatalog";
import {addObjects, MAX_OBJECTS, poseOf, type Pose} from "./objects";
import {guestKey} from "./glbModel";

const ids = Object.keys(worlds) as SongDesign[];
/** Models with moving parts, in whichever design. */
const PARTS = new Map(ids.flatMap(world => Object.entries(worlds[world].assemblies ?? {})));
const BUILDINGS = new Set(ids.flatMap(world => [...designLayers(world).models].filter(([, layer]) => layer === "buildings").map(([key]) => key)));
/** Houses that their design puts on a slab where the ground falls away. Those of all other designs go into the slope. */
const ON_SLAB = new Set(ids.filter(world => worlds[world].terrain.foundations === "concrete").flatMap(world => [...worldModels(world)]));
export const goesIntoSlope = (id: string, key: string) => modelKey(id) !== guestKey(id) && !ON_SLAB.has(key);

/** The model that stands for an object: one of the library, or the first of those that the kit of Studio joins with "|". */
export const modelKey = (id: string) => /^[0-9a-f]{64}$/.test(id) ? guestKey(id) : id.split("|")[0];
/** All models of the kit that an object needs. Empty for one of the library. */
export const kitKeys = (id: string) => modelKey(id) === guestKey(id) ? [] : id.split("|").flatMap(key => [key, ...PARTS.get(key) ?? []]);
export const isBuilding = (bank: Kit["models"], key: string) => bank[key]?.guest?.building ?? BUILDINGS.has(key);

/** An object as all the placements that draw it. base: where it stands. Pure. */
export function membersOf(id: string, base: Placement, bank: Kit["models"]): Placement[] {
  if (modelKey(id) === guestKey(id)) return [base];
  return id.split("|").flatMap((key, i) => {
    const {shade, shadeAt, foundation, ...bare} = base, one = {...bare, key, ...!i && {shade, shadeAt, foundation}}, parts = PARTS.get(key);
    return parts ? [one, ...assembly(one, bank, parts)] : [one];
  });
}

/** One object that a design has placed: the placements from..to of its list. loose: whether it can be moved by hand. */
export interface Site {id: string; from: number; to: number; loose: boolean}
/** What stands in the landscape by itself. Rails, lamps, gates and pits follow the road and are left out. Pure. */
export function sitesOf(items: readonly Placement[]): Site[] {
  const sites: Site[] = [];
  for (let i = 0; i < items.length;) {
    const from = i++, base = items[from], key = base.key;
    if (!base.layer || !Object.hasOwn(SCENERY_NAMES, base.layer)) continue;
    i += PARTS.get(key)?.length ?? 0;
    let id = key, loose = !base.pose && !base.tilt && !base.stretch;
    // A second model on the same foot belongs to it, like the detailed trunk of a redwood.
    for (; i < items.length && items[i].x === base.x && items[i].z === base.z && items[i].layer === base.layer; i++) {
      id += "|"+items[i].key;
      loose &&= items[i].h === base.h && items[i].yaw === base.yaw && items[i].scale === base.scale;
    }
    sites.push({id, from, to: i, loose});
  }
  return sites;
}

/** Metres around a cleared place in which nothing generated stands. Ferns grow a metre apart. */
const FREE = .5;
/** Leave out what the author cleared, and what would stand in a building of theirs. This comes after planning, since a place kept free
 * before it would shift every later roll and move the whole landscape. Returns the same list where nothing goes. Pure. */
export function clearOf(items: Placement[], sites: readonly Site[], {objects, cleared}: Pick<Layout, "objects" | "cleared">, bank: Kit["models"]) {
  const SIZE = 32, cells = new Map<string, ((x: number, z: number) => boolean)[]>();
  const keep = (x: number, z: number, r: number, inside: (x: number, z: number) => boolean) => {
    for (let i = Math.floor((x-r)/SIZE); i <= Math.floor((x+r)/SIZE); i++) for (let j = Math.floor((z-r)/SIZE); j <= Math.floor((z+r)/SIZE); j++) {
      const key = i+"/"+j;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(inside);
    }
  };
  for (const [x, z] of cleared ?? []) keep(x, z, FREE, (u, v) => Math.hypot(u-x, v-z) < FREE);
  for (const row of objects?.rows ?? []) {
    const key = modelKey(objects!.models[row[1]].id), model = bank[key];
    if (!model || !isBuilding(bank, key)) continue;
    const {x, y, turn, scale} = poseOf(row), {size, middle = [0, 0, 0]} = model, c = Math.cos(turn*Math.PI/180), s = Math.sin(turn*Math.PI/180);
    const mx = x+(c*middle[0]+s*middle[2])*scale, mz = y+(c*middle[2]-s*middle[0])*scale, w = size[0]*scale/2, d = size[2]*scale/2;
    keep(mx, mz, Math.hypot(w, d), (u, v) => Math.abs(c*(u-mx)-s*(v-mz)) < w && Math.abs(s*(u-mx)+c*(v-mz)) < d);
  }
  if (!cells.size) return items;
  const gone = new Set<number>();
  for (const {from, to} of sites) {
    const {x, z} = items[from];
    if (cells.get(Math.floor(x/SIZE)+"/"+Math.floor(z/SIZE))?.some(inside => inside(x, z))) for (let i = from; i < to; i++) gone.add(i);
  }
  return gone.size ? items.filter((_, i) => !gone.has(i)) : items;
}

/** How many numbers one landscape has. A generated object has a negative one, and those of the next landscape begin behind them. */
export const LANDSCAPE = 1e6;
/** A generated object that was clicked: its models and how it stands. */
export interface Picked {id: string; pose: Pose}
/** Keep the places of generated objects free. Null above the limit. Pure. */
export function clear(plan: Layout, places: readonly Pick<Pose, "x" | "y">[]): Layout | null {
  const cleared = [...plan.cleared ?? [], ...places.map(({x, y}): [number, number] => [Math.round(1000*x)/1000, Math.round(1000*y)/1000])];
  return cleared.length > MAX_OBJECTS ? null : places.length ? {...plan, cleared} : plan;
}
/** Change objects of both kinds. Generated ones, with negative numbers, become the author's first. ids: the numbers of all of them afterwards,
 * in the same order. Null above the limit. Pure. */
export function grasp(plan: Layout, ids: readonly number[], picked: readonly (Picked & {number: number})[]): {plan: Layout; ids: number[]} | null {
  const taken = adopt(plan, picked);
  return taken && {plan: taken.plan, ids: ids.flatMap(id => { if (id > 0) return [id]; const i = picked.findIndex(p => p.number === id); return i < 0 ? [] : [taken.ids[i]]; })};
}
/** Make generated objects the author's. ids: their new numbers, in the same order. Null above the limit. Pure. */
export function adopt(plan: Layout, picked: readonly Picked[]): {plan: Layout; ids: number[]} | null {
  let next = clear(plan, picked.map(p => p.pose));
  for (const {id, pose} of picked) next = next && addObjects(next, {id, name: modelKey(id)}, [pose]);
  return next && {plan: next, ids: picked.map((_, i) => plan.nextId+i)};
}

/** Another design or variation places everything anew, also where the author had cleared a place. Pure. */
export function replanned(before: Layout, next: Layout): Layout {
  const recipe = ({fastDesign: d}: Layout) => [d?.world, d?.seed, d?.generated?.seed].join();
  if (!next.cleared || recipe(before) === recipe(next)) return next;
  const {cleared, ...rest} = next;
  return cleared && rest;
}
