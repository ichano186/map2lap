import {useRef, type ReactNode} from "react";
import {Seg} from "../components/Seg";
import {OptionSwitch} from "../components/OptionSwitch";
import {add, applyCurve, blank, reverse} from "./layout";
import {WIDTH} from "./project";
import {setLevel} from "./profile";
import {Icon} from "./StudioIcons";
import {NumberBox, Slider} from "./StudioFields";
import {LandscapePicker} from "./LandscapePicker";
import {ExportDialog, type Installation} from "./ExportDialog";
import {DesignPicker} from "./DesignPicker";
import {designLayers, layerLabel} from "./designLayers";
import {DESIGN_LIMITS, type DesignLayer, type FastDesign} from "./fastDesign";
import {chooseWorld,generatedTerrain,LANDSCAPES,setGeneration,TERRAIN_LIMITS,worldDefaults,worldLimits,type TerrainSettings} from "./landscape";
import {worlds} from "../designCatalog";
import {BrushControls} from "./brush/BrushControls";
import {useShortcuts} from "./useShortcuts";
import {type Studio, type Tool} from "./useStudio";
import styles from "./StudioPanel.module.css";

const workspaces = [["layout","Layout"],["design","Design"]] as const;
const terrainModes = [["keep","Keep terrain"],["generate","Generate terrain"]] as const;
const tools = [
  ["select","Select","V","Click a point or the road to change it. Drag the road to bend it"],
  ["move","Move","M","Drag a whole section without bending it (also Shift-drag)"],
  ["points","Points","P","Click to place points"],
  ["freehand","Freehand","H","Drag to sketch the road"],
  ["cut","Cut","C","Click the road to cut it into sections"],
] as const;
export const shapes = [
  ["auto", "Auto", "M2 16C8 16 7 4 14 4S21 16 28 16"],
  ["line", "Straight","M2 16 28 4"],
  ["bezier","Bézier","M2 16C3 -2 27 22 28 4 M2 16 3 3 M28 4 27 17"],
  ["arc","Arc","M2 16A13 13 0 0 1 28 16"],
  ["spiral","Spiral","M2 17C2 4 17 0 24 6S25 19 19 16Q15 14 18 11"],
] as const;

export const switches = [["auto","Automatic"],["on","On"],["off","Off"]] as const;

/** One titled group of controls, as in the Editor's sidebar. It always keeps its place. While it does not apply it is off. */
export function Group({title,label,actions,off=false,children}: {title:ReactNode; label:string; actions?:ReactNode; off?:boolean; children:ReactNode}) {
  return <section className={styles.block} aria-label={label}>
    <div className={styles.row}><h3>{title}</h3>{actions}</div>
    <fieldset disabled={off} className={styles.fields}>{children}</fieldset>
  </section>;
}

/** One button of a group, with its picture and the key that presses it. */
export function Pick({name,icon,shortcut,on,title,...rest}: {name:string; icon?:ReactNode; shortcut?:string; on?:boolean; title?:string; disabled?:boolean; onClick:()=>void}) {
  return <button type="button" aria-pressed={on} title={title && shortcut ? title+" ("+shortcut+")" : title} {...rest}>
    {icon}<span>{name}</span>{shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
  </button>;
}
/** A small button that returns a value to the default. */
export const Reset = ({title,disabled,onClick}: {title:string; disabled:boolean; onClick:()=>void}) =>
  <button type="button" className={styles.small} title={title} disabled={disabled} onClick={onClick}>Reset</button>;
// The tilt that a side starts with, in degrees: noticeable, and usual for a country road bend.
export const FIRST_BANK = 3;

export const Shape = ({path}: {path:string}) =>
  <svg viewBox="0 0 30 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={path}/></svg>;

function LayerControls({design,apply}:{design:FastDesign;apply:(value:FastDesign)=>void}) {
  const {world,roadside,hidden=[],...rest}=design;
  const layers=designLayers(world);
  const showAll=layers.scenery.some(key=>hidden.includes(key));
  function setVisible(keys:DesignLayer[],visible:boolean) {
    const next=hidden.filter(key=>!keys.includes(key));
    if (!visible) next.push(...keys);
    const base={...rest,world,roadside};
    apply(next.length ? {...base,hidden:next} : base);
  }
  function switches(keys:DesignLayer[],disabled=false) {
    return <div className={styles.layers}>{keys.map(key=>{
      const checked=!hidden.includes(key);
      return <button key={key} type="button" className={styles.layer} role="switch" aria-checked={checked && !disabled}
        disabled={disabled} onClick={()=>setVisible([key],!checked)}>
        {layerLabel(world,key)}<span aria-hidden="true"/>
      </button>;
    })}</div>;
  }
  return <>
    <div className={styles.layerGroup} role="group" aria-label="Scenery">
      <div className={styles.row}>
        Scenery
        <button className={styles.all} onClick={()=>setVisible(layers.scenery,showAll)}>
          {showAll ? "Show all" : "Hide all"}</button>
      </div>
      {switches(layers.scenery)}
    </div>
    <div className={styles.layerGroup} role="group" aria-label="Roadside objects">
      <div className={styles.row}>
        Roadside
        <OptionSwitch label="Roadside" checked={roadside} onToggle={()=>apply({...design,roadside:!roadside})}/>
      </div>
      {switches(generatedTerrain(design) ? ["edges",...layers.roadside] : layers.roadside,!roadside)}
    </div>
  </>;
}

function FastDesignControls({model}:{model:Studio}) {
  const {plan,change}=model;
  const active=plan.fastDesign;
  const generating=!!generatedTerrain(active);
  const apply=(fastDesign?:FastDesign,live=false)=>change({...plan,fastDesign},live);
  const [min,max]=DESIGN_LIMITS.density;
  return <section className={styles.block} aria-label="Fast Design">
    <div className={styles.row}>
      <h3>Fast Design</h3>
      {active && <button className={styles.small} aria-label="Remove design" onClick={()=>apply()}>
        <Icon name="trash" size={14}/>Remove</button>}
    </div>
    <DesignPicker world={active?.world} choose={world=>{
      if (world!==active?.world) apply(chooseWorld(active,world));
    }}/>
    {active ? <>
      <div role="group" aria-label="Terrain source" className={styles.stack}>
        <Seg choices={terrainModes} value={generating ? "generate" : "keep"} className={styles.terrainMode}
          onChoose={mode=>{
            const enabled=mode==="generate";
            if (enabled!==generating) apply(setGeneration(active,enabled));
          }}/>
        <p className={styles.note}>{LANDSCAPES[active.world].feature}.
          {generating ? " Your original terrain is saved." : " Generate around your existing road."}</p>
      </div>
      <div className={styles.stack}>
        <div className={styles.row}>Scenery density
          <NumberBox label="Scenery density" value={active.density} min={min} max={max} step={1} suffix="%"
            set={density=>apply({...active,density})}/>
        </div>
        <Slider label="Adjust scenery density" min={min} max={max} value={active.density}
          set={(density,live)=>apply({...active,density},live)}/>
      </div>
      <LayerControls design={active} apply={apply}/>
      <div className={styles.row}>
        <button className={styles.small} onClick={()=>apply({...active,seed:active.seed%DESIGN_LIMITS.seed[1]+1})}>
          <Icon name="cycle" size={14}/>Shuffle scenery</button>
        <span className={styles.metrics}>Variation {active.seed}</span>
      </div>
    </> : <p className={styles.note}>Choose a design, then keep your terrain or generate a landscape around your road.</p>}
  </section>;
}

function TerrainControls({model}:{model:Studio}) {
  const {plan,terrain,change}=model;
  const generated="enabled" in terrain;
  const deck=terrain.form==="space";
  const limits=generated ? worldLimits(terrain.form) : TERRAIN_LIMITS;
  const labels=generated ? LANDSCAPES[terrain.form] : undefined;
  const update=(patch:Partial<Omit<TerrainSettings,"form">>,preview=false)=>{
    if (generated) change({...plan,fastDesign:{...plan.fastDesign!,generated:{...terrain,...patch}}},preview);
    else change({...plan,terrain:{...terrain,...patch}},preview);
  };
  const reset=()=>generated ? update(worldDefaults(terrain.form)) : change({...plan,terrain:undefined});
  const dimension=(key:"width"|"relief"|"scale"|"blend",label:string)=>{
    const [min,max]=limits[key];
    const set=(value:number,live=false)=>update({[key]:value},live);
    return <div className={styles.stack}>
      <div className={styles.row}>{label}
        <NumberBox label={label} value={terrain[key]} min={min} max={max} step={1} suffix="m" set={set}/>
      </div>
      <Slider label={"Adjust "+label.toLowerCase()} min={min} max={max} value={terrain[key]} set={set}/>
    </div>;
  };
  return <>
    <section className={styles.block} aria-label="Terrain">
      <div className={styles.row}>
        <h3>{generated ? worlds[terrain.form].name+(deck ? " deck" : " terrain") : "Terrain"}</h3>
        <button type="button" className={styles.small} aria-label="Reset terrain" disabled={!generated && !plan.terrain}
          onClick={reset}><Icon name="cycle" size={14}/>Reset</button>
      </div>
      {!generated && <LandscapePicker value={terrain.form}
        choose={form=>{if (terrain.form!==form) change({...plan,terrain:{...terrain,form}});}}/>}
      {dimension("width",deck ? "Deck shoulder" : "Terrain width")}
      {dimension("blend",deck ? "Deck depth" : "Slope width")}
      <p className={styles.note}>{deck ? "The shoulder extends past each road edge. Depth sets the thickness of the deck."
        : "Width extends past the road on both sides. A wider slope softens cuts and embankments."}</p>
    </section>
    {terrain.form!=="flat" && <section className={styles.block} aria-label="Landform">
      <div className={styles.row}>
        <h3>{deck ? "Asteroid belt" : "Relief"}</h3>
        <button className={styles.icon} aria-label="Previous variation" onClick={()=>update({seed:terrain.seed===1 ? TERRAIN_LIMITS.seed[1] : terrain.seed-1})}>
          <Icon name="left"/></button>
        <span className={styles.metrics}>Variation {terrain.seed}</span>
        <button className={styles.icon} aria-label="Next variation" onClick={()=>update({seed:terrain.seed%TERRAIN_LIMITS.seed[1]+1})}>
          <Icon name="right"/></button>
      </div>
      {dimension("relief",labels?.height ?? "Hill height")}
      {dimension("scale",labels?.spacing ?? "Hill size")}
    </section>}
  </>;
}

function TrackGroup({model}: {model:Studio}) {
  const {plan,change,select} = model;
  // The track's built geometry has a direction, an end and a width of its own.
  const built = !!model.imported;
  const close = (closed:boolean) => {
    if (closed===plan.closed) return;
    if (change({...plan,closed}) && closed) model.setTool("select");
    select(null);
  };
  return <Group title="Track" label="Track">
    <div className={styles.picker}>
      <Pick name="Route" on={!plan.closed} title="A road from start to finish" disabled={built} onClick={()=>close(false)}/>
      <Pick name="Circuit" on={plan.closed} title="A closed lap" disabled={built} onClick={()=>close(true)}/>
      <Pick name="Reverse" icon={<Icon name="reverse" size={16}/>} title="Reverse driving direction" disabled={built || plan.nodes.length<2}
        onClick={()=>{change(reverse(plan));select(null);}}/>
    </div>
    <fieldset disabled={built} className={styles.fields}>
      <div className={styles.row}>Road width <span className={styles.metrics}>Whole track</span>
        <NumberBox label="Road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m" set={width => change({...plan,width})}/>
      </div>
      <Slider label="Adjust road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5}
        set={(width,live) => change({...plan,width},live)}/>
    </fieldset>
  </Group>;
}

/** What can be done with the road, whatever is selected. */
function DrawGroup({model}: {model:Studio}) {
  const {plan,tool} = model;
  // New road would need new ground around it, which an opened track does not have.
  const empty = !plan.nodes.length, built = !!model.imported;
  const off = (value:Tool) => value==="cut" ? !model.road.length : built && (value==="points" || value==="freehand");
  const take = (value:Tool) => {
    if (off(value)) return;
    // The same key or button puts a tool down again.
    model.setTool(value===tool && !empty ? "select" : value);
    if (value==="cut") model.select(null);
  };
  useShortcuts(model.active,{...Object.fromEntries(tools.map(([value,,key])=>[key.toLowerCase(),()=>take(value)])),j:model.canMerge && model.join});
  return <Group title="Draw" label="Draw">
    <div className={styles.picker}>
      {tools.map(([value,name,key,hint]) => <Pick key={value} name={name} icon={<Icon name={value} size={16}/>} shortcut={key} title={built && off(value) ? "New road cannot be added to an opened track" : hint}
        on={tool===value} disabled={off(value)} onClick={()=>take(value)}/>)}
      <Pick name="Merge" icon={<Icon name="merge" size={16}/>} shortcut="J" disabled={!model.canMerge} onClick={model.join}
        title="Join the selected section with the next one, or close a gap"/>
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" disabled={!model.erasable} onClick={model.erase}
        title="Delete the selected section or point"/>
    </div>
    <fieldset disabled={built} className={styles.stack} title="Simplifies the next Freehand line when you release the mouse">
      <div className={styles.row}>Freehand smoothing <span className={styles.metrics}>{model.smoothing}</span></div>
      <Slider label="Freehand smoothing" value={model.smoothing} min={1} max={16} set={model.setSmoothing}/>
      <div className={styles.ends}><span>Every wiggle</span><span>Fewer points</span></div>
    </fieldset>
    <p className={styles.note}>{tool === "freehand" ? "Drag to sketch. Release to turn your line into editable points." :
      tool === "cut" ? "Click the road to cut it into sections. Then delete a piece with X, or join pieces again with J." :
      tool === "points" ? "Click to place points. Press Esc when you are done." :
      tool === "move" ? "Drag a section to move it with both its points." : empty ? "Choose Points or Freehand to draw." :
      "Drag the road to bend it. Alt frees a paired handle. Drag the outer line of a road edge to change its width."}</p>
  </Group>;
}

/** A small editable course for trying out the layout tools. Pure. */
function example() {
  const plan = add({...blank(), closed:true, name:"Summit loop"}, [
    [-310,170],[180,170],[300,80],[230,-35],[340,-170],[70,-220],[-50,-75],[-180,-130],[-335,-20],
  ].map(([x,y])=>({x,y})));
  return setLevel(setLevel(applyCurve(plan,0,{kind:"line"}),4,.3,28),7,.4,-6);
}

export function StudioPanel({model,...installation}: {model:Studio} & Installation) {
  const file = useRef<HTMLInputElement>(null);
  const {plan, change, replace} = model;
  return <div className={styles.panel} data-studio-controls="">
    <div className={styles.row}>
      <Seg choices={workspaces} value={model.design ? "design" : "layout"} className={styles.steps}
        tabs={{label:"Track Studio tools",buttonPrefix:"studio-tab-",panelPrefix:"studio-tools-"}}
        disabledChoice={model.road.length && !model.imported ? undefined : "design"}
        onChoose={step=>model.switchMode(step==="design")}/>
      <button className={styles.icon} aria-label="New layout" title="New layout" onClick={() => replace(blank())}><Icon name="new"/></button>
      <button className={styles.icon} aria-label="Open layout" title="Open layout" onClick={() => file.current?.click()}><Icon name="open"/></button>
      <button className={styles.icon} aria-label="Save layout" title="Save layout file (Ctrl+S)" onClick={model.save}><Icon name="save"/></button>
      <input type="file" ref={file} data-testid="studio-file" hidden accept=".json,application/json"
        onChange={event => {
          const chosen = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (chosen) void model.open(chosen);
        }}/>
    </div>
    <div className={styles.row}>
      <input type="text" aria-label="Layout name" placeholder="Layout name" maxLength={120} value={plan.name}
        onChange={e => change({...plan,name:e.target.value},true)}
        onBlur={() => change(plan)} onKeyDown={e => {if (e.key==="Enter") e.currentTarget.blur();}}/>
      {model.imported ? <button type="button" className={styles.small} onClick={()=>void model.exportTrack()}><Icon name="export"/>Export</button>
        : <ExportDialog model={model} {...installation}/>}
    </div>
    <div role="tabpanel" className={styles.content} id={"studio-tools-"+(model.design ? "design" : "layout")}
      aria-labelledby={"studio-tab-"+(model.design ? "design" : "layout")}>
    {model.design ? <><BrushControls model={model}/><FastDesignControls model={model}/><TerrainControls model={model}/></> : <>
    <TrackGroup model={model}/>
    <DrawGroup model={model}/>
    {!plan.nodes.length && <button type="button" className={styles.example} onClick={() => replace(example())}>
      <svg viewBox="0 0 75 50" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 43H56 Q73 42 61 27 Q56 22 67 15 Q76 6 50 5 C42 5 38 24 29 18 Q13 8 6 26 Q1 43 12 43Z" /></svg>
      <span><b>Try an example</b>Summit loop · Circuit</span><Icon name="right" />
    </button>}
    </>}
    </div>
  </div>;
}
