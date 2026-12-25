import type {Kit} from "../model";
import type {Floor} from "../import/surroundings";
import {landOf, type Ground, type Placement} from "../scenery";
import {burial} from "../scenerySites";
import type {TerrainSites} from "../terrain";
import type {GroundPoint} from "../terrainField";
import {goesIntoSlope, isBuilding, kitKeys, membersOf, modelKey, type Picked, type Site} from "./generated";
import {around, frame} from "./frame";
import {poseOf, RAISE, SCALE, type ObjectRow, type Objects} from "./objects";

/** Metres above the asphalt that stay free for a truck, and what a bridge takes below its asphalt. */
const HEADROOM = 4.5, DECK = 1.2;
/** Side of a cell of the asphalt index in metres. */
const CELL = 24;

/** Heights of all asphalt at a place: on the ground, on bridges, in tunnels and of the pits. Pure. */
function asphalt({points, lanes}: TerrainSites) {
  const cells = new Map<string, GroundPoint[][]>();
  for (const edge of [points, ...lanes.map(l => l.own)]) for (let i = 0; i+3 < edge.length; i += 2) {
    const [a, b, c, d] = edge.slice(i, i+4), xs = [a.x, b.x, c.x, d.x], zs = [a.z, b.z, c.z, d.z];
    for (let x = Math.floor(Math.min(...xs)/CELL); x <= Math.floor(Math.max(...xs)/CELL); x++) for (let z = Math.floor(Math.min(...zs)/CELL); z <= Math.floor(Math.max(...zs)/CELL); z++) {
      const key = x+"/"+z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push([a, b, c], [b, d, c]);
    }
  }
  const near = (x: number, z: number) => cells.get(Math.floor(x/CELL)+"/"+Math.floor(z/CELL));
  return (x: number, z: number) => {
    const found: number[] = [];
    for (const [a, b, c] of near(x, z) ?? []) {
      const dx = b.x-a.x, dz = b.z-a.z, ex = c.x-a.x, ez = c.z-a.z, det = dx*ez-dz*ex;
      if (!det) continue;
      const u = ((x-a.x)*ez-(z-a.z)*ex)/det, v = ((z-a.z)*dx-(x-a.x)*dz)/det;
      if (u >= 0 && v >= 0 && u+v <= 1) found.push((1-u-v)*a.h+u*b.h+v*c.h);
    }
    return found;
  };
}

/** Puts what the author placed on one landscape, for the view and both exports alike. An object that the road runs through, that is under water
 * or beside the land is hidden, not gone. poses: x, height, z, angle and size of every row, hidden ones too, and tilts: its tilt and lean in radians.
 * An object tips over its foot and stays at its height. While one object is dragged, the others are looked up from the time before. floor: on an opened track, the land around the objects. */
export function objectPlacer(sites: TerrainSites, mesh: Ground, bank: Kit["models"], floor?: Floor) {
  const ground = landOf(mesh, floor), roads = asphalt(sites);
  type Stood = {row: ObjectRow; id: string; item: Placement; members: Placement[]; hidden: boolean};
  let before = new Map<number, Stood>();
  function stand(row: ObjectRow, id: string): Stood {
    const {x, y: z, turn, raise, scale, ...tipped} = poseOf(row), key = modelKey(id), yaw = turn*Math.PI/180, [tilt, lean] = [tipped.tilt ?? 0, tipped.lean ?? 0].map(v => v*Math.PI/180);
    if (!bank[key] || kitKeys(id).some(k => !bank[k])) return {row, id, item: {key, x, z, h: 0, yaw, scale}, members: [], hidden: true};
    const {size, middle = [0, 0, 0], bottom} = bank[key], building = isBuilding(bank, key);
    const c = Math.cos(yaw), s = Math.sin(yaw), {middle: [mx, my, mz], half: [w, tall, d]} = around(bank[key], scale, tilt, lean);
    /** Visit places all over a rectangle, given by its middle and half its sides before the turn. Three metres find the narrowest road below a
     * hall, and a house needs its corners and the middle of its walls. */
    const cover = (mx: number, mz: number, w: number, d: number, visit: (u: number, v: number) => void) => {
      const across = Math.min(24, 2*Math.ceil(w/3)), along = Math.min(24, 2*Math.ceil(d/3));
      for (let j = 0; j <= across; j++) for (let k = 0; k <= along; k++) {
        const a = mx+(across ? 2*j/across-1 : 0)*w, b = mz+(along ? 2*k/along-1 : 0)*d;
        visit(x+c*a+s*b, z-s*a+c*b);
      }
    };
    // There is no land under the road. What hangs high enough above its own foot, such as a footbridge, counts from the asphalt there.
    const below = bottom*scale >= HEADROOM ? roads(x, z) : [], foot = ground(x, z) ?? (below.length ? Math.min(...below) : null);
    const heights: number[] = [], over: number[] = [];
    // The foundation stays level, so a house that is tilted keeps the ground that it has upright.
    if (building) cover(middle[0]*scale, middle[2]*scale, size[0]*scale/2, size[2]*scale/2, (u, v) => { const h = ground(u, v); if (h !== null) heights.push(h); });
    cover(mx, mz, w, d, (u, v) => { over.push(...roads(u, v)); });
    let h = foot ?? 0, foundation: number | undefined;
    if (foot !== null && heights.length) {
      const high = Math.max(foot, ...heights), low = Math.min(foot, ...heights), rise = high-low;
      if (goesIntoSlope(id, key)) {
        // As Fast Design does it, but on a steeper slope the house goes in deeper instead of hanging over the low side.
        const {wall, sink} = burial(bank[key], scale);
        h = Math.min(low+wall, Math.max(high-sink, foot+.15));
      // A lawn is never quite flat. Ten centimetres disappear below the walls.
      } else if (rise > .1) {
        h = high;
        // Some houses bring a base that reaches into the slope, and others were lowered into it.
        if (rise+bottom*scale+Math.min(0, raise) > .1) foundation = rise+.3;
      }
    }
    h += raise;
    const base = h+my-tall, top = h+my+tall;
    const item: Placement = {key, x, z, h, yaw, scale, foundation, shade: Math.hypot(w, d), shadeAt: [x+c*mx+s*mz, z+c*mz-s*mx]};
    if (tilt || lean) item.pose = [...frame(yaw, tilt, lean).flatMap((v, k) => k%3 === 2 ? [v*scale, 0] : [v*scale]), x, h, z, 1];
    return {row, id, item, members: membersOf(id, item, bank), hidden: foot === null || over.some(road => base < road+HEADROOM && top > road-DECK)};
  }
  return ({models, rows}: Objects) => {
    const items: Placement[] = [], poses = new Float32Array(5*rows.length), tilts = new Float32Array(2*rows.length), hidden = new Uint8Array(rows.length), now: typeof before = new Map();
    rows.forEach((row, i) => {
      const {id} = models[row[1]], last = before.get(row[0]);
      const stood = last?.id === id && last.row.length === row.length && last.row.every((v, k) => k === 1 || v === row[k]) ? last : stand(row, id), {x, h, z, yaw, scale} = stood.item;
      now.set(row[0], stood);
      if (stood.hidden) hidden[i] = 1; else items.push(...stood.members);
      poses.set([x, h, z, yaw, scale], 5*i);
      if (row.length > 7) tilts.set(row.slice(7).map(v => v*Math.PI/180), 2*i);
    });
    before = now;
    return {items, poses, tilts, hidden};
  };
}
/** Pure. */
export const placeObjects = (objects: Objects, sites: TerrainSites, mesh: Ground, bank: Kit["models"], floor?: Floor) => objectPlacer(sites, mesh, bank, floor)(objects);

/** The names of placed models that the library no longer has. Pure. */
export const missingModels = ({models}: Objects, bank: Kit["models"]) => models.filter(({id}) => { const keys = kitKeys(id); return keys.length ? keys.some(k => !bank[k]) : bank[modelKey(id)]?.guest?.missing ?? true; }).map(m => m.name);

/** Every object that a design placed, as the author would have placed it. loose: one that stays as it is when it becomes the author's; what
 * hangs over the road, floats or leans does not. Pure. */
export function standings(items: readonly Placement[], all: readonly Site[], sites: TerrainSites, mesh: Ground, bank: Kit["models"]): (Picked & {loose: boolean})[] {
  const models = [...new Set(all.map(s => s.id))].map(id => ({id, name: id})), number = new Map(models.map((m, i) => [m.id, i]));
  const rows = all.map(({id, from}, i): ObjectRow => { const {x, z, yaw, scale} = items[from]; return [i+1, number.get(id)!, x, z, yaw*180/Math.PI, 0, scale]; });
  const {poses, hidden} = placeObjects({models, rows}, sites, mesh, bank);
  return all.map(({id, from, loose}, i) => {
    const {x, z, h, scale} = items[from], raise = h-poses[5*i+1];
    return {id, pose: {x, y: z, turn: rows[i][4], raise, scale}, loose: loose && !hidden[i] && Math.abs(raise) <= RAISE && scale >= SCALE[0] && scale <= SCALE[1]};
  });
}
