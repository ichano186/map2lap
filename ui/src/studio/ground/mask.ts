import {layStroke, paletteOf, type GroundStroke, type Planes, type Raster, type Window} from "./strokes";

/** A square of the plan and how many pixels each side has. */
export interface MaskBox {x: number; z: number; side: number; px: number}
/** The shares of the painted textures: four per pixel, and for more of them further squares beside and below the first in one picture. */
export interface Mask {box: MaskBox; palette: string[]; planes: Planes; across: number; down: number; data: Uint8Array<ArrayBuffer>}
/** Fine enough for the rim of a small brush. Paint that lies further apart shares the same pixels and gets coarser. */
const PX_PER_M = 8, WIDEST = 4096;

const join = (a: Window | null, b: Window | null): Window | null => !a || !b ? a ?? b :
  {left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom)};
/** The first byte of a pixel in each square that is in use. Pure. */
export const squares = ({across, palette, box: {px}}: Mask) => Array.from({length: Math.ceil(palette.length/4)}, (_, k) => 4*px*(Math.floor(k/across)*px*across+k%across));

/** The picture behind the preview of the texture brush. The last stroke may still grow under the mouse, so it is laid over the others afresh
 * each time, and only the pixels in its reach change. */
export function groundMask() {
  let settled: GroundStroke[] = [], base = new Uint8Array(), live: Window | null = null, now: Mask | null = null;
  const rasterOf = ({x, z, side, px}: MaskBox): Raster => ({x, z, dx: side/px, dz: side/px, w: px, h: px});
  /** Everything painted, with an empty rim around it, in a square that leaves room to go on. */
  const fresh = (strokes: readonly GroundStroke[]): Mask => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const {path, size} of strokes) for (const [x, z] of path) {
      x0 = Math.min(x0, x-size/2); x1 = Math.max(x1, x+size/2); z0 = Math.min(z0, z-size/2); z1 = Math.max(z1, z+size/2);
    }
    let side = 128;
    while (side < Math.max(x1-x0, z1-z0)+64) side *= 2;
    const palette = paletteOf(strokes), across = palette.length > 4 ? 2 : 1, down = palette.length > 8 ? 2 : 1, px = Math.min(WIDEST/across, side*PX_PER_M), row = px*across;
    return {box: {x: Math.round((x0+x1-side)/2), z: Math.round((z0+z1-side)/2), side, px}, palette, across, down, data: new Uint8Array(4*row*px*down),
      planes: {step: 4, row, first: Array.from({length: 4*across*down}, (_, c) => { const k = c >> 2; return 4*px*(Math.floor(k/across)*row+k%across)+c%4; })}};
  };
  const inside = ({x, z, side}: MaskBox, {path, size}: GroundStroke) => path.every(([px, pz]) =>
    px-size/2 > x+1 && px+size/2 < x+side-1 && pz-size/2 > z+1 && pz+size/2 < z+side-1);
  return {
    get now() { return now; },
    /** Returns the pixels that changed in every square, or "all" with a new picture. Null where nothing did. */
    update(strokes: readonly GroundStroke[]): Window | "all" | null {
      if (!strokes.length) {
        const had = now;
        settled = []; base = new Uint8Array(); live = now = null;
        return had && "all";
      }
      const kept = !!now && settled.length <= strokes.length && settled.every((s, i) => s === strokes[i]), more = kept ? strokes.slice(settled.length) : [];
      const added = kept ? paletteOf(more).filter(id => !now!.palette.includes(id)) : [];
      if (!kept || now!.palette.length+added.length > now!.planes.first.length || !more.every(s => inside(now!.box, s))) {
        now = fresh(strokes);
        const raster = rasterOf(now.box);
        settled = strokes.slice(0, -1);
        for (const s of settled) layStroke(now.data, now.planes, now.palette, s, raster);
        base = now.data.slice();
        live = layStroke(now.data, now.planes, now.palette, strokes.at(-1)!, raster);
        return "all";
      }
      const {box, data, planes} = now!, raster = rasterOf(box), palette = now!.palette = added.length ? [...now!.palette, ...added] : now!.palette;
      let changed = live;
      if (live) for (const start of squares(now!)) for (let j = live.top; j < live.bottom; j++) {
        const from = start+4*(j*planes.row+live.left);
        data.set(base.subarray(from, from+4*(live.right-live.left)), from);
      }
      for (const s of more.slice(0, -1)) {
        layStroke(base, planes, palette, s, raster);
        changed = join(changed, layStroke(data, planes, palette, s, raster));
        settled = [...settled, s];
      }
      live = more.length ? layStroke(data, planes, palette, more.at(-1)!, raster) : null;
      return join(changed, live);
    },
  };
}
