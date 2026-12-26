import {expect, test} from "bun:test";
import {painter, prepareBrush, relight} from "./painter";
import {SCULPTS, type SculptStroke} from "./sculpt";

/** Two separate patches, the first on the corner of four relief tiles. Pure. */
function patches() {
  const width = 65, size = width*width, p = new Float32Array(size*6), t = new Uint32Array((width-1)**2*12);
  const base = new Float32Array(size*2), banks = new Float32Array(size*2).fill(100);
  let k = 0;
  for (let i = 0; i < base.length; i++) {
    const x = i%width, z = Math.floor(i%size/width);
    base[i] = Math.sin(x+z);
    p.set([x-32+(i >= size ? 5000 : 0), base[i], z-32], 3*i);
    if (x && z) { t.set([i-width-1, i-1, i, i, i-width, i-width-1], k); k += 6; }
  }
  return {p, t, size, land: {base, banks}};
}

for (const kind of SCULPTS) test(kind+" reports just the vertices that changed, including when a stroke is cancelled", () => {
  const {p, t, land} = patches(), old = p.slice(), hand = painter(land, p, t), map = hand.relief();
  const moved = hand.lay({kind, size: 8, amount: 1, level: 2, soft: .6, path: [[0, 0, .35]]});
  const actual = new Set<number>();
  for (let i = 0; i < p.length/3; i++) if (p[3*i+1] !== old[3*i+1]) actual.add(i);
  expect(actual.size).toBeGreaterThan(0);
  expect([...moved].sort()).toEqual([...actual].sort());
  expect([...hand.show(map)].sort()).toEqual([...actual].sort());
  expect(p).toEqual(old);
});

test("the ring around a moved vertex is relit, even if a neighbouring face crosses the brush boundary", () => {
  const {p, t} = patches(), n = new Float32Array(p.length), centre = 32*65+32;
  p[3*centre+1] += 2;
  const lit = relight(p, n, t)([centre]);
  expect(lit).toEqual(new Set([centre, centre-1, centre+1, centre-65, centre+65, centre-66, centre+66]));
});

test("the first pick, dab and relight need no faces on a distant part of the track", () => {
  const {p, t, land} = patches(), indexed = prepareBrush(land, p, t);
  let distant = 0;
  const local = new Proxy(t, {get(source, key) {
    if (typeof key === "string" && Number(key) >= source.length/2) distant++;
    return Reflect.get(source, key);
  }});
  const hand = painter(indexed, p, local), n = new Float32Array(p.length);
  const light = relight(p, n, local, hand.adjacent);
  const at = hand.cast([0, 100, 0], [0, -1, 0])!;
  const moved = hand.lay({kind: "raise", size: 8, amount: 1, soft: .6, path: [[0, 0, 1]]});
  expect(hand.cast([0, 100, 0], [0, -1, 0])).toBeCloseTo(at-1);
  light(moved);
  expect(distant).toBe(0);
  expect(hand.cast([5000, 100, 0], [0, -1, 0])).toBeCloseTo(at);
  expect(distant).toBeGreaterThan(0);
});

test("the first dab after cutting a coarse mesh also reaches every new vertex", () => {
  const p = Float32Array.of(-32, 0, -32, -32, 0, 32, 32, 0, 32, 32, 0, -32), t = Uint32Array.of(0, 1, 2, 0, 2, 3);
  const land = {banks: new Float32Array(4).fill(100), base: new Float32Array(4)};
  const stroke: SculptStroke = {kind: "raise", size: 8, amount: 1, soft: .6, path: [[0, 0, 1]]};
  const hand = painter(prepareBrush(land, p, t), p, t);
  const fine = hand.refine(stroke)!;
  expect(fine.positions.length/3).toBeGreaterThan(256);
  const moved = hand.lay(stroke);
  for (let i = 0; i < fine.positions.length/3; i++) {
    const d = Math.hypot(fine.positions[3*i], fine.positions[3*i+2]);
    if (d < 3) expect(moved.has(i)).toBe(true);
  }
});

test("unused vertices after a cut do not give neighbouring faces extra weight", () => {
  const p = Float32Array.of(0, 0, 0, 0, 0, 8, 8, 0, 8, 2, 0, 4), t = Uint32Array.of(0, 1, 2);
  const hand = painter({banks: new Float32Array(4).fill(100), base: new Float32Array(4)}, p, t);
  expect(hand.adjacent(0)).toEqual([0]);
  expect(hand.adjacent(3)).toEqual([]);
  expect(hand.adjacent(0)).toEqual([0]);
});
