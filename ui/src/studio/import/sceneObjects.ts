import {putResource} from "../files/resources";
import {packScene} from "../objects/sceneryResource";
import type {TrackSource} from "./files";
import type {Kn5} from "./kn5Read";
import {materialsOf,SceneBuild} from "./sceneBuild";
import {buildPlants} from "./scenePlants";
import {buildPlacements} from "./scenePlacements";
import {buildModels,type SceneMesh} from "./sceneModels";
import {readOpenings} from "./sceneOpenings";

/** Translate every source object while the source files and the unfiltered KN5 geometry are available. */
export async function collectScenery(source:TrackSource,kn5:Kn5,meshes:readonly SceneMesh[],signal?:AbortSignal) {
  signal?.throwIfAborted();
  const file=source.files.get(source.name+".kn5");
  if (!file) throw new Error("The track has no main KN5.");
  const scene=new SceneBuild(signal),materials=materialsOf(kn5,file,source,scene,"surface-");
  const openings=await readOpenings(scene,source);
  buildModels(scene,source.objects,meshes,materials.paint,openings?.mounted);
  openings?.placeLoose();
  await Promise.all([materials.load(),buildPlants(scene,source)]);
  await buildPlacements(scene,source);
  return scene.finish();
}

/** The blueprint only needs the ID of the finished scenery resource. */
export async function importScenery(source:TrackSource,kn5:Kn5,meshes:readonly SceneMesh[],signal?:AbortSignal):Promise<string> {
  const scene=await collectScenery(source,kn5,meshes,signal);
  return putResource(packScene(scene),signal);
}
