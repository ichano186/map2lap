import * as THREE from "three";
import type {InstanceBatch,SceneryPacket} from "../../studio/sceneryBatches";
import type {ModelBank, PreviewModel} from "../../studio/sceneryCatalog";

/** Expand the kit preview once per model. Keep the below-ground parts at their original depth. Pure. */
function unpack({data,bottom,size:[w,h,d],uv}:PreviewModel) {
  const raw=atob(data), count=raw.length/12;
  const xyz=new Float32Array(count*9),rgb=new Float32Array(count*9);
  const number=(i:number)=>raw.charCodeAt(i)/255;
  const tint=new THREE.Color();
  for (let i=0;i<raw.length;i+=12) {
    tint.setRGB(number(i+9),number(i+10),number(i+11),THREE.SRGBColorSpace);
    for (let j=0;j<9;j+=3) {
      const k=i*.75+j;
      xyz[k]=(number(i+j)-.5)*w;
      xyz[k+1]=bottom+number(i+j+1)*h;
      xyz[k+2]=(number(i+j+2)-.5)*d;
      tint.toArray(rgb,k);
    }
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute("position",new THREE.BufferAttribute(xyz,3));
  mesh.setAttribute("color",new THREE.BufferAttribute(rgb,3));
  if (uv) mesh.setAttribute("uv",new THREE.BufferAttribute(Uint8Array.from(atob(uv),v=>v.charCodeAt(0)),2,true));
  mesh.computeVertexNormals();
  return mesh;
}

/** A solid silhouette for a model smaller than a few pixels. Preserve footprint, height and tint. Pure. */
function distant(key:string,model:PreviewModel,source:THREE.BufferGeometry) {
  const {size:[w,h,d],bottom}=model;
  const tree=key.startsWith("tree/");
  const building=/^(towers|tenements|shophouses|favelas|medina|streets|rail|halong)|^alpine_(hut|church|chapel|farmhouse|barn)/.test(key);
  const conifer=tree && key!=="tree/maple";
  const mesh=conifer ? new THREE.ConeGeometry(.5,h,5,1,true).scale(w,1,d) :
    building ? new THREE.BoxGeometry(w,h,d) : new THREE.OctahedronGeometry(.5).scale(w,h,d);
  mesh.translate(0,h/2+bottom,0);
  const tint=new THREE.Color(conifer ? 0x254930 : 0x496d32);
  if (!tree) {
    const colours=source.getAttribute("color");
    tint.setRGB(0,0,0);
    for (let i=0;i<colours.count;i+=3) {
      tint.r+=colours.getX(i); tint.g+=colours.getY(i); tint.b+=colours.getZ(i);
    }
    tint.multiplyScalar(3/colours.count);
  }
  const rgb=new Float32Array(mesh.getAttribute("position").count*3);
  for (let i=0;i<rgb.length;i+=3) tint.toArray(rgb,i);
  mesh.setAttribute("color",new THREE.BufferAttribute(rgb,3));
  return mesh;
}

type Camera=THREE.PerspectiveCamera|THREE.OrthographicCamera;
type Batch=InstanceBatch & {detail:Uint8Array; near:THREE.InstancedMesh; far?:THREE.InstancedMesh};

/** Copy complete cell ranges only when crossing a visibility or detail boundary. */
function refresh({cells,matrices,near,far,detail}:Batch) {
  near.count=0;
  if (far) far.count=0;
  cells.forEach(({start,count},i)=>{
    if (!detail[i]) return;
    const target=detail[i]===1 ? near : far!;
    target.instanceMatrix.array.set(matrices.subarray(16*start,16*(start+count)),16*target.count);
    target.count+=count;
  });
  for (const mesh of [near,far]) if (mesh) {
    mesh.visible=mesh.count>0;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0,16*mesh.count);
    mesh.instanceMatrix.needsUpdate=true;
  }
}

/** At most two draws per model, regardless of the number of cells visible in the overview. */
export function studioScenery() {
  const group=new THREE.Group(),bank:ModelBank={};
  const geometries=new Map<string,THREE.BufferGeometry>();
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const foliage=new Map<string,THREE.MeshLambertMaterial>();
  const plinth=new THREE.BoxGeometry(),stone=new THREE.MeshLambertMaterial({color:0x796f63});
  const batches:Batch[]=[];
  const frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),sphere=new THREE.Sphere();
  const clear=()=>{
    for (const {near,far} of batches) { near.dispose(); far?.dispose(); }
    batches.length=0;
    group.clear();
  };
  function instances(key:string,count:number,far=false) {
    const id=far ? key+"/far" : key;
    if (key && !geometries.has(id)) {
      geometries.set(id,far ? distant(key,bank[key],geometries.get(key)!) : unpack(bank[key]));
    }
    const paint=!key ? stone : far ? material : foliage.get(bank[key].sheet ?? "") ?? material;
    const batch=new THREE.InstancedMesh(key ? geometries.get(id)! : plinth,paint,count);
    batch.frustumCulled=false; // follow culls individual cells inside this shared batch
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(batch);
    return batch;
  }
  function follow(camera:Camera) {
    if (!batches.length) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const visibleHeight=2/camera.projectionMatrix.elements[5];
    const perspective=camera instanceof THREE.PerspectiveCamera;
    for (const batch of batches) {
      let changed=false,needsFar=false;
      for (let i=0;i<batch.cells.length;i++) {
        const {x,h,z,radius,extent}=batch.cells[i];
        sphere.center.set(x,h,z);
        sphere.radius=radius;
        const distance=perspective ? Math.max(0,camera.position.distanceTo(sphere.center)-radius) : 1;
        // The distant shape takes over below about eight pixels on a 680 px high preview.
        // Overhead views use their visible metres, independent of how high the camera sits.
        const level=!frustum.intersectsSphere(sphere) ? 0 :
          batch.key && extent*85<distance*visibleHeight ? 2 : 1;
        if (level===2) needsFar=true;
        if (batch.detail[i]!==level) { batch.detail[i]=level; changed=true; }
      }
      if (!changed) continue;
      if (needsFar && !batch.far) batch.far=instances(batch.key,batch.matrices.length/16,true);
      refresh(batch);
    }
  }
  return {
    group,follow,
    load(models:ModelBank,sheets:Record<string,ImageBitmap>={}) {
      Object.assign(bank,models);
      for (const [name,bitmap] of Object.entries(sheets)) {
        const map=new THREE.Texture(bitmap);
        map.colorSpace=THREE.SRGBColorSpace;
        map.flipY=false;
        map.needsUpdate=true;
        // Mipmaps average small leaves with air. A lower cutoff retains distant crowns.
        foliage.set(name,new THREE.MeshLambertMaterial({map,alphaTest:.23,side:THREE.DoubleSide}));
      }
    },
    place(packet:SceneryPacket) {
      clear();
      for (const batch of packet.batches) {
        const near=instances(batch.key,batch.matrices.length/16);
        near.instanceMatrix.array.set(batch.matrices);
        batches.push({...batch,detail:new Uint8Array(batch.cells.length).fill(1),near});
      }
    },
    dispose() {
      clear();
      for (const geometry of geometries.values()) geometry.dispose();
      for (const paint of foliage.values()) {
        (paint.map!.image as ImageBitmap).close();
        paint.map!.dispose();
        paint.dispose();
      }
      material.dispose();
      stone.dispose();
      plinth.dispose();
      group.removeFromParent();
    },
  };
}
