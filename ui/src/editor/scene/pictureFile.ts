import * as THREE from "three";
import {makeTexture} from "./texture";

/** Turns the pictures of a track file into ones that any program reads. Its compressed formats are unpacked by the graphics card. */
export function pictureFiles() {
  const renderer=new THREE.WebGLRenderer({canvas:new OffscreenCanvas(1,1),alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
  renderer.outputColorSpace=THREE.LinearSRGBColorSpace;     // the stored numbers, untouched
  const material=new THREE.ShaderMaterial({uniforms:{map:{value:null},flip:{value:false},opaque:{value:false}},depthTest:false,blending:THREE.NoBlending,
    vertexShader:"varying vec2 at; void main() { at=vec2(uv.x,1.0-uv.y); gl_Position=vec4(position.xy,0.0,1.0); }",
    fragmentShader:`uniform sampler2D map; uniform bool flip,opaque; varying vec2 at;
      void main() { vec4 c=textureLod(map,at,0.0); if (flip) c.g=1.0-c.g; gl_FragColor=vec4(c.rgb,opaque ? 1.0 : c.a); }`});
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera();
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  plane.frustumCulled=false;
  scene.add(plane);
  return {
    /** alpha: it is cut out or see-through somewhere. normal: turn its green channel round for a program that has it the other way. */
    async convert(bytes:ArrayBuffer,{alpha,normal}:{alpha:boolean; normal:boolean}) {
      const head=new Uint8Array(bytes,0,4), png=head[0]===0x89 && head[1]===0x50;
      if (png && !normal) return new Uint8Array(bytes);
      const dds=head[0]===0x44 && head[1]===0x44 && head[2]===0x53, texture=await makeTexture(bytes,dds ? "a.dds" : "a.png",1,true);
      const {width,height}=texture.image as {width:number; height:number};
      try {
        renderer.setSize(width,height,false);
        Object.assign(material.uniforms,{map:{value:texture},flip:{value:normal},opaque:{value:!alpha}});
        renderer.render(scene,camera);
        const canvas=renderer.domElement as unknown as OffscreenCanvas;
        // A track has hundreds of pictures. Without holes in them, JPEG keeps the file small enough to open.
        const blob=await canvas.convertToBlob(alpha || normal ? {type:"image/png"} : {type:"image/jpeg",quality:.92});
        return new Uint8Array(await blob.arrayBuffer());
      } finally {
        if (texture.image instanceof ImageBitmap) texture.image.close();
        texture.dispose();
      }
    },
    dispose() { plane.geometry.dispose(); material.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
