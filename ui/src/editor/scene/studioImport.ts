import * as THREE from "three";
import type {ImportedMesh, ImportedTrack} from "../../studio/import/track";
import type {Course} from "../../studio/import/deform";
import {makeTexture} from "./texture";

const FULL_M=14;      // our tree models' height at size 1

/** Plain stand-ins at each tree's place and height: the real TreeFX models are not read in the browser yet. */
function forest(track:ImportedTrack) {
  const cone=new THREE.ConeGeometry(.22,1,7);
  cone.translate(0,.5,0);
  const mesh=new THREE.InstancedMesh(cone,new THREE.MeshLambertMaterial({color:0x3f6b35}),track.trees.length);
  mesh.frustumCulled=false;
  return mesh;
}

/** An imported track in Studio's 3D view. Its vertices are the very arrays the edit moves; the GPU gets those that changed. */
export function studioImport(track:ImportedTrack,anisotropy:number,changed:()=>void) {
  const group=new THREE.Group(), textures=new Map<string,THREE.Texture>(), buffers=new Map<ImportedMesh,THREE.InterleavedBuffer>();
  const places=new Map(track.kn5.textures.map(t=>[t.name,t]));
  const materials=track.kn5.materials.map(m=>new THREE.MeshLambertMaterial({side:THREE.DoubleSide,color:0xb5b5b0,
    transparent:!!m.blend,alphaTest:m.alphaTest ? .4 : 0,depthWrite:!m.blend}));
  let gone=false;
  for (const mesh of track.meshes) {
    if (!mesh.shown) continue;
    const buffer=new THREE.InterleavedBuffer(mesh.vertices,11), geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.InterleavedBufferAttribute(buffer,3,0));
    geometry.setAttribute("normal",new THREE.InterleavedBufferAttribute(buffer,3,3));
    geometry.setAttribute("uv",new THREE.InterleavedBufferAttribute(buffer,2,6));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices,1));
    geometry.computeBoundingSphere();
    buffers.set(mesh,buffer);
    const part=new THREE.Mesh(geometry,materials[mesh.source.material]);
    part.userData.mesh=mesh;
    group.add(part);
  }
  const trees=forest(track), frame=new THREE.Matrix4();
  group.add(trees);
  const plant=()=>{
    track.trees.forEach(({at,size,width},i)=>{
      const h=FULL_M*size;
      trees.setMatrixAt(i,frame.makeScale(h*width,h,h*width).setPosition(...at));
    });
    trees.instanceMatrix.needsUpdate=true;
  };
  plant();
  /** Colour maps one by one: the track is usable at once and fills in. */
  async function paint() {
    for (const [i,{diffuse}] of track.kn5.materials.entries()) {
      const place=diffuse && places.get(diffuse);
      if (!place) continue;
      if (!textures.has(diffuse)) {
        try {
          const map=await makeTexture(await track.kn5File.slice(place.at,place.at+place.size).arrayBuffer(),diffuse,anisotropy);
          if (gone) { map.dispose(); return; }
          textures.set(diffuse,map);
        } catch { continue; }          // an unreadable image leaves its parts plain grey
      }
      materials[i].map=textures.get(diffuse)!;
      materials[i].color.set(0xffffff);
      materials[i].needsUpdate=true;
      if (i%8===0) changed();
    }
    group.userData.painted=true;
    changed();
  }
  void paint();
  return {group,
    follow(course:Course) {
      const moved=track.follow(course);
      group.visible=!!moved;
      if (!moved) return false;
      for (const part of group.children) {
        const mesh=part.userData.mesh as ImportedMesh|undefined;
        if (!mesh || !moved.has(mesh)) continue;
        buffers.get(mesh)!.needsUpdate=true;
        (part as THREE.Mesh).geometry.computeBoundingSphere();
      }
      plant();
      return true;
    },
    dispose() {
      gone=true;
      for (const part of group.children) (part as THREE.Mesh).geometry.dispose();
      trees.dispose();
      (trees.material as THREE.Material).dispose();
      for (const m of materials) m.dispose();
      for (const t of textures.values()) t.dispose();
    }};
}
