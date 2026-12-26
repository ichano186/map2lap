import * as THREE from "three";
import {fittedKey,type Part} from "../../studio/model";
import type {DesignLayer} from "../../studio/fastDesign";
import type {InstanceCell,SceneryPacket} from "../../studio/sceneryBatches";
import {partGeometry} from "./studioMaterials";

interface Asset {parts:Part[];materials:THREE.Material[];fx?:unknown}
interface Entry {mesh:THREE.BatchedMesh;id:number}
interface Row {
  entries:Entry[]; triangles:number; matrix:THREE.Matrix4;
  cell?:InstanceCell;layer?:DesignLayer;visible:boolean;hidden:boolean;
}

function visible(row:Row,on:boolean) {
  row.visible=on;
  for (const {mesh,id} of row.entries) mesh.setVisibleAt(id,on && !row.hidden);
}

/** Draw distinct opaque geometries with the same material together. Each one keeps its
 * own frame and visibility. Animation, translucent sorting and the atlas use the ordinary
 * instanced meshes. The worker's separate picking and editing records stay untouched. */
export function studioSingles(group:THREE.Group) {
  const meshes:THREE.BatchedMesh[]=[], rows=new Map<string,Row>(),active=new Set<string>();
  const matrix=new THREE.Matrix4();

  function build(keys:Set<string>,assets:Map<string,Asset>) {
    const counts=new Map<THREE.Material,number>();
    for (const key of keys) {
      const asset=assets.get(key);
      if (!asset || asset.fx || !key || fittedKey(key) || asset.parts.some(({material:p,tint})=>tint || p.transparent || p.windows || p.wet || p.sea || p.flow)) {
        keys.delete(key);
        continue;
      }
      for (const m of asset.materials) counts.set(m,(counts.get(m) ?? 0)+1);
    }
    const lists=new Map<THREE.Material,{row:Row;part:Part}[]>();
    for (const key of keys) {
      const {parts,materials}=assets.get(key)!;
      if (!parts.length || materials.some(m=>counts.get(m)!<2)) continue;
      const row:Row={entries:[],triangles:0,matrix:new THREE.Matrix4(),visible:true,hidden:false};
      rows.set(key,row);
      parts.forEach((part,i)=>{
        const m=materials[i];
        if (!lists.has(m)) lists.set(m,[]);
        lists.get(m)!.push({row,part});
        row.triangles+=part.indices.length/3;
      });
    }
    for (const [material,list] of lists) {
      const vertices=list.reduce((n,{part})=>n+part.position.length/3,0);
      const indices=list.reduce((n,{part})=>n+part.indices.length,0);
      const mesh=new THREE.BatchedMesh(list.length,vertices,indices,material);
      // The editor already culls and reveals each cell. Do not cull a second time
      // against a bounding sphere that can go stale after moving a single object.
      mesh.frustumCulled=mesh.perObjectFrustumCulled=mesh.sortObjects=false;
      for (const {row,part} of list) {
        const geometry=partGeometry(part);
        const id=mesh.addInstance(mesh.addGeometry(geometry));
        row.entries.push({mesh,id});
        geometry.dispose();
      }
      meshes.push(mesh);
    }
  }
  function dispose() {
    for (const m of meshes) { m.removeFromParent(); m.dispose(); }
    meshes.length=0;
    rows.clear();
    active.clear();
  }

  return {
    active,dispose,
    place({batches}:SceneryPacket,assets:Map<string,Asset>) {
      const single=new Set<string>(),seen=new Set<string>();
      for (const {key,matrices,cells} of batches) {
        if (seen.has(key) || matrices.length!==16 || cells.length!==1) single.delete(key);
        else single.add(key);
        seen.add(key);
      }
      // A few separate draws cost less than allocating a texture of matrices and an
      // extra draw index texture per material. Reuse an existing bank while editing.
      if (!rows.size && single.size>=16) build(single,assets);
      active.clear();
      for (const {key,layer,matrices,cells} of batches) {
        const row=single.has(key) && rows.get(key);
        if (!row) continue;
        matrix.fromArray(matrices);
        if (!row.matrix.equals(matrix)) {
          row.matrix.copy(matrix);
          for (const {mesh,id} of row.entries) mesh.setMatrixAt(id,matrix);
        }
        row.cell=cells[0];
        row.layer=layer;
        row.hidden=false;
        visible(row,true);
        active.add(key);
      }
      if (!active.size) { dispose(); return; }
      for (const [key,row] of rows) if (!active.has(key)) visible(row,false);
      for (const m of meshes) group.add(m);
    },
    hide(hidden:DesignLayer[]) {
      for (const key of active) {
        const row=rows.get(key)!;
        row.hidden=!!row.layer && hidden.includes(row.layer);
        visible(row,row.visible);
      }
    },
    follow(size:(cell:InstanceCell)=>number) {
      let triangles=0;
      for (const key of active) {
        const row=rows.get(key)!;
        if (row.hidden) continue;
        const show=size(row.cell!)>=1;
        if (row.visible!==show) visible(row,show);
        if (show) triangles+=row.triangles;
      }
      return triangles;
    },
  };
}
