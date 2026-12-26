import{ij as S,oj as L}from"./chunk-3bm1fjzs.js";import{Hj as M,Ij as Y,Kj as Z}from"./chunk-qa2985g0.js";import{$k as m,Em as K,Fm as X,Yk as p,Zk as d,dm as T,kl as D,vl as B}from"./chunk-dds1cwd7.js";var E=1,P=4,_=2,z=2,N=0,_e=1,He=4;function H(e,t){let r=t.getBoundingClientRect();return new d((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1)}function O(e){let t=[0];for(let r=1;r<e.length;r++)t.push(t[r-1]+Math.hypot(e[r][0]-e[r-1][0],e[r][1]-e[r-1][1]));return t}function f(e,t,r){let o=0,n=t.length-1;if(r<=0)return e[0];if(r>=t[n])return e[n];while(n-o>1){let a=o+n>>1;if(t[a]<=r)o=a;else n=a}let i=(r-t[o])/(t[n]-t[o]||1);return e[o].map((a,c)=>a+(e[n][c]-a)*i)}var Q=300000,A=45,v=22,J=/^nocol_far/,C=1.5,ee=0.004,I=0.02,te=10,re=200,x=1000,oe=0.15,ne=100,ie=3,U=3,b=1,ae=5,se=0.1,le=0.002,w=1000,me=80000,ce=2,ue=24,he=6000,F=30,de=0.6,pe=0.12,fe=0.15,ge=0.05,ve=0.000001,Ee=0.01,xe=100,W=0.3;function be(e,t){let r=t===1?ie:t===2?1:ne;return p.clamp(e/r,-U,U)}class Me{camera;groundAlong;changed;picker=new K;settings=Z;data=null;height=0;clearance=v;highest=w;area=S([]);lastGround=0;zoomLeft=0;zoomAim=new m;flying=new Set;ride=null;rideSpeed=0;rideHeight=0;rideTold=0;onRideMoving=()=>{};onRideMetre=()=>{};constructor(e,t,r){this.camera=e;this.groundAlong=t;this.changed=r}glideZoom(e){if(this.zoomLeft>0&&this.height>=this.highest){this.zoomLeft=0;return}let t=this.zoomLeft*(1-Math.exp(-e/se));if(Math.abs(this.zoomLeft-t)<le)t=this.zoomLeft;this.zoomLeft-=t;let r=this.camera.position,o=r.distanceTo(this.zoomAim);if(!o)return;let i=Math.max(Math.min(o,b),o*(1-oe)**-t)/o,a=r.y-this.zoomAim.y;if(a){let c=(i-1)*a,h=p.clamp(c,Math.min(0,C-this.height),Math.max(0,this.highest-this.height));if(c!==h)i=1+h/a}r.lerpVectors(this.zoomAim,r,i),this.settle(),this.clearance=this.height,this.moved()}fly(e){let t=this.camera.position,r=this.camera.getWorldDirection(new m).setY(0).normalize(),o=new m().crossVectors(r,this.camera.up).normalize(),n=new m;if(this.flying.has("KeyW"))n.add(r);if(this.flying.has("KeyS"))n.sub(r);if(this.flying.has("KeyD"))n.add(o);if(this.flying.has("KeyA"))n.sub(o);if(!n.lengthSq())return;let i=Math.min(he,Math.max(ue,this.height*ce));t.add(n.normalize().multiplyScalar(i*this.settings.fly/M*e)),this.keepInArea();let a=this.groundBelow();if(a!==null)t.y+=(a+this.clearance-t.y)*(1-Math.exp(-e/W));this.settle(a),this.moved()}turn(e,t,r,o){let n=this.camera.getWorldDirection(new m),i=new X().setFromVector3(n);i.theta+=r,i.phi=p.clamp(i.phi-o,Math.PI/2+I,Math.PI-I),n.setFromSpherical(i);let a=this.camera.position;a.copy(e).addScaledVector(n,-t),this.keepHeight(this.groundBelow()),this.clearance=this.height,this.camera.lookAt(a.clone().add(n)),this.moved()}groundBelow(){let e=this.camera.position;return this.groundAlong(new m(e.x,e.y+Q,e.z),new m(0,-1,0))?.point.y??null}wayDown(e){return Math.max(this.camera.position.y-this.lastGround,0)/-e.y}reachOfLook(){return Math.max(re,this.height*te)}intoArea(e){let{minX:t,maxX:r,minZ:o,maxZ:n}=this.area;e.x=p.clamp(e.x,t-x,r+x),e.z=p.clamp(e.z,o-x,n+x)}keepInArea(){let e=this.camera.position,t=this.camera.getWorldDirection(new m),r=e.clone().addScaledVector(t,Math.min(this.wayDown(t),this.reachOfLook())),o=r.clone();this.intoArea(o),e.x+=o.x-r.x,e.z+=o.z-r.z}settle(e){this.keepInArea(),this.keepHeight(e===void 0?this.groundBelow():e)}keepHeight(e){if(e!==null)this.lastGround=e;let t=this.camera.position;t.y=p.clamp(t.y,this.lastGround+C,this.lastGround+this.highest),this.height=t.y-this.lastGround}home(){if(!this.data)return;this.ride=null,this.onRideMoving(!1),this.placeCamera(this.data),this.moved(),this.tellRideMetre()}setRide(e,t){this.rideSpeed=e,this.rideHeight=t}setRideWatch(e,t){this.onRideMoving=e,this.onRideMetre=t}tellRideMetre(){let e=this.camera.position;this.onRideMetre(L(this.data?.route??[],e.x,e.z)?.metre??null)}rideLook(e,t){let r=this.data.route,[o,n]=f(r,t,e),[i,a]=f(r,t,e+F),[c,h]=f(r,t,e-F);return(i!==o||a!==n?new m(i-o,0,a-n):new m(o-c,0,n-h)).normalize().setY(-pe).normalize()}onRoute(e){if(this.ride&&e===void 0)return this.ride;let t=this.data?.route??[],r=this.camera.position,o=this.ride?.metres??O(t),n=e===void 0?L(t,r.x,r.z)?.metre:p.clamp(e,0,o[o.length-1]);if(n===void 0||!o[o.length-1])return null;if(this.ride?.moving)this.onRideMoving(!1);this.flying.clear(),this.zoomLeft=0,this.ride={metre:n,metres:o,left:0,moving:!1};let i=f(t,o,n);[r.x,r.z]=i;let a=i[2]??this.groundBelow();if(a!==null)this.lastGround=a;return r.y=this.lastGround+this.rideHeight,this.keepHeight(a),this.camera.lookAt(r.clone().add(this.rideLook(n,o))),this.moved(),this.onRideMetre(n),this.ride}seekRide(e){this.onRoute(e)}rideBy(e){let t=this.onRoute();if(t)t.left+=e;return!!t}toggleRide(){let e=this.onRoute();if(!e)return!1;if(!e.moving&&e.metre>=e.metres[e.metres.length-1])e.metre=0;return e.moving=!e.moving,this.onRideMoving(e.moving),!0}stopRide(){if(!this.ride)return;this.ride=null,this.clearance=this.height,this.onRideMoving(!1),this.tellRideMetre()}rideOn(e){let t=this.ride,{metres:r}=t,o=r[r.length-1],n=this.camera.position,i=performance.now(),a=Math.abs(t.left)<ge?t.left:t.left*(1-Math.exp(-e/fe)),c=t.metre;if(t.left-=a,t.metre=p.clamp(c+a+(t.moving?this.rideSpeed*e:0),0,o),t.metre<=0||t.metre>=o)t.left=0;if(t.moving&&t.metre>=o)t.moving=!1,this.onRideMoving(!1);let h=this.camera.getWorldDirection(new m),g=this.rideLook(t.metre,r),u=t.metre!==c,l=h.distanceToSquared(g)>ve,s=Math.abs(n.y-this.lastGround-this.rideHeight)>Ee;if(!u&&!l&&!s)return;if(u||s){let G=f(this.data.route,r,t.metre);[n.x,n.z]=G;let R=G[2]??this.groundBelow();if(R!==null)n.y+=(R+this.rideHeight-n.y)*(1-Math.exp(-e/W));this.keepHeight(R)}if(this.camera.lookAt(n.clone().add(h.lerp(g,1-Math.exp(-e/de)))),this.moved(),i-this.rideTold>=xe||!t.left&&!t.moving)this.rideTold=i,this.onRideMetre(t.metre)}showStretch(e,t){this.stopRide(),this.zoomLeft=0,this.camera.position.copy(e).addScaledVector(t.setY(0).normalize(),-A),this.camera.position.y+=v,this.camera.lookAt(e),this.clearance=this.height=v,this.lastGround=e.y,this.moved()}placeCamera(e){this.data=e;let t=new m,r=new m(0,0,1);if(e.start)t.set(...e.start.pos),r.set(...e.start.forward).normalize();else if(e.route.length>1&&e.route[0].length===3){let[[o,n,i],a]=e.route;t.set(o,i,n),r.set(a[0]-o,0,a[1]-n).normalize()}else if(e.meshes.length){for(let o of e.meshes)t.add(new m(...o.center));t.divideScalar(e.meshes.length)}this.camera.position.copy(t).addScaledVector(r,-A).add(new m(0,v,0)),this.camera.lookAt(t),this.camera.updateMatrixWorld(),this.clearance=this.height=v,this.lastGround=t.y,this.zoomLeft=0,this.setArea(e.meshes)}setArea(e){let t=e.filter((a)=>!J.test(a.name));this.area=S(t);let{minX:r,maxX:o,minZ:n,maxZ:i}=this.area;this.highest=t.length?Math.min(me,Math.max(w,o-r,i-n)):w}adopt(e=this.lastGround){this.zoomLeft=0,this.camera.updateMatrixWorld(),this.lastGround=this.groundBelow()??e,this.height=this.clearance=this.camera.position.y-this.lastGround,this.highest=Math.max(this.highest,this.height)}moved(){this.camera.updateMatrixWorld(),this.changed()}turnAround(e){let t=null,r=new m,o=0;e.addEventListener("mousedown",(n)=>{if(n.button===E)n.preventDefault()}),e.addEventListener("pointerdown",(n)=>{if(n.button!==E)return;this.zoomLeft=0,t={x:n.clientX,y:n.clientY};let i=this.camera.position,a=this.camera.getWorldDirection(new m);o=Math.max(b,Math.min(this.reachOfLook(),this.groundAlong(i,a)?.distance??this.wayDown(a))),r=i.clone().addScaledVector(a,o),this.intoArea(r)}),e.addEventListener("pointermove",(n)=>{if(!t)return;if(!(n.buttons&P)){t=null;return}let{look:i,invertLook:a}=this.settings,c=ee*i/M;this.turn(r,o,(t.x-n.clientX)*c,(t.y-n.clientY)*c*(a?-1:1)),t={x:n.clientX,y:n.clientY}}),e.addEventListener("pointerup",(n)=>{if(n.button===E)t=null})}grabGround(e){e.addEventListener("contextmenu",(i)=>i.preventDefault());let t=null,r=new m,o=new m;e.addEventListener("pointerdown",(i)=>{if(i.button!==_)return;this.zoomLeft=0,this.picker.setFromCamera(H(i,e),this.camera);let{ray:a}=this.picker,c=this.groundAlong(a.origin,a.direction)?.point.y??this.lastGround;if(t=new B(new m(0,1,0),-c),!a.intersectPlane(t,o))t=null});let n=(i,a)=>{if(this.picker.setFromCamera(H(i,e),this.camera),!this.picker.ray.intersectPlane(a,r)||r.distanceTo(this.camera.position)>2*this.highest)return;this.camera.position.x+=o.x-r.x,this.camera.position.z+=o.z-r.z,this.settle(),this.clearance=this.height,this.moved()};e.addEventListener("pointermove",(i)=>{if(!t)return;if(i.buttons&z)n(i,t);else t=null}),e.addEventListener("pointerup",(i)=>{if(i.button!==_)return;if(t)n(i,t);t=null})}flyKeys(e){e.tabIndex=0,e.addEventListener("pointerdown",(t)=>{if(e.focus({preventScroll:!0}),t.button!==N)this.stopRide()}),e.addEventListener("keydown",(t)=>{if(!Y.has(t.code)||t.ctrlKey||t.metaKey||t.altKey)return;t.preventDefault(),this.stopRide(),this.flying.add(t.code)}),e.addEventListener("keyup",(t)=>this.flying.delete(t.code)),e.addEventListener("blur",()=>this.flying.clear())}zoomAt(e,t,r){let o=this.camera.position,n=t||r.y<0?r:this.camera.getWorldDirection(new m),i=Math.min(t?.distance??this.wayDown(n),Math.max(this.height,b)*ae);this.zoomAim.copy(o).addScaledVector(n,Math.max(i,b)),this.zoomLeft+=be(e.deltaY,e.deltaMode)*this.settings.zoom/M}}function Te(e,t){return e*4*Math.PI/(t/2+1)}function ze(e,t){let r=Math.max(1,e.specular_exp??1),o=Te(e.specular??0,r);return new T({color:new D(t,t,t),specular:new D(o,o,o),shininess:r})}function k(e){return Math.min(1,Math.max(0,1-j(e)))}var j=(e)=>(e?.roughness_offset??0)+(e?.roughness??1);function Ae(e){if(!e)return[];if(e.splat?.ground)return[...new Set([e.splat.base.name,...e.splat.images.flatMap((t)=>t.detail?[t.name,t.detail.name]:[t.name]),...e.splat.ground.passes.filter((t)=>t.weight.size).map((t)=>t.weight.name)])];if(e.splat)return[...new Set([e.splat.base.name,e.splat.mask.name,...e.splat.images.flatMap((t)=>t.detail?[t.name,t.detail.name]:[t.name])])];return[...new Set([e.texture,e.dual_layer?.base,e.dual_layer?.mask].filter((t)=>!!t))]}function Ce(e,t,r,o,n=[]){let i=o.images.map((u,l)=>"rgb"[u.channel??l]),a=o.base_variation||o.images.some((u)=>u.variation),c=e instanceof T,h=o.base_variation?"m2lVary":"texture2D",g=o.base_scale?`${h}(map, (m2lTile + m2lMaskOrigin) * m2lBaseScale)`:"texture2D(map, vMapUv)";e.onBeforeCompile=(u)=>{if(a)u.uniforms.m2lNoiseFrequency={value:V},u.vertexShader=u.vertexShader.replace("#include <common>",`#include <common>
varying vec2 m2lWorldXZ;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
m2lWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`);Object.assign(u.uniforms,{m2lKeep:{value:t},m2lOrigin:{value:new d(...o.origin)}}),Object.assign(u.uniforms,{m2lMaskExtent:{value:new d(...o.mask_extent??[1,1])},m2lMaskOrigin:{value:new d(...o.mask_origin??[0,0])},m2lUVScale:{value:o.uv_scale??1},m2lBaseScale:{value:new d(...o.base_scale??[1,1])}});for(let l=0;l<r.length;l++)if(u.uniforms[`m2lPhoto${l}`]={value:r[l]},u.uniforms[`m2lScale${l}`]={value:new d(...o.images[l].scale)},n[l]){u.uniforms[`m2lData${l}`]={value:n[l]};let s=o.images[l].properties??{normal_scale:1,roughness:1};u.uniforms[`m2lProperties${l}`]={value:new m(s.normal_scale,s.roughness,s.roughness_offset??0)}}if(u.fragmentShader=u.fragmentShader.replace("#include <map_pars_fragment>",`
      #include <map_pars_fragment>
      uniform sampler2D m2lKeep;
      uniform vec2 m2lOrigin;
      uniform vec2 m2lMaskExtent;
      uniform vec2 m2lMaskOrigin;
      uniform float m2lUVScale;
      uniform vec2 m2lBaseScale;
      ${a?ye:""}
      ${r.map((l,s)=>`uniform sampler2D m2lPhoto${s}; uniform vec2 m2lScale${s};`).join(`
`)}
      ${n.map((l,s)=>l?`uniform sampler2D m2lData${s}; uniform vec3 m2lProperties${s};`:"").join(`
`)}
      ${c?Re:""}
      ${c?"vec3 m2lNormal = vec3(0.0, 0.0, 1.0); float m2lGloss = 1.0;    // (without a map yet: the tile image's)":""}
    `).replace("#include <map_fragment>",`
      #ifdef USE_MAP
        // The original tile keeps its mesh UV; masks and photos take the whole tile's (kn5 v is negated).
        vec2 m2lTile = vMapUv / m2lUVScale;
        vec4 m2lWeights = texture2D(m2lKeep, (m2lTile + m2lMaskOrigin) / m2lMaskExtent);
        vec3 m2lColour = ${g}.rgb * m2lWeights.a;
        ${c?`m2lNormal = vec3(0.0, 0.0, m2lWeights.a);
        m2lGloss = m2lWeights.a;`:""}
        ${r.map((l,s)=>`m2lColour += ${o.images[s].variation?"m2lVary":"texture2D"}(m2lPhoto${s}, (m2lTile + m2lOrigin) * m2lScale${s}).rgb * m2lWeights.${i[s]};`).join(`
`)}
        ${c?r.map((l,s)=>n[s]?`
          vec4 m2lPacked${s} = ${o.images[s].variation?`m2lVaryData(m2lPhoto${s}, m2lData${s},`:`texture2D(m2lData${s},`} (m2lTile + m2lOrigin) * m2lScale${s});
          vec3 m2lNormal${s} = m2lPacked${s}.xyz * 2.0 - 1.0;
          m2lNormal${s}.xy *= m2lProperties${s}.x;
          m2lNormal += normalize(m2lNormal${s}) * m2lWeights.${i[s]};
          m2lGloss += (1.0 - clamp(m2lProperties${s}.z + m2lPacked${s}.a * m2lProperties${s}.y, 0.0, 1.0)) * m2lWeights.${i[s]};
        `:`
          m2lNormal += vec3(0.0, 0.0, m2lWeights.${i[s]});
          m2lGloss += ${k(o.images[s].properties).toFixed(8)} * m2lWeights.${i[s]};
        `).join(`
`):""}
        diffuseColor *= vec4(m2lColour, 1.0);
      #endif
    `),c)u.fragmentShader=u.fragmentShader.replace("#include <specularmap_fragment>","float specularStrength = m2lGloss;").replace("#include <normal_fragment_maps>",`mat3 m2lFrame = m2lTangentFrame(-vViewPosition, normal, vMapUv);
          normal = normalize(m2lFrame * normalize(m2lNormal));`)},e.customProgramCacheKey=()=>"map2lap-splat-8-"+Number(c)+Number(!!o.base_scale)+Number(!!o.base_variation)+i.map((u,l)=>u+Number(!!o.images[l].variation)+Number(!!n[l])+(c&&!n[l]?k(o.images[l].properties).toFixed(8):"")).join(""),e.needsUpdate=!0}var Re=`
  mat3 m2lTangentFrame(vec3 eye, vec3 normal, vec2 uv) {
    vec3 dx = dFdx(eye), dy = dFdy(eye);
    vec2 sx = dFdx(uv), sy = dFdy(uv);
    vec3 py = cross(dy, normal), px = cross(normal, dx);
    vec3 t = py * sx.x + px * sy.x, b = py * sx.y + px * sy.y;
    float length2 = max(dot(t, t), dot(b, b));
    float scale = length2 > 0.0 ? inversesqrt(length2) : 0.0;
    return mat3(t * scale, b * scale, normal);
  }
`,q=`
  float m2lHash(vec2 p) { return fract(sin(dot(p, vec2(0.317, 0.819))) * 43758.5453); }
  float m2lNoise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    return mix(mix(m2lHash(cell), m2lHash(cell + vec2(1.0, 0.0)), f.x),
               mix(m2lHash(cell + vec2(0.0, 1.0)), m2lHash(cell + vec2(1.0)), f.x), f.y);
  }
`,V=1.6,ye=`
  varying vec2 m2lWorldXZ;
  uniform float m2lNoiseFrequency;
  ${q}
  vec4 m2lVary(sampler2D photo, vec2 uv) {
    float l = m2lNoise(m2lWorldXZ * m2lNoiseFrequency) * 8.0;
    float i = floor(l), f = fract(l);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec4 a = textureGrad(photo, uv + sin(vec2(3.0, 7.0) * i), dx, dy);
    vec4 b = textureGrad(photo, uv + sin(vec2(3.0, 7.0) * (i + 1.0)), dx, dy);
    return mix(a, b, smoothstep(0.2, 0.8, f - 0.1 * dot(a - b, vec4(1.0))));
  }
  vec4 m2lVaryData(sampler2D photo, sampler2D dataMap, vec2 uv) {
    float l = m2lNoise(m2lWorldXZ * m2lNoiseFrequency) * 8.0;
    float i = floor(l), f = fract(l);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec2 a = uv + sin(vec2(3.0, 7.0) * i), b = uv + sin(vec2(3.0, 7.0) * (i + 1.0));
    vec4 ca = textureGrad(photo, a, dx, dy), cb = textureGrad(photo, b, dx, dy);
    float weight = smoothstep(0.2, 0.8, f - 0.1 * dot(ca - cb, vec4(1.0)));
    return mix(textureGrad(dataMap, a, dx, dy), textureGrad(dataMap, b, dx, dy), weight);
  }
`,Ie=`
  ${q}
  void m2lVaryPair(sampler2D photo, sampler2D normals, vec2 at, vec2 uv, vec2 dx, vec2 dy, out vec3 colour, out vec2 normal) {
    float l = m2lNoise(at * ${V.toFixed(4)}) * 8.0;
    float i = floor(l), f = fract(l);
    vec2 a = uv + sin(vec2(3.0, 7.0) * i), b = uv + sin(vec2(3.0, 7.0) * (i + 1.0));
    vec4 ca = textureGrad(photo, a, dx, dy), cb = textureGrad(photo, b, dx, dy);
    float weight = smoothstep(0.2, 0.8, f - 0.1 * dot(ca - cb, vec4(1.0)));
    colour = mix(ca, cb, weight).rgb;
    normal = mix(textureGrad(normals, a, dx, dy).rg, textureGrad(normals, b, dx, dy).rg, weight);
  }
  void m2lVaryStacked(sampler2DArray photos, sampler2DArray normals, vec2 at, vec3 uv, vec2 dx, vec2 dy, out vec3 colour, out vec2 normal) {
    float l = m2lNoise(at * ${V.toFixed(4)}) * 8.0;
    float i = floor(l), f = fract(l);
    vec3 a = uv + vec3(sin(vec2(3.0, 7.0) * i), 0.0), b = uv + vec3(sin(vec2(3.0, 7.0) * (i + 1.0)), 0.0);
    vec4 ca = textureGrad(photos, a, dx, dy), cb = textureGrad(photos, b, dx, dy);
    float weight = smoothstep(0.2, 0.8, f - 0.1 * dot(ca - cb, vec4(1.0)));
    colour = mix(ca, cb, weight).rgb;
    normal = mix(textureGrad(normals, a, dx, dy).rg, textureGrad(normals, b, dx, dy).rg, weight);
  }
`;function $e(e,t,r,o){e.onBeforeCompile=(n)=>{Object.assign(n.uniforms,{m2lBase:{value:t},m2lKeep:{value:r},m2lScale:{value:o}}),n.fragmentShader=n.fragmentShader.replace("#include <map_pars_fragment>",`
      #include <map_pars_fragment>
      uniform sampler2D m2lBase;
      uniform sampler2D m2lKeep;
      uniform float m2lScale;
    `).replace("#include <map_fragment>",`
      #ifdef USE_MAP
        vec4 m2lDetail = texture2D(map, vMapUv * m2lScale);
        vec4 m2lOriginal = texture2D(m2lBase, vMapUv);
        float m2lWeight = texture2D(m2lKeep, vMapUv).r;
        diffuseColor *= vec4(mix(m2lDetail.rgb, m2lOriginal.rgb, m2lWeight), 1.0);
      #endif
    `)},e.customProgramCacheKey=()=>"map2lap-colour-blend-1",e.needsUpdate=!0}function Ue(e,t){e.onBeforeCompile=(r)=>{r.uniforms.m2lScale={value:new d(...t)},r.vertexShader=r.vertexShader.replace("#include <common>",`#include <common>
varying vec3 m2lPosition;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
m2lPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`),r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 m2lPosition;
uniform vec2 m2lScale;`).replace("#include <map_fragment>",`
        #ifdef USE_MAP
          diffuseColor *= texture2D(map, m2lPosition.xz * m2lScale);
        #endif
      `)},e.customProgramCacheKey=()=>"map2lap-world-colour-1",e.needsUpdate=!0}var We=256;function Be(e,t){return`${Math.floor(e/256)},${Math.floor(t/256)}`}
export{N as Ji,_e as Ki,He as Li,H as Mi,Q as Ni,be as Oi,Me as Pi,We as Qi,Be as Ri,ze as Si,k as Ti,Ae as Ui,Ce as Vi,Re as Wi,ye as Xi,Ie as Yi,$e as Zi,Ue as _i};
