import {groundImage} from "../ground/pictures";
import {packRoadPictures} from "../measured/roadPictures";
import type {Paint} from "../model";
import type {TrackSource} from "./files";
import {TILED} from "./horizon";
import type {Kn5} from "./kn5Read";
import {materialsOf,SceneBuild} from "./sceneBuild";

/** Give each used surface a Studio palette number in the order it reaches
 * the road. Tiled images already live in the project's uncropped ground pack. */
export function roadPictures(source:TrackSource,kn:Kn5,signal?:AbortSignal) {
  const scene=new SceneBuild(signal),paints:Paint[]=[],keys=new Map<number,number>();
  const ground=new Set(kn.textures.map(t=>t.name));
  const materials=kn.materials.map(m=>TILED.test(m.name) ? {...m,maps:[]} : m);
  const library=materialsOf({...kn,materials},source.files.get(source.name+".kn5")!,source,scene,"street_image_");
  function material(index:number) {
    const known=keys.get(index);
    if (known!==undefined) return known;
    const entry=kn.materials[index],key=paints.length+1;
    if (!entry || key>65535) throw new Error("The road has an invalid material number.");
    const paint={...library.paint(index),name:"Street "+key};
    if (TILED.test(entry.name) && entry.diffuse && ground.has(entry.diffuse)) paint.texture=groundImage(index);
    paints.push(paint);
    keys.set(index,key);
    return key;
  }
  async function finish() {
    if (!paints.length) return;
    await library.load();
    return packRoadPictures(paints,scene.sheets);
  }
  return {material,finish};
}
