import type {Kit, Part} from "../model";
import type {SurfaceTile} from "../terrainSkin";
import {groundCover, paletteOf, sheetOf, type GroundStroke, type Raster} from "./strokes";

/** The picture of the whole land: its corner, the size of a pixel in metres and how many there are. */
export interface GroundGrid {x0: number; z0: number; dx: number; dz: number; w: number; h: number}
/** The picture of the land has about half a metre per pixel on ordinary circuits and four megapixels at most. Its sides are
 * whole blocks of four pixels, which a compressed picture needs. Pure. */
export function groundGrid({x0, x1, z0, z1}: {x0: number; x1: number; z0: number; z1: number}): GroundGrid {
  const scale = Math.min(2, 2048/Math.max(x1-x0, z1-z0)), w = 4*Math.ceil((x1-x0)*scale/4), h = 4*Math.ceil((z1-z0)*scale/4);
  return {x0, z0, w, h, dx: (x1-x0)/w, dz: (z1-z0)/h};
}
/** Painted land with a material of its own. left, top, cols, rows: its pixels in the picture of the land. width, height: the same in metres.
 * slots: which textures it shows, first those of the land and then those of the palette. dropped: something had to go to keep four. */
export interface Piece {indices: Uint32Array; left: number; top: number; cols: number; rows: number; width: number; height: number; slots: number[]; dropped: boolean}
type Top = Pick<Part, "position" | "indices" | "weights">;

/** AC's ground shader mixes this many sharp textures. */
export const SLOTS = 4;
/** Pieces begin at this many metres and halve down to the smallest while more textures meet in them. */
const LARGEST = 64, SMALLEST = 8;
/** Sharper than the softest edge of a brush needs, as fine as an HD tile of Map2Lap. */
const PX_PER_M = 16;
/** A share below this cannot be seen. */
const FAINT = 3;
/** Filtering reaches past the outermost face. Without room there the picture would show its opposite edge. */
const PAD = 2;

/** Take the painted faces out of the land, in pieces that show four textures at most. No face is cut, so the land stays closed. Pure. */
export function splitGround(top: Top, strokes: readonly GroundStroke[] | undefined, grid: GroundGrid): {rest: Uint32Array; pieces: Piece[]; palette: string[]} {
  const {position: p, indices: t, weights} = top;
  const palette = paletteOf(strokes ?? []);
  if (!strokes || !palette.length) return {rest: t, pieces: [], palette};
  const layers = weights ? 4 : 1, rest: number[] = [], pieces: Piece[] = [];
  /** The faces by their middle, in squares of a size. */
  const sorted = (faces: number[], size: number) => {
    const cells = new Map<string, number[]>();
    for (const f of faces) {
      const x = (p[3*t[f]]+p[3*t[f+1]]+p[3*t[f+2]])/3, z = (p[3*t[f]+2]+p[3*t[f+1]+2]+p[3*t[f+2]+2])/3, key = Math.floor(x/size)+"/"+Math.floor(z/size);
      const cell = cells.get(key);
      if (cell) cell.push(f); else cells.set(key, [f]);
    }
    return cells.values();
  };
  const place = (faces: number[], size: number) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const f of faces) for (let k = f; k < f+3; k++) {
      const x = p[3*t[k]], z = p[3*t[k]+2];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    const left = Math.floor((x0-grid.x0)/grid.dx)-PAD, right = Math.ceil((x1-grid.x0)/grid.dx)+PAD;
    const above = Math.floor((z0-grid.z0)/grid.dz)-PAD, below = Math.ceil((z1-grid.z0)/grid.dz)+PAD;
    const width = (right-left)*grid.dx, height = (below-above)*grid.dz, w = Math.ceil(width*2), h = Math.ceil(height*2);
    const cover = groundCover(strokes, palette, {x: grid.x0+left*grid.dx, z: grid.z0+above*grid.dz, dx: width/w, dz: height/h, w, h});
    if (!cover) { for (const f of faces) rest.push(t[f], t[f+1], t[f+2]); return; }
    const most = new Float64Array(layers+palette.length), sum = new Float64Array(most.length);
    for (let i = 0; i < cover.length; i++) {
      const k = layers+i%palette.length;
      most[k] = Math.max(most[k], cover[i]);
      sum[k] += cover[i]/(w*h);
    }
    for (const f of faces) for (let k = f; k < f+3; k++) for (let j = 0; j < layers; j++) {
      const v = 255*(weights ? weights[4*t[k]+j] : 1);
      most[j] = Math.max(most[j], v);
      sum[j] += v/(3*faces.length);
    }
    const seen = [...most.keys()].filter(k => most[k] >= FAINT);
    if (seen.length > SLOTS && size > SMALLEST) { for (const cell of sorted(faces, size/2)) place(cell, size/2); return; }
    const slots = seen.sort((a, b) => sum[b]-sum[a]).slice(0, SLOTS).sort((a, b) => a-b);
    pieces.push({indices: Uint32Array.from(faces.flatMap(f => [t[f], t[f+1], t[f+2]])), left, top: above, cols: right-left, rows: below-above, width, height, slots,
      dropped: seen.length > SLOTS});
  };
  for (const cell of sorted(Array.from({length: t.length/3}, (_, i) => 3*i), LARGEST)) place(cell, LARGEST);
  return {rest: Uint32Array.from(rest), pieces, palette};
}

/** Only the corners that a piece uses. Its pictures repeat with its size, counted from the corner of the land. So every texture lies in the same
 * phase in all pieces and in the land around them, and no seam shows. Pure. */
export function piecePart({position: p, normal: n}: Pick<Part, "position" | "normal">, piece: Piece, grid: GroundGrid): Omit<Part, "material"> {
  const map = new Map<number, number>(), used: number[] = [];
  const indices = Uint32Array.from(piece.indices, i => {
    let j = map.get(i);
    if (j === undefined) { map.set(i, j = used.length); used.push(i); }
    return j;
  });
  return {indices, position: Float32Array.from(used.flatMap(i => [p[3*i], p[3*i+1], p[3*i+2]])), normal: Float32Array.from(used.flatMap(i => [n[3*i], n[3*i+1], n[3*i+2]])),
    uv: Float32Array.from(used.flatMap(i => [(p[3*i]-grid.x0)/piece.width, (p[3*i+2]-grid.z0)/piece.height]))};
}

/** The painted land of an export: the whole of it for the pictures, what stays, and its pieces with their materials. tiles: the scans of the
 * design, or none where the land has colours only. paints: the scans of the brush. Pure. */
export function paintedLand(top: Part, strokes: readonly GroundStroke[] | undefined, bounds: Parameters<typeof groundGrid>[0], paints: NonNullable<Kit["paints"]>, tiles: readonly SurfaceTile[] = []) {
  const grid = groundGrid(bounds), {rest, pieces, palette} = splitGround(top, strokes, grid);
  if (!pieces.length) return;
  const layers = top.weights ? 4 : 1;
  const parts = pieces.map((piece, i): Part => ({...piecePart(top, piece, grid), material: {name: "Painted ground "+i, texture: "paint_ground_"+i, layers: {
    width: piece.width, height: piece.height, mask: "paint_mask_"+i, tiles: piece.slots.map((slot): SurfaceTile => {
      const own = palette[slot-layers];
      if (!own) return tiles[slot] ?? {texture: "paint_white", metres: piece.width};
      const {repeat: [metres, along], normal} = paints[own];
      return {texture: sheetOf(own), metres, along, normal: normal && sheetOf(own)+"_nm"};
    })}}}));
  return {whole: top, grid, pieces, palette, strokes: strokes!, parts: [{...top, indices: rest}, ...parts]};
}

/** The brightness that the painted textures get where the land has colours of its own, as the scans of a design do. */
const NEUTRAL = 202;

/** The two pictures of a piece: which texture shows where, and the light over them. pixels, mask: those of the whole land. Without a mask the
 * land's own colours lie in its pixels, and the paint takes them away. Pure. */
export function bakePiece(piece: Piece, strokes: readonly GroundStroke[], palette: readonly string[], grid: GroundGrid, pixels: Uint8ClampedArray, mask: Uint8Array | null) {
  const fine = 4*Math.max(1, Math.round(PX_PER_M*grid.dx/4)), w = piece.cols*fine, h = piece.rows*fine, layers = mask ? 4 : 1, {slots} = piece;
  const raster: Raster = {x: grid.x0+piece.left*grid.dx, z: grid.z0+piece.top*grid.dz, dx: grid.dx/fine, dz: grid.dz/fine, w, h};
  const cover = groundCover(strokes, palette, raster) ?? new Uint8Array(w*h*palette.length), shares = new Uint8Array(w*h*4), light = new Uint8Array(w*h*4);
  const clamp = (v: number, most: number) => Math.max(0, Math.min(most, v)), wrap = (v: number, n: number) => (v%n+n)%n;
  const own = new Float64Array(layers+palette.length);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    // Between the pixels of the land as the graphics card reads them.
    const gx = piece.left+(i+.5)/fine-.5, gz = piece.top+(j+.5)/fine-.5, a = Math.floor(gx), b = Math.floor(gz), u = gx-a, v = gz-b;
    const l = clamp(a, grid.w-1), r = clamp(a+1, grid.w-1), o = grid.w*clamp(b, grid.h-1), q = grid.w*clamp(b+1, grid.h-1);
    const at = (data: ArrayLike<number>, k: number) => (data[4*(o+l)+k]*(1-u)+data[4*(o+r)+k]*u)*(1-v)+(data[4*(q+l)+k]*(1-u)+data[4*(q+r)+k]*u)*v;
    let painted = 0;
    for (let k = 0; k < palette.length; k++) painted += own[layers+k] = cover[palette.length*(j*w+i)+k];
    const bare = Math.max(0, 1-painted/255);
    for (let k = 0; k < layers; k++) own[k] = bare*(mask ? at(mask, k) : 255);
    let sum = 0, best = 0;
    for (let k = 0; k < slots.length; k++) { sum += own[slots[k]]; if (own[slots[k]] > own[slots[best]]) best = k; }
    // The pictures start at the corner of the land and repeat.
    const to = 4*(wrap(piece.top*fine+j, h)*w+wrap(piece.left*fine+i, w));
    let left = 255;
    for (let k = 0; k < slots.length; k++) if (k !== best) left -= shares[to+k] = sum ? Math.round(255*own[slots[k]]/sum) : 0;
    shares[to+best] = left;
    for (let k = 0; k < 3; k++) light[to+k] = mask ? at(pixels, k) : at(pixels, k)*bare+NEUTRAL*(1-bare);
    light[to+3] = 255;
  }
  return {w, h, mask: shares, light};
}
