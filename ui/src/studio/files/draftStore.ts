import {toasts} from "../../components/toastStore";
import {blank,type Layout} from "../layout";
import {checkProjectSize,decode,encode,STORAGE_KEY} from "../project";
import {update,type Commit} from "./draft";
import {Kept,KEPT_KEY,type Origin} from "./kept";

const path="/api/studio/draft", headers={"Content-Type":"application/x-map2lap-draft"};
const receipt="map2lap.studio.writing.v1", warning="studio-storage";
interface Receipt {revision:string; base:string|null; writing?:string}
interface Draft {plan:Layout; origin:Origin; revision:string|null; failed?:boolean; migrate?:boolean}

async function disk() {
  const response=await fetch(path,{headers,cache:"no-store"});
  if (response.status===204) return null;
  if (!response.ok) throw new Error();
  checkProjectSize(Number(response.headers.get("Content-Length")));
  const {revision,origin}=JSON.parse(response.headers.get("X-Studio-Draft")!) as Draft;
  if (!revision || !/^[a-f0-9]{32}$/.test(revision)) throw new Error();
  return {plan:decode(await response.text()),origin:Kept.read(JSON.stringify(origin)),revision};
}

/** The server knows the latest committed revision. During a reload an upload can still be
 * in transit. Replay the browser's pending drawing only on the revision it was editing. */
async function restore():Promise<Draft> {
  let saved:Draft|null=null, failed=false;
  try { saved=await disk(); } catch { failed=true; }
  const revision=saved?.revision ?? null;
  try {
    const text=localStorage.getItem(STORAGE_KEY), pending=JSON.parse(localStorage.getItem(receipt) ?? "null") as Receipt|null;
    if (text && (failed || (!pending && !saved) || pending && pending.revision!==revision &&
        (pending.base===revision || pending.writing===revision))) {
      return {plan:decode(text),origin:Kept.read(localStorage.getItem(KEPT_KEY)),revision:failed ? pending?.base ?? null : revision,
        failed,migrate:true};
    }
  } catch { failed=!saved; }
  return saved ?? {plan:blank(),origin:Kept.read(null),revision,failed};
}

let opening:Promise<DraftStore>|undefined;
/** Begin the read beside the model packs. Cache the store rather than the first blueprint,
 * so replacing a large drawing and expiring its undo step can release its survey. */
export const openDraft=()=>opening ??= restore().then(initial=>new DraftStore(initial));

/** A small recovery copy can survive an immediate reload even while offline. Avoid encoding the
 * survey, long brush histories or whole forests on every keystroke. Large drafts go straight to disk. */
function small(plan:Layout) {
  return !plan.heightMap && (plan.strokes ?? []).reduce((n,s)=>n+(s.kind==="free" ? s.spots.length : 1),0)<2000 &&
    (plan.objects?.rows.length ?? 0)<1000 && (plan.cleared?.length ?? 0)<4000 &&
    Object.keys(plan.sculpt?.tiles ?? {}).length<8 && (plan.ground ?? []).reduce((n,s)=>n+s.path.length,0)<4000 &&
    plan.nodes.reduce((n,k)=>n+(k.curve.kind==="band" ? k.curve.rows.length : 1),0)<2000;
}

/** One active upload and only the latest following edit. Advance the base only on acknowledgement,
 * including a retry after the answer was lost. A stale page may never replace another window's draft. */
class DraftStore {
  readonly failed:boolean;
  plan:Layout;
  private saved:{revision:string|null;plan?:Layout};
  private migrate:boolean;
  private note:string;
  private waiting?:Commit;
  private writing?:Commit;
  private active=false;
  private mirrored=false;

  constructor(initial:Draft) {
    this.plan=initial.plan;
    this.failed=!!initial.failed;
    this.migrate=!!initial.migrate;
    this.saved={revision:initial.revision,plan:initial.revision && !this.migrate ? this.plan : undefined};
    this.note=JSON.stringify(initial.origin);
  }

  get origin() { return Kept.read(this.note); }

  private backup({plan,revision,note}:Commit) {
    try {
      localStorage.removeItem(KEPT_KEY);
      localStorage.removeItem(receipt);
      if (!small(plan)) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      localStorage.setItem(STORAGE_KEY,encode(plan));
      localStorage.setItem(KEPT_KEY,note);
      localStorage.setItem(receipt,JSON.stringify({revision,base:this.saved.revision,writing:this.writing?.revision} satisfies Receipt));
      return true;
    } catch { return false; }
  }

  private acknowledge(revision:string) {
    try {
      const current=JSON.parse(localStorage.getItem(receipt) ?? "null") as Receipt|null;
      if (current?.revision===revision) localStorage.setItem(receipt,JSON.stringify({revision,base:revision} satisfies Receipt));
    } catch { /* The full drawing is already on disk. */ }
  }

  commit(plan:Layout,note:string) {
    if (!this.migrate && this.plan===plan && this.note===note) return;
    this.migrate=false;
    this.plan=plan;
    this.note=note;
    this.waiting={plan,note,revision:crypto.randomUUID().replaceAll("-","")};
    this.mirrored=this.backup(this.waiting);
    void this.flush();
  }

  /** A delayed Save may finish after the author already opened a different blueprint. */
  remember(plan:Layout,note:string) {
    if (this.plan===plan) this.commit(plan,note);
  }

  private async flush() {
    if (this.active) return;
    this.active=true;
    try {
      while (this.writing || this.waiting) {
        if (!this.writing) {
          this.writing=this.waiting!;
          this.waiting=undefined;
        }
        const current:Commit=this.writing;
        const body=await update(current,this.saved);
        // Keep small patches alive when the page is reloaded. Fetch limits inflight
        // keepalive bodies to 64 KiB, shared with the other requests on the page.
        const response=await fetch(path,{method:"POST",headers,body,keepalive:body.size<=32*1024});
        if (!response.ok) {
          const {error}=await response.json().catch(()=>({})) as {error?:string};
          throw new Error(error ?? "Map2Lap could not save the draft.");
        }
        if ((await response.json()).revision!==current.revision) throw new Error("Missing draft confirmation.");
        this.saved=current;
        this.acknowledge(current.revision);
        this.writing=undefined;
      }
      toasts.remove(warning);
    } catch (error) {
      const message=error instanceof TypeError ? "Map2Lap is unreachable." : (error as Error).message;
      toasts.post({id:warning,title:"Draft not saved on disk",tone:"warning",message:message+" Use Save blueprint or download a copy before leaving.",
        action:{label:"Retry",run:()=>void this.flush()}});
    } finally { this.active=false; }
  }

  listen() {
    const reconnect=()=>void this.flush();
    const leaving=(event:BeforeUnloadEvent)=>{
      if (!this.mirrored && (this.waiting || this.writing)) event.preventDefault();
    };
    window.addEventListener("online",reconnect);
    window.addEventListener("beforeunload",leaving);
    return ()=>{
      window.removeEventListener("online",reconnect);
      window.removeEventListener("beforeunload",leaving);
    };
  }
}
