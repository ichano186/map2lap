import * as THREE from "three";
import {studioBuffers} from "./studioBuffers";

type Renderer=Pick<THREE.WebGLRenderer,"getContext"|"initTexture">&{
  compile:(group:THREE.Object3D,camera:THREE.Camera,lights:THREE.Scene)=>void;
};
type Item=THREE.Mesh|THREE.Line|THREE.Points;

/** Use actual compressed mip sizes and the bytes of masks. For a canvas or an
 * ImageBitmap, count the four channels that reach the graphics card. Pure. */
function size(texture:THREE.Texture) {
  const image=texture.image as {data?:ArrayBufferView;width:number;height:number};
  if (texture instanceof THREE.CompressedTexture)
    return texture.mipmaps!.reduce((n,m)=>n+m.data.byteLength,0);
  return image?.data?.byteLength ?? (image ? image.width*image.height*4 : 0);
}

/** Spread first use over frames. Revisit only what the current camera and design can
 * see, so a newer mesh or a closed bitmap can replace a pending one between draws.
 * One 2K image or a few dozen material bindings leave time for the animated net. */
export function studioUploads(renderer:Renderer,{pictures=12*1024**2,materials=24}={}) {
  const buffers=studioBuffers(renderer.getContext() as WebGL2RenderingContext);
  const projection=new THREE.Matrix4(),frustum=new THREE.Frustum(),batch=new THREE.Group();
  const ready=new Set<THREE.Material>(),warm=new Map<Item,THREE.Material[]>(),later:Item[]=[];
  const views=new Map<Item,THREE.BufferGeometry>();
  let uploaded=new WeakMap<THREE.Texture,number>(),bound=new WeakMap<THREE.Material,number>();
  let admitted=new WeakSet<THREE.BufferGeometry>();
  let bytes=0,bindings=0,atlases=0,waiting=false,until=0;
  function show(texture?:THREE.Texture|null) {
    if (!texture?.version || texture.isRenderTargetTexture || uploaded.get(texture)===texture.version) return true;
    const cost=size(texture);
    if (until && (bytes<cost || performance.now()>=until)) return false;
    // At 60 Hz keep at least half the frame for drawing and input.
    if (!until) until=performance.now()+7;
    renderer.initTexture(texture);
    bytes-=cost;
    uploaded.set(texture,texture.version);
    return true;
  }
  function scans(material:THREE.Material) {
    if (ready.has(material)) return true;
    if (material instanceof THREE.ShaderMaterial) {
      for (const key in material.uniforms) {
        const {value}=material.uniforms[key];
        if (value instanceof THREE.Texture && !show(value)) return false;
      }
    } else {
      const {map,normalMap,emissiveMap}=material as THREE.MeshPhongMaterial;
      if (!show(map) || !show(normalMap) || !show(emissiveMap)) return false;
    }
    ready.add(material);
    return true;
  }
  function surface(item:Item,material:THREE.Material) {
    if (!material.visible) return true;
    if (bound.get(material)===material.version) return scans(material);
    if (!bindings || !scans(material)) return false;
    bindings--;
    bound.set(material,material.version);
    if (!warm.has(item)) warm.set(item,[]);
    warm.get(item)!.push(material);
    return true;
  }
  /** Three compiles all materials in an array, even invisible ones. Lend it just
   * the new groups for this frame, in their original light and instancing context. */
  function link(view:THREE.Scene,camera:THREE.Camera) {
    if (!warm.size) return;
    const original=new Map<Item,Item["material"]>();
    try {
      for (const [item,parts] of warm) {
        original.set(item,item.material);
        item.material=parts;
        batch.children.push(item);
      }
      renderer.compile(batch,camera,view);
    } finally {
      for (const [item,material] of original) item.material=material;
      batch.children.length=0;
      warm.clear();
    }
  }
  function draw(view:THREE.Scene,camera:THREE.Camera,paint:()=>void,{course,hold}:{course?:{road:THREE.Mesh;guide:THREE.Mesh};hold?:THREE.Mesh}={}) {
    const world=view.matrixWorldAutoUpdate,eye=camera.matrixWorldAutoUpdate;
    if (world) view.updateMatrixWorld();
    if (eye && !camera.parent) camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    try {
      view.matrixWorldAutoUpdate=camera.matrixWorldAutoUpdate=false;
      const visit=(item:THREE.Object3D)=>{
        if (!(item instanceof THREE.Mesh || item instanceof THREE.Line || item instanceof THREE.Points) || !item.layers.test(camera.layers)) return;
        const {geometry,material}=item;
        if (item.frustumCulled && !frustum.intersectsObject(item)) { admitted.add(geometry); return; }
        const ok=Array.isArray(material) ? material.every(m=>surface(item,m)) : surface(item,material);
        // Chunk large buffers in parallel with their picture groups.
        const display=buffers.prepare(geometry,ok,item instanceof THREE.InstancedMesh ? item.instanceMatrix : undefined);
        if (!ok || !display) {
          item.visible=false;
          later.push(item);
          waiting=true;
          return;
        }
        admitted.add(geometry);
        if (display!==geometry) {
          views.set(item,geometry);
          item.geometry=display;
        }
      };
      // A replacement with no net should never show the void under the land.
      // Keep presenting the last complete frame until the new surface can draw.
      if (hold) visit(hold);
      if (!hold || hold.visible) view.traverseVisible(item=>{ if (item!==hold) visit(item); });
      link(view,camera);
      if (hold && !hold.visible) return waiting;
      if (course && !course.road.visible) course.guide.visible=true;
      paint();
      return waiting;
    } finally {
      // Three switches transparent materials between back and front on every draw.
      for (const material of ready) if (material.transparent && material.side===THREE.DoubleSide && bound.has(material))
        bound.set(material,material.version);
      for (const mesh of later) mesh.visible=true;
      if (course) course.guide.visible=false;
      for (const [mesh,geometry] of views) mesh.geometry=geometry;
      ready.clear();
      later.length=0;
      views.clear();
      view.matrixWorldAutoUpdate=world;
      camera.matrixWorldAutoUpdate=eye;
    }
  }
  return {
    begin(background?:THREE.Scene["background"]) {
      buffers.begin();
      bytes=pictures; bindings=materials; until=0; atlases=2; waiting=false;
      if (background instanceof THREE.Texture) show(background);
    },
    atlas(material:THREE.Material|THREE.Material[]) {
      // Each distant model renders 32 views of itself before the main camera draws.
      if (atlases && (Array.isArray(material) ? material.every(scans) : scans(material))) {
        atlases--;
        return true;
      }
      waiting=true;
      return false;
    },
    draw,
    available:(geometry:THREE.BufferGeometry)=>admitted.has(geometry),
    get loading() { return waiting || !!until || bindings!==materials; },
    reset() {
      buffers.reset();
      admitted=new WeakSet();
      uploaded=new WeakMap();
      bound=new WeakMap();
    },
  };
}
