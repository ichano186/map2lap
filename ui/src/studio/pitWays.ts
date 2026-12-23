import {APRON, BAY, CORNER, pitSide, type Pit} from "./designCourse";
import {clamp, curveAt, minus, mix, mul, plus, right, sectionAt, unit, type Route, type Vec} from "./curves";
import {smooth} from "./landscape";
import type {Shell} from "./designShells";
import type {Deck, Structure} from "./layout";
import {CLEAR, type Row} from "./road";
import type {Field, GroundPoint} from "./terrainField";
import {normals} from "./terrainSkin";

/** Width of the pit lane, and of its middle from the edge of the road beside the boxes, in metres. */
export const LANE_WIDTH = 5, LANE = 7;
const HALF = LANE_WIDTH/2;
/** Metres between two rows of the lane. Close enough that a bend and a ramp drive smoothly without a finer mesh. */
const PITCH = .5;
/** A strip of ground narrower than this between the lane and the road is paved. A tyre would only dig a rut into it. */
const GORE = 1;
/** Metres over which the lane loses the tilt of the road and takes on that of the ground beside the boxes. */
const LEVEL = 15;
/** Metres over which the lane leaves the slope of a road that climbs or falls away from where the lane goes. */
const LEAVE = 40;

/** One way between the road and the boxes in driving direction. The lists hold for the stretch from each row to the next one. origin: metres
 * from its first row to the middle of the boxes, against the driving direction, so the picture of the asphalt runs through. */
export interface PitWay {rows: Row[]; bridge: boolean[]; tunnel: boolean[]; clear: number[]; origin: number}
/** What carries a piece of a way, and what of that the author has set. */
export interface Piece {structure?: Structure; deck?: Deck}
/** The pits of the author as the terrain, the design and the export build them. open: a car gets out of its box, and on a lap back into it. */
export interface PitGround {yard: Pit; ways: PitWay[]; open: boolean}

/** Where the lane meets the road: the height of the road's surface there, carried on beside it. s: distance on the way. */
export interface Level {s: number; h: number; rise: number}
/** A height that the lane has to have. grade: how it climbs there, in driving direction. */
export interface Key {s: number; h: number; grade: number}

/** Height between two fixed places. A lane beside a steady climb climbs as evenly. One that leads away from it leaves the slope
 * within a few metres and does not swing past the next place. Pure. */
export function ramp(a: Key, b: Key) {
  const length = b.s-a.s || 1, even = (b.h-a.h)/length, near = Math.min(length, LEAVE);
  const kept = (g: number) => Math.sign(g)*Math.min(Math.abs(g), g*even > 0 ? Math.max(3*Math.abs(even), Math.abs(g)*near/length) : Math.abs(g)*near/length);
  const p = kept(a.grade), q = kept(b.grade);
  // What the even curve leaves out of the slope at each end runs out close to it.
  const rest = (g: number, x: number) => x < near ? g*x*(1-x/near)**2 : 0;
  return (s: number) => {
    const x = clamp(s-a.s, 0, length), u = x/length, v = 1-u;
    return a.h*v*v*(1+2*u)+b.h*u*u*(3-2*u)+length*u*v*(p*v-q*u)+rest(a.grade-p, x)-rest(b.grade-q, length-x);
  };
}

/** Tilt of the lane between the places where it lies on the road or beside the boxes, as metres of its left edge over the middle. Pure. */
export function untilt(a: Level, b: Level) {
  const reach = Math.max(.1, Math.min(LEVEL, (b.s-a.s)/2)), part = (rise: number, x: number) => rise*(1-smooth(clamp(x/reach, 0, 1)));
  return (s: number) => part(a.rise, s-a.s)+part(b.rise, b.s-s);
}

/** Rows along the pieces of a way at even distances. at: height and tilt of the lane at a distance on it. Pure. */
export function wayRows({sections}: Pick<Route, "sections">, pieces: Piece[], at: (s: number) => {h: number; rise: number}): PitWay {
  const begin = sections[0].s, route = {sections, length: sections.reduce((sum, g) => sum+g.length, 0)};
  const rows: Row[] = [];
  sections.forEach((g, k) => {
    const n = Math.max(1, Math.ceil(g.length/PITCH));
    for (let j = k ? 1 : 0; j <= n; j++) {
      const s = g.s+g.length*j/n, own = j === n ? {i: k, t: 1, position: g.samples.at(-1)!} : sectionAt(route, s);
      const {direction} = curveAt(sections[own.i], own.t), side = mul(right(direction), HALF), {x, y} = own.position, {h, rise} = at(s-begin);
      rows.push({x, y, s: s-begin, left: minus({x, y}, side), right: plus({x, y}, side), h, rise, grade: 0, crossSlope: rise/HALF});
    }
  });
  const kinds = rows.slice(1).map((next, i) => pieceAt(sections, pieces, begin+(rows[i].s+next.s)/2));
  rows.forEach((row, i) => { const a = rows[Math.max(0, i-1)], b = rows[Math.min(rows.length-1, i+1)]; row.grade = (b.h-a.h)/(b.s-a.s || 1); });
  return {rows, bridge: kinds.map(k => k.structure === "bridge"), tunnel: kinds.map(k => k.structure === "tunnel"), clear: rows.map((_, i) => kinds[Math.min(i, kinds.length-1)].deck?.clear ?? CLEAR), origin: 0};
}
const pieceAt = (sections: Route["sections"], pieces: Piece[], s: number) =>
  pieces[Math.max(0, sections.filter(g => g.s <= s).length-1)];

/** The left and right edge of every row, as the terrain wants them. Pure. */
export const edgesOf = (rows: Row[]): GroundPoint[] =>
  rows.flatMap(({left, right, h, rise}) => [{x: left.x, z: left.y, h: h+rise}, {x: right.x, z: right.y, h: h-rise}]);

/** A piece of a way that lies beside the road and nowhere on it. across: metres from the middle of the lane to both edges of a row, which end at
 * the road where the lane runs along it. */
export interface Strip extends PitWay {across: [number, number][]}

/** Cut a way where it lies on ground that is paved already: the road with its shoulders, and the ground of the boxes. There it gets the
 * height of their edge. paved: the distance to them. Bridges and tunnels stay whole. Pure. */
export function beside({rows, bridge, tunnel, clear, origin}: PitWay, paved: Field): Strip[] {
  const built = (i: number) => !!(bridge[i] || tunnel[i]), strips: Strip[] = [];
  const at = (row: Row, v: number): Vec => mix(row.left, row.right, (v+HALF)/LANE_WIDTH), far = (p: Vec) => paved(p.x, p.y).d;
  /** Where the edge of the paved ground lies between a place on it and one beside it. */
  const border = (on: Vec, off: Vec) => {
    let a = 0, b = 1;
    for (let k = 0; k < 24; k++) { const m = (a+b)/2; if (far(mix(on, off, m)) > 0) b = m; else a = m; }
    return b;
  };
  /** The part of a row that is not paved yet. */
  const free = (row: Row): [number, number] | null => {
    const n = 10, spots = Array.from({length: n+1}, (_, k) => -HALF+LANE_WIDTH*k/n), d = spots.map(v => far(at(row, v)));
    let from = 0, to = n;
    // An end of the lane that touches the ground of the boxes lies on its edge.
    if (!d.every(v => v > -2*CORNER)) {
      let best = 0;
      for (let k = 0; k <= n; k++) if (d[k] > 0) {
        let e = k;
        while (e < n && d[e+1] > 0) e++;
        if (e-k+1 > best) { best = e-k+1; from = k; to = e; }
        k = e;
      }
      if (!best) return null;
    }
    const edge = (k: number, step: -1 | 1) => {
      const v = spots[k], end = k+step < 0 || k+step > n;
      if (!end) return spots[k+step]-step*LANE_WIDTH/n*border(at(row, spots[k+step]), at(row, v));
      if (d[k] > GORE || d[k] <= 0) return v;
      for (let out = .1; out < 1.5*GORE; out += .1) if (far(at(row, v+step*out)) <= 0) {
        return v+step*(out-.1*border(at(row, v+step*out), at(row, v+step*(out-.1))));
      }
      return v;
    };
    return [edge(from, -1), edge(to, 1)];
  };
  let own: Strip | null = null, before: Row | null = null;
  const put = (row: Row, across: [number, number], i: number) => {
    const [a, b] = across, left = at(row, a), rightEdge = at(row, b);
    const level = (v: number, p: Vec) => Math.abs(v) === HALF && a !== b ? row.h-v*row.crossSlope : paved(p.x, p.y).h;
    const l = level(a, left), r = level(b, rightEdge);
    own ??= {rows: [], bridge: [], tunnel: [], clear: [], across: [], origin};
    own.rows.push({...row, ...mix(left, rightEdge, .5), left, right: rightEdge, h: (l+r)/2, rise: (l-r)/2});
    own.across.push(across); own.bridge.push(!!bridge[i]); own.tunnel.push(!!tunnel[i]); own.clear.push(clear[i]);
  };
  const close = () => { if (own && own.rows.length > 1) strips.push(own); own = null; };
  /** The point in which the lane leaves the paved ground between two rows, or comes back to it. */
  const tip = (on: Row, off: Row, [a, b]: [number, number], i: number) => {
    const v = a <= -HALF ? -HALF : b >= HALF ? HALF : (a+b)/2, u = border(at(on, v), at(off, v));
    const {h, rise} = off, p = {left: mix(on.left, off.left, u), right: mix(on.right, off.right, u)};
    put({...off, ...p, ...mix(on, off, u), s: on.s+(off.s-on.s)*u, h, rise}, [v, v], i);
  };
  let last: [number, number] | null = null;
  rows.forEach((row, i) => {
    const across: [number, number] | null = built(i) || i > 0 && built(i-1) ? [-HALF, HALF] : free(row);
    if (across) {
      if (!own && before) tip(before, row, across, i-1);
      put(row, across, i);
    } else if (own && last) { tip(row, before!, last, i-1); close(); }
    before = row; last = across;
  });
  close();
  return strips;
}

/** The asphalt of the pit lane beside the ground of the boxes. It carries on the picture of that ground, which has the lane at the same
 * distance from the road. Pure. */
export function stripMesh({rows, across, origin}: Strip, pit: Pit) {
  const COLUMNS = 4, position: number[] = [], uv: number[] = [], indices: number[] = [], axes: number[] = [], out = pitSide(pit) ? 1 : -1;
  rows.forEach(({left, right: r, h, rise, s}, i) => {
    const [a, b] = across[i];
    for (let j = 0; j <= COLUMNS; j++) {
      const u = j/COLUMNS;
      position.push(left.x+(r.x-left.x)*u, h+rise-2*rise*u, left.y+(r.y-left.y)*u);
      uv.push((LANE+out*(a+(b-a)*u))/APRON, (origin-s)/(4*BAY));
      const {x, y} = unit(minus(rows[Math.min(i+1, rows.length-1)], rows[Math.max(i-1, 0)]));
      axes.push(-out*y, -2*rise*out/LANE_WIDTH, out*x);
    }
    if (i) for (let j = 0; j < COLUMNS; j++) {
      const k = (i-1)*(COLUMNS+1)+j, n = k+COLUMNS+1;
      for (const [p, q, w] of [[k, k+1, n], [n, k+1, n+1]]) if (area(position, p, q, w) > 1e-7) indices.push(p, q, w);
    }
  });
  const points = new Float32Array(position), faces = new Uint32Array(indices), normal = normals(points, faces), tangent = new Float32Array(axes.length/3*4);
  for (let k = 0; k < axes.length/3; k++) {
    const size = Math.hypot(axes[3*k], axes[3*k+1], axes[3*k+2]) || 1;
    tangent.set([axes[3*k]/size, axes[3*k+1]/size, axes[3*k+2]/size, -out], 4*k);
  }
  return {position: points, indices: faces, normal, tangent, uv: new Float32Array(uv)};
}
const area = (p: number[], a: number, b: number, c: number) =>
  Math.abs((p[3*b]-p[3*a])*(p[3*c+2]-p[3*a+2])-(p[3*b+2]-p[3*a+2])*(p[3*c]-p[3*a]));

/** The painted lines of the road are this wide, and as far from its edge. They lie three centimetres high, as the marks of the grid. */
const LINE = .16, INSET = .18, PAINT = .03;
/** The white lines along both edges of the lane. Where it runs into the road or the ground of the boxes these have a line of their own. Pure. */
export function laneLines({rows, across}: Strip): Shell[] {
  const position: number[] = [], indices: number[] = [];
  for (const side of [-1, 1] as const) {
    let open = false;
    rows.forEach(({left, right: r, h, rise}, i) => {
      const [a, b] = across[i], on = b-a > 2*(LINE+INSET) && (side < 0 ? a <= -HALF+1e-6 : b >= HALF-1e-6);
      if (on) {
        const outer = side*(HALF-INSET), k = position.length/3;
        for (const v of side < 0 ? [outer, outer+LINE] : [outer-LINE, outer]) {
          const u = (v-a)/(b-a), p = mix(left, r, u);
          position.push(p.x, h+rise-2*rise*u+PAINT, p.y);
        }
        if (open) indices.push(k-2, k-1, k, k, k-1, k+1);
      }
      open = on;
    });
  }
  if (!indices.length) return [];
  const points = new Float32Array(position), faces = new Uint32Array(indices);
  return [{name: "painted_lines", collision: false, parts: [{position: points, indices: faces, normal: normals(points, faces), uv: new Float32Array(position.length/3*2),
    material: {name: "Lane paint", colour: [.84, .85, .86, 1]}}]}];
}

type PitMesh = ReturnType<typeof stripMesh>;
/** Several pieces of the same asphalt as one mesh. Pure. */
export function pitMesh(parts: PitMesh[]): PitMesh | undefined {
  if (parts.length < 2) return parts[0];
  const join = (key: "position" | "normal" | "tangent" | "uv") => {
    const result = new Float32Array(parts.reduce((sum, p) => sum+p[key].length, 0));
    let at = 0;
    for (const part of parts) { result.set(part[key], at); at += part[key].length; }
    return result;
  };
  const indices = new Uint32Array(parts.reduce((sum, p) => sum+p.indices.length, 0));
  let at = 0, first = 0;
  for (const part of parts) {
    for (const i of part.indices) indices[at++] = first+i;
    first += part.position.length/3;
  }
  return {position: join("position"), normal: join("normal"), tangent: join("tangent"), uv: join("uv"), indices};
}
