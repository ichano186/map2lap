import * as THREE from "three";
import type {Shell} from "../../studio/designShells";
import type {DesignLayer} from "../../studio/fastDesign";
import {partGeometry,type studioMaterials} from "./studioMaterials";

/** Fitted walls have unique vertices, but share the same finishes as the instanced models. coat: lays the texture brush over a material of the runoff. */
export function studioShells(paints:ReturnType<typeof studioMaterials>,coat?:(material:THREE.Material)=>void) {
  const group=new THREE.Group();
  function clear() {
    for (const mesh of group.children) (mesh as THREE.Mesh).geometry.dispose();
    group.clear();
  }
  function update(shells:Shell[]) {
    clear();
    for (const {name,parts,layer,paintable,fringe} of shells) for (const part of parts) {
      const mesh=new THREE.Mesh(partGeometry(part),(paintable || fringe) && coat ? paints.finish(part.material,"coat",coat) : paints.finish(part.material));
      mesh.name=name;
      mesh.userData.layer=layer;
      group.add(mesh);
    }
  }
  function hide(hidden?:DesignLayer[]) {
    for (const mesh of group.children) mesh.visible=!hidden?.includes(mesh.userData.layer);
  }
  return {group,update,clear,hide};
}
