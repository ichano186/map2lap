import type {Part} from "../model";

/** Repeated, flat-shaded shapes. The model stays local. A temporary world frame lets the encoder
 * recover points on a millimetre grid. Every prediction must match the source float exactly. */
export type Origin=[x:number,h:number,z:number,yaw:number];
type Basis=[x:number,h:number,z:number,c:number,s:number];
type Fit=[c:number,s:number,height:number,x:number,h:number,z:number];
export interface Facet {
  template:number; topology:number; frame:Basis;
  fit?:Fit; shifts?:number; delta?:number; uv:number; planar?:boolean; normals?:number;
}
type Store=(data:Int32Array|Uint8Array|Uint16Array|Float32Array)=>number;
type Load=<T extends Int32Array|Uint8Array|Uint16Array|Float32Array>(id:number,
  Type:{new(b:ArrayBuffer,offset:number,length:number):T;BYTES_PER_ELEMENT:number;name:string})=>T;
const broken=()=>new Error("This blueprint has damaged scenery.");
const f=Math.fround;

/** Recover the compact integer point list behind flat triangles. Any change in a local
 * coordinate, even one float step, sends the part through the ordinary column writer. Pure. */
function points({indices,position:p,normal:n}:Part,[x,h,z,c,s]:Basis) {
  const count=indices.length;
  if (count<9 || count>65535 || count%3 || p.length!==3*count || n.length!==p.length) return;
  const seen=new Map<string,number>(),cloud:number[]=[],order=new Uint16Array(count);
  for (let i=0,j=0;i<count;i++,j+=3) {
    if (indices[i]!==i) return;
    if (i%3) for (let k=0;k<3;k++) if (!Object.is(n[j+k],n[j-3+k])) return;
    const a=Math.round((x+p[j]*c+p[j+2]*s)*1000), b=Math.round((h+p[j+1])*1000),
      d=Math.round((z+p[j+2]*c-p[j]*s)*1000);
    if ((a|0)!==a || (b|0)!==b || (d|0)!==d) return;
    const dx=f(a/1000)-x, dz=f(d/1000)-z;
    if (!Object.is(f(c*dx-s*dz),p[j]) || !Object.is(f(f(b/1000)-h),p[j+1]) || !Object.is(f(s*dx+c*dz),p[j+2])) return;
    const key=a+"/"+b+"/"+d;
    let id=seen.get(key);
    if (id===undefined) {
      id=seen.size;
      seen.set(key,id);
      cloud.push(a,b,d);
    }
    order[i]=id;
  }
  return {xyz:Int32Array.from(cloud),order};
}

/** Fit one turn and independent horizontal and vertical scales. This is a predictor only.
 * A new template is cheaper than storing large differences on unrelated shapes. Pure. */
function align(a:Int32Array,b:Int32Array):Fit {
  let x=0,h=0,z=0,u=0,v=0,w=0;
  const n=a.length/3;
  for (let i=0;i<a.length;i+=3) {
    x+=a[i]; h+=a[i+1]; z+=a[i+2];
    u+=b[i]; v+=b[i+1]; w+=b[i+2];
  }
  x/=n; h/=n; z/=n; u/=n; v/=n; w/=n;
  let c=0,s=0,y=0,flat=0,high=0;
  for (let i=0;i<a.length;i+=3) {
    const dx=a[i]-x,dz=a[i+2]-z,dh=a[i+1]-h,du=b[i]-u,dw=b[i+2]-w;
    flat+=dx*dx+dz*dz;
    high+=dh*dh;
    c+=dx*du+dz*dw;
    s+=dx*dw-dz*du;
    y+=dh*(b[i+1]-v);
  }
  c=flat ? c/flat : 1;
  s=flat ? s/flat : 0;
  y=high ? y/high : 1;
  return [c,s,y,u-c*x+s*z,v-y*h,w-s*x-c*z];
}

/** Seven horizontal and five vertical millimetre steps fit in one byte. Turning a part
 * adds rounding on its horizontal axes. Larger residuals require another predictor. Pure. */
function residual(x:number,h:number,z:number) {
  return Math.abs(x)>3 || Math.abs(z)>3 || Math.abs(h)>2 ? -1 : (x+3)*35+(h+2)*7+z+3;
}

/** An arm can turn while its insulators stay upright. Try a translation per run of
 * points, only if it saves space over another point cloud. Pure. */
function offsets(a:Int32Array,b:Int32Array) {
  const shifts:number[]=[], delta=new Uint8Array(a.length/3);
  let x=0,h=0,z=0;
  for (let i=0;i<a.length;i+=3) {
    const dx=b[i]-a[i],dh=b[i+1]-a[i+1],dz=b[i+2]-a[i+2];
    let code=residual(dx-x,dh-h,dz-z);
    if (!i || code<0) {
      x=dx; h=dh; z=dz;
      if ((x|0)!==x || (h|0)!==h || (z|0)!==z) return;
      shifts.push(i,x,h,z);
      // A run of fewer than four points seldom repays a separate translation and index.
      if (shifts.length>delta.length) return;
      code=residual(0,0,0);
    }
    delta[i/3]=code;
  }
  return {shifts:Int32Array.from(shifts),delta};
}

/** Predict the placed template and keep every millimetre that still differs. Pure. */
function adjust(a:Int32Array,b:Int32Array) {
  const fit=align(a,b),[c,s,y,x,h,z]=fit, delta=new Uint8Array(a.length/3);
  for (let i=0;i<a.length;i+=3) {
    const dx=b[i]-Math.round(c*a[i]-s*a[i+2]+x), dh=b[i+1]-Math.round(y*a[i+1]+h), dz=b[i+2]-Math.round(s*a[i]+c*a[i+2]+z);
    const code=residual(dx,dh,dz);
    if (code<0) return;
    delta[i/3]=code;
  }
  return {fit,delta};
}

/** A planar texture repeats every two metres. The source UV may have been rounded
 * independently to four decimals. Keep both residuals if four bits per axis suffice. Pure. */
function planar(uv:Float32Array,xyz:Int32Array,order:Uint16Array) {
  const data=new Uint8Array(xyz.length/3),set=new Uint8Array(data.length);
  for (let k=0;k<order.length;k++) {
    const i=order[k]*3,x=5*(xyz[i]-xyz[i+2]),y=-5*xyz[i+1],u=uv[2*k],v=uv[2*k+1];
    const du=Math.round(u*10000)-x,dv=Math.round(v*10000)-y;
    if (du< -8 || du>7 || dv< -8 || dv>7 || !Object.is(f((x+du)/10000),u) || !Object.is(f((y+dv)/10000),v)) return;
    const value=(du+8)*16+dv+8;
    if (set[order[k]] && data[order[k]]!==value) return;
    set[order[k]]=1;
    data[order[k]]=value;
  }
  return data;
}

/** One normal per triangle, computed from the exact integer points in metres. Pure. */
function faceNormals(xyz:Int32Array,order:Uint16Array,[,,,c,s]:Basis) {
  const normals=new Float32Array(order.length);
  for (let i=0;i<order.length;i+=3) {
    const a=order[i]*3,b=order[i+1]*3,d=order[i+2]*3;
    const x=xyz[a]/1000,y=xyz[a+1]/1000,z=xyz[a+2]/1000;
    const dx=xyz[b]/1000-x,dy=xyz[b+1]/1000-y,dz=xyz[b+2]/1000-z;
    const ux=xyz[d]/1000-x,uy=xyz[d+1]/1000-y,uz=xyz[d+2]/1000-z;
    const nx=dy*uz-dz*uy,ny=dz*ux-dx*uz,nz=dx*uy-dy*ux;
    const length=Math.max(Math.sqrt(nx*nx+ny*ny+nz*nz),1e-12);
    normals[i]=c*f(nx/length)-s*f(nz/length);
    normals[i+1]=f(ny/length);
    normals[i+2]=s*f(nx/length)+c*f(nz/length);
  }
  return normals;
}

/** A cloud of points can have front and back faces or just the front. Share it either way.
 * Limit each material and point count to eight trial forms, enough for a family of six boulders
 * without an unbounded search across generated houses whose footprints are nearly all different. */
export function facetWriter(store:Store) {
  const forms=new Map<string,{xyz:Int32Array;template:number}[]>();
  function match(group:string,xyz:Int32Array) {
    const examples=forms.get(group) ?? [];
    for (const {xyz:base,template} of examples) {
      const match=adjust(base,xyz);
      if (match) return {template,fit:match.fit,delta:store(match.delta)};
    }
    for (const {xyz:base,template} of examples) {
      const match=offsets(base,xyz);
      if (match) return {template,shifts:store(match.shifts),delta:store(match.delta)};
    }
    const template=store(xyz);
    if (examples.length<8) {
      examples.push({xyz,template});
      forms.set(group,examples);
    }
    return {template};
  }
  return (part:Part,[x,h,z,yaw]:Origin,family:string):Facet|undefined=>{
    const frame:Basis=[x||0,h||0,z||0,Math.cos(yaw),Math.sin(yaw)||0];
    const pointsOf=points(part,frame);
    if (!pointsOf) return;
    const {xyz,order}=pointsOf, topology=store(order);
    const normals=faceNormals(xyz,order,frame), uv=planar(part.uv,xyz,order);
    let same=true;
    for (let i=0;i<order.length;i+=3) for (let j=0;j<3;j++) {
      const n=part.normal[3*i+j];
      if (!Object.is(normals[i+j],n)) same=false;
      normals[i+j]=n;
    }
    return {topology,frame,...match(family+"/"+part.material.name+"/"+xyz.length,xyz),uv:store(uv ?? part.uv),planar:uv ? true : undefined,
      normals:same ? undefined : store(normals)};
  };
}

function restore({template,fit,delta,shifts}:Facet,load:Load) {
  const base=load(template,Int32Array);
  if (!base.length || base.length>65535*3 || base.length%3) throw broken();
  if (!fit && shifts===undefined && delta===undefined) return base;
  const rows=shifts===undefined ? undefined : load(shifts,Int32Array);
  if (rows && (rows.length%4 || rows[0]!==0 || fit)) throw broken();
  if (!rows && (!Array.isArray(fit) || fit.length!==6 || !fit.every(Number.isFinite)) || delta===undefined) throw broken();
  const data=load(delta,Uint8Array);
  if (data.length!==base.length/3) throw broken();
  const xyz=new Int32Array(base.length), [c,s,y]=fit ?? [1,0,1];
  let at=0,x=fit?.[3] ?? 0,h=fit?.[4] ?? 0,z=fit?.[5] ?? 0;
  for (let i=0;i<base.length;i+=3) {
    const t=data[i/3];
    if (t>=245) throw broken();
    if (rows && rows[at]===i) { x=rows[at+1]; h=rows[at+2]; z=rows[at+3]; at+=4; }
    xyz[i]=Math.round(c*base[i]-s*base[i+2]+x)+Math.floor(t/35)-3;
    xyz[i+1]=Math.round(y*base[i+1]+h)+Math.floor(t%35/7)-2;
    xyz[i+2]=Math.round(s*base[i]+c*base[i+2]+z)+t%7-3;
  }
  if (rows && at!==rows.length) throw broken();
  return xyz;
}

/** Expand directly into the ordinary editable model buffers. Pure. */
export function readFacet(row:Facet,load:Load) {
  const order=load(row.topology,Uint16Array),n=order.length;
  if (!n || n%3 || n>65535 || !Array.isArray(row.frame) || row.frame.length!==5 || !row.frame.every(Number.isFinite)) throw broken();
  const xyz=restore(row,load), [x,h,z,c,s]=row.frame;
  const data=row.planar ? load(row.uv,Uint8Array) : undefined;
  const uv=data ? new Float32Array(n*2) : load(row.uv,Float32Array);
  const faces=row.normals===undefined ? faceNormals(xyz,order,row.frame) : load(row.normals,Float32Array);
  if (data && data.length!==xyz.length/3 || uv.length!==n*2 || faces.length!==n) throw broken();
  const position=new Float32Array(n*3), normal=new Float32Array(n*3), indices=new Uint32Array(n);
  for (let i=0;i<n;i++) {
    const a=3*order[i],k=i*3;
    if (a>=xyz.length) throw broken();
    const dx=f(xyz[a]/1000)-x,dz=f(xyz[a+2]/1000)-z;
    position[k]=c*dx-s*dz;
    position[k+1]=f(xyz[a+1]/1000)-h;
    position[k+2]=s*dx+c*dz;
    const t=i-i%3;
    normal[k]=faces[t]; normal[k+1]=faces[t+1]; normal[k+2]=faces[t+2];
    indices[i]=i;
    if (data) {
      const e=data[order[i]];
      uv[2*i]=(5*(xyz[a]-xyz[a+2])+(e>>4)-8)/10000;
      uv[2*i+1]=(-5*xyz[a+1]+(e&15)-8)/10000;
    }
  }
  return {position,normal,uv,indices};
}
