import type {Kit} from "../model";
import type {Floor} from "../import/surroundings";
import {landOf, type Ground, type Placement} from "../scenery";
import type {TerrainSites} from "../terrain";
import type {GroundPoint} from "../terrainField";
import {guestKey} from "./glbModel";
import {poseOf, type ObjectRow, type Objects} from "./objects";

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
 * or beside the land is hidden, not gone. poses: x, height, z, angle and size of every row, hidden ones too. While one object is dragged, the
 * others are looked up from the time before. floor: on an opened track, the land around the objects. */
export function objectPlacer(sites: TerrainSites, mesh: Ground, bank: Kit["models"], floor?: Floor) {
  const ground = landOf(mesh, floor), roads = asphalt(sites);
  type Stood = {row: ObjectRow; item: Placement; hidden: boolean};
  let before = new Map<number, Stood>();
  function stand(row: ObjectRow, key: string): Stood {
    const {x, y: z, turn, raise, scale} = poseOf(row), {size, middle = [0, 0, 0], bottom, guest} = bank[key];
    const yaw = turn*Math.PI/180, c = Math.cos(yaw), s = Math.sin(yaw), w = size[0]*scale/2, d = size[2]*scale/2;
    // Three metres find the narrowest road below a hall, and a house needs its corners and the middle of its walls.
    const across = Math.min(24, 2*Math.ceil(w/3)), along = Math.min(24, 2*Math.ceil(d/3)), foot = ground(x, z);
    const heights: number[] = [], over: number[] = [];
    for (let j = 0; j <= across; j++) for (let k = 0; k <= along; k++) {
      const a = middle[0]*scale+(across ? 2*j/across-1 : 0)*w, b = middle[2]*scale+(along ? 2*k/along-1 : 0)*d, u = x+c*a+s*b, v = z-s*a+c*b, h = guest?.building ? ground(u, v) : null;
      if (h !== null) heights.push(h);
      over.push(...roads(u, v));
    }
    let h = foot ?? 0, foundation: number | undefined;
    if (foot !== null && heights.length) {
      const high = Math.max(foot, ...heights), rise = high-Math.min(foot, ...heights);
      // A lawn is never quite flat. Ten centimetres disappear below the walls.
      if (rise > .1) { h = high; foundation = rise+.3; }
    }
    h += raise;
    const base = h+bottom*scale, top = base+size[1]*scale;
    return {row, item: {key, x, z, h, yaw, scale, foundation, shade: Math.hypot(w, d),
      shadeAt: [x+(c*middle[0]+s*middle[2])*scale, z+(c*middle[2]-s*middle[0])*scale]}, hidden: foot === null || over.some(road => base < road+HEADROOM && top > road-DECK)};
  }
  return ({models, rows}: Objects) => {
    const items: Placement[] = [], poses = new Float32Array(5*rows.length), hidden = new Uint8Array(rows.length), now: typeof before = new Map();
    rows.forEach((row, i) => {
      const key = guestKey(models[row[1]].id), last = before.get(row[0]);
      const stood = last?.item.key === key && last.row.every((v, k) => k === 1 || v === row[k]) ? last : stand(row, key), {x, h, z, yaw, scale} = stood.item;
      now.set(row[0], stood);
      if (stood.hidden) hidden[i] = 1; else items.push(stood.item);
      poses.set([x, h, z, yaw, scale], 5*i);
    });
    before = now;
    return {items, poses, hidden};
  };
}
/** Pure. */
export const placeObjects = (objects: Objects, sites: TerrainSites, mesh: Ground, bank: Kit["models"], floor?: Floor) => objectPlacer(sites, mesh, bank, floor)(objects);

/** The names of placed models that the library no longer has. Pure. */
export const missingModels = ({models}: Objects, bank: Kit["models"]) => models.filter(({id}) => bank[guestKey(id)]?.guest?.missing ?? true).map(m => m.name);
