import type {Vec} from "../curves";
import {locator,ROW,type Frame} from "./deform";
import {STRIDE} from "./kn5Read";
import {partsOf} from "./parts";
import type {MappedRoad} from "./roads";

const FLOATS=STRIDE/4;
/** The picture of a ground tile lies at the world's phase: this much of it per metre (UV_SCALE of track/groundmaterial.py), a tile is 256 m wide. */
const TILE=256, PICTURE=.96875/TILE;
/** The land closes over the road in pieces of at most this length in metres. Longer ones would leave the bends of a hairpin. */
const PIECE=4;
/** The painted edge of the asphalt fades out within this distance. */
const FADE=1;
/** Asphalt that reaches further than this past the road's own edge belongs to a junction or a car park. */
const WIDEST=4;
/** Ground and paint this far above or below the road belong to another level: the river under a bridge, the road above a hairpin. */
const LEVEL=2;
/** A mapped road runs along the opened one if it lies this close to its middle and within 25 degrees of its direction. */
const ALONG_M=2.5, ALONG=Math.cos(25*Math.PI/180);

const GROUND=/^\d*(ROAD|GRASS|GRAVEL)_ground/;
/** What only lies there for the road, and how far beside its asphalt. */
const LAID:[RegExp,number][]=[[/^nocol_road_/,3],[/^(nocol_walk|\d*KERB_walk)/,2.5],[/^(nocol_guardrail|\d*WALL_guardrail)/,2]];
const DECK=/^(\d*(ROAD|WALL)_deck|nocol_deck)/, DECK_M=2.5;
const FURNITURE=/^(road sign|parapet|street furniture)$/, FURNITURE_M=3;

/** A mesh as far as a removal looks at it. */
export interface Part {name:string; material:number; vertices:Float32Array; indices:Uint16Array}
/** New ground. like: the mesh that it takes its other settings from. */
export interface Cover extends Part {like:number}
/** A single object of the build. faces: mesh number, first triangle and how many. */
export interface Placed {kind:string; at:readonly number[]; faces:readonly (readonly number[])[]}
export interface Finished {frame:Frame; parts:readonly Part[]; materials:readonly string[]; roads:readonly MappedRoad[]; objects:readonly Placed[]; find?:ReturnType<typeof locator>}
/** hidden: by mesh number, the triangles that are no longer there. */
export interface Removal {hidden:Map<number,Set<number>>; covers:Cover[]}

type Corner=number[];
type Quad=[Vec,Vec,Vec,Vec];

/** Buckets of a square raster over the plan. */
class Raster<T> {
  private readonly cells=new Map<number,T[]>();
  constructor(private readonly size:number) {}
  private *keys(x0:number,x1:number,z0:number,z1:number) {
    const c=this.size;
    for (let i=Math.floor(x0/c);i<=Math.floor(x1/c);i++) for (let j=Math.floor(z0/c);j<=Math.floor(z1/c);j++) yield (i+32768)*65536+j+32768;
  }
  add(item:T,x0:number,x1:number,z0:number,z1:number) {
    for (const key of this.keys(x0,x1,z0,z1)) { const has=this.cells.get(key); if (has) has.push(item); else this.cells.set(key,[item]); }
  }
  at(x0:number,x1=x0,z0=0,z1=z0):Set<T> {
    const out=new Set<T>();
    for (const key of this.keys(x0,x1,z0,z1)) for (const item of this.cells.get(key) ?? []) out.add(item);
    return out;
  }
  touches(x0:number,x1:number,z0:number,z1:number) {
    for (const key of this.keys(x0,x1,z0,z1)) if (this.cells.has(key)) return true;
    return false;
  }
}

const boxOf=(points:readonly {x:number; y:number}[]):[number,number,number,number]=>
  [Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x)),Math.min(...points.map(p=>p.y)),Math.max(...points.map(p=>p.y))];
const cross=(a:Vec,b:Vec,x:number,y:number)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
/** The quad running round so that its inside is left of every side, or null where it is folded or empty. */
function upright(q:Quad):Quad|null {
  const turns=q.map((p,i)=>cross(p,q[(i+1)%4],q[(i+2)%4].x,q[(i+2)%4].y));
  if (turns.every(t=>t>=-1e-9) && turns.some(t=>t>1e-6)) return q;
  if (turns.every(t=>t<=1e-9) && turns.some(t=>t<-1e-6)) return [q[3],q[2],q[1],q[0]];
  return null;
}
const inside=(q:Quad,x:number,y:number)=>q.every((p,i)=>cross(p,q[(i+1)%4],x,y)>=0);

/** Divide a polygon at the line a to b: what lies left of it, and the rest. Every value of a corner is carried along the edge. */
function split(polygon:Corner[],a:Vec,b:Vec):[Corner[],Corner[]] {
  const d=Math.hypot(b.x-a.x,b.y-a.y) || 1, side=polygon.map(p=>{ const v=cross(a,b,p[0],p[2])/d; return Math.abs(v)<1e-4 ? 0 : v; });
  if (side.every(v=>v>=0)) return [polygon,[]];
  if (side.every(v=>v<=0)) return [[],polygon];
  const left:Corner[]=[], right:Corner[]=[];
  polygon.forEach((p,i)=>{
    const j=(i+1)%polygon.length, q=polygon[j], v=side[i], w=side[j];
    if (v>=0) left.push(p);
    if (v<=0) right.push(p);
    if (v*w<0) { const t=v/(v-w), m=p.map((n,k)=>n+(q[k]-n)*t); left.push(m); right.push(m); }
  });
  return [left,right];
}
/** The part of a polygon inside a quad, and the pieces around it. */
function carve(polygon:Corner[],quad:Quad):[Corner[],Corner[][]] {
  const rest:Corner[][]=[];
  let now=polygon;
  for (let i=0;i<4 && now.length;i++) {
    const [left,right]=split(now,quad[i],quad[(i+1)%4]);
    if (right.length>2) rest.push(right);
    now=left;
  }
  return now.length>2 ? [now,rest] : [[],[polygon]];
}

/** The mapped roads other than the opened one that lie on the ground near it, as quads, and the stretches of the opened one inside a tunnel. */
function otherRoads({frame,roads}:Finished,find:ReturnType<typeof locator>,near:Raster<true>) {
  const others=new Raster<Quad>(8), tunnels:[number,number][]=[];
  for (const {line,width,levels} of roads) {
    const lengths=line.slice(1).map((p,i)=>Math.hypot(p.x-line[i].x,p.y-line[i].y)), whole=lengths.reduce((a,b)=>a+b,0) || 1;
    let before=0;
    lengths.forEach((length,i)=>{
      const a=line[i], b=line[i+1], n=Math.max(1,Math.ceil(length/PIECE)), ux=(b.x-a.x)/(length || 1), uy=(b.y-a.y)/(length || 1);
      for (let k=0;k<n && length>0;k++) {
        const mid=(k+.5)*length/n, x=a.x+ux*mid, y=a.y+uy*mid, half=length/n/2+.3, w=width/2;
        if (!near.touches(x-w,x+w,y-w,y+w)) continue;
        const hit=find(x,y), r=hit ? Math.min(Math.round(hit[0]),frame.count-1)*ROW : 0;
        const along=!!hit && hit[1]<ALONG_M && Math.abs(ux*frame.rows[r+4]-uy*frame.rows[r+3])>ALONG;
        const level=levels.find(([from,to])=>(before+mid)/whole>=from && (before+mid)/whole<=to)?.[2];
        if (along) { if (level==="tunnel") tunnels.push([hit![0]*frame.step-half,hit![0]*frame.step+half]); continue; }
        if (level) continue;
        const quad=upright([[-half,-w],[half,-w],[half,w],[-half,w]].map(([s,o])=>({x:x+ux*s-uy*o,y:y+uy*s+ux*o})) as Quad);
        if (quad) others.add(quad,...boxOf(quad));
      }
      before+=length;
    });
  }
  const at=(x:number,z:number)=>{ for (const q of others.at(x,x,z,z)) if (inside(q,x,z)) return true; return false; };
  return {others,at,tunnel:(s:number)=>tunnels.some(([from,to])=>s>=from && s<=to)};
}

/** A place across the opened road at a station: its middle, height and the normal to the right. */
interface Station {s:number; x:number; h:number; z:number; nx:number; nz:number; half:number}
function stationAt({rows,step,count}:Frame,s:number):Station {
  const at=Math.min(count-1,Math.max(0,s/step)), k=Math.min(Math.floor(at),count-2)*ROW, t=at-k/ROW, v=(c:number)=>rows[k+c]*(1-t)+rows[k+ROW+c]*t;
  const nx=v(3), nz=v(4), d=Math.hypot(nx,nz) || 1;
  return {s,x:v(0),h:v(1),z:v(2),nx:nx/d,nz:nz/d,half:v(5)};
}
const SIDES=[-1,1] as const;

/** Take the road out of the finished ground along stretches of the opened track. The land closes over it: grass to drive on, with the
 * picture of the land beside the road mirrored into it, so that both meet without a seam. Roads that cross it, tunnels and whatever
 * lies on another level stay. Pure. */
export function removeRoad(track:Finished,stretches:readonly [number,number][]):Removal {
  const {frame,parts,materials,objects}=track, hidden=new Map<number,Set<number>>(), find=track.find ?? locator(frame);
  if (!stretches.length) return {hidden,covers:[]};
  const hide=(mesh:number,face:number)=>{ let has=hidden.get(mesh); if (!has) hidden.set(mesh,has=new Set()); has.add(face); };

  const runs=stretches.map(([from,to])=>{ const n=Math.max(1,Math.ceil((to-from)/PIECE)); return Array.from({length:n+1},(_,i)=>stationAt(frame,from+(to-from)*i/n)); });
  // Everything that can matter: twice the widest road to either side.
  const near=new Raster<true>(8), reach=(p:Station)=>2*(p.half+WIDEST+FADE)+PIECE;
  for (const p of runs.flat()) near.add(true,p.x-reach(p),p.x+reach(p),p.z-reach(p),p.z+reach(p));
  const roads=otherRoads(track,find,near);

  // The triangles of the ground there, to ask what a place is made of.
  const land=new Raster<{mesh:number; face:number; corners:[number,number,number]}>(8), v=(mesh:number,corner:number,c:number)=>parts[mesh].vertices[corner*FLOATS+c];
  parts.forEach(({name,indices},mesh)=>{
    if (!GROUND.test(name)) return;
    for (let k=0;k<indices.length;k+=3) {
      const corners:[number,number,number]=[indices[k],indices[k+1],indices[k+2]], box=boxOf(corners.map(i=>({x:v(mesh,i,0),y:v(mesh,i,2)})));
      if (near.touches(...box)) land.add({mesh,face:k/3,corners},...box);
    }
  });
  /** Whether the ground at a place is asphalt. Null where there is none. */
  const paved=(x:number,z:number,h:number):boolean|null=>{
    let best=Infinity, asphalt:boolean|null=null;
    for (const {mesh,corners:[a,b,c]} of land.at(x,x,z,z)) {
      const ax=v(mesh,a,0), az=v(mesh,a,2), bx=v(mesh,b,0)-ax, bz=v(mesh,b,2)-az, cx=v(mesh,c,0)-ax, cz=v(mesh,c,2)-az, area=bx*cz-cx*bz;
      if (Math.abs(area)<1e-9) continue;
      const s=((x-ax)*cz-cx*(z-az))/area, t=(bx*(z-az)-(x-ax)*bz)/area;
      if (s<-1e-4 || t<-1e-4 || s+t>1.0002) continue;
      const y=v(mesh,a,1)+s*(v(mesh,b,1)-v(mesh,a,1))+t*(v(mesh,c,1)-v(mesh,a,1)), gap=Math.abs(y-h);
      if (gap<best) { best=gap; asphalt=/^\d*ROAD/.test(parts[mesh].name); }
    }
    return asphalt;
  };
  const place=(p:Station,o:number)=>({x:p.x+p.nx*o,z:p.z+p.nz*o});

  // How far the asphalt reaches to either side of every station, its painted edge included.
  const edges=runs.map(run=>{
    const wide=run.map(p=>SIDES.map(side=>{
      for (let o=p.half;o<=p.half+WIDEST;o+=.5) {
        const {x,z}=place(p,side*o);
        if (roads.at(x,z) || !paved(x,z,p.h)) return o+FADE;
      }
      return p.half+FADE;
    }));
    return run.map((p,i)=>SIDES.map((side,k)=>{
      const most=Math.max(...[i-1,i,i+1].map(j=>wide[j]?.[k] ?? 0)), a=run[Math.max(0,i-1)], b=run[Math.min(run.length-1,i+1)], d=b.s-a.s || 1;
      // On the inside of a hairpin the edge must not reach past the middle of its circle.
      const closing=-side*((b.nx-a.nx)*p.nz-(b.nz-a.nz)*p.nx)/d;
      return closing>0 ? Math.min(most,.9/closing) : most;
    }));
  });

  interface Cell {run:number; i:number; side:0|1; quad:Quad; from:readonly [run:number,i:number,side:0|1]}
  /** Whether the land beside a piece of road is bare as far from its edge as the picture has to come. */
  const bare=(run:number,i:number,side:0|1,far:number)=>[i,i+1].every(j=>[.5,far/2,far].every(d=>{
    const p=runs[run][j], {x,z}=place(p,SIDES[side]*(edges[run][j][side]+d));
    return paved(x,z,p.h)===false && !roads.at(x,z);
  }));
  const cells=new Raster<Cell>(8), sources=runs.map((run,r)=>run.slice(1).map((_,i)=>{
    const [l,right]=edges[r][i];
    return {near:[bare(r,i,0,l),bare(r,i,1,right)],across:[bare(r,i,1,l+right),bare(r,i,0,l+right)]};
  }));
  runs.forEach((run,r)=>run.slice(1).forEach((q,i)=>{
    const p=run[i];
    if (roads.tunnel((p.s+q.s)/2)) return;
    for (const side of [0,1] as const) {
      const o=SIDES[side], a=place(p,o*edges[r][i][side]), b=place(q,o*edges[r][i+1][side]);
      const quad=upright([{x:p.x,y:p.z},{x:q.x,y:q.z},{x:b.x,y:b.z},{x:a.x,y:a.z}]);
      if (!quad) continue;
      let from:Cell["from"]=[r,i,side];
      if (!sources[r][i].near[side]) {
        if (sources[r][i].across[side]) from=[r,i,side ? 0 : 1];
        // Asphalt or water on both sides: borrow the land of the nearest piece that has some.
        else for (let away=1;away<run.length;away++) {
          const j=[i-away,i+away].find(j=>sources[r][j]?.near.some(Boolean));
          if (j!==undefined) { from=[r,j,sources[r][j].near[side] ? side : side ? 0 : 1]; break; }
        }
      }
      cells.add({run:r,i,side,quad,from},...boxOf(quad));
    }
  }));

  /** Along and across a piece of road, measured from its first station. */
  const within=({run,i}:Cell,x:number,z:number)=>{
    const p=runs[run][i], q=runs[run][i+1], dx=q.x-p.x, dz=q.z-p.z, t=Math.min(1,Math.max(0,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz || 1)));
    const nx=p.nx+(q.nx-p.nx)*t, nz=p.nz+(q.nz-p.nz)*t, d=Math.hypot(nx,nz) || 1;
    return {t,h:p.h+(q.h-p.h)*t,o:Math.abs((x-p.x-dx*t)*nx+(z-p.z-dz*t)*nz)/d};
  };
  /** The place beside the road whose picture a place on it gets. */
  const source=(cell:Cell,x:number,z:number)=>{
    const {t,o}=within(cell,x,z), [run,i,side]=cell.from, p=runs[run][i], q=runs[run][i+1], mix=(a:number,b:number)=>a+(b-a)*t;
    const e=mix(edges[run][i][side],edges[run][i+1][side]), off=SIDES[side]*(cell.run===run && cell.i===i && side!==cell.side ? 2*e+o : 2*e-Math.min(o,e));
    const nx=mix(p.nx,q.nx), nz=mix(p.nz,q.nz), d=Math.hypot(nx,nz) || 1;
    return {x:mix(p.x,q.x)+nx/d*off,z:mix(p.z,q.z)+nz/d*off};
  };

  const grounds=new Map<string,number>();
  materials.forEach((name,i)=>{ if (/^ground_-?\d+_-?\d+$/.test(name)) grounds.set(name,i); });
  const pieces=new Map<string,{name:string; material:number; like:number; polygons:Corner[][]}>();
  const lay=(prefix:string,material:number,like:number,polygon:Corner[])=>{
    const key=prefix+"/"+material;
    if (!pieces.has(key)) pieces.set(key,{name:prefix,material,like,polygons:[]});
    pieces.get(key)!.polygons.push(polygon);
  };
  const seen=new Set<string>();
  for (const part of parts.keys()) if (GROUND.test(parts[part].name)) {
    const {name,indices,material,vertices}=parts[part];
    for (let k=0;k<indices.length;k+=3) {
      const triangle=[0,1,2].map(j=>[...vertices.subarray(indices[k+j]*FLOATS,indices[k+j]*FLOATS+FLOATS)]), box=boxOf(triangle.map(p=>({x:p[0],y:p[2]})));
      if (!cells.touches(...box)) continue;
      const [x,y,z]=[0,1,2].map(c=>(triangle[0][c]+triangle[1][c]+triangle[2][c])/3);
      let rest=[triangle], changed=false;
      for (const cell of cells.at(...box)) {
        if (Math.abs(y-within(cell,x,z).h)>LEVEL) continue;
        const next:Corner[][]=[];
        for (const polygon of rest) {
          const [cut,around]=carve(polygon,cell.quad);
          if (!cut.length) { next.push(polygon); continue; }
          let open=[cut];
          for (const quad of roads.others.at(...boxOf(cut.map(p=>({x:p[0],y:p[2]}))))) open=open.flatMap(p=>{
            const [kept,others]=carve(p,quad);
            if (kept.length) next.push(kept);
            return others;
          });
          if (!open.length) { next.push(...around); continue; }
          next.push(...around);
          for (const p of open) {
            const middle=source(cell,p.reduce((n,c)=>n+c[0],0)/p.length,p.reduce((n,c)=>n+c[2],0)/p.length);
            const tile="ground_"+Math.floor(middle.x/TILE)+"_"+Math.floor(-middle.z/TILE), painted=grounds.get(tile);
            lay("1GRASS_"+(painted===undefined ? name.replace(/^\d*[A-Z]+_/,"") : tile),painted ?? material,part,p.map(c=>{
              const from=source(cell,c[0],c[2]), corner=c.slice();
              corner[6]=from.x*PICTURE; corner[7]=from.z*PICTURE;
              return corner;
            }));
            changed=true;
          }
        }
        rest=next;
      }
      if (!changed) continue;
      hide(part,k/3);
      for (const polygon of rest) lay(name,material,part,polygon);
    }
  }

  // Paint, pavements, bridges and signs go with the road they belong to.
  const gone=(x:number,z:number,beside:number)=>{
    const hit=find(x,z);
    if (!hit) return null;
    const s=hit[0]*frame.step, r=stretches.findIndex(([from,to])=>s>=from && s<=to);
    if (r<0 || roads.tunnel(s)) return null;
    const run=runs[r], i=Math.min(run.length-2,Math.floor((s-run[0].s)/((run.at(-1)!.s-run[0].s)/(run.length-1)))), p=run[i];
    const side=(x-p.x)*p.nx+(z-p.z)*p.nz<0 ? 0 : 1;
    return hit[1]<=edges[r][i][side]-FADE+beside ? p.h : null;
  };
  const walls=new Set<string>();
  for (const {kind,at:[x,y,z],faces} of objects) {
    if (kind==="retaining wall") for (const [mesh,from,count] of faces) for (let k=from;k<from+count;k++) walls.add(mesh+"/"+k);
    if (!FURNITURE.test(kind)) continue;
    const h=gone(x,z,FURNITURE_M);
    if (h!==null && Math.abs(y-h)<2*LEVEL && !roads.at(x,z)) for (const [mesh,from,count] of faces) for (let k=from;k<from+count;k++) hide(mesh,k);
  }
  parts.forEach(({name,vertices,indices},mesh)=>{
    const deck=DECK.test(name), beside=deck ? DECK_M : LAID.find(([pattern])=>pattern.test(name))?.[1];
    if (beside===undefined) return;
    // A pier reaches far below the road and still goes, because all of it stands under the bridge.
    const own=deck ? partsOf(vertices,indices) : null, stays=new Set<number>();
    if (own) for (let i=0;i<own.length;i++) if (!stays.has(own[i]) && gone(vertices[i*FLOATS],vertices[i*FLOATS+2],beside)===null) stays.add(own[i]);
    for (let k=0;k<indices.length;k+=3) {
      if (walls.has(mesh+"/"+k/3)) continue;
      if (own && !stays.has(own[indices[k]])) { hide(mesh,k/3); continue; }
      const [x,y,z]=[0,1,2].map(c=>(vertices[indices[k]*FLOATS+c]+vertices[indices[k+1]*FLOATS+c]+vertices[indices[k+2]*FLOATS+c])/3), h=gone(x,z,beside);
      if (h!==null && Math.abs(y-h)<=(deck ? 3 : LEVEL) && !roads.at(x,z)) hide(mesh,k/3);
    }
  });

  const covers:Cover[]=[];
  for (const {name,material,like,polygons} of pieces.values()) {
    let corners:number[]=[], indices:number[]=[], known=new Map<string,number>();
    const close=()=>{
      if (!indices.length) return;
      let k=0, title=name+"_land";
      while (seen.has(title)) title=name+"_land"+ ++k;
      seen.add(title);
      covers.push({name:title,material,like,vertices:new Float32Array(corners),indices:new Uint16Array(indices)});
      corners=[]; indices=[]; known=new Map();
    };
    for (const polygon of polygons) {
      if (corners.length/FLOATS+polygon.length>65535) close();
      const ids=polygon.map(c=>{
        const key=c.map(n=>n.toFixed(4)).join(), has=known.get(key);
        if (has!==undefined) return has;
        const id=corners.length/FLOATS;
        corners.push(...c);
        known.set(key,id);
        return id;
      });
      for (let i=2;i<ids.length;i++) if (ids[0]!==ids[i-1] && ids[i-1]!==ids[i] && ids[0]!==ids[i]) indices.push(ids[0],ids[i-1],ids[i]);
    }
    close();
  }
  return {hidden,covers};
}
