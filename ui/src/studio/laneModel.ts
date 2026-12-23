import {setStructure} from "./bridges";
import {trace, type Layout} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";
import {setWay} from "./startPit";
import type {Studio} from "./useStudio";

/** The selected piece of the pit lane as a section of a small road, so the fields and keys of a section work on it. Null while none is
 * selected. */
export function laneModel(model: Studio): Studio | null {
  const {lane,start,plan} = model, way = lane && start?.pit?.plans[lane.end];
  if (!lane || !way) return null;
  const road = trace(way), elevation = profile(way,road), change = (next: Layout) => model.change(setWay(plan,lane.end,next));
  return {...model,plan:way,road,elevation,surface:ribbon(way,road,elevation),section:lane.piece+1,selectedNode:-1,level:null,change,
    build:(i,structure)=>{ change(setStructure(way,i,structure)); }};
}
