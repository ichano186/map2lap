import type {Kn5Track} from "../export/kn5Pack";
import type {TrackFile} from "./files";
import {STRIDE,type Kn5} from "./kn5Read";

/** Take an installed track apart into the parts that every Studio track is written from. Its pictures stay in file until then. Pure. */
export function convertKn5({root,textures,materials,meshes,points,body,bodyAt}:Kn5,file:TrackFile):Kn5Track {
  return {root,materials,points:points.map(({name,matrix})=>({name,matrix})),
    textures:textures.map(({name,at,size})=>({name,data:file.slice(at,at+size)})),
    // Vertices lie at any byte of the file, but an array of floats has to begin at a multiple of four.
    meshes:meshes.map(({at,vertices,indexAt,indices,name,material,sphere,active,shadows,visible,transparent,renderable,layer,lodIn,lodOut})=>({
      name,material,sphere,active,shadows,visible,transparent,renderable,layer,lodIn,lodOut,
      vertices:new Float32Array(body.slice(at-bodyAt,at-bodyAt+vertices*STRIDE)),
      indices:new Uint16Array(body.slice(indexAt-bodyAt,indexAt-bodyAt+indices*2))}))};
}
