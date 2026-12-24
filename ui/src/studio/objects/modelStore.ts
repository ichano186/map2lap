import type {Guest} from "./glbModel";
import {kitKeys} from "./generated";
import type {ModelRef, Objects} from "./objects";

interface Description {category: string; collision: string; metres_per_unit: number; anchor: number[]; geometry: {bounds: number[][]}}
const known = new Map<string, Promise<Guest>>();

async function load({id, name}: ModelRef): Promise<Guest> {
  const url = "/api/library/models/"+id, answer = await fetch(url), gone: Guest = {id, name, metres: 1, anchor: [0, 0, 0], solid: false, building: false, box: [-1, -1, 1, 1]};
  if (!answer.ok) return gone;
  const {category, collision, metres_per_unit: metres, anchor, geometry: {bounds}} = await answer.json() as Description, file = await fetch(url+"/original");
  return file.ok ? {id, name, glb: await file.arrayBuffer(), metres, anchor, solid: collision === "mesh", building: category === "building",
    box: bounds.flatMap(p => [p[0]-anchor[0], p[2]-anchor[2]].map(v => v*metres))} : gone;
}

/** A model of the library with its geometry, fetched once. One that the library no longer has comes without geometry. */
export function fetchGuest(ref: ModelRef) {
  let guest = known.get(ref.id);
  if (!guest) {
    guest = load(ref);
    known.set(ref.id, guest);
    // Without a connection the next use asks again.
    guest.catch(() => known.delete(ref.id));
  }
  return guest;
}
/** Models of a design come with the kit of Studio. */
export const fetchGuests = (objects?: Objects) => Promise.all((objects?.models ?? []).filter(m => !kitKeys(m.id).length).map(fetchGuest));
/** Ask the library again, since a model may have been imported anew. */
export const forgetGuest = (id: string) => known.delete(id);
