import{Fr,Qs,pt}from"./chunk-88en4s7v.js";import{Pu,Un}from"./chunk-1q8vxgpw.js";import{H,a,i,f,Se,Tt,pe,pr}from"./chunk-tyym6x7e.js";function S(e){let t=[0];for(let r=1;r<e.length;r++)t.push(t[r-1]+Math.hypot(e[r][0]-e[r-1][0],e[r][1]-e[r-1][1]));return t}function p(e,t,r){let o=0,n=t.length-1;if(r<=0)return e[0];if(r>=t[n])return e[n];while(n-o>1){let l=o+n>>1;if(t[l]<=r)o=l;else n=l}let s=(r-t[o])/(t[n]-t[o]||1);return e[o].map((l,u)=>l+(e[n][u]-l)*s)}var E=1,L=4,R=2,D=2,De=0,bd=1,un=4;function xe(e,t){let r=t.getBoundingClientRect();return new a((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1)}var ta=3e5,k=45,v=22,A=/^nocol_far/,V=1.5,I=.004,G=.02,U=10,F=200,x=1e3,W=.15,B=100,K=3,P=3,b=1,X=5,Y=.1,Z=.002,y=1e3,j=8e4,q=2,Q=24,J=6e3,z=30,ee=.6,te=.12,re=.15,oe=.05,ne=1e-6,ie=.01,ae=100,N=.3;function _u(e,t){let r=t===1?K:t===2?1:B;return H.clamp(e/r,-P,P)}class qo{camera;groundAlong;changed;picker=new pe;settings=pt;data=null;height=0;clearance=v;highest=y;area=Pu([]);lastGround=0;zoomLeft=0;zoomAim=new i;flying=new Set;ride=null;rideSpeed=0;rideHeight=0;rideTold=0;onRideMoving=()=>{};onRideMetre=()=>{};constructor(e,t,r){this.camera=e;this.groundAlong=t;this.changed=r}glideZoom(e){if(this.zoomLeft>0&&this.height>=this.highest){this.zoomLeft=0;return}let t=this.zoomLeft*(1-Math.exp(-e/Y));if(Math.abs(this.zoomLeft-t)<Z)t=this.zoomLeft;this.zoomLeft-=t;let r=this.camera.position,o=r.distanceTo(this.zoomAim);if(!o)return;let s=Math.max(Math.min(o,b),o*(1-W)**-t)/o,l=r.y-this.zoomAim.y;if(l){let u=(s-1)*l,d=H.clamp(u,Math.min(0,V-this.height),Math.max(0,this.highest-this.height));if(u!==d)s=1+d/l}r.lerpVectors(this.zoomAim,r,s),this.settle(),this.clearance=this.height,this.moved()}fly(e){let t=this.camera.position,r=this.camera.getWorldDirection(new i).setY(0).normalize(),o=new i().crossVectors(r,this.camera.up).normalize(),n=new i;if(this.flying.has("KeyW"))n.add(r);if(this.flying.has("KeyS"))n.sub(r);if(this.flying.has("KeyD"))n.add(o);if(this.flying.has("KeyA"))n.sub(o);if(!n.lengthSq())return;let s=Math.min(J,Math.max(Q,this.height*q));t.add(n.normalize().multiplyScalar(s*this.settings.fly/Fr*e)),this.keepInArea();let l=this.groundBelow();if(l!==null)t.y+=(l+this.clearance-t.y)*(1-Math.exp(-e/N));this.settle(l),this.moved()}turn(e,t,r,o){let n=this.camera.getWorldDirection(new i),s=new pr().setFromVector3(n);s.theta+=r,s.phi=H.clamp(s.phi-o,Math.PI/2+G,Math.PI-G),n.setFromSpherical(s);let l=this.camera.position;l.copy(e).addScaledVector(n,-t),this.keepHeight(this.groundBelow()),this.clearance=this.height,this.camera.lookAt(l.clone().add(n)),this.moved()}groundBelow(){let e=this.camera.position;return this.groundAlong(new i(e.x,e.y+ta,e.z),new i(0,-1,0))?.point.y??null}wayDown(e){return Math.max(this.camera.position.y-this.lastGround,0)/-e.y}reachOfLook(){return Math.max(F,this.height*U)}intoArea(e){let{minX:t,maxX:r,minZ:o,maxZ:n}=this.area;e.x=H.clamp(e.x,t-x,r+x),e.z=H.clamp(e.z,o-x,n+x)}keepInArea(){let e=this.camera.position,t=this.camera.getWorldDirection(new i),r=e.clone().addScaledVector(t,Math.min(this.wayDown(t),this.reachOfLook())),o=r.clone();this.intoArea(o),e.x+=o.x-r.x,e.z+=o.z-r.z}settle(e){this.keepInArea(),this.keepHeight(e===void 0?this.groundBelow():e)}keepHeight(e){if(e!==null)this.lastGround=e;let t=this.camera.position;t.y=H.clamp(t.y,this.lastGround+V,this.lastGround+this.highest),this.height=t.y-this.lastGround}home(){if(!this.data)return;this.ride=null,this.onRideMoving(!1),this.placeCamera(this.data),this.moved(),this.tellRideMetre()}setRide(e,t){this.rideSpeed=e,this.rideHeight=t}setRideWatch(e,t){this.onRideMoving=e,this.onRideMetre=t}tellRideMetre(){let e=this.camera.position;this.onRideMetre(Un(this.data?.route??[],e.x,e.z)?.metre??null)}rideLook(e,t){let r=this.data.route,[o,n]=p(r,t,e),[s,l]=p(r,t,e+z),[u,d]=p(r,t,e-z);return(s!==o||l!==n?new i(s-o,0,l-n):new i(o-u,0,n-d)).normalize().setY(-te).normalize()}onRoute(e){if(this.ride&&e===void 0)return this.ride;let t=this.data?.route??[],r=this.camera.position,o=this.ride?.metres??S(t),n=e===void 0?Un(t,r.x,r.z)?.metre:H.clamp(e,0,o[o.length-1]);if(n===void 0||!o[o.length-1])return null;if(this.ride?.moving)this.onRideMoving(!1);this.flying.clear(),this.zoomLeft=0,this.ride={metre:n,metres:o,left:0,moving:!1};let s=p(t,o,n);[r.x,r.z]=s;let l=s[2]??this.groundBelow();if(l!==null)this.lastGround=l;return r.y=this.lastGround+this.rideHeight,this.keepHeight(l),this.camera.lookAt(r.clone().add(this.rideLook(n,o))),this.moved(),this.onRideMetre(n),this.ride}seekRide(e){this.onRoute(e)}rideBy(e){let t=this.onRoute();if(t)t.left+=e;return!!t}toggleRide(){let e=this.onRoute();if(!e)return!1;if(!e.moving&&e.metre>=e.metres[e.metres.length-1])e.metre=0;return e.moving=!e.moving,this.onRideMoving(e.moving),!0}stopRide(){if(!this.ride)return;this.ride=null,this.clearance=this.height,this.onRideMoving(!1),this.tellRideMetre()}rideOn(e){let t=this.ride,{metres:r}=t,o=r[r.length-1],n=this.camera.position,s=performance.now(),l=Math.abs(t.left)<oe?t.left:t.left*(1-Math.exp(-e/re)),u=t.metre;if(t.left-=l,t.metre=H.clamp(u+l+(t.moving?this.rideSpeed*e:0),0,o),t.metre<=0||t.metre>=o)t.left=0;if(t.moving&&t.metre>=o)t.moving=!1,this.onRideMoving(!1);let d=this.camera.getWorldDirection(new i),g=this.rideLook(t.metre,r),h=t.metre!==u,c=d.distanceToSquared(g)>ne,m=Math.abs(n.y-this.lastGround-this.rideHeight)>ie;if(!h&&!c&&!m)return;if(h||m){let w=p(this.data.route,r,t.metre);[n.x,n.z]=w;let M=w[2]??this.groundBelow();if(M!==null)n.y+=(M+this.rideHeight-n.y)*(1-Math.exp(-e/N));this.keepHeight(M)}if(this.camera.lookAt(n.clone().add(d.lerp(g,1-Math.exp(-e/ee)))),this.moved(),s-this.rideTold>=ae||!t.left&&!t.moving)this.rideTold=s,this.onRideMetre(t.metre)}showStretch(e,t){this.stopRide(),this.zoomLeft=0,this.camera.position.copy(e).addScaledVector(t.setY(0).normalize(),-k),this.camera.position.y+=v,this.camera.lookAt(e),this.clearance=this.height=v,this.lastGround=e.y,this.moved()}placeCamera(e){this.data=e;let t=new i,r=new i(0,0,1);if(e.start)t.set(...e.start.pos),r.set(...e.start.forward).normalize();else if(e.route.length>1&&e.route[0].length===3){let[[o,n,s],l]=e.route;t.set(o,s,n),r.set(l[0]-o,0,l[1]-n).normalize()}else if(e.meshes.length){for(let o of e.meshes)t.add(new i(...o.center));t.divideScalar(e.meshes.length)}this.camera.position.copy(t).addScaledVector(r,-k).add(new i(0,v,0)),this.camera.lookAt(t),this.camera.updateMatrixWorld(),this.clearance=this.height=v,this.lastGround=t.y,this.zoomLeft=0,this.setArea(e.meshes)}setArea(e){let t=e.filter((l)=>!A.test(l.name));this.area=Pu(t);let{minX:r,maxX:o,minZ:n,maxZ:s}=this.area;this.highest=t.length?Math.min(j,Math.max(y,o-r,s-n)):y}adopt(e=this.lastGround){this.zoomLeft=0,this.camera.updateMatrixWorld(),this.lastGround=this.groundBelow()??e,this.height=this.clearance=this.camera.position.y-this.lastGround,this.highest=Math.max(this.highest,this.height)}moved(){this.camera.updateMatrixWorld(),this.changed()}turnAround(e){let t=null,r=new i,o=0;e.addEventListener("mousedown",(n)=>{if(n.button===E)n.preventDefault()}),e.addEventListener("pointerdown",(n)=>{if(n.button!==E)return;this.zoomLeft=0,t={x:n.clientX,y:n.clientY};let s=this.camera.position,l=this.camera.getWorldDirection(new i);o=Math.max(b,Math.min(this.reachOfLook(),this.groundAlong(s,l)?.distance??this.wayDown(l))),r=s.clone().addScaledVector(l,o),this.intoArea(r)}),e.addEventListener("pointermove",(n)=>{if(!t)return;if(!(n.buttons&L)){t=null;return}let{look:s,invertLook:l}=this.settings,u=I*s/Fr;this.turn(r,o,(t.x-n.clientX)*u,(t.y-n.clientY)*u*(l?-1:1)),t={x:n.clientX,y:n.clientY}}),e.addEventListener("pointerup",(n)=>{if(n.button===E)t=null})}grabGround(e){e.addEventListener("contextmenu",(s)=>s.preventDefault());let t=null,r=new i,o=new i;e.addEventListener("pointerdown",(s)=>{if(s.button!==R)return;this.zoomLeft=0,this.picker.setFromCamera(xe(s,e),this.camera);let{ray:l}=this.picker,u=this.groundAlong(l.origin,l.direction)?.point.y??this.lastGround;if(t=new Se(new i(0,1,0),-u),!l.intersectPlane(t,o))t=null});let n=(s,l)=>{if(this.picker.setFromCamera(xe(s,e),this.camera),!this.picker.ray.intersectPlane(l,r)||r.distanceTo(this.camera.position)>2*this.highest)return;this.camera.position.x+=o.x-r.x,this.camera.position.z+=o.z-r.z,this.settle(),this.clearance=this.height,this.moved()};e.addEventListener("pointermove",(s)=>{if(!t)return;if(s.buttons&D)n(s,t);else t=null}),e.addEventListener("pointerup",(s)=>{if(s.button!==R)return;if(t)n(s,t);t=null})}flyKeys(e){e.tabIndex=0,e.addEventListener("pointerdown",(t)=>{if(e.focus({preventScroll:!0}),t.button!==De)this.stopRide()}),e.addEventListener("keydown",(t)=>{if(!Qs.has(t.code)||t.ctrlKey||t.metaKey||t.altKey)return;t.preventDefault(),this.stopRide(),this.flying.add(t.code)}),e.addEventListener("keyup",(t)=>this.flying.delete(t.code)),e.addEventListener("blur",()=>this.flying.clear())}zoomAt(e,t,r){let o=this.camera.position,n=t||r.y<0?r:this.camera.getWorldDirection(new i),s=Math.min(t?.distance??this.wayDown(n),Math.max(this.height,b)*X);this.zoomAim.copy(o).addScaledVector(n,Math.max(s,b)),this.zoomLeft+=_u(e.deltaY,e.deltaMode)*this.settings.zoom/Fr}}var yd=256;function Ru(e,t){return`${Math.floor(e/256)},${Math.floor(t/256)}`}function se(e,t){return e*4*Math.PI/(t/2+1)}function ku(e,t){let r=Math.max(1,e.specular_exp??1),o=se(e.specular??0,r);return new Tt({color:new f(t,t,t),specular:new f(o,o,o),shininess:r})}function na(e){return Math.min(1,Math.max(0,1-O(e)))}var O=(e)=>(e?.roughness_offset??0)+(e?.roughness??1);function vd(e){if(!e)return[];if(e.splat?.ground)return[...new Set([e.splat.base.name,...e.splat.images.flatMap((t)=>t.detail?[t.name,t.detail.name]:[t.name]),...e.splat.ground.passes.filter((t)=>t.weight.size).map((t)=>t.weight.name)])];if(e.splat)return[...new Set([e.splat.base.name,e.splat.mask.name,...e.splat.images.flatMap((t)=>t.detail?[t.name,t.detail.name]:[t.name])])];return[...new Set([e.texture,e.dual_layer?.base,e.dual_layer?.mask].filter((t)=>!!t))]}function xd(e,t,r,o,n=[]){let s=o.images.map((h,c)=>"rgb"[h.channel??c]),l=o.base_variation||o.images.some((h)=>h.variation),u=e instanceof Tt,d=o.base_variation?"m2lVary":"texture2D",g=o.base_scale?`${d}(map, (m2lTile + m2lMaskOrigin) * m2lBaseScale)`:"texture2D(map, vMapUv)";e.onBeforeCompile=(h)=>{if(l)h.uniforms.m2lNoiseFrequency={value:_},h.vertexShader=h.vertexShader.replace("#include <common>",`#include <common>
varying vec2 m2lWorldXZ;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
m2lWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`);Object.assign(h.uniforms,{m2lKeep:{value:t},m2lOrigin:{value:new a(...o.origin)}}),Object.assign(h.uniforms,{m2lMaskExtent:{value:new a(...o.mask_extent??[1,1])},m2lMaskOrigin:{value:new a(...o.mask_origin??[0,0])},m2lUVScale:{value:o.uv_scale??1},m2lBaseScale:{value:new a(...o.base_scale??[1,1])}});for(let c=0;c<r.length;c++)if(h.uniforms[`m2lPhoto${c}`]={value:r[c]},h.uniforms[`m2lScale${c}`]={value:new a(...o.images[c].scale)},n[c]){h.uniforms[`m2lData${c}`]={value:n[c]};let m=o.images[c].properties??{normal_scale:1,roughness:1};h.uniforms[`m2lProperties${c}`]={value:new i(m.normal_scale,m.roughness,m.roughness_offset??0)}}if(h.fragmentShader=h.fragmentShader.replace("#include <map_pars_fragment>",`
      #include <map_pars_fragment>
      uniform sampler2D m2lKeep;
      uniform vec2 m2lOrigin;
      uniform vec2 m2lMaskExtent;
      uniform vec2 m2lMaskOrigin;
      uniform float m2lUVScale;
      uniform vec2 m2lBaseScale;
      ${l?Uu:""}
      ${r.map((c,m)=>`uniform sampler2D m2lPhoto${m}; uniform vec2 m2lScale${m};`).join(`
`)}
      ${n.map((c,m)=>c?`uniform sampler2D m2lData${m}; uniform vec3 m2lProperties${m};`:"").join(`
`)}
      ${u?Au:""}
      ${u?"vec3 m2lNormal = vec3(0.0, 0.0, 1.0); float m2lGloss = 1.0;    // (without a map yet: the tile image's)":""}
    `).replace("#include <map_fragment>",`
      #ifdef USE_MAP
        // The original tile keeps its mesh UV; masks and photos take the whole tile's (kn5 v is negated).
        vec2 m2lTile = vMapUv / m2lUVScale;
        vec4 m2lWeights = texture2D(m2lKeep, (m2lTile + m2lMaskOrigin) / m2lMaskExtent);
        vec3 m2lColour = ${g}.rgb * m2lWeights.a;
        ${u?`m2lNormal = vec3(0.0, 0.0, m2lWeights.a);
        m2lGloss = m2lWeights.a;`:""}
        ${r.map((c,m)=>`m2lColour += ${o.images[m].variation?"m2lVary":"texture2D"}(m2lPhoto${m}, (m2lTile + m2lOrigin) * m2lScale${m}).rgb * m2lWeights.${s[m]};`).join(`
`)}
        ${u?r.map((c,m)=>n[m]?`
          vec4 m2lPacked${m} = ${o.images[m].variation?`m2lVaryData(m2lPhoto${m}, m2lData${m},`:`texture2D(m2lData${m},`} (m2lTile + m2lOrigin) * m2lScale${m});
          vec3 m2lNormal${m} = m2lPacked${m}.xyz * 2.0 - 1.0;
          m2lNormal${m}.xy *= m2lProperties${m}.x;
          m2lNormal += normalize(m2lNormal${m}) * m2lWeights.${s[m]};
          m2lGloss += (1.0 - clamp(m2lProperties${m}.z + m2lPacked${m}.a * m2lProperties${m}.y, 0.0, 1.0)) * m2lWeights.${s[m]};
        `:`
          m2lNormal += vec3(0.0, 0.0, m2lWeights.${s[m]});
          m2lGloss += ${na(o.images[m].properties).toFixed(8)} * m2lWeights.${s[m]};
        `).join(`
`):""}
        diffuseColor *= vec4(m2lColour, 1.0);
      #endif
    `),u)h.fragmentShader=h.fragmentShader.replace("#include <specularmap_fragment>","float specularStrength = m2lGloss;").replace("#include <normal_fragment_maps>",`mat3 m2lFrame = m2lTangentFrame(-vViewPosition, normal, vMapUv);
          normal = normalize(m2lFrame * normalize(m2lNormal));`)},e.customProgramCacheKey=()=>"map2lap-splat-8-"+Number(u)+Number(!!o.base_scale)+Number(!!o.base_variation)+s.map((h,c)=>h+Number(!!o.images[c].variation)+Number(!!n[c])+(u&&!n[c]?na(o.images[c].properties).toFixed(8):"")).join(""),e.needsUpdate=!0}var Au=`
  mat3 m2lTangentFrame(vec3 eye, vec3 normal, vec2 uv) {
    vec3 dx = dFdx(eye), dy = dFdy(eye);
    vec2 sx = dFdx(uv), sy = dFdy(uv);
    vec3 py = cross(dy, normal), px = cross(normal, dx);
    vec3 t = py * sx.x + px * sy.x, b = py * sx.y + px * sy.y;
    float length2 = max(dot(t, t), dot(b, b));
    float scale = length2 > 0.0 ? inversesqrt(length2) : 0.0;
    return mat3(t * scale, b * scale, normal);
  }
`,C=`
  float m2lHash(vec2 p) { return fract(sin(dot(p, vec2(0.317, 0.819))) * 43758.5453); }
  float m2lNoise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    return mix(mix(m2lHash(cell), m2lHash(cell + vec2(1.0, 0.0)), f.x),
               mix(m2lHash(cell + vec2(0.0, 1.0)), m2lHash(cell + vec2(1.0)), f.x), f.y);
  }
`,_=1.6,Uu=`
  varying vec2 m2lWorldXZ;
  uniform float m2lNoiseFrequency;
  ${C}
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
`,wd=`
  ${C}
  void m2lVaryPair(sampler2D photo, sampler2D normals, vec2 at, vec2 uv, vec2 dx, vec2 dy, out vec3 colour, out vec2 normal) {
    float l = m2lNoise(at * ${_.toFixed(4)}) * 8.0;
    float i = floor(l), f = fract(l);
    vec2 a = uv + sin(vec2(3.0, 7.0) * i), b = uv + sin(vec2(3.0, 7.0) * (i + 1.0));
    vec4 ca = textureGrad(photo, a, dx, dy), cb = textureGrad(photo, b, dx, dy);
    float weight = smoothstep(0.2, 0.8, f - 0.1 * dot(ca - cb, vec4(1.0)));
    colour = mix(ca, cb, weight).rgb;
    normal = mix(textureGrad(normals, a, dx, dy).rg, textureGrad(normals, b, dx, dy).rg, weight);
  }
  void m2lVaryStacked(sampler2DArray photos, sampler2DArray normals, vec2 at, vec3 uv, vec2 dx, vec2 dy, out vec3 colour, out vec2 normal) {
    float l = m2lNoise(at * ${_.toFixed(4)}) * 8.0;
    float i = floor(l), f = fract(l);
    vec3 a = uv + vec3(sin(vec2(3.0, 7.0) * i), 0.0), b = uv + vec3(sin(vec2(3.0, 7.0) * (i + 1.0)), 0.0);
    vec4 ca = textureGrad(photos, a, dx, dy), cb = textureGrad(photos, b, dx, dy);
    float weight = smoothstep(0.2, 0.8, f - 0.1 * dot(ca - cb, vec4(1.0)));
    colour = mix(ca, cb, weight).rgb;
    normal = mix(textureGrad(normals, a, dx, dy).rg, textureGrad(normals, b, dx, dy).rg, weight);
  }
`;function Sd(e,t,r,o){e.onBeforeCompile=(n)=>{Object.assign(n.uniforms,{m2lBase:{value:t},m2lKeep:{value:r},m2lScale:{value:o}}),n.fragmentShader=n.fragmentShader.replace("#include <map_pars_fragment>",`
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
    `)},e.customProgramCacheKey=()=>"map2lap-colour-blend-1",e.needsUpdate=!0}function Ed(e,t){e.onBeforeCompile=(r)=>{r.uniforms.m2lScale={value:new a(...t)},r.vertexShader=r.vertexShader.replace("#include <common>",`#include <common>
varying vec3 m2lPosition;`).replace("#include <worldpos_vertex>",`#include <worldpos_vertex>
m2lPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`),r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 m2lPosition;
uniform vec2 m2lScale;`).replace("#include <map_fragment>",`
        #ifdef USE_MAP
          diffuseColor *= texture2D(map, m2lPosition.xz * m2lScale);
        #endif
      `)},e.customProgramCacheKey=()=>"map2lap-world-colour-1",e.needsUpdate=!0}
export{De,bd,un,xe,ta,_u,qo,yd,Ru,ku,na,vd,xd,Au,Uu,wd,Sd,Ed};
