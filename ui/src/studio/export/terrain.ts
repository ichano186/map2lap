import type {shapeTerrain,TerrainSites} from "../terrain";
import {normals,scanned,type SurfaceTile,type TerrainSkin} from "../terrainSkin";
import {reached} from "../ground/pieces";
import type {GroundPaving} from "../ground/paving";
import type {GroundStroke} from "../ground/strokes";
import type {Part} from "./scene";

interface Top {position:Float32Array; normal:Float32Array;tint?:Uint8Array}

/** Upright scans follow the dominant side of a wall. Duplicate a vertex only where
 * projection changes, with exactly the same normal and position on both sides. Pure. */
function tiled({position:p,normal:n,tint:colours}:Top,faces:Uint32Array,tile:SurfaceTile,wall=false):Part {
  const keys=new Map<number,number>(),indices=new Uint32Array(faces.length);
  for (let i=0;i<faces.length;i+=3) {
    let side=0;
    if (wall) {
      const a=3*faces[i], b=3*faces[i+1], c=3*faces[i+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      const nx=y*w-z*v,nz=x*v-y*u;
      side=Math.abs(nx)>Math.abs(nz) ? (nx>0 ? 1 : 2) : (nz>0 ? 3 : 4);
    }
    for (let k=i;k<i+3;k++) {
      const key=faces[k]*5+side;
      let local=keys.get(key);
      if (local===undefined) { local=keys.size; keys.set(key,local); }
      indices[k]=local;
    }
  }
  const position=new Float32Array(keys.size*3), normal=new Float32Array(position.length);
  const uv=new Float32Array(keys.size*2), tangent=new Float32Array(keys.size*4);
  const tint=colours && !wall ? new Uint8Array(keys.size*4) : undefined;
  for (const [key,i] of keys) {
    const vertex=Math.floor(key/5),j=3*vertex,side=key%5;
    if (tint && colours) for (let k=0;k<4;k++) tint[4*i+k]=colours[4*vertex+k];
    const x=p[j],y=p[j+1],z=p[j+2];
    for (let k=0;k<3;k++) { position[3*i+k]=p[j+k]; normal[3*i+k]=n[j+k]; }
    uv[2*i]=(side===1 ? -z : side===2 ? z : side===4 ? -x : x)/tile.metres;
    uv[2*i+1]=(wall ? -y : z)/(tile.along ?? tile.metres);
    // Orthogonal derivative along U. Down the image is -Y on rock, +Z on the ground.
    const tx=wall ? n[j+2] : n[j+1], ty=wall ? 0 : -n[j], tz=wall ? -n[j] : 0;
    const length=Math.hypot(tx,ty,tz);
    tangent[4*i]=length ? tx/length : 1;
    tangent[4*i+1]=length ? ty/length : 0;
    tangent[4*i+2]=length ? tz/length : 0;
    tangent[4*i+3]=-1;
  }
  return {position,normal,tangent,uv,indices,...(tint && {tint}),
    material:scanned(tile)};
}

/** glTF has no AC terrain shader. Give Blender separate, editable materials for the dominant
 * surface of each triangle, keeping the scan scale and the shared normals at every join. Pure. */
function blenderGround(top:Top,indices:Uint32Array,tiles:SurfaceTile[],weights?:Float32Array) {
  if (!weights) return [tiled(top,indices,tiles[0])];
  const groups=tiles.map(()=>[] as number[]);
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    let best=-1,slot=0;
    for (let j=0;j<4;j++) {
      const w=weights[4*a+j]+weights[4*b+j]+weights[4*c+j];
      if (w>best) { best=w; slot=j; }
    }
    groups[slot].push(a,b,c);
  }
  return groups.flatMap((group,j)=>group.length ? [tiled(top,new Uint32Array(group),tiles[j])] : []);
}

/** Pure. */
export function joined(a:Uint32Array,b:Uint32Array) {
  const all=new Uint32Array(a.length+b.length);
  all.set(a);
  all.set(b,a.length);
  return all;
}

/** A dyed scan is a picture of its own. Pure. */
function named(tile:SurfaceTile):SurfaceTile {
  const {texture,source}=scanned(tile);
  return {...tile,texture,source};
}

/** Exclude the preview bed and skirts. The road and cliff boundaries share exact edge positions. Pure. */
export function groundParts(land:ReturnType<typeof shapeTerrain>,{x0,z0,x1,z1}:TerrainSites["bounds"],skin:TerrainSkin|undefined,ac:boolean,
  strokes?:readonly GroundStroke[],paving?:GroundPaving,base?:readonly string[]) {
  const {positions:p,triangles:t,distances,cliffStart,bedStart}=land;
  const count=distances.indexOf(-1);
  const position=p.subarray(0,count*3),steep=t.subarray(cliffStart,bedStart);
  // Paint covers walls too, in AC and in the preview.
  const [painted,walls,paintedGrip,wallGrip]=reached(p,steep,ac ? strokes : undefined,land.grip?.subarray(cliffStart/3),base);
  const start=paving?.end ?? 0;
  let grip=land.grip?.subarray(start/3,cliffStart/3);
  if (grip && paintedGrip?.length) {
    const all=new Uint8Array(grip.length+paintedGrip.length);
    all.set(grip); all.set(paintedGrip,grip.length);
    grip=all;
  }
  const flat=t.subarray(start,cliffStart);
  const indices=painted.length ? joined(flat,painted) : flat;
  const normal=land.normal?.subarray(0,count*3) ?? normals(position,t.subarray(0,bedStart));
  const top:Top={position,normal};
  if (land.tint) top.tint=land.tint.subarray(0,count*4);
  const weights=skin?.layers.length!==1 ? land.weights?.subarray(0,count*4) : undefined;
  let parts:Part[];
  // Land without a design has a scan for its walls only.
  const own=skin?.layers.length ? skin.layers : undefined;
  if (own && !ac) {
    parts=blenderGround(top,indices,own,weights);
  } else {
    const width=x1-x0,height=z1-z0,uv=new Float32Array(count*2);
    for (let i=0;i<count;i++) {
      uv[2*i]=(position[3*i]-x0)/width;
      uv[2*i+1]=(position[3*i+2]-z0)/height;
    }
    const tiles=own ?? (ac && skin?.base && skin.cliff && [named(skin.base),{...named(skin.cliff),whole:true}]);
    const layers=tiles ? {tiles,width,height} : undefined;
    parts=[{...top,indices,grip,uv,weights,walls:skin?.base && walls,material:{name:"Landscape",texture:"ground",layers}}];
  }
  if (skin?.cliff && walls.length) parts.push({...tiled(top,walls,skin.cliff,true),grip:wallGrip});
  const asphalt=paving && {...tiled({position,normal},t.subarray(0,start),paving.tile),grip:land.grip!.subarray(0,start/3)};
  return {parts,asphalt};
}
