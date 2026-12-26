import * as THREE from "three";
import {MeshBVH} from "three-mesh-bvh";
import {fittedKey, type ModelBank, type Part} from "../../studio/model";
import {frame} from "../../studio/objects/frame";
import {panelAxes} from "../../studio/objects/panel";

export interface Shape {size: number[]; middle?: number[]; bottom: number}
/** Objects that can be clicked. ids, keys (into names), poses (x, height, z, angle, size) and hidden have one entry each. tilts: tilt and lean of
 * each, where any can have them. fixed: those that can only be deleted. */
export interface Pickable {ids: Int32Array; keys: ArrayLike<number>; names: string[]; poses: Float32Array; tilts?: Float32Array; hidden: Uint8Array; fixed?: Uint8Array; panels?:Map<number,number[]>}

/** The corners of a box in pairs, one for each of its twelve edges. */
const EDGES = [0, 1, 2].flatMap(axis => [[0, 0], [0, 1], [1, 0], [1, 1]].flatMap(([u, v]) => [0, 1].map(w => {
  const corner = [0, 0, 0];
  corner[axis] = w; corner[(axis+1)%3] = u; corner[(axis+2)%3] = v;
  return corner;
})));
/** A lamp post is only a few pixels wide. Below this many metres its box may be clicked as well. */
const SLIM = 1.5;

/** Finds objects under the pointer and outlines them. */
export function studioPicker() {
  const shapes = new Map<string, Shape>(), parts = new Map<string, Part[]>(), trees = new Map<string, MeshBVH>();
  const temporary = new Set<string>(), supplied = new Set<string>();
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({vertexColors: true, depthTest: false, transparent: true}));
  lines.name = "Outlines"; lines.renderOrder = 6; lines.frustumCulled = false; lines.visible = false;
  let now: Pickable | null = null, chosen: ReadonlySet<number> = new Set(), doomed: ReadonlySet<number> = new Set();
  let off: ((i:number)=>boolean) | undefined;
  const colour = {chosen: new THREE.Color(0xffb03e), doomed: new THREE.Color(0xe5484d)};
  /** The box of one object from its foot: lower corner and size, in metres of the model. */
  const box = (i: number) => {
    const {size, middle = [0, 0, 0], bottom} = shapes.get(now!.names[now!.keys[i]])!;
    return {low: [middle[0]-size[0]/2, bottom, middle[2]-size[2]/2], size};
  };
  /** axes: the directions of its side, its up and its front. */
  const fits=new Map<number,{axes:number[];inverse:number[]}>();
  const pose = (i: number) => {
    const [x,h,z,yaw,scale]=now!.poses.subarray(5*i,5*i+5),[tilt,lean]=now!.tilts?.subarray(2*i,2*i+2) ?? [];
    const fit=fits.size ? fits.get(i) : undefined;
    return {x,h,z,axes:fit?.axes ?? frame(yaw,tilt,lean),scale,inverse:fit?.inverse};
  };
  /** From the frame of an object into the world, and back. */
  const outwards = (m: number[], a: number, b: number, d: number) => [m[0]*a+m[3]*b+m[6]*d, m[1]*a+m[4]*b+m[7]*d, m[2]*a+m[5]*b+m[8]*d] as const;
  const inwards = (m: number[], x: number, y: number, z: number) => [m[0]*x+m[1]*y+m[2]*z, m[3]*x+m[4]*y+m[5]*z, m[6]*x+m[7]*y+m[8]*z] as const;
  function draw() {
    const wanted:number[]=[];
    if (now) for (let i=0;i<now.ids.length;i++) {
      const id=now.ids[i];
      if ((!id || chosen.has(id) || doomed.has(id)) && !off?.(i)) wanted.push(i);
    }
    lines.visible = wanted.length > 0;
    if (!wanted.length) return;
    const position = new Float32Array(72*wanted.length), colours = new Float32Array(72*wanted.length);
    wanted.forEach((i, n) => {
      const {low, size} = box(i), {x, h, z, axes, scale} = pose(i), tint = now!.hidden[i] || doomed.has(now!.ids[i]) ? colour.doomed : colour.chosen;
      EDGES.forEach((corner, k) => {
        const [a, b, d] = corner.map((v, axis) => (low[axis]+v*size[axis])*scale), [u, v, w] = outwards(axes, a, b, d);
        position.set([x+u, h+v, z+w], 72*n+3*k);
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
    lines,
    /** Shape and geometry of models, each once. */
    learn(more: Record<string, Shape>, models: ModelBank) {
      supplied.clear();
      for (const [key, shape] of Object.entries(more)) {
        shapes.set(key, shape);
        if (fittedKey(key)) { temporary.add(key); supplied.add(key); }
      }
      for (const [key, {parts: list}] of Object.entries(models)) {
        parts.set(key, list); trees.delete(key);
      }
    },
    /** A placement hidden by the road still has a red outline. A layer hidden in the view has none. */
    show(next: Pickable | null, excluded?: (i:number)=>boolean) {
      // A newer terrain can be queued while the previous picker is still in use.
      for (const key of temporary) if (!supplied.has(key) && !next?.names.includes(key)) {
        temporary.delete(key); parts.delete(key); trees.delete(key); shapes.delete(key);
      }
      now=next; off=excluded;
      fits.clear();
      // The bank and stretch of a fitted panel make the transpose alone insufficient
      // to take a ray back to its model. Cache the inverse for subsequent clicks.
      for (const [i,panel] of next?.panels ?? []) {
        const axes=panelAxes(pose(i).axes,panel);
        fits.set(i,{axes,inverse:new THREE.Matrix3().fromArray(axes).invert().transpose().toArray()});
      }
      draw();
    },
    /** The object under a ray that ends after `reach` metres, with the height at which it is hit and how far away. fixed: whether those count that can only be deleted. */
    at(ray: THREE.Ray, reach: number, fixed = false): {id: number; h: number; way: number} | null {
      const local = new THREE.Ray(), bounds = new THREE.Box3(), hit = new THREE.Vector3(), found: {i: number; way: number}[] = [];
      let metres=1;
      const enter = (i: number) => {
        const {x,h,z,axes,scale,inverse}=pose(i),{origin:o,direction:d}=ray;
        local.origin.set(...inwards(inverse ?? axes,o.x-x,o.y-h,o.z-z)).divideScalar(scale);
        local.direction.set(...inwards(inverse ?? axes,d.x,d.y,d.z));
        metres=scale;
        if (inverse) {
          const length=local.direction.length();
          if (!length) return Infinity;
          local.direction.divideScalar(length);
          metres/=length;
        }
        const {low, size} = box(i), wide = Math.max(size[0], size[2])*scale < SLIM ? .2/scale : 0;
        bounds.min.set(low[0]-wide, low[1], low[2]-wide);
        bounds.max.set(low[0]+size[0]+wide, low[1]+size[1], low[2]+size[2]+wide);
        const inside = bounds.containsPoint(local.origin);
        return inside ? 0 : local.intersectBox(bounds, hit) ? hit.distanceTo(local.origin)*metres : Infinity;
      };
      for (let i = 0; i < (now?.ids.length ?? 0); i++) if (now!.ids[i] && !now!.hidden[i] && !off?.(i) && (fixed || !now!.fixed?.[i])) { const way = enter(i); if (way < reach) found.push({i, way}); }
      let best: {id: number; way: number} | null = null;
      for (const {i, way} of found.sort((a, b) => a.way-b.way)) {
        if (best && way > best.way) break;
        const {scale} = pose(i), {size} = box(i);
        enter(i);
        const key = now!.names[now!.keys[i]];
        const point = !fits.has(i) && !fittedKey(key) && Math.max(size[0], size[2])*scale < SLIM ? way : (tree(key).raycastFirst(local, THREE.DoubleSide)?.distance ?? Infinity)*metres;
        if (point < Math.min(reach, best?.way ?? Infinity)) best = {id: now!.ids[i], way: point};
      }
      return best && {...best, h: ray.origin.y+ray.direction.y*best.way};
    },
    /** The drawn objects whose middle lies between two corners, given as -1 to 1 across the view. */
    within(camera: THREE.Camera, a: {x: number; y: number}, b: {x: number; y: number}) {
      const middle = new THREE.Vector3(), result: number[] = [];
      camera.updateMatrixWorld();
      for (let i = 0; i < (now?.ids.length ?? 0); i++) if (now!.ids[i] && !now!.hidden[i] && !off?.(i) && !now!.fixed?.[i]) {
        const {low, size} = box(i), {x, h, z, axes, scale} = pose(i), [u, v, w] = outwards(axes, ...low.map((from, k) => (from+size[k]/2)*scale) as [number, number, number]);
        middle.set(x+u, h+v, z+w).project(camera);
        if (Math.abs(middle.z) <= 1 && (middle.x-a.x)*(middle.x-b.x) <= 0 && (middle.y-a.y)*(middle.y-b.y) <= 0) result.push(now!.ids[i]);
      }
      return result;
    },
    /** Outline the chosen objects, and in red those that a stroke of the delete brush would take. */
    outline(ids: Iterable<number>, gone: Iterable<number> = []) { chosen = new Set(ids); doomed = new Set(gone); draw(); },
    dispose() { lines.geometry.dispose(); lines.material.dispose(); },
  };
}
