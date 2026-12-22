import {useRef, type ReactNode} from "react";
import {Seg} from "../components/Seg";
import {OptionSwitch} from "../components/OptionSwitch";
import {curveAt, PHI, suggestedSweep, type Curve} from "./curves";
import {makeCorner} from "./corners";
import {add, applyCurve, blank, crossSection, dissolve, handles, movePoint, patchPoint, patchSection, next, pointNumber, reverse} from "./layout";
import {edgeOf, EDGE_WIDTH, setEdge, type Edge, type Sides} from "./edges";
import {BANK, WIDTH} from "./project";
import {edgeWidth, edgeWorld, setEdgeWidth} from "./roadEdges";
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
import {useShortcuts} from "./useShortcuts";
import {metres, type Studio, type Tool} from "./useStudio";
import styles from "./StudioPanel.module.css";

const workspaces = [["layout","Layout"],["design","Design"]] as const;
const terrainModes = [["keep","Keep terrain"],["generate","Generate terrain"]] as const;
const tools = [
  ["select","Select","V","Click a point or the road to change it"],
  ["points","Points","P","Click to place points"],
  ["freehand","Freehand","H","Drag to sketch the road"],
  ["cut","Cut","C","Remove the road between two places"],
] as const;
const shapes = [
  ["auto", "Auto", "M2 16C8 16 7 4 14 4S21 16 28 16"],
  ["line", "Straight","M2 16 28 4"],
  ["bezier","Bézier","M2 16C3 -2 27 22 28 4 M2 16 3 3 M28 4 27 17"],
  ["arc","Arc","M2 16A13 13 0 0 1 28 16"],
  ["spiral","Spiral","M2 17C2 4 17 0 24 6S25 19 19 16Q15 14 18 11"],
] as const;

const edgeSides = [["left","Left"],["right","Right"],["both","Both"]] as const;
const edgeSurfaces = [["auto","Automatic"],["asphalt","Asphalt"],["gravel","Gravel"],["grass","Grass"]] as const;
const switches = [["auto","Automatic"],["on","On"],["off","Off"]] as const;

/** One titled group of controls, as in the Editor's sidebar. */
function Group({title,label,actions,children}: {title:ReactNode; label:string; actions?:ReactNode; children:ReactNode}) {
  return <section className={styles.block} aria-label={label}>
    <div className={styles.row}><h3>{title}</h3>{actions}</div>
    {children}
  </section>;
}

/** One button of a group, with its picture and the key that presses it. */
function Pick({name,icon,shortcut,on,title,...rest}: {name:string; icon?:ReactNode; shortcut?:string; on?:boolean; title?:string; disabled?:boolean; onClick:()=>void}) {
  return <button type="button" aria-pressed={on} title={title && shortcut ? title+" ("+shortcut+")" : title} {...rest}>
    {icon}<span>{name}</span>{shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
  </button>;
}
const Shape = ({path}: {path:string}) =>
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
      <div className={styles.picker}>
        <Pick name="Tighten" on={!opening} onClick={()=>apply({...shape,ratio:1/factor})}/>
        <Pick name="Open out" on={opening} onClick={()=>apply({...shape,ratio:factor})}/>
      </div>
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
  const {plan, section:i, road, surface, select} = model;
  const part = road.sections[i], shape = plan.nodes[i].curve;
  const n = road.sections.length;
  // Corners are edited as points. Step over them from one stretch of road to the next.
  const step = (delta:number) => {
    let k = i;
    do k = (k+n+delta)%n; while (k!==i && plan.nodes[k].curve.kind==="corner");
    select({section:k, t:.5});
  };
  const {radius} = surface.parts[i];
  const ends = [plan.nodes[i],plan.nodes[next(plan,i)]], middle = crossSection(plan,i,.5);
  const choose = (kind: (typeof shapes)[number][0]) => {
    if (kind === shape.kind) return;
    const sweep = "sweep" in shape ? shape.sweep : suggestedSweep(part);
    const curve: Curve = kind === "bezier" ? handles(part) :
      kind === "spiral" ? {kind,sweep,ratio:1/PHI} : kind === "arc" ? {kind,sweep} : {kind};
    model.change(applyCurve(plan,i,curve));
  };
  const toggleMove = () => {
    model.setTool("select");
    model.setMoveMode(!model.moveMode);
  };
  useShortcuts(model.active,{m:toggleMove,...Object.fromEntries(shapes.map(([kind],k)=>[k+1,()=>choose(kind)]))});
  return <Group label="Section settings" title={<>Section {i+1} <span>/ {n}</span></>} actions={<>
      <button className={styles.move} aria-pressed={model.moveMode} aria-label="Move section"
        title="Drag both endpoints together (M or Shift-drag)" onClick={toggleMove}><Icon name="pan" size={15}/>Move</button>
      <button className={styles.icon} title="Previous section" aria-label="Previous section" disabled={n < 2}
        onClick={() => step(-1)}><Icon name="left"/></button>
      <button className={styles.icon} title="Next section" aria-label="Next section" disabled={n < 2}
        onClick={() => step(1)}><Icon name="right"/></button>
    </>}>
    <div className={styles.picker}>
      {shapes.map(([kind,name,path],k) => <Pick key={kind} name={name} icon={<Shape path={path}/>} shortcut={String(k+1)}
        on={shape.kind===kind} onClick={()=>choose(kind)}/>)}
    </div>
    {(shape.kind==="arc" || shape.kind==="spiral") && <Turn model={model} shape={shape}/>}
    <span className={styles.metrics}>{metres(part.length)}{shape.kind==="spiral" ?
      " · R "+metres(curveAt(part,0).radius)+" → "+metres(curveAt(part,1).radius) :
      Number.isFinite(radius) && radius < 1e6 && " · Min R "+metres(radius)}</span>
    <div className={styles.row}>Width
      {ends.some(p=>p.width!==undefined) && <button className={styles.small} title="Use the width of the whole track"
        onClick={()=>model.change(patchSection(plan,i,{width:undefined}))}>Reset</button>}
      <NumberBox label="Section width" value={middle.width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m"
        set={width=>model.change(patchSection(plan,i,{width}))}/>
    </div>
    <div className={styles.row}>Bank angle
      <NumberBox label="Section bank angle" value={middle.bank} min={-BANK} max={BANK} suffix="°"
        set={bank=>model.change(patchSection(plan,i,{bank}))}/>
    </div>
    <p className={styles.note}>{model.moveMode ? "Drag the road to move the section. Turn this off to bend it." :
      shape.kind === "bezier" ? "Drag either handle to shape the bend. Alt frees a paired handle."
      : "Drag the road to bend it. Shift-drag moves the whole section."}</p>
  </Group>;
}

/** Runoff, kerb and barrier beside the selected section, for one side or both. */
function EdgeSettings({model}: {model:Studio}) {
  const {plan,section:i,edgeSide:side,change} = model;
  const world = edgeWorld(plan.fastDesign);
  const choose = (value:Sides) => model.setEdgeSide(value===side ? null : value);
  const body = (sides:Sides) => {
    const edge = edgeOf(plan,i,sides), {left={},right={}} = plan.nodes[i].edges ?? {};
    // Both sides together show a value only where they agree.
    const mixed = (key:keyof Edge) => sides==="both" && left[key]!==right[key];
    const set = (patch:Edge,live=false) => change(setEdge(plan,i,sides,patch),live);
    const width = edgeWidth(plan,i,sides), resize = (value:number,live=false) => change(setEdgeWidth(plan,i,sides,value),live);
    const toggle = (key:"kerb"|"barrier",label:string,hint:string) => <div className={styles.row} role="group" aria-label={label} title={hint}>
      <span className={styles.name}>{label}</span>
      <Seg className={styles.switch} choices={switches} value={mixed(key) ? null : edge[key]===undefined ? "auto" : edge[key] ? "on" : "off"}
        onChoose={value=>set({[key]:value==="auto" ? undefined : value==="on"})}/>
    </div>;
    const tight = model.strips.some(s=>s.section===i && s.tight.length && (sides==="both" || s.side===sides));
    return <>
      <div className={styles.picker} role="group" aria-label="Surface">
        {edgeSurfaces.map(([value,name])=><Pick key={value} name={name} on={!mixed("surface") && (edge.surface ?? "auto")===value}
          onClick={()=>set({surface:value==="auto" ? undefined : value})}/>)}
      </div>
      <div className={styles.stack}>
        <div className={styles.row}>Width
          {[left,right].some((e,k)=>e.width!==undefined && sides!==(k ? "left" : "right")) &&
            <button className={styles.small} title="Use the automatic width" onClick={()=>set({width:undefined})}>Reset</button>}
          <NumberBox label="Runoff width" value={width} min={EDGE_WIDTH[0]} max={EDGE_WIDTH[1]} step={.5} suffix="m" set={resize}/>
        </div>
        <Slider label="Adjust runoff width" value={width} min={EDGE_WIDTH[0]} max={EDGE_WIDTH[1]} step={.5} set={resize}/>
      </div>
      {toggle("kerb","Kerb","Red and white kerb along the road")}
      {toggle("barrier","Barrier","Guard rail or wall at the outside of the runoff")}
      {tight && <p className={styles.tight}>Too wide in places. The runoff narrows where the plan shows a red line.</p>}
      <p className={styles.note}>{world ? "Automatic follows the "+worlds[world].name+" design." :
        "Automatic adds nothing here. A design with generated terrain brings its own edges."} Drag the outer line in the plan to change the width.</p>
    </>;
  };
  return <Group title="Road edges" label="Road edges">
    <div className={styles.thirds} role="group" aria-label="Side">
      {edgeSides.map(([value,name])=><Pick key={value} name={name} on={side===value} onClick={()=>choose(value)}/>)}
    </div>
    {side && body(side)}
  </Group>;
}

function PointSettings({model}: {model:Studio}) {
  const {plan, change, select, selectedNode:i} = model;
  const p = plan.nodes[i], corner = p.curve.kind==="corner" ? p.curve : null, at = corner?.at ?? p;
  const h = plan.levels.find(key => key.node === p.id && !key.t)?.h ?? model.elevation.at(model.road.sections[i]?.s ?? model.road.length).height;
  const draft = corner ? null : makeCorner(plan,i);
  const move = (x:number,y:number) => change(movePoint(plan,i,{x:p.x+x-at.x,y:p.y+y-at.y}));
  const curve = () => {
    if (!corner) return;
    const next = dissolve(plan,i);
    if (change(next)) select({point:next.nodes.findIndex(node=>node.id===p.id)});
  };
  const sharpen = () => { if (draft) change(draft); };
  useShortcuts(model.active,{1:curve,2:sharpen});
  return <Group label="Point settings" title={(corner ? "Corner " : "Point ")+pointNumber(plan,i)}>
    <div className={styles.picker}>
      <Pick name="Curve" icon={<Shape path="M3 17C14 17 15 3 27 3"/>} shortcut="1" on={!corner} title="The road bends through this point" onClick={curve}/>
      <Pick name="Corner" icon={<Shape path="M4 17H17Q21 17 21 13V3"/>} shortcut="2" on={!!corner} disabled={!corner && !draft}
        title={corner || draft ? "Turn sharply, as at a street corner" : "A corner needs road on both sides and a turn between 5° and 150°"} onClick={sharpen}/>
    </div>
    <div className={styles.row}>
      X <NumberBox label="Point X" value={at.x} min={-1e7} max={1e7} suffix="m" set={x => move(x,at.y)}/>
      Y <NumberBox label="Point Y" value={at.y} min={-1e7} max={1e7} suffix="m" set={y => move(at.x,y)}/>
    </div>
    <div className={styles.row}>Width
      {p.width !== undefined && <button className={styles.small} onClick={() => change(patchPoint(plan,i,{width:undefined}))}>Reset</button>}
      <NumberBox label="Point width" value={p.width ?? plan.width} min={WIDTH[0]} max={WIDTH[1]} suffix="m"
        set={width => change(patchPoint(plan,i,{width}))}/>
    </div>
    <div className={styles.row}>Bank angle
      <NumberBox label="Bank angle" value={p.bank ?? 0} min={-BANK} max={BANK} suffix="°" set={bank => change(patchPoint(plan,i,{bank}))}/>
    </div>
    <div className={styles.row}>Elevation
      <NumberBox label="Point elevation" value={h} min={-10000} max={10000} suffix="m" set={height => change(setLevel(plan,i,0,height))}/>
    </div>
  </Group>;
}

function TrackGroup({model}: {model:Studio}) {
  const {plan,change,select} = model;
  const close = (closed:boolean) => {
    if (closed===plan.closed) return;
    change({...plan,closed});
    select(null);
  };
  return <Group title="Track" label="Track">
    <div className={styles.picker}>
      <Pick name="Route" on={!plan.closed} title="A road from start to finish" onClick={()=>close(false)}/>
      <Pick name="Circuit" on={plan.closed} title="A closed lap" onClick={()=>close(true)}/>
      <Pick name="Reverse" icon={<Icon name="reverse" size={16}/>} title="Reverse driving direction" disabled={plan.nodes.length<2}
        onClick={()=>{change(reverse(plan));select(null);}}/>
    </div>
    <div className={styles.stack}>
      <div className={styles.row}>Road width <span className={styles.metrics}>Whole track</span>
        <NumberBox label="Road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m" set={width => change({...plan,width})}/>
      </div>
      <Slider label="Adjust road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5}
        set={(width,live) => change({...plan,width},live)}/>
    </div>
  </Group>;
}

function DrawGroup({model}: {model:Studio}) {
  const {plan,change,tool,section,level,closed} = model;
  const empty = !plan.nodes.length;
  const take = (value:Tool) => {
    if (value==="cut" && plan.nodes.length<2) return;
    // The same key or button puts a tool down again.
    model.setTool(value===tool && !empty ? "select" : value);
    model.setMoveMode(false);
    if (value==="cut") model.select(null);
    // Drawing and cutting happen on the plan.
    if (value!=="select") model.setPreview3D(false);
  };
  useShortcuts(model.active,Object.fromEntries(tools.map(([value,,key])=>[key.toLowerCase(),()=>take(value)])));
  return <Group title="Draw" label="Draw">
    <div className={styles.picker}>
      {tools.map(([value,name,key,hint]) => <Pick key={value} name={name} icon={<Icon name={value} size={16}/>} shortcut={key} title={hint}
        on={tool===value} disabled={value==="cut" && plan.nodes.length<2} onClick={()=>take(value)}/>)}
    </div>
    {tool === "freehand" && <div className={styles.stack}>
      <div className={styles.row}>Smoothing <span className={styles.metrics}>{model.smoothing}</span></div>
      <Slider label="Freehand smoothing" value={model.smoothing} min={1} max={16} set={model.setSmoothing}/>
      <div className={styles.ends}><span>Every wiggle</span><span>Fewer points</span></div>
      <p className={styles.note}>Simplifies the next line you draw when you release the mouse.</p>
    </div>}
    {section < 0 && !level && <p className={styles.note}>{tool === "freehand" ? "Drag to sketch. Release to turn your line into editable points." :
      tool === "cut" ? "Click the road where the cut starts, then where it ends. The part between the two marks turns red." :
      tool === "points" ? "Click to place points. Press Esc when you are done." : empty ? "Choose Points or Freehand to draw." :
      "Click a point or a stretch of road to change it. Drag the grid or use WASD to move."}</p>}
    {plan.nodes.length >= 3 && !closed && <button className={styles.close} onClick={() => {if (change({...plan,closed:true})) model.setTool("select");}}>
      <Icon name="cycle"/>Close circuit</button>}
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
  const {plan, change, level, section, selectedNode, select, replace} = model;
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
      <ExportDialog model={model} {...installation}/>
    </div>
    <div role="tabpanel" className={styles.content} id={"studio-tools-"+(model.design ? "design" : "layout")}
      aria-labelledby={"studio-tab-"+(model.design ? "design" : "layout")}>
    {model.design ? <><FastDesignControls model={model}/><TerrainControls model={model}/></> : <>
    <TrackGroup model={model}/>
    <DrawGroup model={model}/>
    {selectedNode >= 0 ? <PointSettings model={model}/> : section >= 0 && <SectionSettings model={model}/>}
    {section >= 0 && (selectedNode < 0 || plan.nodes[selectedNode].curve.kind==="corner") && <EdgeSettings model={model}/>}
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
