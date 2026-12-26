import {expect, test} from "bun:test";
import * as THREE from "three";
import {uploadBrush} from "./studioSculpt";

test("two dabs before the next frame keep both local uploads and the new heights in view", () => {
  const geometry = new THREE.BufferGeometry(), p = new THREE.BufferAttribute(new Float32Array(30000), 3);
  const n = new THREE.BufferAttribute(new Float32Array(30000), 3);
  geometry.setAttribute("position", p).setAttribute("normal", n);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  p.setY(2, 24);
  uploadBrush(geometry, new Set([2]), new Set([1, 2, 3]));
  p.setY(9990, -32);
  uploadBrush(geometry, new Set([9990]), new Set([9989, 9990, 9991]));
  for (const [attribute, ids] of [[p, [2, 9990]], [n, [1, 2, 3, 9989, 9990, 9991]]] as const) {
    expect(attribute.version).toBe(2);
    for (const id of ids) expect(attribute.updateRanges.some(({start, count}) => start <= 3*id && start+count >= 3*id+3)).toBe(true);
    expect(attribute.updateRanges.reduce((s, r) => s+r.count, 0)).toBeLessThan(100);
  }
  for (const y of [24, -32]) {
    const point = new THREE.Vector3(0, y, 0);
    expect(geometry.boundingBox!.containsPoint(point)).toBe(true);
    expect(geometry.boundingSphere!.containsPoint(point)).toBe(true);
  }
});
