import {STRIPS} from "../pavement";
import type {Marker} from "./markers";
import type {Mesh, Paint, Part, Textures} from "./scene";

const LIMIT=65535;
const utf8=new TextEncoder();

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
    const n=Math.hypot(nx,ny);
    vertices[k+8]=tangent ? tangent[4*i] : n ? ny/n : 1;
    vertices[k+9]=tangent ? tangent[4*i+1] : n ? -nx/n : 0;
    vertices[k+10]=tangent ? tangent[4*i+2] : 0;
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
  const props:Record<string,number|number[]>={ksAmbient:.41,ksDiffuse:.27,ksSpecular:.02,ksSpecularEXP:10,
    ksEmissive:0,ksAlphaRef:cutout ? .4 : 0};
  if (paint.wet) Object.assign(props,{ksAmbient:.32,ksDiffuse:.22,ksSpecular:.42,ksSpecularEXP:64});
  if (paint.emissive) props.ksEmissive=[0,0,0,...paint.emissive];
  if (layers) {
    maps.txMask="ground_mask";
    const channels=Array.from("RGBA"), tile=(i:number)=>layers.tiles[i] ?? layers.tiles[0];
    channels.forEach((c,i)=>{
      maps["txDetail"+c]=tile(i).texture;
      const {metres}=tile(i), u=layers.width/metres;
      props["mult"+c]=[u,u,layers.height/metres];
      props["tilingFix"+c]=props["m2lVariation"+c]=1;
    });
    channels.forEach((c,i)=>{ maps["txNormal"+c]=tile(i).normal ?? "flat_normal"; });
    props.magicMult=props.multTilingFix=1;
    return {name:"ksMultilayer_objsp_nm4",maps,props};
  }
  if (normalMap) maps.txNormal=normalMap;
  return {name:normalMap ? "ksPerPixelNM" : cutout ? "ksPerPixelAT" : "ksPerPixel",maps,props};
}

/** Little-endian static mesh subset of track/kn5.py. The byte stream is also read by the Editor. Pure. */
export function kn5(meshes:Mesh[],textures:Textures,markers:Marker[]=[]) {
  const pieces:Uint8Array[]=[];
  const raw=(a:Uint8Array|Uint16Array|Int32Array|Float32Array)=>pieces.push(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));
  const int=(...v:number[])=>raw(Int32Array.from(v));
  const float=(...v:number[])=>raw(Float32Array.from(v));
  const flags=(...v:number[])=>raw(Uint8Array.from(v));
  function string(value:string) {
    const bytes=utf8.encode(value);
    int(bytes.length);
    raw(bytes);
  }
  function base(name:string,children:number,matrix:number[]) {
    int(1); string(name); int(children); flags(1); float(...matrix);
  }
  const paints=[...new Set(meshes.flatMap(m=>m.parts.map(p=>p.material)))];
  const materials=paints.map(shader);
  const maps=[...new Set(materials.flatMap(m=>Object.values(m.maps)))];
  raw(utf8.encode("sc6969"));
  int(6,0,maps.length);
  for (const key of maps) {
    const bytes=textures.get(key)!;
    int(1); string("studio_"+key+".png"); int(bytes.length); raw(bytes);
  }
  int(paints.length);
  paints.forEach((paint,i)=>{
    const material=materials[i];
    string("studio_"+i+"_"+paint.name);
    string(material.name);
    flags(Number(!!paint.transparent),Number(!!paint.cutout)); int(0);
    int(Object.keys(material.props).length);
    for (const [name,value] of Object.entries(material.props)) {
      string(name);
      if (typeof value==="number") float(value,0,0,0,0,0,0,0,0,0);
      else float(...value,...Array(10-value.length).fill(0));
    }
    int(Object.keys(material.maps).length);
    Object.entries(material.maps).forEach(([name,key],slot)=>{
      string(name); int(slot); string("studio_"+key+".png");
    });
  });
  const children=Int32Array.of(markers.length);
  int(1); string("Root"); raw(children); flags(1); float(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1);
  for (const {name,matrix} of markers) base(name,0,matrix);
  for (const mesh of meshes) {
    let number=0;
    const renderable=!mesh.name.startsWith("1WALL_");
    for (const part of mesh.parts) {
      const material=paints.indexOf(part.material);
      for (const {vertices,indices,sphere} of splitMesh(part,mesh.name)) {
        children[0]++;
        const exact=mesh.name==="nocol_music_sky" || mesh.name==="nocol_aquarium_water" ||
          mesh.name==="nocol_morocco_bay" || mesh.name==="nocol_morocco_bay_open" ||
          mesh.name.startsWith("KS_START_LIGHT_");
        int(2); string(exact ? mesh.name : mesh.name+"_"+number++); int(0);
        const shadow=mesh.name.startsWith("nocol_studio_") && mesh.name!=="nocol_studio_lines";
        flags(1,Number(shadow),1,Number(!!part.material.transparent));
        int(vertices.length/11); raw(vertices);
        int(indices.length); raw(indices);
        int(material,0); float(0,0,...sphere); flags(Number(renderable));
      }
    }
  }
  const out=new Uint8Array(pieces.reduce((n,p)=>n+p.byteLength,0));
  let offset=0;
  for (const p of pieces) { out.set(p,offset); offset+=p.byteLength; }
  return out;
}
