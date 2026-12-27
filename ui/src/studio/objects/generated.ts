import {designLayers} from "../designLayers";
import {stands, worlds, type SongDesign} from "../../designCatalog";
import {SCENERY_NAMES} from "../fastDesign";
import type {Layout} from "../layout";
import type {Kit} from "../model";
import {assembly, type Placement} from "../scenery";
import {worldModels} from "../sceneryCatalog";
import {addObjects, LANDSCAPE, MAX_CLEARED, ofLibrary, poseOf, type Clearing, type Objects, type Pose} from "./objects";
import {guestKey} from "./glbModel";

const ids = Object.keys(worlds) as SongDesign[];
/** Models with moving parts, in whichever design. */
const PARTS = new Map(ids.flatMap(world => Object.entries(worlds[world].assemblies ?? {})));
/** Grandstands belong to the pits, but nothing holds them there, so they are handled like houses. */
const STANDS: ReadonlySet<string> = new Set(Object.values(stands));
const subjects = ids.flatMap(world => [...designLayers(world).models]);
const BUILDINGS = new Set([...STANDS, ...subjects.filter(([, layer]) => layer === "buildings").map(([key]) => key)]);
const PLANTS = new Set(subjects.filter(([, layer]) => layer === "vegetation").map(([key]) => key));
export const rockModels = new Set(subjects.filter(([, layer]) => layer === "rocks").map(([key]) => key));
/** Houses that their design puts on a slab where the ground falls away. Those of all other designs go into the slope. */
const ON_SLAB = new Set(ids.filter(world => worlds[world].terrain.foundations === "concrete").flatMap(world => [...worldModels(world)]));
export const goesIntoSlope = (id: string, key: string) => modelKey(id) !== guestKey(id) && (STANDS.has(key) || !ON_SLAB.has(key));

/** The model that stands for an object: one of the library, or the first of those that the kit of Studio joins with "|". */
export const modelKey = (id: string) => ofLibrary(id) ? guestKey(id) : id.split("|")[0];
/** All models of the kit that an object needs. Empty for one of the library. */
export const kitKeys = (id: string) => modelKey(id) === guestKey(id) ? [] : id.split("|").flatMap(key => [key, ...PARTS.get(key) ?? []]);
export const isBuilding = (bank: Kit["models"], key: string) => bank[key]?.guest?.building ?? BUILDINGS.has(key);

/** An object as all the placements that draw it. base: where it stands. Pure. */
export function membersOf(id: string, base: Placement, bank: Kit["models"]): Placement[] {
  // Keep the entire object on one layer when the author takes it up, including a tree's separate trunk.
  const model=bank[base.key];
  if (model?.tree || model?.guest?.vegetation || PLANTS.has(base.key)) base={...base,layer:"vegetation"};
  if (modelKey(id) === guestKey(id)) return [base];
  return id.split("|").flatMap((key, i) => {
    const {shade, shadeAt, foundation, ...bare} = base, one = {...bare, key, ...!i && {shade, shadeAt, foundation}}, parts = PARTS.get(key);
    return parts ? [one, ...assembly(one, bank, parts)] : [one];
  });
}

/** One object that a design has placed: the placements from..to of its list. loose: whether it can be moved by hand. */
export interface Site {id: string; from: number; to: number; loose: boolean}
/** What stands in the landscape by itself, and the grandstand. Fitted panels follow the other sites to preserve the saved numbers of existing clearings. Pure. */
export function sitesOf(items: readonly Placement[]): Site[] {
  const sites: Site[] = [],panels:Site[]=[];
  for (let i = 0; i < items.length;) {
    const from = i++, base = items[from], key = base.key;
    if (base.guard) { panels.push({id:key,from,to:i,loose:true}); continue; }
    if (base.ref) { sites.push({id:base.ref, from, to:i, loose:!base.pose}); continue; }
    // It leans a little with the road, and stands upright once it is the author's.
    if (STANDS.has(key)) { sites.push({id: key, from, to: i, loose: true}); continue; }
    if (!base.layer || !Object.hasOwn(SCENERY_NAMES, base.layer)) continue;
    i += PARTS.get(key)?.length ?? 0;
    let id = key, loose = !base.pose && !base.tilt && !base.stretch;
    // A second model on the same foot belongs to it, like the detailed trunk of a redwood.
    for (; i < items.length && !items[i].ref && items[i].x === base.x && items[i].z === base.z && items[i].layer === base.layer; i++) {
      id += "|"+items[i].key;
      loose &&= items[i].h === base.h && items[i].yaw === base.yaw && items[i].scale === base.scale;
    }
    sites.push({id, from, to: i, loose});
  }
  return panels.length ? sites.concat(panels) : sites;
}

/** Metres around a cleared place in which nothing generated stands. Ferns grow a metre apart. */
const FREE = .5;
/** Shapes on the map, found by the place they cover. */
export function covers() {
  const SIZE = 32, cells = new Map<string, ((x: number, z: number) => boolean)[]>();
  const keep = (x: number, z: number, r: number, inside: (x: number, z: number) => boolean) => {
    for (let i = Math.floor((x-r)/SIZE); i <= Math.floor((x+r)/SIZE); i++) for (let j = Math.floor((z-r)/SIZE); j <= Math.floor((z+r)/SIZE); j++) {
      const key = i+"/"+j;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(inside);
    }
  };
  return {
    circle: (x: number, z: number, r: number) => keep(x, z, r, (u, v) => Math.hypot(u-x, v-z) < r),
    /** A rectangle by its middle, half its sides, and the cosine and sine of its turn. */
    box: (x: number, z: number, w: number, d: number, c: number, s: number) => keep(x, z, Math.hypot(w, d), (u, v) => Math.abs(c*(u-x)-s*(v-z)) < w && Math.abs(s*(u-x)+c*(v-z)) < d),
    /** The rectangle that a model covers. */
    model({size, middle = [0, 0, 0]}: Kit["models"][string], x: number, z: number, yaw: number, scale: number) {
      const c = Math.cos(yaw), s = Math.sin(yaw), mx = x+(c*middle[0]+s*middle[2])*scale, mz = z+(c*middle[2]-s*middle[0])*scale, w = size[0]*scale/2, d = size[2]*scale/2;
      keep(mx, mz, Math.hypot(w, d), (u, v) => Math.abs(c*(u-mx)-s*(v-mz)) < w && Math.abs(s*(u-mx)+c*(v-mz)) < d);
    },
    get none() { return !cells.size; },
    has: (x: number, z: number) => !!cells.get(Math.floor(x/SIZE)+"/"+Math.floor(z/SIZE))?.some(inside => inside(x, z)),
  };
}
function ownHouses(covered: ReturnType<typeof covers>, {models, rows}: Objects, bank: Kit["models"]) {
  for (const row of rows) {
    const key = modelKey(models[row[1]].id), {x, y, turn, scale} = poseOf(row);
    if (bank[key] && isBuilding(bank, key)) covered.model(bank[key], x, y, turn*Math.PI/180, scale);
  }
}
/** Tells whether a place lies in a house, the author's or one of the design. Pure. */
export function indoors(objects: Objects, built: readonly Placement[], bank: Kit["models"]) {
  const covered = covers();
  ownHouses(covered, objects, bank);
  for (const {key, x, z, yaw, scale} of built) covered.model(bank[key], x, z, yaw, scale);
  return covered.has;
}

/** What the author wants gone of a design: the places they cleared, and its grandstand. That one has no place in the list, because it moves along
 * when the road changes and would come back. */
export interface Gone {cleared?: Layout["cleared"]; noStand?: true}
// The view picks from Float32 poses and settles coordinates to millimetres. Match that precision on the original list.
const mm = (v: number) => Math.round(v*1000)/1000+0;
const foot = (v: number) => mm(Math.fround(v));
/** Leave out what the author cleared, and what would stand in a building of theirs. This comes after planning, since a place kept free
 * before it would shift every later roll and move the whole landscape. Returns the same list if nothing was taken. Pure. */
export function clearOf(items: Placement[], sites: readonly Site[], {objects, cleared, noStand}: Gone & Pick<Layout, "objects">, bank: Kit["models"]) {
  const covered = covers(), gone = new Set<number>();
  const omit = ({from, to}: Site) => { for (let i = from; i < to; i++) gone.add(i); };
  // A density change can renumber a design's sites. Only follow a model to its new number if its foot is unambiguous.
  const columns = new Set<number>(), moved = new Map<string, {match?: Site; ambiguous?: true}>();
  for (const row of cleared ?? []) {
    if (row.length === 2) { covered.circle(row[0], row[1], FREE); continue; }
    const [x, z, id, index] = row, site = sites[index];
    if (site?.id === id && foot(items[site.from].x) === x && foot(items[site.from].z) === z) omit(site);
    else { columns.add(x); moved.set([x, z, id].join(), {}); }
  }
  if (objects) ownHouses(covered, objects, bank);
  const areas = !covered.none;
  if (areas || noStand || moved.size) for (const site of sites) {
    const {key, x, z} = items[site.from];
    if (noStand && STANDS.has(key) || areas && covered.has(x, z)) omit(site);
    // Avoid constructing a key for every tree on a long route.
    if (!moved.size || !columns.has(foot(x))) continue;
    const former = moved.get([foot(x), foot(z), site.id].join());
    if (former?.match) former.ambiguous = true;
    else if (former) former.match = site;
  }
  for (const {match, ambiguous} of moved.values()) if (match && !ambiguous) omit(match);
  return gone.size || items.some(p=>p.hidden) ? items.filter((p, i) => !p.hidden && !gone.has(i)) : items;
}

export {LANDSCAPE};
/** A generated object that was clicked: its models and how it stands. */
export interface Picked {number?: number; id: string; pose: Pose}
/** Keep the chosen generated objects out of the landscape. Only the brush erases a whole area. Null above the limit. Pure. */
export function clear(plan: Layout, picked: readonly Picked[], area = false): Layout | null {
  const places = picked.filter(p => !STANDS.has(p.id));
  if (places.length < picked.length) plan = {...plan, looks: {...plan.looks, noStand: true}};
  const cleared = [...plan.cleared ?? [], ...places.map(({number, id, pose}): Clearing => {
    const x = mm(pose.x), z = mm(pose.y);
    // Keep the site number from the unfiltered list. The landscape generation belongs only to the selection in this session.
    return area || number === undefined ? [x, z] : [x, z, id, (-number-1)%LANDSCAPE];
  })];
  return cleared.length > MAX_CLEARED ? null : places.length ? {...plan, cleared} : plan;
}
/** Change objects of both kinds. Generated ones, with negative numbers, become the author's first. ids: the numbers of all of them afterwards,
 * in the same order. Null above the limit. Pure. */
export function grasp(plan: Layout, ids: readonly number[], picked: readonly (Picked & {number: number})[]): {plan: Layout; ids: number[]} | null {
  const taken = adopt(plan, picked);
  return taken && {plan: taken.plan, ids: ids.flatMap(id => { if (id > 0) return [id]; const i = picked.findIndex(p => p.number === id); return i < 0 ? [] : [taken.ids[i]]; })};
}
/** Make generated objects the author's. ids: their new numbers, in the same order. Null above the limit. Pure. */
export function adopt(plan: Layout, picked: readonly Picked[]): {plan: Layout; ids: number[]} | null {
  let next = clear(plan, picked);
  for (const {id, pose} of picked) next = next && addObjects(next, {id, name: modelKey(id)}, [pose]);
  return next && {plan: next, ids: picked.map((_, i) => plan.nextId+i)};
}

/** Another design or variation places everything anew, also where the author had cleared a place. Pure. */
export function replanned(before: Layout, next: Layout): Layout {
  const recipe = ({fastDesign: d}: Layout) => [d?.world, d?.seed, d?.generated?.seed].join();
  if (recipe(before) === recipe(next)) return next;
  const {cleared, initialCleared, ...rest} = next;
  if (!next.fastDesign) return initialCleared ? {...rest, cleared:initialCleared} : rest;
  const saved = before.fastDesign ? initialCleared : cleared;
  return saved ? {...rest, initialCleared:saved} : rest;
}
