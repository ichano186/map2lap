import {getResource,packResource,unpackResource} from "../files/resources";
import type {Kit,Paint,Part} from "../model";

/** One world-space projection per surveyed tile. UV = (x,z) * scale + offset. */
export interface GroundImage {
  material:number;
  uv:[number,number,number,number];
  light?:Paint["light"];
}
export type Photo=GroundImage & {texture:string};
export const groundImage=(material:number)=>"survey_picture_"+material;
export interface GroundPictures {
  tiles:(GroundImage|null)[];
  sheets:Kit["sheets"];
  /** Destination, source and length in bytes for each compressed strip hidden beneath a road. */
  patches:Record<number,Uint32Array>;
  details:Part[];
}
interface Table {
  format:"ground";version:1;
  tiles:GroundPictures["tiles"];
  sheets:string[];
  patches:number[];
  details:{vertices:number;material:Paint}[];
}

/** Keep the original compressed images and a sparse list of replacements under the road.
 * The road itself still samples the originals after a move. */
export function packPictures({tiles,sheets,patches,details}:GroundPictures):Blob {
  const info:Table={format:"ground",version:1,tiles,sheets:Object.keys(sheets).sort(),patches:Object.keys(patches).map(Number),
    details:details.map(({position,material})=>({vertices:position.length/3,material}))};
  return packResource(info,[...info.sheets.map(name=>sheets[name]),
    ...info.patches.map(id=>new Blob([patches[id] as Uint32Array<ArrayBuffer>])),
    ...details.map(({position,normal,uv,indices})=>new Blob([position,normal,uv,indices] as BlobPart[]))]);
}

const damaged=()=>new Error("This Blueprint has damaged ground pictures.");

/** Copy whole compressed blocks at their native mip level without recompressing neighbouring colours. */
async function patched(image:Blob,changes:Blob) {
  if (!image || changes.size%12) throw damaged();
  const source=new Uint8Array(await image.arrayBuffer()),out=source.slice();
  const strips=new Uint32Array(await changes.arrayBuffer());
  for (let k=0;k<strips.length;k+=3) {
    const to=strips[k],from=strips[k+1],n=strips[k+2];
    if (to+n>source.length || from+n>source.length || !n || n>16) throw damaged();
    out.set(source.subarray(from,from+n),to);
  }
  return new Blob([out],{type:image.type});
}

async function decode(blob:Blob) {
  const {info,parts}=await unpackResource<Table>(blob);
  if (info?.format!=="ground" || info.version!==1 || !Array.isArray(info.tiles) || !Array.isArray(info.sheets) ||
      !Array.isArray(info.patches) || !Array.isArray(info.details) ||
      parts.length!==info.sheets.length+info.patches.length+info.details.length) throw damaged();
  const sheets:Kit["sheets"]={};
  let at=0;
  for (const key of info.sheets) {
    if (!/^survey_(?:picture|detail)_\d+$/.test(key) || sheets[key]) throw damaged();
    sheets[key]=parts[at++];
  }
  const edited=new Map<number,string>();
  for (const value of info.patches) {
    if (!Number.isSafeInteger(value) || edited.has(value)) throw damaged();
    const key="survey_land_"+value;
    sheets[key]=await patched(sheets[groundImage(value)],parts[at++]);
    edited.set(value,key);
  }
  const tiles=info.tiles.map((view):Photo|null=>{
    if (view===null) return null;
    const texture=edited.get(view.material) ?? groundImage(view.material);
    if (!Number.isSafeInteger(view.material) || !sheets[texture] || !Array.isArray(view.uv) ||
        view.uv.length!==4 || !view.uv.every(Number.isFinite)) throw damaged();
    return {...view,texture};
  });
  const details:Part[]=[];
  for (const {vertices:n,material} of info.details) {
    const buf=await parts[at++].arrayBuffer();
    if (!Number.isSafeInteger(n) || n<=0 || buf.byteLength<=32*n || (buf.byteLength-32*n)%12 ||
        !material || material.texture && !Object.hasOwn(sheets,material.texture)) throw damaged();
    const position=new Float32Array(buf,0,3*n),normal=new Float32Array(buf,12*n,3*n);
    const uv=new Float32Array(buf,24*n,2*n),indices=new Uint32Array(buf,32*n);
    if (indices.some(i=>i>=n) || position.some(v=>!Number.isFinite(v))) throw damaged();
    details.push({position,normal,uv,indices,material});
  }
  return {tiles,details,sheets};
}

type Pictures=Awaited<ReturnType<typeof decode>>;
const attached=new WeakMap<Kit,{id:string;pictures:Pictures}>();

/** Share one immutable set of images and road details across design and brush changes in a worker. */
export async function attachPictures(kit:Kit,id?:string,read=getResource) {
  const old=attached.get(kit);
  if (old?.id===id) return;
  const pictures=id && await decode(await read(id));
  if (old) for (const key of Object.keys(old.pictures.sheets)) delete kit.sheets[key];
  if (!id || !pictures) { attached.delete(kit); return; }
  Object.assign(kit.sheets,pictures.sheets);
  attached.set(kit,{id,pictures});
}

export function pictureSet(kit:Kit,id?:string) {
  if (!id) return;
  const set=attached.get(kit);
  if (set?.id!==id) throw new Error("Open the Blueprint ZIP to restore its ground pictures.");
  return set.pictures;
}
