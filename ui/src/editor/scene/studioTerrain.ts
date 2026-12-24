import * as THREE from "three";
import {MeshBVH} from "three-mesh-bvh";
import type {Shell} from "../../studio/designShells";
import {studioWorker} from "../../studio/offline";
import {visibleLayers,type LayerMask} from "../../studio/sceneryBatches";
import type {FastDesign} from "../../studio/fastDesign";
import type {TerrainOptions} from "../../studio/landscape";
import {roadFinish} from "./studioMaterials";
import {roadGroups,type Paving} from "../../studio/streetPaving";
import type {RoadGuide} from "../../studio/road";
import type {Floor,Surroundings} from "../../studio/import/surroundings";
import type {ObjectJob,PaintJob,StrewnObjects,TerrainJob,TerrainMesh,TerrainResult,Sown,Wild} from "../../studio/terrain.worker";
import {guestKey,type Guest} from "../../studio/objects/glbModel";
import {fetchGuests} from "../../studio/objects/modelStore";
import type {Picked} from "../../studio/objects/generated";
import type {Layout} from "../../studio/layout";
import {studioPicker} from "./studioPicker";
import {settled,type ModelRef,type Objects} from "../../studio/objects/objects";
import {studioObjects,type OwnObjects} from "./studioObjects";
import type {ScatterOptions} from "../tools/scatter";
import type {Vec} from "../../studio/curves";
import {requests} from "../../studio/objects/requests";
import type {Strewn} from "../../studio/objects/useGroupBrush";
import {worlds} from "../../designCatalog";
import {colours,PLANET_DETAIL,rimColours} from "../../studio/terrainPalette";
import {studioShells} from "./studioShells";
import {studioScenery} from "./studioScenery";
import {studioRoadLights} from "./studioRoadLights";
import {dampness} from "../../studio/songRules.json";

declare const STUDIO_TERRAIN_WORKER:string;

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
    uniforms:{detail:{value:detail},heights:{value:new THREE.Vector2()},plan:{value:false},night:{value:false},
      palette:{value:colours.plain.map(()=>new THREE.Color())},pattern:{value:0},
      tileCount:{value:0},metres:{value:new THREE.Vector4(1,1,1,1)},wallMetres:{value:0},
      soilR:{value:detail},soilG:{value:detail},soilB:{value:detail},soilA:{value:detail},wall:{value:detail},
      normalR:{value:detail},normalG:{value:detail},normalB:{value:detail},normalA:{value:detail},normalWall:{value:detail},
      shade:{value:shade},bounds:{value:new THREE.Vector4()}},
    vertexShader:`
      attribute float verge;
      attribute vec4 weights;
      varying vec4 layers;
      varying vec3 p;
      varying vec3 n;
      varying float d;
      void main() {
        p=position;
        n=normal;
        d=verge;
        layers=weights;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        // The underside needs a few extra depth units when the entire track spans kilometres.
        if (verge<0.) gl_Position.z+=gl_Position.w*.000002;
      }`,
    fragmentShader:`
      uniform sampler2D detail;
      uniform sampler2D shade;
      uniform sampler2D soilR,soilG,soilB,soilA,wall;
      uniform sampler2D normalR,normalG,normalB,normalA,normalWall;
      uniform int tileCount;
      uniform vec4 metres;
      uniform float wallMetres;
      varying vec4 layers;
      uniform vec4 bounds;
      uniform vec3 palette[4];
      uniform int pattern;
      uniform vec2 heights;
      uniform bool plan;
      uniform bool night;
      varying vec3 p;
      varying vec3 n;
      varying float d;
      void main() {
        vec3 up=normalize(n);
        float level=clamp((p.y-heights.x)/heights.y,0.,1.);
        float meadows=texture2D(detail,p.xz/9200.).r;
        float grain=texture2D(detail,p.xz/710.).r;
        float flecks=texture2D(detail,p.xz/54.).r;
        vec3 relief=vec3(0.);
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
        if (tileCount>0 && d>=0.) {
          vec3 soil=sRGBTransferOETF(texture2D(soilR,p.xz/metres.r)).rgb;
          if (tileCount==4) {
            soil=soil*layers.r+sRGBTransferOETF(texture2D(soilG,p.xz/metres.g)).rgb*layers.g
              +sRGBTransferOETF(texture2D(soilB,p.xz/metres.b)).rgb*layers.b
              +sRGBTransferOETF(texture2D(soilA,p.xz/metres.a)).rgb*layers.a;
            // DirectX scans encode +U to the right and -V upwards. Keep the same metre scale
            // and weights as the diffuse photos rather than varying the slope material choice.
            vec2 bumps=texture2D(normalR,p.xz/metres.r).rg*layers.r+texture2D(normalG,p.xz/metres.g).rg*layers.g
              +texture2D(normalB,p.xz/metres.b).rg*layers.b+texture2D(normalA,p.xz/metres.a).rg*layers.a;
            relief.xz=(bumps*2.-1.)*vec2(1.,-1.);
          } else if (layers.a>0.) {
            soil=layers.rgb*mix(vec3(1.),soil,${PLANET_DETAIL});
          }
          colour=soil*(.82+.14*level+.21*meadows+.12*(grain-.5));
          if (wallMetres>0.) {
            vec2 uvX=vec2(p.x*sign(up.z),-p.y)/wallMetres;
            vec2 uvZ=vec2(-p.z*sign(up.x),-p.y)/wallMetres;
            float axis=smoothstep(-.18,.18,abs(up.x)-abs(up.z));
            float steep=1.-smoothstep(.51,.72,up.y);
            vec3 face=mix(texture2D(wall,uvX).rgb,texture2D(wall,uvZ).rgb,axis);
            vec2 dx=texture2D(normalWall,uvX).rg*2.-1.,dz=texture2D(normalWall,uvZ).rg*2.-1.;
            vec3 bumps=mix(vec3(dx.x*sign(up.z),dx.y,0.),vec3(0.,dz.y,-dz.x*sign(up.x)),axis);
            relief=mix(relief,bumps,steep);
            colour=mix(colour,face,steep);
          }
        }
        vec3 lit=normalize(up+relief-up*dot(relief,up));
        float sun=dot(lit,normalize(vec3(-.72,.74,-.45)));
        colour*=vec3(.54,.60,.67)+vec3(.80,.76,.61)*max(0.,sun);
        colour*=1.-texture2D(shade,(p.xz-bounds.xy)/bounds.zw).r;
        if (night) {
          vec3 moonlight=colour*vec3(.19,.27,.46);
          colour=pattern==1 ? mix(moonlight,colour,smoothstep(.22,.55,colour.r-colour.g)) : moonlight;
        }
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
function soilGeometry({positions,rim,hull,tint}:TerrainMesh,bottom:number) {
  if (hull) {
    const geometry=new THREE.BufferGeometry(),colours=new Float32Array(hull.position.length);
    const colour=hull.material.colour!.slice(0,3);
    for (let i=0;i<colours.length;i+=3) colours.set(colour,i);
    geometry.setAttribute("position",new THREE.BufferAttribute(hull.position,3));
    geometry.setAttribute("normal",new THREE.BufferAttribute(hull.normal,3));
    geometry.setAttribute("color",new THREE.BufferAttribute(colours,3));
    geometry.setIndex(new THREE.BufferAttribute(hull.indices,1));
    return geometry;
  }
  const pos=new Float32Array(rim.length*9), colours=rimColours(rim,tint);
  const indices=new Uint32Array(rim.length*12);
  for (let i=0;i<rim.length;i++) {
    const j=rim[i]*3, x=positions[j], y=positions[j+1], z=positions[j+2];
    pos.set([x,y,z, x,y-1.6,z, x,bottom,z],i*9);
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
export function studioTerrain(canvas:HTMLCanvasElement,renderer:THREE.WebGLRenderer,changed:()=>void,failed:()=>void) {
  const worker=studioWorker("terrain",typeof STUDIO_TERRAIN_WORKER==="undefined" ? undefined : STUDIO_TERRAIN_WORKER);
  const group=new THREE.Group(), detail=grassDetail();
  const scenery=studioScenery(renderer), own=studioObjects(renderer), strewn=studioScenery(renderer);
  let sky:THREE.Texture|null=null;
  const road=new THREE.MeshPhongMaterial({side:THREE.DoubleSide,polygonOffset:true,polygonOffsetUnits:1});
  const finishes=[road];
  const glows=studioRoadLights();
  glows.bind(road);
  let sources:TerrainResult["sources"]=[], shining:number[][]=[];
  group.add(glows.bulbs);
  let streets:Paving[]|undefined,painted:Shell[]=[];
  const {scans}=scenery.paints;
  const top=new THREE.Mesh(new THREE.BufferGeometry(),groundMaterial(detail,new THREE.DataTexture()));
  const soil=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  const lane=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshPhongMaterial({side:THREE.DoubleSide}));
  const shells=studioShells(scenery.paints);
  const verges=studioShells(scenery.paints);
  group.add(top,soil,lane,scenery.group,own.group,strewn.group,shells.group,verges.group);
  group.visible=false;
  type Request={surface:RoadGuide;opened?:Surroundings;settings:TerrainOptions;memoryGb:number;design?:FastDesign};
  let last:Request|null=null, waiting:Request|null=null, busy=false;
  let ownShade:Uint8Array|undefined;
  let layers:LayerMask[]=[],shadowPixels:Uint8Array=new Uint8Array(0);
  // Only fitted structures change the terrain boundary or the road-attached meshes.
  const layout=(d?:FastDesign)=>d?.roadside ?
    [d.world,!!d.hidden?.includes("pits"),!!d.hidden?.includes("tunnels"),!!d.hidden?.includes("gates"),
      !!d.hidden?.includes("edges")].join() : undefined;
  function samePlacement(next:Request) {
    return last && last.surface===next.surface && last.opened===next.opened && last.settings===next.settings && last.memoryGb===next.memoryGb &&
      last.design?.world===next.design?.world && last.design?.seed===next.design?.seed &&
      last.design?.density===next.design?.density && last.design?.densityBase===next.design?.densityBase &&
      last.design?.layerDensity===next.design?.layerDensity && layout(last.design)===layout(next.design);
  }
  function showLayers() {
    const hidden=last?.design?.hidden;
    const {count,trees}=visibleLayers(ownShade?.length===shadowPixels.length ? [...layers,{trees:0,count:0,shade:ownShade}] : layers,shadowPixels,hidden);
    top.material.uniforms.shade.value.needsUpdate=true;
    scenery.hide(hidden);
    if (now) wild.show({...now,hidden:Uint8Array.from(now.layers,l=>Number(!!l && !!hidden?.includes(l)))});
    verges.hide(hidden);
    const lights=sources.filter(s=>!s.layer || !hidden?.includes(s.layer)).flatMap(s=>s.lights);
    const design=last?.design;
    const wet=design && worlds[design.world].road.wet;
    shining=lights;
    // On an opened track they shine together with the lamps of its own tunnels.
    if (!last?.opened) {
      glows.update(lights,wet ? design?.world==="favelas" ? dampness : 1 : 0);
      canvas.dataset.roadLights=String(lights.length);
    }
    canvas.dataset.instances=String(count);
    canvas.dataset.trees=String(trees);
    changed();
  }
  function send(next:Request) {
    const {surface,opened,settings,memoryGb,design}=next;
    // The design also selects soil masks and forest clearings with Roadside off.
    const reuse=last && last.design?.world===design?.world && surface===last.surface && last.settings.width===settings.width &&
      ("enabled" in last.settings ? last.settings.form : null)===("enabled" in settings ? settings.form : null) &&
      (settings.form!=="favelas" || last.settings.seed===settings.seed) &&
      layout(last.design)===layout(design);
    const {parts,length,paint,line,pits,looks,drawn}=surface, guide=reuse ? undefined : {parts,length,paint,line,pits,looks,drawn};
    worker.postMessage({on:!!opened,opened:last?.opened===opened ? undefined : opened,surface:guide,settings,memoryGb,design} satisfies TerrainJob);
    top.visible=soil.visible=!opened;
    last=next;
    busy=true;
  }
  /** The author's objects, as the view was last asked to show them. placed: hears which of them are hidden. */
  type Furnish={objects:Objects|undefined;cleared:Layout["cleared"];placed:(hidden:ReadonlySet<number>,missing:string[],landscape:number)=>void;floor?:Floor};
  let sentFloor:Floor|undefined;
  let wanted:Furnish|null=null, asked=0, answered=0, stale=false;
  const lent=new Map<string,Guest>();
  /** The models that the worker does not have yet. */
  async function lend(refs:readonly ModelRef[]=[]) {
    let guests:Guest[];
    try { guests=await fetchGuests({models:[...refs],rows:[]}); }
    catch { guests=refs.map(m=>lent.get(m.id) ?? {...m,metres:1,anchor:[0,0,0],solid:false,building:false}); }
    const fresh=guests.filter(g=>lent.get(g.id)!==g);
    for (const guest of fresh) lent.set(guest.id,guest);
    return fresh;
  }
  /** Ask for them once the last answer is in and all models are here, so a drag never builds up a queue. */
  async function furnish() {
    if (asked!==answered || !wanted) { stale=true; return; }
    stale=false;
    const {objects,cleared,floor}=wanted, turn=++asked;
    canvas.dataset.objects="pending";
    const fresh=await lend(objects?.models);
    if (closed) return;
    worker.postMessage({objects,cleared,guests:fresh,turn,floor:floor===sentFloor ? undefined : floor} satisfies ObjectJob);
    sentFloor=floor;
  }
  let closed=false;
  type Stroke={path:readonly Vec[];options:ScatterOptions;/** Reads the land around it on an opened track. */read?:()=>Promise<Surroundings>};
  let sentBrushed:Surroundings|undefined;
  const strokes=requests<Stroke,Strewn>((job,turn)=>{ void (async ()=>{
    const {path,options,read}=job, floor=await read?.(), fresh=await lend(options.entries.map(e=>({id:e.model,name:""})));
    if (closed) return;
    worker.postMessage({strew:{path,options,off:last?.design?.hidden},guests:fresh,turn,floor:floor===sentBrushed ? undefined : floor} satisfies PaintJob);
    sentBrushed=floor;
  })(); });
  const showStrewn=(on:boolean)=>{ strewn.group.visible=on; if (!on) canvas.dataset.strewn="0"; changed(); };
  /** The plants of a stroke. Those of one that was dropped meanwhile stay out of view. */
  function sprouted({turn,objects,limited,packet,models,scans:pictures}:StrewnObjects) {
    strewn.load(models,pictures);
    const wantedStill=strokes.expects(turn);
    if (wantedStill) { strewn.place(packet); canvas.dataset.strewn=String(objects.rows.length); showStrewn(true); }
    strokes.answer(turn,{objects,limited,gone:objects.models.filter(m=>lent.get(m.id) && !lent.get(m.id)!.glb).map(m=>lent.get(m.id)!.name || m.id.slice(0,8))});
    if (!objects.rows.length) strokes.release();
  }
  let report={hidden:new Set<number>() as ReadonlySet<number>,missing:[] as string[]};
  const tell=()=>wanted?.placed(report.hidden,report.missing,now?.turn ?? 0);
  /** What the design placed, for clicking. */
  let now:Wild|null=null;
  const wild=studioPicker();
  group.add(wild.lines);
  function sow({packet,layers:masks,shadows,sources:lit,wild:next}:Sown) {
    const {pixels,width,height}=shadows, {shade}=top.material.uniforms;
    shade.value.dispose();
    const map=new THREE.DataTexture(pixels,width,height,THREE.RedFormat);
    map.magFilter=map.minFilter=THREE.LinearFilter;
    layers=masks; sources=lit; shadowPixels=pixels; shade.value=map;
    scenery.place(packet);
    const other=now?.turn!==next.turn;
    now=next;
    if (other) tell();
  }
  function furnished(data:OwnObjects) {
    own.show(data);
    // Only now the plants of the last stroke are drawn as the author's.
    if (strokes.resting && data.turn===asked && !stale) { showStrewn(false); strokes.release(); }
    ownShade=data.shade;
    if (shadowPixels.length) showLayers();
    const hidden=new Set([...data.ids].filter((_,i)=>data.hidden[i]));
    report={hidden,missing:[...lent.values()].filter(g=>!g.glb && data.names.includes(guestKey(g.id))).map(g=>g.name)};
    tell();
    if (data.turn===asked) answered=asked;
    canvas.dataset.objects=stale || answered!==asked ? "pending" : String(data.packet.count);
    if (stale) void furnish();
    changed();
  }
  worker.onmessage=({data}:MessageEvent<TerrainResult|{own:OwnObjects}|{sown:Sown}|{strewn:StrewnObjects}|null>)=>{
    if (!data) { failed(); return; }
    if ("own" in data) { furnished(data.own); return; }
    if ("strewn" in data) { sprouted(data.strewn); return; }
    // A landscape on its way already leaves out the same places.
    if ("sown" in data) { if (!busy) { sow(data.sown); showLayers(); } return; }
    // The worker sends each model once. Retain the assets even when a newer edit supersedes this frame.
    if (data.reset) {
      shells.clear();
      verges.clear();
      scenery.reset();
    }
    scenery.load(data.models,data.scans,data.sky);
    wild.learn(data.shapes,data.models);
    if (data.verges) {
      verges.update(data.verges);
      painted=data.verges.filter(v=>v.name.startsWith("painted_"));
      canvas.dataset.verges=String(data.verges.length);
    }
    // A queued density edit can reuse this exact shell even if this landscape is superseded.
    if (data.shells) {
      shells.update(data.shells);
      canvas.dataset.shells=String(data.shells.filter(s=>s.collision).length);
    }
    if (waiting) {
      const next=waiting;
      waiting=null;
      if (!samePlacement(next)) { send(next); return; }
      last=next;
    }
    sky=data.sky ? scans.get(data.sky) ?? null : null;
    canvas.dataset.sky=data.sky ?? "daylight";
    roadFinish(road,scans,data.road);
    streets=data.road?.variants ? data.streets : undefined;
    const variants=streets ? data.road!.variants! : [];
    while (finishes.length>1+variants.length) finishes.pop()!.dispose();
    variants.forEach((tile,i)=>{
      const material=finishes[i+1] ??= new THREE.MeshPhongMaterial({side:THREE.DoubleSide,polygonOffset:true,polygonOffsetUnits:1});
      glows.bind(material);
      roadFinish(material,scans,{...tile,wet:data.road?.wet});
    });
    lane.visible=!!data.lane;
    lane.geometry.dispose();
    lane.geometry=new THREE.BufferGeometry();
    if (data.lane) {
      const {position,normal,uv,indices}=data.lane;
      lane.geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
      lane.geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
      lane.geometry.setAttribute("normal",new THREE.BufferAttribute(normal,3));
      lane.geometry.setIndex(new THREE.BufferAttribute(indices,1));
      const pit=data.road?.pit ?? "pit";
      lane.material.map=scans.get(pit)!;
      lane.material.map.colorSpace=THREE.SRGBColorSpace;
      lane.material.normalMap=scans.get(pit+"_nm") ?? null;
      lane.material.normalScale.set(1,-1);
    }
    const world=last?.design?.world ?? "plain";
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(data.positions,3));
    geometry.setAttribute("verge",new THREE.BufferAttribute(data.distances,1));
    // Four photos need blend weights. Single-photo planets use the same attribute for display RGB.
    const surface=data.weights ?? data.tint ?? new Float32Array(data.distances.length*4);
    geometry.setAttribute("weights",new THREE.BufferAttribute(surface,4,!!data.tint));
    geometry.setIndex(new THREE.BufferAttribute(data.triangles,1));
    if (data.normal) geometry.setAttribute("normal",new THREE.BufferAttribute(data.normal,3));
    else geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox!;
    const uniforms=top.material.uniforms;
    const tiles=data.skin?.layers ?? [];
    uniforms.tileCount.value=tiles.length;
    const normalMaps=[uniforms.normalR,uniforms.normalG,uniforms.normalB,uniforms.normalA];
    [uniforms.soilR,uniforms.soilG,uniforms.soilB,uniforms.soilA].forEach((sampler,i)=>{
      normalMaps[i].value=scans.get(tiles[i]?.normal ?? "") ?? detail;
      // The runoff shares the exact same diffuse scan. Sample it in linear
      // space for both materials, then match the terrain palette's display RGB.
      sampler.value=scans.get(tiles[i]?.texture) ?? detail;
      if (sampler.value!==detail) sampler.value.colorSpace=THREE.SRGBColorSpace;
      uniforms.metres.value.setComponent(i,tiles[i]?.metres ?? 1);
    });
    uniforms.normalWall.value=scans.get(data.skin?.cliff?.normal ?? "") ?? detail;
    uniforms.wallMetres.value=data.skin?.cliff?.metres ?? 0;
    uniforms.wall.value=data.skin?.cliff ? scans.get(data.skin.cliff.texture)! : detail;
    if (!last?.opened) uniforms.heights.value.set(min.y,Math.max(15,max.y-min.y));
    colours[world].forEach((colour,i)=>uniforms.palette.value[i].setHex(colour,THREE.LinearSRGBColorSpace));
    const pattern=world==="plain" ? undefined : worlds[world].terrain.pattern;
    uniforms.pattern.value=pattern ? {lava:1,ocean:2,city:3,desert:4}[pattern] : 0;
    if (!last?.opened) uniforms.bounds.value.set(min.x,min.z,max.x-min.x,max.z-min.z);
    sow(data);
    top.geometry.dispose();
    top.geometry=geometry;
    soil.geometry.dispose();
    // Finished land has no cut edge.
    soil.geometry=last?.opened ? new THREE.BufferGeometry() : soilGeometry(data,min.y-6);
    group.visible=true;
    busy=false;
    canvas.dataset.terrain="ready";
    canvas.dataset.design=world;
    canvas.dataset.memoryGb=String(last!.memoryGb);
    showLayers();
  };
  worker.onerror=failed;
  /** The land with the painted ground in it, indexed for rays. Built when the brush first asks for it. */
  let picked:{geometry:THREE.BufferGeometry;tree:MeshBVH}|undefined;
  function pick(ray:THREE.Ray) {
    if (!group.visible) return null;
    if (picked?.geometry!==top.geometry) {
      const land=top.geometry.getAttribute("position").array as Float32Array,index=top.geometry.getIndex()!.array;
      const parts=painted.flatMap(shell=>shell.parts),position=new Float32Array(parts.reduce((n,p)=>n+p.position.length,land.length));
      const triangles=new Uint32Array(parts.reduce((n,p)=>n+p.indices.length,index.length));
      position.set(land); triangles.set(index);
      let vertex=land.length,corner=index.length;
      for (const part of parts) {
        position.set(part.position,vertex);
        for (const i of part.indices) triangles[corner++]=i+vertex/3;
        vertex+=part.position.length;
      }
      const geometry=new THREE.BufferGeometry().setAttribute("position",new THREE.BufferAttribute(position,3));
      geometry.setIndex(new THREE.BufferAttribute(triangles,1));
      picked={geometry:top.geometry,tree:new MeshBVH(geometry)};
    }
    return picked!.tree.raycastFirst(ray,THREE.DoubleSide)?.point ?? null;
  }
  return {
    group,top,pick,own,wild,
    /** What the author would take up: the models of generated objects and how they stand. Those of an earlier landscape are left out. */
    picked(ids:readonly number[]):(Picked & {number:number})[] {
      return ids.flatMap(number=>{
        const i=now?.ids.indexOf(number) ?? -1;
        if (i<0) return [];
        const [x,,y,yaw,scale]=now!.poses.subarray(5*i,5*i+5);
        return [{number,id:now!.models[i],pose:settled({x,y,turn:yaw*180/Math.PI,raise:now!.raise[i],scale})}];
      });
    },
    /** The generated objects at a place that a test accepts, but those of a layer that is switched off. */
    wildAt(inside:(p:{x:number;y:number})=>boolean) {
      const off=last?.design?.hidden;
      return now ? [...now.ids].filter((_,i)=>!off?.includes(now!.layers[i]!) && inside({x:now!.poses[5*i],y:now!.poses[5*i+2]})) : [];
    },
    objects(objects:Objects|undefined,cleared:Layout["cleared"],placed:Furnish["placed"],floor?:Floor) {
      if (wanted?.objects===objects && wanted?.cleared===cleared && wanted?.floor===floor || !wanted && !objects && !cleared) { if (wanted) wanted.placed=placed; else wanted={objects,cleared,placed,floor}; return; }
      wanted={objects,cleared,placed,floor};
      void furnish();
    },
    strew(stroke:Stroke,keep:boolean) { return strokes.ask(stroke,keep); },
    /** Take the plants of the brush out of view, but for those of a finished stroke that the author's objects do not show yet. all: those as well. */
    unstrew(all=false) {
      const open=strokes.unfinished;
      strokes.drop(all);
      if (all || !strokes.resting && !strokes.unfinished) showStrewn(false);
      if (all) strokes.release();
      return open;
    },
    follow(camera:THREE.PerspectiveCamera|THREE.OrthographicCamera,time?:number) {
      const moving=scenery.follow(camera,time);
      const swaying=strewn.group.visible && strewn.follow(camera,time);
      return own.follow(camera,time) || swaying || moving;
    },
    rename:scenery.paints.rename,
    night(value:boolean) {
      top.material.uniforms.night.value=value;
      scenery.night(value);
      own.night(value);
      strewn.night(value);
      glows.night(value);
    },
    get sky() { return sky; },
    road(geometry:THREE.BufferGeometry) {
      const meta=geometry.userData;
      if (meta.streets!==streets) {
        geometry.clearGroups();
        if (streets && meta.stations) for (const {start,count,finish} of roadGroups(meta.stations,meta.ends,streets)) {
          geometry.addGroup(start,count,finish);
        }
        meta.streets=streets;
      }
      canvas.dataset.paving=String(new Set(geometry.groups.map(g=>g.materialIndex)).size || 1);
      return streets ? finishes : road.map ? road : null;
    },
    /** Place and colour of each lamp that the design shows. */
    get lamps() { return shining; },
    plan(value:boolean) { top.material.uniforms.plan.value=value; shells.group.visible=!value; },
    update(surface:RoadGuide,settings:TerrainOptions,memoryGb:number,design?:FastDesign,opened?:Surroundings) {
      const next={surface,opened,settings,memoryGb,design};
      if (!busy && samePlacement(next)) { last=next; showLayers(); return; }
      canvas.dataset.terrain="pending";
      if (busy) waiting=next;
      else send(next);
    },
    dispose() {
      closed=true;
      delete canvas.dataset.objects;
      own.dispose();
      strewn.dispose();
      strokes.drop(true);
      delete canvas.dataset.strewn;
      wild.dispose();
      worker.onmessage=worker.onerror=null;
      worker.terminate();
      delete canvas.dataset.terrain;
      delete canvas.dataset.design;
      delete canvas.dataset.sky;
      delete canvas.dataset.shells;
      delete canvas.dataset.verges;
      delete canvas.dataset.paving;
      delete canvas.dataset.memoryGb;
      delete canvas.dataset.instances;
      delete canvas.dataset.trees;
      if (!last?.opened) delete canvas.dataset.roadLights;
      glows.dispose();
      group.removeFromParent();
      detail.dispose();
      top.material.uniforms.shade.value.dispose();
      shells.clear();
      verges.clear();
      scenery.dispose();
      top.geometry.dispose();
      top.material.dispose();
      lane.geometry.dispose();
      lane.material.dispose();
      for (const material of finishes) material.dispose();
      soil.geometry.dispose();
      soil.material.dispose();
    },
  };
}
