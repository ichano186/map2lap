import * as THREE from "three";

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
