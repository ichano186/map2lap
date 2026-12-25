import {effect,lampPlaces,motionAt,type Effect,type Light,type Motion} from "../designEffects";
import type {Mesh, Paint, Part, Scene, Textures} from "./scene";

/** Float bounds for a glTF POSITION accessor. Pure. */
function bounds(position:Float32Array) {
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  for (let k=0;k<position.length;k+=3) {
    for (let j=0;j<3;j++) {
      min[j]=Math.min(min[j],position[k+j]);
      max[j]=Math.max(max[j],position[k+j]);
    }
  }
  return {min,max};
}

/** GLB keeps the shared model inside its socket. Only the child has animated TRS channels,
 * so Blender preserves the authored scale and the rest position remains editable. */
function effects(nodes:object[],accessors:object[],view:(v:Float32Array)=>number) {
  const samplers:object[]=[],channels:object[]=[],lights:object[]=[];
  const clips=new Map<string,number[]>(),bulbs=new Map<string,number>();
  function track(data:Float32Array,n:number) {
    return accessors.push({bufferView:view(data),componentType:5126,count:data.length/n,
      type:n===1 ? "SCALAR" : "VEC"+n,...(n===1 ? {min:[0],max:[24]} : {})})-1;
  }
  function clip(m:Motion) {
    const key=String(m);
    if (!clips.has(key)) {
      // Eight keys per turn keep quaternion interpolation on the short arc. For off-centre
      // shafts, 96 keep the 0.95 m crank's linearly interpolated chord within 1 mm of the pin.
      const [,period,turns,,,,pivotA,pivotB,linkage]=m;
      const samples=linkage || pivotA || pivotB ? 96 : 8;
      const steps=Math.max(96,Math.ceil(24/period*(linkage ? 1 : Math.abs(turns))*samples));
      const times=Float32Array.from({length:steps+1},(_,i)=>24*i/steps);
      const positions=new Float32Array(3*times.length),rotations=new Float32Array(4*times.length);
      times.forEach((time,i)=>{
        const {position,rotation}=motionAt(m,time);
        positions.set(position,3*i);
        rotations.set(rotation,4*i);
      });
      const input=track(times,1);
      const add=(output:number)=>samplers.push({input,output,interpolation:"LINEAR"})-1;
      clips.set(key,[add(track(positions,3)),add(track(rotations,4))]);
    }
    return clips.get(key)!;
  }
  function bulb(l:Light) {
    const key=String(l);
    if (!bulbs.has(key)) {
      const [,r,g,b,range]=l,peak=Math.max(r,g,b);
      const id=lights.push({type:"spot",color:[r/peak,g/peak,b/peak],intensity:peak*380,range,
        spot:{innerConeAngle:.42,outerConeAngle:1.26}})-1;
      bulbs.set(key,id);
    }
    return bulbs.get(key)!;
  }
  function add(name:string,mesh:number,matrix:number[],fx?:Effect) {
    const children:number[]=[];
    const parent=nodes.push({name,mesh:fx?.motion ? undefined : mesh,matrix,children:fx ? children : undefined})-1;
    if (fx?.motion) {
      const node=nodes.push({name:name+" motion",mesh})-1;
      children.push(node);
      const [translation,rotation]=clip(fx.motion);
      channels.push({sampler:translation,target:{node,path:"translation"}},{sampler:rotation,target:{node,path:"rotation"}});
    }
    if (fx?.light) for (const translation of lampPlaces(fx)) {
      children.push(nodes.push({name:name+" light",translation,
        rotation:[-Math.SQRT1_2,0,0,Math.SQRT1_2],extensions:{KHR_lights_punctual:{light:bulb(fx.light)}}})-1);
    }
    return parent;
  }
  function data() {
    return {animations:channels.length ? [{name:"Fast Design",channels,samplers}] : undefined,
      extensionsUsed:lights.length ? ["KHR_lights_punctual"] : undefined,
      extensions:lights.length ? {KHR_lights_punctual:{lights}} : undefined};
  }
  return {add,data};
}

const padding=(size:number)=>(4-size%4)%4;

/** glTF multiplies vertex colours in linear light. The terrain palettes use display RGB. Pure. */
function linear(tint:Uint8Array) {
  const lut=Float32Array.from({length:256},(_,i)=>i<=10 ? i/(255*12.92) : ((i/255+.055)/1.055)**2.4);
  const rgb=new Float32Array(tint.length/4*3);
  for (let i=0,k=0;i<tint.length;i+=4) for (let j=0;j<3;j++) rgb[k++]=lut[tint[i+j]];
  return rgb;
}

/** Self-contained glTF 2.0. Standard mesh references keep Blender objects individually editable. Pure. */
export function glb(scene:{plan:Pick<Scene["plan"],"name">; meshes:Mesh[]},textures:Textures) {
  const chunks:BlobPart[]=[], bufferViews:object[]=[], accessors:object[]=[], nodes:object[]=[];
  let size=0;
  function view(data:Uint8Array|Float32Array|Uint32Array,target?:number) {
    const index=bufferViews.push({buffer:0,byteOffset:size,byteLength:data.byteLength,target})-1;
    const pad=padding(data.byteLength);
    chunks.push(new Uint8Array(data.buffer as ArrayBuffer,data.byteOffset,data.byteLength));
    if (pad) chunks.push(new Uint8Array(pad));
    size+=data.byteLength+pad;
    return index;
  }
  function attribute(data:Float32Array|Uint32Array,n:number,position=false) {
    const indices=n===1;
    return accessors.push({bufferView:view(data,indices ? 34963 : 34962),componentType:indices ? 5125 : 5126,
      count:data.length/n,type:indices ? "SCALAR" : "VEC"+n,...(position ? bounds(data as Float32Array) : {})})-1;
  }
  const images=[...textures].map(([name,data])=>({name,mimeType:data[0]===0xff ? "image/jpeg" : "image/png",bufferView:view(data)}));
  const materials:object[]=[], ids=new Map<string,number>();
  let highEmission=false;
  function paint({name,texture,colour,cutout,transparent,normalMap,wet,emissive}:Paint) {
    const key=JSON.stringify([name,texture,colour,cutout,transparent,normalMap,wet,emissive]);
    if (ids.has(key)) return ids.get(key);
    const power=emissive ? Math.max(1,...emissive) : 1;
    highEmission ||= power>1;
    const id=materials.push({name, doubleSided:true,alphaMode:transparent ? "BLEND" : cutout ? "MASK" : "OPAQUE",alphaCutoff:cutout ? .4 : undefined,
      emissiveFactor:emissive?.map(v=>v/power),
      extensions:power>1 ? {KHR_materials_emissive_strength:{emissiveStrength:power}} : undefined,
      emissiveTexture:emissive && texture ? {index:images.findIndex(i=>i.name===texture)} : undefined,
      normalTexture:normalMap ? {index:images.findIndex(i=>i.name===normalMap)} : undefined,
      pbrMetallicRoughness:{baseColorFactor:colour,metallicFactor:0,roughnessFactor:wet ? .38 : .88,
        baseColorTexture:texture ? {index:images.findIndex(i=>i.name===texture)} : undefined}})-1;
    ids.set(key,id);
    return id;
  }
  function primitive({position,normal,uv,indices,material,tangent,tint}:Part) {
    return {attributes:{POSITION:attribute(position,3,true),NORMAL:attribute(normal,3),TEXCOORD_0:attribute(uv,2),
      COLOR_0:tint ? attribute(linear(tint),3) : undefined,
      TANGENT:tangent ? attribute(tangent,4) : undefined},
      indices:attribute(indices,1),material:paint(material.sea && tint ? {...material,colour:undefined} : material)};
  }
  const meshes=scene.meshes.map(({name,parts})=>({name,primitives:parts.map(primitive)}));
  // Blender inserts each new object into its sorted name list. Adding tens of thousands of firs
  // after spruces makes it walk back through that whole forest for every insertion.
  const fx=effects(nodes,accessors,view),roots:number[]=[];
  const groups=scene.meshes.map(({name,matrices},mesh)=>({name,matrices,mesh}));
  groups.sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true}));
  for (const {name,matrices,mesh} of groups) {
    if (!matrices) {
      roots.push(nodes.push({name,mesh})-1);
      continue;
    }
    const digits=String(matrices.length/16).length,settings=effect(name);
    for (let i=0;i<matrices.length;i+=16) {
      const suffix=String(1+i/16).padStart(digits,"0");
      roots.push(fx.add(name+" "+suffix,mesh,Array.from(matrices.subarray(i,i+16)),settings));
    }
  }
  const animation=fx.data();
  if (highEmission) (animation.extensionsUsed ??=[]).push("KHR_materials_emissive_strength");
  const doc={asset:{version:"2.0",generator:"Map2Lap Track Studio"},scene:0,
    scenes:[{name:scene.plan.name,nodes:roots}],nodes,meshes,materials,images,...animation,
    textures:images.map((_,source)=>({source})),accessors,bufferViews,buffers:[{byteLength:size}]};
  const json=new TextEncoder().encode(JSON.stringify(doc));
  const pad=padding(json.length),length=json.length+pad;
  if (length+size+28>0xffffffff) throw new Error("GLB files must be smaller than 4 GiB.");
  const header=Uint32Array.of(0x46546c67,2,length+size+28,length,0x4e4f534a);
  return new Blob([header,json,new Uint8Array(pad).fill(32),Uint32Array.of(size,0x004e4942),...chunks],
    {type:"model/gltf-binary"});
}
