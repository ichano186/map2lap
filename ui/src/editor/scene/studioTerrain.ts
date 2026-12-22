import * as THREE from "three";
import type {SongDesign} from "../../musicSettings";
import type {FastDesign} from "../../studio/fastDesign";
import type {TerrainSettings} from "../../studio/landscape";
import type {Ribbon} from "../../studio/road";
import type {TerrainJob,TerrainMesh,TerrainResult} from "../../studio/terrain.worker";
import {studioScenery} from "./studioScenery";

// Low ground, high ground, bare rock and shoulder. The shader works directly in display RGB.
const colours:Record<SongDesign| "plain",number[]>={
  plain:[0x113022,0x8aa641,0x8a7e67,0xb09c73],
  alpine:[0x305a33,0xbbcd60,0xa19c8c,0xcac1a3],
  favelas:[0x245447,0xa9ac64,0x99583e,0xd1ab7d],
  morocco:[0xa35e45,0xf8d997,0xa64834,0xf6c48a],
  redwood:[0x2b3a22,0x6f7a3c,0x6b4a35,0x8a6a4c],
  city:[0x13182b,0x726785,0x424459,0x699ec4],
  space:[0x1d1b3c,0x766c94,0x4b4269,0x4ed5e4],
  alien:[0x21486b,0xb268d0,0x564f9a,0x53e8df],
  ice:[0x559bb8,0xfaffff,0xa5d7e8,0xd5f7ff],
  lava:[0x401727,0x4b4349,0x38263a,0xff7840],
  desert:[0x97452b,0xffd98f,0xb54b2d,0xf3ba73],
  jungle:[0x104a43,0x87b347,0x68543c,0xcc9860],
  ocean:[0x0c4069,0x47d5c3,0x2d687a,0x6eedff],
};

declare const STUDIO_TERRAIN_WORKER:string;

function terrainWorker() {
  if (typeof STUDIO_TERRAIN_WORKER==="undefined") return new Worker("/src/studio/terrain.worker.js",{type:"module"});
  const url=URL.createObjectURL(new Blob([STUDIO_TERRAIN_WORKER],{type:"text/javascript"}));
  try { return new Worker(url,{type:"module"}); }
  finally { URL.revokeObjectURL(url); }
}

/** Tileable detail at three real-world scales. Keep the shading stable when a bend moves. */
function grassDetail() {
  const values=new Uint8Array(256*256);
  let state=42;
  for (let i=0;i<values.length;i++) {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    values[i]=state>>>24;
  }
  const map=new THREE.DataTexture(values,256,256,THREE.RedFormat);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

/** Warm grass on sunlit slopes, exposed rock on steep cuts and a gravel strip at the shoulder. */
function groundMaterial(detail:THREE.DataTexture,shade:THREE.DataTexture) {
  return new THREE.ShaderMaterial({
    uniforms:{detail:{value:detail},heights:{value:new THREE.Vector2()},plan:{value:false},
      palette:{value:colours.plain.map(()=>new THREE.Color())},pattern:{value:0},
      shade:{value:shade},bounds:{value:new THREE.Vector4()}},
    vertexShader:`
      attribute float verge;
      varying vec3 p;
      varying vec3 n;
      varying float d;
      void main() {
        p=position;
        n=normal;
        d=verge;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        // The underside needs a few extra depth units when the entire track spans kilometres.
        if (verge<0.) gl_Position.z+=gl_Position.w*.000002;
      }`,
    fragmentShader:`
      uniform sampler2D detail;
      uniform sampler2D shade;
      uniform vec4 bounds;
      uniform vec3 palette[4];
      uniform int pattern;
      uniform vec2 heights;
      uniform bool plan;
      varying vec3 p;
      varying vec3 n;
      varying float d;
      void main() {
        vec3 up=normalize(n);
        float level=clamp((p.y-heights.x)/heights.y,0.,1.);
        float meadows=texture2D(detail,p.xz/9200.).r;
        float grain=texture2D(detail,p.xz/710.).r;
        float flecks=texture2D(detail,p.xz/54.).r;
        float sun=dot(up,normalize(vec3(-.72,.74,-.45)));
        float rock=1.-smoothstep(.59,.89,up.y+.12*(grain-.5));
        vec3 grass=mix(palette[0],palette[1],.52*level+.48*meadows);
        vec3 colour=mix(grass,palette[2]*(.66+.7*grain),rock);
        colour*=.87+.16*grain+.10*flecks;
        if (pattern==1) {
          float seam=abs(meadows+.13*(grain-.5)-.49);
          colour+=vec3(1.,.185,.018)*(1.-smoothstep(.0,.055,seam));
          colour+=vec3(.35,.22,.02)*(1.-smoothstep(.0,.013,seam));
        } else if (pattern==2) {
          vec2 ripple=p.xz*.19+grain*.8;
          float wave=sin(ripple.x)+sin(ripple.y)+sin(dot(ripple,vec2(.8,-.4)));
          colour+=vec3(.07,.18,.16)*(1.-smoothstep(.0,.35,abs(wave)));
        } else if (pattern==3) {
          vec2 joint=abs(fract(p.xz/26.)-.5);
          colour*=.8+.2*smoothstep(.0,.055,min(joint.x,joint.y));
        } else if (pattern==4) {
          colour*=.95+.08*sin(.9*p.y+meadows*12.+.075*p.x);
        }
        float gravel=1.-smoothstep(.28,1.35,d+.22*(grain-.5));
        colour=mix(colour,palette[3]*(.8+.24*flecks),gravel);
        colour*=vec3(.54,.60,.67)+vec3(.80,.76,.61)*max(0.,sun);
        colour*=1.-texture2D(shade,(p.xz-bounds.xy)/bounds.zw).r;
        if (plan) {
          float contour=p.y/5.;
          float pixel=max(fwidth(contour),.0001);
          float line=1.-smoothstep(.0,1.1,abs(fract(contour+.5)-.5)/pixel);
          colour*=1.-.33*line*smoothstep(.002,.012,pixel)*(1.-smoothstep(.2,.6,pixel));
        }
        gl_FragColor=vec4(colour,1.);
      }`,
  });
}

/** Expose a cut edge down to a common base, without sharing normals with the grass. Pure. */
function soilGeometry({positions,rim}:TerrainMesh,bottom:number) {
  const pos=new Float32Array(rim.length*9), colours=new Float32Array(pos.length);
  const indices=new Uint32Array(rim.length*12);
  for (let i=0;i<rim.length;i++) {
    const j=rim[i]*3, x=positions[j], y=positions[j+1], z=positions[j+2];
    pos.set([x,y,z, x,y-1.6,z, x,bottom,z],i*9);
    colours.set([.11,.12,.064, .14,.095,.055, .029,.025,.023],i*9);
    const a=3*i,b=3*((i+1)%rim.length);
    indices.set([a,a+1,b,b,a+1,b+1, a+1,a+2,b+1,b+1,a+2,b+2],i*12);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(pos,3));
  geometry.setAttribute("color",new THREE.BufferAttribute(colours,3));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  geometry.computeVertexNormals();
  return geometry;
}

/** One local worker. Keep only the latest waiting gesture so long drags cannot build a backlog. */
export function studioTerrain(canvas:HTMLCanvasElement,changed:()=>void,failed:()=>void) {
  const worker=terrainWorker();
  const group=new THREE.Group(), detail=grassDetail();
  const scenery=studioScenery();
  const top=new THREE.Mesh(new THREE.BufferGeometry(),groundMaterial(detail,new THREE.DataTexture()));
  const soil=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  group.add(top,soil,scenery.group);
  group.visible=false;
  type Request={surface:Ribbon;settings:TerrainSettings;memoryGb:number;design?:FastDesign};
  let last:Request|null=null, waiting:Request|null=null, busy=false;
  function send(next:Request) {
    const {surface,settings,memoryGb,design}=next;
    const reuse=last && surface===last.surface && last.settings.width===settings.width;
    const guide=reuse ? undefined : {parts:surface.parts,length:surface.length};
    worker.postMessage({surface:guide,settings,memoryGb,design} satisfies TerrainJob);
    last=next;
    busy=true;
  }
  worker.onmessage=({data}:MessageEvent<TerrainResult|null>)=>{
    if (!data) { failed(); return; }
    // The worker sends each model once. Retain the assets even when a newer edit supersedes this frame.
    scenery.load(data.models,data.sheets);
    if (waiting) { send(waiting); waiting=null; return; }
    const world=last?.design?.world ?? "plain";
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(data.positions,3));
    geometry.setAttribute("verge",new THREE.BufferAttribute(data.distances,1));
    geometry.setIndex(new THREE.BufferAttribute(data.triangles,1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox!;
    const uniforms=top.material.uniforms;
    uniforms.heights.value.set(min.y,Math.max(15,max.y-min.y));
    colours[world].forEach((colour,i)=>uniforms.palette.value[i].setHex(colour,THREE.LinearSRGBColorSpace));
    uniforms.pattern.value=world==="lava" ? 1 : world==="ocean" ? 2 : world==="city" ? 3 : world==="desert" ? 4 : 0;
    uniforms.bounds.value.set(min.x,min.z,max.x-min.x,max.z-min.z);
    const {pixels,width,height}=data.shadows;
    uniforms.shade.value.dispose();
    const shade=new THREE.DataTexture(pixels,width,height,THREE.RedFormat);
    shade.magFilter=shade.minFilter=THREE.LinearFilter;
    shade.needsUpdate=true;
    uniforms.shade.value=shade;
    scenery.place(data.packet);
    top.geometry.dispose();
    top.geometry=geometry;
    soil.geometry.dispose();
    soil.geometry=soilGeometry(data,min.y-6);
    group.visible=true;
    busy=false;
    canvas.dataset.terrain="ready";
    canvas.dataset.design=world;
    canvas.dataset.memoryGb=String(last!.memoryGb);
    canvas.dataset.instances=String(data.packet.count);
    canvas.dataset.trees=String(data.packet.trees);
    changed();
  };
  worker.onerror=failed;
  return {
    group,top,follow:scenery.follow,
    plan(value:boolean) { top.material.uniforms.plan.value=value; },
    update(surface:Ribbon,settings:TerrainSettings,memoryGb:number,design?:FastDesign) {
      canvas.dataset.terrain="pending";
      if (busy) waiting={surface,settings,memoryGb,design};
      else send({surface,settings,memoryGb,design});
    },
    dispose() {
      worker.onmessage=worker.onerror=null;
      worker.terminate();
      delete canvas.dataset.terrain;
      delete canvas.dataset.design;
      delete canvas.dataset.memoryGb;
      delete canvas.dataset.instances;
      delete canvas.dataset.trees;
      group.removeFromParent();
      detail.dispose();
      top.material.uniforms.shade.value.dispose();
      scenery.dispose();
      top.geometry.dispose();
      top.material.dispose();
      soil.geometry.dispose();
      soil.material.dispose();
    },
  };
}
