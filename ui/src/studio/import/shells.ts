import {bridgeRuns,bridgeShells} from "../bridgeDeck";
import type {SongDesign} from "../../designCatalog";
import {DECK} from "../bridges";
import type {EdgeSurface} from "../edges";
import {brushFinish,brushShell} from "../paintedGround";
import {normals} from "../terrainSkin";
import {FLOATS,type Cover} from "./cutting";
import type {Shell} from "../designShells";
import {edgeField} from "../terrainField";
import {tunnelShells} from "../tunnelTube";
import {vergeMeshes} from "../verges";
import {fittedMeshes,shellWalls} from "../export/assetto";
import {kn5Track} from "../export/kn5";
import type {Kn5Track} from "../export/kn5Pack";
import type {Textures} from "../export/scene";
import type {Paint,Part} from "../model";
import type {Bed} from "./roadbed";
import type {Beside} from "./roads";
import type {Works} from "./works";

/** The ground under a bridge is read this far apart, in metres, to stand its piers on. */
const SAMPLE=3;

/** What Studio builds along an edited road in finished land: strips, kerbs and barriers beside it, bridges and tunnels. The same meshes as on
 * a drawn track. others: the other roads of the land, on which no pier stands. Pure. */
export function roadShells({side,grounds}:Pick<Works,"side"|"grounds">,{level}:Pick<Bed,"level">,others:readonly Beside[]=[]):Shell[] {
  const {driving,verges,points}=side, {guide,bridge,tunnel,clear,open}=driving;
  if (!verges) return [];
  const shells=vergeMeshes(verges);
  if (bridge) {
    const positions:number[]=[], distances:number[]=[];
    for (const [from,to] of bridgeRuns(bridge,guide.length)) for (let i=from,next=-Infinity;i<=to;i++) {
      const {x,y,h,s,left,right}=guide[i], dx=right.x-left.x, dy=right.y-left.y, width=Math.hypot(dx,dy) || 1, half=width/2+SAMPLE;
      if (s<next) continue;
      next=s+SAMPLE;
      for (let o=-half;o<=half;o+=SAMPLE) {
        const px=x+dx/width*o, pz=y+dy/width*o, ground=level(px,pz,h-DECK);
        if (ground!==null) { positions.push(px,ground,pz); distances.push(1); }
      }
    }
    distances.push(-1);
    const own=edgeField(side.outline(points,grounds.map(on=>!on)));
    const outside:typeof own=(x,z)=>{
      const near=own(x,z);
      return {...near,d:others.reduce((d,{a,b,half})=>{
        const ex=b.x-a.x, ey=b.y-a.y, t=Math.min(1,Math.max(0,((x-a.x)*ex+(z-a.y)*ey)/(ex*ex+ey*ey || 1)));
        return Math.min(d,Math.hypot(a.x+t*ex-x,a.y+t*ey-z)-half);
      },near.d)};
    };
    shells.push(...bridgeShells({guide,verges,bridge,open,contact:0,outside},positions.length ? {positions:Float32Array.from(positions),distances:Float32Array.from(distances)} : undefined));
  }
  return [...shells,...tunnelShells({guide,verges,tunnel,clear,open})];
}

/** Ground that the brush painted onto finished land. Pure. */
export const paintShells=(painted:readonly Cover[],world?:SongDesign):Shell[]=>painted.map(({name,vertices:v,indices})=>{
  const type=name.replace(/^painted_|\d+$/g,"") as EdgeSurface, {material,metres:[across,along]}=brushFinish(type,world), n=v.length/FLOATS;
  const position=new Float32Array(3*n), uv=new Float32Array(2*n), triangles=Uint32Array.from(indices);
  for (let i=0;i<n;i++) {
    const [x,y,z]=v.subarray(i*FLOATS);
    position.set([x,y,z],3*i);
    uv.set([x/across,z/along],2*i);
  }
  return brushShell(type,{position,uv,indices:triangles,normal:normals(position,triangles),material});
});

/** The finishes of some shells, each once. Pure. */
export const paintsOf=(shells:readonly Shell[])=>[...new Map(shells.flatMap(s=>s.parts.map(({material}):[string,Paint]=>[JSON.stringify(material),material]))).values()];

/** Put what Studio built into the parts of an opened track, with its own materials and pictures behind those of the track. walls: more of them,
 * those of a design. Pure. */
export function addShells(track:Kn5Track,shells:readonly Shell[],pictures:Textures,walls:readonly Part[]=[]):Kn5Track {
  if (!shells.length && !walls.length) return track;
  // Nobody sees the walls that hold a car. They need a material all the same.
  const all=[...shells], wall=[...walls,...shells.length ? shellWalls(all,shells[0].parts[0].material) : []];
  const {textures,materials,meshes}=kn5Track([...fittedMeshes(all),...wall.length ? [{name:"1WALL_studio",parts:wall}] : []],pictures), first=track.materials.length;
  // A track that was exported from here before has some of the pictures already.
  const has=new Set(track.textures.map(t=>t.name));
  return {...track,textures:[...track.textures,...textures.filter(t=>!has.has(t.name))],materials:[...track.materials,...materials],
    meshes:[...track.meshes,...meshes.map(m=>({...m,material:m.material+first}))]};
}
