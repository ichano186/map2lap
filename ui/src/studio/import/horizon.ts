import {STRIDE} from "./kn5Read";
import type {Kn5,Kn5Mesh} from "./kn5Read";
const FLOATS=STRIDE/4;
// KN5 uses unsigned 16-bit vertex numbers. A tile cut across the perimeter can need more than one batch.
const MOST=65535;
// Stitching may have divided a tile or a bridge. The ground material distinguishes them.
export const GROUND=/^\d*(ROAD|GRASS|GRAVEL)_(ground|stitch(?:cut)?_)/;
export const TILED=/^ground_(-?\d+)_(-?\d+)$/;

/** Triangulate a facet after inserting intermediate samples on its sides. */
function fan<T>(out:T[],a:T,b:T,c:T,ab:T[],bc?:T[],ca?:T[]) {
  if (ca) fan(out,c,a,ab[0],ca);
  else out.push(a,ab[0],c);
  for (let i=1;i<ab.length;i++) out.push(ab[i-1],ab[i],c);
  if (bc) fan(out,b,c,ab.at(-1)!,bc);
  else out.push(ab.at(-1)!,b,c);
}

interface Mesh {source:Kn5Mesh;vertices:Float32Array;indices:Uint16Array;shown:boolean}
interface Piece {vertices:Float32Array;indices:Uint16Array;sphere:number[]}
type Within=(x:number,z:number,nearest?:number[])=>boolean;

export const OUTER_GROUND="1GRASS_ground_far_";

// Each generated detail tile spans 256 m. Only the two kilometres around their union belong to the Studio ground.
const TILE=256,RANGE=2000;
// The plan spans ±10 million metres, fewer than 40,000 tiles per direction.
const key=(i:number,j:number)=>i*131072+j;

/** Occupied detail tiles in AC coordinates. The second number in a material name counts north, opposite to AC z. Pure. */
function tiles({meshes,materials}:Pick<Kn5,"materials"|"meshes">) {
  const found=new Set<number>(),out:number[][]=[];
  for (const {name,material,indices} of meshes) {
    if (!indices || !GROUND.test(name) || found.has(material)) continue;
    found.add(material);
    const m=TILED.exec(materials[material].name);
    if (m) out.push([Number(m[1]),-1-Number(m[2]),material]);
  }
  return out;
}

/** Classify whole squares first. Only the outermost squares need a distance to the nearest actual edge or corner. Pure. */
function reach(detail:number[][],radius=RANGE):Within {
  const span=Math.ceil(radius/TILE);
  const cells=new Map<number,number[]|true>();
  for (const [i,j] of detail) {
    for (let a=-span;a<=span;a++) for (let b=-span;b<=span;b++) {
      const k=key(i+a,j+b), listed=cells.get(k);
      if (listed===true) continue;
      if (a*a+b*b<=(radius/TILE)**2) { cells.set(k,true); continue; }
      if (Math.max(0,Math.abs(a)-1)**2+Math.max(0,Math.abs(b)-1)**2>(radius/TILE)**2) continue;
      const partial=listed ?? [];
      partial.push((i+.5)*TILE,(j+.5)*TILE);
      if (!listed) cells.set(k,partial);
    }
  }
  return (x,z,nearest)=>{
    const candidates=cells.get(key(Math.floor(x/TILE),Math.floor(z/TILE)));
    if (!candidates || candidates===true) return !!candidates;
    let closest=Infinity;
    for (let k=0;k<candidates.length;k+=2) {
      const dx=Math.max(0,Math.abs(x-candidates[k])-TILE/2),dz=Math.max(0,Math.abs(z-candidates[k+1])-TILE/2);
      if (nearest) {
        const d=dx*dx+dz*dz;
        if (d<closest) { closest=d; nearest[0]=candidates[k]; nearest[1]=candidates[k+1]; }
        continue;
      }
      // On a tangent, adding the short leg's square to the full radius would round it away and leave a sliver.
      if (dx>dz ? dz*dz<=radius*radius-dx*dx : dx*dx<=radius*radius-dz*dz) return true;
    }
    return closest<=radius*radius;
  };
}

interface Geometry {vertices:Float32Array;indices:Uint16Array|number[];keep:Uint8Array}
interface Grid {steps:Uint16Array;edge:Uint8Array;keep:Uint8Array}
interface Knot {x:number;z:number;h:number;nx:number;ny:number;nz:number;step:number;fixed:boolean}
interface Line {points:Knot[];step:number}
interface Weight {sum:number;total:number;fade:number}
type Ramp=Map<number,Map<number,Weight>>;
type Lines=Map<number,Line>;

// Coordinates on a generated grid are integer metres. At an existing cut the detailed terrain can also have fractional points.
const pointKey=(x:number,z:number)=>Number.isInteger(x) && Number.isInteger(z) ? x*33554432+z : x+","+z;

/** Collect the highest resolution sample at a grid junction, including across KN5 mesh boundaries. */
function record(nodes:Map<number|string,Knot>,v:Float32Array,k:number,step:number) {
  const x=v[k],z=v[k+2],id=pointKey(x,z),old=nodes.get(id);
  // Adjacent detailed shores can disagree at one corner. Meet the higher bank there and the next real point
  // on the lower bank. An extra vertex squeezed into that edge would make a vertical collision face.
  if (old && old.step<=step && (step || old.h>=v[k+1])) {
    if (old.step!==step) old.fixed=true;
    return;
  }
  nodes.set(id,{x,z,h:v[k+1],nx:v[k+3],ny:v[k+4],nz:v[k+5],step,fixed:!step || !!old});
}

/** Two horizontal triangles form one grid cell. A vertical skirt gives no projected area and contributes no heights. Pure. */
function spacing({vertices:v,indices}:Mesh) {
  const steps=new Uint16Array(v.length/FLOATS);
  for (let k=0;k<indices.length;k+=3) {
    const a=indices[k],b=indices[k+1],c=indices[k+2],i=a*FLOATS,j=b*FLOATS,l=c*FLOATS;
    const area=(v[j]-v[i])*(v[l+2]-v[i+2])-(v[j+2]-v[i+2])*(v[l]-v[i]);
    if (area) steps[a]=steps[b]=steps[c]=Math.sqrt(Math.abs(area));
  }
  return steps;
}

/** A moved boundary point pulls the next row of its own grid with it. Larger steps need a longer ramp.
 * A smoothstep over 1.5 times the rise adds at most a 1:1 grade. Stay inside one more tile even on a broken height plan. */
function spread(ramps:Ramp,x:number,z:number,step:number,delta:number) {
  if (!delta) return;
  const radius=Math.min(TILE,Math.max(2*step,1.5*Math.abs(delta))),rows=Math.ceil(radius/step);
  let grid=ramps.get(step);
  if (!grid) { grid=new Map(); ramps.set(step,grid); }
  for (let i=1-rows;i<rows;i++) for (let j=1-rows;j<rows;j++) {
    const d2=i*i+j*j;
    if (!d2 || d2*step*step>=radius*radius) continue;
    const t=1-Math.sqrt(d2)*step/radius, fade=t*t*(3-2*t), w=fade/d2;
    const id=(x+i*step)*33554432+z+j*step;
    const at=grid.get(id) ?? {sum:0,total:0,fade:0};
    at.sum+=delta*w; at.total+=w; at.fade=Math.max(at.fade,fade);
    grid.set(id,at);
  }
}

function delta(ramps:Ramp,x:number,z:number,step:number) {
  const w=ramps.get(step)?.get(x*33554432+z);
  return w ? w.sum*w.fade/w.total : 0;
}

/** A 256 m stretch of grid line. A new point between the ends can only lie on this same stretch. */
function along(lines:Lines,k:number,p:Knot) {
  const line=lines.get(k);
  if (line) { line.points.push(p); line.step=Math.min(line.step,p.step); }
  else lines.set(k,{points:[p],step:p.step});
}

/** The detailed tiles keep all their vertices. At a meeting of distant grids it is the coarser one that yields. */
function joins(detail:number[][],meshes:Mesh[],within:Within,near:Within) {
  const nodes=new Map<number|string,Knot>(),far=new Map<Mesh,Grid>(),ramps:Ramp=new Map();
  const byMaterial=new Map(detail.map(([i,j,material])=>[material,[i,j]])),filled=new Set(detail.map(([i,j])=>key(i,j)));
  for (const mesh of meshes) {
    const {source:{name,material},vertices:v}=mesh;
    if (name.startsWith("nocol_far_")) {
      const keep=new Uint8Array(v.length/FLOATS);
      for (let i=0;i<keep.length;i++) if (within(v[i*FLOATS],v[i*FLOATS+2])) keep[i]=1;
      if (!keep.includes(1)) continue;
      const steps=spacing(mesh),edge=new Uint8Array(steps.length);
      far.set(mesh,{steps,edge,keep});
      for (let i=0;i<steps.length;i++) {
        const k=i*FLOATS,x=v[k],z=v[k+2];
        if (!steps[i] || !Number.isInteger(x/TILE) && !Number.isInteger(z/TILE) || !near(x,z)) continue;
        edge[i]=1;
        record(nodes,v,k,steps[i]);
      }
    } else if (GROUND.test(name) && byMaterial.has(material)) {
      const [i,j]=byMaterial.get(material)!;
      const left=!filled.has(key(i-1,j)),right=!filled.has(key(i+1,j)),top=!filled.has(key(i,j-1)),bottom=!filled.has(key(i,j+1));
      if (!left && !right && !top && !bottom) continue;
      for (let k=0;k<v.length;k+=FLOATS) if (
        left && v[k]===i*TILE || right && v[k]===(i+1)*TILE || top && v[k+2]===j*TILE || bottom && v[k+2]===(j+1)*TILE
      ) record(nodes,v,k,0);
    }
  }
  // An edge can belong to two parts. Its sample exerts its pull only once.
  const seen=new Set<string>();
  for (const [{vertices:v},{steps,edge}] of far) for (let i=0;i<steps.length;i++) {
    if (!edge[i]) continue;
    const k=i*FLOATS,x=v[k],z=v[k+2],step=steps[i];
    const p=nodes.get(pointKey(x,z));
    if (!p || p.step>=step || p.h===v[k+1]) continue;
    const id=x+","+z+","+step;
    if (seen.has(id)) continue;
    seen.add(id);
    spread(ramps,x,z,step,p.h-v[k+1]);
  }
  const vertical:Lines=new Map(),horizontal:Lines=new Map();
  for (const p of nodes.values()) {
    if (!p.fixed) p.h+=delta(ramps,p.x,p.z,p.step);
    if (!(p.x%TILE) && p.z%TILE) along(vertical,key(p.x/TILE,Math.floor(p.z/TILE)),p);
    if (!(p.z%TILE) && p.x%TILE) along(horizontal,key(p.z/TILE,Math.floor(p.x/TILE)),p);
  }
  for (const line of vertical.values()) line.points.sort((a,b)=>a.z-b.z);
  for (const line of horizontal.values()) line.points.sort((a,b)=>a.x-b.x);
  return {far,nodes,ramps,vertical,horizontal};
}

type Seams=ReturnType<typeof joins>;

/** Match positions and normals on a shared edge. Use only the extended ground's picture coordinates. */
function match(v:Float32Array|number[],k:number,p:Knot) {
  v[k]=p.x; v[k+1]=p.h; v[k+2]=p.z;
  v[k+3]=p.nx; v[k+4]=p.ny; v[k+5]=p.nz;
}

/** Extra vertices along a coarse triangle edge, in that edge's direction. */
function insert(v:Float32Array,added:number[],{vertical,horizontal}:Seams,a:number,b:number) {
  const i=a*FLOATS,j=b*FLOATS;
  const axis=v[i]===v[j] ? 0 : v[i+2]===v[j+2] ? 2 : -1;
  if (axis<0 || v[i+axis]%TILE) return;
  const from=v[i+2-axis],to=v[j+2-axis],low=Math.min(from,to),high=Math.max(from,to);
  const line=(axis===0 ? vertical : horizontal).get(key(v[i+axis]/TILE,Math.floor(low/TILE)));
  if (!line || line.step>=high-low) return;
  const out:number[]=[];
  for (const p of line.points) {
    const u=axis===0 ? p.z : p.x;
    if (u<=low || u>=high) continue;
    const t=(u-from)/(to-from),k=added.length;
    for (let f=0;f<FLOATS;f++) added.push(v[i+f]+t*(v[j+f]-v[i+f]));
    match(added,k,p);
    out.push((v.length+k)/FLOATS);
  }
  if (out.length) return from<to ? out : out.reverse();
}

/** The joined grid before its outside edge is cut. Indices may temporarily exceed a KN5 vertex number. */
function joined(mesh:Mesh,seams:Seams):Geometry {
  const {vertices:v,indices}=mesh,{steps,edge,keep}=seams.far.get(mesh)!;
  for (let i=0;i<steps.length;i++) {
    const k=i*FLOATS,x=v[k],z=v[k+2];
    if (!steps[i]) continue;
    const p=edge[i] && seams.nodes.get(pointKey(x,z));
    if (p) match(v,k,p);
    else v[k+1]+=delta(seams.ramps,x,z,steps[i]);
  }
  const added:number[]=[],faces:number[]=[];
  let start=0;
  for (let k=0;k<indices.length;k+=3) {
    const a=indices[k],b=indices[k+1],c=indices[k+2];
    if (edge[a]+edge[b]+edge[c]<2) continue;
    const ab=insert(v,added,seams,a,b),bc=insert(v,added,seams,b,c),ca=insert(v,added,seams,c,a);
    if (!ab && !bc && !ca) continue;
    for (let i=start;i<k;i++) faces.push(indices[i]);
    if (ab) fan(faces,a,b,c,ab,bc,ca);
    else if (bc) fan(faces,b,c,a,bc,ca);
    else fan(faces,c,a,b,ca!);
    start=k+3;
  }
  if (!added.length) return {vertices:v,indices,keep};
  for (let i=start;i<indices.length;i++) faces.push(indices[i]);
  const vertices=new Float32Array(v.length+added.length);
  vertices.set(v); vertices.set(added,v.length);
  return {vertices,indices:faces,keep};
}

/** Last inside point of an edge from inside to outside. Pure. */
function fraction(within:Within,x:number,z:number,dx:number,dz:number) {
  let lo=0,hi=1;
  // At most a float's 24 significant bits can survive writing the mesh. The distant grid near the cut has 8–32 m cells.
  for (let i=0;i<24;i++) {
    const t=(lo+hi)/2;
    if (within(x+dx*t,z+dz*t)) lo=t;
    else hi=t;
  }
  return lo;
}

/** At a reentrant corner the two ends of the cut belong to different tiles. The boundary is their intersection.
 * Solve both squared distances to the tiles, where each gradient points away from the nearest edge or corner. Pure. */
function meeting(within:Within,x0:number,z0:number,x1:number,z1:number) {
  const a:number[]=[],b:number[]=[];
  within(x0,z0,a); within(x1,z1,b);
  if (!a.length || !b.length || a[0]===b[0] && a[1]===b[1]) return;
  const offset=(d:number)=>d>TILE/2 ? d-TILE/2 : d<-TILE/2 ? d+TILE/2 : 0;
  let x=(x0+x1)/2,z=(z0+z1)/2;
  // A triangle here spans at most 32 m on an arc with a 2000 m radius. Newton steps settle below KN5 precision.
  for (let i=0;i<6;i++) {
    const ax=offset(x-a[0]),az=offset(z-a[1]),bx=offset(x-b[0]),bz=offset(z-b[1]);
    const det=ax*bz-az*bx;
    if (!det) return;
    const u=(RANGE*RANGE-ax*ax-az*az)/2,w=(RANGE*RANGE-bx*bx-bz*bz)/2;
    x+=(u*bz-w*az)/det;
    z+=(ax*w-bx*u)/det;
  }
  return [Math.fround(x),Math.fround(z)];
}

/** Add a reentrant corner only if strictly inside the kept polygon. Interpolate height and UV on the original triangle. */
function corners(v:Float32Array,added:number[],within:Within,split:Map<number,number>) {
  const value=(i:number)=>i<v.length ? v[i] : added[i-v.length];
  return (p:number,q:number,r:number,s:number,t:number)=>{
    const a=p*FLOATS,b=q*FLOATS,c=r*FLOATS,h=s*FLOATS,k=t*FLOATS;
    const contact=meeting(within,value(h),value(h+2),value(k),value(k+2));
    if (!contact) return;
    const [x,z]=contact,dx=x-v[a],dz=z-v[a+2],bx=v[b]-v[a],bz=v[b+2]-v[a+2],cx=v[c]-v[a],cz=v[c+2]-v[a+2];
    const det=bx*cz-bz*cx,u=(dx*cz-dz*cx)/det,w=(bx*dz-bz*dx)/det;
    if (!(u>0 && w>0 && u+w<=1)) return;
    if (x===Math.fround(value(h)) && z===Math.fround(value(h+2)) ||
        x===Math.fround(value(k)) && z===Math.fround(value(k+2))) return;
    const index=(v.length+added.length)/FLOATS;
    for (let f=0;f<FLOATS;f++) added.push(v[a+f]+u*(v[b+f]-v[a+f])+w*(v[c+f]-v[a+f]));
    if (u+w===1) split.set(r*(v.length/FLOATS)+q,index);
    return index;
  };
}

/** A straight stretch of the outside may coincide exactly with the existing grid. Split its neighbour at the same point. */
function divide(faces:number[],split:Map<number,number>,size:number) {
  for (let k=0;k<faces.length;k+=3) {
    for (let i=0;i<3;i++) {
      const a=faces[k+i],b=faces[k+(i+1)%3],c=faces[k+(i+2)%3];
      if (a>=size || b>=size) continue;
      const d=split.get(a*size+b);
      if (d===undefined) continue;
      faces[k+(i+1)%3]=d;
      faces.push(d,b,c);
      break;
    }
  }
}

/** The cut of a grid edge with the outside of the band. Interpolate all eleven KN5 values on the original triangle.
 * Each pair has one inside end. Using it first gives adjacent triangles (even in separate meshes) an identical cut. */
function crossings(v:Float32Array,within:Within,added:number[]) {
  const cache=new Map<number,number>();
  return (inside:number,outside:number)=>{
    const edge=inside*(v.length/FLOATS)+outside, known=cache.get(edge);
    if (known!==undefined) return known;
    const a=inside*FLOATS,b=outside*FLOATS,x=v[a],z=v[a+2],dx=v[b]-x,dz=v[b+2]-z;
    const lo=fraction(within,x,z,dx,dz);
    if (Math.fround(x+dx*lo)===x && Math.fround(z+dz*lo)===z) return inside;
    const index=(v.length+added.length)/FLOATS;
    for (let k=0;k<FLOATS;k++) added.push(v[a+k]+(v[b+k]-v[a+k])*lo);
    cache.set(edge,index);
    return index;
  };
}

/** Keep original triangle order, omitting the vertical curtains the generator hangs below its tile edges. Pure. */
function clipped({vertices:v,indices,keep:original}:Geometry,within:Within) {
  const keep=original.length===v.length/FLOATS ? original : new Uint8Array(v.length/FLOATS);
  if (keep!==original) keep.set(original);
  for (let i=original.length;i<keep.length;i++) if (within(v[i*FLOATS],v[i*FLOATS+2])) keep[i]=1;
  const split=new Map<number,number>(),added:number[]=[],faces:number[]=[],cut=crossings(v,within,added),corner=corners(v,added,within,split);
  for (let k=0;k<indices.length;k+=3) {
    const a=indices[k],b=indices[k+1],c=indices[k+2],count=keep[a]+keep[b]+keep[c];
    if (!count) continue;
    const i=a*FLOATS,j=b*FLOATS,l=c*FLOATS;
    if ((v[j]-v[i])*(v[l+2]-v[i+2])===(v[l]-v[i])*(v[j+2]-v[i+2])) continue;
    if (count===3) { faces.push(a,b,c); continue; }
    // Rotate until the odd corner leads. There is either a smaller triangle left, or a trapezoid.
    const [p,q,r]=keep[b]===keep[c] ? [a,b,c] : keep[a]===keep[c] ? [b,c,a] : [c,a,b];
    if (count===1) {
      const s=cut(p,q),t=cut(p,r);
      if (s===p || t===p) continue;
      const d=corner(p,q,r,s,t);
      if (d===undefined) faces.push(p,s,t);
      else faces.push(p,s,d,p,d,t);
    } else {
      const s=cut(q,p),t=cut(r,p);
      if (s===q && t===r) continue;
      const d=corner(p,q,r,s,t);
      if (d===undefined) {
        if (s!==q) faces.push(s,q,r);
        if (t!==r) faces.push(s,r,t);
      } else {
        if (s!==q) faces.push(s,q,d);
        if (!split.has(r*keep.length+q)) faces.push(d,q,r);
        if (t!==r) faces.push(d,r,t);
      }
    }
  }
  if (split.size) divide(faces,split,keep.length);
  return {faces,added};
}

/** Compact the retained vertices, sharing every cut across adjoining faces. Only the rare overflowing mesh needs a split. Pure. */
function pieces(mesh:Geometry,within:Within) {
  const {faces,added}=clipped(mesh,within),v=mesh.vertices,out:Piece[]=[];
  const id=new Uint32Array((v.length+added.length)/FLOATS);
  let start=0;
  while (start<faces.length) {
    const indices=new Uint16Array(Math.min(3*MOST,faces.length-start));
    const vertices=new Float32Array(Math.min(MOST,id.length)*FLOATS);
    let used=0,n=0;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
    while (n<indices.length) {
      if (used+3>MOST && used+Number(!id[faces[start]])+Number(!id[faces[start+1]])+Number(!id[faces[start+2]])>MOST) break;
      for (let k=0;k<3;k++) {
        const original=faces[start++];
        if (!id[original]) {
          const offset=original*FLOATS, data=offset<v.length ? v : added, at=offset<v.length ? offset : offset-v.length;
          for (let f=0;f<FLOATS;f++) vertices[used*FLOATS+f]=data[at+f];
          x0=Math.min(x0,data[at]); x1=Math.max(x1,data[at]);
          y0=Math.min(y0,data[at+1]); y1=Math.max(y1,data[at+1]);
          z0=Math.min(z0,data[at+2]); z1=Math.max(z1,data[at+2]);
          id[original]=++used;
        }
        indices[n++]=id[original]-1;
      }
    }
    const sphere=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,Math.hypot(x1-x0,y1-y0,z1-z0)/2];
    out.push({vertices:used===id.length ? vertices : vertices.slice(0,used*FLOATS),indices:n===indices.length ? indices : indices.slice(0,n),sphere});
    if (start<faces.length) id.fill(0);
  }
  return out;
}

/** Turn the two kilometres of distant terrain around the detailed tiles into ground.
 * Placement records refer to existing KN5 mesh numbers. Never move another mesh into an empty slot. */
export function extendGround(kn5:Pick<Kn5,"materials"|"meshes">,meshes:Mesh[]):void {
  const detail=tiles(kn5);
  if (!detail.length) return;
  // The cut may pass between two samples of different grids. Join the full edge before interpolating its endpoint.
  const within=reach(detail),seams=joins(detail,meshes,within,reach(detail,RANGE+TILE));
  for (const mesh of meshes) {
    const {source}=mesh;
    if (!source.name.startsWith("nocol_far_")) continue;
    const parts=seams.far.has(mesh) ? pieces(joined(mesh,seams),within) : [];
    if (!parts.length) {
      source.indices=source.vertices=0;
      source.renderable=mesh.shown=false;
      mesh.vertices=new Float32Array(0);
      mesh.indices=new Uint16Array(0);
      continue;
    }
    const name=source.name.replace(/^nocol_far_/,OUTER_GROUND);
    for (const [i,{vertices,indices,sphere}] of parts.entries()) {
      const part=i ? {...source} : source;
      part.name=i ? name+"_part_"+i : name;
      part.sphere=sphere;
      part.vertices=vertices.length/FLOATS;
      part.indices=indices.length;
      if (!i) { mesh.vertices=vertices; mesh.indices=indices; }
      else { kn5.meshes.push(part); meshes.push({...mesh,source:part,vertices,indices}); }
    }
  }
}
