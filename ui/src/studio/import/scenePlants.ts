import {unzipSync} from "fflate";
import type {Part} from "../model";
import {readText,type TrackFile,type TrackSource} from "./files";
import type {SceneBuild} from "./sceneBuild";

const invalid=()=>new Error("The track has an incomplete tree model.");
const decoder=new TextDecoder();
const folder="extension/trees/";
const field=(ini:string,name:string)=>new RegExp("^"+name+"\\s*=\\s*([^;\\r\\n]+)","mi").exec(ini)?.[1].trim();

/** A TreeFX model is an archive with a normalised 44-byte mesh per level of detail.
 * Keep the finest authored geometry, as the Studio kit does. See scenery/treefx.read_mesh. */
async function treeParts(scene:SceneBuild,file:TrackFile|undefined,key:string) {
  if (!file) throw invalid();
  // A single plant has only its meshes and atlases. Reject enormous advertised ZIP entries
  // before allocating them, even on a damaged tree file.
  const limit=64*1024**2;
  let left=limit;
  if (file.size>limit) throw invalid();
  const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    if ((left-=entry.originalSize)<0) throw invalid();
    return true;
  }});
  const ini=decoder.decode(files["tree.ini"]);
  const h=Number(field(ini,"HEIGHT")), w=Number(field(ini,"WIDTH"))/2;
  const bytes=files[field(ini,"MODEL") ?? ""];
  if (!bytes || !(w>0 && h>0 && Number.isFinite(w+h))) throw invalid();
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let at=5;
  function int() { const n=view.getInt32(at,true); at+=4; return n; }
  const names:string[]=[];
  for (let i=int();i>0;i--) {
    int(); // checksum
    const n=int();
    if (n<0 || at+n>bytes.length) throw invalid();
    names.push(decoder.decode(bytes.subarray(at,at+n)));
    at+=n;
  }
  const texture=(i:number)=>{
    const name=names[i];
    if (!name) return;
    if (!Object.hasOwn(files,name)) throw invalid();
    const id=key+"-"+i;
    scene.sheets[id] ??= new Blob([files[name] as Uint8Array<ArrayBuffer>],{type:"image/png"});
    return id;
  };
  const parts:Part[]=[];
  while (at<bytes.length) {
    const diffuse=int(),normalMap=int();
    if (diffuse<0) {
      if (normalMap<0 || at+normalMap>bytes.length) throw invalid();
      at+=normalMap;
      continue;
    }
    const count=int();
    if (count<0 || count%3 || at+2*count>bytes.length) throw invalid();
    const indices=new Uint32Array(count);
    for (let k=0;k<count;k++,at+=2) indices[k]=view.getUint16(at,true);
    const n=int();
    if (n<0 || n>65536 || at+n*44>bytes.length || indices.some(i=>i>=n)) throw invalid();
    const position=new Float32Array(3*n),normal=new Float32Array(3*n),uv=new Float32Array(2*n);
    for (let k=0;k<n;k++,at+=44) {
      for (let c=0;c<3;c++) {
        position[3*k+c]=view.getFloat32(at+4*c,true)*(c===1 ? h : w);
        normal[3*k+c]=view.getFloat32(at+12+4*c,true);
      }
      uv[2*k]=view.getFloat32(at+24,true);uv[2*k+1]=view.getFloat32(at+28,true);
    }
    if (count) parts.push({position,normal,uv,indices,material:{name:"Foliage",texture:texture(diffuse),normalMap:texture(normalMap),
      cutout:true,alphaRef:.5,foliage:true}});
  }
  if (!parts.length) throw invalid();
  return parts;
}

/** TreeFX applies width equally to both horizontal axes. A width variant stays the same shape
 * when Studio later rotates, copies or uniformly resizes it. */
function variant(parts:Part[],width:number):Part[] {
  return width===1 ? parts : parts.map(p=>({...p,position:p.position.map((v,i)=>i%3===1 ? v : v*width)}));
}

const planted=/^tree: ([a-z0-9_]+)\.bin; pos=([-\d.]+), ([-\d.]+), ([-\d.]+); angle=([-\d.]+); size=([-\d.]+); width=([-\d.]+)/gm;
export async function buildPlants(scene:SceneBuild,{files}:TrackSource) {
  const text=await readText(files.get(folder+"trees.txt"));
  const plants=new Map<string,{parts:Part[];widths:Map<number,number>}>();
  for (const [,name,x,y,z,angle,size,wide] of text.matchAll(planted)) {
    let plant=plants.get(name);
    if (!plant) {
      scene.signal?.throwIfAborted();
      plant={parts:await treeParts(scene,files.get(folder+name+".bin"),"plant-"+plants.size),widths:new Map()};
      plants.set(name,plant);
    }
    const width=Number(wide);
    let key=plant.widths.get(width);
    if (key===undefined) {
      const title=name[0].toUpperCase()+name.slice(1).replaceAll("_"," ");
      const tree=/^[a-z_]+$/.test(name) ? {name:"forest_"+name,width} : undefined;
      key=scene.model({name:title,layer:"vegetation",tree,variant:name,parts:variant(plant.parts,width)});
      plant.widths.set(width,key);
    }
    scene.place(key,+x,+y,+z,+angle*Math.PI/180,+size,0,0,width);
  }
}
