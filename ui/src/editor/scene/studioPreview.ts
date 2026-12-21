import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import type {Vec} from "../../studio/curves";
import type {Ribbon} from "../../studio/road";
import {tickStep} from "../../studio/drawing";

const PAINT_REPEAT = 12; // Length in metres of one dashed centre marking and gap.

interface HeightPaint {min:number; max:number; colours:[string,string,string]}

/** The same centre height drives both vertices regardless of the cross slope. Pure. */
function makeTint({min,max,colours}:HeightPaint) {
  const [low,mid,high] = colours.map(value=>new THREE.Color(value).convertLinearToSRGB());
  const tint = new THREE.Color();
  return (h:number)=>{
    const u = THREE.MathUtils.clamp((h-min)/(max-min),0,1);
    return tint.lerpColors(mid,u<.5 ? low : high,Math.abs(2*u-1)).convertSRGBToLinear();
  };
}

/** The road, its shadow and the height grid use the same pairs and skip duplicate seam rows. Pure. */
function stripIndices(surface:Ribbon,size:number) {
  const indices = new Uint32Array((size-surface.parts.length)*6);
  let v=0, k=0;
  for (const {rows} of surface.parts) {
    for (let j=1; j<rows.length; j++) {
      indices.set([v,v+1,v+2,v+2,v+1,v+3],k);
      k+=6;
      v+=2;
    }
    v+=2;
  }
  return new THREE.BufferAttribute(indices,1);
}

/** Vertical cross sections from the centreline down to a single datum, with UVs in metres. Pure. */
export function heightNetGeometry(surface:Ribbon) {
  let size=0, bottom=Infinity;
  for (const {rows} of surface.parts) {
    size+=rows.length;
    for (const row of rows) bottom=Math.min(bottom,row.h-Math.abs(row.rise));
  }
  // Place the reference grid at zero or two metres below the lowest banked edge to keep the overlay visible.
  const floor = Math.min(0,Math.floor(bottom-2));
  const position = new Float32Array(size*6), uv = new Float32Array(size*4);
  let i=0;
  for (const {rows} of surface.parts) {
    for (const row of rows) {
      position.set([row.x,row.h,row.y,row.x,floor,row.y],i*6);
      uv.set([row.s,row.h-floor,row.s,0],i*4);
      i++;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setIndex(stripIndices(surface,size));
  return {geometry,floor};
}

/** Plan metres become XZ. The two sides of each section share their seam positions even with bank. Pure. */
export function courseGeometry(surface: Ribbon, selected: number, paint?: HeightPaint) {
  const size = surface.parts.reduce((n,part)=>n+part.rows.length,0);
  const position = new Float32Array(size*6), colour = new Float32Array(size*6), uv = new Float32Array(size*4);
  const heightTint = paint && makeTint(paint);
  const borders = new Float32Array(size*6);
  let v = 0;
  surface.parts.forEach(({rows,tooTight},i)=>{
    const ordinary = new THREE.Color(tooTight ? 0xf36067 : selected===i ? 0x38cabb : 0x65727a);
    const edge = new THREE.Color(tooTight ? 0xff6875 : selected===i ? 0xffffff : paint ? 0x456268 : 0xe9f9f4);
    for (let j=0; j<rows.length; j++) {
      const row = rows[j];
      position.set([row.left.x,row.h+row.rise,row.left.y,row.right.x,row.h-row.rise,row.right.y],v*3);
      const tint = heightTint ? heightTint(row.h) : ordinary;
      edge.toArray(borders,v*3);
      edge.toArray(borders,v*3+3);
      tint.toArray(colour,v*3);
      tint.toArray(colour,v*3+3);
      uv.set([0,row.s/PAINT_REPEAT,1,row.s/PAINT_REPEAT],v*2);
      v+=2;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("color",new THREE.BufferAttribute(colour,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setAttribute("border",new THREE.BufferAttribute(borders,3));
  geometry.setIndex(stripIndices(surface,size));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

/** All paint is generated in the browser so switching to 3D also works disconnected. */
function roadPaint(coloured=false) {
  const tile = document.createElement("canvas");
  tile.width=256;
  tile.height=256;
  const g = tile.getContext("2d")!;
  g.fillStyle=coloured ? "#ffffff" : "#a5a9ae";
  g.fillRect(0,0,256,256);
  g.fillStyle="#ffffff";
  g.fillRect(3,0,7,256);
  g.fillRect(246,0,7,256);
  if (coloured) g.fillStyle="#52656a";
  g.fillRect(126,0,4,110);
  const texture = new THREE.CanvasTexture(tile);
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Fade grid lines which have become narrower than a pixel when viewed edge-on. */
function netMaterial() {
  return new THREE.ShaderMaterial({
    uniforms:{spacing:{value:new THREE.Vector2(10,5)}, ink:{value:new THREE.Color()}},
    vertexShader:`
      varying vec2 metres;
      void main() {
        metres = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform vec2 spacing;
      uniform vec3 ink;
      varying vec2 metres;
      void main() {
        vec2 cell = metres / spacing;
        vec2 pixel = max(fwidth(cell), vec2(0.0001));
        vec2 edge = abs(fract(cell + 0.5) - 0.5) / pixel;
        vec2 lines = (1.0 - smoothstep(vec2(0.1),vec2(1.05),edge))
                    * (1.0 - smoothstep(vec2(0.22),vec2(0.6),pixel));
        gl_FragColor = vec4(ink,0.11+0.57*max(lines.x,lines.y));
        #include <colorspace_fragment>
      }`,
    side:THREE.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
  });
}

interface Pin extends Vec {h:number}
interface Extrema {low:Pin; high:Pin}
export interface ProjectedHeights {
  width:number; height:number;
  low:Vec|null; high:Vec|null; readout:Vec|null;
}

/** On-demand orbit view. Only the projected annotation positions leave the scene. */
export function studioPreview(canvas:HTMLCanvasElement, pick:(station:number)=>void,
                              hover:(station:number|null)=>void, annotate:(value:ProjectedHeights)=>void) {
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
  const texture = roadPaint(), colours = roadPaint(true);
  const net = new THREE.Mesh(new THREE.BufferGeometry(),netMaterial());
  const heightPaint = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,map:colours,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const ground = new THREE.GridHelper(100,100,0x699992,0x849e9b);
  ground.material.transparent = true;
  ground.material.opacity = .15;
  const asphalt = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:texture,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.84}));
  const course = new THREE.Mesh<THREE.BufferGeometry,THREE.Material>(new THREE.BufferGeometry(),asphalt);
  const shade = new THREE.Mesh(course.geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,color:0x061812,transparent:true,opacity:.27,depthWrite:false,
  }));
  shade.scale.y=0;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(1,20,12),new THREE.MeshBasicMaterial({color:0xffb03e}));
  marker.visible=false;
  scene.add(sun,new THREE.HemisphereLight(0xe4f6ff,0xd4dedb,2.1),ground,course,edges,shade,marker,net);
  let current: {surface:Ribbon;selected:number;extrema:Extrema|null} | null = null;
  let focus:Pin|null = null;
  const screen = (pin?: Pin|null) => {
    if (!pin) return null;
    const ndc = new THREE.Vector3(pin.x,pin.h,pin.y).project(camera);
    if (Math.abs(ndc.z)>1 || Math.abs(ndc.x)>1 || Math.abs(ndc.y)>1) return null;
    return {x:(1+ndc.x)*canvas.clientWidth/2,y:(1-ndc.y)*canvas.clientHeight/2};
  };
  const render = () => {
    renderer.render(scene,camera);
    if (current) annotate({width:canvas.clientWidth,height:canvas.clientHeight,
      low:screen(current.extrema?.low),high:screen(current.extrema?.high),readout:screen(focus)});
  };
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
      if (net.visible) {
        delta.y=ground.position.y-target.y;
        const below = Math.max(Math.abs(delta.dot(right))/camera.aspect,Math.abs(delta.dot(up)));
        distance=Math.max(distance,delta.dot(direction)+1.24*below/radians);
      }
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
  const station = (e:PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera);
    const uv = ray.intersectObject(course,false)[0]?.uv;
    return uv ? uv.y*PAINT_REPEAT : null;
  };
  const clear = () => hover(null);
  const begin = (e:PointerEvent) => { press = e.button===0 && e.isPrimary ? e : null; clear(); };
  const drag = (e:PointerEvent) => {
    if (press && Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>4) press=null;
    if (!e.buttons && !press) hover(station(e));
  };
  const end = (e:PointerEvent) => {
    if (!press || e.pointerId!==press.pointerId) return;
    press=null;
    const s = station(e);
    if (s!==null) pick(s);
  };
  canvas.addEventListener("pointerleave",clear);
  canvas.addEventListener("wheel",clear);
  canvas.addEventListener("pointerdown",begin);
  canvas.addEventListener("pointermove",drag);
  canvas.addEventListener("pointerup",end);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change",render);
  resize();
  const update = (surface:Ribbon, selected:number, extrema:Extrema|null) => {
    const first = !current;
    const changed = current?.surface!==surface;
    current = {surface,selected,extrema};
    const css = getComputedStyle(canvas);
    const colour = (name:string) => css.getPropertyValue("--height-"+name).trim();
    const paint:HeightPaint|undefined = extrema ? {min:extrema.low.h,max:extrema.high.h,
      colours:[colour("low"),colour("mid"),colour("high")]} : undefined;
    net.material.uniforms.ink.value.set(css.getPropertyValue("--accent").trim());
    course.material = paint ? heightPaint : asphalt;
    course.geometry.dispose();
    course.geometry=shade.geometry=courseGeometry(surface,selected,paint);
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
    edges.geometry.setAttribute("color",course.geometry.getAttribute("border"));
    edges.geometry.setIndex(new THREE.BufferAttribute(lines,1));
    const box = course.geometry.boundingBox!;
    const extent = box.getSize(new THREE.Vector3()).length();
    const centre = box.getCenter(new THREE.Vector3());
    const cell = tickStep(Math.max(1,extent/24));
    if (changed) {
      const {geometry,floor} = heightNetGeometry(surface);
      net.geometry.dispose();
      net.geometry=geometry;
      // Roughly 40 columns across the course and six horizontal levels over its full relief.
      net.material.uniforms.spacing.value.set(tickStep(Math.max(1,extent/40)),
        tickStep(Math.max(1,(box.max.y-floor)/6)));
      ground.position.set(Math.round(centre.x/cell)*cell,floor,Math.round(centre.z/cell)*cell);
    }
    ground.scale.setScalar(cell);
    shade.position.y=ground.position.y+.04;
    marker.scale.setScalar(Math.max(1,extent/160));
    if (first) fit();
    else render();
  };
  const theme = new MutationObserver(()=>{
    if (current) update(current.surface,current.selected,current.extrema);
  });
  theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  return {
    update,
    grid(show:boolean) {
      if (show===net.visible) return;
      net.visible=show;
      render();
    },
    mark(p:Pin|null) {
      focus=p;
      marker.visible=!!p;
      if (p) marker.position.set(p.x,p.h,p.y);
      render();
    },
    fit,
    dispose() {
      observer.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerleave",clear);
      canvas.removeEventListener("wheel",clear);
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
      colours.dispose();
      heightPaint.dispose();
      net.geometry.dispose();
      net.material.dispose();
      asphalt.dispose();
      shade.material.dispose();
      marker.geometry.dispose();
      marker.material.dispose();
      renderer.dispose();
    },
  };
}
