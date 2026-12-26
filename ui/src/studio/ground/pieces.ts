import type {Kit, Mesh, Paint, Part} from "../model";
import type {SurfaceTile} from "../terrainSkin";
import {groundCover, paletteOf, reliefOf, sheetOf, type GroundStroke, type Raster} from "./strokes";
import {pavingCells,pavingPixels} from "./pavingMask";

/** The picture of the whole land: its corner, the size of a pixel in metres and how many there are. */
export interface GroundGrid {x0: number; z0: number; dx: number; dz: number; w: number; h: number}
/** The picture of the land has about half a metre per pixel on ordinary circuits and four megapixels at most. Its sides are
 * whole blocks of four pixels, which a compressed picture needs. Pure. */
export function groundGrid({x0, x1, z0, z1}: {x0: number; x1: number; z0: number; z1: number}): GroundGrid {
  const scale = Math.min(2, 2048/Math.max(x1-x0, z1-z0)), w = 4*Math.ceil((x1-x0)*scale/4), h = 4*Math.ceil((z1-z0)*scale/4);
  return {x0, z0, w, h, dx: (x1-x0)/w, dz: (z1-z0)/h};
}
/** Painted land with a material of its own. left, top, cols, rows: its pixels in the light over it (lightGrid), whole blocks of four. width, height: the
 * same in metres. slots: which textures it shows, first those of the land and then those of the palette. dropped: something had to go to keep four. */
export interface Piece {indices: Uint32Array; grip?: Uint8Array; left: number; top: number; cols: number; rows: number; width: number; height: number; slots: number[]; dropped: boolean}
type Top = Pick<Part, "position" | "indices" | "weights" | "grip">;

/** AC's ground shader mixes this many sharp textures. */
export const SLOTS = 4;
/** Pieces begin with the size of a Map2Lap tile, so far ones can be left out. To leave out unpainted land they halve down to the smallest. */
const LARGEST = 256, SMALLEST = 32;
/** What drawing one more piece is worth in pixels of its pictures. AC draws each on its own. */
const EACH = 256*256;
/** A texture counts on a face from this many square metres, or from this share of a small one. Specks of more than four are not worth a piece. */
const SPECK = 1, SPECK_SHARE = .1;
/** A face with more textures is cut in two until its sides are this short. */
const SHORTEST = 8;
/** The picture only says which texture lies where, and those bring their own sharpness. At 25 cm a hard rim is that soft. The shares of a Map2Lap
 * tile have 50 cm, and at 1 m the pixels of a rim showed in AC. */
const PX_PER_M = 4;
/** A share below this cannot be seen. */
const FAINT = 3;
/** Filtering reaches past the outermost face. Without room there the picture would show its opposite edge. */
const PAD = 2;

/** The pixels of the light over the pieces: those of the land, or on wide land so many of about a metre in one of them (each), so a piece lies
 * closely round its faces. fine: how many pixels of the shares lie in one of these, along each side. Pure. */
function lightGrid({x0, z0, dx, dz, w, h}: GroundGrid): GroundGrid & {each: number; fine: number} {
  const each = Math.max(1, Math.round(dx));
  return {x0, z0, dx: dx/each, dz: dz/each, w: w*each, h: h*each, each, fine: Math.max(1, Math.round(PX_PER_M*dx/each))};
}

/** Which strokes reach which square of so many metres, in the order they were laid. Pure. */
const CELL = 32, keyOf = (i: number, j: number) => (i+32768)*65536+j+32768;
function strokeCells(strokes: readonly GroundStroke[],paving?:readonly string[]) {
  const cells = new Map<number, GroundStroke[]>();
  if (paving) pavingCells(paving,CELL,(i,j)=>{
    const key=keyOf(i,j);
    if (!cells.has(key)) cells.set(key,[]);
  });
  for (const stroke of strokes) for (let k = 0, r = stroke.size/2, {path} = stroke; k < Math.max(1, path.length-1); k++) {
    const [ax, az] = path[k], [bx, bz] = path[k+1] ?? path[k], i1 = Math.floor((Math.max(ax, bx)+r)/CELL), j1 = Math.floor((Math.max(az, bz)+r)/CELL);
    for (let i = Math.floor((Math.min(ax, bx)-r)/CELL); i <= i1; i++) for (let j = Math.floor((Math.min(az, bz)-r)/CELL); j <= j1; j++) {
      const own = cells.get(keyOf(i, j));
      if (!own) cells.set(keyOf(i, j), [stroke]); else if (own[own.length-1] !== stroke) own.push(stroke);
    }
  }
  return cells;
}

/** The last paint slot can supply a base coat. Erasing strokes reveals this coat again. Pure. */
const PAVING="@paving";
function paintCover(strokes:readonly GroundStroke[],palette:readonly string[],raster:Raster,paving?:readonly string[]) {
  let cover=groundCover(strokes,palette,raster);
  if (!paving) return cover;
  const shares=pavingPixels(paving,raster);
  if (!shares) return cover;
  const n=palette.length;
  cover ??= new Uint8Array(shares.length*n);
  for (let i=0,k=0;i<shares.length;i++,k+=n) if (shares[i]>0) {
    let spare=255;
    for (let j=k;j<k+n-1;j++) spare-=cover[j];
    cover[k+n-1]=Math.max(0,Math.round(spare*shares[i]));
  }
  return cover;
}

/** Squares whose pixels are kept while faces are cut, at up to 64 kB each. */
const KEPT = 2000;
/** What the brush left on each face. most: the strongest share of each texture of the palette, 0 to 255. sum: the same over all of its pixels.
 * bare: the strongest share of the land. painted: whether anything shows. Seen from above, with the rim that filtering reaches. laid: strokeCells of
 * the strokes. kept: the pixels of squares that were looked at before, which fills up to its limit. Changes only kept. */
function facePaint(p: Float32Array, t: Uint32Array, palette: readonly string[], laid: ReturnType<typeof strokeCells>, kept?: Map<number, Uint8Array | null>,paving?:readonly string[]) {
  // Two pixels per metre are finer than the narrowest brush.
  const FINE = 2, w = CELL*FINE, n = palette.length, count = t.length/3, faces = new Map<number, number[]>();
  const most = new Uint8Array(count*n), sum = new Float32Array(count*n), bare = new Uint8Array(count), painted = new Uint8Array(count);
  for (let f = 0; f < count; f++) {
    const [a, b, c] = [3*t[3*f], 3*t[3*f+1], 3*t[3*f+2]], cell = (v: number) => Math.floor(v/CELL);
    const i1 = cell(Math.max(p[a], p[b], p[c])), j1 = cell(Math.max(p[a+2], p[b+2], p[c+2]));
    for (let i = cell(Math.min(p[a], p[b], p[c])); i <= i1; i++) for (let j = cell(Math.min(p[a+2], p[b+2], p[c+2])); j <= j1; j++) {
      const key = keyOf(i, j), own = faces.get(key);
      if (!laid.has(key)) bare[f] = 255; else if (own) own.push(f); else faces.set(key, [f]);
    }
  }
  // Square by square, so the pixels of only one are kept.
  for (const [key, own] of faces) {
    const x0 = (Math.floor(key/65536)-32768)*w, z0 = (key%65536-32768)*w;
    const cover = kept?.has(key) ? kept.get(key)! : paintCover(laid.get(key)!, palette, {x: x0/FINE, z: z0/FINE, dx: 1/FINE, dz: 1/FINE, w, h: w},paving);
    if (kept && kept.size < KEPT) kept.set(key, cover);
    if (!cover) { for (const f of own) bare[f] = 255; continue; }
    const total = new Uint16Array(w*w);
    for (let i = 0; i < cover.length; i++) total[Math.floor(i/n)] += cover[i];
    for (const f of own) {
      const at = (k: number, axis: number) => FINE*p[3*t[3*f+k]+axis]-(axis ? z0 : x0), xs = [at(0, 0), at(1, 0), at(2, 0)], zs = [at(0, 2), at(1, 2), at(2, 2)];
      const area = (xs[1]-xs[0])*(zs[2]-zs[0])-(xs[2]-xs[0])*(zs[1]-zs[0]);
      // Each side as a distance in pixels, positive inside. A wall is a line from above, and there all pixels of its box count.
      const sides = Math.abs(area) < 1 ? [] : [0, 1, 2].map(k => {
        const l = (k+1)%3, dx = xs[l]-xs[k], dz = zs[l]-zs[k], long = Math.sign(area)*Math.hypot(dx, dz);
        return [-dz/long, dx/long, (dz*xs[k]-dx*zs[k])/long];
      });
      const left = Math.max(0, Math.floor(Math.min(...xs))), right = Math.min(w-1, Math.floor(Math.max(...xs)));
      const top = Math.max(0, Math.floor(Math.min(...zs))), bottom = Math.min(w-1, Math.floor(Math.max(...zs)));
      for (let j = top; j <= bottom; j++) {
        // Between the sides of this row.
        let from = left, to = right;
        for (const [a, b, c] of sides) {
          const reach = -1-c-b*(j+.5);
          if (a > 1e-9) from = Math.max(from, Math.ceil(reach/a-.5));
          else if (a < -1e-9) to = Math.min(to, Math.floor(reach/a-.5));
          else if (reach > 0) to = -1;
        }
        for (let i = from; i <= to; i++) {
          const paint = total[j*w+i];
          if (255-paint > bare[f]) bare[f] = 255-paint;
          if (paint) for (let k = 0, pixel = n*(j*w+i); k < n; k++) {
            const v = cover[pixel+k];
            if (!v) continue;
            sum[f*n+k] += v;
            if (v > most[f*n+k]) most[f*n+k] = v;
            if (v >= FAINT) painted[f] = 1;
          }
        }
      }
    }
  }
  return {most, sum, bare, painted, perMetre: FINE*FINE};
}

type Land = Pick<Part, "position" | "weights">;
/** How many square metres of a face show each kind of land and then each texture of the palette, added to sum. Returns those that count, one bit
 * each. Changes sum. */
function kindsOf(f: number, [a, b, c]: readonly number[], {position: p, weights}: Land, paint: Shown, sum: Float64Array) {
  const layers = weights ? 4 : 1, n = sum.length-layers, unit = 255*paint.perMetre;
  const area = Math.abs((p[3*b]-p[3*a])*(p[3*c+2]-p[3*a+2])-(p[3*c]-p[3*a])*(p[3*b+2]-p[3*a+2]))/2, least = Math.min(SPECK, SPECK_SHARE*area);
  let kinds = 0, left = area;
  const count = (k: number, metres: number, most: number) => {
    sum[k] += metres;
    if (most >= FAINT && metres >= least) kinds |= 1 << k;
  };
  for (let k = 0; k < n; k++) {
    const metres = paint.sum[f*n+k]/unit;
    left -= metres;
    count(layers+k, metres, paint.most[f*n+k]);
  }
  for (let j = 0; j < layers; j++) {
    const share = weights ? (weights[4*a+j]+weights[4*b+j]+weights[4*c+j])/3 : 1;
    count(j, Math.max(0, left)*share, share*paint.bare[f]);
  }
  return kinds;
}
const bits = (v: number) => { let n = 0; for (; v; v &= v-1) n++; return n; };

const SIZES = {position: 3, normal: 3, uv: 2, weights: 4, tint: 4, tangent: 4} as const;
type Shown = ReturnType<typeof facePaint>;
/** shown with what was found on the faces ids afresh, in room for count faces. Pure. */
function renewed(shown: Shown, fresh: Shown, ids: readonly number[], count: number, n: number): Shown {
  const most = new Uint8Array(count*n), sum = new Float32Array(count*n), bare = new Uint8Array(count), painted = new Uint8Array(count);
  most.set(shown.most); sum.set(shown.sum); bare.set(shown.bare); painted.set(shown.painted);
  ids.forEach((f, i) => {
    most.set(fresh.most.subarray(i*n, (i+1)*n), f*n); sum.set(fresh.sum.subarray(i*n, (i+1)*n), f*n);
    bare[f] = fresh.bare[i]; painted[f] = fresh.painted[i];
  });
  return {most, sum, bare, painted, perMetre: shown.perMetre};
}

/** Cut through the faces that show more than four textures on their own. On wide land one face spans up to 45 m. Two faces that share an edge are
 * cut at its middle together, so no gap opens. An edge that only one face has can border on another mesh and stays whole. The land keeps its shape
 * and its first corners. shown: what the brush left on each face of it. Pure. */
export function refined<T extends Pick<Part, "position" | "normal" | "uv" | "indices"> & Partial<Part>>(part: T, strokes: readonly GroundStroke[] | undefined): {part: T; shown?: Shown} {
  const palette = paletteOf(strokes ?? []), sum = new Float64Array((part.weights ? 4 : 1)+palette.length);
  if (!strokes || !palette.length) return {part};
  const laid = strokeCells(strokes), kept = new Map<number, Uint8Array | null>();
  let made: Record<string, number[]> | undefined, t: number[] = [];
  let grip: number[] | undefined;
  let {position, weights} = part, corners = part.indices, ids: number[] | undefined, shown: Shown | undefined;
  for (;;) {
    // The first look is at all of the land, the others go back to the same few squares.
    const paint = facePaint(position, corners, palette, laid, ids && kept), crowded: number[] = [];
    shown = shown && ids ? renewed(shown, paint, ids, t.length/3, palette.length) : paint;
    for (let i = 0; i < corners.length/3; i++) {
      if (paint.painted[i] && bits(kindsOf(i, [corners[3*i], corners[3*i+1], corners[3*i+2]], {position, weights}, paint, sum)) > SLOTS) crowded.push(ids ? ids[i] : i);
    }
    if (!crowded.length) break;
    if (!made) {
      t = Array.from(part.indices);
      if (part.grip) grip = Array.from(part.grip);
      made = Object.fromEntries(Object.keys(SIZES).filter(key => part[key as keyof typeof SIZES]).map(key => [key, Array.from(part[key as keyof typeof SIZES]!)]));
    }
    const p = made.position, own = made, edge = (a: number, b: number) => Math.min(a, b)*2**26+Math.max(a, b);
    const sides = new Map<number, number[]>(crowded.flatMap(f => [0, 1, 2].map(k => [edge(t[3*f+k], t[3*f+(k+1)%3]), []])));
    for (let f = 0; f < t.length/3; f++) for (let k = 0; k < 3; k++) sides.get(edge(t[3*f+k], t[3*f+(k+1)%3]))?.push(f);
    const again = new Set<number>(), touched = new Set<number>();
    for (const f of crowded) {
      if (touched.has(f)) { again.add(f); continue; }
      let long = SHORTEST, a = -1, b = -1;
      for (let k = 0; k < 3; k++) {
        const i = t[3*f+k], j = t[3*f+(k+1)%3], length = Math.hypot(p[3*i]-p[3*j], p[3*i+2]-p[3*j+2]);
        if (length > long && sides.get(edge(i, j))!.length === 2) { long = length; a = i; b = j; }
      }
      if (a < 0) continue;
      const both = sides.get(edge(a, b))!;
      if (both.some(g => touched.has(g))) { again.add(f); continue; }
      const middle = p.length/3;
      for (const key of Object.keys(own) as (keyof typeof SIZES)[]) {
        const size = SIZES[key], values = Array.from({length: size}, (_, i) => (own[key][size*a+i]+own[key][size*b+i])/2);
        const length = key === "normal" ? Math.hypot(...values) || 1 : 1;
        own[key].push(...values.map(v => v/length));
      }
      for (const g of both) {
        const k = [0, 1, 2].find(k => edge(t[3*g+k], t[3*g+(k+1)%3]) === edge(a, b))!, [i, j, c] = [t[3*g+k], t[3*g+(k+1)%3], t[3*g+(k+2)%3]];
        t.splice(3*g, 3, i, middle, c);
        const other = t.length/3;
        t.push(middle, j, c);
        if (grip) grip.push(grip[g]);
        for (const face of [g, other]) { touched.add(face); again.add(face); }
      }
    }
    if (!again.size) break;
    ids = [...again];
    position = Float32Array.from(p);
    weights = made.weights && Float32Array.from(made.weights);
    corners = Uint32Array.from(ids.flatMap(f => [t[3*f], t[3*f+1], t[3*f+2]]));
  }
  if (!made) return {part, shown};
  return {shown, part: {...part, ...Object.fromEntries(Object.entries(made).map(([key, values]) => [key, key === "tint" ? Uint8Array.from(values) : Float32Array.from(values)])),
    indices: Uint32Array.from(t), ...grip && {grip: Uint8Array.from(grip)}}};
}

/** Take the painted faces out of the land, in pieces that show four textures at most. Where more meet, faces with the same ones share a piece. The
 * pieces follow the paint: large where it is wide, small where much of a large one would be unpainted land. No face is cut, so the land stays closed. shown: from refined, if that ran. Pure. */
export function splitGround(top: Top, strokes: readonly GroundStroke[] | undefined, grid: GroundGrid, shown?: Shown,paving?:readonly string[]): {rest: Uint32Array; restGrip?: Uint8Array; pieces: Piece[]; palette: string[]} {
  const {position: p, indices: t, weights, grip} = top;
  const palette = paletteOf(strokes ?? []);
  if (paving) palette.push(PAVING);
  if (!palette.length) return {rest: t, restGrip: grip, pieces: [], palette};
  const layers = weights ? 4 : 1, n = palette.length, light = lightGrid(grid), {fine} = light;
  const paint = shown && !paving ? shown : facePaint(p,t,palette,strokeCells(strokes ?? [],paving),undefined,paving);
  const cost = (pieces: Piece[]) => pieces.reduce((sum, {cols, rows}) => sum+EACH+cols*rows*fine*fine, 0);
  /** The faces by their middle, in squares of a size. */
  const sorted = (faces: number[], size: number) => {
    const cells = new Map<number, number[]>();
    for (const f of faces) {
      const [a, b, c] = [3*t[3*f], 3*t[3*f+1], 3*t[3*f+2]], key = keyOf(Math.floor((p[a]+p[b]+p[c])/3/size), Math.floor((p[a+2]+p[b+2]+p[c+2])/3/size));
      const cell = cells.get(key);
      if (cell) cell.push(f); else cells.set(key, [f]);
    }
    return [...cells.values()];
  };
  const own = new Int32Array(t.length/3), corners = (f: number) => [t[3*f], t[3*f+1], t[3*f+2]];
  const whole = (faces: number[]): Piece => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, seen = 0;
    const sum = new Float64Array(layers+n), most = new Uint8Array(n);
    for (const f of faces) {
      for (const k of corners(f)) { const x = p[3*k], z = p[3*k+2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      kindsOf(f, corners(f), top, paint, sum);
      for (let k = 0; k < n; k++) most[k] = Math.max(most[k], paint.most[f*n+k]);
      seen |= own[f];
    }
    const span = (low: number, high: number, from: number, d: number) => {
      const first = Math.floor((low-from)/d)-PAD;
      return [first, 4*Math.ceil((Math.ceil((high-from)/d)+PAD-first)/4)];
    };
    const [left, cols] = span(x0, x1, light.x0, light.dx), [above, rows] = span(z0, z1, light.z0, light.dz);
    // Those that count come first, and free places go to the specks. What an eraser left too faint to see is none.
    const rank = (k: number) => (seen >> k & 1 ? 1e12 : 0)+sum[k], slots = [...sum.keys()].filter(k => sum[k] > 0 && (k < layers || most[k-layers] >= FAINT) || seen >> k & 1).sort((a, b) => rank(b)-rank(a)).slice(0, SLOTS).sort((a, b) => a-b);
    return {indices: Uint32Array.from(faces.flatMap(corners)), grip: grip && Uint8Array.from(faces, f => grip[f]),
      left, top: above, cols, rows, width: cols*light.dx, height: rows*light.dz, slots, dropped: bits(seen) > SLOTS};
  };
  /** Faces of one square in groups with four textures at most. Those with the most textures lead, the others join where they add the fewest. */
  const grouped = (faces: number[]) => {
    const alike = new Map<number, number[]>(), groups: {kinds: number; faces: number[]}[] = [];
    for (const f of faces) { const same = alike.get(own[f]); if (same) same.push(f); else alike.set(own[f], [f]); }
    for (const [kinds, same] of [...alike].sort(([a, f], [b, g]) => bits(b)-bits(a) || g.length-f.length)) {
      let best: typeof groups[number] | undefined, least = Infinity;
      for (const group of groups) {
        const both = bits(group.kinds | kinds), more = both-bits(group.kinds);
        if ((both <= SLOTS || !more) && more < least) { best = group; least = more; }
      }
      if (best) { best.kinds |= kinds; best.faces.push(...same); } else groups.push({kinds, faces: [...same]});
    }
    return groups.map(group => whole(group.faces));
  };
  const cut = (faces: number[], size: number): Piece[] => {
    const here = grouped(faces);
    if (size <= SMALLEST) return here;
    const parts = sorted(faces, size/2).flatMap(cell => cut(cell, size/2));
    return cost(parts) < cost(here) ? parts : here;
  };
  const painted: number[] = [];
  for (let f = 0; f < t.length/3; f++) if (paint.painted[f]) painted.push(f);
  if (!painted.length) return {rest: t, restGrip: grip, pieces: [], palette};
  for (const f of painted) own[f] = kindsOf(f, corners(f), top, paint, new Float64Array(layers+n));
  // Keep the untouched part in flat buffers. A short stroke need not create millions of corner arrays.
  const rest = new Uint32Array(t.length-3*painted.length), restGrip = grip && new Uint8Array(rest.length/3);
  for (let f = 0, j = 0; f < t.length/3; f++) if (!paint.painted[f]) {
    if (restGrip) restGrip[j/3] = grip![f];
    rest[j++] = t[3*f]; rest[j++] = t[3*f+1]; rest[j++] = t[3*f+2];
  }
  return {rest, restGrip, pieces: sorted(painted, LARGEST).flatMap(cell => cut(cell, LARGEST)), palette};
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
  return {indices, grip: piece.grip, position: Float32Array.from(used.flatMap(i => [p[3*i], p[3*i+1], p[3*i+2]])), normal: Float32Array.from(used.flatMap(i => [n[3*i], n[3*i+1], n[3*i+2]])),
    uv: Float32Array.from(used.flatMap(i => [(p[3*i]-grid.x0)/piece.width, (p[3*i+2]-grid.z0)/piece.height]))};
}

/** Sort faces into those that the brush reached and the rest. Steep ones have their scan from the side and the paint has not, so a painted wall
 * must become ground. Pure. */
export function reached(p: Float32Array, faces: Uint32Array, strokes: readonly GroundStroke[] | undefined, grip?: Uint8Array,paving?:readonly string[]):
    [painted: Uint32Array, rest: Uint32Array, paintedGrip?: Uint8Array, restGrip?: Uint8Array] {
  const palette = paletteOf(strokes ?? []);
  if (paving) palette.push(PAVING);
  if (!faces.length || !palette.length) return [new Uint32Array(), faces, undefined, grip];
  const paint = facePaint(p,faces,palette,strokeCells(strokes ?? [],paving),undefined,paving).painted, painted: number[] = [], rest: number[] = [];
  const paintedGrip: number[] = [], restGrip: number[] = [];
  for (let f = 0; f < faces.length; f += 3) {
    (paint[f/3] ? painted : rest).push(faces[f], faces[f+1], faces[f+2]);
    if (grip) (paint[f/3] ? paintedGrip : restGrip).push(grip[f/3]);
  }
  return [Uint32Array.from(painted), Uint32Array.from(rest), grip && Uint8Array.from(paintedGrip), grip && Uint8Array.from(restGrip)];
}

/** The painted land of an export: the whole of it for the pictures, what stays, and its pieces with their materials. tiles: the scans of the
 * design, or none where the land has colours only. paints: the scans of the brush. Pure. */
export function paintedLand(whole: Part, strokes: readonly GroundStroke[] | undefined, bounds: Parameters<typeof groundGrid>[0], paints: NonNullable<Kit["paints"]>, tiles: readonly SurfaceTile[] = [],
  base?:{paving:readonly string[];tile:SurfaceTile}) {
  const {part: top, shown} = refined(whole, strokes), grid = groundGrid(bounds), {rest, restGrip, pieces, palette} = splitGround(top, strokes, grid, shown,base?.paving);
  if (!pieces.length) return;
  const layers = top.weights ? 4 : 1;
  const parts = pieces.map((piece, i): Part => ({...piecePart(top, piece, grid), material: {name: "Painted ground "+i, texture: "paint_ground_"+i, layers: {
    width: piece.width, height: piece.height, mask: "paint_mask_"+i, tiles: piece.slots.map((slot): SurfaceTile => {
      const own = palette[slot-layers];
      if (!own) return tiles[slot] ?? {texture: "paint_white", metres: piece.width};
      if (own===PAVING && base) return base.tile;
      return paintOf(own, paints);
    })}}}));
  return {whole: top, grid, pieces, palette, strokes: strokes ?? [], paving:base?.paving, parts: [{...top, indices: rest, grip: restGrip}, ...parts]};
}

const paintOf = (id: string, paints: NonNullable<Kit["paints"]>): SurfaceTile => {
  // Only what still shows gets here, so a texture that was painted over or erased may be gone from the Library.
  if (!paints[id]) throw new Error("A painted texture could not be read. Check that Map2Lap is running and that the texture is still in the Library.");
  const {repeat: [metres, along], normal} = paints[id];
  return {texture: sheetOf(id), metres, along, normal: normal && reliefOf(id)};
};
/** How many metres the scan of a runoff covers along x and z, read from the first face that says so. A strip along the road measures from the road,
 * but its scan keeps its size. Pure. */
function sizeOf({position: p, uv, indices: t}: Part): [number, number] {
  for (let f = 0; f < t.length; f += 3) {
    const [a, b, c] = [t[f], t[f+1], t[f+2]], x1 = p[3*b]-p[3*a], z1 = p[3*b+2]-p[3*a+2], x2 = p[3*c]-p[3*a], z2 = p[3*c+2]-p[3*a+2], area = x1*z2-x2*z1;
    if (Math.abs(area) < 1e-3) continue;
    const slope = (k: 0 | 1) => {
      const d1 = uv[2*b+k]-uv[2*a+k], d2 = uv[2*c+k]-uv[2*a+k];
      return Math.hypot((d1*z2-d2*z1)/area, (d2*x1-d1*x2)/area);
    };
    const u = slope(0), v = slope(1);
    if (u > 1e-6 && v > 1e-6) return [1/u, 1/v];
  }
  return [4, 4];
}

/** The runoffs under the paint: their meshes with the painted faces in pieces of their own. The rest of a painted runoff takes the same shader and
 * phase, so no seam shows. Every mesh keeps its name and so its grip. own: the materials whose scans are needed. Changes nothing. Pure. */
export function paintedRunoffs<T extends Mesh & {paintable?: boolean}>(meshes: readonly T[], strokes: readonly GroundStroke[] | undefined, bounds: Parameters<typeof groundGrid>[0], paints: NonNullable<Kit["paints"]>) {
  if (!strokes?.length) return;
  const grid = groundGrid(bounds), palette = paletteOf(strokes), pieces: Piece[] = [], own: Paint[] = [];
  const next = meshes.map(mesh => mesh.paintable ? {...mesh, parts: mesh.parts.flatMap((whole): Part[] => {
    const {part, shown} = refined(whole, strokes), split = splitGround(part, strokes, grid, shown), {material} = part;
    if (!split.pieces.length) return [whole];
    own.push(material);
    const [metres, along] = sizeOf(part), scan: SurfaceTile = {texture: material.texture!, metres, along, normal: material.normalMap};
    const lay = (piece: Piece, texture: string, mask: string, tiles: SurfaceTile[]): Part =>
      ({...piecePart(part, piece, grid), material: {name: material.name+"_painted", texture, emissive: material.emissive, layers: {width: piece.width, height: piece.height, mask, tiles}}});
    const rest = split.rest.length ? [lay({indices: split.rest, grip: split.restGrip, left: 0, top: 0, cols: 0, rows: 0, width: metres, height: along, slots: [0], dropped: false}, "paint_white", "paint_whole", [scan])] : [];
    return [...rest, ...split.pieces.map(piece => {
      const i = pieces.push(piece)-1;
      return lay(piece, "paint_rim_"+i, "paint_rim_mask_"+i, piece.slots.map(slot => slot ? paintOf(palette[slot-1], paints) : scan));
    })];
  })} : mesh);
  return pieces.length ? {meshes: next, pieces, own, grid, palette, strokes} : undefined;
}

/** The brightness that the painted textures get where the land has colours of its own, as the scans of a design do. */
const NEUTRAL = 202;

/** The pictures of the land, or a part of them. left, top: its first pixel in the whole. w: the pixels in a row. */
export interface LandPart {pixels: Uint8ClampedArray<ArrayBuffer> | null; mask: Uint8Array<ArrayBuffer> | null; left: number; top: number; w: number}
/** What bakePiece reads for a piece, copied: its pixels and one more on each side to blend with. Pure. */
export function partOf({pixels, mask, w}: LandPart, piece: Piece, grid: GroundGrid): LandPart {
  const inside = (v: number, count: number) => Math.max(0, Math.min(count-1, v));
  const {each} = lightGrid(grid), first = (v: number) => Math.floor(v/each)-1, last = (v: number) => Math.ceil(v/each);
  const left = inside(first(piece.left), grid.w), right = inside(last(piece.left+piece.cols), grid.w), top = inside(first(piece.top), grid.h), bottom = inside(last(piece.top+piece.rows), grid.h);
  const across = right-left+1;
  const cropped = <T extends Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>>(data: T, own: T) => {
    for (let j = top; j <= bottom; j++) own.set(data.subarray(4*(j*w+left), 4*(j*w+right+1)), 4*(j-top)*across);
    return own;
  };
  const size = 4*across*(bottom-top+1);
  return {pixels: pixels && cropped(pixels, new Uint8ClampedArray(size)), mask: mask && cropped(mask, new Uint8Array(size)), left, top, w: across};
}

/** The two pictures of a piece: which texture shows where (mask, w × h), and the light over them (light, lw × lh). pixels, mask: those of the whole
 * land. Over scans the light is only that of the land, pixel by pixel. Without a mask the land's own colours lie in its pixels, and the paint takes
 * them away, as finely as it lies. Without pixels it is a runoff, whose scan has its full brightness. part: where pixels and mask lie in the land,
 * if they are not all of it. Pure. */
export function bakePiece(piece: Piece, strokes: readonly GroundStroke[], palette: readonly string[], grid: GroundGrid, pixels: Uint8ClampedArray | null, mask: Uint8Array | null,
  part: Pick<LandPart, "left" | "top" | "w"> = {left: 0, top: 0, w: grid.w},paving?:readonly string[]) {
  const {each, fine, x0, z0, dx, dz} = lightGrid(grid), w = piece.cols*fine, h = piece.rows*fine, layers = mask ? 4 : 1, {slots} = piece, n = palette.length;
  const raster: Raster = {x: x0+piece.left*dx, z: z0+piece.top*dz, dx: dx/fine, dz: dz/fine, w, h};
  const cover = paintCover(strokes,palette,raster,paving) ?? new Uint8Array(w*h*n), shares = new Uint8Array(w*h*4);
  const clamp = (v: number, most: number) => Math.max(0, Math.min(most, v)), wrap = (v: number, n: number) => (v%n+n)%n;
  const lw = mask ? piece.cols : w, lh = mask ? piece.rows : h, light = new Uint8Array(lw*lh*4), own = new Float64Array(slots.length);
  /** The land at a place in pixels of the light, blended between its own pixels as the graphics card does. */
  const reader = (x: number, z: number) => {
    const gx = x/each-.5, gz = z/each-.5, a = Math.floor(gx), b = Math.floor(gz), u = gx-a, v = gz-b;
    const l = clamp(a, grid.w-1)-part.left, r = clamp(a+1, grid.w-1)-part.left, o = part.w*(clamp(b, grid.h-1)-part.top), q = part.w*(clamp(b+1, grid.h-1)-part.top);
    return (data: ArrayLike<number>, k: number) => (data[4*(o+l)+k]*(1-u)+data[4*(o+r)+k]*u)*(1-v)+(data[4*(q+l)+k]*(1-u)+data[4*(q+r)+k]*u)*v;
  };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = reader(piece.left+(i+.5)/fine, piece.top+(j+.5)/fine);
    const pixel = n*(j*w+i);
    let painted = 0;
    for (let k = 0; k < n; k++) painted += cover[pixel+k];
    const bare = Math.max(0, 1-painted/255);
    let best = 0, ground = 0, retained = 0, strongest = -1;
    for (let k = 0; k < slots.length; k++) {
      const slot = slots[k];
      if (slot >= layers) retained += own[k] = cover[pixel+slot-layers];
      else {
        ground += own[k] = bare && bare*(mask ? at(mask, slot) : 255);
        if (strongest < 0 || own[k] > own[strongest]) strongest = k;
      }
      if (own[k] > own[best]) best = k;
    }
    // A paint slot can displace one of AC's four ground scans. Redistribute the
    // unpainted fraction among the remaining scans without widening the stroke.
    if (mask && painted && ground) {
      const factor = (255-painted)/ground;
      for (let k = 0; k < slots.length; k++) if (slots[k] < layers) own[k] *= factor;
      ground = 255-painted;
      if (retained === painted) best = strongest;
    }
    const sum = ground+retained;
    // The pictures start at the corner of the land and repeat.
    const to = 4*(wrap(piece.top*fine+j, h)*w+wrap(piece.left*fine+i, w));
    let left = 255;
    for (let k = 0; k < slots.length; k++) if (k !== best) left -= shares[to+k] = sum ? Math.round(255*own[k]/sum) : 0;
    shares[to+best] = left;
    if (mask) continue;
    for (let k = 0; k < 3; k++) light[to+k] = (pixels ? at(pixels, k) : 255)*bare+NEUTRAL*(1-bare);
    light[to+3] = 255;
  }
  if (mask && pixels) for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
    const at = reader(piece.left+i+.5, piece.top+j+.5), to = 4*(wrap(piece.top+j, lh)*lw+wrap(piece.left+i, lw));
    for (let k = 0; k < 3; k++) light[to+k] = Math.round(at(pixels, k));
    light[to+3] = 255;
  }
  return {w, h, mask: shares, lw, lh, light};
}
