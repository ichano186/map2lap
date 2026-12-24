import {fitted} from "../designShells";
import {modelParts,type Kit,type Mesh,type Paint,type Part} from "../model";
import {roadGroups,type Paving} from "../streetPaving";
import {scanned,type RoadTile} from "../terrainSkin";
import {isLap, trace, type Layout} from "../layout";
import {terrainFor} from "../landscape";
import {roadMesh, STRIPS} from "../pavement";
import {profile} from "../profile";
import type {RoadGuide} from "../road";
import {courseSurface} from "../courseSurface";
import type {FastDesign} from "../fastDesign";
import {openedGround} from "../import/placing";
import type {Surroundings} from "../import/surroundings";
import {previewCapacity, scenery, type Ground} from "../scenery";
import {packScenery, shadowField} from "../sceneryBatches";
import {railModel} from "../sceneryCatalog";
import {pitSurface, shapeTerrain, terrainSites} from "../terrain";
import {groundParts} from "./terrain";
import {paintedLand,paintedRunoffs,reached} from "../ground/pieces";
import {landSkin} from "../terrainPalette";
import {linesOf,lineStrips,roadTile} from "../roadLook";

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

/** Keep the same vertices, normals and continuous UVs at every change of finish.
 * Slice just the rows used by the run, including its shared transverse seams. Pure. */
function streetParts(deck:ReturnType<typeof roadMesh>,tile?:RoadTile,runs?:Paving[]):Part[] {
  const asphalt:Paint={...tile ? scanned(tile) : {texture:"road"},name:"Asphalt",wet:tile?.wet,
    emissive:tile?.emissive ? [1.15,1.15,1.3] : undefined};
  const tangent=tile?.normal ? roadTangents(deck.position) : undefined;
  if (!runs || runs.length===1 || !tile?.variants) return [{...deck,material:asphalt,tangent}];
  const paints=[asphalt,...tile.variants.map(({texture,normal})=>({name:texture,texture,normalMap:normal,wet:tile.wet}))];
  return roadGroups(deck.stations,deck.ends,runs).map(({start,count,first,last,finish})=>{
    const a=first*(STRIPS+1),b=(last+1)*(STRIPS+1);
    return {position:deck.position.subarray(a*3,b*3),normal:deck.normal.subarray(a*3,b*3),
      uv:deck.uv.subarray(a*2,b*2),tangent:tangent?.subarray(a*4,b*4),
      indices:deck.indices.subarray(start,start+count).map(i=>i-a),material:paints[finish]};
  });
}

type Format="ac"|"glb";
type Sites=ReturnType<typeof terrainSites>;

/** The extra asphalt of a pit lane beside the road. Pure. */
function pitLane(sites:Sites,kit:Kit,tile?:RoadTile):Mesh[] {
  const lane=pitSurface(sites);
  if (!lane) return [];
  const pit=tile?.pit ?? "pit", material:Paint=kit.sheets[pit] ? {name:"Pit paving",texture:pit,normalMap:pit+"_nm"} : {name:"Pit paving",colour:[.24,.23,.22,1]};
  return [{name:"Pit lane",parts:[{...lane,material}]}];
}

/** Everything that a design places on the ground, one mesh per model with all its places. Pure. */
function placed(sites:Sites,land:Ground,design:FastDesign|undefined,kit:Kit,memoryGb:number,format:Format) {
  const skin=design && kit.ground?.[design.world], tile=design && kit.roads?.[design.world];
  const items=design ? scenery(sites,land,design,kit.models,previewCapacity(memoryGb,sites,land,skin,tile)) : [];
  const {batches,count}=packScenery(items,kit.models), guards=format==="ac" ? items.filter(p=>p.guard) : [];
  const meshes=batches.map(({key,matrices,cells}):Mesh=>{
    const parts=modelParts(kit,key,format);
    if (format==="ac" && key.startsWith("orbit/")) {
      // These landmarks can lie far beyond the terrain. A small rock at the edge of a
      // kilometre-wide belt would never load at its normal prop draw distance.
      for (const cell of cells) {
        const {d,h}=sites.nearest(cell.x,cell.z);
        cell.minRange=Math.hypot(d,h-cell.h)+300;
      }
    }
    const model=kit.models[key];
    const windows=model?.windows && model.origin ? {id:model.windows.id,origin:model.origin} : undefined;
    return {name:key || "Foundation",matrices,cells,parts,windows,barrier:!!design && railModel(key,design.world)};
  });
  return {items,meshes,count,guardKeys:new Set(guards.map(p=>p.key)),guardLinks:guards.map(p=>p.guard!)};
}

/** What the design of a drawing adds to the finished land of an opened track: its models with their places, what is fitted to the road, and the
 * pit lane. Its ground, asphalt, sky and weather are the track's own. guide: the edited road with its timing lines. Pure. */
export function dressScene({design,guide,width,opened}:Dressing,kit:Kit,memoryGb:number,format:Format="ac") {
  const sites=terrainSites(guide,width,design), {course}=sites, tile=kit.roads?.[design.world];
  const {meshes,...rest}=placed(sites,openedGround(sites,opened),design,kit,memoryGb,format);
  return {...rest,meshes:[...pitLane(sites,kit,tile),...fitted(course,kit.shells),...meshes]};
}
export interface Dressing {design:FastDesign; guide:RoadGuide; width:number; opened:Surroundings}

/** Rebuild the saved recipe in world metres, independent of selection, view options and camera LOD. Pure. */
export function trackScene(plan:Layout,kit:Kit,memoryGb:number,format:Format="ac") {
  const road=trace(plan);
  if (!road.length) throw new Error("Draw a road before exporting.");
  const surface=courseSurface(plan,road,profile(plan,road));
  // Allow for 10 cm rows, vertex attributes, indices and a second copy while packing the file.
  const rowBytes=(STRIPS+1)*32+STRIPS*24;
  if (surface.length*10*rowBytes>Math.min(memoryGb*1024**3/3,2**31-1)) {
    throw new Error("This road exceeds the export memory budget. Shorten it or increase the memory setting.");
  }
  const settings=terrainFor(plan);
  const design=plan.fastDesign;
  const tile=roadTile(kit,design,plan.paving);
  const deck=roadMesh(surface,Infinity,tile?.metres,undefined,tile?.across);
  const skin=landSkin(kit.ground,design,settings);
  const sites=terrainSites(surface,settings.width,design,plan.sculpt), land=shapeTerrain(sites,settings,skin);
  const {items,meshes:models,...rest}=placed(sites,land,design,kit,memoryGb,format);
  const [top,...cliffs]=groundParts(land,sites.bounds,skin,format==="ac",plan.ground);
  // Blender has no shader that mixes textures by a picture, so the paint only goes to AC.
  const painted=format==="ac" ? paintedLand(top,plan.ground,sites.bounds,kit.paints ?? {},top.material.layers?.tiles) : undefined;
  const meshes:Mesh[]=[
    {name:"Road",parts:streetParts(deck,tile,sites.streets)},
    {name:"Terrain",parts:[...painted?.parts ?? [top],...cliffs],
      surface:settings.form==="desert" ? "gravel" : "grass"},
  ];
  // The generated picture of the road, without scans, has its lines in it.
  const lines=tile?.across ? lineStrips(deck,linesOf(plan.paving),isLap(plan)) : [];
  if (lines.length) meshes.push({name:"road_lines",parts:lines,collision:false});
  const course=sites.course;
  if (land.hull) meshes.push({name:"Deck hull",parts:[land.hull],collision:false});
  meshes.push(...pitLane(sites,kit,tile));
  const shown=land.verges.filter(m=>!m.layer || !design?.hidden?.includes(m.layer));
  // Where the brush went on, its own rim is the border.
  const visible=format==="ac" ? shown.flatMap(m=>{
    if (!m.fringe) return [m];
    const parts=m.parts.map(part=>({...part,indices:reached(part.position,part.indices,plan.ground)[1]})).filter(part=>part.indices.length);
    return parts.length ? [{...m,parts}] : [];
  }) : shown;
  // The planet shader multiplies a pale detail map by the terrain colours.
  // The runoff has no vertex colours. Export its unmodified scan separately.
  if (land.tint) for (const mesh of visible) if (mesh.surface==="gravel") {
    for (const {material} of mesh.parts) if (material.texture) {
      material.source=material.texture;
      material.texture=material.name;
    }
  }
  const rims=format==="ac" ? paintedRunoffs(visible,plan.ground,sites.bounds,kit.paints ?? {}) : undefined;
  meshes.push(...rims?.meshes ?? visible,...fitted(course,kit.shells),...models);
  return {meshes,painted,rims,plan,deck,surface,course,tile:tile?.metres ?? 16,closed:isLap(plan),...rest,
    bounds:sites.bounds,shadows:shadowField(items,sites.bounds)};
}
