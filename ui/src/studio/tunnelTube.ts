import {block, bridgeRuns, facets, type P} from "./bridgeDeck";
import {BANK_RUN, ROOF} from "./bridges";
import {roadAt} from "./designCourse";
import type {Shell} from "./designShells";
import type {Row} from "./road";
import type {TerrainSites} from "./terrain";
import {link, type GroundPoint} from "./terrainField";
import {atRow} from "./vergePlan";

const WALL = .5;     // thickness of the lining in metres
const HAUNCH = 1.2;  // slanted corner between wall and ceiling
const FOOT = 1;      // depth of the walls below the road
const LAMPS = 14;    // distance of the ceiling lamps in metres
const LIP = .1;      // the ground meets the tube this far below its roof
/** The portal frame stands out beside, above and in front of the tube. */
const FRAME = {side: 1, top: .6, front: .4, back: .6};

interface Ends {
  open: boolean;
  before: (i: number) => boolean; // no road on the ground reaches this row, or none leaves it
  after: (i: number) => boolean;
  clear: number[]; // free height inside per row
  ground?: (x:number,z:number)=>number|null; // unchanged ground before cutting the road
}

/** Whether a tunnel carries on over the timing line of a lap at its first and last row. */
function carriesOn(tunnel: boolean[], [from, to]: [number, number], count: number, open: boolean) {
  return {first: !open && from === 0 && tunnel[count-2], last: !open && to === count-1 && tunnel[0]};
}

/** The openings in the ground at the ends of every tunnel. A height field has no upright faces, so the tube stands in the open until
 * the bank beside it reaches its roof. A tunnel too short for that has no ground on top. `rows` names the caps of the road that a
 * mouth replaces, and `openings` holds the left and right corners of each one in turn along the road. Pure. */
export function mouths(guide: Row[], points: GroundPoint[], tunnel: boolean[], {open, before, after, clear, ground}: Ends) {
  const edges: ReturnType<typeof link>[] = [], corners: GroundPoint[] = [], openings: GroundPoint[][] = [], rows: number[] = [], last = guide.length-1;
  for (const run of bridgeRuns(tunnel, guide.length)) {
    const [from, to] = run, a = guide[from].s, b = guide[to].s, on = carriesOn(tunnel, run, guide.length, open);
    // The sides of a mouth follow the bank up from the road until the ground reaches the roof.
    const full = clear[from]+ROOF-LIP, mouth = BANK_RUN*full;
    // A survey can contain the driving floor itself under a freestanding tube.
    // Join these rows to the portal openings, retaining any real hill over the roof.
    const exposed = ground && guide.slice(from,to+1).map(r => (ground(r.x, r.y) ?? Infinity) < r.h+full);
    const rise = (s: number) => Math.min(full, on.first ? Infinity : (s-a)/BANK_RUN, on.last ? Infinity : (b-s)/BANK_RUN);
    let index = from;
    /** Both sides of the opening at one station. The ends of the tunnel share the corners of the road. */
    const pair = (s: number): GroundPoint[] => {
      if (s === a) return [points[2*from], points[2*from+1]];
      if (s === b) return [points[2*to], points[2*to+1]];
      while (guide[index+1].s < s) index++;
      const i = index, t = (s-guide[i].s)/(guide[i+1].s-guide[i].s);
      const bare = exposed && exposed[i+1-from] && (s === guide[i+1].s || exposed[i-from]);
      const up = bare ? 0 : rise(s);
      return [0, 1].map(side => {
        const p = points[2*i+side], q = points[2*i+2+side];
        return {x: p.x+(q.x-p.x)*t, z: p.z+(q.z-p.z)*t, h: p.h+(q.h-p.h)*t+up};
      });
    };
    const cut = (s0: number, s1: number) => {
      const stations = [s0, ...guide.slice(from, to+1).map(r => r.s).filter(s => s > s0 && s < s1), s1], pairs = stations.map(pair);
      corners.push(...pairs.flat());
      openings.push(pairs.flat());
      // Walk both sides like the road, with the opening to the right.
      for (let i = 1; i < pairs.length; i++) edges.push(link(pairs[i-1][0], pairs[i][0]), link(pairs[i][1], pairs[i-1][1]));
      const [l, r] = pairs[0], [m, n] = pairs.at(-1)!;
      if (s0 !== a || before(from)) edges.push(link(r, l));
      if (s1 !== b || after(to)) edges.push(link(m, n));
    };
    if (!on.first && !before(from)) rows.push(from);
    if (!on.last && !after(to)) rows.push(!open && to === last ? 0 : to);
    if (!on.first && !on.last && b-a < 2*mouth+1) cut(a, b);
    else {
      const spans: [number, number][] = [];
      const include = (left: number, right: number) => {
        // The last portal may reach back over several short gaps.
        while (spans.length && spans.at(-1)![1] >= left) {
          const [lo, hi] = spans.pop()!;
          left = Math.min(left, lo);
          right = Math.max(right, hi);
        }
        spans.push([left, right]);
      };
      if (!on.first) include(a, Math.min(b, a+mouth));
      if (exposed) for (let i = from; i < to; i++) {
        if (exposed[i-from] || exposed[i+1-from]) include(guide[i].s, guide[i+1].s);
      }
      if (!on.last) include(Math.max(a, b-mouth), b);
      for (const [left, right] of spans) cut(left, right);
    }
  }
  return {edges: edges.filter(e => e.length2 > 0), corners, rows, openings};
}

/** Lining, portals and lamps of every tunnel. The road and its shoulders are the floor. Pure. */
export function tunnelShells({guide, verges, tunnel, clear, open}: Pick<TerrainSites, "guide" | "verges" | "tunnel" | "clear" | "open">): Shell[] {
  if (!tunnel || !verges) return [];
  const lining = facets(), portals = facets(), lamps = facets({name: "Tunnel lamp", colour: [1, .96, .86, 1], emissive: [1.7, 1.6, 1.35]});
  const lights: number[][] = [];
  /** A place in the cross section: metres from the left wall (or from the right one), above the road and ahead. */
  const frame = (s: number) => {
    const {row, t, forward} = roadAt(guide, s);
    const [a, b] = [0, 1].map(side => {
      const p = atRow(verges.rows[2*row+side], verges.rows[2*row+side].outer), q = atRow(verges.rows[2*row+2+side], verges.rows[2*row+2+side].outer);
      return [p.x+(q.x-p.x)*t, p.h+(q.h-p.h)*t, p.z+(q.z-p.z)*t] as P;
    });
    const width = Math.hypot(b[0]-a[0], b[2]-a[2]) || 1;
    const at = (out: number, up: number, ahead = 0) => a.map((v, d) => v+(b[d]-v)*out/width+(d === 1 ? up : forward[d]*ahead)) as P;
    return {at, width};
  };
  for (const run of bridgeRuns(tunnel, guide.length)) {
    const [from, to] = run, start = guide[from].s, end = guide[to].s, on = carriesOn(tunnel, run, guide.length, open);
    const free = clear[from], roof = free+ROOF;
    // The last row belongs to the stretch before it.
    const station = (s: number) => frame(Math.min(s, end-1e-3));
    const inside = (s: number) => {
      const {at, width: w} = station(s), h = Math.min(HAUNCH, w/4);
      return [at(0, -.15), at(0, free-HAUNCH), at(h, free), at(w-h, free), at(w, free-HAUNCH), at(w, -.15)];
    };
    const outside = (s: number) => {
      const {at, width: w} = station(s);
      return [at(-WALL, -FOOT), at(-WALL, roof), at(w+WALL, roof), at(w+WALL, -FOOT), at(-WALL, -FOOT)];
    };
    for (let i = from+1; i <= to; i++) {
      const s0 = guide[i-1].s, s1 = guide[i].s, a = inside(s0), b = inside(s1), c = outside(s0), d = outside(s1);
      for (let k = 1; k < a.length; k++) lining.quad(a[k-1], b[k-1], b[k], a[k], s0);
      for (let k = 1; k < c.length; k++) lining.quad(c[k], d[k], d[k-1], c[k-1], s0);
    }
    for (const [s, way, joined] of [[start, 1, on.first], [end, -1, on.last]] as const) {
      if (joined) continue;
      const {at, width: w} = station(s), h = Math.min(HAUNCH, w/4), [t0, t1] = way > 0 ? [-FRAME.front, FRAME.back] : [-FRAME.back, FRAME.front];
      const box = (x0: number, x1: number, y0: number, y1: number) => {
        const ring = (y: number): [P, P, P, P] => [at(x0, y, t1), at(x1, y, t1), at(x1, y, t0), at(x0, y, t0)];
        const foot = ring(y0), head = ring(y1);
        block(portals, foot, head);
        portals.quad(head[3], head[2], head[1], head[0]);
        portals.quad(...foot);
      };
      // Two centimetres behind the lining, so both faces never share a plane.
      box(-FRAME.side, -.02, -FOOT, free+.02);
      box(w+.02, w+FRAME.side, -FOOT, free+.02);
      box(-FRAME.side, w+FRAME.side, free+.02, roof+FRAME.top);
      // Close the hollow corner above each haunch.
      const face = (a: P, b: P, c: P, d: P) => way > 0 ? portals.quad(a, b, c, d) : portals.quad(d, c, b, a);
      face(at(0, free), at(0, free-HAUNCH), at(h/2, free-HAUNCH/2), at(h, free));
      face(at(w, free), at(w-h, free), at(w-h/2, free-HAUNCH/2), at(w, free-HAUNCH));
    }
    const count = Math.max(1, Math.round((end-start)/LAMPS));
    for (let i = 0; i < count; i++) {
      const s = start+(i+.5)*(end-start)/count, {at, width: w} = frame(s);
      // Two rows light a road of three lanes or more.
      for (const x of w > 14 ? [w*.3, w*.7] : [w/2]) {
        lamps.quad(at(x-.2, free-.06, 1.2), at(x+.2, free-.06, 1.2), at(x+.2, free-.06, -1.2), at(x-.2, free-.06, -1.2));
        lights.push([...at(x, free-.2), 1, .92, .76]);
      }
    }
  }
  return [{name: "tunnel_lining", parts: [lining.part()], collision: true}, {name: "tunnel_portals", parts: [portals.part()], collision: true},
    {name: "tunnel_lamps", parts: [lamps.part()], collision: false, reflections: lights}].filter(shell => shell.parts[0].indices.length);
}
