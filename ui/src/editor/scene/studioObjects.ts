import * as THREE from "three";
import {MeshBVH} from "three-mesh-bvh";
import type {ModelBank, Part} from "../../studio/model";
import type {SceneryPacket} from "../../studio/sceneryBatches";
import {studioScenery} from "./studioScenery";

interface Shape {size: number[]; middle?: number[]; bottom: number}
/** What the worker made of the author's objects. ids, keys (into names), poses (x, height, z, angle, size) and hidden have one entry per
 * object, also for one that is not drawn. turn: the request that it answers. models, scans: only those not sent before. */
export interface OwnObjects {turn: number; ids: Int32Array; keys: number[]; names: string[]; poses: Float32Array; hidden: Uint8Array; packet: SceneryPacket;
  shade?: Uint8Array; models: ModelBank; shapes: Record<string, Shape>; scans: Record<string, ImageBitmap>}

/** The corners of a box in pairs, one for each of its twelve edges. */
const EDGES = [0, 1, 2].flatMap(axis => [[0, 0], [0, 1], [1, 0], [1, 1]].flatMap(([u, v]) => [0, 1].map(w => {
  const corner = [0, 0, 0];
  corner[axis] = w; corner[(axis+1)%3] = u; corner[(axis+2)%3] = v;
  return corner;
})));
/** A lamp post is only a few pixels wide. Below this many metres its box may be clicked as well. */
const SLIM = 1.5;

/** The author's objects in the view: drawing, clicking and outlining them. */
export function studioObjects(renderer?: THREE.WebGLRenderer) {
  const scenery = studioScenery(renderer), group = new THREE.Group(), shapes = new Map<string, Shape>(), parts = new Map<string, Part[]>(), trees = new Map<string, MeshBVH>();
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({vertexColors: true, depthTest: false, transparent: true}));
  lines.name = "Outlines"; lines.renderOrder = 6; lines.frustumCulled = false; lines.visible = false;
  group.add(scenery.group, lines);
  let now: OwnObjects | null = null, chosen: ReadonlySet<number> = new Set(), doomed: ReadonlySet<number> = new Set();
  const colour = {chosen: new THREE.Color(0xffb03e), doomed: new THREE.Color(0xe5484d)};
  /** The box of one object from its foot: lower corner and size, in metres of the model. */
  const box = (i: number) => {
    const {size, middle = [0, 0, 0], bottom} = shapes.get(now!.names[now!.keys[i]])!;
    return {low: [middle[0]-size[0]/2, bottom, middle[2]-size[2]/2], size};
  };
  const pose = (i: number) => { const [x, h, z, yaw, scale] = now!.poses.subarray(5*i, 5*i+5); return {x, h, z, c: Math.cos(yaw), s: Math.sin(yaw), scale}; };
  function draw() {
    const wanted = now ? [...now.ids.keys()].filter(i => !now!.ids[i] || chosen.has(now!.ids[i]) || doomed.has(now!.ids[i])) : [];
    lines.visible = wanted.length > 0;
    if (!wanted.length) return;
    const position = new Float32Array(72*wanted.length), colours = new Float32Array(72*wanted.length);
    wanted.forEach((i, n) => {
      const {low, size} = box(i), {x, h, z, c, s, scale} = pose(i), tint = now!.hidden[i] || doomed.has(now!.ids[i]) ? colour.doomed : colour.chosen;
      EDGES.forEach((corner, k) => {
        const [a, b, d] = corner.map((v, axis) => (low[axis]+v*size[axis])*scale);
        position.set([x+c*a+s*d, h+b, z-s*a+c*d], 72*n+3*k);
        tint.toArray(colours, 72*n+3*k);
      });
    });
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 3)).setAttribute("color", new THREE.BufferAttribute(colours, 3));
  }
  function tree(key: string) {
    if (!trees.has(key)) {
      const list = parts.get(key) ?? [], position = new Float32Array(list.reduce((n, p) => n+p.position.length, 0)), index = new Uint32Array(list.reduce((n, p) => n+p.indices.length, 0));
      let vertex = 0, corner = 0;
      for (const p of list) {
        position.set(p.position, vertex);
        for (const i of p.indices) index[corner++] = i+vertex/3;
        vertex += p.position.length;
      }
      trees.set(key, new MeshBVH(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 3)).setIndex(new THREE.BufferAttribute(index, 1))));
    }
    return trees.get(key)!;
  }
  return {
    group, follow: scenery.follow, night: scenery.night,
    show(next: OwnObjects) {
      scenery.load(next.models, next.scans);
      for (const [key, shape] of Object.entries(next.shapes)) shapes.set(key, shape);
      for (const [key, {parts: list}] of Object.entries(next.models)) { parts.set(key, list); trees.delete(key); }
      scenery.place(next.packet);
      now = next;
      draw();
    },
    /** The object under a ray that ends after `reach` metres, with the height at which it is hit. */
    at(ray: THREE.Ray, reach: number): {id: number; h: number} | null {
      const local = new THREE.Ray(), bounds = new THREE.Box3(), hit = new THREE.Vector3(), found: {i: number; way: number}[] = [];
      const enter = (i: number) => {
        const {x, h, z, c, s, scale} = pose(i), {origin: o, direction: d} = ray, dx = o.x-x, dz = o.z-z;
        local.origin.set((c*dx-s*dz)/scale, (o.y-h)/scale, (s*dx+c*dz)/scale);
        local.direction.set(c*d.x-s*d.z, d.y, s*d.x+c*d.z);
        const {low, size} = box(i), wide = Math.max(size[0], size[2])*scale < SLIM ? .2/scale : 0;
        bounds.min.set(low[0]-wide, low[1], low[2]-wide);
        bounds.max.set(low[0]+size[0]+wide, low[1]+size[1], low[2]+size[2]+wide);
        const inside = bounds.containsPoint(local.origin);
        return inside ? 0 : local.intersectBox(bounds, hit) ? hit.distanceTo(local.origin)*scale : Infinity;
      };
      for (let i = 0; i < (now?.ids.length ?? 0); i++) if (now!.ids[i] && !now!.hidden[i]) { const way = enter(i); if (way < reach) found.push({i, way}); }
      let best: {id: number; way: number} | null = null;
      for (const {i, way} of found.sort((a, b) => a.way-b.way)) {
        if (best && way > best.way) break;
        const {scale} = pose(i), {size} = box(i);
        enter(i);
        const point = Math.max(size[0], size[2])*scale < SLIM ? way : (tree(now!.names[now!.keys[i]]).raycastFirst(local, THREE.DoubleSide)?.distance ?? Infinity)*scale;
        if (point < Math.min(reach, best?.way ?? Infinity)) best = {id: now!.ids[i], way: point};
      }
      return best && {id: best.id, h: ray.origin.y+ray.direction.y*best.way};
    },
    /** The drawn objects whose middle lies between two corners, given as -1 to 1 across the view. */
    within(camera: THREE.Camera, a: {x: number; y: number}, b: {x: number; y: number}) {
      const middle = new THREE.Vector3(), result: number[] = [];
      camera.updateMatrixWorld();
      for (let i = 0; i < (now?.ids.length ?? 0); i++) if (now!.ids[i] && !now!.hidden[i]) {
        const {low, size} = box(i), {x, h, z, c, s, scale} = pose(i), u = (low[0]+size[0]/2)*scale, w = (low[2]+size[2]/2)*scale;
        middle.set(x+c*u+s*w, h+(low[1]+size[1]/2)*scale, z-s*u+c*w).project(camera);
        if (Math.abs(middle.z) <= 1 && (middle.x-a.x)*(middle.x-b.x) <= 0 && (middle.y-a.y)*(middle.y-b.y) <= 0) result.push(now!.ids[i]);
      }
      return result;
    },
    /** Outline the chosen objects, and in red those that a stroke of the delete brush would take. */
    outline(ids: Iterable<number>, gone: Iterable<number> = []) { chosen = new Set(ids); doomed = new Set(gone); draw(); },
    dispose() { scenery.dispose(); lines.geometry.dispose(); lines.material.dispose(); group.removeFromParent(); },
  };
}
