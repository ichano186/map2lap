import type {Hulls,Kit,Mesh,Paint,Part} from "../model";
import type {ModelSize} from "../sceneryCatalog";

/** An immobile vehicle is hit at its outer box. Keep wheel wells and mirrors out of the
 * collision mesh. Corner order and outward faces match scenery/parkedcars.py. Pure. */
function vehicleBox({size:[w,h,d],middle=[0,0,0],bottom}:ModelSize):Part {
  const position:number[]=[],indices:number[]=[],normal:number[]=[];
  for (const y of [0,1]) for (const [x,z] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
    position.push(middle[0]+x*w/2,bottom+y*h,middle[2]+z*d/2);
    normal.push(x/Math.sqrt(3),(2*y-1)/Math.sqrt(3),z/Math.sqrt(3));
  }
  const quad=(a:number,b:number,c:number,d:number)=>indices.push(a,b,c,a,c,b,a,c,d,a,d,c);
  quad(0,3,2,1);quad(4,5,6,7);
  for (let j=0;j<4;j++) quad(j,(j+1)%4,(j+1)%4+4,j+4);
  return {position:Float32Array.from(position),normal:Float32Array.from(normal),indices:Uint32Array.from(indices),
    uv:new Float32Array(16),material:{name:"Collision"}};
}

/** Explicit physical surfaces already have both sides wherever needed. Pure. */
export function hullsOf(model:Kit["models"][string]|undefined):Hulls|undefined {
  if (model?.hulls) return model.hulls;
  if (model?.guest?.vehicle && model.guest.solid) return {wall:[vehicleBox(model)]};
}

/** Each instance in AC takes eight floats per vertex and a 32-bit index per corner.
 * A solid visual model needs its back faces as well. Pure. */
export function collisionBytes(mesh:Mesh) {
  if (!mesh.matrices) return 0;
  const {hulls,solid}=mesh;
  const parts=hulls ? [...hulls.wall ?? [],...hulls.kerb ?? [],...hulls.gravel ?? []] : solid ? mesh.parts : [];
  return mesh.matrices.length/16*parts.reduce((sum,p)=>sum+p.position.length/3*32+p.indices.length*(hulls ? 4 : 8),0);
}

/** Physical geometry follows the same local-to-world matrix as the visible model. Pure. */
function placed(parts:Part[],matrices:Float32Array,material:Paint,both=false):Part[] {
  const n=matrices.length/16,m=matrices;
  return parts.map(({position:p,normal:q,indices:t})=>{
    const position=new Float32Array(n*p.length),normal=new Float32Array(n*p.length),indices=new Uint32Array((both ? 2 : 1)*n*t.length);
    let at=0;
    for (let i=0;i<n;i++) {
      const k=16*i,first=i*p.length;
      for (let v=0;v<p.length;v+=3) for (let d=0;d<3;d++) {
        position[first+v+d]=m[k+d]*p[v]+m[k+4+d]*p[v+1]+m[k+8+d]*p[v+2]+m[k+12+d];
        normal[first+v+d]=m[k+d]*q[v]+m[k+4+d]*q[v+1]+m[k+8+d]*q[v+2];
      }
      for (let j=0;j<t.length;j+=3) {
        const a=t[j]+first/3,b=t[j+1]+first/3,c=t[j+2]+first/3;
        indices[at++]=a; indices[at++]=b; indices[at++]=c;
        if (both) { indices[at++]=a; indices[at++]=c; indices[at++]=b; }
      }
    }
    return {position,normal,uv:new Float32Array(position.length/3*2),indices,material};
  });
}

/** Cars hit the physical shell if one exists, otherwise both faces of a solid model. Pure. */
export function solidWalls({hulls,solid,matrices,parts}:Mesh,material:Paint) {
  if (!matrices) return [];
  if (hulls?.wall) return placed(hulls.wall,matrices,material);
  return solid ? placed(parts,matrices,material,true) : [];
}

/** A kerb or a gravel bed can be moved with its visible model. AC feels this mesh without drawing it again. Pure. */
export function drivableHulls(meshes:Mesh[],material:Paint):Mesh[] {
  return (["kerb","gravel"] as const).flatMap(kind=>{
    const parts=meshes.flatMap(({hulls,matrices})=>hulls?.[kind] && matrices ? placed(hulls[kind],matrices,material) : []);
    return parts.length ? [{name:"1"+kind.toUpperCase()+"_studio",parts,invisible:true}] : [];
  });
}
