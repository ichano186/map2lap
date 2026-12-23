import * as THREE from "three";
import type {ImportedMesh, ImportedTrack} from "../../studio/import/track";
import type {Course} from "../../studio/import/deform";
import type {HouseWindowsEntry, MeshInfo, TrackIndex, TreeFxTree} from "../types";
import {fitSphere, GROUND, inRange, speedUpRays} from "./geometry";
import {HouseWindows} from "./houseWindows";
import {COPIES, fits} from "./inspect";
import {ModelDraw} from "./modelDraw";
import type {GroundHit} from "./navigation";
import {modelLight} from "./modelLighting";
import {fetchBytes, fetchJson} from "./requests";
import {lightAt, sunDirection, sunHeight, trackPlace} from "./sun";
import {SunShadows, sunLight, takeShadows} from "./sunShadows";
import {makeTexture} from "./texture";
import {TrackTextures} from "./trackTextures";
import {TreeFxDraw, type TreeFxModel, type TreeFxTrees} from "./treeFx";

const HOUR=10;              // the hour the Editor opens a track at
const MODELS_M=1000;        // parked cars are drawn this far, as in the Editor
const NONE:ReadonlySet<string>=new Set();

export interface FinishedScene {scene:THREE.Scene; renderer:THREE.WebGLRenderer; memoryGb:number; changed:()=>void; failed:(message:string)=>void}

/** An installed track in Studio's 3D view, drawn by the Editor's own textures, trees, parked cars, windows, light and shadows.
 * Its vertices are the very arrays the edit moves; the GPU gets those that changed. What stands on its own is carried along. */
export function studioImport(track:ImportedTrack,{scene,renderer,memoryGb,changed,failed}:FinishedScene) {
  const {name}=track.source, api="/api/multiplayer/track", url=`${api}/${encodeURIComponent(name)}`;
  const loading=new AbortController(), {signal}=loading;
  let used=track.meshes.reduce((n,m)=>n+COPIES*(m.vertices.byteLength+m.indices.byteLength),0);
  const reserve=(bytes:number)=>{
    if (bytes>0 && !fits(used,bytes,memoryGb)) return false;
    used+=bytes;
    return true;
  };
  let data:TrackIndex|null=null, light:THREE.WebGLRenderTarget|null=null, told=false;
  const parts=new Map<ImportedMesh,THREE.Mesh>();
  const textures=new TrackTextures({renderer,scene,token:()=>0,signal:()=>signal,trackName:()=>name,data:()=>data,meshes:()=>[...parts.values()],
    reserve,release:bytes=>{ used-=bytes; },forgetAlpha:()=>{},changed,failed,
    limited:()=>{ if (!told) failed("Some textures stay out: the 3D view's memory limit is reached (Settings)."); told=true; }},api);
  const trees=new TreeFxDraw(scene,{
    trees:()=>fetchJson<TreeFxTrees>(url+"/treefx",signal),
    model:model=>fetchJson<TreeFxModel>(url+"/treefx/"+model,signal),
    texture:async(model,file)=>makeTexture(await fetchBytes(`${url}/treefx/${model}/${file}`,signal),file,renderer.capabilities.getMaxAnisotropy()),
  },reserve);
  const models=new ModelDraw(scene,undefined,reserve), windows=new HouseWindows(scene,undefined,reserve);

  const sun=sunLight(), ambient=new THREE.AmbientLight(), sky=new THREE.Color();
  scene.add(sun,ambient);
  const shadows=new SunShadows(renderer,scene,sun);
  function shine(anchor:TrackIndex["anchor"]) {
    const place=trackPlace(anchor), day=lightAt(sunHeight(place,HOUR));
    sky.set(day.sky);
    ambient.color.set(day.ambientColour); ambient.intensity=day.ambient;
    sun.color.set(day.sunColour); sun.intensity=day.sun;
    sun.position.fromArray(sunDirection(place,HOUR));
  }
  shine(null);

  const picker=new THREE.Raycaster();
  picker.firstHitOnly=true;
  const out=[0,0,0];
  /** A place on the edited track. at: where its shift is read, a building's anchor for what hangs on one. */
  const carried=([x,y,z]:number[],at=[x,z])=>track.at(at[0],at[1],out) ? [x+out[0],y+out[1],z+out[2]] : [x,y,z];
  const planted=new Map<string,number[]>(), standing=new Map<string,number[]>();
  const same=(a:number[],b:number[])=>a[0]===b[0] && a[1]===b[1] && a[2]===b[2];

  function carryTrees() {
    const moved:Record<string,TreeFxTree>={};
    for (const [id,was] of planted) {
      const tree=trees.tree(id)!, pos=carried(tree.base);
      if (same(pos,was)) continue;
      planted.set(id,pos);
      moved[id]={...tree,pos};
    }
    if (Object.keys(moved).length) void trees.apply({trees:moved,gone:[]}).then(changed,error=>failed(String(error.message ?? error)));
  }
  /** The matrices that moved, each at its new place. */
  function carryPlaced(key:string,matrix:number[]) {
    const [x,y,z]=matrix.slice(12,15), pos=carried([x,y,z],track.anchorOf(x,z)), was=standing.get(key);
    standing.set(key,pos);
    return {moved:!!was && !same(pos,was),matrix:[...matrix.slice(0,12),...pos,1]};
  }
  function carryModels() {
    const moved:Record<string,number[]>={};
    for (const [id,base] of Object.entries(data?.model_matrices ?? {})) {
      const next=carryPlaced(id,base);
      if (next.moved) moved[id]=next.matrix;
    }
    models.transforms(moved);
  }
  async function carryWindows(first=false) {
    let moved=first;
    const entries=Object.fromEntries(Object.entries(data?.house_windows ?? {}).map(([id,row]):[string,HouseWindowsEntry]=>
      [id,{...row,matrices:row.matrices.map((base,i)=>{
        const next=carryPlaced(id+"/"+i,base);
        moved||=next.moved;
        return next.matrix;
      })}]));
    if (!moved) return;
    await windows.sync(entries);
    changed();
  }

  function add(mesh:ImportedMesh,info:MeshInfo) {
    const buffer=new THREE.InterleavedBuffer(mesh.vertices,11), geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.InterleavedBufferAttribute(buffer,3,0));
    geometry.setAttribute("normal",new THREE.InterleavedBufferAttribute(buffer,3,3));
    geometry.setAttribute("uv",new THREE.InterleavedBufferAttribute(buffer,2,6));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices,1));
    fitSphere(geometry,info);
    const part=new THREE.Mesh<THREE.BufferGeometry,THREE.Material>(geometry,textures.material(name,data!,info.material));
    part.name=info.name;
    part.userData={lodIn:info.lod_in,lodOut:info.lod_out,info,cuts:mesh.cuts};
    takeShadows(part);
    scene.add(part);
    parts.set(mesh,part);
    textures.attach(part);
  }
  let covers:readonly ImportedMesh[]=[];
  /** The land that lies in place of removed road. It is another list of meshes after every such edit. */
  function layCovers() {
    if (!data || covers===track.covers) return;
    for (const mesh of covers) {
      const part=parts.get(mesh);
      if (!part) continue;
      scene.remove(part);
      part.geometry.dispose();
      parts.delete(mesh);
      used-=COPIES*(mesh.vertices.byteLength+mesh.indices.byteLength);
    }
    covers=track.covers;
    for (const mesh of covers) {
      const {name,material,at}=mesh.source, like=data.meshes.find(info=>track.meshes[info.i].source.at===at)!;
      used+=COPIES*(mesh.vertices.byteLength+mesh.indices.byteLength);
      add(mesh,{...like,name,material,vertices:mesh.source.vertices,indices:mesh.source.indices});
    }
    renderer.domElement.dataset.trackCovers=String(covers.length);
  }
  async function load() {
    data=await fetchJson<TrackIndex>(url+"/index",signal);
    if (signal.aborted) return;
    shine(data.anchor);
    for (const info of data.meshes) add(track.meshes[info.i],info);
    layCovers();
    renderer.domElement.dataset.trackMeshes=String(parts.size);
    changed();
    const vegetation=async()=>{
      if (!data!.treefx) return;
      await trees.load();
      for (const id of trees.ids) planted.set(id,trees.tree(id)!.base);
      renderer.domElement.dataset.trackTrees=String(planted.size);
      carryTrees();
      changed();
    };
    const cars=async()=>{
      if (!data!.models?.length) return;
      light=modelLight(renderer);
      models.setEnvironment(light.texture);
      const matrices=Object.fromEntries(Object.entries(data!.model_matrices ?? {}).map(([id,base])=>[id,carryPlaced(id,base).matrix]));
      await models.sync(data!.models,data!.model_assets ?? {},matrices);
      changed();
    };
    await Promise.all([vegetation(),cars(),carryWindows(true),textures.settled()]);
    renderer.domElement.dataset.trackReady="true";
  }
  void load().catch(error=>{ if (!signal.aborted) failed(String(error.message ?? error)); });

  return {sky,
    /** The meshes the camera may roam over. */
    get area() { return data?.meshes ?? []; },
    /** Where a ray first meets the ground. Each tile is made quick to hit when a ray first comes near it. */
    ground(ray:THREE.Ray):GroundHit|undefined {
      picker.ray.copy(ray);
      let nearest:GroundHit|undefined;
      for (const part of parts.values()) {
        if (!GROUND.test(part.name) || !ray.intersectsSphere(part.geometry.boundingSphere!)) continue;
        if (!part.geometry.boundsTree) speedUpRays(part);
        const hit=picker.intersectObject(part,false)[0];
        if (hit && (!nearest || hit.distance<nearest.distance)) nearest=hit;
      }
      return nearest;
    },
    follow(course:Course) {
      const moved=track.follow(course);
      if (!moved || !moved.size && covers===track.covers) return;
      layCovers();
      for (const mesh of moved) {
        const part=parts.get(mesh);
        if (!part) continue;
        (part.geometry.getAttribute("position") as THREE.InterleavedBufferAttribute).data.needsUpdate=true;
        if (part.userData.cuts!==mesh.cuts) { part.geometry.index!.needsUpdate=true; part.userData.cuts=mesh.cuts; }
        fitSphere(part.geometry,part.userData.info as MeshInfo);
        part.geometry.boundsTree?.refit();
      }
      carryTrees();
      carryModels();
      void carryWindows().catch(error=>{ if (!signal.aborted) failed(String(error.message ?? error)); });
      changed();
    },
    /** Before each picture: what is drawn from eye, and the shadows for camera at a height over the ground in metres. */
    frame(camera:THREE.Camera,eye:THREE.Vector3,height:number) {
      for (const part of parts.values()) part.visible=inRange(part,eye);
      trees.follow(eye);
      models.cull(eye,NONE,MODELS_M);
      models.flush();
      windows.follow(()=>undefined,NONE);
      shadows.draw(camera,height);
      textures.render(camera);
    },
    dispose() {
      loading.abort();
      for (const part of parts.values()) part.geometry.dispose();
      textures.clear();
      trees.dispose();
      models.dispose();
      windows.dispose();
      light?.dispose();
      sun.dispose();
    }};
}
