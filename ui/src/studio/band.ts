import type {Vec} from "./curves";

/** Plan x and y, height, and the distance along the opened track that this row had there. Null on road that is new. */
export type BandRow = readonly [x: number, y: number, h: number, origin: number | null];
/** A stretch of road that stores its own line and heights, about every two metres. The rows lie in the world. Where the points at its
 * ends have moved since, the road beside them follows. ends: its directions there, which a cut takes from the road it went through. */
export interface Band {kind: "band"; rows: readonly BandRow[]; ends?: [Vec, Vec]}
/** A band as it lies between its two points: per row its place, height, distance, direction and signed turn per metre. */
export interface BandLine {rows: readonly BandRow[]; s: Float64Array; dx: Float64Array; dy: Float64Array; turn: Float64Array; length: number}

/** At least this much road, in metres, follows a pulled place to either side. */
const REACH = 60;
/** Metres that follow for every metre pulled. The road turns away from its old course by 7 degrees at most. */
const SPREAD = 12;
const reach = (metres: number) => Math.max(REACH, SPREAD*metres);
/** Falls from one to zero without a kink at either end. */
const fade = (u: number) => u >= 1 ? 0 : 1-u*u*(3-2*u);

function distances(rows: readonly BandRow[]) {
  const s = new Float64Array(rows.length);
  for (let i=1; i<rows.length; i++) s[i] = s[i-1]+Math.hypot(rows[i][0]-rows[i-1][0], rows[i][1]-rows[i-1][1]);
  return s;
}

const known = new WeakMap<Band, {a: Vec; b: Vec; line: BandLine}>();

/** The band between the places where its two points are now. Pure. */
export function bandLine(band: Band, a: Vec, b: Vec): BandLine {
  const old = known.get(band);
  if (old && old.a.x === a.x && old.a.y === a.y && old.b.x === b.x && old.b.y === b.y) return old.line;
  let {rows} = band, s = distances(rows);
  const first = rows[0], last = rows.at(-1)!, n = rows.length;
  const from = {x: a.x-first[0], y: a.y-first[1]}, to = {x: b.x-last[0], y: b.y-last[1]};
  if (from.x || from.y || to.x || to.y) {
    const length = s[n-1], before = Math.min(length, reach(Math.hypot(from.x, from.y))), after = Math.min(length, reach(Math.hypot(to.x, to.y)));
    rows = rows.map(([x, y, h, origin], i): BandRow => {
      const u = fade(s[i]/before), v = fade((length-s[i])/after);
      return [x+from.x*u+to.x*v, y+from.y*u+to.y*v, h, origin];
    });
    s = distances(rows);
  }
  const dx = new Float64Array(n), dy = new Float64Array(n), turn = new Float64Array(n);
  for (let i=0; i<n; i++) {
    const end = i ? i === n-1 ? band.ends?.[1] : undefined : band.ends?.[0], p = rows[Math.max(0, i-1)], q = rows[Math.min(n-1, i+1)];
    const x = end?.x ?? q[0]-p[0], y = end?.y ?? q[1]-p[1], d = Math.hypot(x, y) || 1;
    dx[i] = x/d; dy[i] = y/d;
  }
  for (let i=0; i<n; i++) {
    const p = Math.max(0, i-1), q = Math.min(n-1, i+1);
    turn[i] = Math.atan2(dx[p]*dy[q]-dy[p]*dx[q], dx[p]*dx[q]+dy[p]*dy[q])/(s[q]-s[p] || 1);
  }
  const line = {rows, s, dx, dy, turn, length: s[n-1]};
  known.set(band, {a: {x: a.x, y: a.y}, b: {x: b.x, y: b.y}, line});
  return line;
}

/** Row before a distance along the band and the share of the way to the next one. Pure. */
export function rowAt({s, length}: BandLine, metres: number): [number, number] {
  let lo = 0, hi = s.length-1;
  const at = Math.max(0, Math.min(length, metres));
  while (hi > lo+1) {
    const mid = (lo+hi) >> 1;
    if (s[mid] <= at) lo = mid; else hi = mid;
  }
  return [lo, (at-s[lo])/(s[lo+1]-s[lo] || 1)];
}

const between = (a: BandRow, b: BandRow, u: number): BandRow =>
  [a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u, a[2]+(b[2]-a[2])*u, a[3] === null || b[3] === null ? null : a[3]+(b[3]-a[3])*u];

/** Place, direction and signed turn per metre at a share of the length. Pure. */
export function onBand(line: BandLine, t: number) {
  const [i, u] = rowAt(line, t*line.length), mix = (v: Float64Array) => v[i]+(v[i+1]-v[i])*u;
  const [x, y, h] = between(line.rows[i], line.rows[i+1], u), dx = mix(line.dx), dy = mix(line.dy), d = Math.hypot(dx, dy) || 1;
  return {x, y, h, direction: {x: dx/d, y: dy/d}, turn: mix(line.turn)};
}

export const bandRows = (band: Band) => band.rows;
const directions = ({dx, dy, s}: BandLine): [Vec, Vec] => [{x: dx[0], y: dy[0]}, {x: dx[s.length-1], y: dy[s.length-1]}];

/** Two bands that meet at a share of the length. Neither moves. Pure. */
export function cutBand(line: BandLine, t: number): [Band, Band] {
  const [i, u] = rowAt(line, t*line.length), {rows} = line, row = between(rows[i], rows[i+1], u);
  const [from, to] = directions(line), {direction} = onBand(line, t);
  // A row right at the cut is the cut.
  const near = 1e-6/(line.s[i+1]-line.s[i] || 1);
  return [{kind: "band", rows: [...rows.slice(0, u < near && i ? i : i+1), row], ends: [from, direction]},
    {kind: "band", rows: [row, ...rows.slice(1-u < near && i+2 < rows.length ? i+2 : i+1)], ends: [direction, to]}];
}

/** One band for two that follow each other. Pure. */
export function joinBands(a: BandLine, b: BandLine): Band {
  return {kind: "band", rows: [...a.rows, ...b.rows.slice(1)], ends: [directions(a)[0], directions(b)[1]]};
}

export function reverseBand({rows, ends}: Band): Band {
  const turned = ({x, y}: Vec) => ({x: -x, y: -y});
  return {kind: "band", rows: rows.slice().reverse(), ...ends && {ends: [turned(ends[1]), turned(ends[0])] as [Vec, Vec]}};
}

/** The band with every row moved alike. Pure. */
export function shiftBand(line: BandLine, {x, y}: Vec): Band {
  return {kind: "band", rows: line.rows.map(r => [r[0]+x, r[1]+y, r[2], r[3]]), ends: directions(line)};
}

/** Pull the band at a share of its length. The road follows over a stretch that grows with the pull and keeps its own bends. Both ends
 * stay. Close to one of them the pull gets shorter, so that the road never turns away too sharply. Pure. */
export function pullBand(line: BandLine, t: number, delta: Vec): Band {
  const at = t*line.length, room = Math.min(at, line.length-at), wanted = Math.hypot(delta.x, delta.y);
  const share = wanted ? Math.min(1, room/SPREAD*3/wanted) : 0, far = reach(wanted*share);
  const before = Math.min(far, at) || 1, after = Math.min(far, line.length-at) || 1;
  return {kind: "band", ends: directions(line), rows: line.rows.map((row, i) => {
    const d = line.s[i]-at, k = share*fade(d < 0 ? -d/before : d/after);
    return k ? [row[0]+delta.x*k, row[1]+delta.y*k, row[2], row[3]] : row;
  })};
}

/** Most rows of one layout. They take the longest installed track, 33 km, three times. */
export const MAX_ROWS = 50_000;
export function validBand({rows, ends}: Band) {
  const number = (v: number, most: number) => Number.isFinite(v) && Math.abs(v) <= most;
  return Array.isArray(rows) && rows.length >= 2 && rows.length <= MAX_ROWS && rows.every((r: BandRow) => Array.isArray(r) && r.length === 4
      && number(r[0], 1e7) && number(r[1], 1e7) && number(r[2], 1e4) && (r[3] === null || number(r[3], 1e7)))
    && (ends === undefined || Array.isArray(ends) && ends.length === 2 && ends.every(p => p && Math.abs(Math.hypot(p.x, p.y)-1) < 1e-6));
}
