import type {Part} from "./model";
import type {TerrainSites} from "./terrain";
import type {roadBoundary} from "./terrainField";
import {normals} from "./terrainSkin";

/** Sample just beyond each exposed lip. A landscape grid can miss the whole gap
 * between two parallel decks, especially on a route tens of kilometres across.
 * The small overhang lets the clipper produce one continuous outer wall. */
export function deckRing(edges:ReturnType<typeof roadBoundary>["edges"],width:number,
                         put:(x:number,z:number)=>void) {
  const radius=width+.5;
  const seen=new Set<string>();
  const add=(x:number,z:number)=>{
    // Chords and arcs produce the same end point via different expressions.
    // Sub-millimetre duplicates upset Delaunay along long straight pit walls.
    const key=Math.round(x*1000)+"/"+Math.round(z*1000);
    if (seen.has(key)) return;
    seen.add(key);
    put(x,z);
  };
  const ends=new Map<typeof edges[number]["a"],number>();
  for (const {b,dx,dz} of edges) ends.set(b,Math.atan2(-dx,dz));
  for (const {a,dx,dz,length2} of edges) {
    const angle=Math.atan2(-dx,dz),previous=ends.get(a) ?? angle;
    const turn=Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous));
    // Keep an arc's chord within 5 cm of the lip, including the two end caps.
    const arcs=Math.ceil(turn/(2*Math.acos(1-.05/radius)));
    for (let i=0;i<arcs;i++) {
      const u=previous+turn*i/arcs;
      add(a.x+radius*Math.cos(u),a.z+radius*Math.sin(u));
    }
    const length=Math.sqrt(length2),count=Math.ceil(length/3.2);
    for (let i=0;i<=count;i++) add(a.x+dx*i/count+radius*dz/length,a.z+dz*i/count-radius*dx/length);
  }
}

/** Close the deck below the pavement, the pit and both shoulders. These faces are
 * visual only. Keep the two driving surfaces and the existing verge collision separate. Pure. */
function hull(top:number[],faces:number[],rim:number[],sites:TerrainSites,depth:number):Part {
  const points=top.map((v,i)=>i%3===1 ? v-depth : v);
  const indices:number[]=[];
  for (let i=0;i<faces.length;i+=3) indices.push(faces[i+2],faces[i+1],faces[i]);
  // Close the underside across both fitted shoulders and the entire pit taper.
  for (let i=sites.outerStart+2;i<sites.outerStart+sites.points.length;i+=2) {
    if (!sites.off?.[(i-sites.outerStart)/2-1]) indices.push(i-2,i,i-1,i-1,i,i+1);
  }
  sites.placed.forEach((index,k)=>{
    for (let i=2;i<index.length;i+=2) {
      const [l,r,m,n]=index.slice(i-2,i+2);
      if (!sites.lanes[k].off?.[i/2-1] && Math.min(l,r,m,n)>=0) indices.push(l,m,r,r,m,n);
    }
  });
  for (let j=0;j<rim.length;j+=2) {
    const a=3*rim[j],b=3*rim[j+1],k=points.length/3;
    points.push(top[a],top[a+1],top[a+2], top[b],top[b+1],top[b+2],
      top[a],top[a+1]-depth,top[a+2], top[b],top[b+1]-depth,top[b+2]);
    indices.push(k,k+2,k+1,k+1,k+2,k+3);
  }
  const position=new Float32Array(points),triangles=new Uint32Array(indices);
  return {position,indices:triangles,normal:normals(position,triangles),uv:new Float32Array(position.length/3*2),
    material:{name:"Deck structure",colour:[.09,.12,.19,1]}};
}

/** Clip the triangulated shoulders at constant distance from the road. Reusing the
 * intersection per edge avoids cracks, including inside loops and beside a pit taper. Pure. */
export function spaceDeck(sites:TerrainSites,width:number,depth:number) {
  const {coords,edgeHeight,distances:d,triangles:t}=sites;
  const p:number[]=[],distance:number[]=[],faces:number[]=[],rim:number[]=[];
  const bed=d.indexOf(-1),map=new Uint32Array(d.length);
  function push(x:number,h:number,z:number,clear:number) {
    p.push(x,h,z);
    return distance.push(clear)-1;
  }
  for (let i=0;i<bed;i++) if (d[i]<=width) {
    // Continue the normal two-metre drainage strip to a level outer lip.
    map[i]=push(coords[2*i],edgeHeight[i]-.025*Math.min(2,d[i]),coords[2*i+1],d[i]);
  }
  const intersections=new Map<number,number>();
  const cut=(a:number,b:number)=>{
    const key=Math.min(a,b)*bed+Math.max(a,b);
    const prior=intersections.get(key);
    if (prior!==undefined) return prior;
    const f=(width-d[a])/(d[b]-d[a]);
    const x=coords[2*a]+f*(coords[2*b]-coords[2*a]);
    const z=coords[2*a+1]+f*(coords[2*b+1]-coords[2*a+1]);
    const vertex=push(x,sites.outside(x,z,true).h-.05,z,width);
    intersections.set(key,vertex);
    return vertex;
  };
  const polygon:number[]=[];
  for (let i=0;i<sites.bedStart;i+=3) {
    polygon.length=0;
    for (let j=0;j<3;j++) {
      const a=t[i+j],b=t[i+(j+1)%3];
      if (d[a]<=width) polygon.push(map[a]);
      if (d[a]<width && d[b]>width || d[b]<width && d[a]>width) polygon.push(cut(a,b));
    }
    if (polygon.length<3) continue;
    for (let j=2;j<polygon.length;j++) faces.push(polygon[0],polygon[j-1],polygon[j]);
    for (let j=0;j<polygon.length;j++) {
      const a=polygon[j],b=polygon[(j+1)%polygon.length];
      if (distance[a]===width && distance[b]===width) rim.push(a,b);
    }
  }
  const shell=hull(p,faces,rim,sites,depth),bedStart=faces.length;
  for (let i=bed;i<d.length;i++) map[i]=push(coords[2*i],edgeHeight[i],coords[2*i+1],-1);
  for (let i=sites.bedStart;i<t.length;i++) faces.push(map[t[i]]);
  const positions=new Float32Array(p),triangles=new Uint32Array(faces);
  const normal=normals(positions,triangles.subarray(0,bedStart));
  return {positions,triangles,normal,distances:new Float32Array(distance),bedStart,cliffStart:bedStart,
    rim:new Uint32Array(),weights:undefined,tint:undefined,hull:shell};
}
