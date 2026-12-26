import * as THREE from "three";
import {landNet,netHeights} from "../../studio/landNet";
import type {TerrainOptions} from "../../studio/landscape";
import type {RoadGuide} from "../../studio/road";
import type {InstanceCell} from "../../studio/sceneryBatches";

/** Seconds each step takes from the road to the rim. The land is usable as soon as it is there, so the wait itself never gets longer. */
const SPREAD_S=.7, RISE_S=.7, COVER_S=.9;
/** Land in sight gives way more quickly, so that little of it is left when the new one arrives. */
const LEAVE_S=.45;
/** How far a step has to be before the next one follows it outwards. */
const LEAD=.4;
/** Space has only a narrow deck. Its net reaches this far around the road and goes out with it. */
const OPEN_M=140;
const out=(t:number)=>1-(1-Math.min(1,t))**2.2, smooth=(t:number)=>{ const u=Math.min(1,t); return u*u*(3-2*u); };

function netMaterial(reach:number,ink:THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms:{reach:{value:reach},spread:{value:0},risen:{value:-reach},covered:{value:-1},pulse:{value:-reach},ink:{value:ink}},
    vertexShader:`
      attribute float road;
      attribute float height;
      uniform float reach,risen;
      varying vec2 cell;
      varying float far;
      varying float wave;
      void main() {
        cell=uv;
        far=road;
        float t=clamp((risen-road)/(.4*reach),0.,1.);
        wave=4.*t*(1.-t);
        vec3 p=position;
        p.y=mix(p.y,height,t*t*(3.-2.*t));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float reach,spread,covered,pulse;
      uniform vec3 ink;
      varying vec2 cell;
      varying float far;
      varying float wave;
      float ring(float at,float wide) { float x=(far-at)/(wide*reach); return exp(-x*x); }
      void main() {
        if (far<covered || far>spread) discard;
        vec2 pixel=max(fwidth(cell),vec2(.0001));
        vec2 edge=abs(fract(cell+.5)-.5)/pixel;
        vec2 lines=(1.-smoothstep(vec2(.2),vec2(1.2),edge))*(1.-smoothstep(vec2(.25),vec2(.7),pixel));
        float line=max(lines.x,lines.y);
        float glow=min(1.,ring(spread,.07)*step(spread,.999*reach)+.6*ring(pulse,.09)+.7*wave);
        float rim=1.-smoothstep(.75*reach,reach,far)*.7;
        gl_FragColor=vec4(ink,rim*(.035+.10*glow+line*(.42+.55*glow)));
        #include <colorspace_fragment>
      }`,
    // Behind the road, which stays in sight while the net is still flat. The blending is spelled out since a material that is not
    // transparent is drawn before the road and would not blend otherwise.
    side:THREE.DoubleSide,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,
    blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
  });
}

/** The land comes into sight in three waves from the road outwards: a flat net, which the page can draw at once; its hills, when the
 * worker has shaped the land; and the finished land, which lays itself over the net. old: land in sight that another one replaces. It
 * opens from the road outwards onto a net of its own shape, which then takes the new one. Undefined without a road and for people
 * who want no motion. */
export function studioReveal(canvas:HTMLCanvasElement,surface:RoadGuide,settings:TerrainOptions,old?:{land:THREE.BufferGeometry;settings:TerrainOptions}) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const net=landNet(surface,Math.max(...[settings,old?.settings ?? settings].map(s=>s.form==="space" ? OPEN_M : s.width)));
  if (!net?.cells.length) return;
  const {grid,distance,level,cells}=net, {x0,z0,step:pitch,nx,nz}=grid;
  let leaving=old && netHeights({positions:old.land.getAttribute("position").array as Float32Array,triangles:old.land.getIndex()!.array as Uint32Array},grid);
  let reach=0;
  for (const i of cells) reach=Math.max(reach,distance[i]);
  const position=new Float32Array(3*nx*nz), uv=new Float32Array(2*nx*nz);
  const used=new Set(cells);
  for (let i=0;i<nx*nz;i++) {
    // The camera fits to all points. Those beside the land join one that is on it.
    const at=used.has(i) ? i : cells[0], a=at%nx, b=Math.floor(at/nx);
    position.set([x0+a*pitch,leaving && !Number.isNaN(leaving[at]) ? leaving[at] : level[at],z0+b*pitch],3*i);
    uv.set([a,b],2*i);
  }
  const geometry=new THREE.BufferGeometry(), height=new THREE.BufferAttribute(level.slice(),1);
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setAttribute("road",new THREE.BufferAttribute(distance,1));
  geometry.setAttribute("height",height);
  geometry.setIndex(new THREE.BufferAttribute(cells,1));
  geometry.computeBoundingBox();
  const accent=new THREE.Color(getComputedStyle(canvas).getPropertyValue("--accent").trim());
  const material=netMaterial(reach,accent), mesh=new THREE.Mesh(geometry,material), {uniforms}=material;
  mesh.renderOrder=-1;
  mesh.frustumCulled=false;
  let last:number|undefined, clock=0, spread=0, rise=0, cover=0, shaped=false, there=false, covered=-1;
  return {
    mesh,geometry,grid,
    /** The land's own shader mixes the colours of pictures, not of light. */
    ink:accent.clone().convertLinearToSRGB(),
    /** Metres over which the edge of the land glows. */
    edge:.05*reach,
    /** The finished land shows from the road up to `to`, and the one before it from `from` outwards, in metres. */
    get shown() { return there || !leaving ? {from:0,to:covered} : {from:uniforms.spread.value as number,to:Infinity}; },
    /** Whether the finished land is still to come. */
    get waits() { return !there; },
    get shaped() { return shaped; },
    get stage() { return cover ? "cover" : rise ? "rise" : "spread"; },
    /** Whether the ground below a cell of the scenery is still open. */
    bare:({x,z}:InstanceCell)=>{
      const i=Math.max(0,Math.min(nx-1,Math.round((x-x0)/pitch))), j=Math.max(0,Math.min(nz-1,Math.round((z-z0)/pitch)));
      const d=distance[j*nx+i];
      return there || !leaving ? d>covered : d<uniforms.spread.value;
    },
    /** The heights of the finished land at the points of the net. Beside the land they keep their level. */
    rise(heights:Float32Array) {
      heights.forEach((h,i)=>{ if (!Number.isNaN(h)) height.array[i]=h; });
      height.needsUpdate=true;
      shaped=true;
    },
    cover() { there=true; },
    /** Revisit the same land from Layout. Keep the risen heights and start with the flat net again. */
    restart() {
      if (leaving) {
        leaving=undefined;
        for (let i=0;i<level.length;i++) position[3*i+1]=level[used.has(i) ? i : cells[0]];
        geometry.attributes.position.needsUpdate=true;
        geometry.computeBoundingBox();
      }
      mesh.visible=true;
      last=undefined;
      clock=spread=rise=cover=0;
      covered=-1;
    },
    /** One frame. False once the land covers the net. */
    step(now:number,ready=true) {
      // Handing the models to the graphics card can hold up a frame. The waves wait for it instead of jumping ahead.
      const s=Math.min(.05,last===undefined ? 0 : (now-last)/1000);
      last=now;
      clock+=s;
      spread+=s/(leaving ? LEAVE_S : SPREAD_S);
      if (shaped && spread>LEAD) rise+=s/RISE_S;
      if (there && ready && rise>LEAD) cover+=s/COVER_S;
      covered=cover ? 1.02*reach*smooth(cover) : -1;
      uniforms.spread.value=reach*out(spread);
      uniforms.risen.value=1.4*reach*out(rise);
      uniforms.covered.value=covered;
      // While the worker is still busy, a ring goes on running outwards.
      uniforms.pulse.value=rise ? -reach : reach*(1.3*(clock/1.5%1)-.15);
      return cover<1;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
