import {modelName} from "../../editor/library/ModelDetails";
import type {LibraryModel} from "../../editor/library/ModelLibrary";
import type {ObjectGroup} from "../../editor/tools/scatter";
import {refOf, type ModelRef} from "./objects";
import type {Mixture} from "./useGroupBrush";

/** A model chosen in the library, as a layout keeps it. Pure. */
export const named = (model: LibraryModel): ModelRef => ({id: refOf(model), name: modelName(model).slice(0, 200)});

/** A group chosen in the library, for the brush. A group knows its models by their hash, and what the brush plants goes into the layout. Pure. */
export function mixtureOf({name, entries, randomPosition}: ObjectGroup, models: readonly LibraryModel[]): Mixture {
  const refs = new Map(models.map(m => [m.id, refOf(m)]));
  return {name, randomPosition, models: models.map(named), entries: entries.map(e => ({...e, model: refs.get(e.model) ?? e.model}))};
}
