import {encodeTile,gripShift,type Grip,type HeightMap,type HeightTile} from "../measured/map";
import {underRoad,type Footprint} from "./footprint";
import {GROUND,OUTER_GROUND,TILED} from "./horizon";
import {STRIDE} from "./kn5Read";

const FLOATS=STRIDE/4;
interface Square {x:number; z:number; metres:number}
interface Sheet {vertices:Float32Array; indices:Uint16Array; grip?:Grip}

/** A complete one-metre cell is enough to identify a metre grid. A vertex at an odd
 * coordinate alone could also be the intersection of a two-metre edge with a portal. Pure. */
function spacing(sheets:Sheet[]) {
  for (const {vertices:v,indices:t} of sheets) for (let i=0;i<t.length;i+=3) {
    const a=FLOATS*t[i],b=FLOATS*t[i+1],c=FLOATS*t[i+2];
    if (Math.max(v[a],v[b],v[c])-Math.min(v[a],v[b],v[c])!==1 ||
      Math.max(v[a+2],v[b+2],v[c+2])-Math.min(v[a+2],v[b+2],v[c+2])!==1) continue;
    if ([a,b,c].every(k=>Number.isInteger(v[k]) && Number.isInteger(v[k+2]))) return 1;
  }
  return 2;
}

/** Each regular cell is made of two triangles sharing one of its diagonals.
 * A cut, a stitch or a second elevation at the same spot keeps all three exact xyz coordinates. Pure. */
function measureTile(sheets:Sheet[],square?:Square):HeightTile {
  const {x,z,metres}=square ?? {x:0,z:0,metres:0},step=square ? spacing(sheets) : 1;
  const n=metres/step, stride=n+1, values=new Float32Array(n ? stride*stride : 0).fill(NaN),faces=new Uint8Array(n*n);
  const edges:number[]=[],triangles:number[]=[],edgeGrip:number[]=[];
  for (const {vertices:v,indices:t,grip=0} of sheets) {
    const extra=new Int32Array(v.length/FLOATS).fill(-1);
    function point(k:number) {
      const i=k/FLOATS;
      if (extra[i]===-1) {
        extra[i]=edges.length/3;
        edges.push(v[k],v[k+1],v[k+2]);
      }
      return extra[i];
    }
    function node(k:number) {
      const i=(v[k]-x)/step,j=(v[k+2]-z)/step;
      return Number.isInteger(i) && Number.isInteger(j) && i>=0 && j>=0 && i<=n && j<=n ? i+j*stride : -1;
    }
    function regular(a:number,b:number,c:number) {
      const l=node(a),m=node(b),r=node(c);
      if (Math.min(l,m,r)<0 || l===m || l===r || m===r) return false;
      const i=Math.min(l%stride,m%stride,r%stride),j=Math.floor(Math.min(l,m,r)/stride),origin=i+stride*j;
      const corner=(k:number)=>k===origin ? 1 : k===origin+1 ? 2 : k===origin+stride ? 4 : k===origin+stride+1 ? 8 : 0;
      const corners=corner(l)|corner(m)|corner(r);
      const flag=corners===7 ? 1 : corners===14 ? 2 : corners===11 ? 4 : corners===13 ? 8 : 0;
      const slot=j*n+i,previous=faces[slot]&15;
      if (!flag || i>=n || j>=n || previous && ((previous&flag)!==0 || (flag>3)!==(previous>3))) return false;
      if (Number.isFinite(values[l]) && values[l]!==v[a+1] ||
          Number.isFinite(values[m]) && values[m]!==v[b+1] ||
          Number.isFinite(values[r]) && values[r]!==v[c+1]) return false;
      values[l]=v[a+1]; values[m]=v[b+1]; values[r]=v[c+1];
      faces[slot]|=flag|(grip<<gripShift(flag));
      return true;
    }
    for (let i=0;i<t.length;i+=3) {
      const a=t[i]*FLOATS,b=t[i+1]*FLOATS,c=t[i+2]*FLOATS;
      if (a===b || b===c || a===c || n && regular(a,b,c)) continue;
      triangles.push(point(a),point(b),point(c));
      edgeGrip.push(grip);
    }
  }
  // Missing nodes never contribute to a facet.
  for (let i=0;i<values.length;i++) if (Number.isNaN(values[i])) values[i]=0;
  return {x,z,across:n,down:n,step,values,faces,edges:Float32Array.from(edges),triangles:Uint32Array.from(triangles),
    ...edgeGrip.some(Boolean) && {edgeGrip:Uint8Array.from(edgeGrip)}};
}

export const scanTile=(sheets:Sheet[],square?:Square)=>encodeTile(measureTile(sheets,square));

/** One continuous terrain per square, even where the installed track used different
 * materials to tell tyres what they were driving over. No road or pavement decal. Pure. */
export function survey(meshes:readonly (Sheet & {source:{name:string;material:number}})[],materials:readonly {name:string}[],mask?:Footprint,pages?:number[]):HeightMap {
  const tiles:HeightTile[]=[], squares=new Map<string,{sheets:Sheet[];square:Square;material:number}>();
  for (const mesh of meshes) {
    const {name,material}=mesh.source;
    const match=GROUND.exec(name);
    if (!mesh.indices.length || !match) continue;
    const label=materials[material].name, at=TILED.exec(label);
    // The AC collision mesh owns this classification. The texture can show grass over gravel and vice versa.
    if (!at && match[2]!=="ground") continue;
    const kind=match[1];
    const sheet:Sheet={vertices:mesh.vertices,indices:mesh.indices,grip:kind==="ROAD" ? 1 : kind==="GRAVEL" ? 2 : 0};
    if (!at || name.startsWith(OUTER_GROUND)) {
      tiles.push(measureTile([sheet]));
      pages?.push(material);
      continue;
    }
    let entry=squares.get(label);
    if (!entry) {
      // The generator measures terrain in 256 m squares, positive north. Studio's z points south.
      const metres=256;
      entry={sheets:[],material,square:{x:Number(at[1])*metres,z:-(Number(at[2])+1)*metres,metres}};
      squares.set(label,entry);
    }
    entry.sheets.push(sheet);
  }
  for (const {sheets,square,material} of squares.values()) {
    tiles.push(measureTile(sheets,square));
    pages?.push(material);
  }
  if (!tiles.length) throw new Error("This track contains no terrain.");
  if (mask) underRoad(tiles,mask);
  return {tiles:tiles.map(encodeTile)};
}
