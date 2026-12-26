import {smooth} from "../landscape";
import {blocks, cutter, longer, squares, type Box} from "./finer";
import {freshTile, placeOf, reader, TILE, type Relief, type ReliefTile} from "./relief";
import {bySpeed, presses, type SculptStroke} from "./sculpt";

/** By hand the land rises or falls from the shoulder of the road by this much per metre at most, so a rock face can stand beside the road, never on it. */
const CLIMB = 3;
/** Beside the road the shoulder keeps its fall. */
const SHOULDER = 2;
/** At full strength Smooth and Flatten bring the land this much closer to the wanted shape per second, and this much per width of the brush on the way: all
 * but 1/e^x. By the way, so that one fast pass leaves an even strip. Every brush makes the land its own at this pace. */
const PULL = 16, PASS = 8;
/** Metres between the vertices of the shown land under a small and a large brush, and the most vertices that it may get this way. */
const FINE = [1.5, 5] as const, LARGEST = 400000;
/** Metres within which Smooth evens out bumps, from a small brush to a large one. */
const LOOK = [6, 40] as const;

const most = (bank: number) => CLIMB*Math.max(0, bank-SHOULDER);
/** How far the shaped land lies above its landform, as far as the road beside it allows. Pure. */
export const liftOf = (base: number, bank: number, d: number, w: number) => Math.max(-most(bank), Math.min(most(bank), d-w*base));

/** What a brush needs to go on from a shaped land. For each vertex: banks: metres beside the road, or beside what is level with it, base: the height of the
 * landform, floor and roof: the least height over a tunnel and the greatest below a bridge. cut: the land before cliffs were carved into it, if any were. */
export interface Sculpted {banks: Float32Array; base: Float32Array; floor?: Float32Array; roof?: Float32Array;
  bounds?: {faces: Float32Array; points: Float32Array; cut?: Float32Array};
  cut?: {positions: Float32Array; triangles: Uint32Array; banks: Float32Array; base: Float32Array}}

/** Bounds for the shown mesh and, under cliffs, its original landform. Pure. */
export function prepareBrush(land: Sculpted, positions: Float32Array, triangles: ArrayLike<number>) {
  const cut = land.cut && blocks(land.cut.positions, land.cut.triangles);
  return {...land, bounds: {faces: blocks(positions, triangles), points: blocks(positions), cut}};
}

/** One pass of a sliding mean along the rows or columns of a square of n nodes. count: how many nodes with land each sum has. Changes both. */
function slide(sum: Float64Array, count: Float64Array, n: number, reach: number, along: 1 | 0) {
  const a = new Float64Array(n+1), c = new Float64Array(n+1), step = along ? 1 : n;
  for (let line = 0; line < n; line++) {
    const start = along ? line*n : line;
    for (let i = 0; i < n; i++) { a[i+1] = a[i]+sum[start+i*step]; c[i+1] = c[i]+count[start+i*step]; }
    for (let i = 0; i < n; i++) { const from = Math.max(0, i-reach), to = Math.min(n, i+reach+1); sum[start+i*step] = a[to]-a[from]; count[start+i*step] = c[to]-c[from]; }
  }
}

/** t: height at each node, NaN without land. w: how much of it is shaped. base and bank: as in Sculpted. pressed: nodes that a brush has
 * changed and the map does not know yet. */
interface Sheet {pressed: Set<number>; x: number; z: number; t: Float32Array; w: Float32Array; base: Float32Array; bank: Float32Array; tile: ReliefTile; own: boolean}

/** Lays strokes into the map of the shaped land and shows it at once at the vertices of a mesh. p and triangles: that mesh, which shows `relief`. */
export function painter(land: Sculpted, mesh: Float32Array, triangles: ArrayLike<number>, relief: Relief = {tiles: {}}) {
  let {banks, base, floor, roof} = land, p = mesh;
  // Only vertices reached by a brush need a copy of their original height.
  const before = new Map<number, number>(), original = (i: number) => before.get(i) ?? p[3*i+1];
  const bounds = land.bounds ?? prepareBrush(land, mesh, triangles).bounds;
  const ground = land.cut ?? {positions: p, triangles, banks, base}, first = reader(relief), done: {box: Box; most: number}[] = [];
  let finer: ReturnType<typeof cutter> | undefined;
  const shown = () => finer ??= cutter(p, triangles, i => land.banks[i] >= 0, bounds.faces);
  const near = squares(banks.length, i => banks[i] > 0 ? [p[3*i], p[3*i+2], p[3*i], p[3*i+2]] : null, bounds.points);
  let now = relief;
  const sheets = new Map<string, Sheet>();

  /** The triangles of the landform by their place. The bed below the road is none of them. */
  const under = squares(ground.triangles.length/3, k => {
      const {positions: q, triangles: t} = ground, [a, b, c] = [3*t[3*k], 3*t[3*k+1], 3*t[3*k+2]];
      // The bed below the road is no land.
      if (Math.min(ground.banks[a/3], ground.banks[b/3], ground.banks[c/3]) < 0) return null;
      return [Math.min(q[a], q[b], q[c]), Math.min(q[a+2], q[b+2], q[c+2]), Math.max(q[a], q[b], q[c]), Math.max(q[a+2], q[b+2], q[c+2])];
  }, bounds.cut ?? bounds.faces);
  /** The heights of the landform at the nodes of a tile, from the triangles over it. */
  function sheet(key: string): Sheet {
    const known = sheets.get(key);
    if (known) return known;
    const [x, z] = placeOf(key), {positions: q, triangles: t} = ground, tile = now.tiles[key] ?? freshTile(), size = TILE*TILE;
    const made: Sheet = {pressed: new Set(), x, z, t: new Float32Array(size).fill(NaN), w: Float32Array.from(tile.w, v => v/255), base: new Float32Array(size), bank: new Float32Array(size), tile, own: !now.tiles[key]};
    for (const k of under.find([x, z, x+TILE-1, z+TILE-1])) {
      const [a, b, c] = [t[3*k], t[3*k+1], t[3*k+2]], ax = q[3*a], az = q[3*a+2], ux = q[3*b]-ax, uz = q[3*b+2]-az, vx = q[3*c]-ax, vz = q[3*c+2]-az, area = ux*vz-uz*vx;
      if (!area) continue;
      const x0 = Math.max(x, Math.ceil(ax+Math.min(0, ux, vx))), x1 = Math.min(x+TILE-1, Math.floor(ax+Math.max(0, ux, vx)));
      const z0 = Math.max(z, Math.ceil(az+Math.min(0, uz, vz))), z1 = Math.min(z+TILE-1, Math.floor(az+Math.max(0, uz, vz)));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const s = ((i-ax)*vz-(j-az)*vx)/area, r = (ux*(j-az)-uz*(i-ax))/area;
        if (s < -1e-6 || r < -1e-6 || s+r > 1+1e-6) continue;
        const n = (j-z)*TILE+i-x, mix = (v: Float32Array) => v[a]+s*(v[b]-v[a])+r*(v[c]-v[a]), h = mix(ground.base), bank = mix(ground.banks);
        made.base[n] = h;
        made.bank[n] = bank;
        made.t[n] = h+liftOf(h, bank, tile.d[n], tile.w[n]/255);
      }
    }
    sheets.set(key, made);
    return made;
  }
  /** Visit the nodes of a box, sheet by sheet and row by row. */
  function rows(x0: number, z0: number, x1: number, z1: number, visit: (s: Sheet, k: number, i: number, j: number, n: number) => void) {
    for (let b = Math.floor(z0/TILE); b <= Math.floor(z1/TILE); b++) for (let a = Math.floor(x0/TILE); a <= Math.floor(x1/TILE); a++) {
      const s = sheet(a+","+b), i = Math.max(x0, s.x), n = Math.min(x1, s.x+TILE-1)-i+1;
      for (let j = Math.max(z0, s.z); j <= Math.min(z1, s.z+TILE-1); j++) visit(s, (j-s.z)*TILE+i-s.x, i, j, n);
    }
  }

  /** The land as Smooth wants it: the mean around each node of the box. */
  function evened(x0: number, z0: number, x1: number, z1: number, look: number) {
    // Two sliding means of half the way make a soft one, and take the same time for any width.
    const reach = Math.max(1, Math.round(look/2)), left = x0-2*reach, top = z0-2*reach, n = Math.max(x1-x0, z1-z0)+4*reach+1, sum = new Float64Array(n*n), all = new Float64Array(n*n);
    rows(left, top, left+n-1, top+n-1, (s, k, i, j, m) => {
      const at = (j-top)*n+i-left;
      for (let c = 0; c < m; c++) { const h = s.t[k+c]; if (h === h) { sum[at+c] = h; all[at+c] = 1; } }
    });
    for (let round = 0; round < 2; round++) { slide(sum, all, n, reach, 1); slide(sum, all, n, reach, 0); }
    return (i: number, j: number) => { const k = (j-top)*n+i-left; return sum[k]/all[k]; };
  }

  function press({kind, size, amount, soft, level = 0}: SculptStroke, x: number, z: number, seconds: number, metres: number, done: Set<Sheet>) {
    const r = size/2, x0 = Math.ceil(x-r), x1 = Math.floor(x+r), z0 = Math.ceil(z-r), z1 = Math.floor(z+r);
    const aim = kind === "smooth" ? evened(x0, z0, x1, z1, Math.max(LOOK[0], Math.min(LOOK[1], size/3))) : null;
    const pace = PULL*seconds+PASS*metres/size, by = (kind === "raise" ? amount : -amount)*seconds, moves = bySpeed(kind);
    rows(x0, z0, x1, z1, (s, k, i, j, m) => {
      for (let c = 0; c < m; c++) {
        const at = k+c, d = Math.hypot(i+c-x, j-z), bank = s.bank[at], h = s.t[at];
        if (d >= r || h !== h || bank <= SHOULDER) continue;
        const share = smooth(Math.min(1, (r-d)/(r*soft))), next = moves ? h+by*share : h+((aim ? aim(i+c, j) : level)-h)*(1-Math.exp(-pace*amount*share));
        // What the road holds back must not pile up, or lowering would do nothing for a while.
        s.t[at] = Math.max(s.base[at]-most(bank), Math.min(s.base[at]+most(bank), next));
        s.w[at] = 1-(1-s.w[at])*Math.exp(-pace*share);
        s.pressed.add(at);
        done.add(s);
      }
    });
  }
  /** Bring the map up to date with what was pressed. The rest keeps its shape, also where a road or the edge of the land hides it now. Tiles that were handed out stay as they are. */
  function store(done: Set<Sheet>) {
    if (!done.size) return;
    const tiles = {...now.tiles};
    for (const s of done) {
      if (!s.own) s.tile = {d: s.tile.d.slice(), w: s.tile.w.slice()};
      s.own = true;
      for (const k of s.pressed) {
        const w = Math.round(255*s.w[k]);
        s.tile.w[k] = w;
        s.tile.d[k] = s.t[k]-(1-w/255)*s.base[k];
      }
      s.pressed.clear();
      tiles[s.x/TILE+","+s.z/TILE] = s.tile;
    }
    now = {tiles};
  }
  /** Height of a vertex that the map gives it. */
  const height = (i: number, read: typeof first) => {
    const [d, w] = read(p[3*i], p[3*i+2]);
    return Math.min(roof?.[i] ?? Infinity, Math.max(floor?.[i] ?? -Infinity, base[i]+liftOf(base[i], banks[i], d, w)));
  };
  /** Show the map at the vertices of a box. Returns them. */
  function refresh(x0: number, z0: number, x1: number, z1: number) {
    const read = reader(now), found = near.find([x0-1, z0-1, x1+1, z1+1]);
    for (const i of found) {
      const old = p[3*i+1];
      settle(i, read);
      if (p[3*i+1] === old) found.delete(i);
      else if (!before.has(i)) before.set(i, old);
    }
    return found;
  }
  function settle(i: number, read: typeof first) {
    const h = height(i, read), start = original(i), other = start-height(i, first);
    // A beach had moved the land here, which stays the least of it. Cliffs stand out from the land wherever that goes.
    p[3*i+1] = land.cut ? h+other : other > .001 ? Math.max(start, h) : other < -.001 ? Math.min(start, h) : h;
  }
  /** Cut the shown land finer around the places of a brush, so that it moves nothing beside it. Returns null where that is done already. parents: both
   * ends of the edge that each new vertex halves. */
  function refine({size, path}: Pick<SculptStroke, "size" | "path">) {
    const most = Math.max(FINE[0], Math.min(FINE[1], size/6)), r = size/2+most, ahead = Math.max(12, Math.min(40, size/2)), parents: number[] = [], start = banks.length;
    const sources: number[] = [];
    let made: ReturnType<ReturnType<typeof cutter>["cut"]> = null;
    for (let k = 0; k < path.length; k++) {
      const [x, z] = path[k], [ax, az] = path[k-1] ?? path[k], n = Math.ceil(Math.hypot(x-ax, z-az)/ahead)+1;
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i/(n-1) : 1, u = ax+(x-ax)*t, v = az+(z-az)*t;
        if (p.length/3 > LARGEST || done.some(({box: [x0, z0, x1, z1], most: m}) => m <= most && x0 <= u-r && x1 >= u+r && z0 <= v-r && z1 >= v+r)) continue;
        const box: Box = [u-r-ahead, v-r-ahead, u+r+ahead, v+r+ahead];
        done.push({box, most});
        const more = shown().cut(box, most);
        if (more) {
          made = more; p = more.positions;
          for (const a of more.parents) parents.push(a);
          for (const f of more.sources) sources.push(f);
        }
      }
    }
    if (!made) return null;
    const total = p.length/3;
    [banks, base] = [banks, base].map(list => longer(list, total));
    floor &&= longer(floor, total);
    roof &&= longer(roof, total);
    const read = reader(now);
    for (let i = start; i < total; i++) {
      const a = parents[2*(i-start)], b = parents[2*(i-start)+1];
      for (const list of [banks, base, floor, roof]) if (list) list[i] = (list[a]+list[b])/2;
      before.set(i, Math.fround(height(i, first)+(original(a)-height(a, first)+original(b)-height(b, first))/2));
      settle(i, read);
      near.add(i);
    }
    return {positions: p, triangles: made.triangles, parents, sources};
  }
  return {
    refine,
    adjacent: (i: number) => shown().adjacent(i),
    /** How far along a ray the shown land lies, in lengths of `along`. Null beside it. */
    cast: (from: readonly number[], along: readonly number[]) => shown().cast(from, along),
    /** Temporary heights whose final positions and normals the worker must confirm. */
    touched: () => before.keys(),
    /** The vertices of the shown land. Another array after refine. */
    positions: () => p,
    /** Go on with this stroke over what is there. Returns the vertices that moved. */
    lay(stroke: SculptStroke) {
      const done = new Set<Sheet>(), r = stroke.size/2, xs = stroke.path.map(d => d[0]), zs = stroke.path.map(d => d[1]);
      for (const [x, z, seconds, metres] of presses(stroke)) press(stroke, x, z, seconds, metres, done);
      store(done);
      return refresh(Math.min(...xs)-r, Math.min(...zs)-r, Math.max(...xs)+r, Math.max(...zs)+r);
    },
    /** The map with everything that was laid. Later strokes do not change it. */
    relief(): Relief {
      for (const s of sheets.values()) s.own = false;
      return now;
    },
    /** Go on from another map of the same land. Returns the vertices that moved. */
    show(next: Relief) {
      const old = now, moved = new Set<number>();
      now = next;
      for (const key of new Set([...Object.keys(old.tiles), ...Object.keys(next.tiles)])) if (old.tiles[key] !== next.tiles[key]) {
        sheets.delete(key);
        const [x, z] = placeOf(key);
        for (const i of refresh(x, z, x+TILE, z+TILE)) moved.add(i);
      }
      return moved;
    },
  };
}

/** Renews the normals of a land around the vertices that moved. All of a long track would take longer than a frame. */
export function relight(p: Float32Array, normal: Float32Array, triangles: ArrayLike<number>, adjacent = cutter(p, triangles, () => true).adjacent) {
  return (moved: Iterable<number>) => {
    const dim = new Set<number>();
    for (const i of moved) for (const k of adjacent(i)) for (let c = 0; c < 3; c++) dim.add(triangles[k+c]);
    for (const i of dim) {
      let x = 0, y = 0, z = 0;
      for (const k of adjacent(i)) {
        const a = 3*triangles[k], b = 3*triangles[k+1], c = 3*triangles[k+2];
        const ux = p[c]-p[b], uy = p[c+1]-p[b+1], uz = p[c+2]-p[b+2], vx = p[a]-p[b], vy = p[a+1]-p[b+1], vz = p[a+2]-p[b+2];
        x += uy*vz-uz*vy; y += uz*vx-ux*vz; z += ux*vy-uy*vx;
      }
      const length = Math.hypot(x, y, z) || 1;
      normal[3*i] = x/length; normal[3*i+1] = y/length; normal[3*i+2] = z/length;
    }
    return dim;
  };
}
