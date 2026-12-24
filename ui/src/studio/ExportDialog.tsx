import {useEffect, useId, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {get} from "../api";
import {coresOf} from "../cores";
import type {Settings} from "../types";
import {OptionSwitch} from "../components/OptionSwitch";
import {BRIEF_TOAST_MS, toasts} from "../components/toastStore";
import {useStored} from "../hooks/useStored";
import {designKey, SONG_DESIGNS} from "../musicSettings";
import {fetchGuests} from "./objects/modelStore";
import type {Guest} from "./objects/glbModel";
import type {ExportJob, ExportMessage, GuestJob} from "./export.worker";
import {slug} from "./export/archive";
import {pitOf} from "./startPit";
import {blenderFile} from "./import/blenderFile";
import {paintShop} from "./import/paints";
import {studioWorker} from "./offline";
import {Icon} from "./StudioIcons";
import {saveFile, type Studio} from "./useStudio";
import {groundScan} from "./ground/library";
import {paletteOf} from "./ground/strokes";
import styles from "./ExportDialog.module.css";

declare const STUDIO_EXPORT_WORKER:string, STUDIO_HELPER_WORKER:string;
const id="studio-export", label="Install directly in Assetto Corsa";

async function install(file:Blob,name:string,onInstalled:()=>void) {
  toasts.post({id,tone:"info",title:"Installing track",message:"Adding a new track to Assetto Corsa",
    progress:{value:null,label:"Install track"},dismissible:false});
  try {
    const response=await fetch("/api/studio/install",{method:"POST",body:file});
    const result=await response.json();
    if (!response.ok || !result.name) throw new Error(result.error || "Could not install this track.");
    toasts.post({id,tone:"success",title:"Track installed",message:result.title+" is now in My tracks.",duration:BRIEF_TOAST_MS});
    onInstalled();
  } catch (error) {
    const message=error instanceof Error && !(error instanceof TypeError || error instanceof SyntaxError)
      ? error.message : "Reconnect to Map2Lap or download the ZIP to install it manually.";
    toasts.post({id,tone:"error",title:"Could not install track",message,action:{label:"Download ZIP",
      run:()=>{ saveFile(file,name); toasts.remove(id); }}});
  }
}

function useExport(onInstalled:()=>void) {
  const running=useRef<Pick<Worker,"terminate">|null>(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>()=>{ running.current?.terminate(); toasts.remove(id); },[]);
  function stop() {
    running.current?.terminate();
    running.current=null;
    setBusy(false);
    toasts.remove(id);
  }
  const fail=(message:string)=>{ stop(); toasts.post({id,tone:"error",title:"Could not export track",message}); };
  const progress=(message:string,value:number|null,cancel=true)=>toasts.post({id,tone:"info",title:"Exporting track",message,
    progress:{label:"Export track",value},...cancel && {action:{label:"Cancel",run:stop}},dismissible:false});
  async function deliver(file:Blob,name:string,direct:boolean,count=0,packed=true) {
    if (direct) await install(file,name,onInstalled);
    else {
      saveFile(file,name);
      const details=[(file.size/1024**2).toFixed(1)+" MB"];
      if (count) details.push(count.toLocaleString()+" scenery objects");
      if (!packed) details.push("textures not compressed, Map2Lap could not be reached");
      toasts.post({id,tone:"success",title:"Track exported",message:name,detail:details.join(" · "),duration:BRIEF_TOAST_MS});
    }
    setBusy(false);
  }
  /** An opened track is packed here, where its ground already lies. */
  async function convert({imported,plan,surface,elevation,controls}:Studio,format:ExportJob["format"],direct:boolean) {
    setBusy(true);
    progress("Writing the track",0,false);
    let shown=0, placed=0;
    const shop=paintShop();
    try {
      if (format==="glb") {
        const {file,count}=await blenderFile(imported!,{plan,road:surface.road,elevation},controls.memoryGb,share=>{
          if (share<shown+.01 && share<1) return;
          progress(share<1 ? "Preparing textures" : "Writing Blender scene",shown=share,false);
        });
        await deliver(file,slug(plan.name)+".glb",false,count);
        return;
      }
      const {file,name}=await imported!.export(plan,surface,elevation,share=>{
        if (share<shown+.01) return;
        progress("Writing the track",shown=share,false);
      },shop.files,(dressing,title)=>shop.dress(dressing,title,controls.memoryGb).then(made=>{ placed=made.count; return made; }));
      await deliver(file,name,direct,placed);
    } catch (error) {
      fail(error instanceof Error && !(error instanceof TypeError) ? error.message : "The installed track changed or could not be read. Open it again from My tracks.");
    } finally { shop.close(); }
  }
  async function start(job:ExportJob,direct:boolean) {
    setBusy(true);
    progress("Preparing "+(job.plan.name.trim() || "Untitled track"),null);
    let guests:Guest[], stopped=false;
    // Until the worker runs, Cancel only has to end the wait.
    running.current={terminate:()=>{ stopped=true; }};
    try { guests=await fetchGuests(job.plan.objects); }
    catch { if (!stopped) fail("The object library could not be read. Check that Map2Lap is still running and try again."); return; }
    if (stopped) return;
    try {
      const worker=studioWorker("export",typeof STUDIO_EXPORT_WORKER==="undefined" ? undefined : STUDIO_EXPORT_WORKER);
      running.current=worker;
      worker.onerror=()=>fail("The export worker stopped. Check the memory setting or try a shorter track.");
      worker.onmessage=async ({data}:MessageEvent<ExportMessage>)=>{
        if (worker!==running.current) return;
        if ("error" in data) return fail(data.error);
        if ("label" in data) return progress(data.label,data.value);
        worker.terminate();
        running.current=null;
        await deliver(data.file,data.name,direct,data.count,data.packed);
      };
      // Blender gets the land without paint.
      const used=job.format==="ac" ? paletteOf(job.plan.ground ?? []) : [];
      let painted:ExportJob["painted"];
      try { painted=Object.fromEntries(await Promise.all(used.map(async id=>[id,await groundScan(id)] as const))); }
      catch {
        if (worker===running.current) fail("A painted texture could not be read. Check that Map2Lap is running and that the texture is still in the Library.");
        return;
      }
      // The CPU usage of the settings, or its default while Map2Lap cannot be reached.
      const settings=await get<Partial<Settings>>("/api/settings"), cores=coresOf(settings?.threads ?? (navigator.hardwareConcurrency || 2),settings?.cores ?? 75);
      if (worker!==running.current) return;
      if (guests.length) worker.postMessage({guests} satisfies GuestJob);
      worker.postMessage({...job,painted,cores,helper:typeof STUDIO_HELPER_WORKER==="undefined" ? undefined : STUDIO_HELPER_WORKER} satisfies ExportJob);
    } catch { fail("Could not start the export worker. Reload Track Studio and try again."); }
  }
  return {start,convert,busy};
}

export interface Installation {acReady:boolean; onInstalled:()=>void}

export function ExportDialog({model,acReady,onInstalled}:{model:Studio} & Installation) {
  const {plan,road,surface,closed,controls,missing,imported,land,start:places}=model, waiting=!!land && !imported;
  // Without a way out the cars could not leave their boxes, so the export puts them on the grid.
  const shut=!land && !!pitOf(plan) && !places?.ground?.open;
  const dialog=useRef<HTMLDialogElement>(null), title=useId();
  const [format,setFormat]=useState<ExportJob["format"]>("ac");
  const [mode,setMode]=useStored("map2lap.studio.install","on",["on","off"] as const);
  const {start,convert,busy}=useExport(onInstalled);
  const ac=format==="ac",direct=ac && acReady && mode==="on";
  const world=SONG_DESIGNS.find(name=>designKey(name)===plan.fastDesign?.world);
  const action=direct ? "Install track" : ac ? "Download ZIP" : "Download GLB";
  return <>
    <button className={styles.trigger} type="button" aria-haspopup="dialog" disabled={!road.length || !!missing.length || waiting || busy}
      title={!road.length ? "Draw a road to enable export" : missing.length ? "Close the gap in the road with Merge to enable export" :
        waiting ? "The landscape of the opened track is not loaded" : "Export track"} onClick={()=>dialog.current?.showModal()}>
      <Icon name="export"/>Export
    </button>
    {createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby={title} closedby="any">
      <div className={styles.heading}>
        <h2 id={title}>Export track</h2>
        <button className={styles.close} type="button" aria-label="Close export" onClick={()=>dialog.current?.close()}>×</button>
      </div>
      <div className={styles.summary}>
        <strong>{plan.name.trim() || "Untitled track"}</strong>
        <span>{closed ? "Circuit" : "Route"} · {(surface.length/1000).toFixed(2)} km · {imported ? "Landscape of the opened track" : "Terrain"}{world && " · "+world}</span>
      </div>
      <div className={styles.choices}>
        <button type="button" aria-pressed={ac} onClick={()=>setFormat("ac")}>
          <Icon name="wheel" size={27}/><span>Assetto Corsa<small>KN5 track</small></span>
        </button>
        <button type="button" aria-pressed={!ac} onClick={()=>setFormat("glb")}>
          <Icon name="cube" size={27}/><span>Blender<small>GLB scene</small></span>
        </button>
      </div>
      <div className={styles.settings}>
        {ac ? <>
          <div className={styles.toggle}>{label}
            <OptionSwitch label={label} disabled={!acReady} checked={direct} onToggle={()=>setMode(direct ? "off" : "on")}/>
          </div>
          <p>{!acReady ? "Set the AC folder in Settings to enable direct installation." : direct
            ? "Existing tracks are kept. Close the game before installing." : "Open the ZIP in Content Manager to install the track."}
            {" "}Requires Custom Shaders Patch.</p>
          {shut && <p className={styles.warning}>{places?.ground ? "The pit lane is not connected to the road" : "The pit boxes do not fit"}, so all cars start on the grid.</p>}
        </> : <p>Road and terrain are separate meshes in metres. {imported
          ? "Trees and parked cars are individually movable objects with shared mesh data. The ground shows its colours without the fine grain that the game adds."
          : world
          ? "Fast Design models include textures and individually movable objects with shared mesh data."
          : "Add a Fast Design to include its scenery and textures."}</p>}
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.cancel} onClick={()=>dialog.current?.close()}>Cancel</button>
        <button type="button" className={styles.action} disabled={!road.length || busy} onClick={()=>{
          dialog.current?.close();
          if (imported) void convert(model,format,direct);
          else start({plan,format,memoryGb:controls.memoryGb},direct);
        }}><Icon name={direct ? "export" : "save"}/>{action}</button>
      </div>
    </dialog>,document.body)}
  </>;
}
