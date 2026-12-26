import * as THREE from "three";
import {DEFAULT_CONTROLS, FLY_MAX_STEP_S, type Controls} from "./controls";
import {Navigation, type GroundHit} from "./navigation";
import {screenPoint} from "./pointer";

/** The Editor's camera in Studio's 3D view: the wheel zooms to the pointer, held it turns, the right button drags the ground and
 * W A S D fly. seen: the nearest thing on a ray, the road included. ground: the land alone, whose height the camera keeps to. */
export function studioCamera(host:HTMLElement,camera:THREE.PerspectiveCamera,
    {seen,ground,moved}:{seen:(ray:THREE.Ray)=>GroundHit|undefined; ground:(ray:THREE.Ray)=>GroundHit|undefined; moved:()=>void}) {
  const picker=new THREE.Raycaster(), ray=new THREE.Ray(), stop=new AbortController();
  // Straight down a road on stilts would lift the camera while it flies across.
  const navigation=new Navigation(camera,(origin,direction)=>(direction.y===-1 ? ground : seen)(ray.set(origin,direction)),moved);
  let last:number|undefined, extent=0;
  /** Leave the same five kilometres to draw beyond either end of every layout. Derive the limits from all road
   * samples, which are present even while the terrain and the distant scenery are still loading. */
  function area(box:THREE.Box3) {
    extent=box.getSize(new THREE.Vector3()).length();
    navigation.setArea(box.isEmpty() ? [] : [box.min,box.max].map(p=>({name:"",center:p.toArray(),radius:5000})));
    resize();
  }
  function resize() {
    // At a wheel target at one end, the other end can be a whole diagonal closer and a diagonal to one side.
    const slope=Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect);
    navigation.highest=Math.max(navigation.highest,extent*(1+1/slope));
    // Keep distant ground in front of the far plane even for an oblique view at the new zoom limit.
    camera.far=Math.max(50000,24*navigation.highest);
    camera.updateProjectionMatrix();
  }
  navigation.turnAround(host);
  navigation.grabGround(host);
  host.addEventListener("wheel",e=>{
    e.preventDefault();
    if (e.buttons) return;     // that drag goes by the camera as it was
    picker.setFromCamera(screenPoint(e,host),camera);
    navigation.zoomAt(e,seen(picker.ray),picker.ray.direction);
    moved();
  },{passive:false,signal:stop.signal});
  return {
    controls(value:Controls=DEFAULT_CONTROLS) { navigation.settings=value; },
    /** Metres above the land. */
    get height() { return navigation.height; },
    area,resize,
    adopt:(groundWhileLoading?:number)=>navigation.adopt(groundWhileLoading),
    fly(held:ReadonlySet<string>,seconds:number) {
      navigation.flying=new Set(held);
      navigation.fly(seconds);
      navigation.flying.clear();
    },
    /** One frame of a gliding zoom. moved() asks for the next one. */
    glide(now:number) {
      if (!navigation.zoomLeft) { last=undefined; return; }
      navigation.glideZoom(last===undefined ? 1/60 : Math.min(FLY_MAX_STEP_S,(now-last)/1000));
      last=now;
    },
    dispose() { stop.abort(); }};
}
