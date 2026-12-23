import {treeMatrix,type TreeFxModel} from "../../editor/scene/treeFx";
import {FLOATS} from "./cutting";
import type {Kn5Track,PackedMaterial,PackedMesh} from "../export/kn5Pack";
import type {Mesh,Paint,Part} from "../model";
import {convertKn5} from "./convert";
import type {TrackFile} from "./files";
import {readKn5} from "./kn5Read";
import {placedRows,placedTrees} from "./places";

/** A picture of a track, how it is used, and its place in the scene. normal: its green channel points the other way in Blender. */
export interface Sheet {data:TrackFile|Uint8Array; alpha:boolean; normal:boolean}
export interface BlenderParts {meshes:Mesh[]; sheets:Map<string,Sheet>}
/** Where the tree models of a track come from: their shape and the pictures of it. */
export interface TreeSource {model(name:string):Promise<TreeFxModel>; picture(model:string,file:string):Promise<Uint8Array>}

/** The part of a KN5 mesh that glTF wants in lists of its own, or null when nothing of it is left. Pure. */
function partOf({vertices:v,indices}:PackedMesh,material:Paint):Part|null {
  const n=v.length/FLOATS, position=new Float32Array(3*n), normal=new Float32Array(3*n), uv=new Float32Array(2*n), faces:number[]=[];
  // Whatever an edit took away stays in the file as an empty triangle.
  for (let k=0;k<indices.length;k+=3) if (indices[k]!==indices[k+1] && indices[k+1]!==indices[k+2] && indices[k]!==indices[k+2]) faces.push(indices[k],indices[k+1],indices[k+2]);
  if (!faces.length) return null;
  for (let i=0;i<n;i++) {
    const at=i*FLOATS;
    position.set(v.subarray(at,at+3),3*i);
    normal.set(v.subarray(at+3,at+6),3*i);
    uv.set(v.subarray(at+6,at+8),2*i);
  }
  return {position,normal,uv,indices:Uint32Array.from(faces),material};
}

/** Reads the meshes of KN5 files with the pictures they show. Two files can each have a picture of the same name. */
function reader(sheets:BlenderParts["sheets"]) {
  return ({materials,textures,meshes}:Kn5Track,file:string)=>{
    const data=new Map(textures.map(t=>[t.name,t.data]));
    const sheet=(name:string|undefined,alpha:boolean,normal:boolean)=>{
      if (!name || !data.has(name)) return undefined;
      const key=file+name+(normal ? " normal" : ""), had=sheets.get(key);
      sheets.set(key,{data:data.get(name)!,alpha:alpha || !!had?.alpha,normal});
      return key;
    };
    const paints=materials.map(({name,shader,blend,alphaTest,maps}:PackedMaterial):Paint=>{
      const map=(slot:string)=>maps.find(m=>m.name===slot)?.texture, cutout=alphaTest, transparent=blend>0;
      const texture=sheet(map("txDiffuse"),cutout || transparent,false);
      return {name,texture,colour:texture ? undefined : [1,1,1,1],cutout,transparent,normalMap:/NM/.test(shader) ? sheet(map("txNormal"),false,true) : undefined};
    });
    // Invisible walls belong to the game, and what shows only from afar would lie inside the near one.
    return meshes.filter(m=>m.visible && m.renderable && m.active && !(m.lodIn>0)).flatMap(m=>{
      const part=partOf(m,paints[m.material]);
      return part ? [{name:m.name,part}] : [];
    });
  };
}

/** Everything of a track that stands on its land in one scene. kn5: its converted file. text: the edited content of its lists, by path. The
 * placement scripts name the library they load and what its meshes are called. */
export async function blenderParts(kn5:Kn5Track,files:ReadonlyMap<string,TrackFile>,text:ReadonlyMap<string,string>,trees:TreeSource):Promise<BlenderParts> {
  const sheets:BlenderParts["sheets"]=new Map(), read=reader(sheets);
  const meshes:Mesh[]=read(kn5,"").map(({name,part})=>({name,parts:[part]}));
  for (const [path,script] of text) {
    const rows=placedRows(script), library=/'([\w/]+\.kn5)'/.exec(script)?.[1], prefix=/'(nocol_\w+?_)'\s*\.\.\s*v\[1\]/.exec(script)?.[1];
    const file=library && files.get("extension/"+library);
    if (!rows.length || !file || !prefix) continue;
    const models=new Map<string,Part[]>(), places=new Map<string,number[]>();
    for (const {name,part} of read(convertKn5(await readKn5(file),file),library+" ")) {
      const id=name.startsWith(prefix) ? /^\d+(?=_|$)/.exec(name.slice(prefix.length))?.[0] : undefined;
      // The caps of snow on parked cars belong to the winter.
      if (id && !name.includes("_snow")) models.set(id,[...models.get(id) ?? [],part]);
    }
    for (const [id,...v] of rows) {
      const list=places.get(String(id)) ?? [];
      places.set(String(id),list);
      list.push(v[0],v[1],v[2],0,v[3],v[4],v[5],0,v[6],v[7],v[8],0,v[9],v[10],v[11],1);
    }
    const label=/map2lap_(\w+)\.lua$/.exec(path)?.[1] ?? "model";
    for (const [id,matrices] of places) if (models.has(id)) meshes.push({name:label+" "+id,parts:models.get(id)!,matrices:Float32Array.from(matrices)});
  }
  const planted=new Map<string,number[]>();
  for (const {model,x,y,z,angle,size,width} of placedTrees(text.get("extension/trees/trees.txt") ?? "")) {
    const list=planted.get(model) ?? [];
    planted.set(model,list);
    list.push(...treeMatrix(x,y,z,angle,size,width).elements);
  }
  for (const [name,matrices] of planted) {
    const {lods}=await trees.model(name), parts:Part[]=[];
    for (const {diffuse,indices,pos,normals,uv} of lods[0].parts) {
      const key=diffuse ? "tree "+name+" "+diffuse : undefined;
      if (key && !sheets.has(key)) sheets.set(key,{data:await trees.picture(name,diffuse!),alpha:true,normal:false});
      parts.push({position:Float32Array.from(pos),normal:Float32Array.from(normals),uv:Float32Array.from(uv),indices:Uint32Array.from(indices),
        material:{name:name+" "+(diffuse ?? "bark"),texture:key,colour:key ? undefined : [.3,.4,.2,1],cutout:true}});
    }
    meshes.push({name:"tree "+name,parts,matrices:Float32Array.from(matrices)});
  }
  return {meshes,sheets};
}
