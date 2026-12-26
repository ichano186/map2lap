import {expect,test} from "bun:test";
import * as THREE from "three";
import {studioUploads} from "./studioUploads";

const photo=()=>{
  const map=new THREE.DataTexture(new Uint8Array(4),1,1);
  map.needsUpdate=true;
  return map;
};

function lab(limit=1) {
  const view=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  camera.position.z=3;
  const sent:THREE.Texture[]=[], warmed:THREE.Material[][]=[];
  const uploads=studioUploads({
    getContext:()=>({}) as WebGL2RenderingContext,
    initTexture:(t:THREE.Texture)=>{sent.push(t);},
    compile:(group:THREE.Object3D,eye:THREE.Camera,lights:THREE.Scene)=>{
      expect(eye).toBe(camera);
      expect(lights).toBe(view);
      warmed.push(group.children.flatMap(m=>(m as THREE.Mesh).material));
    },
  },{pictures:4,materials:limit});
  const draw=(check=()=>{})=>{uploads.begin();return uploads.draw(view,camera,check);};
  return {view,camera,draw,uploads,sent,warmed};
}

test("one mesh can have hundreds of picture groups, made ready in batches without an incomplete draw",()=>{
  const {view,draw,uploads,sent,warmed}=lab();
  const a=photo(),b=photo(),c=photo();
  const materials=[a,b,c].map(map=>new THREE.ShaderMaterial({uniforms:{scan:{value:map}}}));
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(),materials);
  view.add(mesh);
  const pictures:boolean[]=[];
  const shot=()=>draw(()=>{
    expect(mesh.material).toBe(materials);
    expect(mesh.parent).toBe(view);
    pictures.push(mesh.visible);
  });
  expect(shot()).toBe(true);
  expect(shot()).toBe(true);
  expect(shot()).toBe(false);
  expect(shot()).toBe(false);
  expect(pictures).toEqual([false,false,true,true]);
  expect(warmed).toEqual(materials.map(m=>[m]));
  expect(sent).toEqual([a,b,c]);
  uploads.reset();
  expect(shot()).toBe(true);
  expect(sent).toEqual([a,b,c,a]);
});

test("hidden groups and layers do not consume a frame, shared materials draw together, canceled textures stay out",()=>{
  const {view,camera,draw,sent,warmed}=lab();
  const material=new THREE.MeshPhongMaterial({map:photo()});
  const add=()=>new THREE.Mesh(new THREE.BoxGeometry(),material);
  const first=add(),shared=add(),hidden=add(),later=add();
  hidden.material=new THREE.MeshPhongMaterial({map:photo()});hidden.visible=false;
  later.material=new THREE.MeshPhongMaterial({map:photo()});
  view.add(first,shared,hidden,later);
  expect(()=>draw(()=>{
    expect([first.visible,shared.visible,hidden.visible,later.visible]).toEqual([true,true,false,false]);
    throw new Error("cancel");
  })).toThrow("cancel");
  expect(later.visible).toBe(true);
  expect(camera.matrixWorldAutoUpdate && view.matrixWorldAutoUpdate).toBe(true);
  view.remove(later);
  expect(draw()).toBe(false);
  expect(sent).toEqual([material.map!]);
  expect(warmed).toEqual([[material]]);
  expect(hidden.visible).toBe(false);
});

test("transparent double-sided objects cannot starve the next material when Three changes their version",()=>{
  const {view,draw,warmed}=lab();
  const material=new THREE.MeshBasicMaterial({transparent:true,side:THREE.DoubleSide});
  const other=new THREE.MeshBasicMaterial();
  view.add(new THREE.Mesh(new THREE.PlaneGeometry(),material),new THREE.Mesh(new THREE.PlaneGeometry(),other));
  expect(draw(()=>{material.needsUpdate=true;})).toBe(true);
  expect(draw(()=>{material.needsUpdate=true;})).toBe(false);
  expect(warmed).toEqual([[material],[other]]);
});

test("a deferred model atlas shares the texture allowance with the visible ground",()=>{
  const {view,camera,uploads,sent}=lab();
  const a=photo(),b=photo();
  const foliage=new THREE.MeshBasicMaterial({map:a}),soil=new THREE.MeshBasicMaterial({map:b});
  view.add(new THREE.Mesh(new THREE.PlaneGeometry(),soil));
  uploads.begin();
  expect(uploads.atlas(foliage)).toBe(true);
  expect(uploads.draw(view,camera,()=>{})).toBe(true);
  expect(sent).toEqual([a]);
  uploads.begin();
  expect(uploads.draw(view,camera,()=>{})).toBe(false);
  expect(sent).toEqual([a,b]);
});

test("the road guide stays visible while a camera move waits for new road groups",()=>{
  const {view,camera,uploads}=lab();
  const maps=[photo(),photo()];
  const road=new THREE.Mesh(new THREE.PlaneGeometry(),maps.map(map=>new THREE.MeshBasicMaterial({map})));
  const guide=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  guide.visible=false;
  view.add(road,guide);
  const pictures:boolean[][]=[];
  for (let i=0;i<2;i++) {
    uploads.begin();
    uploads.draw(view,camera,()=>{ pictures.push([road.visible,guide.visible]); },{course:{road,guide}});
    expect(guide.visible).toBe(false);
  }
  expect(pictures).toEqual([[false,true],[true,false]]);
});

test("outside a reveal the previous picture stays up until the edited ground is drawable",()=>{
  const {view,camera,uploads}=lab();
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(),[photo(),photo()].map(map=>new THREE.MeshBasicMaterial({map})));
  view.add(surface);
  const pictures:boolean[]=[];
  for (let i=0;i<2;i++) {
    uploads.begin();
    uploads.draw(view,camera,()=>{ pictures.push(surface.visible); },{hold:surface});
  }
  expect(pictures).toEqual([true]);
});
