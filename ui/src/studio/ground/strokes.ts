import {BRUSH_SIZE} from "../brush/size";
import {COVERS, smooth} from "../landscape";
import {patches} from "./patches";

/** Natural meadow, dry soil and grey crushed stone of the Library. The brush offers them before anything else was chosen. */
export const STARTERS = ["4c78362322d284ba97941dfb5e6a9c02c8ed61447651a9500df3cb777273b860", "4ee728bbad437bdf11497ee655564026cde15d3a2f0cb1f7eecf809fc185d431",
  "5036cb32fcf0ad934a318f5c3aceee5a456f68c07107164af5db46e49140992b"];
/** What the brush paints: a ground of Base ground by its name, or a material of the Library by its id, and a colour as #rrggbb behind it that takes the
 * place of its own. */
const TEXTURE = new RegExp("^([a-f0-9]{64}|"+COVERS.join("|")+")(#[0-9a-f]{6})?$");
const validTexture = (id: unknown): id is string => typeof id === "string" && TEXTURE.test(id);
/** The parts of such a name. Pure. */
export function textureOf(id: string) {
  const [base, colour] = id.split("#");
  return {base, ground: COVERS.find(key => key === base), colour: colour === undefined ? undefined : "#"+colour as `#${string}`};
}
/** Its colours in an export. Pure. */
export const sheetOf = (id: string) => { const {base, colour} = textureOf(id); return "paint_"+base.slice(0, 16)+(colour ? "_"+colour.slice(1) : ""); };
/** Its relief there, the same for every colour. Pure. */
export const reliefOf = (id: string) => "paint_"+textureOf(id).base.slice(0, 16)+"_nm";

/** One stroke of the texture brush. It stays at its place in the world when the road moves. texture: see TEXTURE, or null for
 * the eraser. mix: several textures in place of the one, which is the first of them, in patches of about `patch` metres. */
export interface GroundStroke {texture: string | null; mix?: string[]; patch?: number; size: number; strength: number; soft: number; path: [x: number, z: number][]}
export const GROUND_LIMITS = {size: BRUSH_SIZE, strength: [.05, 1], soft: [0, 1], patch: [1, 40]} as const;
export const MAX_GROUND = 2000, MAX_PATH = 2000;
/** The preview keeps the textures of one track on the graphics card together, at about 11 MB each. */
export const MAX_TEXTURES = 16;
/** AC shows four textures in one place, and beside a mix there is the land. */
export const MAX_MIX = 3;

/** The textures of these strokes in the order they were first used. Pure. */
export const paletteOf = (strokes: readonly GroundStroke[]) => [...new Set(strokes.flatMap(s => s.mix ?? s.texture ?? []))];

/** Pixels over the land. x, z: the corner of the first one, dx, dz: the size of each in metres. */
export interface Raster {x: number; z: number; dx: number; dz: number; w: number; h: number}
/** Columns and rows from the first to before the last. */
export interface Window {left: number; right: number; top: number; bottom: number}

/** Where the share of each texture lies in the data: the first pixel of each, the step to the next one and the pixels in a row. */
export interface Planes {first: number[]; step: number; row: number}

/** The pixels that a stroke can reach, or null where it misses the raster. Pure. */
export function reachOf({path, size}: GroundStroke, {x, z, dx, dz, w, h}: Raster): Window | null {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [px, pz] of path) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz); }
  const r = size/2, left = Math.max(0, Math.floor((x0-r-x)/dx)), right = Math.min(w, Math.ceil((x1+r-x)/dx));
  const top = Math.max(0, Math.floor((z0-r-z)/dz)), bottom = Math.min(h, Math.ceil((z1+r-z)/dz));
  return left < right && top < bottom ? {left, right, top, bottom} : null;
}

/** Lay one stroke over what is there. cover: the share of each texture of the palette per pixel. It is as strong where it
 * crosses itself as elsewhere, so only the nearest piece of its path counts. within: only these pixels. Returns the pixels it could change.
 * Changes cover. */
export function layStroke(cover: Uint8Array, {first, step, row}: Planes, palette: readonly string[], stroke: GroundStroke, raster: Raster, within?: Window): Window | null {
  const reach = within ?? reachOf(stroke, raster);
  if (!reach) return null;
  const {x, z, dx, dz} = raster, {path, size, strength} = stroke, {left, right, top, bottom} = reach, across = right-left, r = size/2;
  const near = new Float32Array(across*(bottom-top)).fill(Infinity);
  for (let k = 0; k < Math.max(1, path.length-1); k++) {
    const [ax, az] = path[k], [bx, bz] = path[k+1] ?? path[k], ux = bx-ax, uz = bz-az, length2 = ux*ux+uz*uz;
    const i0 = Math.max(left, Math.floor((Math.min(ax, bx)-r-x)/dx)), i1 = Math.min(right, Math.ceil((Math.max(ax, bx)+r-x)/dx));
    const j0 = Math.max(top, Math.floor((Math.min(az, bz)-r-z)/dz)), j1 = Math.min(bottom, Math.ceil((Math.max(az, bz)+r-z)/dz));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const px = x+(i+.5)*dx-ax, pz = z+(j+.5)*dz-az, t = length2 ? Math.max(0, Math.min(1, (px*ux+pz*uz)/length2)) : 0;
      const ex = px-t*ux, ez = pz-t*uz, d2 = ex*ex+ez*ez, at = (j-top)*across+i-left;
      if (d2 < near[at]) near[at] = d2;
    }
  }
  // A hard rim still fades over one pixel.
  const rim = Math.max(r*stroke.soft, Math.min(dx, r)), own = stroke.texture === null ? -1 : palette.indexOf(stroke.texture);
  const {mix} = stroke, among = mix && patches(mix, stroke.patch!), parts = palette.map(id => mix ? mix.indexOf(id) : -1);
  for (let j = top; j < bottom; j++) for (let i = left, from = 0, to = left, shares: Float32Array | undefined; i < right; i++) {
    const d = Math.sqrt(near[(j-top)*across+i-left]);
    if (d >= r) continue;
    const share = strength*smooth(Math.min(1, (r-d)/rim)), pixel = step*(j*row+i);
    if (among && i >= to) {
      // On to where the stroke leaves this row.
      for (from = i, to = i+1; to < right && near[(j-top)*across+to-left] < r*r;) to++;
      shares = among(x+(i+.5)*dx, z+(j+.5)*dz, dx, to-from);
    }
    for (let c = 0; c < palette.length; c++) {
      const at = first[c]+pixel, part = shares ? parts[c] < 0 ? 0 : shares[(i-from)*mix!.length+parts[c]] : c === own ? 1 : 0;
      if (cover[at] || part) cover[at] = Math.round(cover[at]*(1-share)+255*share*part);
    }
  }
  return reach;
}

/** The shares of the palette pixel by pixel, or null where nothing is painted. Pure. */
export function groundCover(strokes: readonly GroundStroke[], palette: readonly string[], raster: Raster): Uint8Array | null {
  let cover: Uint8Array | null = null;
  const planes: Planes = {first: palette.map((_, c) => c), step: palette.length, row: raster.w};
  for (const stroke of strokes) if (reachOf(stroke, raster)) {
    // There is nothing to erase yet.
    if (!cover && stroke.texture === null) continue;
    layStroke(cover ??= new Uint8Array(raster.w*raster.h*palette.length), planes, palette, stroke, raster);
  }
  return cover?.some(v => v) ? cover : null;
}

/** Pure. */
export function validGround(strokes: GroundStroke[]) {
  const mixes = ({texture, mix, patch}: GroundStroke) => mix === undefined ? patch === undefined : Array.isArray(mix) && mix.length > 1 && mix.length <= MAX_MIX && new Set(mix).size === mix.length &&
    mix[0] === texture && mix.every(validTexture) && number(patch!, GROUND_LIMITS.patch);
  const number = (v: number, [low, high]: readonly [number, number]) => Number.isFinite(v) && v >= low && v <= high;
  return Array.isArray(strokes) && strokes.length <= MAX_GROUND && strokes.every(s => !!s && (s.texture === null || validTexture(s.texture)) &&
    mixes(s) && number(s.size, GROUND_LIMITS.size) && number(s.strength, GROUND_LIMITS.strength) && number(s.soft, GROUND_LIMITS.soft) &&
    Array.isArray(s.path) && s.path.length > 0 && s.path.length <= MAX_PATH &&
    s.path.every(p => Array.isArray(p) && p.length === 2 && p.every(v => number(v, [-1e6, 1e6])))) && paletteOf(strokes).length <= MAX_TEXTURES;
}

const FORMER: Record<string, string> = {meadow: STARTERS[0], soil: STARTERS[1], stones: STARTERS[2]};
/** Drawings of the first brush have names of its three textures instead of the Library's ids. Pure. */
export const withIds = (strokes: GroundStroke[]) => strokes.map(s => ({...s, texture: s.texture && (FORMER[s.texture] ?? s.texture)}));
