import {useRef, useState} from "react";
import {BRIEF_TOAST_MS, toasts} from "../../components/toastStore";
import {trace, type Layout} from "../layout";
import {projectFile} from "../project";
import {blueprintFile,fileName} from "./blueprint";
import {cardOf, unnamed, type Kept, type Shelf} from "./kept";

const id = "studio-save", LAYOUTS = "/api/studio/layouts";
/** The question on show. go: what Save and Don't save lead on to, none when Save itself asks for a name. */
export interface Question {go?:()=>void}

export function saveFile(file:Blob,name:string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  const url = link.href;
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The answer of the server. Its reason comes along when it refuses, and a server that does not answer gets one too. */
async function ask(path:string,init?:RequestInit) {
  let response:Response;
  try { response = await fetch(LAYOUTS+path,init); }
  catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error("Map2Lap does not answer. Check that it is still running.",{cause:error});
  }
  if (!response.ok) {
    const {error} = await response.json().catch(()=>({})) as {error?:string};
    throw new Error(error || "Map2Lap could not do this.");
  }
  return response;
}
export const readShelf = async (signal:AbortSignal) => await (await ask("",{signal})).json() as Shelf;
export const readSaved = async (layout:string,signal:AbortSignal) => (await ask("/"+layout,{signal})).text();
export const deleteSaved = (layout:string) => ask("/"+layout+"/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});

/** Save into Map2Lap, and the question before another layout takes the place of unsaved work.
 * plan: the drawing without a gesture in progress. remember: notes beside the local draft what is saved. each: changes every step of the history. */
export function useFiles({plan,length,kept,remember,rename,each}:{plan:Layout; length:number; kept:Kept;
  remember:(plan:Layout)=>void; rename:(name:string)=>Layout; each:(change:(plan:Layout)=>Layout)=>void}) {
  const [question,setQuestion] = useState<Question|null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const write = async (drawing:Layout,layout:string,quiet:boolean) => {
    if (!quiet) toasts.post({id,tone:"info",title:"Saving blueprint",message:drawing.name,progress:{value:null,label:"Save blueprint"},dismissible:false});
    try {
      const road = trace(drawing), card = cardOf(drawing,road,drawing.nodes===plan.nodes && drawing.levels===plan.levels ? length : road.length,kept.trackOf(drawing));
      const body = new Blob([JSON.stringify(card),"\n",projectFile(drawing)]);
      await ask("/"+layout,{method:"POST",headers:{"Content-Type":"application/x-map2lap-layout"},body});
      kept.saved(drawing,layout);
      remember(drawing);
      if (!quiet) toasts.post({id,tone:"success",title:"Blueprint saved",message:drawing.name+" is saved in Map2Lap. Export & install puts it into Assetto Corsa.",
        duration:BRIEF_TOAST_MS});
      return true;
    } catch (error) {
      toasts.post({id,tone:"error",title:"Could not save blueprint",message:(error as Error).message,action:{label:"Download blueprint",run:async ()=>{
        try {
          const file=await blueprintFile(drawing);
          saveFile(file,fileName(drawing,file));
          toasts.remove(id);
        } catch (problem) {
          toasts.post({id,tone:"error",title:"Could not download blueprint",message:(problem as Error).message});
        }
      }}});
      return false;
    }
  };
  /** One after another, so the last Save is the one that stays. */
  const store = (drawing:Layout,quiet=false) => {
    const layout = kept.idOf(drawing) ?? crypto.randomUUID().replaceAll("-","");
    kept.claim(drawing,layout);
    const done = queue.current.then(()=>write(drawing,layout,quiet));
    queue.current = done;
    return done;
  };
  /** The drawing is a track in Assetto Corsa now. Save it too, so the list never opens something older than what is driven. A Save made while
   * the track was built stays. before: what was saved when the export began. added: beside the track of an earlier version.
   * title: its name in the game, which has a number when another track has the same name. The drawing gets it too, so both are found by one name. */
  const installed = (drawing:Layout,before:Layout|null,track:string,added:boolean,title:string) => {
    const last = kept.cleanOf(drawing);
    kept.installed(drawing,track,added);
    const titled = kept.retitle(drawing,title);
    each(titled);
    void store(titled(!added && last && last!==before ? last : drawing),true);
  };
  const save = () => { if (unnamed(plan)) setQuestion({}); else void store(plan); };
  /** Go on at once when nothing would be lost, else ask first. */
  const guard = (go:()=>void) => { if (kept.unsaved(plan)) setQuestion({go}); else go(); };
  const answer = async (save:boolean,name=plan.name) => {
    if (save && !await store(name===plan.name ? plan : rename(name))) return setQuestion(null);
    setQuestion(null);
    question?.go?.();
  };
  return {question,save,guard,answer,installed,trackOf:(drawing:Layout)=>kept.trackOf(drawing),cleanOf:(drawing:Layout)=>kept.cleanOf(drawing),cancel:()=>setQuestion(null),named:!unnamed(plan)};
}
