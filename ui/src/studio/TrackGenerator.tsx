import {useMemo, useRef, useState} from "react";
import {Seg} from "../components/Seg";
import {DESIGN_GROUPS, designKey, ELEVATION_PROFILES, type SongDesign} from "../musicSettings";
import type {ElevationProfile} from "../types";
import {cornerCount, DEFAULT_TRACK, elevationOf, generateLayout, maxCorners, type GeneratorOptions} from "./generateLayout";
import {chooseWorld,setGeneration} from "./landscape";
import {trace, type Layout} from "./layout";
import {profile} from "./profile";
import {LANES,USUAL_LANES} from "./layout";
import {NumberBox, Slider} from "./StudioFields";
import {Icon} from "./StudioIcons";
import {metres, type Studio} from "./useStudio";
import styles from "./TrackGenerator.module.css";

const types=[["circuit","Circuit"],["route","Route"]] as const;
const stylesOfRoad=[["fast","Fast"],["balanced","Balanced"],["technical","Technical"]] as const;
const trends=[["rolling","Rolling"],["up","Uphill"],["down","Downhill"]] as const;
const profiles=Object.keys(ELEVATION_PROFILES) as ElevationProfile[];
type Choice=ElevationProfile|"custom";

/** The real road and profile, fitted independently to the preview. Pure. */
function drawing(plan:Layout) {
  const road=trace(plan),height=profile(plan,road);
  const samples=road.sections.flatMap(part=>part.samples);
  const xs=samples.map(p=>p.x),ys=samples.map(p=>p.y);
  const left=Math.min(...xs),top=Math.min(...ys);
  const width=Math.max(...xs)-left,depth=Math.max(...ys)-top;
  const scale=Math.min(364/width,206/depth);
  const pixel=(p:{x:number;y:number})=>[200+(p.x-left-width/2)*scale,121+(p.y-top-depth/2)*scale];
  const line=samples.map(pixel);
  const structure=plan.nodes.findIndex(n=>n.structure);
  const heights=height.extremes.map(p=>p.h);
  const low=Math.min(...heights),high=Math.max(...heights);
  const graph=Array.from({length:201},(_,i)=>{
    const h=height.at(i*road.length/200).height;
    return [2*i,50-(h-low)*44/(high-low || 1)];
  });
  const path=(rows:number[][])=>"M"+rows.map(([x,y])=>x.toFixed(2)+" "+y.toFixed(2)).join("L");
  const span=structure<0 ? null : path(road.sections[structure].samples.map(pixel));
  return {path:path(line),span,start:line[0],end:line.at(-1)!,graph:path(graph),ascent:height.ascent,
    descent:height.descent,length:road.length,straight:road.sections[0].length};
}

function Preview({plan,notice}:{plan:Layout;notice?:string}) {
  const map=useMemo(()=>drawing(plan),[plan]);
  return <div className={styles.preview}>
    <div className={styles.map}>
      <svg viewBox="0 0 400 242" role="img" aria-label="Track preview">
        <path d={map.path} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" data-testid="generated-road"/>
        {map.span && <path d={map.span} fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round"/>}
        <circle cx={map.start[0]} cy={map.start[1]} r="6" fill="var(--accent)" stroke="var(--panel)" strokeWidth="2"/>
        {!plan.closed && <rect x={map.end[0]-5} y={map.end[1]-5} width="10" height="10" fill="var(--text)" stroke="var(--panel)" strokeWidth="2"/>}
      </svg>
    </div>
    <div className={styles.readout}>
      <strong>{metres(map.length)}</strong>
      {map.span && <b className={styles.crossing}>{plan.nodes.some(n=>n.structure==="bridge") ? "Bridge" : "Tunnel"}</b>}
      <span>Start straight · {metres(map.straight)}</span>
    </div>
    {notice && <span className={styles.notice}>{notice}</span>}
    <div className={styles.chart}>
      <div className={styles.readout}><b>Elevation</b><span>↑ {Math.round(map.ascent)} m　↓ {Math.round(map.descent)} m</span></div>
      <svg viewBox="0 0 400 55" role="img" aria-label="Elevation profile" preserveAspectRatio="none">
        <path d={map.graph+"V55H0Z"} fill="currentColor" opacity=".14"/>
        <path d={map.graph} fill="none" stroke="currentColor" strokeWidth="2"/>
      </svg>
    </div>
  </div>;
}

function Field({label,value,min,max,step=1,suffix="",set}:{
  label:string;value:number;min:number;max:number;step?:number;suffix?:string;set:(v:number)=>void;
}) {
  const update=(v:number)=>set(step===1 ? Math.round(v) : v);
  return <div className={styles.field}>
    <span>{label}</span>
    <Slider label={"Adjust "+label.toLowerCase()} {...{value,min,max,step}} set={update}/>
    <NumberBox {...{label,value,min,max,step,suffix}} set={update}/>
  </div>;
}

/** The field stays focused when leaving Length recalculates the automatic count.
 * Typing even the current value pins it for subsequent variations. */
function Corners({options,set}:{options:GeneratorOptions;set:(n?:number)=>void}) {
  const [draft,edit]=useState<string|null>(null);
  const automatic=options.corners===undefined,value=cornerCount(options),max=maxCorners(options.length);
  return <div className={styles.field}>
    <span>Corners<button type="button" className={styles.auto} aria-pressed={automatic} aria-label="Automatic corners"
      title="Vary the number of corners with each variation" onClick={()=>set(automatic ? value : undefined)}>
      {automatic ? "Auto" : "Fixed"}
    </button></span>
    <Slider label="Adjust corners" min={6} max={max} value={value} set={set}/>
    <input className={styles.corners} type="number" aria-label="Corners" min={6} max={max} value={draft ?? value}
      onInput={e=>edit(e.currentTarget.value)}
      onKeyDown={e=>{
        if(e.key==="Escape") edit(null);
        if(e.key==="Enter") e.currentTarget.blur();
      }}
      onBlur={()=>{
        if(draft) set(Math.min(max,Math.max(6,Math.round(Number(draft)))));
        edit(null);
      }}/>
  </div>;
}

/** The profile sets the grade, the hills and the trend. Moving one of them by hand makes it custom and keeps the others. */
function Elevation({value,choice,choose,update}:{
  value:GeneratorOptions;choice:Choice;choose:(c:Choice)=>void;update:(v:Partial<GeneratorOptions>)=>void;
}) {
  // In this order: the choice takes over the values of the profile, then the moved one replaces its own.
  const custom=(v:Partial<GeneratorOptions>)=>{ choose("custom"); update(v); };
  const trend=value.closed ? undefined : value.trend;
  return <div className={styles.group}>
    <label className={styles.world}>Elevation profile
      <select value={choice} onChange={e=>choose(e.target.value as Choice)}>
        <option value="custom">Custom</option>
        {profiles.map(name=><option key={name} value={name} disabled={!elevationOf(name,value)}
          title={elevationOf(name,value) ? undefined : "Only for routes: a lap ends at the height of its start."}>
          {ELEVATION_PROFILES[name].label}
        </option>)}
      </select>
    </label>
    <Field label="Maximum grade" min={0} max={18} value={value.grade} suffix="%" set={grade=>custom({grade})}/>
    <fieldset disabled={!value.grade || !!trend}>
      <Field label="Hills" min={1} max={8} value={value.hills ?? 3} set={hills=>custom({hills})}/>
    </fieldset>
    {!value.closed && <Seg choices={trends} className={styles.seg} disabled={!value.grade} value={trend ?? "rolling"}
      onChoose={which=>custom({trend:which==="rolling" ? undefined : which,counter:undefined})}/>}
  </div>;
}

function Controls({value,set,canCross,choice,choose}:{
  value:GeneratorOptions;set:(v:GeneratorOptions)=>void;canCross:boolean;choice:Choice;choose:(c:Choice)=>void;
}) {
  const update=(v:Partial<GeneratorOptions>)=>set({...value,...v}),lanes=value.lanes ?? USUAL_LANES,wide=value.width/lanes;
  return <div className={styles.controls}>
    <Seg choices={types} value={value.closed ? "circuit" : "route"} className={styles.seg}
      onChoose={type=>update({closed:type==="circuit"})}/>
    <Field label="Length" min={2} max={12} step={.1} suffix="km" value={value.length/1000}
      set={km=>update({length:Math.round(km*1000)})}/>
    <Field label="Lanes" min={LANES[0]} max={LANES[1]} value={lanes} set={n=>update({lanes:n,width:n*wide})}/>
    <Field label="Lane width" min={2.5} max={8} step={.25} suffix="m" value={wide} set={v=>update({width:lanes*v})}/>
    <div className={styles.group}>
      <Seg choices={stylesOfRoad} value={value.style} className={styles.seg} onChoose={style=>update({style,corners:undefined})}/>
      <Corners options={value} set={corners=>update({corners})}/>
      <label className={styles.world}>Crossing
        <select disabled={!canCross} value={canCross ? value.crossing ?? "auto" : "none"}
          onChange={e=>update({crossing:e.target.value as GeneratorOptions["crossing"]})}>
          <option value="auto">Auto</option>
          <option value="none">None</option>
          <option value="bridge">Bridge</option>
          <option value="tunnel">Tunnel</option>
        </select>
      </label>
    </div>
    <Elevation {...{value,choice,choose,update}}/>
  </div>;
}

/** Preview in isolation. Only Create or Replace enters Studio history. */
export function TrackGenerator({model}:{model:Studio}) {
  const modal=useRef<HTMLDialogElement>(null);
  const [drawn,setOptions]=useState(DEFAULT_TRACK);
  const [chosen,setChosen]=useState<Choice>("custom");
  const [world,setWorld]=useState<SongDesign|"">("");
  const [open,setOpen]=useState(false);
  // A profile for routes only waits while the track is a circuit.
  const elevation=useMemo(()=>chosen==="custom" ? undefined : elevationOf(chosen,drawn),[chosen,drawn]);
  const options=useMemo(()=>({...drawn,...elevation}),[drawn,elevation]);
  // Ocean encloses both passes in glass. Its continuous tube would intersect itself.
  const canCross=world!=="ocean" && options.grade>0;
  const plan=useMemo(()=>open ? generateLayout(canCross ? options : {...options,crossing:"none"}) : null,[options,open,canCross]);
  const forced=options.crossing==="bridge" || options.crossing==="tunnel";
  const notice=world==="ocean" ? "Ocean needs a single level for its glass tube."
    : !options.grade ? "Raise the maximum grade to allow crossings."
    : forced && !plan?.nodes.some(n=>n.structure) ? "No room for ramps. Try a longer track or a higher grade." : undefined;
  // Custom starts with the values of the profile before it.
  const choose=(which:Choice)=>{ if(which==="custom") setOptions(v=>({...v,...elevation})); setChosen(which); };
  const launch=()=>{
    setWorld(model.plan.fastDesign?.world ?? "");
    setOpen(true);
    modal.current!.showModal();
  };
  const create=()=>{
    if(!plan) return;
    const active=model.plan.fastDesign;
    const fastDesign=world && (!model.road.length && active?.world===world
      ? active : setGeneration(chooseWorld(active,world),true));
    // Closed first: a message that the layout could not be saved would lie behind it.
    modal.current!.close();
    model.guard(()=>{
      model.replace(fastDesign ? {...plan,fastDesign} : plan);
      model.switchMode("fast");
    });
  };
  const vary=(seed:number)=>setOptions({...options,seed:Math.round(seed)});
  const replacing=model.plan.nodes.length>0;
  return <>
    {model.workspace==="fast" && <button type="button" className={styles.trigger} title="Open the track generator"
      disabled={model.reading} onClick={launch}>
      <Icon name="generate" size={18}/> Generate layout
    </button>}
    <dialog ref={modal} className={styles.dialog} aria-label="Track generator" onClose={()=>setOpen(false)}>
      {plan && <>
        <header className={styles.heading}>
          <h2>Track generator</h2>
          <button type="button" className={styles.close} aria-label="Close generator" onClick={()=>modal.current!.close()}>×</button>
        </header>
        <div className={styles.body}>
          <div className={styles.left}>
            <Preview plan={plan} notice={notice}/>
            <div className={styles.variations}>
              Variation <NumberBox label="Variation" min={1} max={9999} step={1} value={options.seed} suffix="" set={vary}/>
              <button type="button" onClick={()=>vary(options.seed%9999+1)}><Icon name="cycle" size={15}/>Next variation</button>
            </div>
          </div>
          <div className={styles.right}>
            <Controls value={options} set={setOptions} canCross={canCross} choice={elevation ? chosen : "custom"} choose={choose}/>
            <label className={styles.world}>Fast Design
              <select value={world} onChange={e=>setWorld(e.target.value as SongDesign|"")}>
                <option value="">Layout only</option>
                {DESIGN_GROUPS.map(g=><optgroup key={g.label} label={g.label}>
                  {g.designs.map(label=><option key={label} value={designKey(label)}>{label}</option>)}
                </optgroup>)}
              </select>
            </label>
          </div>
        </div>
        <footer className={styles.footer}>
          <span>{replacing ? "Undo restores your current layout." : "You can edit every corner and height afterwards."}</span>
          <button type="button" onClick={()=>modal.current!.close()}>Cancel</button>
          <button type="button" className={styles.create} onClick={create}>{replacing ? "Replace track" : "Create track"}</button>
        </footer>
      </>}
    </dialog>
  </>;
}
