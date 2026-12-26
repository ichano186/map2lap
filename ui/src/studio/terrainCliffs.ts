import {clamp} from "./curves";
import {rockField} from "./terrainRock";

export interface ShapedLand {
  positions:Float32Array; distances:Float32Array; triangles:Uint32Array; rim:Uint32Array;
  /** Tyre surface of every face before the preview bed. */
  grip?:Uint8Array;
  /** End index of each contiguous source tile, after cutting the current road out of it. */
  tileEnds?:Uint32Array;
  /** Index offsets separating the ordinary top, steep faces and preview-only road bed. */
  cliffStart:number; bedStart:number;
}

// Match songalpine.steep_faces. Gentler faces carry horizontally mapped rock and scree.
const steep=Math.cos(52*Math.PI/180);
// Only spend extra vertices on cliff interiors. This caps the work on a live edit of a long mountain pass.
const extraVertices=64000;

/** Edge flags select the same conforming splits as songalpinecliffs._patterns. Pure. */
function patterns() {
  const cases:number[][]=[[0,1,2]];
  cases[7]=[0,3,5, 3,1,4, 5,4,2, 3,4,5];
  for (let a=0;a<3;a++) {
    const b=(a+1)%3,c=(a+2)%3;
    cases[1<<a]=[a,3+a,c, 3+a,b,c];
    cases[(1<<a)|(1<<b)]=[3+a,b,3+b, a,3+a,3+b, a,3+b,c];
  }
  return cases;
}
export const splitPatterns=patterns();

/** Insert each midpoint once, only when both neighbours are rock. Leave meadow borders whole. */
function refine(points:number[],distance:number[],faces:number[],budgetScale:number,grip?:number[]) {
  const cap=distance.length+extraVertices;
  // Up to 220 m from the road resolve four-metre edges, then relax the pitch as in Song Tracks.
  const limit=distance.map(d=>d>=1000 ? Infinity : budgetScale*(4+Math.max(0,d-220)/40));
  const key=(a:number,b:number)=>Math.min(a,b)*cap+Math.max(a,b);
  const corners=new Int32Array(6);
  for (let pass=0;pass<8;pass++) {
    const edges=new Map<number,number>();
    const before=distance.length;
    for (let i=0;i<faces.length;i+=3) for (let j=0;j<3;j++) {
      const a=faces[i+j],b=faces[i+(j+1)%3], k=key(a,b);
      const old=edges.get(k);
      if (old===undefined) { edges.set(k,-1); continue; }
      if (distance.length===cap || old!==-1) continue;
      const x=3*a,y=3*b;
      if (Math.hypot(points[x]-points[y],points[x+1]-points[y+1],points[x+2]-points[y+2])<=Math.min(limit[a],limit[b])) continue;
      edges.set(k,distance.length);
      for (let d=0;d<3;d++) points.push((points[x+d]+points[y+d])/2);
      distance.push((distance[a]+distance[b])/2);
      limit.push((limit[a]+limit[b])/2);
    }
    if (before===distance.length) break;
    const next:number[]=[],surfaces=grip ? [] as number[] : undefined;
    for (let i=0;i<faces.length;i+=3) {
      let mask=0;
      for (let j=0;j<3;j++) {
        const a=faces[i+j],b=faces[i+(j+1)%3];
        corners[j]=a;
        if ((corners[3+j]=edges.get(key(a,b))!)>=0) mask|=1<<j;
      }
      for (const j of splitPatterns[mask]) next.push(corners[j]);
      if (grip) for (let s=0;s<splitPatterns[mask].length;s+=3) surfaces!.push(grip[i/3]);
    }
    faces=next;
    grip=surfaces;
    if (distance.length===cap) break;
  }
  return {faces,grip};
}

/** Limit motion to a quarter of the shortest projected altitude around each point.
 * Studio samples a single height at each XZ for scenery and collision, even on tight folds. */
function displace(p:Float32Array,triangles:number[],distances:number[],fixed:Uint8Array,seed:number) {
  const n=distances.length, normalX=new Float32Array(n),normalZ=new Float32Array(n);
  const radius=new Float32Array(n).fill(Infinity);
  for (let i=0;i<triangles.length;i+=3) {
    const a=3*triangles[i], b=3*triangles[i+1], c=3*triangles[i+2];
    const x=p[b]-p[a], y=p[b+1]-p[a+1], z=p[b+2]-p[a+2];
    const u=p[c]-p[a], v=p[c+1]-p[a+1], w=p[c+2]-p[a+2];
    const longest=Math.sqrt(Math.max(x*x+z*z,u*u+w*w,(u-x)**2+(w-z)**2));
    const safe=Math.max(0,z*u-x*w)/Math.max(longest,1e-8)*.24;
    for (let j=i;j<i+3;j++) {
      const k=triangles[j];
      normalX[k]+=y*w-z*v;
      normalZ[k]+=x*v-y*u;
      radius[k]=Math.min(radius[k],safe);
    }
  }
  const rock=rockField(seed);
  for (let i=0;i<n;i++) {
    if (fixed[i] || distances[i]<=2 || !Number.isFinite(radius[i])) continue;
    const length=Math.hypot(normalX[i],normalZ[i]);
    if (!length) continue;
    const k=3*i;
    const metres=rock(p[k],p[k+1],p[k+2])*clamp((1000-distances[i])/400,0,1);
    const amount=clamp(metres,-radius[i],radius[i])/length;
    p[k]+=normalX[i]*amount;
    p[k+2]+=normalZ[i]*amount;
  }
}

/** Identify rock faces for vertical texture projection. When rock blends into grass
 * only faces that are rock all over become walls. Keep each tyre surface with its face. Pure. */
function cliffGroups(land:ShapedLand,steepness?:Float32Array) {
  const {positions:p,triangles:t,distances:d,bedStart}=land;
  const wall=new Uint8Array(bedStart/3);
  let cost=0,cliffStart=bedStart;
  for (let i=0;i<land.bedStart;i+=3) {
    const a=t[i], b=t[i+1], c=t[i+2];
    const reach=Math.min(d[a],d[b],d[c]);
    if (reach<=2 || steepness && Math.min(steepness[a],steepness[b],steepness[c])!==1) continue;
    const x=p[3*b]-p[3*a],y=p[3*b+1]-p[3*a+1],z=p[3*b+2]-p[3*a+2];
    const u=p[3*c]-p[3*a],v=p[3*c+1]-p[3*a+1],w=p[3*c+2]-p[3*a+2];
    const area=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u);
    if (!steepness && z*u-x*w>=steep*area) continue;
    wall[i/3]=1;
    cliffStart-=3;
    cost+=.5*area/(4+Math.max(0,reach-220)/40)**2;
  }
  if (cliffStart===bedStart) return;
  const triangles=new Uint32Array(t.length),grip=land.grip && new Uint8Array(bedStart/3);
  let flat=0,rock=cliffStart;
  for (let i=0;i<bedStart;i+=3) {
    const k=wall[i/3] ? rock : flat;
    triangles[k]=t[i]; triangles[k+1]=t[i+1]; triangles[k+2]=t[i+2];
    if (grip) grip[k/3]=land.grip![i/3];
    if (wall[i/3]) rock+=3;
    else flat+=3;
  }
  triangles.set(t.subarray(bedStart),bedStart);
  return {triangles,grip,cliffStart,cost};
}

/** A measured height map already defines its cliff shapes. Choosing a scan must leave
 * those planes intact. Use Song Tracks' subdivision and carving on generated land. Pure. */
export function carveCliffs(land:ShapedLand,seed:number,steepness?:Float32Array):ShapedLand {
  const groups=cliffGroups(land,steepness);
  if (!groups) return land;
  const {positions:p,triangles:t,distances:d,rim}=land;
  const {triangles:sorted,grip:surface,cliffStart,cost}=groups;
  if (land.tileEnds) return {positions:p,distances:d,triangles:sorted,grip:surface,rim,cliffStart,bedStart:land.bedStart};
  const bed=d.indexOf(-1),fixed=new Uint8Array(bed);
  const ground=sorted.subarray(0,cliffStart),walls=Array.from(sorted.subarray(cliffStart,land.bedStart));
  const wallGrip=surface && Array.from(surface.subarray(cliffStart/3));
  for (const i of rim) fixed[i]=1;
  for (const i of ground) fixed[i]=1;
  const points=Array.from(p.subarray(0,3*bed)), distance=Array.from(d.subarray(0,bed));
  // A triangular lattice needs roughly two new points per square of the target edge length.
  const {faces:cliff,grip:cliffGrip}=refine(points,distance,walls,Math.max(1,Math.sqrt(2*cost/extraVertices)),wallGrip);
  const added=distance.length-bed, bedStart=ground.length+cliff.length;
  const positions=new Float32Array(p.length+added*3),distances=new Float32Array(d.length+added);
  positions.set(points);
  displace(positions,cliff,distance,fixed,seed);
  positions.set(p.subarray(3*bed),3*(bed+added));
  distances.set(distance);
  distances.fill(-1,bed+added);
  const triangles=new Uint32Array(bedStart+t.length-land.bedStart);
  triangles.set(ground);
  triangles.set(cliff,ground.length);
  for (let i=land.bedStart;i<t.length;i++) triangles[bedStart+i-land.bedStart]=t[i]<bed ? t[i] : t[i]+added;
  const grip=surface && new Uint8Array(bedStart/3);
  if (grip) {
    grip.set(surface!.subarray(0,ground.length/3));
    grip.set(cliffGrip!,ground.length/3);
  }
  return {positions,triangles,distances,rim,cliffStart:ground.length,bedStart,grip};
}
