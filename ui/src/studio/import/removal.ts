import {locator,ROW,type Frame} from "./deform";
import {boxOf,facesNear,carve,FLOATS,GROUND,readingGround,groundPictures,inside,PICTURE,Pieces,Raster,tileAt,upright,type Corner,type Cover,type Part,type Quad} from "./cutting";
import {partsOf} from "./parts";
import type {MappedRoad} from "./roads";
import {finish,type Slices} from "./slices";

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

/** What only lies there for the road, and how far beside its asphalt. */
const LAID:[RegExp,number][]=[[/^nocol_road_/,3],[/^(nocol_walk|\d*KERB_walk)/,2.5],[/^(nocol_guardrail|\d*WALL_guardrail)/,2]];
const DECK=/^(\d*(ROAD|WALL)_deck|nocol_deck)/, DECK_M=2.5;
/** Kinds of objects that stand there for the road. */
export const FURNITURE=/^(road sign|parapet|street furniture)$/;
const FURNITURE_M=3;

/** Walls, portals and paint of a tunnel stand this far beside its asphalt and over it, in metres. */
const BORE=/^(nocol|\d*WALL)_tunnel/, BORE_M=3, BORE_UP=14;

/** A single object of the build. faces: mesh number, first triangle and how many. */
export interface Placed {kind:string; at:readonly number[]; faces:readonly (readonly number[])[]}
/** opened: stretches whose tunnel goes too. Elsewhere one stays when its road is taken out. */
export interface Finished {frame:Frame; parts:readonly Part[]; materials:readonly string[]; roads:readonly MappedRoad[]; objects:readonly Placed[]; opened?:readonly (readonly [number,number])[]; find?:ReturnType<typeof locator>}
/** hidden: by mesh number, the triangles that are no longer there. */
export interface Removal {hidden:Map<number,Set<number>>; covers:Cover[]}

/** The mapped roads other than the opened one that lie on the ground near it, as quads, and the stretches of the opened one inside a tunnel. */
function otherRoads({frame,roads,opened=[]}:Finished,find:ReturnType<typeof locator>,near:Raster<true>) {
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
  return {others,at,tunnel:(s:number)=>tunnels.some(([from,to])=>s>=from && s<=to) && !opened.some(([from,to])=>s>=from && s<=to)};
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
export const removeRoad=(track:Finished,stretches:readonly [number,number][]):Removal=>finish(removingRoad(track,stretches));
/** The same in slices. */
export function* removingRoad(track:Finished,stretches:readonly [number,number][]):Slices<Removal> {
  const {frame,parts,materials,objects}=track, hidden=new Map<number,Set<number>>(), find=track.find ?? locator(frame);
  if (!stretches.length) return {hidden,covers:[]};
  const hide=(mesh:number,face:number)=>{ let has=hidden.get(mesh); if (!has) hidden.set(mesh,has=new Set()); has.add(face); };

  const runs=stretches.map(([from,to])=>{ const n=Math.max(1,Math.ceil((to-from)/PIECE)); return Array.from({length:n+1},(_,i)=>stationAt(frame,from+(to-from)*i/n)); });
  // Everything that can matter: twice the widest road to either side.
  const near=new Raster<true>(8), reach=(p:Station)=>2*(p.half+WIDEST+FADE)+PIECE;
  for (const p of runs.flat()) near.add(true,p.x-reach(p),p.x+reach(p),p.z-reach(p),p.z+reach(p));
  const roads=otherRoads(track,find,near);

  yield;
  const land=yield* readingGround(parts,near);
  /** Whether the ground at a place is asphalt. Null where there is none. */
  const paved=(x:number,z:number,h:number)=>{ const hit=land(x,z,h); return hit && /^\d*ROAD/.test(parts[hit.mesh].name); };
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

  yield;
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

  yield;
  const grounds=groundPictures(materials);
  const pieces=new Pieces();
  for (const part of parts.keys()) if (GROUND.test(parts[part].name)) {
    const {name,indices,material,vertices}=parts[part];
    for (const face of facesNear(parts[part],cells)) {
      yield;
      const k=face*3, triangle=[0,1,2].map(j=>[...vertices.subarray(indices[k+j]*FLOATS,indices[k+j]*FLOATS+FLOATS)]), box=boxOf(triangle.map(p=>({x:p[0],y:p[2]})));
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
            const tile=tileAt(middle.x,middle.z), painted=grounds.get(tile);
            pieces.lay("1GRASS_"+(painted===undefined ? name.replace(/^\d*[A-Z]+_/,"") : tile),painted ?? material,part,p.map(c=>{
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
      hide(part,face);
      for (const polygon of rest) pieces.lay(name,material,part,polygon);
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
  yield;
  const walls=new Set<string>();
  for (const {kind,at:[x,y,z],faces} of objects) {
    if (kind==="retaining wall") for (const [mesh,from,count] of faces) for (let k=from;k<from+count;k++) walls.add(mesh+"/"+k);
    if (!FURNITURE.test(kind)) continue;
    const h=gone(x,z,FURNITURE_M);
    if (h!==null && Math.abs(y-h)<2*LEVEL && !roads.at(x,z)) for (const [mesh,from,count] of faces) for (let k=from;k<from+count;k++) hide(mesh,k);
  }
  for (const [mesh,{name,vertices,indices}] of parts.entries()) {
    const deck=DECK.test(name), bore=!!track.opened?.length && BORE.test(name), beside=deck ? DECK_M : bore ? BORE_M : LAID.find(([pattern])=>pattern.test(name))?.[1];
    if (beside===undefined) continue;
    yield;
    // A pier reaches far below the road and still goes, because all of it stands under the bridge.
    const own=deck ? partsOf(vertices,indices) : null, stays=new Set<number>();
    if (own) for (let i=0;i<own.length;i++) if (!stays.has(own[i]) && gone(vertices[i*FLOATS],vertices[i*FLOATS+2],beside)===null) stays.add(own[i]);
    for (let k=0;k<indices.length;k+=3) {
      if (walls.has(mesh+"/"+k/3)) continue;
      if (own && !stays.has(own[indices[k]])) { hide(mesh,k/3); continue; }
      const [x,y,z]=[0,1,2].map(c=>(vertices[indices[k]*FLOATS+c]+vertices[indices[k+1]*FLOATS+c]+vertices[indices[k+2]*FLOATS+c])/3), h=gone(x,z,beside);
      if (h!==null && (bore ? y>h-2*LEVEL && y<h+BORE_UP : Math.abs(y-h)<=(deck ? 3 : LEVEL) && !roads.at(x,z))) hide(mesh,k/3);
    }
  }

  return {hidden,covers:yield* pieces.joining("_land")};
}
