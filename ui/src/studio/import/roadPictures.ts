import {groundImage,type GroundPictures} from "../ground/pictures";
import type {Layout} from "../layout";
import {packRoadPictures,type StreetPaint} from "../measured/roadPictures";
import type {TrackSource} from "./files";
import {TILED} from "./horizon";
import type {Kn5} from "./kn5Read";
import {materialsOf,SceneBuild} from "./sceneBuild";
import {splitPictures} from "./roadPixels";

/** Give each used surface a Studio palette number in the order it reaches
 * the road. Tiled images already live in the project's uncropped ground pack. */
export function roadPictures(source:TrackSource,kn:Kn5,signal?:AbortSignal) {
  const scene=new SceneBuild(signal),paints:StreetPaint[]=[],keys=new Map<number,number>();
  const ground=new Set(kn.textures.map(t=>t.name));
  const materials=kn.materials.map(m=>TILED.test(m.name) ? {...m,maps:[]} : m);
  const library=materialsOf({...kn,materials},source.files.get(source.name+".kn5")!,source,scene,"street_image_");
  function material(index:number,marking=false) {
    const id=2*index+Number(marking),known=keys.get(id);
    if (known!==undefined) return known;
    const entry=kn.materials[index],key=paints.length+1;
    if (!entry || key>65535) throw new Error("The road has an invalid material number.");
    const paint:StreetPaint={...library.paint(index),name:"Street "+key};
    if (marking) paint.marking=true;
    if (TILED.test(entry.name) && entry.diffuse && ground.has(entry.diffuse)) paint.texture=groundImage(index);
    paints.push(paint);
    keys.set(id,key);
    return key;
  }
  async function finish(pavement?:Blob) {
    if (!paints.length && !pavement) return;
    await library.load();
    return packRoadPictures(paints,scene.sheets,pavement);
  }
  async function packs(plan:Layout,ground?:GroundPictures) {
    const {photos,pavement}=await splitPictures(plan,paints,ground,signal);
    return {photos,skin:await finish(pavement)};
  }
  return {material,finish,packs};
}
