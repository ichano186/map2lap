import {useEffect, useId, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {Seg} from "../../components/Seg";
import {toasts} from "../../components/toastStore";
import {fmtDate} from "../../format";
import {useStored} from "../../hooks/useStored";
import {Icon} from "../StudioIcons";
import {metres, type Studio} from "../useStudio";
import {shelve, type Card, type Group, type Listed, type Shelf} from "./kept";
import {deleteSaved, readShelf} from "./useFiles";
import panel from "../StudioPanel.module.css";
import styles from "./OpenDialog.module.css";

const groups = [["studio","Studio"],["map2lap","Map2Lap (WIP)"],["songs","Songs"]] as const;
const nothing:Record<Group,string> = {studio:"Your saved blueprints will appear here.",map2lap:"No tracks from the map yet.",songs:"No song tracks yet."};
const SONGS = "Studio takes the road of a song and builds its world around it anew. The song track itself stays as it is, and so does its music.";
const WIDE = 76, HIGH = 48, EDGE = 5;
/** The outline of a layout, fitted into its small picture. Pure. */
function shape({outline,closed}:Card) {
  const xs = outline.map(p=>p[0]), ys = outline.map(p=>p[1]), left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs)-left, height = Math.max(...ys)-top;
  const scale = Math.min((WIDE-2*EDGE)/(width || 1),(HIGH-2*EDGE)/(height || 1));
  return "M"+outline.map(([x,y])=>((x-left-width/2)*scale+WIDE/2).toFixed(1)+" "+((y-top-height/2)*scale+HIGH/2).toFixed(1)).join("L")+(closed ? "Z" : "");
}

function Row({card,open,remove}:{card:Listed; open:()=>void; remove?:()=>void}) {
  const drawn = card.group==="studio";
  return <li className={styles.row}>
    <button type="button" className={styles.card} aria-label={card.name} onClick={open}>
      <svg viewBox={`0 0 ${WIDE} ${HIGH}`} width={WIDE} height={HIGH} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
        aria-hidden="true">{card.outline.length>1 && <path d={shape(card)}/>}</svg>
      <span className={styles.name}><b title={card.name}>{card.name}</b><small>{card.closed ? "Circuit" : "Route"} · {metres(card.length_m)}</small></span>
      {drawn && card.inGame && <span className={styles.badge}>In Assetto Corsa</span>}
      <span className={styles.when}>{fmtDate(card.saved)}</span>
    </button>
    {remove ? <button type="button" className={styles.delete} aria-label={"Delete "+card.name} title="Delete the saved blueprint" onClick={remove}><Icon name="trash" size={16}/></button>
      : drawn && <span className={styles.none}/>}
  </li>;
}

/** Everything that Studio can go on with: what Save keeps in Map2Lap, the installed tracks, and any layout file. */
function Shelves({model,pick,close}:{model:Studio; pick:()=>void; close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null), title = useId();
  const [shelf,setShelf] = useState<Shelf|null>(null), [failed,setFailed] = useState("");
  useEffect(()=>{
    const element = dialog.current!, stop = new AbortController();
    element.showModal();
    readShelf(stop.signal).then(setShelf).catch((error:Error)=>{ if (!stop.signal.aborted) setFailed(error.message); });
    return ()=>{ stop.abort(); element.close(); };
  },[]);
  const [group,setGroup] = useStored<Group>("map2lap.studio.open","studio",groups.map(([name])=>name));
  const cards = shelf ? shelve(shelf).filter(card=>card.group===group) : [];
  const open = (run:()=>void) => { close(); run(); };
  const remove = async ({id,name,inGame}:Listed) => {
    if (!confirm(`Delete the saved blueprint “${name}”?\n\n${inGame ? "The track in Assetto Corsa stays. " : ""}This cannot be undone.`)) return;
    try {
      await deleteSaved(id!);
      model.forget(id!);
      setShelf(now=>now && {...now,saved:now.saved.filter(card=>card.id!==id)});
    } catch (error) {
      close();
      toasts.post({id:"studio-save",tone:"error",title:"Could not delete blueprint",message:(error as Error).message});
    }
  };
  return createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby={title} closedby="any"
    onCancel={event=>{ event.preventDefault(); close(); }}>
    <div className={styles.heading}>
      <h2 id={title}>Your tracks</h2>
      <button className={styles.close} type="button" aria-label="Close" onClick={close}>×</button>
    </div>
    <Seg choices={groups} value={group} onChoose={setGroup} className={styles.groups} tabs={{label:"Your tracks",buttonPrefix:"studio-open-",panelPrefix:"studio-shelf-"}}/>
    <div className={styles.shelves} id={"studio-shelf-"+group} role="tabpanel" aria-labelledby={"studio-open-"+group}>
      {group==="songs" && <p className={styles.note}>{SONGS}</p>}
      {!shelf ? <p className={styles.empty} role="status">{failed || "Loading …"}</p>
        : !cards.length ? <p className={styles.empty}>{nothing[group]}</p>
        : <ul className={styles.list}>{cards.map(card=><Row key={card.id ?? card.track} card={card} remove={card.id ? ()=>void remove(card) : undefined}
          open={()=>open(()=>card.id ? model.openSaved(card) : model.openTrack(card.track!))}/>)}</ul>}
    </div>
    <div className={styles.footer}>
      <span>Have a blueprint file (.m2l.json or .m2l.zip)?</span>
      <button type="button" onClick={()=>open(pick)}><Icon name="open"/>Open file…</button>
    </div>
  </dialog>,document.body);
}

export function OpenDialog({model}:{model:Studio}) {
  const file = useRef<HTMLInputElement>(null), [open,setOpen] = useState(false);
  return <>
    <button className={panel.icon} aria-label="Open blueprint" title="Open blueprint" aria-haspopup="dialog" onClick={()=>setOpen(true)}><Icon name="open"/></button>
    <input type="file" ref={file} data-testid="studio-file" hidden accept=".json,.zip,application/json,application/zip"
      onChange={event => {
        const chosen = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (chosen) void model.open(chosen);
      }}/>
    {open && <Shelves model={model} pick={()=>file.current?.click()} close={()=>setOpen(false)}/>}
  </>;
}
