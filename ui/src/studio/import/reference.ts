import type {Layout} from "../layout";

/** Before Blueprints carried their own ground, files named an installation and its build.
 * The old AC export also recorded that same name as source. Only file readers see this. */
interface Link {track:string;road:string}
export type Linked=Layout & {land:Link;source?:string};

export function validLink(value:unknown):value is Link {
  const link=value as Link;
  return !!link && typeof link.track==="string" && /^[A-Za-z0-9_-]{1,200}$/.test(link.track) &&
    typeof link.road==="string" && /^\d+\/[0-9a-f]{1,8}$/.test(link.road);
}

/** Never substitute the installed track for an independent copy or another build. Pure. */
export function linkedDrawing(plan:Layout) {
  if (!("land" in plan || "source" in plan)) return;
  const {land,source}=plan as Linked;
  if (!validLink(land) || source!==undefined && source!==land.track || plan.heightMap || plan.resources ||
      Object.keys(land).some(key=>key!=="track" && key!=="road"))
    throw new Error("This older blueprint uses a different project format. Open it in the version that created it.");
  return plan as Linked;
}

/** Original v1 build mark, the KN5 size followed by FNV-1a of the saved route. Pure. */
export function checkedEdits({land,source,...edits}:Linked,name:string,size:number,route:string):Layout {
  let sum=0x811c9dc5;
  for (let i=0;i<route.length;i++) sum=Math.imul(sum^route.charCodeAt(i),0x01000193);
  if (name!==land.track || source!==undefined && source!==name || land.road!==size+"/"+(sum>>>0).toString(16))
    throw new Error("The installed track differs from the original build.");
  return edits;
}
