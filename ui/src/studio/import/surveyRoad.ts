import {type Vec} from "../curves";
import {trace,type Layout} from "../layout";
import {packRoad} from "../measured/road";
import {plane} from "../measured/roadFrame";
import {profile} from "../profile";
import {ribbon,type Row} from "../road";
import {faceEdges,splitFace,type Face} from "../surfaceClip";
import {link,type Edge,type GroundPoint} from "../terrainField";
import {cornerKey,type Slab} from "./deckEdges";
import {GROUND,OUTER_GROUND,TILED} from "./horizon";
import {STRIDE} from "./kn5Read";
import type {RoadMesh} from "./measuredRoad";

interface Source {meshes:readonly RoadMesh[];materials:readonly {name:string}[]}
const FLOATS=STRIDE/4;

/** Boundary of one piece. Keep the centre of an end if the road makes a corner there. Pure. */
function edgesOf(rows:Row[]) {
  const edges:Edge[]=[];
  function join(a:Vec,b:Vec) {
    const edge=link({x:a.x,z:a.y,h:0},{x:b.x,z:b.y,h:0});
    if (edge.length2) edges.push(edge);
  }
  for (let i=1;i<rows.length;i++) {
    join(rows[i-1].left,rows[i].left);
    join(rows[i].right,rows[i-1].right);
  }
  const a=rows[0],b=rows.at(-1)!;
  if (a.rim) { join(a.right,a); join(a,a.left); } else join(a.right,a.left);
  if (b.rim) { join(b.left,b); join(b,b.right); } else join(b.left,b.right);
  return faceEdges(edges);
}

/** When the border nearly coincides with an original edge, the tiny outside polygon
 * can collapse in the shared cut. Clip that one face against the individual guide cells.
 * The transverse edge of a slab may differ from its centre vertex by one float32 step. Pure. */
function alongCell(face:Face,corners:Vec[]) {
  let polygon:GroundPoint[]=face;
  for (let k=0;k<corners.length;k++) {
    const r=corners[k],s=corners[(k+1)%corners.length];
    const side=(p:GroundPoint)=>(s.x-r.x)*(p.z-r.y)-(s.y-r.y)*(p.x-r.x);
    if (!polygon.some(p=>side(p)<0)) continue;
    const next:GroundPoint[]=[];
    let a=polygon.at(-1)!;
    for (const b of polygon) {
      const u=side(a),v=side(b);
      if (u*v<0) {
        const t=u/(u-v);
        next.push({x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),h:a.h+t*(b.h-a.h)});
      }
      if (v>=0) next.push(b);
      a=b;
    }
    if (next.length<3) return [];
    polygon=next;
  }
  const faces:Face[]=[];
  for (let k=2;k<polygon.length;k++) faces.push([polygon[0],polygon[k-1],polygon[k]]);
  return faces;
}

interface Place {q:number; v:number; offset:number}
// Roundoff in a parameter on a shared edge. On a hundred-metre road this is one micrometre.
const JOIN=1e-8;
const unit=(t:number)=>t<JOIN ? 0 : t>1-JOIN ? 1 : t;

/** Locate a point on one half of a road cell. Use both diagonally opposed triangles,
 * so a turn that collapses one edge to a point still has a well-defined coordinate. Pure. */
function locate(p:GroundPoint,a:Row,b:Row,i:number,left:boolean,back:boolean):Place|undefined {
  const x0=left ? a.left : a,x1=left ? b : b.right;
  const next=left ? b.left : b,side=left ? a : a.right;
  const from=back ? x1 : x0,to=back ? side : next,across=back ? next : side;
  const dx=to.x-from.x,dz=to.y-from.y,ex=across.x-from.x,ez=across.y-from.y;
  const x=p.x-from.x,z=p.z-from.y,det=dx*ez-dz*ex;
  if (!det) return;
  const t=(x*ez-z*ex)/det,f=(z*dx-x*dz)/det;
  if (t< -JOIN || f< -JOIN || t+f>1+JOIN) return;
  const u=unit(back ? 1-t : t),v=((left ? 0 : 1)+unit(back ? 1-f : f))/2;
  return {q:i+u,v,offset:p.h-plane(a,b,u,v)};
}

/** Collect whole triangles in the band's coordinates, cutting only actual road boundaries. */
function piece(rows:Row[],plate?:Slab) {
  const near:number[]=[],edges=edgesOf(rows),points=new Map<string,number>();
  const vertices:number[]=[],indices:number[]=[],grip:number[]=[];
  function position(p:GroundPoint) {
    // Both halves of a slab share the same crown. Averaging the two float32 rims
    // in double precision can leave that exact vertex just outside the end cap.
    if (plate) for (const q of [0,rows.length-1]) {
      const row=rows[q];
      if (Math.fround(row.x)===p.x && Math.fround(row.y)===p.z) return {q,v:.5,offset:p.h-row.h};
    }
    for (const i of near) {
      const a=rows[i],b=rows[i+1];
      const hit=locate(p,a,b,i,true,false) ?? locate(p,a,b,i,true,true) ??
        locate(p,a,b,i,false,false) ?? locate(p,a,b,i,false,true);
      if (hit) return hit;
    }
  }
  function vertex(p:GroundPoint) {
    const key=cornerKey(p.x,p.h,p.z),old=points.get(key);
    if (old!==undefined) return old;
    const hit=position(p);
    if (!hit) return;
    const index=vertices.length/3;
    vertices.push(hit.q,hit.v,hit.offset);
    points.set(key,index);
    return index;
  }
  function append([a,b,c]:Face,contact:number,created:boolean) {
    if (created) {
      // Earcut can connect three collinear cuts on the same border. Remove only
      // zero-area construction faces within the rounding error of the two products.
      const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z;
      const error=Number.EPSILON*(Math.abs(a.x)+Math.abs(a.z))*(Math.abs(dx)+Math.abs(dz)+Math.abs(ex)+Math.abs(ez));
      if (Math.abs(dx*ez-ex*dz)<=error) return true;
    }
    const i=vertex(a);
    if (i===undefined) return false;
    const j=vertex(b);
    if (j===undefined) return false;
    const k=vertex(c);
    if (k===undefined) return false;
    if (i!==j && j!==k && k!==i) {
      indices.push(i,j,k); grip.push(contact);
    }
    return true;
  }
  function add(face:Face,contact:number) {
    if (plate && !plate.corners.has(cornerKey(face[0].x,face[0].h,face[0].z))) return;
    // A matched deck supplies its own transverse edges. Keep each complete facet
    // intact, even when the float32 crown and either edge round in opposite directions.
    if (plate && append(face,contact,false)) return;
    const boundary=edges(face),cut=splitFace(face,boundary,true);
    const [p,q,r]=face,plane=(q.x-p.x)*(r.z-p.z)!==(q.z-p.z)*(r.x-p.x);
    for (const triangle of cut?.inside ?? [face]) {
      if (append(triangle,contact,!!cut && plane) || !boundary.length) continue;
      for (const i of near) {
        const a=rows[i],b=rows[i+1];
        for (const cell of [[a.left,b.left,b,a],[a,b,b.right,a.right]]) {
          for (const clipped of alongCell(triangle,cell)) append(clipped,contact,plane);
        }
      }
    }
  }
  function finish() {
    if (!grip.length) return;
    // Drop tentative points belonging solely to discarded pieces beyond the edge.
    const remap=new Uint32Array(vertices.length/3);
    for (const i of indices) remap[i]=1;
    let n=0;
    for (let i=0;i<remap.length;i++) if (remap[i]) {
      remap[i]=n++;
      for (let k=0;k<3;k++) vertices[3*remap[i]+k]=vertices[3*i+k];
    }
    vertices.length=3*n;
    return packRoad(0,rows.length-1,{vertices:Float64Array.from(vertices),indices:Uint32Array.from(indices,i=>remap[i]),grip:Uint8Array.from(grip)});
  }
  return {rows,near,add,finish,plate};
}

type Piece=ReturnType<typeof piece>;
interface Cell {part:Piece;i:number;x0:number;x1:number;z0:number;z1:number;seen:number}
// Roughly two lanes per square. Index a crossing independently on the ground and on the deck.
const SIZE=8,key=(x:number,z:number)=>x*2**23+z;
function index(parts:Piece[]) {
  const grids=[new Map<number,Cell[]>(),new Map<number,Cell[]>()];
  for (const part of parts) {
    const {rows}=part,grid=grids[part.plate ? 1 : 0];
    for (let i=0;i<rows.length-1;i++) {
      const a=rows[i],b=rows[i+1];
      const x0=Math.min(a.left.x,a.x,a.right.x,b.left.x,b.x,b.right.x),x1=Math.max(a.left.x,a.x,a.right.x,b.left.x,b.x,b.right.x);
      const z0=Math.min(a.left.y,a.y,a.right.y,b.left.y,b.y,b.right.y),z1=Math.max(a.left.y,a.y,a.right.y,b.left.y,b.y,b.right.y);
      const cell={part,i,x0,x1,z0,z1,seen:0};
      for (let x=Math.floor(x0/SIZE);x<=x1/SIZE;x++) for (let z=Math.floor(z0/SIZE);z<=z1/SIZE;z++) {
        const k=key(x,z),list=grid.get(k);
        if (list) list.push(cell); else grid.set(k,[cell]);
      }
    }
  }
  return grids;
}

/** Separate the driving layer once. A mapped tunnel cut in the ground can have no
 * slab at all, and an unrelated road can run underneath a real bridge. Pure. */
export function surveyRoad(plan:Layout,{meshes,materials}:Source,slabs:Slab[]) {
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  const parts=surface.parts.map(({rows})=>{
    const at=(rows[0].s+rows.at(-1)!.s)/2;
    return piece(rows,slabs.find(s=>s.from<=at && at<=s.to));
  });
  const grids=index(parts),active:Piece[]=[];
  let mark=0;
  for (const {vertices:v,indices:t,source:{name,material}} of meshes) {
    const deck=/^\d*ROAD_deck_/.test(name) && !name.includes("_deck_junction_"),ground=GROUND.exec(name);
    if (!deck && (!ground || name.startsWith(OUTER_GROUND) || ground[2]!=="ground" && !TILED.test(materials[material].name))) continue;
    const grid=grids[deck ? 1 : 0],contact=deck || ground?.[1]==="ROAD" ? 1 : ground?.[1]==="GRAVEL" ? 2 : 0;
    if (!grid.size) continue;
    const point=(k:number)=>({x:v[k],h:v[k+1],z:v[k+2]});
    for (let k=0;k<t.length;k+=3) {
      const a=t[k]*FLOATS,b=t[k+1]*FLOATS,c=t[k+2]*FLOATS;
      const x0=Math.min(v[a],v[b],v[c]),x1=Math.max(v[a],v[b],v[c]);
      const z0=Math.min(v[a+2],v[b+2],v[c+2]),z1=Math.max(v[a+2],v[b+2],v[c+2]);
      mark++;
      for (let x=Math.floor(x0/SIZE);x<=x1/SIZE;x++) for (let z=Math.floor(z0/SIZE);z<=z1/SIZE;z++) {
        const list=grid.get(key(x,z));
        if (!list) continue;
        for (const cell of list) {
          if (cell.seen===mark || x1<cell.x0 || x0>cell.x1 || z1<cell.z0 || z0>cell.z1) continue;
          cell.seen=mark;
          if (!cell.part.near.length) active.push(cell.part);
          cell.part.near.push(cell.i);
        }
      }
      if (!active.length) continue;
      const face:Face=[point(a),point(b),point(c)];
      for (const part of active) { part.add(face,contact); part.near.length=0; }
      active.length=0;
    }
  }
  return {...plan,nodes:plan.nodes.map((node,i)=>{
    const measured=parts[i]?.finish();
    return measured && node.curve.kind==="band" ? {...node,curve:{...node.curve,surface:[measured]}} : node;
  })};
}
