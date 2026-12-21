import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import type {Ribbon} from "../../studio/road";
import {tickStep} from "../../studio/drawing";

const PAINT_REPEAT = 12; // Length in metres of one dashed centre marking and gap.

/** Plan metres become XZ. The two sides of each section share their seam positions even with bank. Pure. */
export function courseGeometry(surface: Ribbon, selected: number) {
  const size = surface.parts.reduce((n,part)=>n+part.rows.length,0);
  const position = new Float32Array(size*6), colour = new Float32Array(size*6), uv = new Float32Array(size*4);
  const indices = new Uint32Array((size-surface.parts.length)*6);
  let v = 0, k = 0;
  surface.parts.forEach(({rows,tooTight},i)=>{
    const tint = new THREE.Color(tooTight ? 0xf36067 : selected===i ? 0x38cabb : 0x65727a);
    for (let j=0; j<rows.length; j++) {
      const row = rows[j];
      position.set([row.left.x,row.h+row.rise,row.left.y,row.right.x,row.h-row.rise,row.right.y],v*3);
      tint.toArray(colour,v*3);
      tint.toArray(colour,v*3+3);
      uv.set([0,row.s/PAINT_REPEAT,1,row.s/PAINT_REPEAT],v*2);
      if (j) {
        indices.set([v-2,v-1,v,v,v-1,v+1],k);
        k+=6;
      }
      v+=2;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("color",new THREE.BufferAttribute(colour,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

/** All paint is generated in the browser so switching to 3D also works disconnected. */
function roadPaint() {
  const tile = document.createElement("canvas");
  tile.width=256;
  tile.height=256;
  const g = tile.getContext("2d")!;
  g.fillStyle="#a5a9ae";
  g.fillRect(0,0,256,256);
  g.fillStyle="#ffffff";
  g.fillRect(3,0,7,256);
  g.fillRect(246,0,7,256);
  g.fillRect(126,0,4,110);
  const texture = new THREE.CanvasTexture(tile);
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** On-demand orbit view with a projection on the grid to show how high the road sits. */
export function studioPreview(canvas:HTMLCanvasElement, pick:(station:number)=>void) {
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42,1,.05,50000);
  const controls = new OrbitControls(camera,canvas);
  controls.maxPolarAngle = Math.PI*.496;
  controls.minDistance = 1;
  controls.screenSpacePanning = true;
  const sun = new THREE.DirectionalLight(0xfff8ec,2.1);
  sun.position.set(-2,4,3);
  const texture = roadPaint();
  const ground = new THREE.GridHelper(100,100,0x699992,0x849e9b);
  ground.material.transparent = true;
  ground.material.opacity = .15;
  const asphalt = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:texture,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({color:0xe9f9f4,transparent:true,opacity:.84}));
  const course = new THREE.Mesh(new THREE.BufferGeometry(),asphalt);
  const shade = new THREE.Mesh(course.geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,color:0x061812,transparent:true,opacity:.27,depthWrite:false,
  }));
  shade.scale.y=0;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(1,20,12),new THREE.MeshBasicMaterial({color:0xffb03e}));
  marker.visible=false;
  scene.add(sun,new THREE.HemisphereLight(0xe4f6ff,0xd4dedb,2.1),ground,course,edges,shade,marker);
  const render = () => renderer.render(scene,camera);
  const fit = () => {
    const box = course.geometry.boundingBox;
    if (!box || box.isEmpty()) return;
    const target = box.getCenter(new THREE.Vector3());
    const direction = new THREE.Vector3(.44,.88,1).normalize();
    const right = new THREE.Vector3().crossVectors(camera.up,direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction,right);
    const radians = Math.tan(camera.fov*Math.PI/360);
    // Fit the projected width and height independently. A long straight can fill a wide viewport.
    const delta = new THREE.Vector3();
    const pos = course.geometry.getAttribute("position");
    let distance = 10;
    for (let i=0; i<pos.count; i++) {
      delta.fromBufferAttribute(pos,i).sub(target);
      const screen = Math.max(Math.abs(delta.dot(right))/camera.aspect,Math.abs(delta.dot(up)));
      distance=Math.max(distance,delta.dot(direction)+1.24*screen/radians);
    }
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(direction,distance);
    camera.far = Math.max(distance*24,50000);
    camera.updateProjectionMatrix();
    controls.update();
    render();
  };
  const resize = () => {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    render();
  };
  // A tap selects the same section as the plan. Dragging, panning and pinching only move the camera.
  const ray = new THREE.Raycaster();
  let press: PointerEvent | null = null;
  const begin = (e:PointerEvent) => { press = e.button===0 && e.isPrimary ? e : null; };
  const drag = (e:PointerEvent) => {
    if (press && Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>4) press=null;
  };
  const end = (e:PointerEvent) => {
    if (!press || e.pointerId!==press.pointerId) return;
    press=null;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera);
    const uv = ray.intersectObject(course,false)[0]?.uv;
    if (uv) pick(uv.y*PAINT_REPEAT);
  };
  canvas.addEventListener("pointerdown",begin);
  canvas.addEventListener("pointermove",drag);
  canvas.addEventListener("pointerup",end);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change",render);
  resize();
  return {
    update(surface:Ribbon, selected:number) {
      const first = !course.geometry.boundingBox;
      course.geometry.dispose();
      course.geometry=shade.geometry=courseGeometry(surface,selected);
      // Use the surface vertices for crisp edges even when the paint is thinner than one pixel.
      edges.geometry.dispose();
      const triangles = course.geometry.index!.array;
      const lines = new Uint32Array(triangles.length/6*4);
      for (let j=0; j<triangles.length; j+=6) {
        const a = triangles[j];
        lines.set([a,a+2,a+1,a+3],j/6*4);
      }
      edges.geometry = new THREE.BufferGeometry();
      edges.geometry.setAttribute("position",course.geometry.getAttribute("position"));
      edges.geometry.setIndex(new THREE.BufferAttribute(lines,1));
      const box = course.geometry.boundingBox!;
      const extent = box.getSize(new THREE.Vector3()).length();
      const centre = box.getCenter(new THREE.Vector3());
      const cell = tickStep(Math.max(1,extent/24));
      ground.position.set(Math.round(centre.x/cell)*cell,box.min.y-2,Math.round(centre.z/cell)*cell);
      ground.scale.setScalar(cell);
      shade.position.y=ground.position.y+.04;
      marker.scale.setScalar(Math.max(1,extent/160));
      if (first) fit();
      else render();
    },
    mark(p:{x:number;y:number;h:number} | null) {
      marker.visible=!!p;
      if (p) marker.position.set(p.x,p.h,p.y);
      render();
    },
    fit,
    dispose() {
      observer.disconnect();
      canvas.removeEventListener("pointerdown",begin);
      canvas.removeEventListener("pointermove",drag);
      canvas.removeEventListener("pointerup",end);
      controls.removeEventListener("change",render);
      controls.dispose();
      ground.dispose();
      edges.geometry.dispose();
      edges.material.dispose();
      course.geometry.dispose();
      texture.dispose();
      asphalt.dispose();
      shade.material.dispose();
      marker.geometry.dispose();
      marker.material.dispose();
      renderer.dispose();
    },
  };
}
