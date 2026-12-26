import {unzlibSync, zlibSync} from "fflate";

/** Metres along a tile, with a node at every metre. */
export const TILE = 64;
const NODES = TILE*TILE;
/** The land shaped by hand: a height at every whole metre that a brush has touched, in tiles named by their place. w: how much of the land there is
 * shaped, from 0 to 255. d: the height in metres that belongs to this share. The rest follows the landform: height = d+(1-w/255)*landform. So shaped
 * land stays as it is when the road or the landform changes, and runs out into the rest at its rim. Never changed in place, so undo steps share tiles. */
export interface Relief {tiles: Record<string, ReliefTile>}
export interface ReliefTile {d: Float32Array; w: Uint8Array}
export const MAX_TILES = 4000;
export const tileOf = (i: number, j: number) => Math.floor(i/TILE)+","+Math.floor(j/TILE);
export const placeOf = (key: string) => key.split(",").map(v => Number(v)*TILE) as [x: number, z: number];
export const freshTile = (): ReliefTile => ({d: new Float32Array(NODES), w: new Uint8Array(NODES)});

/** Reads d and the share w from 0 to 1 at any place. The result is overwritten by the next reading. */
export function reader(relief: Relief): (x: number, z: number) => readonly [d: number, w: number] {
  const at: [number, number] = [0, 0];
  let near = "", tile: ReliefTile | undefined, tx = NaN, tz = NaN;
  const node = (i: number, j: number, share: number) => {
    const a = Math.floor(i/TILE), b = Math.floor(j/TILE);
    if (a !== tx || b !== tz) { tx = a; tz = b; near = a+","+b; tile = relief.tiles[near]; }
    if (!tile || !share) return;
    const k = (j-b*TILE)*TILE+i-a*TILE;
    at[0] += share*tile.d[k];
    at[1] += share*tile.w[k]/255;
  };
  return (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), s = x-i, t = z-j;
    at[0] = at[1] = 0;
    node(i, j, (1-s)*(1-t)); node(i+1, j, s*(1-t)); node(i, j+1, (1-s)*t); node(i+1, j+1, s*t);
    return at;
  };
}

/** Metres between the nodes looked at, and how far the land may lie off the straight line between them. */
const LEVELS = [[4, .2], [2, .12], [1, .08]] as const, COARSE = 8, MAX_POINTS = 60000;
/** Places that a mesh needs to show the shaped land: many where it bends, few where it is even. Pure. */
export function finePoints({tiles}: Relief): [x: number, z: number][] {
  const found = Object.entries(tiles).map(([key, {d, w}]) => {
    let high = 0, all = 0;
    for (let k = 0; k < NODES; k++) { high += d[k]; all += w[k]; }
    // Where the shaped land runs out, d falls with its share. Without the usual height of the tile that alone would look like a slope.
    const usual = all ? 255*high/all : 0, h = (i: number, j: number) => { const k = Math.min(TILE-1, j)*TILE+Math.min(TILE-1, i); return d[k]-w[k]/255*usual; };
    const [x, z] = placeOf(key), points: {x: number; z: number; off: number}[] = [];
    const touched = (i: number, j: number) => d[j*TILE+i] !== 0 || w[j*TILE+i] !== 0;
    for (let j = 0; j < TILE; j += COARSE) for (let i = 0; i < TILE; i += COARSE) if (touched(i, j)) points.push({x: x+i, z: z+j, off: Infinity});
    for (const [step, slack] of LEVELS) for (let j = 0; j < TILE; j += step) for (let i = 0; i < TILE; i += step) {
      const a = i%(2*step), b = j%(2*step);
      if (!a && !b || !touched(i, j)) continue;
      const line = (h(i-a, j-b)+h(i+a, j-b)+h(i-a, j+b)+h(i+a, j+b))/4, off = Math.abs(h(i, j)-line)/slack;
      if (off > 1) points.push({x: x+i, z: z+j, off});
    }
    return points;
  }).flat();
  let least = 1;
  for (let n = found.length; n > MAX_POINTS; n = found.reduce((c, p) => c+(p.off > least ? 1 : 0), 0)) { least *= 1.5; if (least > 1e6) break; }
  return found.filter(p => p.off > least).slice(0, MAX_POINTS).map(p => [p.x, p.z]);
}

/** A tile as text: heights in centimetres as the difference from what the three nodes before them suggest, compressed. Undone by unpack. Pure. */
function pack({d, w}: ReliefTile) {
  const bytes = new Uint8Array(5*NODES), cm = Int32Array.from(d, v => Math.round(100*v)), get = (i: number, j: number) => i < 0 || j < 0 ? 0 : cm[j*TILE+i];
  for (let k = 0; k < NODES; k++) {
    const i = k%TILE, j = Math.floor(k/TILE), by = cm[k]-guess(get, i, j), sign = by << 1 ^ by >> 31;
    for (let n = 0; n < 4; n++) bytes[n*NODES+k] = sign >>> 8*n;
    bytes[4*NODES+k] = w[k]-(i ? w[k-1] : 0);
  }
  return btoa(Array.from(zlibSync(bytes, {level: 6}), b => String.fromCharCode(b)).join(""));
}
const guess = (get: (i: number, j: number) => number, i: number, j: number) => get(i-1, j)+get(i, j-1)-get(i-1, j-1);
function unpack(text: string): ReliefTile {
  const bytes = unzlibSync(Uint8Array.from(atob(text), c => c.charCodeAt(0)), {out: new Uint8Array(5*NODES)}), cm = new Int32Array(NODES), w = new Uint8Array(NODES);
  if (bytes.length !== 5*NODES) throw new Error("This is no shaped land.");
  const get = (i: number, j: number) => i < 0 || j < 0 ? 0 : cm[j*TILE+i];
  for (let k = 0; k < NODES; k++) {
    const i = k%TILE, sign = (bytes[k] | bytes[NODES+k] << 8 | bytes[2*NODES+k] << 16 | bytes[3*NODES+k] << 24) >>> 0;
    cm[k] = guess(get, i, Math.floor(k/TILE))+(sign >>> 1 ^ -(sign & 1));
    w[k] = bytes[4*NODES+k]+(i ? w[k-1] : 0);
  }
  return {d: Float32Array.from(cm, v => v/100), w};
}
// Most tiles stay the same from one autosave to the next.
const packed = new WeakMap<ReliefTile, string>();
export const packRelief = ({tiles}: Relief) => ({tiles: Object.fromEntries(Object.entries(tiles).map(([key, tile]) => {
  let text = packed.get(tile);
  if (text === undefined) packed.set(tile, text = pack(tile));
  return [key, text];
}))});
export const unpackRelief = ({tiles}: {tiles: Record<string, string>}): Relief => ({tiles: Object.fromEntries(Object.entries(tiles).map(([key, text]) => {
  const tile = unpack(text);
  packed.set(tile, text);
  return [key, tile];
}))});

const sound = new WeakSet<ReliefTile>();

/** Move a verified tile's packed bytes with its brush buffers so autosave can reuse them. */
export function checkedTile(tile:ReliefTile) {
  return sound.has(tile) ? packed.get(tile) : undefined;
}
export function rememberTile(tile:ReliefTile,text:string) {
  sound.add(tile);
  packed.set(tile,text);
}

/** Pure. */
export function validRelief(relief: Relief) {
  if (!relief?.tiles || typeof relief.tiles !== "object") return false;
  const all = Object.entries(relief.tiles);
  return all.length <= MAX_TILES && all.every(([key, tile]) => {
    if (!/^(0|-?[1-9]\d{0,4}),(0|-?[1-9]\d{0,4})$/.test(key) || !tile) return false;
    if (sound.has(tile)) return true;
    const fine = tile.d instanceof Float32Array && tile.w instanceof Uint8Array && tile.d.length === NODES && tile.w.length === NODES && tile.d.every(v => Math.abs(v) < 1e5);
    if (fine) sound.add(tile);
    return fine;
  });
}
