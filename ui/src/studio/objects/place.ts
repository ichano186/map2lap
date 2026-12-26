import type {Kit} from "../model";
import type {Floor} from "../import/surroundings";
import {fitPlacement, stripPose} from "./conform";
import {heightChange, landOf, type Ground, type HeightChange, type Placement} from "../scenery";
import {burial} from "../scenerySites";
import type {TerrainSites} from "../terrain";
import {asphalt, cover, HEADROOM, obstructs, occupied} from "./clearance";
import {goesIntoSlope, isBuilding, kitKeys, membersOf, modelKey, type Picked, type Site} from "./generated";
import {around, frame} from "./frame";
import {poseOf, RAISE, SCALE, type ObjectRow, type Objects} from "./objects";

/** Puts what the author placed on one landscape, for the view and both exports alike. An object that the road runs through, that is under water
 * or beside the land is hidden, not gone. poses: x, height, z, angle and size of every row, hidden ones too, and tilts: its tilt and lean in radians.
 * An object tips over its foot and stays at its height. While one object is dragged, the others are looked up from the time before. floor: on an opened track, the land around the objects. */
export function objectPlacer(sites: TerrainSites, mesh: Ground, bank: Kit["models"], floor?: Floor, change?: HeightChange, positionsOnly=false) {
  const ground = landOf(mesh, floor), roads = asphalt(sites);
  let checked = !!change || positionsOnly;
  type Stood = {row: ObjectRow; id: string; item: Placement; members: Placement[]; hidden: boolean};
  let before = new Map<number, Stood>();
  function stand(row: ObjectRow, id: string): Stood {
    const {x, y: z, turn, raise, scale, ...tipped} = poseOf(row), key = modelKey(id), yaw = turn*Math.PI/180, [tilt, lean] = [tipped.tilt ?? 0, tipped.lean ?? 0].map(v => v*Math.PI/180);
    if (!bank[key] || kitKeys(id).some(k => !bank[k])) return {row, id, item: {key, x, z, h: 0, yaw, scale}, members: [], hidden: true};
    if (bank[key].conform) {
      // A design may replace every original placement but keep the measured ground.
      // Only a strip that the author kept needs the delta sampler in that case.
      if (!checked) { change = heightChange(sites,mesh); checked = true; }
      const base = stripPose(bank[key], {key, x, z, h: raise, yaw, scale}, ground(x,z), change);
      if (tilt || lean) base.pose = [...frame(base.yaw, tilt, lean).flatMap((v,k) => k%3 === 2 ? [v*base.scale,0] : [v*base.scale]),base.x,base.h,base.z,1];
      // The centre of a long fence or walk says nothing about whether its faces are visible.
      const item = positionsOnly ? base : fitPlacement(bank[key],base,-row[0],change,sites.limit);
      return {row,id,item,members:[item],hidden:!!item.hidden};
    }
    const {size, middle = [0, 0, 0], bottom} = bank[key], building = isBuilding(bank, key);
    const c = Math.cos(yaw), s = Math.sin(yaw), {middle: [mx, , mz], half: [w, , d]} = around(bank[key], scale, tilt, lean);
    // There is no land under the road. What hangs high enough above its own foot, such as a footbridge, counts from the asphalt there.
    const below = bottom*scale >= HEADROOM ? roads(x, z) : [], foot = ground(x, z) ?? (below.length ? Math.min(...below) : null);
    const heights: number[] = [];
    // The foundation stays level, so a house that is tilted keeps the ground that it has upright.
    if (building) cover({x,z,yaw}, middle[0]*scale, middle[2]*scale, size[0]*scale/2, size[2]*scale/2, (u, v) => { const h = ground(u, v); if (h !== null) heights.push(h); });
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
    const item: Placement = {key, x, z, h, yaw, scale, foundation, shade: Math.hypot(w, d), shadeAt: [x+c*mx+s*mz, z+c*mz-s*mx]};
    if (tilt || lean) item.pose = [...frame(yaw, tilt, lean).flatMap((v, k) => k%3 === 2 ? [v*scale, 0] : [v*scale]), x, h, z, 1];
    const hidden=foot===null || occupied(item,bank[key],(x,z,base,top)=>roads(x,z).some(road=>obstructs(base,top,road)),tilt,lean);
    return {row, id, item, members: membersOf(id, item, bank), hidden};
  }
  return ({models, rows}: Objects) => {
    const items: Placement[] = [], poses = new Float32Array(5*rows.length), tilts = new Float32Array(2*rows.length), hidden = new Uint8Array(rows.length), now: typeof before = new Map();
    const fitted = new Map<number,string>();
    rows.forEach((row, i) => {
      const {id} = models[row[1]], last = before.get(row[0]);
      const stood = last?.id === id && last.row.length === row.length && last.row.every((v, k) => k === 1 || v === row[k]) ? last : stand(row, id), {x, h, z, yaw, scale} = stood.item;
      now.set(row[0], stood);
      if (stood.item.fitted) fitted.set(i,stood.item.key);
      if (stood.hidden) hidden[i] = 1; else items.push(...stood.members);
      poses.set([x, h, z, yaw, scale], 5*i);
      if (row.length > 7) tilts.set(row.slice(7).map(v => v*Math.PI/180), 2*i);
    });
    before = now;
    return {items, poses, tilts, hidden, fitted};
  };
}
/** Pure. */
export const placeObjects = (objects: Objects, sites: TerrainSites, mesh: Ground, bank: Kit["models"], floor?: Floor, change?: HeightChange) => objectPlacer(sites, mesh, bank, floor, change)(objects);

/** The names of placed models that the library no longer has. Pure. */
export const missingModels = ({models}: Objects, bank: Kit["models"]) => models.filter(({id}) => { const keys = kitKeys(id); return keys.length ? keys.some(k => !bank[k]) : bank[modelKey(id)]?.guest?.missing ?? true; }).map(m => m.name);

/** Every object that a design placed, as the author would have placed it. loose: one that stays as it is when it becomes the author's; what
 * hangs over the road, floats or leans does not. Pure. */
export function standings(items: readonly Placement[], all: readonly Site[], sites: TerrainSites, mesh: Ground, bank: Kit["models"]): (Picked & {loose: boolean})[] {
  const models = [...new Set(all.map(s => s.id))].map(id => ({id, name: id})), number = new Map(models.map((m, i) => [m.id, i]));
  const rows = all.map(({id, from}, i): ObjectRow => { const {x, z, yaw, scale} = items[from]; return [i+1, number.get(id)!, x, z, yaw*180/Math.PI, 0, scale]; });
  const {poses, hidden} = objectPlacer(sites, mesh, bank, undefined, undefined, true)({models, rows});
  return all.map(({id, from, loose}, i) => {
    const {x, z, h, scale} = items[from], raise = h-poses[5*i+1];
    return {id, pose: {x, y: z, turn: rows[i][4], raise, scale}, loose: loose && !hidden[i] && Math.abs(raise) <= RAISE && scale >= SCALE[0] && scale <= SCALE[1]};
  });
}
