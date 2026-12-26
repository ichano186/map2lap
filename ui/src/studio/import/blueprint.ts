import {putResource,type Resources} from "../files/resources";
import {trace,type Layout} from "../layout";
import {courseSurface} from "../courseSurface";
import {profile} from "../profile";
import {roadBoundary} from "../terrainField";
import {packScene} from "../objects/sceneryResource";
import {checkProjectSize,encode,validate} from "../project";
import {deckEdges} from "./deckEdges";
import {readText,type TrackSource} from "./files";
import {roadFootprint} from "./footprint";
import {collectPictures} from "./groundPictures";
import {extendGround} from "./horizon";
import {readKn5,STRIDE,type Kn5} from "./kn5Read";
import {routeOf,withRunUp} from "./line";
import {measuredRoad,previewRoad} from "./measuredRoad";
import {roadPictures} from "./roadPictures";
import {trackMetadata} from "./metadata";
import {mappedRoads,projectRoute,roadSegments} from "./roads";
import {surveyPaving,type PavingInput} from "./paving";
import {checkedEdits,type Linked} from "./reference";
import type {SceneMesh} from "./sceneModels";
import {collectScenery} from "./sceneObjects";
import {survey} from "./survey";

interface Transfer {
  name?:string;
  previous?:Linked;
  memoryGb?:number;
  signal?:AbortSignal;
  preview?:(plan:Layout)=>void;
  store?:typeof putResource;
}

/** Unaligned KN5 arrays need a copy. Release the single large byte buffer before
 * building any textures or the height map. Keep mesh numbers for the object lists. */
function takeMeshes(kn:Kn5):SceneMesh[] {
  const {body,bodyAt}=kn;
  const meshes=kn.meshes.map(source=>{
    const start=source.at-bodyAt,indices=source.indexAt-bodyAt;
    return {source,shown:source.renderable,
      vertices:new Float32Array(body.slice(start,start+source.vertices*STRIDE)),
      indices:new Uint16Array(body.slice(indices,indices+source.indices*2))};
  });
  kn.body=new ArrayBuffer(0);
  return meshes;
}

/** Translate the source once. Only ordinary editable fields and the IDs of independent
 * resource packs cross the boundary. The provisional layout never enters history. */
export async function toBlueprint(source:TrackSource,{name=source.name,memoryGb,previous,signal,preview,store=putResource}:Transfer={}):Promise<Layout> {
  signal?.throwIfAborted();
  const main=source.files.get(source.name+".kn5");
  if (!main) throw new Error("This track has no KN5 file.");
  const route=await readText(source.files.get("data/map2lap_route.txt"));
  if (!route) throw new Error("This track has no saved route. Track Studio can open Map2Lap routes and circuits.");
  const edits=previous && checkedEdits(previous,source.name,main.size,route);
  signal?.throwIfAborted();
  preview?.(previewRoad({name,route,memoryGb}));
  signal?.throwIfAborted();
  const layers:PavingInput[]=[];
  const [kn,roads,metadata]=await Promise.all([readKn5(main),mappedRoads(source.files,layers),trackMetadata(source,route)]);
  const {points,materials}=kn, meshes=takeMeshes(kn);
  const path=routeOf(route),places=points.filter(p=>/^M2_GRID_\d+$/.test(p.name))
    .sort((a,b)=>Number(a.name.slice(8))-Number(b.name.slice(8))).map(p=>({x:p.matrix[12],y:p.matrix[14]}));
  const pictures=roadPictures(source,kn,signal);
  const road=measuredRoad({name,route,memoryGb,meshes,points,materials,roads,pictures});
  const line=road.closed ? path : withRunUp(path,places);
  const mask=roadFootprint(roadSegments(roads,line),deckEdges(meshes,projectRoute(line)));
  signal?.throwIfAborted();
  // Extract the objects with their original mesh numbers, before extending the measured boundary.
  const scenery=collectScenery(source,kn,meshes,signal);
  extendGround(kn,meshes);
  const pages:number[]=[],heightMap=survey(meshes,materials,mask,pages);
  const paint=layers.length ? surveyPaving(layers,mask,signal) : undefined;
  const routePath=trace(road),surface=courseSurface(road,routePath,profile(road,routePath));
  const [scene,ground,paving]=await Promise.all([scenery,collectPictures(source,kn,meshes,pages,mask,surface,signal),paint]);
  if (paving) heightMap.paving=paving;
  const {photos,skin}=await pictures.packs(road,ground);
  signal?.throwIfAborted();
  const gate=scene.models.some(m=>m.role==="gate") ? {originalGate:true as const} : {gate:"none" as const};
  // An older drawing owns its nodes, their stable IDs and all settings the author changed.
  const plan:Layout={...road,...metadata,heightMap,...edits,looks:{...gate,pit:"none",...edits?.looks}};
  // Every resource ID has exactly 64 ASCII characters. Check the completed file
  // before submitting the first resource, even when the terrain is much larger than the road.
  const id="0".repeat(64),resources:Resources={
    ...scene.keys.length && {scenery:id},...photos && {ground:id},...skin && {road:id}
  };
  if (Object.keys(resources).length) plan.resources=resources;
  checkProjectSize(encode(plan));
  if (scene.keys.length) resources.scenery=await store(packScene(scene,roadBoundary(surface,surface.pits?.yard).points),signal);
  if (photos) resources.ground=await store(photos,signal);
  if (skin) resources.road=await store(skin,signal);
  return validate(plan);
}
