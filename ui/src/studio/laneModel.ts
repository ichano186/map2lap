import {setStructure} from "./bridges";
import {patch, trace, without, type Deck, type Layout} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";
import {setWay, type PitDeck} from "./startPit";
import type {Studio} from "./useStudio";

/** The bridge or tunnel that the selected piece of the pit lane carries over or under the road, with its present values. */
export const laneDeck = ({lane, start}: Studio): PitDeck | undefined => lane ? start?.pit?.decks.find(d => d.end===lane.end && d.pieces.includes(lane.piece)) : undefined;

/** The selected piece of the pit lane as a section of a small road, so the fields and keys of a section work on it. Null while none is
 * selected. */
export function laneModel(model: Studio): Studio | null {
  const {lane,start,plan} = model, way = lane && start?.pit?.plans[lane.end];
  if (!lane || !way) return null;
  const road = trace(way), elevation = profile(way,road), change = (next: Layout) => model.change(setWay(plan,lane.end,next));
  // All pieces of one bridge have the same values.
  const own = laneDeck(model), shape = (value: Deck) => change((own?.pieces ?? []).reduce((next, k) => patch(next,k+1,{deck:{...next.nodes[k+1].deck,...value}}),way));
  return {...model,plan:way,road,elevation,surface:ribbon(way,road,elevation),section:lane.piece+1,selectedNode:-1,level:null,change,
    build:(i,structure)=>{ change(setStructure({...way,nodes:way.nodes.map((p,k)=>k===i ? without(p,"deck") : p)},i,structure)); },
    reshapeDeck:(_,value)=>{ shape(value); },resizeTube:(_,clear)=>{ shape({clear}); }};
}
