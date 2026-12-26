import * as THREE from "three";
import {lighting} from "./studioAtlas";
import type {Vec} from "../../studio/curves";
import type {Ribbon, RoadGuide} from "../../studio/road";
import type {Surroundings} from "../../studio/import/surroundings";
import type {Gone} from "../../studio/objects/generated";
import type {EdgePoint, EdgeStrip} from "../../studio/roadEdges";
import type {GroundStroke} from "../../studio/ground/strokes";
import type {Relief} from "../../studio/sculpt/relief";
import type {SculptStroke} from "../../studio/sculpt/sculpt";
import {EXTRA_PREVIEW_ROWS, PAINT_REPEAT, roadMesh, rowWidth, STRIPS} from "../../studio/pavement";
import {isLap, mostLanes, type MostLanes} from "../../studio/layout";
import {lineStrips, type RoadLook} from "../../studio/roadLook";
import {DECK} from "../../studio/bridges";
import {tickStep, type Camera, type Repair} from "../../studio/drawing";
import type {Drawing} from "../../studio/warnings";
import type {TerrainOptions} from "../../studio/landscape";
import type {HeightMap} from "../../studio/measured/map";
import type {Resources} from "../../studio/files/resources";
import type {FastDesign} from "../../studio/fastDesign";
import {pictureClock,studioPace} from "./studioPace";
import {studioTerrain} from "./studioTerrain";
import {bindSurface,courseFaces,courseGuide} from "./studioSurface";
import type {GroundHit} from "./navigation";
import {studioCamera} from "./studioCamera";
import {studioImport} from "./studioImport";
import {studioRoadLights} from "./studioRoadLights";
import {reflectionLights} from "../../studio/glints";
import type {ModelRef,ObjectRow,Objects} from "../../studio/objects/objects";
import type {Strewn} from "../../studio/objects/useGroupBrush";
import type {ScatterOptions} from "../tools/scatter";
import type {ImportedTrack} from "../../studio/import/track";
import type {Course} from "../../studio/import/deform";

interface HeightPaint {min:number; max:number; colours:[string,string,string]}

/** The same centre height drives every vertex across a row regardless of banking. Pure. */
function makeTint({min,max,colours}:HeightPaint) {
  const [low,mid,high] = colours.map(value=>new THREE.Color(value).convertLinearToSRGB());
  const tint = new THREE.Color();
  return (h:number)=>{
    const u = THREE.MathUtils.clamp((h-min)/(max-min),0,1);
    return tint.lerpColors(mid,u<.5 ? low : high,Math.abs(2*u-1)).convertSRGBToLinear();
  };
}

/** Picking and the height grid only need pairs. Skip duplicate section seams, and on request the road or the gaps in it. Pure. */
function stripIndices(surface:Ribbon,show:(gap:boolean)=>boolean=()=>true) {
  const shown = surface.parts.filter(p=>show(p.gap));
  const indices = new Uint32Array(shown.reduce((n,{rows})=>n+(rows.length-1)*6,0));
  let v=0, k=0;
  for (const {rows,gap} of surface.parts) {
    for (let j=1; j<rows.length; j++) {
      if (show(gap)) {
        indices.set([v,v+1,v+2,v+2,v+1,v+3],k);
        k+=6;
      }
      v+=2;
    }
    v+=2;
  }
  return new THREE.BufferAttribute(indices,1);
}
const road=(gap:boolean)=>!gap, missing=(gap:boolean)=>gap;

/** Vertical cross sections from the centreline down to a single datum, with UVs in metres. Pure. */
export function heightNetGeometry(surface:Ribbon) {
  let size=0, bottom=Infinity;
  for (const {rows} of surface.parts) {
    size+=rows.length;
    for (const row of rows) bottom=Math.min(bottom,row.h-Math.abs(row.rise));
  }
  // Place the reference grid at zero or two metres below the lowest banked edge to keep the overlay visible.
  const floor = Math.min(0,Math.floor(bottom-2));
  const position = new Float32Array(size*6), uv = new Float32Array(size*4);
  let i=0;
  for (const {rows} of surface.parts) {
    for (const row of rows) {
      position.set([row.x,row.h,row.y,row.x,floor,row.y],i*6);
      uv.set([row.s,row.h-floor,row.s,0],i*4);
      i++;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setIndex(stripIndices(surface,road));
  return {geometry,floor};
}

/** Only the coarse edge chords are needed for mouse hits and white edge lines. Pure. */
function guideGeometry(surface: Drawing, selected: number, painted: boolean) {
  const size = surface.parts.reduce((n,part)=>n+part.rows.length,0);
  const position = new Float32Array(size*6), uv = new Float32Array(size*4);
  const borders = new Float32Array(size*6);
  let v = 0;
  const alert=new THREE.Color(0xff6875);
  surface.parts.forEach(({rows,warnings},i)=>{
    const ordinary = new THREE.Color(selected===i ? 0xffffff : painted ? 0x456268 : 0xe9f9f4);
    let k=0;
    for (let j=0; j<rows.length; j++) {
      const row = rows[j];
      while (warnings && k<warnings.length && row.s>warnings[k].to) k++;
      const edge=warnings && k<warnings.length && row.s>=warnings[k].from ? alert : ordinary;
      position.set([row.left.x,row.h+row.rise,row.left.y,row.right.x,row.h-row.rise,row.right.y],v*3);
      edge.toArray(borders,v*3);
      edge.toArray(borders,v*3+3);
      uv.set([0,row.s/PAINT_REPEAT,1,row.s/PAINT_REPEAT],v*2);
      v+=2;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setAttribute("border",new THREE.BufferAttribute(borders,3));
  geometry.setIndex(stripIndices(surface));
  return geometry;
}

/** Recolour existing rows without retessellating the layout on every click. */
function paintCourse(geometry:THREE.BufferGeometry, surface:Drawing, selected:number, paint?:HeightPaint) {
  const ends:number[]=geometry.userData.ends;
  const position=geometry.getAttribute("position"), colour=geometry.getAttribute("color");
  const heightTint=paint && makeTint(paint);
  const columns=STRIPS+1;
  let row=0;
  const stations:Float32Array=geometry.userData.stations, alert=new THREE.Color(0xf36067);
  const measured=courseFaces(geometry);
  surface.parts.forEach(({warnings},i)=>{
    const ordinary=new THREE.Color(selected===i ? 0x38cabb : 0x65727a);
    if (measured) {
      // Vertices arrive in facet order. Adjacent ones need not be consecutive along the road.
      for (;row<measured.ends[i];row++) {
        const s=measured.stations[row];
        const tint=warnings?.some(w=>s>=w.from && s<=w.to) ? alert : heightTint ? heightTint(position.getY(row)) : ordinary;
        colour.setXYZ(row,tint.r,tint.g,tint.b);
      }
      return;
    }
    let k=0;
    for (;row<ends[i];row++) {
      const first=row*columns;
      while (warnings && k<warnings.length && stations[row]>warnings[k].to) k++;
      const tint=warnings && k<warnings.length && stations[row]>=warnings[k].from ? alert :
        heightTint ? heightTint(position.getY(first+STRIPS/2)) : ordinary;
      for (let j=first;j<first+columns;j++) colour.setXYZ(j,tint.r,tint.g,tint.b);
    }
  });
  colour.needsUpdate=true;
}

/** Plan metres become XZ. Adjacent sections duplicate the seam so selection has a clean end. Pure. */
export function courseGeometry(surface:Drawing, selected:number, paint?:HeightPaint) {
  const deck=roadMesh(surface,EXTRA_PREVIEW_ROWS);
  const {position,normal,uv,indices,ends,stations,split}=deck;
  const geometry=new THREE.BufferGeometry();
  geometry.userData.ends=ends;
  geometry.userData.stations=stations;
  geometry.userData.lap=isLap(surface.plan);
  geometry.userData.gone=surface.parts.map(({gap})=>!!gap);
  if (deck.facets) {
    geometry.userData.split=split;
    bindSurface(geometry,deck,deck.facets);
    paintCourse(geometry,surface,selected,paint);
    geometry.computeBoundingBox();
    return geometry;
  }
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("color",new THREE.BufferAttribute(new Uint8Array(position.length),3,true));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  // The same in metres, for the scans that keep their size on a wider road.
  const metres=new Float32Array(uv.length);
  for (let row=0,k=0;row<stations.length;row++) {
    const wide=rowWidth(position,row);
    for (let j=0;j<=STRIPS;j++) { metres[k++]=(j/STRIPS-.5)*wide; metres[k++]=stations[row]; }
  }
  geometry.setAttribute("uv1",new THREE.BufferAttribute(metres,2));
  if (split) {
    // In lanes from the line between the directions, for the pictures that lie on them.
    const lanes=new Float32Array(uv.length);
    for (let row=0,k=0;row<stations.length;row++) for (let j=0;j<=STRIPS;j++) { lanes[k++]=j/STRIPS*split[2*row+1]-split[2*row]; lanes[k++]=stations[row]; }
    geometry.setAttribute("uv2",new THREE.BufferAttribute(lanes,2));
    geometry.userData.split=split;
  }
  // The paving of a design counts faces by their row. Collapse those of a gap instead of taking them out.
  let first=0;
  surface.parts.forEach(({gap},i)=>{
    const from=first;
    first+=6*STRIPS*(ends[i]-(i ? ends[i-1] : 0)-1);
    if (gap) indices.fill(0,from,first);
  });
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  paintCourse(geometry,surface,selected,paint);
  geometry.setAttribute("normal",new THREE.BufferAttribute(normal,3));
  geometry.computeBoundingBox();
  return geometry;
}

/** The lines between the lanes of the plain road, whose own picture has only the one of two lanes. Pure. */
function laneLines(course:THREE.BufferGeometry) {
  const {lap,gone,split}=course.userData;
  const geometry=new THREE.BufferGeometry();
  if (!split) return geometry;
  const [strip]=lineStrips(courseGuide(course),{edge:"none",centre:"dashed",edgeColour:"white",centreColour:"white"},lap,gone);
  if (strip) geometry.setAttribute("position",new THREE.BufferAttribute(strip.position,3)).setIndex(new THREE.BufferAttribute(strip.indices,1));
  return geometry;
}

/** All paint is generated in the browser so switching to 3D also works disconnected. */
function roadPaint(coloured=false,middle=true) {
  const tile = document.createElement("canvas");
  tile.width=256;
  tile.height=256;
  const g = tile.getContext("2d")!;
  g.fillStyle=coloured ? "#ffffff" : "#a5a9ae";
  g.fillRect(0,0,256,256);
  g.fillStyle="#ffffff";
  g.fillRect(3,0,7,256);
  g.fillRect(246,0,7,256);
  if (coloured) g.fillStyle="#52656a";
  if (middle) g.fillRect(126,0,4,110);
  const texture = new THREE.CanvasTexture(tile);
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Fade grid lines which have become narrower than a pixel when viewed edge-on. */
function netMaterial() {
  return new THREE.ShaderMaterial({
    uniforms:{spacing:{value:new THREE.Vector2(10,5)}, ink:{value:new THREE.Color()}},
    vertexShader:`
      varying vec2 metres;
      void main() {
        metres = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform vec2 spacing;
      uniform vec3 ink;
      varying vec2 metres;
      void main() {
        vec2 cell = metres / spacing;
        vec2 pixel = max(fwidth(cell), vec2(0.0001));
        vec2 edge = abs(fract(cell + 0.5) - 0.5) / pixel;
        vec2 lines = (1.0 - smoothstep(vec2(0.1),vec2(1.05),edge))
                    * (1.0 - smoothstep(vec2(0.22),vec2(0.6),pixel));
        gl_FragColor = vec4(ink,0.11+0.57*max(lines.x,lines.y));
        #include <colorspace_fragment>
      }`,
    side:THREE.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
  });
}

const tunnelSides=(rows:Ribbon["parts"][number]["rows"]):EdgePoint[][]=>
  [rows.map(r=>({...r.left,h:r.h+r.rise})),rows.map(r=>({...r.right,h:r.h-r.rise}))];
/** Both edges of every tunnel as line pairs, which stay in sight through the hill above. Pure. */
export function boreLines(surface:Ribbon) {
  const points=surface.parts.filter(p=>p.tunnel).flatMap(({rows})=>tunnelSides(rows))
    .flatMap(line=>line.slice(1).flatMap((b,i)=>[line[i],b].flatMap(p=>[p.x,p.h,p.y])));
  return new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(points,3));
}

const BAND = {asphalt:0x67757c,gravel:0xbfa470,grass:0x64964c};
/** The shoulders as flat bands, the sides of the bridges and the ribs of the tunnels, while no terrain shows the real ones. That is only in Layout,
 * so runoff, kerbs and barriers are left out. They belong to Design. Pure. */
export function edgeGeometry(strips:EdgeStrip[],surface?:Ribbon) {
  const position:number[]=[],colours:number[]=[];
  function band(a:EdgePoint[],b:EdgePoint[],colour:number,rise=0,lift=0) {
    const {r,g,b:blue}=new THREE.Color(colour);
    for (let i=1;i<a.length;i++) {
      for (const [p,h] of [[a[i-1],0],[b[i-1],rise],[a[i],0],[a[i],0],[b[i-1],rise],[b[i],rise]] as const) {
        position.push(p.x,p.h+h+lift,p.y);
        colours.push(r,g,blue);
      }
    }
  }
  for (const {shoulderSurface="asphalt",inner,shoulder} of strips) band(inner,shoulder,BAND[shoulderSurface]);
  for (const {rows,bridge} of surface?.parts ?? []) if (bridge) for (const side of ["left","right"] as const) {
    const line=rows.map(r=>({...r[side],h:r.h+(side==="left" ? r.rise : -r.rise)}));
    band(line,line,0x9aa3a6,-DECK);
    band(line,line,0xc9ced0,1);
  }
  for (const {rows,tunnel,clear} of surface?.parts ?? []) if (tunnel) {
    const [left,right]=tunnelSides(rows);
    for (const line of [left,right]) band(line,line,0x9aa3a6,.4,clear);
    // An open frame about every twelve metres leaves the road in sight.
    let next=-Infinity;
    left.forEach((l,i)=>{
      const r=right[i],last=i===left.length-1;
      if (rows[i].s<next && !last) return;
      next=rows[i].s+12;
      band([l,r],[l,r],0x9aa3a6,.4,clear);
      const j=last ? i-1 : i+1;
      for (const line of [left,right]) {
        const p=line[i],q=line[j],t=Math.min(1,.5/(Math.hypot(q.x-p.x,q.y-p.y)||1));
        const foot=[p,{x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,h:p.h+(q.h-p.h)*t}];
        band(foot,foot,0x9aa3a6,clear);
      }
    });
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colours,3));
  return geometry;
}

interface Pin extends Vec {h:number}
interface Extrema {low:Pin; high:Pin}
export interface ProjectedHeights {
  width:number; height:number;
  matrix:number[]; // world to clip space, for the points and handles drawn over the view
  low:Vec|null; high:Vec|null; readout:Vec|null;
}

/** Seconds in which the camera makes room for the land. */
const GLIDE_S=.9;
/** On-demand 3D view with the Editor's camera. Only the camera and the projected annotation positions leave the scene. The tools ask it what lies
 * under the pointer. */
export function studioPreview(canvas:HTMLCanvasElement, annotate:(value:ProjectedHeights)=>void,
                              terrainFailed:()=>void, opened?:{track:ImportedTrack; memoryGb:number; failed:(message:string)=>void}) {
  // An opened track is seen over kilometres: its paint lies millimetres above the asphalt and flickers without this, as in the Editor.
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,logarithmicDepthBuffer:!!opened});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42,1,.05,50000);
  const overhead = new THREE.OrthographicCamera(-1,1,1,-1,.1,50000);
  overhead.up.set(0,0,-1);
  let plan:Camera|null=null;
  let land:ReturnType<typeof studioTerrain>|null=null;
  let autoFit=true,title="";
  /** The camera on its way to a view that fits, while the land comes into sight. */
  let way:{from:THREE.Vector3;to:THREE.Vector3;turn:THREE.Quaternion;aim:THREE.Quaternion;t:number;last:number}|null=null;
  const texture = roadPaint(), colours = roadPaint(true), blank = roadPaint(false,false), blankColours = roadPaint(true,false);
  const net = new THREE.Mesh(new THREE.BufferGeometry(),netMaterial());
  const heightPaint = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,map:colours,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const ground = new THREE.GridHelper(100,100,0x699992,0x849e9b);
  ground.material.transparent = true;
  ground.material.opacity = .15;
  const asphalt = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:texture,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.84}));
  const course = new THREE.Mesh<THREE.BufferGeometry,THREE.Material|THREE.Material[]>(new THREE.BufferGeometry(),asphalt);
  const seams = new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.45,depthWrite:false,
    side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}));
  /** Whether the outline of the road says something: which section is selected, or which bend is too tight. */
  let telling=false;
  function roadMaterial() {
    const land=terrained(),finish=land?.road(course.geometry),split=!!course.geometry.userData.split;
    asphalt.map=split ? blank : texture;
    heightPaint.map=split ? blankColours : colours;
    seams.visible=course.visible && split && (!finish || !!current?.extrema);
    course.material=current?.extrema ? heightPaint : finish ?? asphalt;
    // A finished road ends in its own paint and its shoulder. There the outline would be a second line along the seam.
    edges.visible=telling || !landed && (!finish || !!current?.extrema);
    // The picture of the heights has lines of its own.
    if (land) land.lines.visible=course.visible && !!finish && !current?.extrema;
  }
  /** The light of lamps on the road of an opened track. It lies over the finished asphalt, which has shaders of its own, just high
   * enough to clear the wheel tracks and joints that the drawn surface does not have. */
  const lamps=opened ? studioRoadLights() : null;
  const pools=new THREE.Mesh(course.geometry,new THREE.MeshPhongMaterial({color:0x4a4a4a,side:THREE.DoubleSide,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false}));
  pools.position.y=.08;
  pools.visible=false;
  if (lamps) { lamps.bind(pools.material,true); scene.add(pools,lamps.bulbs); }
  const lit:{shells?:unknown; design?:unknown; count:number}={count:0};
  function shine() {
    if (!opened || !lamps) return;
    const {shells}=opened.track, design=land?.lamps;
    if (lit.shells!==shells || lit.design!==design) {
      const all=[...reflectionLights(shells.filter(s=>s.reflections)),...design ?? []];
      lamps.update(all,0);
      Object.assign(lit,{shells,design,count:all.length});
      canvas.dataset.roadLights=String(all.length);
    }
    pools.visible=dark && lit.count>0;
  }
  const guide = new THREE.Mesh(new THREE.BufferGeometry(),asphalt);
  const shade = new THREE.Mesh(guide.geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,color:0x061812,transparent:true,opacity:.27,depthWrite:false,
  }));
  shade.scale.y=0;
  const gap = new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,color:0xffb03e,transparent:true,opacity:.3,depthWrite:false,
  }));
  const bands = new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshLambertMaterial({
    vertexColors:true,side:THREE.DoubleSide,emissive:0x30363a,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2}));
  const bore = new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({
    color:0xffffff,transparent:true,opacity:.6,depthTest:false,depthWrite:false}));
  bore.renderOrder=5;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(1,20,12),new THREE.MeshBasicMaterial({color:0xffb03e}));
  marker.visible=false;
  const layout=new THREE.Group();
  layout.add(ground,bands,bore,course,seams,gap,edges,shade,marker,net);
  let dark=false,lights=lighting();
  const nightSky=new THREE.Color(0x080f20);
  // The land of an opened track has a scene with its own light. While it is hidden, the drawing stands in this one, like that of any road.
  const plain=new THREE.Scene();
  plain.add(...lights);
  let landed=!!opened;
  const stage=()=>landed ? scene : plain;
  /** The drawn road, its bands and the grid below it make way for the ground that shows. */
  const lay=()=>{
    stage().add(layout);
    course.visible=!landed;
    seams.visible&&=course.visible;
    ground.visible=shade.visible=bands.visible=!landed && !(land && !opened);
  };
  lay();
  type PreviewRoad = {surface:Drawing;selected:number;extrema:Extrema|null};
  let current:PreviewRoad|null=null;
  let focus:Pin|null = null;
  const screen = (pin?: Pin|null) => {
    if (!pin) return null;
    const ndc = new THREE.Vector3(pin.x,pin.h,pin.y).project(camera);
    if (Math.abs(ndc.z)>1 || Math.abs(ndc.x)>1 || Math.abs(ndc.y)>1) return null;
    return {x:(1+ndc.x)*canvas.clientWidth/2,y:(1-ndc.y)*canvas.clientHeight/2};
  };
  // A workspace switch changes the camera, grid, marker and mesh in one turn. Submit one
  // frame after those changes, especially when a long stage contains millions of triangles.
  let pending:number|undefined,animation:number|undefined;
  const render=()=>{ pending??=requestAnimationFrame(draw); };
  const pace=studioPace(), clock=pictureClock(renderer.getContext() as WebGL2RenderingContext,ms=>{ if (pace.took(ms)) render(); });
  const built=opened ? studioImport(opened.track,{scene,renderer,memoryGb:opened.memoryGb,failed:opened.failed,changed:render}) : null;
  const finished=()=>landed ? built : null, terrained=()=>!opened && land?.group.visible ? land : null;
  const eye=new THREE.Vector3(), downward=new THREE.Raycaster();
  const level=new THREE.Plane(new THREE.Vector3(0,1,0)), hit=new THREE.Vector3();
  const along=(ray:THREE.Ray,point:THREE.Vector3|null):GroundHit|undefined=>point ? {point,distance:point.distanceTo(ray.origin)} : undefined;
  /** The land under a ray: that of an opened track, the generated one, or the level of the grid. */
  const landAlong=(ray:THREE.Ray)=>{
    if (landed) return built!.ground(ray);
    if (terrained()) return along(ray,land!.pick(ray));
    level.constant=-ground.position.y;
    return along(ray,ray.intersectPlane(level,hit)?.clone() ?? null);
  };
  const seenAlong=(ray:THREE.Ray)=>{
    if (landed) return built!.ground(ray);
    downward.ray.copy(ray);
    const road=downward.intersectObject(guide,false)[0], below=landAlong(ray);
    return road && (!below || road.distance<below.distance) ? road : below;
  };
  const pilot=studioCamera(canvas.parentElement!,camera,{seen:seenAlong,ground:landAlong,moved:()=>{ autoFit=false; way=null; render(); }});
  /** Metres to what is near: the land below or the road, whichever is closer. */
  const closeness=()=>{
    let near=Math.max(1,pilot.height);
    if (!landed) for (const {rows} of current?.surface.parts ?? []) for (let i=0;i<rows.length;i+=8) {
      near=Math.min(near,Math.hypot(rows[i].x-camera.position.x,rows[i].h-camera.position.y,rows[i].y-camera.position.z));
    }
    return Math.max(1,near);
  };
  let shaping=false;
  const seen=new THREE.Matrix4();
  /** One frame on the way to the view that fits. */
  function travel(now:number) {
    if (!way) return;
    way.t=Math.min(1,way.t+Math.min(.05,(now-way.last)/1000)/GLIDE_S);
    way.last=now;
    const u=way.t*way.t*(3-2*way.t);
    camera.position.lerpVectors(way.from,way.to,u);
    camera.quaternion.slerpQuaternions(way.turn,way.aim,u);
    pilot.adopt();
    if (way.t===1) way=null;
  }
  function draw() {
    pending=undefined;
    if (animation!==undefined) { window.clearTimeout(animation); animation=undefined; }
    shine();
    if (land?.reveal(performance.now()) || way && !plan) render();
    const view=stage(), real=finished(), design=opened && !landed ? null : land;
    view.background=plan ? null : real?.sky ?? design?.sky ?? (dark ? nightSky : null);
    view.backgroundIntensity=dark && !real ? .13 : 1;
    if (plan) {
      // Match the SVG's pan and pixel scale exactly. The SVG keeps all point and curve hit tests.
      const {x,y,zoom}=plan;
      overhead.right=canvas.clientWidth/(2*zoom);
      overhead.left=-overhead.right;
      overhead.top=canvas.clientHeight/(2*zoom);
      overhead.bottom=-overhead.top;
      overhead.position.set(x,20000,y);
      overhead.lookAt(x,0,y);
      overhead.updateProjectionMatrix();
      design?.follow(overhead);
      // The plan has no distance. Draw what a view from above would at this scale.
      const height=canvas.clientHeight/zoom/(2*Math.tan(camera.fov*Math.PI/360));
      real?.frame(overhead,eye.set(x,height,y),height);
      renderer.render(view,overhead);
      return;
    }
    pilot.glide(performance.now());
    travel(performance.now());
    pave();
    // Keep enough depth precision between the asphalt and its bed at kilometre-wide views.
    camera.near=Math.max(.02,closeness()*.012);
    camera.updateProjectionMatrix();
    // Cap idle animation at 24 fps. Camera input and layout edits still request their own frames.
    real?.frame(camera,camera.position,Math.max(0,pilot.height));
    if (design?.follow(camera,performance.now()/1000)) animation=window.setTimeout(render,1000/24);
    clock.start();
    renderer.render(view,camera);
    clock.stop();
    const matrix=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    // While the land is shaped the ring draws the marks anew by itself. Twice per frame would take time from the land.
    const still=shaping && seen.equals(matrix);
    seen.copy(matrix);
    if (current && !still) annotate({width:canvas.clientWidth,height:canvas.clientHeight,matrix:matrix.toArray(),
      low:screen(current.extrema?.low),high:screen(current.extrema?.high),readout:screen(focus)});
  }
  /** Bring the drawn asphalt up to date once it is seen. It takes most of the time of an edit, and finished land has its own in its place. */
  let paved:PreviewRoad|null=null;
  function pave() {
    if (!current || current===paved || plan || !course.visible && !pools.visible) return;
    const {surface,selected,extrema}=current, paint=heights(extrema);
    if (paved?.surface!==surface) {
      course.geometry.dispose();
      course.geometry=pools.geometry=courseGeometry(surface,selected,paint);
      seams.geometry.dispose();
      seams.geometry=laneLines(course.geometry);
    } else paintCourse(course.geometry,surface,selected,paint);
    paved=current;
    roadMaterial();
  }
  const look=(x:number,y:number,z:number)=>{ camera.lookAt(x,y,z); pilot.adopt(); };
  /** gently: glide there, for a view that changes by itself. */
  const fit = (gently=false) => {
    if (plan) return;
    const before=way;
    way=null;
    autoFit=true;
    const terrain=land?.net ?? terrained()?.top.geometry ?? null;
    const box = (terrain ?? guide.geometry).boundingBox;
    if (!box || box.isEmpty()) {
      // An empty plan starts above a square of ground wide enough for the first corners.
      camera.position.set(170,340,390);
      look(0,0,0);
      render();
      return;
    }
    const target = box.getCenter(new THREE.Vector3()), from=camera.position.clone(), turn=camera.quaternion.clone();
    const direction = new THREE.Vector3(.44,terrain ? 1.16 : .88,1).normalize();
    const right = new THREE.Vector3().crossVectors(camera.up,direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction,right);
    const radians = Math.tan(camera.fov*Math.PI/360);
    // Fit the projected width and height independently. A long straight can fill a wide viewport.
    const delta = new THREE.Vector3();
    const pos = (terrain ?? guide.geometry).getAttribute("position");
    let distance = 10;
    for (let i=0; i<pos.count; i++) {
      delta.fromBufferAttribute(pos,i).sub(target);
      const screen = Math.max(Math.abs(delta.dot(right))/camera.aspect,Math.abs(delta.dot(up)));
      distance=Math.max(distance,delta.dot(direction)+(terrain ? 1.1 : 1.24)*screen/radians);
      if (net.visible) {
        delta.y=ground.position.y-target.y;
        const below = Math.max(Math.abs(delta.dot(right))/camera.aspect,Math.abs(delta.dot(up)));
        distance=Math.max(distance,delta.dot(direction)+1.24*below/radians);
      }
    }
    camera.position.copy(target).addScaledVector(direction,distance);
    camera.far = Math.max(distance*24,camera.far);
    camera.updateProjectionMatrix();
    look(target.x,target.y,target.z);
    if (gently) {
      const to=camera.position.clone(), now=performance.now();
      way=before?.to.equals(to) ? before : {from,to,turn,aim:camera.quaternion.clone(),t:0,last:now};
      camera.position.copy(from);
      camera.quaternion.copy(turn);
      pilot.adopt();
    }
    render();
  };
  const resize = () => {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    pilot.resize();
    render();
  };
  const ray = new THREE.Raycaster();
  const aim = (e:{clientX:number;clientY:number}) => {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera);
    return ray;
  };
  /** The author's objects, kept for when the terrain is shown again. */
  let own:{objects:Objects|undefined; placed:(hidden:ReadonlySet<number>,missing:string[],landscape:number)=>void; gone:Gone|undefined}|null=null;
  let outlined:[ids:readonly number[],doomed:readonly number[]]=[[],[]];
  /** The line of sight through a pixel of either view. */
  const sight=(e:{clientX:number;clientY:number})=>{
    if (!plan) return aim(e).ray;
    const rect=canvas.getBoundingClientRect(), {x,y,zoom}=plan;
    return new THREE.Ray(new THREE.Vector3(x+(e.clientX-rect.left-rect.width/2)/zoom,20000,y+(e.clientY-rect.top-rect.height/2)/zoom),new THREE.Vector3(0,-1,0));
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const manual=()=>{ autoFit=false; way=null; };
  resize();
  const heights = (extrema:Extrema|null):HeightPaint|undefined => {
    if (!extrema) return undefined;
    const css = getComputedStyle(canvas), colour = (name:string) => css.getPropertyValue("--height-"+name).trim();
    return {min:extrema.low.h,max:extrema.high.h,colours:[colour("low"),colour("mid"),colour("high")]};
  };
  const update = (surface:Drawing, selected:number, extrema:Extrema|null) => {
    const first = !current;
    const changed = current?.surface!==surface;
    current = {surface,selected,extrema};
    const css = getComputedStyle(canvas), paint = heights(extrema);
    net.material.uniforms.ink.value.set(css.getPropertyValue("--accent").trim());
    canvas.dataset.gaps=String(surface.parts.filter(p=>p.gap).length);
    guide.geometry.dispose();
    guide.geometry=shade.geometry=guideGeometry(surface,selected,!!paint);
    guide.geometry.computeBoundingBox();
    // The finer grid adds internal seams. Outline just the two exterior chords.
    edges.geometry.dispose();
    gap.geometry.dispose();
    gap.geometry = new THREE.BufferGeometry();
    gap.geometry.setAttribute("position",guide.geometry.getAttribute("position"));
    gap.geometry.setIndex(stripIndices(surface,missing));
    const triangles = stripIndices(surface,road).array;
    const lines = new Uint32Array(triangles.length/6*4);
    for (let j=0; j<triangles.length; j+=6) {
      const a = triangles[j];
      lines.set([a,a+2,a+1,a+3],j/6*4);
    }
    edges.geometry = new THREE.BufferGeometry();
    edges.geometry.setAttribute("position",guide.geometry.getAttribute("position"));
    edges.geometry.setAttribute("color",guide.geometry.getAttribute("border"));
    edges.geometry.setIndex(new THREE.BufferAttribute(lines,1));
    telling=selected>=0 || !landed && surface.parts.some(p=>p.warnings);
    // On finished land the drawing is hidden, so pave() never gets to switch off its outline.
    if (landed) edges.visible=telling;
    const box = guide.geometry.boundingBox!;
    // Without a road the ground reaches past the edges of the starting view.
    const extent = surface.parts.length ? box.getSize(new THREE.Vector3()).length() : 500;
    const centre = box.getCenter(new THREE.Vector3());
    const cell = tickStep(Math.max(1,extent/24));
    if (changed) {
      pilot.area(box);
      const {geometry,floor} = heightNetGeometry(surface);
      net.geometry.dispose();
      net.geometry=geometry;
      // Roughly 40 columns across the course and six horizontal levels over its full relief.
      net.material.uniforms.spacing.value.set(tickStep(Math.max(1,extent/40)),
        tickStep(Math.max(1,(box.max.y-floor)/6)));
      ground.position.set(Math.round(centre.x/cell)*cell,floor,Math.round(centre.z/cell)*cell);
    }
    ground.scale.setScalar(cell);
    shade.position.y=ground.position.y+.04;
    marker.scale.setScalar(landed ? 1.2 : Math.max(1,extent/160));
    // A changed landscape fits itself as soon as the worker returns its new extent.
    if (first) fit();
    else render();
  };
  const theme = new MutationObserver(()=>{
    if (current) update(current.surface,current.selected,current.extrema);
  });
  theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  const removeTerrain=()=>{
    land?.dispose();
    land=null;
    roadMaterial();
    lay();
    asphalt.polygonOffsetFactor=heightPaint.polygonOffsetFactor=1;
  };
  const terrainError=()=>{
    removeTerrain();
    terrainFailed();
    render();
  };
  /** The design on an opened track. It is placed on the land as the last edit left it. */
  let dress:{settings:TerrainOptions; memoryGb:number; design?:FastDesign}|null=null;
  const clothe=()=>{
    if (dress && opened?.track.guide.parts.length) built!.survey(dress.settings.width,around=>{ if (dress) terrain(opened.track.guide,dress.settings,dress.memoryGb,dress.design,around); });
  };
  /** Show the author's objects. On an opened track they stand on its land, which has to be read below them. */
  const stand=()=>{
    if (!own || !land) return;
    if (built) built.floor(own.objects?.rows ?? [],floor=>{ if (own) land?.objects(own.objects,own.gone,own.placed,floor); });
    else land.objects(own.objects,own.gone,own.placed);
  };
  let coat:readonly GroundStroke[]=[], vegetation=true;
  function terrain(surface:RoadGuide,settings:TerrainOptions|null,memoryGb:number,design?:FastDesign,around?:Surroundings,sculpt?:Relief,paving?:RoadLook,lanes?:MostLanes,heightMap?:HeightMap,resources?:Resources) {
    if (!settings) {
      if (!land) return;
      removeTerrain();
      if (autoFit && current) fit();
      else render();
      return;
    }
    if (!land) {
      try {
        land=studioTerrain(canvas,renderer,pace,()=>{
          roadMaterial();
          if (!plan && autoFit) fit(!!canvas.dataset.reveal || !!way);
          else render();
        },terrainError,render);
      } catch { terrainError(); return; }
      (opened ? scene : plain).add(land.group,land.veil);
      land.night(dark);
      land.vegetation(vegetation);
      land.rename(title);
      land.plan(!!plan);
      stand();
      for (const layer of [land.own,land.wild]) layer.outline(...outlined);
      land.paint(coat);
      lay();
      // A slope-dependent offset pushes asphalt behind its bed at overview zoom.
      // Keep only the single depth unit needed for the white edge lines.
      if (!opened) asphalt.polygonOffsetFactor=heightPaint.polygonOffsetFactor=0;
    }
    const before=land.net;
    land.update(surface,settings,memoryGb,design,around,sculpt,paving,lanes,heightMap,resources);
    if (land.net && land.net!==before && current && autoFit) fit(true);
    render();
  }
  return {
    update,
    vegetation(show:boolean) { vegetation=show; land?.vegetation(show); },
    withoutVegetation:(ids:readonly number[])=>land?.withoutVegetation(ids) ?? [],
    night(value:boolean) {
      canvas.dataset.night=String(value);
      if (value===dark) return;
      dark=value;
      plain.remove(...lights);
      lights=lighting(value);
      plain.add(...lights);
      built?.night(value);
      lamps?.night(value);
      land?.night(value);
      render();
    },
    rename(name:string) { title=name; land?.rename(name); render(); },
    controls:pilot.controls,
    fly(held:ReadonlySet<string>,seconds:number) { if (!plan) pilot.fly(held,seconds); },
    plan(view:Camera|null) {
      plan=view;
      layout.visible=!view;
      land?.plan(!!view);
      if (!plan && autoFit && current) fit();
      else render();
    },
    terrain:(surface:Ribbon,settings:TerrainOptions|null,memoryGb:number,design?:FastDesign,sculpt?:Relief,paving?:RoadLook,heightMap?:HeightMap,resources?:Resources)=>terrain(surface,settings,memoryGb,design,undefined,sculpt,paving,mostLanes(surface.plan),heightMap,resources),
    /** The stroke under the mouse that shapes the land. */
    shaped:()=>land?.shaped() ?? null,
    sculpt(stroke:SculptStroke|null) {
      land?.sculpt(stroke);
      shaping=!!stroke;
      if (!stroke) { render(); return; }
      // The brush asks once per frame, so its land belongs into this one. The next would let the ring run ahead.
      if (pending!==undefined) window.cancelAnimationFrame(pending);
      draw();
    },
    /** Textures painted on the land. */
    paint(strokes:readonly GroundStroke[]) { coat=strokes; land?.paint(strokes); },
    /** Bring an opened track to the edited road, and what a design placed on its land with it. */
    follow(course:Course) { built?.follow(course,()=>{ clothe(); stand(); }); },
    /** Show the land of an opened track, or only the drawing and its grid. */
    landed(show:boolean) {
      if (!opened || show===landed) return;
      landed=show;
      lay();
      if (current) update(current.surface,current.selected,current.extrema);
    },
    /** What a design puts on the land of an opened track, or null. */
    dress(next:typeof dress) {
      dress=next;
      if (next) clothe(); else if (opened) terrain({parts:[],length:0},null,0);
    },
    /** Show the objects that the author placed. placed: hears which of them are hidden and which models are gone. */
    objects(objects:Objects|undefined,gone:Gone|undefined,placed:(hidden:ReadonlySet<number>,missing:string[],landscape:number)=>void) {
      own={objects,gone,placed};
      stand();
    },
    /** The object under the pointer, with the height at which it is hit. One that a design placed has a negative number. fixed: whether those
     * count that can only be deleted. */
    objectAt(e:{clientX:number;clientY:number},fixed=false) {
      if (!land?.group.visible) return null;
      const through=(dx:number,dy:number)=>{
        const ray=sight({clientX:e.clientX+dx,clientY:e.clientY+dy}), below=seenAlong(ray);
        // The foot of an object may stand a little in the ground.
        const reach=(below?.distance ?? Infinity)+.3, own=land!.own.at(ray,reach);
        return land!.wild.at(ray,Math.min(reach,own?.way ?? Infinity),fixed) ?? own;
      };
      let found=through(0,0);
      // From afar an object is a few pixels small and full of gaps. Look around the pointer as well.
      for (let i=0;i<8 && !found;i++) found=through(5*Math.cos(i*Math.PI/4),5*Math.sin(i*Math.PI/4));
      return found;
    },
    /** The objects with their middle in the rectangle between two pixels. */
    objectsIn(a:{clientX:number;clientY:number},b:{clientX:number;clientY:number}) {
      const rect=canvas.getBoundingClientRect(), at=(e:typeof a)=>({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height});
      const eye=plan ? overhead : camera;
      return land?.group.visible ? [land.own,land.wild].flatMap(l=>l.within(eye,at(a),at(b))) : [];
    },
    /** Show what a stroke of the group brush plants. keep: the stroke is finished. */
    strew(path:readonly Vec[],options:ScatterOptions,models:readonly ModelRef[],keep:boolean):Promise<Strewn|null> {
      if (!land) return Promise.resolve(null);
      if (!built) return land.strew({path,options,models},keep);
      // Blocks of land around the stroke, so that a small move of the brush reads nothing anew. A size of 2 reaches 120 m around their middle.
      const blocks=new Map<string,ObjectRow>(), size=128;
      for (const {x,y} of path) for (let i=Math.floor((x-options.radius)/size);i<=Math.floor((x+options.radius)/size);i++)
        for (let j=Math.floor((y-options.radius)/size);j<=Math.floor((y+options.radius)/size);j++) blocks.set(i+"/"+j,[0,0,(i+.5)*size,(j+.5)*size,0,0,2]);
      return land.strew({path,options,models,read:()=>new Promise<Surroundings>(done=>built!.brush([...blocks.values()],done))},keep);
    },
    unstrew:(all=false)=>land?.unstrew(all) ?? false,
    /** Generated objects as the author would take them up. */
    picked:(ids:readonly number[])=>land?.picked(ids) ?? [],
    wildAt:(inside:(p:{x:number;y:number})=>boolean)=>land?.group.visible ? land.wildAt(inside) : [],
    outline(ids:readonly number[],doomed:readonly number[]) {
      outlined=[ids,doomed];
      land?.own.outline(ids,doomed);
      land?.wild.outline(ids,doomed);
      render();
    },
    /** Distance along the road under the pointer, or null beside it. */
    station(e:{clientX:number;clientY:number}) {
      const uv = aim(e).intersectObject(guide,false)[0]?.uv;
      return uv ? uv.y*PAINT_REPEAT : null;
    },
    /** Where the pointer meets the terrain, null beside it and undefined while none shows. */
    land(e:{clientX:number;clientY:number}) {
      if (landed) { const at=built!.ground(aim(e).ray)?.point; return at ? {x:at.x,y:at.z,h:at.y} : null; }
      const shown=terrained();
      if (!shown) return undefined;
      const hit=shown.pick(aim(e).ray);
      return hit ? {x:hit.x,y:hit.z,h:hit.y} : null;
    },
    /** Height of the terrain at a place in the plan. */
    landHeight({x,y}:Vec) {
      const down=new THREE.Ray(new THREE.Vector3(x,1e5,y),new THREE.Vector3(0,-1,0));
      return landed ? built!.ground(down)?.point.y ?? null : terrained()?.pick(down)?.y ?? null;
    },
    /** Where the pointer meets the level plane at a height. Null above the horizon and where a pixel spans too much ground. */
    place(e:{clientX:number;clientY:number},h:number):Vec|null {
      const hit = aim(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-h),new THREE.Vector3());
      return hit && hit.distanceTo(camera.position)<30*Math.max(10,pilot.height) ? {x:hit.x,y:hit.z} : null;
    },
    /** Pixels per metre at a place, across the line of sight. */
    scale:({x,y}:Vec,h:number)=>canvas.clientHeight/
      (2*Math.tan(camera.fov*Math.PI/360)*Math.max(1,camera.position.distanceTo(new THREE.Vector3(x,h,y)))),
    /** Keep the camera where it is while the road under it changes. */
    hold:manual,
    bands(strips:EdgeStrip[],surface:Ribbon) {
      bands.geometry.dispose();
      bands.geometry=edgeGeometry(strips,surface);
      bore.geometry.dispose();
      bore.geometry=boreLines(surface);
      render();
    },
    grid(show:boolean) {
      if (show===net.visible) return;
      net.visible=show;
      // Fitting includes the foot of the height grid. Keep that framing in step with the grid until the author moves the camera.
      if (autoFit && current && !plan) fit(!!way);
      else render();
    },
    mark(p:Pin|null,overProfile:boolean) {
      focus=p;
      marker.visible=!!p && overProfile;
      if (p && overProfile) marker.position.set(p.x,p.h,p.y);
      render();
    },
    fit(spot?:Repair) {
      if (!spot) return fit();
      if (plan) return;
      manual();
      // Look steeply down at the road so nearby banks do not hide the chosen place.
      const distance=spot.span/(2*Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect));
      camera.position.set(spot.x,spot.h,spot.y).addScaledVector(new THREE.Vector3(0,3,1).normalize(),distance);
      camera.lookAt(spot.x,spot.h,spot.y);
      pilot.adopt(spot.h);
      render();
    },
    dispose() {
      if (pending!==undefined) cancelAnimationFrame(pending);
      if (animation!==undefined) window.clearTimeout(animation);
      observer.disconnect();
      theme.disconnect();
      removeTerrain();
      built?.dispose();
      lamps?.dispose();
      pools.material.dispose();
      delete canvas.dataset.roadLights;
      pilot.dispose();
      ground.dispose();
      edges.geometry.dispose();
      edges.material.dispose();
      guide.geometry.dispose();
      gap.geometry.dispose();
      gap.material.dispose();
      bands.geometry.dispose();
      bands.material.dispose();
      bore.geometry.dispose();
      bore.material.dispose();
      course.geometry.dispose();
      seams.geometry.dispose();
      seams.material.dispose();
      for (const map of [texture,colours,blank,blankColours]) map.dispose();
      heightPaint.dispose();
      net.geometry.dispose();
      net.material.dispose();
      asphalt.dispose();
      shade.material.dispose();
      marker.geometry.dispose();
      marker.material.dispose();
      clock.dispose();
      renderer.dispose();
    },
  };
}
