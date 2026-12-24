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
import {lightAt, MOON_COLOUR, moonDirection, sunDirection, sunHeight, trackPlace} from "./sun";
import {SunShadows, sunLight, takeShadows} from "./sunShadows";
import {paintShop} from "../../studio/import/paints";
import {paintsOf} from "../../studio/import/shells";
import {studioMaterials} from "./studioMaterials";
import {proceed,type Slices} from "../../studio/import/slices";
import type {Floor,Surroundings} from "../../studio/import/surroundings";
import type {ObjectRow} from "../../studio/objects/objects";
import {studioShells} from "./studioShells";
import {makeTexture} from "./texture";
import {TrackTextures} from "./trackTextures";
import {TreeFxDraw, type TreeFxModel, type TreeFxTrees} from "./treeFx";

const HOUR=10, NIGHT=22;    // the hour the Editor opens a track at, and one long after dusk
const NIGHT_LIGHT=.35;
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
  let dark=false;
  function shine(anchor:TrackIndex["anchor"]) {
    const place=trackPlace(anchor), hour=dark ? NIGHT : HOUR, day=lightAt(sunHeight(place,hour));
    sky.set(day.sky);
    ambient.color.set(day.ambientColour); ambient.intensity=day.ambient;
    // The one light is the moon after dark, as bright as over a drawn track, so that the road stays in sight.
    if (dark) ambient.intensity=NIGHT_LIGHT;
    sun.color.set(dark ? MOON_COLOUR : day.sunColour); sun.intensity=dark ? NIGHT_LIGHT : day.sun;
    sun.position.fromArray((dark ? moonDirection : sunDirection)(place,hour));
  }
  shine(null);

  const picker=new THREE.Raycaster();
  picker.firstHitOnly=true;
  const out=[0,0,0];
  /** A place on the edited track. at: where its shift is read, a building's anchor for what hangs on one. */
  const carried=([x,y,z]:number[],at=[x,z])=>track.at(at[0],y,at[1],out) ? [x+out[0],y+out[1],z+out[2]] : [x,y,z];
  /** The trees as the build planted them, and where each one stands now. Null where road was built. */
  const seeds=new Map<string,TreeFxTree>(), planted=new Map<string,number[]|null>(), standing=new Map<string,number[]>();
  const same=(a:number[]|null,b:number[]|null)=>a===b || !!a && !!b && a[0]===b[0] && a[1]===b[1] && a[2]===b[2];

  function carryTrees() {
    const moved:Record<string,TreeFxTree>={}, gone:string[]=[];
    for (const [id,was] of planted) {
      const tree=seeds.get(id)!, {base}=tree, pos=track.gone(base[0],base[2]) ? null : carried(base);
      if (same(pos,was)) continue;
      planted.set(id,pos);
      if (pos) moved[id]={...tree,pos}; else gone.push(id);
    }
    if (Object.keys(moved).length || gone.length) void trees.apply({trees:moved,gone}).then(changed,error=>failed(String(error.message ?? error)));
  }
  /** The matrices that moved, each at its new place. */
  function carryPlaced(key:string,matrix:number[]) {
    const [x,y,z]=matrix.slice(12,15), pos=carried([x,y,z],track.anchorOf(x,z)), was=standing.get(key);
    standing.set(key,pos);
    return {moved:!!was && !same(pos,was),matrix:[...matrix.slice(0,12),...pos,1]};
  }
  /** Parked cars that made room for road, as the view names what it leaves out. */
  let towed:ReadonlySet<string>=NONE;
  function carryModels(first=false) {
    const moved:Record<string,number[]>={}, away=new Set<string>();
    for (const [id,base] of Object.entries(data?.model_matrices ?? {})) {
      if (track.gone(base[12],base[14],track.anchorOf(base[12],base[14]))) away.add(id+"#0");
      const next=carryPlaced(id,base);
      if (first || next.moved) moved[id]=next.matrix;
    }
    towed=away;
    models.transforms(moved);
  }
  const shut=new Set<string>();
  async function carryWindows(first=false) {
    let moved=first;
    const entries=Object.fromEntries(Object.entries(data?.house_windows ?? {}).map(([id,row]):[string,HouseWindowsEntry]=>
      [id,{...row,matrices:row.matrices.map((base,i)=>{
        const next=carryPlaced(id+"/"+i,base), off=track.gone(base[12],base[14],track.anchorOf(base[12],base[14])), key=id+"/"+i;
        moved||=next.moved || off!==shut.has(key);
        if (off) shut.add(key); else shut.delete(key);
        // A window of a house that is gone shrinks to a point.
        return off ? next.matrix.map((v,k)=>k<12 ? 0 : v) : next.matrix;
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
  const shop=paintShop(), paints=studioMaterials(), built=studioShells(paints), drawn=new Set<string>();
  scene.add(built.group);
  let shells=track.shells;
  /** What Studio builds along the edited road, with its own materials. New ones show as soon as their pictures are there. */
  async function layShells() {
    if (shells===track.shells) return;
    shells=track.shells;
    const wanted=paintsOf(shells), keys=(p:typeof wanted[number])=>[p.texture,p.normalMap].filter(key=>key!==undefined);
    const missing=wanted.filter(p=>keys(p).some(key=>!drawn.has(key)));
    if (missing.length) {
      const now=shells, scans=await shop.scans(missing);
      if (signal.aborted) { for (const scan of Object.values(scans)) scan.close(); return; }
      for (const key of Object.keys(scans)) if (drawn.has(key)) { scans[key].close(); delete scans[key]; } else drawn.add(key);
      paints.load(scans);
      if (now!==shells) { shells=now; return layShells(); }
    }
    built.update([...shells]);
    for (const part of built.group.children) takeShadows(part as THREE.Mesh);
    renderer.domElement.dataset.trackShells=String(shells.length);
    changed();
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
      for (const id of trees.ids) { const tree=trees.tree(id)!; seeds.set(id,tree); planted.set(id,tree.base); }
      renderer.domElement.dataset.trackTrees=String(planted.size);
      carryTrees();
      changed();
    };
    const cars=async()=>{
      if (!data!.models?.length) return;
      light=modelLight(renderer);
      models.setEnvironment(light.texture);
      await models.sync(data!.models,data!.model_assets ?? {},data!.model_matrices ?? {});
      if (signal.aborted) return;
      // The road can already be in place, or change again while the models load.
      carryModels(true);
      changed();
    };
    await Promise.all([vegetation(),cars(),carryWindows(true),textures.settled()]);
    renderer.domElement.dataset.trackReady="true";
  }
  void load().catch(error=>{ if (!signal.aborted) failed(String(error.message ?? error)); });

  /** Milliseconds of work between two pictures. */
  const SLICE_MS=8;
  let work:Slices<unknown>|null=null, waiting:{course:Course; then:()=>void}|null=null, pause:number|undefined;
  /** What a design asks about the land. Its answer waits for the last edit. */
  let asked:{width:number; then:(land:Surroundings)=>void}|null=null;
  /** What the author's objects ask about it, in the same way. */
  let below:{rows:readonly ObjectRow[]; then:(land:Floor)=>void}|null=null;
  /** And the group brush. */
  let brushing:{rows:readonly ObjectRow[]; then:(land:Surroundings)=>void}|null=null;
  /** Do some work in slices, then the next that waits. */
  function run<T>(slices:Slices<T>,then:(value:T)=>void) {
    work=slices;
    const go=()=>{
      try {
        const done=proceed(slices,SLICE_MS);
        if (!done) { pause=window.setTimeout(go); return; }
        then(done.value);
      } catch (error) { failed(String((error as Error).message ?? error)); }
      work=null;
      begin();
    };
    go();
  }
  /** Bring the land to the latest edit, in slices, so that the hand never waits for it. Edits that come meanwhile wait, and only the last one counts. */
  function begin() {
    if (waiting) {
      const {course,then}=waiting;
      waiting=null;
      run(track.following(course),moved=>{
        // An export brought the track to its road in between, so nobody told what changed.
        if (!moved && track.owns(course.plan)) { track.follow(course); moved=new Set(track.meshes.filter(m=>m.bound)); }
        show(moved);
        then();
      });
    } else if (asked) {
      const {width,then}=asked;
      asked=null;
      run(track.surveying(width),then);
    } else if (below) {
      const {rows,then}=below;
      below=null;
      run(track.flooring(rows),then);
    } else if (brushing) {
      const {rows,then}=brushing;
      brushing=null;
      run(track.brushing(rows),then);
    }
  }
  function show(moved:Set<ImportedMesh>|null) {
    void layShells().catch(error=>{ if (!signal.aborted) failed(String(error.message ?? error)); });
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
  }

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
    night(value:boolean) { dark=value; shine(data?.anchor ?? null); },
    follow(course:Course,then:()=>void) {
      waiting={course,then};
      if (!work) begin();
    },
    survey(width:number,then:(land:Surroundings)=>void) {
      asked={width,then};
      if (!work) begin();
    },
    /** The land below the author's objects, after the last edit. */
    floor(rows:readonly ObjectRow[],then:(land:Floor)=>void) {
      below={rows,then};
      if (!work) begin();
    },
    brush(rows:readonly ObjectRow[],then:(land:Surroundings)=>void) {
      brushing={rows,then};
      if (!work) begin();
    },
    /** Before each picture: what is drawn from eye, and the shadows for camera at a height over the ground in metres. */
    frame(camera:THREE.Camera,eye:THREE.Vector3,height:number) {
      for (const part of parts.values()) part.visible=inRange(part,eye);
      trees.follow(eye);
      models.cull(eye,towed,MODELS_M);
      models.flush();
      windows.follow(()=>undefined,NONE);
      shadows.draw(camera,height);
      textures.render(camera);
    },
    dispose() {
      loading.abort();
      if (pause!==undefined) window.clearTimeout(pause);
      for (const part of parts.values()) part.geometry.dispose();
      textures.clear();
      built.clear();
      paints.reset();
      shop.close();
      trees.dispose();
      models.dispose();
      windows.dispose();
      light?.dispose();
      sun.dispose();
    }};
}
