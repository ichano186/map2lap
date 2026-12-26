import {expect, test} from "bun:test";
import * as THREE from "three";
import {applyHeights, uploadBrush} from "./studioSculpt";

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

test("the committed brush keeps the camera mesh and only changes the rows marked by the worker", () => {
  const geometry = new THREE.BufferGeometry();
  const p = new THREE.BufferAttribute(new Float32Array(3000), 3);
  const n = new THREE.BufferAttribute(new Float32Array(3000), 3);
  const w = new THREE.BufferAttribute(new Float32Array(4000), 4);
  const t = new THREE.BufferAttribute(Uint32Array.of(0, 1, 2), 1);
  geometry.setAttribute("position", p).setAttribute("normal", n).setAttribute("weights", w).setIndex(t);
  applyHeights(geometry,{indices: Uint32Array.of(2, 3, 780), heights: Float32Array.of(-.25, 0, 9.5),
    normal: Float32Array.of(0,1,0, .5,.5,.5, 1,0,0),weights: Float32Array.of(0,1,0,0, 1,0,0,0, .5,.5,0,0)});
  expect(p.getY(2)).toBe(-.25);
  expect(p.getY(780)).toBe(9.5);
  expect(n.getY(3)).toBe(.5);
  expect(w.getX(780)).toBe(.5);
  expect(geometry.index).toBe(t);
  for(const a of [p,n,w]) {
    expect(a.version).toBe(1);
    expect(a.updateRanges.reduce((s,r)=>s+r.count,0)).toBeLessThanOrEqual(3*a.itemSize);
    expect(a.updateRanges.some(({start,count})=> start<=780*a.itemSize && start+count>=781*a.itemSize)).toBe(true);
  }
});
