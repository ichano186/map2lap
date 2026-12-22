import type * as THREE from "three";

/** Reuse the integer room IDs on the Song glass. Seed the pattern from the house,
 * so a change of viewing distance or visible instance order cannot switch its lights. */
export function windowPass(material:THREE.MeshLambertMaterial,grid:boolean,share:number) {
  material.depthWrite=false;
  material.customProgramCacheKey=()=>"rooms:"+grid+":"+share;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`
      varying vec2 pane;
      varying float score;
      void main() {
        vec2 anchor=floor(instanceMatrix[3].xz*10.);
        float seed=1.+mod(dot(anchor,vec2(73.,31.)),256.);
        float id=floor(uv.x);
        score=mod((id+7.)*seed+(id*id+11.)*13.,257.);
        pane=(fract(vec2(uv.x,-uv.y))-.02)/.96;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`;
    shader.fragmentShader=`
      varying vec2 pane;
      varying float score;
      void main() {
        const bool grid=${grid};
        if (score>=${share.toFixed(1)}) discard;
        vec2 bars=grid ? 2.*pane : vec2(3.5*pane.x+5.*pane.y,3.5*pane.x-5.*pane.y);
        vec2 width=max(vec2(.003),.5*fwidth(bars));
        vec2 opening=smoothstep(.052-width,.052+width,abs(fract(bars+.5)-.5));
        opening=mix(opening,vec2(.89),smoothstep(vec2(.22),vec2(.85),fwidth(bars)));
        float warm=mod(floor(score+.5),7.)/6.;
        vec3 tint=grid && mod(floor(score+.5),5.)==1. ? vec3(.62,.85,1.) : vec3(1.,.38+.41*warm,.12+.31*warm);
        gl_FragColor=vec4(tint*(.11+.89*opening.x*opening.y)*(.63+mod(score,11.)*.103),1.);
        #include <colorspace_fragment>
      }`;
  };
}

/** Local metres use the same axes and shoreline as the Morocco surf shader.
 * The preview holds a still surface between camera movements. */
export function surf(material:THREE.MeshPhongMaterial,open:boolean,coast=false) {
  material.customProgramCacheKey=()=>coast ? "surfCoast" : open ? "surfOpen" : "surfBay";
  material.onBeforeCompile=shader=>{
    const varying="varying vec2 shore, sea;\n"+(coast ? "varying vec3 waterColour;\n" : "");
    shader.vertexShader=varying+(coast ? "attribute vec4 coastColour;\n" : "")+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      ${coast ? "waterColour=coastColour.rgb;" : ""}
      shore=uv*12.;
      sea=position.xz;`);
    if (coast) {
      shader.fragmentShader=varying+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float ripple=sin(shore.y*1.6+cos(shore.x*.63))*.48+cos(shore.x*.34+shore.y*2.7)*.32;
        diffuseColor.rgb=pow(waterColour,vec3(2.2))*(1.+.45*ripple/(1.+length(fwidth(shore))));`);
      return;
    }
    shader.fragmentShader=varying+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float offshore=${open ? "max(0.,shore.y)" : "0."};
      float radius=length(vec2(shore.x/(345.+.65*offshore),(shore.y-offshore)/215.));
      float beach=radius+.033*sin(sea.x/47.)+.025*cos(sea.y/28.);
      float depth=max(0.,(.88-beach)*43.);
      float wave=sin(shore.y*1.6+cos(shore.x*.63))*.48+cos(shore.x*.34+shore.y*2.7)*.32;
      wave/=1.+length(fwidth(shore));
      vec3 water=mix(vec3(.057,.45,.405),vec3(.009,.132,.224),smoothstep(0.,9.,depth));
      float foam=(1.-smoothstep(.15,2.15,depth))*(.52+.22*cos(depth*4.4)+.24*wave);
      diffuseColor.rgb=mix(water*(1.+wave*.47),vec3(.84,.94,.91),foam);`);
  };
}
