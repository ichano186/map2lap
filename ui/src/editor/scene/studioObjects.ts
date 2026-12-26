import * as THREE from "three";
import type {Scans} from "../../studio/pictures";
import type {ModelBank} from "../../studio/model";
import type {SceneryPacket} from "../../studio/sceneryBatches";
import type {Pace} from "./studioPace";
import {studioPicker, type Pickable, type Shape} from "./studioPicker";
import {studioScenery} from "./studioScenery";

/** What the worker made of the author's objects, also of those that are not drawn. turn: the request that it answers. models, scans: only
 * those not sent before. */
export interface OwnObjects extends Pickable {turn: number; packet: SceneryPacket; shade?: Uint8Array; models: ModelBank; shapes: Record<string, Shape>; scans: Scans}

/** The author's objects in the view: drawing, clicking and outlining them. */
export function studioObjects(renderer?: THREE.WebGLRenderer, pace?: Pace) {
  const scenery = studioScenery(renderer, pace), group = new THREE.Group(), {lines, learn, show, dispose, ...picker} = studioPicker();
  group.add(scenery.group, lines);
  return {
    ...picker, group, follow: scenery.follow, night: scenery.night, bare: scenery.bare,
    show(next: OwnObjects) {
      scenery.load(next.models, next.scans, undefined, next.shapes);
      learn(next.shapes, next.models);
      scenery.place(next.packet);
      show(next);
    },
    dispose() { scenery.dispose(); dispose(); group.removeFromParent(); },
  };
}
