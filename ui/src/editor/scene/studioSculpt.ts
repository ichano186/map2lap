import * as THREE from "three";
import type {HeightPatch} from "../../studio/groundPatch";

/** Queue just the changed triples. Three merges neighbouring ranges and clears
 * them after upload, so a second dab in the same frame keeps the first. */
function queue(attribute: THREE.BufferAttribute, changed: Set<number>) {
  if (!changed.size) return;
  for (const i of changed) attribute.addUpdateRange(i*3, 3);
  attribute.needsUpdate = true;
}

/** Send the moved vertices and the wider ring of relit normals. The next terrain
 * result tightens the conservative culling bounds again. */
export function uploadBrush(geometry: THREE.BufferGeometry, moved: Set<number>, lit: Set<number>) {
  const {position, normal} = geometry.attributes as Record<string, THREE.BufferAttribute>;
  queue(position, moved);
  queue(normal, lit);
  const point = new THREE.Vector3();
  for (const i of moved) {
    point.fromBufferAttribute(position, i);
    geometry.boundingBox?.expandByPoint(point);
    geometry.boundingSphere?.expandByPoint(point);
  }
}

/** Set the authoritative heights, light and soil in the buffers already drawn.
 * Pending dabs share the upload ranges up to the next frame. */
export function applyHeights(geometry: THREE.BufferGeometry, patch: HeightPatch) {
  const {indices, heights, normal, weights, tint} = patch;
  if (!indices.length) return;
  const fields = geometry.attributes as Record<string, THREE.BufferAttribute>, layers = weights ?? tint;
  for (let j = 0; j < indices.length; j++) {
    const i = indices[j];
    fields.position.setY(i, heights[j]);
    fields.normal.setXYZ(i, normal[3*j], normal[3*j+1], normal[3*j+2]);
    if (layers) for (let k = 0; k < 4; k++) fields.weights.array[4*i+k] = layers[4*j+k];
  }
  for (const field of [fields.position, fields.normal, fields.weights]) if (field) {
    for (let j = 0; j < indices.length;) {
      const first = indices[j++];
      while (j < indices.length && indices[j] === indices[j-1]+1) j++;
      field.addUpdateRange(first*field.itemSize, (indices[j-1]-first+1)*field.itemSize);
    }
    field.needsUpdate = true;
  }
}
