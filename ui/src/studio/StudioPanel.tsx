import {useRef} from "react";
import {Seg} from "../components/Seg";
import {OptionSwitch} from "../components/OptionSwitch";
import {clamp, curveAt, PHI, suggestedSweep, type Curve} from "./curves";
import {add, applyCurve, blank, handles, patch, reverse, setStart} from "./layout";
import {BANK, WIDTH} from "./project";
import {setLevel} from "./profile";
import {Icon} from "./StudioIcons";
import {LandscapePicker} from "./LandscapePicker";
import {ExportDialog, type Installation} from "./ExportDialog";
import {DesignPicker} from "./DesignPicker";
import {designLayers, layerLabel} from "./designLayers";
import {DESIGN_LIMITS, type DesignLayer, type FastDesign} from "./fastDesign";
import {chooseWorld,generatedTerrain,LANDSCAPES,setGeneration,TERRAIN_LIMITS,worldDefaults,worldLimits,type TerrainSettings} from "./landscape";
import {worlds} from "../designCatalog";
import {metres, type Studio} from "./useStudio";
import styles from "./StudioPanel.module.css";

const modes = [["route","Route"],["circuit","Circuit"]] as const;
const workspaces = [["layout","Layout"],["design","Design"]] as const;
const terrainModes = [["keep","Keep terrain"],["generate","Generate terrain"]] as const;
const tools = [["points",<><Icon name="points" /> Points</>], ["freehand",<><Icon name="freehand" /> Freehand</>]] as const;
const shapes = [
  ["auto", "Auto", "M2 16C8 16 7 4 14 4S21 16 28 16"],
  ["line", "Straight","M2 16 28 4"],
  ["bezier","Bézier","M2 16C3 -2 27 22 28 4 M2 16 3 3 M28 4 27 17"],
  ["arc","Arc","M2 16A13 13 0 0 1 28 16"],
  ["spiral","Spiral","M2 17C2 4 17 0 24 6S25 19 19 16Q15 14 18 11"],
] as const;

/** Keep partially typed numbers local until Enter or blur so minus signs and decimals can be typed. */
function NumberBox({label, value, min, max, step = .1, suffix, set}: {
  label:string; value:number; min:number; max:number; step?:number; suffix:string; set:(v:number)=>void;
}) {
  const text = String(Number(value.toFixed(suffix === "×" ? 3 : 2)));
  return <span className={styles.number}>
    <input key={text} type="number" step={step} min={min} max={max} aria-label={label} defaultValue={text}
      onKeyDown={e => {
        if (e.key === "Escape") { e.currentTarget.value=text; e.currentTarget.blur(); }
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={e => {
        const input = e.currentTarget;
        if (!Number.isFinite(input.valueAsNumber)) { input.value=text; return; }
        const v = clamp(input.valueAsNumber,min,max);
        input.value = String(v);
        if (v !== Number(text)) set(v);
      }} />
    <span>{suffix}</span>
  </span>;
}

/** One range gesture, including its live preview, is one undo step. */
function Slider({label, value, min, max, step = 1, set}: {
  label:string; value:number; min:number; max:number; step?:number; set:(v:number, preview:boolean)=>void;
}) {
  const dragging = useRef(false);
  return <input type="range" min={min} max={max} step={step} aria-label={label} value={value}
    onPointerDown={e => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); }}
    onChange={e => set(e.currentTarget.valueAsNumber, dragging.current)}
    onLostPointerCapture={e => { if (dragging.current) set(e.currentTarget.valueAsNumber,false); dragging.current=false; }} />;
}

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

function Turn({model, shape}: {model:Studio; shape:Extract<Curve,{kind:"arc"|"spiral"}>}) {
  const {plan, section, change} = model;
  const apply = (curve:Curve, preview=false) => change(applyCurve(plan,section,curve),preview);
  const sweep = (value:number, preview=false) => apply({...shape,sweep:value*Math.sign(shape.sweep)},preview);
  const ratio = shape.kind === "spiral" ? shape.ratio : 1;
  const opening = ratio > 1, factor = opening ? ratio : 1/ratio;
  const golden = Math.abs(factor - PHI) < 1e-6;
  return <div className={styles.stack}>
    <div className={styles.row}>
      <button className={styles.small} type="button" aria-label="Flip bend" title="Flip bend"
        onClick={() => apply({...shape,sweep:-shape.sweep})}><Icon name="flip"/>{shape.sweep > 0 ? "Right" : "Left"}</button>
      <span className={styles.caption}>Sweep</span>
      <NumberBox label="Sweep angle" min={1} max={330} step={1} value={Math.abs(shape.sweep)} suffix="°" set={sweep}/>
    </div>
    <Slider label="Adjust sweep" min={1} max={330} value={Math.abs(shape.sweep)} set={sweep}/>
    {shape.kind === "spiral" && <>
      <Seg choices={[["tight","Tighten"],["open","Open out"]] as const}
        value={opening ? "open" : "tight"} onChoose={v => apply({...shape, ratio:v === "open" ? factor : 1/factor})}/>
      <div className={styles.row}>
        <button type="button" className={styles.gold} aria-label="Golden spiral" aria-pressed={golden}
          title="Golden spiral · radius changes by the golden ratio per 90°"
          onClick={() => apply({...shape,ratio:opening ? PHI : 1/PHI})}>φ Golden</button>
        <span className={styles.caption}>Ratio / 90°</span>
        <NumberBox label="Radius factor" value={factor} min={1.01} max={3} step={.001} suffix="×"
          set={v => apply({...shape, ratio:opening ? v : 1/v})}/>
      </div>
      <Slider label="Adjust spiral ratio" min={1.01} max={3} step={.01} value={factor}
        set={(v,preview) => apply({...shape, ratio:opening ? v : 1/v},preview)}/>
    </>}
  </div>;
}

function SectionSettings({model}: {model:Studio}) {
  const {plan, section:i, road, surface, selection, select, change, insert} = model;
  const part = road.sections[i], shape = plan.nodes[i].curve;
  const choose = (kind: Curve["kind"]) => {
    if (kind === shape.kind) return;
    const sweep = "sweep" in shape ? shape.sweep : suggestedSweep(part);
    const curve: Curve = kind === "bezier" ? handles(part) :
      kind === "spiral" ? {kind,sweep,ratio:1/PHI} : kind === "arc" ? {kind,sweep} : {kind};
    change(applyCurve(plan,i,curve));
  };
  const n = road.sections.length;
  const step = (delta:number) => select({section:(i+n+delta)%n, t:.5});
  const t = selection && "section" in selection ? selection.t : .5;
  const {radius,tooTight} = surface.parts[i];
  return <section className={styles.block} aria-label="Section settings">
    <div className={styles.row}>
      <h3>Section {i+1} <span>/ {n}</span></h3>
      <button className={styles.move} aria-pressed={model.moveMode} aria-label="Move section"
        title="Drag both endpoints together (Shift-drag)" onClick={()=>{
          model.setTool("points");
          model.setMoveMode(!model.moveMode);
        }}><Icon name="pan" size={15}/>Move</button>
      <button className={styles.icon} title="Previous section" aria-label="Previous section" disabled={n < 2}
        onClick={() => step(-1)}><Icon name="left"/></button>
      <button className={styles.icon} title="Next section" aria-label="Next section" disabled={n < 2}
        onClick={() => step(1)}><Icon name="right"/></button>
    </div>
    <div className={styles.shapes}>
      {shapes.map(([kind,name,path]) => <button key={kind} aria-pressed={shape.kind===kind} onClick={() => choose(kind)}>
        <svg viewBox="0 0 30 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d={path}/>
        </svg>{name}
      </button>)}
    </div>
    {("sweep" in shape) && <Turn model={model} shape={shape}/>}
    <div className={styles.row}>
      <span className={styles.metrics}>{metres(part.length)}{shape.kind==="spiral" ?
        " · R "+metres(curveAt(part,0).radius)+" → "+metres(curveAt(part,1).radius) :
        Number.isFinite(radius) && radius < 1e6 && " · Min R "+metres(radius)}</span>
      <button type="button" className={styles.small} onClick={() => insert(i,clamp(t,.02,.98))}><Icon name="plus" size={14}/>Split</button>
    </div>
    {tooTight && <p className={styles.problem}>The road folds here. Widen the turn or narrow the road.</p>}
    <p className={styles.note}>{model.moveMode ? "Drag the road to move the section. Turn this off to bend it." :
      shape.kind === "bezier" ? "Drag either handle to shape the bend. Alt frees a paired handle."
      : "Drag the road to bend it. Shift-drag moves the whole section."}</p>
  </section>;
}

function PointSettings({model}: {model:Studio}) {
  const {plan, change, closed, selectedNode:i, erase, select} = model;
  const p = plan.nodes[i], h = plan.levels.find(key => key.node === p.id && !key.t)?.h ?? model.elevation.at(model.road.sections[i]?.s ?? model.road.length).height;
  return <section className={styles.block} aria-label="Point settings">
    <div className={styles.row}>
      <h3>Point {i+1}</h3>
      {closed && i > 0 && <button className={styles.small} onClick={() => {change(setStart(plan,i)); select({point:0});}}>Set start</button>}
      <button className={styles.icon} aria-label="Delete point" title="Delete point" onClick={erase}><Icon name="trash"/></button>
    </div>
    <div className={styles.row}>
      X <NumberBox label="Point X" value={p.x} min={-1e7} max={1e7} suffix="m" set={x => change(patch(plan,i,{x}))}/>
      Y <NumberBox label="Point Y" value={p.y} min={-1e7} max={1e7} suffix="m" set={y => change(patch(plan,i,{y}))}/>
    </div>
    <div className={styles.row}>Width
      {p.width !== undefined && <button className={styles.small} onClick={() => change(patch(plan,i,{width:undefined}))}>Reset</button>}
      <NumberBox label="Point width" value={p.width ?? plan.width} min={WIDTH[0]} max={WIDTH[1]} suffix="m"
        set={width => change(patch(plan,i,{width}))}/>
    </div>
    <div className={styles.row}>Bank angle
      <NumberBox label="Bank angle" value={p.bank ?? 0} min={-BANK} max={BANK} suffix="°" set={bank => change(patch(plan,i,{bank}))}/>
    </div>
    <div className={styles.row}>Elevation
      <NumberBox label="Point elevation" value={h} min={-10000} max={10000} suffix="m" set={height => change(setLevel(plan,i,0,height))}/>
    </div>
  </section>;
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
  const {plan, change, tool, setTool, level, section, selectedNode, select, replace, closed} = model;
  return <div className={styles.panel} data-studio-controls="">
    <div className={styles.row}>
      <Seg choices={workspaces} value={model.design ? "design" : "layout"} className={styles.steps}
        tabs={{label:"Track Studio tools",buttonPrefix:"studio-tab-",panelPrefix:"studio-tools-"}}
        disabledChoice={model.road.length ? undefined : "design"}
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
    <label className={styles.folder}>
      <Icon name="export"/>{model.imported ? "Open another track folder" : "Open track folder"}
      <input type="file" aria-label="Track folder" multiple {...{webkitdirectory:""}} onChange={event=>{
        const files=[...event.currentTarget.files ?? []];
        event.currentTarget.value="";
        if (files.length) void model.openTrack(files);
      }}/>
    </label>
    <div role="tabpanel" className={styles.content} id={"studio-tools-"+(model.design ? "design" : "layout")}
      aria-labelledby={"studio-tab-"+(model.design ? "design" : "layout")}>
    {model.design ? <><FastDesignControls model={model}/><TerrainControls model={model}/></> : <>
    {/* A finished track has ground only under its own road: nothing can close it into a lap or run past its ends. */}
    {!model.imported && <Seg choices={modes} value={plan.closed ? "circuit" : "route"} onChoose={mode => {
      if ((mode === "circuit") !== plan.closed) { change({...plan,closed:mode==="circuit"}); select(null); }
    }}/>}
    {/* Its asphalt, lanes and driving direction are built geometry: only the road's course and heights can be edited. */}
    {!model.imported && <>
    <div className={styles.stack}>
      <div className={styles.row}>Road width
        <NumberBox label="Road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m" set={width => change({...plan,width})}/>
      </div>
      <Slider label="Adjust road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5}
        set={(width,live) => change({...plan,width},live)}/>
    </div>
    <section className={styles.block}>
      <div className={styles.row}>
        <h3>Draw</h3>
        {plan.nodes.length>1 && <button className={styles.small} title="Reverse driving direction"
          onClick={() => {change(reverse(plan));select(null);}}><Icon name="reverse" size={15}/>Reverse</button>}
      </div>
      <Seg choices={tools} value={tool === "pan" ? null : tool} onChoose={value=>{setTool(value);model.setMoveMode(false);}} className={styles.tools}/>
      {tool === "freehand" && <div className={styles.stack}>
        <div className={styles.row}>Smoothing <span className={styles.metrics}>{model.smoothing}</span></div>
        <Slider label="Freehand smoothing" value={model.smoothing} min={1} max={16} set={model.setSmoothing}/>
      </div>}
      {section < 0 && !level && <p className={styles.note}>{tool === "freehand" ? "Drag to sketch. Release to turn your line into editable points." :
        tool === "pan" ? "Drag the grid or use WASD to move. Scroll to zoom." :
        "Click to place points. Drag a point to move it, or drag the road to shape a bend."}</p>}
      {plan.nodes.length >= 3 && !closed && !model.imported && <button className={styles.close} onClick={() => change({...plan,closed:true})}>
        <Icon name="cycle"/>Close circuit</button>}
    </section>
    </>}
    {section >= 0 && <SectionSettings model={model}/>}
    {selectedNode >= 0 && <PointSettings model={model}/>}
    </>}
    {level && <section className={styles.block}>
      <div className={styles.row}><h3>Elevation</h3>
        <button className={styles.icon} title="Remove height" aria-label="Remove height" onClick={model.erase}><Icon name="trash"/></button>
      </div>
      <div className={styles.row}>Height
        <NumberBox label="Elevation height" value={level.h} min={-10000} max={10000} suffix="m" set={h => {
          const i = plan.nodes.findIndex(p => p.id === level.node);
          change(setLevel(plan,i,level.t,h)); select({level:{...level,h}});
        }}/>
      </div>
      <p className={styles.note}>Drag in the profile to change height or distance. Right-click a marker to remove it.</p>
    </section>}
    {!plan.nodes.length && <button type="button" className={styles.example} onClick={() => replace(example())}>
      <svg viewBox="0 0 75 50" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 43H56 Q73 42 61 27 Q56 22 67 15 Q76 6 50 5 C42 5 38 24 29 18 Q13 8 6 26 Q1 43 12 43Z" /></svg>
      <span><b>Try an example</b>Summit loop · Circuit</span><Icon name="right" />
    </button>}
    </div>
  </div>;
}
