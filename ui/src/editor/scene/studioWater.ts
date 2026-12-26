import * as THREE from "three";

/** The same two scrolling images, rates and strengths as track/wateranimation.py.
 * Move texture coordinates, leaving the shore geometry and shadows in place. */
export function flowingWater(material:THREE.Material,kind:"water"|"foam",waves:THREE.Texture,time:{value:number}) {
  waves.colorSpace=THREE.SRGBColorSpace;
  material.customProgramCacheKey=()=>"flowingWater";
  material.onBeforeCompile=shader=>{
    shader.uniforms.flowTime=time;
    shader.uniforms.flowWaves={value:waves};
    shader.uniforms.flowRate={value:kind==="water" ? 1 : 2.2};
    shader.uniforms.flowStrength={value:kind==="water" ? .7 : .9};
    shader.fragmentShader=`
      uniform float flowTime, flowRate, flowStrength;
      uniform sampler2D flowWaves;
    `+shader.fragmentShader.replace("#include <map_fragment>",`
      float seconds=flowTime*flowRate;
      vec4 pool=texture2D(map,vMapUv-fract(seconds*vec2(.020,.012)));
      vec4 crest=texture2D(flowWaves,vMapUv-fract(seconds*vec2(-.035,.022)));
      pool.rgb=mix(pool.rgb,crest.rgb,crest.a*flowStrength);
      diffuseColor*=pool;
    `);
  };
}
