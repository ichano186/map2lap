import type {Mesh,Part} from "../model";

// The racing line and weather scripts use 1ROAD_studio exclusively for the main road.
const names=["1GRASS_studio","1ROAD_ground_studio","1GRAVEL_ground_studio"];

/** Split indices only, keeping shared normals, UVs and materials. Each prefix gets
 * a single mesh so that the KN5 writer numbers its pieces without duplicates. Pure. */
function groupsOf({parts,surface}:Mesh) {
  const groups:Part[][]=names.map(()=>[]);
  for (const part of parts) {
    const {indices:t,grip}=part;
    if (!grip) { groups[surface==="road" ? 1 : surface==="gravel" ? 2 : 0].push(part); continue; }
    if (grip.length*3!==t.length) throw new Error("Missing ground surface for a triangle.");
    const count=[0,0,0];
    for (let k=0;k<grip.length;k++) count[grip[k]]+=3;
    for (let g=0;g<count.length;g++) {
      if (!count[g]) continue;
      if (count[g]===t.length) { groups[g].push(part); break; }
      const indices=new Uint32Array(count[g]);
      for (let k=0,j=0;k<t.length;k+=3) if (grip[k/3]===g) {
        indices[j++]=t[k]; indices[j++]=t[k+1]; indices[j++]=t[k+2];
      }
      groups[g].push({...part,indices,grip:undefined});
    }
  }
  return groups;
}

function meshes(groups:Part[][]):Mesh[] {
  return groups.flatMap((parts,g)=>parts.length ? [{name:names[g],parts}] : []);
}

export function physicalGround(ground:Mesh):Mesh[] {
  return meshes(groupsOf(ground));
}

/** Give asphalt on the course its usual name. Grass and gravel share the terrain's
 * existing groups so a change of paving cannot create duplicate KN5 names. Pure. */
export function drivingMeshes(road:Mesh,ground:Mesh):Mesh[] {
  const [grass,asphalt,gravel]=groupsOf({...road,surface:"road"}),land=groupsOf(ground);
  land[0].push(...grass);
  land[2].push(...gravel);
  return [...asphalt.length ? [{name:"1ROAD_studio",parts:asphalt}] : [],...meshes(land)];
}
