import {expect, test} from "bun:test";
import {FLOATS, type Part} from "./cutting";
import {finish} from "./slices";
import {brushing, flooring, floorSpots, PLACE, type Floor} from "./surroundings";

/** A flat square of land or water, in tiles of 20 m. */
function square(name: string, x0: number, x1: number, h: number): Part {
  const vertices: number[] = [], indices: number[] = [];
  for (let x = x0; x < x1; x += 20) for (let z = -100; z < 100; z += 20) {
    const first = vertices.length/FLOATS;
    for (const [u, v] of [[x, z], [x+20, z], [x, z+20], [x+20, z+20]]) vertices.push(u, h, v, ...new Array(FLOATS-3).fill(0));
    indices.push(first, first+2, first+1, first+1, first+2, first+3);
  }
  return {name, material: 0, vertices: Float32Array.from(vertices), indices: Uint16Array.from(indices)};
}
const parts = [square("1GRASS_ground_a", -1000, 1000, 5), square("1ROAD_ground_studio_0", 1000, 1200, 6), square("nocol_water_0", 400, 600, 7), square("nocol_house", -1000, 1000, 9)];
const read = (spots: ReturnType<typeof floorSpots>): Floor => finish(flooring(parts, spots));
const reach = ({positions, triangles}: {positions: Float32Array; triangles: Uint32Array}) => { const xs = [...triangles].map(i => positions[3*i]); return [Math.min(...xs), Math.max(...xs)]; };

test("the land around an object is read wherever it stands, asphalt and water too, and nothing else", () => {
  const far = read(floorSpots([[1, 0, -800, 0, 0, 0, 1]]));
  expect(reach(far)[0]).toBeLessThan(-855);
  expect(reach(far)[1]).toBeLessThan(-600);
  expect(new Set([...far.triangles].map(i => far.positions[3*i+1]))).toEqual(new Set([5]));
  expect(far.water.triangles).toHaveLength(0);
  expect(read(floorSpots([[1, 0, 500, 0, 0, 0, 1]])).water.triangles.length).toBeGreaterThan(0);
  expect(new Set(read(floorSpots([[1, 0, 1150, 0, 0, 0, 1]])).positions.filter((_, i) => i%3 === 1))).toEqual(new Set([6]));
});

test("the places change only when an object comes to land that was not read, and a big object needs more", () => {
  const one = floorSpots([[1, 0, 10, 10, 0, 0, 1]]);
  expect(floorSpots([[1, 0, 12, 14, 90, 3, 1], [2, 0, 20, 9, 0, 0, 1]], one)).toBe(one);
  const away = floorSpots([[1, 0, 10, 10, 0, 0, 1], [2, 0, 300, 9, 0, 0, 1]], one);
  expect(away).not.toBe(one);
  // Back where it was before: everything there has been read.
  expect(floorSpots([[1, 0, 12, 10, 0, 0, 1]], away)).toBe(away);
  expect(reach(read(floorSpots([[1, 0, -500, 0, 0, 0, 5]])))[0]).toBeLessThan(-790);
});

test("the brush also learns what stands on the land around it, however far from the road", () => {
  const spots = floorSpots([[1, 0, -800, 0, 0, 0, 1]]), road = (x: number) => ({a: {x, y: -50}, b: {x, y: 50}, half: 4, road: 0});
  const land = finish(brushing(parts, spots, [], [road(-800), road(800)], [[-790, 5, 2], [700, 5, 2]]));
  expect(land.positions).toEqual(read(spots).positions);
  expect([...land.taken].filter((_, i) => i%PLACE === 0)).toEqual([-800, -790]);
});
