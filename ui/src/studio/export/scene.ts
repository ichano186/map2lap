import {fitted} from "../designShells";
import {modelParts,type Kit,type Mesh,type Paint} from "../model";
import {apron} from "../designCourse";
import {isLap, trace, type Layout} from "../layout";
import {terrainFor} from "../landscape";
import {roadMesh, STRIPS} from "../pavement";
import {profile} from "../profile";
import {ribbon} from "../road";
import {previewCapacity, scenery} from "../scenery";
import {packScenery, shadowField} from "../sceneryBatches";
import {railModel} from "../sceneryCatalog";
import {shapeTerrain, terrainSites} from "../terrain";
import {groundParts} from "./terrain";

export {decodeBytes,type Kit,type Mesh,type Part,type Paint} from "../model";
export type Textures=Map<string,Uint8Array<ArrayBuffer>>;
export type Scene=ReturnType<typeof trackScene>;

/** The atlas U axis runs across the bank. Use the same chord as courseNormals. Pure. */
function roadTangents(p:Float32Array) {
  const result=new Float32Array(p.length/3*4);
  for (let i=0;i<p.length/3;i++) {
    const j=i%(STRIPS+1),a=3*(j===0 ? i : i-1),b=3*(j===STRIPS ? i : i+1);
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],len=Math.hypot(x,y,z)||1;
    result[4*i]=x/len; result[4*i+1]=y/len; result[4*i+2]=z/len; result[4*i+3]=1;
  }
  return result;
}

/** Rebuild the saved recipe in world metres, independent of selection, view options and camera LOD. Pure. */
export function trackScene(plan:Layout,kit:Kit,memoryGb:number,format:"ac"|"glb"="ac") {
  const road=trace(plan);
  if (!road.length) throw new Error("Draw a road before exporting.");
  const surface=ribbon(plan,road,profile(plan,road));
  // Allow for 10 cm rows, vertex attributes, indices and a second copy while packing the file.
  const rowBytes=(STRIPS+1)*32+STRIPS*24;
  if (surface.length*10*rowBytes>Math.min(memoryGb*1024**3/3,2**31-1)) {
    throw new Error("This road exceeds the export memory budget. Shorten it or increase the memory setting.");
  }
  const settings=terrainFor(plan);
  const design=plan.fastDesign;
  const tile=design && kit.roads?.[design.world];
  const deck=roadMesh(surface,Infinity,tile?.metres);
  const asphalt:Paint={name:"Asphalt",texture:tile?.texture ?? "road",normalMap:tile?.normal,wet:tile?.wet,
    emissive:tile?.emissive ? [1.15,1.15,1.3] : undefined};
  const skin=design && kit.ground?.[design.world];
  const sites=terrainSites(surface,settings.width,design), land=shapeTerrain(sites,settings,skin);
  const items=design ? scenery(sites,land,design,kit.models,previewCapacity(memoryGb,sites,land,skin,tile)) : [];
  const {batches,count}=packScenery(items,kit.models);
  const meshes:Mesh[]=[
    {name:"Road",parts:[{...deck,material:asphalt,tangent:tile?.normal ? roadTangents(deck.position) : undefined}]},
    {name:"Terrain",parts:groundParts(land,sites.bounds,skin,format==="ac")},
  ];
  const course=sites.course;
  if (land.hull) meshes.push({name:"Deck hull",parts:[land.hull],collision:false});
  if (course?.pit) {
    const lane=apron(course.guide,course.pit);
    const material:Paint=kit.sheets.pit ? {name:"Pit paving",texture:"pit",normalMap:"pit_nm"}
      : {name:"Pit paving",colour:[.24,.23,.22,1]};
    meshes.push({name:"Pit lane",parts:[{...lane,material}]});
  }
  meshes.push(...fitted(course,kit.shells));
  for (const {key,matrices,cells} of batches) {
    const parts=modelParts(kit,key);
    if (format==="ac" && settings.form==="space" && key.startsWith("orbit/")) {
      // These landmarks live outside the deck. A small rock at the edge of a
      // kilometre-wide belt would never load at its normal prop draw distance.
      for (const cell of cells) {
        const {d,h}=sites.nearest(cell.x,cell.z);
        cell.minRange=Math.hypot(d,h-cell.h)+300;
      }
    }
    meshes.push({name:key || "Foundation",matrices,cells,parts,barrier:!!design && railModel(key,design.world)});
  }
  return {meshes,plan,deck,surface,course,closed:isLap(plan),count,distances:land.distances,
    bounds:sites.bounds,shadows:shadowField(items,sites.bounds)};
}
