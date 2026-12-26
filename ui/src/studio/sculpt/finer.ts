import {TILE} from "./relief";

/** Which entries lie in which square of 16 metres, by the box of each. */
export type Box = readonly [x0: number, z0: number, x1: number, z1: number];
const CELL = 16, SIDE = TILE/CELL;
// A block of 256 faces covers a few rows of a 2 m grid. Its four bounds cost one byte per 16 faces.
export const BLOCK = 256;
/** XZ bounds of consecutive blocks of vertices or indexed triangles. Heights can change
 * under the brush without invalidating these boxes. Pure. */
export function blocks(p: Float32Array, triangles?: ArrayLike<number>) {
  const length = triangles?.length ?? p.length/3, step = triangles ? 3*BLOCK : BLOCK;
  const out = new Float32Array(4*Math.ceil(length/step));
  for (let first = 0, j = 0; first < length; first += step, j += 4) {
    let x = Infinity, z = Infinity, X = -Infinity, Z = -Infinity;
    const end = Math.min(length, first+step);
    for (let i = first; i < end; i++) {
      const k = 3*(triangles ? triangles[i] : i), a = p[k], b = p[k+2];
      x = Math.min(x, a); z = Math.min(z, b);
      X = Math.max(X, a); Z = Math.max(Z, b);
    }
    out[j] = x; out[j+1] = z; out[j+2] = X; out[j+3] = Z;
  }
  return out;
}

/** Fill only the squares a pointer or a brush has reached. The worker's block bounds
 * spare the page a pass over the whole mesh on its first pick. */
export function squares(count: number, box: (k: number) => Box | null, bounds?: Float32Array) {
  const cells = new Map<number, number[]>(), id = (a: number, b: number) => (a+2**20)*2**21+b+2**20;
  const add = (k: number) => {
    const at = box(k);
    if (at) for (let b = Math.floor(at[1]/CELL); b <= at[3]/CELL; b++) for (let a = Math.floor(at[0]/CELL); a <= at[2]/CELL; a++) {
      const list = cells.get(id(a, b));
      if (list) list.push(k); else cells.set(id(a, b), [k]);
    }
  };
  if (!bounds) for (let k = 0; k < count; k++) add(k);
  const read = new Uint8Array(bounds ? bounds.length/4 : 0), ready = new Set<number>();
  const at = (a: number, b: number) => {
    const key = id(a, b);
    if (bounds && !ready.has(key)) {
      // Prepare one relief tile at a time. A ray crosses many squares, and a dab
      // samples a whole tile even if only one of its nodes changes.
      const x = Math.floor(a/SIDE)*SIDE, z = Math.floor(b/SIDE)*SIDE;
      for (let j = 0; j < bounds.length; j += 4) {
        if (read[j/4] || bounds[j] >= (x+SIDE)*CELL || bounds[j+2] < x*CELL ||
            bounds[j+1] >= (z+SIDE)*CELL || bounds[j+3] < z*CELL) continue;
        read[j/4] = 1;
        const start = j/4*BLOCK, end = Math.min(count, start+BLOCK);
        for (let k = start; k < end; k++) add(k);
      }
      for (let i = x; i < x+SIDE; i++) for (let j = z; j < z+SIDE; j++) {
        // A block reaching here from another tile may already have contributed
        // faces. Keep the original order at overlaps and for summing normals.
        const square = id(i, j);
        cells.get(square)?.sort((a, b) => a-b);
        ready.add(square);
      }
    }
    return cells.get(key) ?? [];
  };
  /** All entries whose squares touch a box. */
  const find = ([x0, z0, x1, z1]: Box) => {
    const found = new Set<number>();
    for (let b = Math.floor(z0/CELL); b <= z1/CELL; b++) for (let a = Math.floor(x0/CELL); a <= x1/CELL; a++) for (const k of at(a, b)) found.add(k);
    return found;
  };
  return {add, find, at};
}

/** A longer copy of an array. Pure. */
export function longer<T extends Float32Array | Float64Array | Uint32Array | Uint8Array>(list: T, length: number) {
  const next = new (list.constructor as new (n: number) => T)(length);
  next.set(list);
  return next;
}

/** Cuts the triangles of a land finer in place after place. The edges are halved for both triangles beside them, so no gap opens. land: whether a vertex
 * belongs to the land and not to the bed below the road. */
export function cutter(positions: Float32Array, triangles: ArrayLike<number>, land: (vertex: number) => boolean, bounds: Float32Array = blocks(positions, triangles)) {
  let p = positions, split: Uint32Array | undefined;
  let extra: number[] = [], places: number[] = [], first = p.length/3;
  const x = (v: number) => v < first ? p[3*v] : places[2*(v-first)], z = (v: number) => v < first ? p[3*v+2] : places[2*(v-first)+1];
  const at = (k: number, c: number) => {
    const t = split ?? triangles;
    return 3*k+c < t.length ? t[3*k+c] : extra[3*k+c-t.length];
  };
  const box = (k: number): Box => { const [a, b, c] = [at(k, 0), at(k, 1), at(k, 2)]; return [Math.min(x(a), x(b), x(c)), Math.min(z(a), z(b), z(c)), Math.max(x(a), x(b), x(c)), Math.max(z(a), z(b), z(c))]; };
  const own = p.length/3, cells = squares(triangles.length/3, box, bounds), above = (k: number) => [0, 1, 2].every(c => at(k, c) >= own || land(at(k, c)));
  const whole = [Infinity, Infinity, -Infinity, -Infinity];
  for (let j = 0; j < bounds.length; j += 4) {
    whole[0] = Math.min(whole[0], bounds[j]); whole[1] = Math.min(whole[1], bounds[j+1]);
    whole[2] = Math.max(whole[2], bounds[j+2]); whole[3] = Math.max(whole[3], bounds[j+3]);
  }
  // Every face sharing a vertex meets its square. Collect the neighbours of
  // all vertices there together, in face order for the sum of their normals.
  const known = new Map<number[], Map<number, number[]>>();
  function adjacent(i: number) {
    const square = cells.at(Math.floor(x(i)/CELL), Math.floor(z(i)/CELL));
    if (!square.length) return [];
    let lists = known.get(square);
    if (!lists) {
      lists = new Map();
      for (const k of square) for (let c = 0; c < 3; c++) {
        const v = at(k, c), found = lists.get(v);
        if (found) found.push(3*k); else lists.set(v, [3*k]);
      }
      known.set(square, lists);
    }
    return lists.get(i) ?? [];
  }
  /** Halve all edges longer than `most` metres on the triangles that touch a box. Returns both ends of the edge that each new vertex halves. */
  const cut = ([x0, z0, x1, z1]: Box, most: number) => {
    let t = split ??= Uint32Array.from(triangles);
    const parents: number[] = [], sources: number[] = [];
    extra = []; places = []; first = p.length/3;
    const put = (k: number, c: number, v: number) => { if (3*k+c < t.length) t[3*k+c] = v; else extra[3*k+c-t.length] = v; };
    const touches = (k: number) => { const [a, b, c, d] = box(k); return c >= x0 && a <= x1 && d >= z0 && b <= z1; };
    const key = (a: number, b: number) => Math.min(a, b)*2**26+Math.max(a, b);
    let todo = [...cells.find([x0, z0, x1, z1])].filter(k => above(k) && touches(k));
    for (let round = 0; todo.length && round < 12; round++) {
      const halves = new Map<number, number>();
      let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
      for (const k of todo) for (let c = 0; c < 3; c++) {
        const a = at(k, c), b = at(k, (c+1)%3), id = key(a, b);
        if (halves.has(id) || Math.hypot(x(a)-x(b), z(a)-z(b)) <= most) continue;
        halves.set(id, first+places.length/2);
        const mx = (x(a)+x(b))/2, mz = (z(a)+z(b))/2;
        places.push(mx, mz);
        parents.push(a, b);
        u0 = Math.min(u0, mx); v0 = Math.min(v0, mz); u1 = Math.max(u1, mx); v1 = Math.max(v1, mz);
      }
      const next: number[] = [];
      // Both triangles beside an edge lie in the square of its middle.
      if (halves.size) for (const k of cells.find([u0, v0, u1, v1])) {
        const v = [at(k, 0), at(k, 1), at(k, 2)], mid = v.map((a, c) => halves.get(key(a, v[(c+1)%3])) ?? -1), n = mid.filter(m => m >= 0).length;
        if (!n) continue;
        let parts: number[][];
        if (n === 3) parts = [[v[0], mid[0], mid[2]], [mid[0], v[1], mid[1]], [mid[2], mid[1], v[2]], [mid[0], mid[1], mid[2]]];
        else {
          // Turn the triangle so that its first edge is halved, and with two of them the last one is whole.
          const turn = n === 1 ? mid.findIndex(m => m >= 0) : (mid.findIndex(m => m < 0)+1)%3, [a, b, c] = [0, 1, 2].map(i => v[(turn+i)%3]), m = mid[turn], o = mid[(turn+1)%3];
          parts = n === 1 ? [[a, m, c], [m, b, c]] : [[m, b, o], [a, m, o], [a, o, c]];
        }
        parts.forEach((part, i) => {
          const id = i ? (t.length+extra.length)/3 : k;
          if (i) { extra.push(...part); sources.push(k); cells.add(id); } else part.forEach((a, c) => put(k, c, a));
          next.push(id);
        });
      }
      todo = next.filter(k => above(k) && touches(k));
    }
    if (!parents.length) return null;
    known.clear();
    const old = t.length, start = first;
    p = longer(p, 3*(start+places.length/2));
    places.forEach((v, i) => { p[3*(start+(i >> 1))+(i%2 ? 2 : 0)] = v; });
    split = t = longer(t, old+extra.length);
    t.set(extra, old);
    first = p.length/3;
    return {positions: p, triangles: t, parents, sources};
  };
  /** How far along a ray the land lies, in lengths of its direction. Null where the ray misses it. It walks from square to square, so land that was cut
   * finer costs nothing beforehand. */
  const cast = ([ox, oy, oz]: readonly number[], [dx, dy, dz]: readonly number[]): number | null => {
    if (!bounds.length) return null;
    const t = split ?? triangles;
    let from = 0, to = Infinity;
    for (const [o, d, low, high] of [[ox, dx, whole[0], whole[2]], [oz, dz, whole[1], whole[3]]]) {
      if (!d) { if (o < low || o > high) return null; continue; }
      const a = (low-o)/d, b = (high-o)/d;
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
    }
    if (from > to) return null;
    let a = Math.floor((ox+dx*from)/CELL), b = Math.floor((oz+dz*from)/CELL), best = Infinity;
    for (let steps = 0; steps < 20000; steps++) {
      for (const k of cells.at(a, b)) {
        const i = 3*t[3*k], j = 3*t[3*k+1], l = 3*t[3*k+2], ux = p[j]-p[i], uy = p[j+1]-p[i+1], uz = p[j+2]-p[i+2], vx = p[l]-p[i], vy = p[l+1]-p[i+1], vz = p[l+2]-p[i+2];
        const hx = dy*vz-dz*vy, hy = dz*vx-dx*vz, hz = dx*vy-dy*vx, det = ux*hx+uy*hy+uz*hz;
        if (!det) continue;
        const sx = ox-p[i], sy = oy-p[i+1], sz = oz-p[i+2], u = (sx*hx+sy*hy+sz*hz)/det;
        if (u < -1e-9 || u > 1+1e-9) continue;
        const qx = sy*uz-sz*uy, qy = sz*ux-sx*uz, qz = sx*uy-sy*ux, v = (dx*qx+dy*qy+dz*qz)/det, far = (vx*qx+vy*qy+vz*qz)/det;
        if (v >= -1e-9 && u+v <= 1+1e-9 && far >= 0 && far < best) best = far;
      }
      const nextA = dx ? ((a+(dx > 0 ? 1 : 0))*CELL-ox)/dx : Infinity, nextB = dz ? ((b+(dz > 0 ? 1 : 0))*CELL-oz)/dz : Infinity, leave = Math.min(nextA, nextB);
      if (best < Infinity && best <= leave) return best;
      if (leave >= to) return null;
      if (nextA <= nextB) a += Math.sign(dx); else b += Math.sign(dz);
    }
    return null;
  };
  return {cut, cast, adjacent};
}
