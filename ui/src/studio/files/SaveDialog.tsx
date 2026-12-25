import {useEffect, useId, useRef, useState} from "react";
import {createPortal} from "react-dom";
import type {Studio} from "../useStudio";
import styles from "./SaveDialog.module.css";

/** Asks before another layout takes the place of unsaved work, and for the name of a layout that has none yet. */
function Question({model}:{model:Studio}) {
  const {files,plan} = model, leaving = !!files.question?.go;
  const dialog = useRef<HTMLDialogElement>(null), title = useId();
  const [name,setName] = useState(files.named ? plan.name : ""), [busy,setBusy] = useState(false);
  // The name field belongs to a layout without a name. It must not go while one is typed.
  const [named] = useState(files.named);
  useEffect(()=>{
    const element = dialog.current!;
    element.showModal();
    // The browser would take the first button, Cancel. Enter answers with Save.
    element.querySelector<HTMLElement>("input,[type=submit]")!.focus();
    return ()=>element.close();
  },[]);
  const answer = (save:boolean) => {
    if (busy || save && !name.trim()) return;
    setBusy(true);
    void files.answer(save,named ? plan.name : name.trim());
  };
  return createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby={title}
    onCancel={event=>{ event.preventDefault(); if (!busy) files.cancel(); }}
    onKeyDown={event=>{ if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="s") { event.preventDefault(); answer(true); } }}>
    <form onSubmit={event=>{ event.preventDefault(); answer(true); }}>
      <h2 id={title}>{!leaving ? "Save layout" : named ? `Save changes to “${plan.name}”?` : "Save this layout first?"}</h2>
      <p>{leaving ? "If you don't save, your changes are lost." : "Map2Lap keeps it for you. Open layout lists it."}</p>
      {!named && <input type="text" aria-label="Name" placeholder="Name of the layout" maxLength={120} value={name} disabled={busy}
        onChange={event=>setName(event.target.value)}/>}
      <footer className={styles.footer}>
        <button type="button" disabled={busy} onClick={files.cancel}>Cancel</button>
        {leaving && <button type="button" className={styles.drop} disabled={busy} onClick={()=>answer(false)}>Don't save</button>}
        <button type="submit" className={styles.save} disabled={busy || !name.trim()}>{busy ? "Saving …" : "Save"}</button>
      </footer>
    </form>
  </dialog>,document.body);
}

export const SaveDialog = ({model}:{model:Studio}) => model.files.question && <Question model={model}/>;
