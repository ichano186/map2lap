import {pictureName} from "./dds";
import {STRIPS} from "../pavement";
import {kn5Pieces, kn5Size, type Kn5Track} from "./kn5Pack";
import type {Marker} from "./markers";
import type {Mesh, Paint, Part, Textures} from "./scene";

const LIMIT=65535;

/** Write the authored tangent or the planar axis for an unwrapped surface. */
export function writeTangent(out:Float32Array,at:number,nx:number,ny:number,tangent:Float32Array|undefined,i:number) {
  const n=Math.hypot(nx,ny);
  out[at]=tangent ? tangent[4*i] : n ? ny/n : 1;
  out[at+1]=tangent ? tangent[4*i+1] : n ? -nx/n : 0;
  out[at+2]=tangent ? tangent[4*i+2] : 0;
}

/** AC vertices contain position, normal, UV and an orthogonal tangent. Pure. */
function verticesOf({position,normal,uv,tangent}:Part,ids:Uint32Array) {
  const vertices=new Float32Array(ids.length*11);
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for (let j=0;j<ids.length;j++) {
    const i=ids[j], k=j*11;
    const x=position[3*i],y=position[3*i+1],z=position[3*i+2];
    minX=Math.min(minX,x); minY=Math.min(minY,y); minZ=Math.min(minZ,z);
    maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); maxZ=Math.max(maxZ,z);
    vertices[k]=x; vertices[k+1]=y; vertices[k+2]=z;
    const nx=normal[3*i],ny=normal[3*i+1],nz=normal[3*i+2];
    vertices[k+3]=nx; vertices[k+4]=ny; vertices[k+5]=nz;
    vertices[k+6]=uv[2*i]; vertices[k+7]=uv[2*i+1];
    // The projected cliff basis follows its scan. Planar maps increase U along +X.
    writeTangent(vertices,k+8,nx,ny,tangent,i);
  }
  const sphere=[(minX+maxX)/2,(minY+maxY)/2,(minZ+maxZ)/2,Math.hypot(maxX-minX,maxY-minY,maxZ-minZ)/2];
  return {vertices,sphere};
}

/** Remap each chunk independently. Triangles straddling a split reuse the exact same edge coordinates. Pure. */
export function* splitMesh(part:Part,name:string) {
  const {indices}=part, count=part.position.length/3;
  // Dense asphalt can have twice as many triangles as vertices. AC can lose wheel
  // contact on those meshes even when a ray hits. Cut the road at a full row.
  const group=name.startsWith("1ROAD_") ? 2*STRIPS : name.startsWith("1WALL_") ? 4 : 1;
  const perMesh=name.startsWith("nocol_") ? Infinity : 3*group*Math.floor(LIMIT/group);
  const local=new Uint16Array(count),source=new Uint32Array(Math.min(LIMIT,count));
  for (let first=0;first<indices.length;) {
    const stop=Math.min(indices.length,first+perMesh);
    let n=0,end=first;
    while (end<stop && n<=LIMIT-3) {
      for (let j=0;j<3;j++) {
        const i=indices[end++];
        if (!local[i]) { source[n]=i; local[i]=++n; }
      }
    }
    const ids=source.subarray(0,n), faces=new Uint16Array(end-first);
    for (let i=first;i<end;i++) faces[i-first]=local[indices[i]]-1;
    yield {...verticesOf(part,ids),indices:faces};
    for (const i of ids) local[i]=0;
    first=end;
  }
}

export const textureKey=({texture,colour}:Paint)=>texture || "solid_"+(colour ?? [1,1,1]).map(v=>Math.round(v*255)).join("_");

/** Match track/groundmaterial.classic: diffuse, RGBA mask, four detail maps and four DirectX normals. Pure. */
export function shader(paint:Paint) {
  const {layers,normalMap,cutout}=paint;
  const maps:Record<string,string>={txDiffuse:textureKey(paint)};
  const [ksAmbient,ksDiffuse,ksSpecular,ksSpecularEXP]=paint.light ?? [.41,.27,.02,10];
  const props:Record<string,number|number[]>={ksAmbient,ksDiffuse,ksSpecular,ksSpecularEXP,
    ksEmissive:0,ksAlphaRef:paint.alphaRef ?? (cutout ? .4 : 0)};
  if (paint.wet) Object.assign(props,{ksAmbient:.32,ksDiffuse:.22,ksSpecular:.42,ksSpecularEXP:64});
  if (paint.emissive) props.ksEmissive=[0,0,0,...paint.emissive];
  if (layers) {
    maps.txMask=layers.mask ?? "ground_mask";
    const channels=Array.from("RGBA"), tile=(i:number)=>layers.tiles[i] ?? layers.tiles[0];
    channels.forEach((c,i)=>{
      maps["txDetail"+c]=tile(i).texture;
      const {metres,along=metres}=tile(i), u=layers.width/metres;
      props["mult"+c]=[u,u,layers.height/along];
      props["tilingFix"+c]=props["m2lVariation"+c]=tile(i).whole ? 0 : 1;
    });
    channels.forEach((c,i)=>{ maps["txNormal"+c]=tile(i).normal ?? "flat_normal"; });
    props.magicMult=props.multTilingFix=1;
    return {name:"ksMultilayer_objsp_nm4",maps,props};
  }
  if (paint.facade && normalMap) {
    const {chip,matte,tint}=paint.facade;
    Object.assign(props,{useDetail:1,detailUVMultiplier:1,nmObjectSpace:0,isAdditive:0,fresnelMaxLevel:0,studioFacadeTint:[0,0,0,...tint]});
    return {name:"ksPerPixelMultiMap",maps:{...maps,txDiffuse:chip,txNormal:normalMap,txMaps:matte,txDetail:maps.txDiffuse},props};
  }
  if (normalMap) maps.txNormal=normalMap;
  return {name:normalMap ? "ksPerPixelNM" : cutout ? "ksPerPixelAT" : "ksPerPixel",maps,props};
}

const privateSheet=(key:string)=>key.includes("/") || /^(?:survey_(?:picture|land|detail)|street_(?:image|blocks))_\d+$/.test(key);

function sameBytes(a:Uint8Array,b:Uint8Array) {
  if (a===b) return true;
  if (a.length!==b.length) return false;
  for (let i=0;i<a.length;i++) if (a[i]!==b[i]) return false;
  return true;
}

/** Both KN5s share the export's image table. Number private sheets from that table so a
 * building never aliases an unrelated road image. CSP selectors keep public kit names. Pure. */
function sheetNames(textures:Textures) {
  const reserved=new Set(Array.from(textures.keys(),key=>key.toLowerCase()));
  const names=new Map<string,string>(),buckets=new Map<string,string[]>();
  let next=0;
  for (const [key,data] of textures) {
    if (!privateSheet(key)) continue;
    // A detail can also be the course's own image. Size and samples narrow the search
    // among equally sized terrain tiles. Only a byte match permits reusing a slot.
    const bucket=data.length+"_"+data[data.length>>>1]+"_"+data.at(-1);
    const candidates=buckets.get(bucket) ?? [];
    const same=candidates.find(other=>sameBytes(textures.get(other)!,data));
    if (same) { names.set(key,names.get(same)!); continue; }
    while (reserved.has("sheet_"+next)) next++;
    names.set(key,"sheet_"+next++);
    candidates.push(key);
    buckets.set(bucket,candidates);
  }
  return names;
}

/** Pack each model before requesting the next so temporarily combined parts can be
 * released as soon as their KN5 vertices are ready. Keep paint slots in encounter order. */
export function kn5Track(source:Iterable<Mesh>,textures:Textures,markers:Marker[]=[]):Kn5Track {
  const slots=new Map<Paint,number>(),meshes:Kn5Track["meshes"]=[];
  for (const mesh of source) {
    const exact=mesh.name==="nocol_music_sky" || mesh.name==="nocol_aquarium_water" ||
      mesh.name==="nocol_morocco_bay" || mesh.name==="nocol_morocco_bay_open" ||
      mesh.name.startsWith("KS_START_LIGHT_");
    const shadows=mesh.name.startsWith("nocol_studio_") && mesh.name!=="nocol_studio_lines";
    let number=0;
    for (const part of mesh.parts) {
      if (!slots.has(part.material)) slots.set(part.material,slots.size);
      // The short foam rim disappears far sooner than a lake seen across a valley.
      // AC measures from the sphere centre, as in track/obj_to_kn5.py.
      const flow=part.material.flow;
      for (const {vertices,indices,sphere} of splitMesh(part,mesh.name)) meshes.push({
        name:exact ? mesh.name : mesh.name+"_"+number++,vertices,indices,sphere,material:slots.get(part.material)!,active:true,shadows:shadows && !flow,visible:true,
        transparent:!!part.material.transparent,renderable:!mesh.invisible && !mesh.name.startsWith("1WALL_"),layer:0,lodIn:0,lodOut:flow ? sphere[3]+(flow.kind==="water" ? 6000 : 400) : 0});
    }
  }
  const paints=[...slots.keys()], shaders=paints.map(shader);
  const maps=[...new Set(shaders.flatMap(m=>Object.values(m.maps)))];
  const names=sheetNames(textures);
  const file=(key:string)=>pictureName(names.get(key) ?? key,textures.get(key));
  const images=new Map(maps.map(key=>[file(key),textures.get(key)!]));
  const title=(paint:Paint)=>paint.light || paint.texture && names.has(paint.texture) ? "Material" : paint.name;
  return {root:"Root",points:markers,
    textures:Array.from(images,([name,data])=>({name,data})),
    materials:paints.map((paint,i)=>({name:"studio_"+i+"_"+title(paint),shader:shaders[i].name,blend:Number(!!paint.transparent),alphaTest:!!paint.cutout,depth:0,
      props:Object.entries(shaders[i].props).map(([name,value])=>{
        const values=typeof value==="number" ? [value] : value;
        return {name,values:[...values,...Array<number>(10-values.length).fill(0)]};
      }),
      maps:Object.entries(shaders[i].maps).map(([name,key],slot)=>({name,slot,texture:file(key)}))})),
    meshes};
}

/** A small track file in one array. The byte stream is also read by the Editor. Pure. */
export function kn5(meshes:Iterable<Mesh>,textures:Textures,markers:Marker[]=[]) {
  const track=kn5Track(meshes,textures,markers), out=new Uint8Array(kn5Size(track));
  let at=0;
  for (const piece of kn5Pieces(track)) { out.set(piece as Uint8Array,at); at+=(piece as Uint8Array).length; }
  return out;
}
